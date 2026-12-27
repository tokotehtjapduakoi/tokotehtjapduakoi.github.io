-- Batal kolam/perk.sql: kembali ke satu perk per hari (sambutan.sql). Isi fungsinya sama dengan yang terpasang sebelum perk.sql.
-- Semua perk dan catatan pemakaian disalin dulu ke kk_perk_arsip (terkunci). Bila satu hari punya beberapa perk, yang tertua dipakai.
begin;
create table if not exists public.kk_perk_arsip(at timestamptz not null default now(), perk jsonb, pemakaian jsonb);
alter table public.kk_perk_arsip enable row level security;
revoke all on table public.kk_perk_arsip from public, anon, authenticated, service_role;
insert into public.kk_perk_arsip(perk, pemakaian) select (select jsonb_agg(to_jsonb(d)) from public.kk_perk_daftar d), (select jsonb_agg(to_jsonb(l)) from public.kk_perk_log l);

drop function if exists public.kk_perk_semua();
drop function if exists public.kk_perk_simpan(bigint, text, text, text, int[], date, date, int, boolean);
drop function if exists public.kk_perk_hapus(bigint);
drop function if exists public.kk_perk_pakai(text, text, bigint);
drop function if exists public.kk__perk_catat(public.kk_perk_daftar, uuid, text, uuid);
drop function if exists public.kk__perk_terpakai(bigint);
drop function if exists public.kk__perk_kini();
drop view public.kk_perk;
create table if not exists public.kk_perk(
  hari int primary key check (hari between 1 and 7),
  jenis text not null check (jenis in ('upsize','poin_ganda','tarikan_ekstra')),
  judul text not null,
  detail text not null default '',
  aktif boolean not null default true
);
insert into public.kk_perk(hari, jenis, judul, detail)
  select distinct on (h) h, case d.jenis when 'kasir' then 'upsize' else d.jenis end, d.judul, d.detail from public.kk_perk_daftar d cross join unnest(d.hari) h
   where d.aktif and d.dihapus is null and (d.sampai is null or d.sampai >= (now() at time zone 'Asia/Makassar')::date)
     and (d.mulai is null or d.mulai <= (now() at time zone 'Asia/Makassar')::date) order by h, d.id;
alter table public.kk_perk enable row level security;
create policy baca on public.kk_perk for select using (true);
revoke all on table public.kk_perk from public, anon, authenticated, service_role;
grant select on public.kk_perk to anon, authenticated;

delete from public.kk_perk_log l using public.kk_perk_log x where x.member_id = l.member_id and x.hari = l.hari and x.perk_id < l.perk_id;
update public.kk_perk_log set jenis = 'upsize' where jenis = 'kasir';
drop index if exists public.kk_perk_log_kuota;
alter table public.kk_perk_log drop constraint kk_perk_log_pkey;
alter table public.kk_perk_log drop column perk_id;
alter table public.kk_perk_log add constraint kk_perk_log_pkey primary key (member_id, hari);
drop table public.kk_perk_daftar;

create or replace function public.kk__perk_hari_ini() returns public.kk_perk
language sql stable security definer set search_path = public as $$
  select * from kk_perk where aktif and hari = extract(isodow from now() at time zone 'Asia/Makassar')::int
$$;

create or replace function public.kk__perk_klaim() returns trigger
language plpgsql security definer set search_path = public as $$
declare p kk_perk := kk__perk_hari_ini(); n int;
begin
  if p.hari is null or p.jenis not in ('poin_ganda', 'tarikan_ekstra') then return new; end if;
  insert into kk_perk_log(member_id, hari, jenis, nota)
    values (new.claimed_by, (now() at time zone 'Asia/Makassar')::date, p.jenis, new.nota)
    on conflict (member_id, hari) do nothing;
  if not found then return new; end if;
  if p.jenis = 'poin_ganda' then
    select pulls into n from kk_tiers where min_total <= new.total order by min_total desc limit 1;
    update kk_members set bank = bank + coalesce(n, 0) where user_id = new.claimed_by;
  else
    update kk_members set bonus_pulls = bonus_pulls + 1, perk_sisa = perk_sisa + 1 where user_id = new.claimed_by;
  end if;
  return new;
end $$;

create or replace function public.kk_perk_saya() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m kk_members; p kk_perk := kk__perk_hari_ini();
begin
  select * into m from kk_members where user_id = auth.uid();
  if not found then return null; end if;
  return jsonb_build_object(
    'minggu', coalesce((select jsonb_agg(jsonb_build_object('hari', hari, 'jenis', jenis, 'judul', judul, 'detail', detail) order by hari)
                         from kk_perk where aktif), '[]'::jsonb),
    'hari_ini', extract(isodow from now() at time zone 'Asia/Makassar')::int,
    'dipakai', exists (select 1 from kk_perk_log where member_id = m.user_id and hari = (now() at time zone 'Asia/Makassar')::date),
    'sambutan', case when m.sambutan_at is null then null else jsonb_build_object('at', m.sambutan_at,
       'poin', kk__prog('sambutan_poin', 0), 'tarikan', kk__prog('sambutan_tarikan', 0), 'kartu', kk__prog('sambutan_kartu', 0) > 0) end);
end $$;

create or replace function public.kk_perk_status(p_phone text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m kk_members; p kk_perk := kk__perk_hari_ini(); l kk_perk_log;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  select * into m from kk_members where user_id = kk__cari_member(p_phone);
  if not found then return null; end if;
  select * into l from kk_perk_log where member_id = m.user_id and hari = (now() at time zone 'Asia/Makassar')::date;
  return jsonb_build_object('nickname', m.nickname,
    'perk', case when p.hari is null then null else jsonb_build_object('jenis', p.jenis, 'judul', p.judul, 'detail', p.detail) end,
    'dipakai', l.member_id is not null, 'dipakai_at', l.at, 'otomatis', p.jenis in ('poin_ganda', 'tarikan_ekstra'));
end $$;

create or replace function public.kk_perk_pakai(p_phone text, p_nota text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m kk_members; p kk_perk := kk__perk_hari_ini();
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if p.hari is null then raise exception 'Hari ini tidak ada perk'; end if;
  if p.jenis <> 'upsize' then raise exception 'Perk hari ini otomatis saat member mengklaim nota'; end if;
  select * into m from kk_members where user_id = kk__cari_member(p_phone) for update;
  if not found then raise exception 'Nomor itu belum terdaftar sebagai member'; end if;
  insert into kk_perk_log(member_id, hari, jenis, nota, oleh)
    values (m.user_id, (now() at time zone 'Asia/Makassar')::date, p.jenis, nullif(trim(coalesce(p_nota, '')), ''), auth.uid())
    on conflict (member_id, hari) do nothing;
  if not found then raise exception 'Perk hari ini sudah dipakai %', m.nickname; end if;
  return jsonb_build_object('nickname', m.nickname, 'judul', p.judul);
end $$;

create or replace function public.kk_perk_set(p_hari int, p_jenis text, p_judul text default '', p_detail text default '') returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_hari is null or p_hari not between 1 and 7 then raise exception 'Hari tidak sah'; end if;
  if coalesce(p_jenis, '') = '' then delete from kk_perk where hari = p_hari; return; end if;
  if p_jenis not in ('upsize','poin_ganda','tarikan_ekstra') then raise exception 'Jenis perk tidak dikenal'; end if;
  if coalesce(trim(p_judul), '') = '' then raise exception 'Isi judul perk'; end if;
  insert into kk_perk(hari, jenis, judul, detail, aktif) values (p_hari, p_jenis, left(trim(p_judul), 40), left(trim(coalesce(p_detail, '')), 160), true)
    on conflict (hari) do update set jenis = excluded.jenis, judul = excluded.judul, detail = excluded.detail, aktif = true;
end $$;

revoke execute on function public.kk__perk_hari_ini(), public.kk__perk_klaim() from public, anon, authenticated, service_role;
revoke execute on function public.kk_perk_saya(), public.kk_perk_status(text), public.kk_perk_pakai(text, text), public.kk_perk_set(int, text, text, text) from public, anon, service_role;
grant execute on function public.kk_perk_saya(), public.kk_perk_status(text), public.kk_perk_pakai(text, text), public.kk_perk_set(int, text, text, text) to authenticated;
commit;
