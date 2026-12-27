-- =====================================================================
-- Perk member buatan pemilik: nama bebas, beberapa hari, tanggal, dan kuota per bulan. Pratinjau 27 Des 2026.
-- Menggantikan perk satu per hari di sambutan.sql. Yang mengubah: HANYA peran pemilik dengan sesi kuat.
-- Jalankan sesudah cari-member.sql dan admin-google.sql. Aman diulang. JANGAN mengulang sambutan.sql atau cari-member.sql sesudah ini.
-- Batal: kolam/batal-perk.sql
-- =====================================================================
create table if not exists public.kk_perk_daftar(
  id bigint generated always as identity primary key,
  judul text not null check (length(judul) between 1 and 40),
  detail text not null default '' check (length(detail) <= 160),
  jenis text not null check (jenis in ('kasir','poin_ganda','tarikan_ekstra')), -- kasir = ditandai kasir; dua lainnya otomatis saat klaim nota
  hari int[] not null check (cardinality(hari) between 1 and 7 and hari <@ array[1,2,3,4,5,6,7]), -- hari ISO: 1 = Senin
  mulai date,
  sampai date,
  kuota int check (kuota between 1 and 10000), -- pemakaian per bulan untuk semua member; kosong = tanpa batas
  aktif boolean not null default true,
  dibuat timestamptz not null default now(),
  dihapus timestamptz, -- disembunyikan, supaya catatan pemakaiannya tetap punya nama
  check (sampai >= mulai)
);
alter table public.kk_perk_log add column if not exists perk_id bigint references public.kk_perk_daftar(id);

-- Pindahkan perk lama dan catatan pemakaiannya. Catatan yang perk-nya sudah tidak ada: pemasangan berhenti di "set not null", jangan ditebak.
do $pindah$
begin
  if (select relkind from pg_class where oid = to_regclass('public.kk_perk')) = 'r' then
    insert into kk_perk_daftar(judul, detail, jenis, hari, aktif)
      select judul, detail, case jenis when 'upsize' then 'kasir' else jenis end, array[hari], aktif from kk_perk order by hari;
    update kk_perk_log set jenis = 'kasir' where jenis = 'upsize';
    update kk_perk_log l set perk_id = d.id from kk_perk_daftar d
     where l.perk_id is null and d.jenis = l.jenis and d.hari = array[extract(isodow from l.hari)::int];
    drop function if exists public.kk__perk_hari_ini();
    drop table public.kk_perk;
  end if;
end $pindah$;
alter table public.kk_perk_log alter column perk_id set not null;
-- satu member sekali per perk per hari
alter table public.kk_perk_log drop constraint if exists kk_perk_log_pkey;
alter table public.kk_perk_log add constraint kk_perk_log_pkey primary key (member_id, hari, perk_id);
create index if not exists kk_perk_log_kuota on public.kk_perk_log(perk_id, hari);
-- ketukan dobel tidak membuat perk kembar
create unique index if not exists kk_perk_daftar_tidak_kembar on public.kk_perk_daftar(lower(judul), jenis, hari) where dihapus is null;

-- Halaman hanya boleh membaca perk yang berlaku (atau mulai paling lama seminggu lagi), tanpa kuotanya.
alter table public.kk_perk_daftar enable row level security;
drop policy if exists baca on public.kk_perk_daftar;
create policy baca on public.kk_perk_daftar for select using (aktif and dihapus is null
  and (mulai is null or mulai <= (now() at time zone 'Asia/Makassar')::date + 6));
revoke all on table public.kk_perk_daftar from public, anon, authenticated, service_role;
grant select(id, judul, detail, jenis, hari, mulai, sampai, aktif, dihapus) on public.kk_perk_daftar to anon, authenticated;

-- Bentuk lama untuk halaman depan, poster, dan formulir lama: satu baris per hari dalam minggu ini.
-- Jenis 'kasir' tetap bernama 'upsize' di sini, karena formulir lama hanya mengenal nama itu.
create or replace view public.kk_perk with (security_invoker = true) as
  select h as hari, case d.jenis when 'kasir' then 'upsize' else d.jenis end as jenis, d.judul, d.detail, d.aktif, d.id, d.sampai
    from public.kk_perk_daftar d cross join unnest(d.hari) h
   where d.aktif and d.dihapus is null and (d.sampai is null or d.sampai >= (now() at time zone 'Asia/Makassar')::date)
     and (d.mulai is null or d.mulai <= date_trunc('week', now() at time zone 'Asia/Makassar')::date + h - 1)
     and (d.sampai is null or d.sampai >= date_trunc('week', now() at time zone 'Asia/Makassar')::date + h - 1)
   order by h, d.id;
revoke all on table public.kk_perk from public, anon, authenticated, service_role;
grant select on public.kk_perk to anon, authenticated;

create or replace function public.kk__perk_kini() returns setof public.kk_perk_daftar
language sql stable security definer set search_path = public as $$
  select * from kk_perk_daftar where aktif and dihapus is null
     and extract(isodow from now() at time zone 'Asia/Makassar')::int = any(hari)
     and (mulai is null or mulai <= (now() at time zone 'Asia/Makassar')::date)
     and (sampai is null or sampai >= (now() at time zone 'Asia/Makassar')::date)
$$;

-- Pemakaian bulan ini (WITA), semua member.
create or replace function public.kk__perk_terpakai(p_perk bigint) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from kk_perk_log where perk_id = p_perk and hari >= date_trunc('month', now() at time zone 'Asia/Makassar')::date
$$;

-- Mencatat satu pemakaian: 'ok', 'sudah' (member ini hari ini), atau 'habis' (kuota bulan ini).
create or replace function public.kk__perk_catat(p kk_perk_daftar, p_member uuid, p_nota text, p_oleh uuid) returns text
language plpgsql security definer set search_path = public as $$
declare v_hari date := (now() at time zone 'Asia/Makassar')::date;
begin
  if p.kuota is not null then
    -- dua kasir bersamaan: yang kedua menunggu di sini, lalu menghitung ulang
    perform 1 from kk_perk_daftar where id = p.id for no key update;
    if not exists (select 1 from kk_perk_log where member_id = p_member and hari = v_hari and perk_id = p.id)
       and kk__perk_terpakai(p.id) >= p.kuota then return 'habis'; end if;
  end if;
  insert into kk_perk_log(member_id, hari, perk_id, jenis, nota, oleh) values (p_member, v_hari, p.id, p.jenis, p_nota, p_oleh)
    on conflict (member_id, hari, perk_id) do nothing;
  return case when found then 'ok' else 'sudah' end;
end $$;

-- Perk otomatis saat nota diklaim (pemicu kk_perk_klaim di sambutan.sql). Kuota habis = klaim tetap jalan tanpa bonus.
create or replace function public.kk__perk_klaim() returns trigger
language plpgsql security definer set search_path = public as $$
declare p kk_perk_daftar; n int;
begin
  for p in select * from kk__perk_kini() where jenis <> 'kasir' order by id loop
    continue when kk__perk_catat(p, new.claimed_by, new.nota, null) <> 'ok';
    if p.jenis = 'poin_ganda' then
      select pulls into n from kk_tiers where min_total <= new.total order by min_total desc limit 1;
      update kk_members set bank = bank + coalesce(n, 0) where user_id = new.claimed_by;
    else
      update kk_members set bonus_pulls = bonus_pulls + 1, perk_sisa = perk_sisa + 1 where user_id = new.claimed_by;
    end if;
  end loop;
  return new;
end $$;

-- Member: perk minggu ini + Paket Sambutan miliknya. 'dipakai' paling atas = semua perk hari ini sudah dipakai (untuk halaman lama).
create or replace function public.kk_perk_saya() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m kk_members; v_hari date := (now() at time zone 'Asia/Makassar')::date;
begin
  select * into m from kk_members where user_id = auth.uid();
  if not found then return null; end if;
  return jsonb_build_object(
    'minggu', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'hari', v.hari, 'jenis', d.jenis, 'judul', v.judul, 'detail', v.detail, 'sampai', v.sampai,
        'habis', coalesce(kk__perk_terpakai(d.id) >= d.kuota, false),
        'dipakai', v.hari = extract(isodow from v_hari) and exists (select 1 from kk_perk_log l where l.member_id = m.user_id and l.hari = v_hari and l.perk_id = d.id))
        order by v.hari, v.id) from kk_perk v join kk_perk_daftar d on d.id = v.id), '[]'::jsonb),
    'hari_ini', extract(isodow from v_hari)::int,
    'dipakai', coalesce((select bool_and(exists (select 1 from kk_perk_log l where l.member_id = m.user_id and l.hari = v_hari and l.perk_id = k.id)) from kk__perk_kini() k), false),
    'sambutan', case when m.sambutan_at is null then null else jsonb_build_object('at', m.sambutan_at,
       'poin', kk__prog('sambutan_poin', 0), 'tarikan', kk__prog('sambutan_tarikan', 0), 'kartu', kk__prog('sambutan_kartu', 0) > 0) end);
end $$;

-- Kasir: semua perk hari ini untuk satu member. 'perk', 'dipakai', 'otomatis' = perk pertama (yang ditandai kasir didahulukan), untuk halaman lama.
create or replace function public.kk_perk_status(p_phone text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m kk_members; v jsonb;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  select * into m from kk_members where user_id = kk__cari_member(p_phone);
  if not found then return null; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'judul', k.judul, 'detail', k.detail, 'otomatis', k.jenis <> 'kasir', 'dipakai', l.at is not null, 'dipakai_at', l.at,
      'habis', coalesce(kk__perk_terpakai(k.id) >= k.kuota, false), 'jenis', k.jenis) order by k.jenis <> 'kasir', k.id), '[]'::jsonb) into v
    from kk__perk_kini() k left join kk_perk_log l on l.member_id = m.user_id and l.perk_id = k.id and l.hari = (now() at time zone 'Asia/Makassar')::date;
  return jsonb_build_object('nickname', m.nickname, 'perks', v,
    'perk', case when v->0 is null then null else jsonb_build_object('jenis', case v->0->>'jenis' when 'kasir' then 'upsize' else v->0->>'jenis' end, 'judul', v->0->'judul', 'detail', v->0->'detail') end,
    'dipakai', coalesce((v->0->>'dipakai')::boolean, false), 'dipakai_at', v->0->'dipakai_at', 'otomatis', (v->0->>'otomatis')::boolean);
end $$;

-- Kasir menandai satu perk terpakai. p_perk kosong = perk pertama yang ditandai kasir (halaman lama).
drop function if exists public.kk_perk_pakai(text, text);
create or replace function public.kk_perk_pakai(p_phone text, p_nota text default null, p_perk bigint default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m kk_members; p kk_perk_daftar; v text;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  select * into p from kk__perk_kini() k where p_perk is null or k.id = p_perk order by k.jenis <> 'kasir', k.id limit 1;
  if not found then raise exception '%', case when p_perk is null then 'Hari ini tidak ada perk' else 'Perk itu tidak berlaku hari ini' end; end if;
  if p.jenis <> 'kasir' then raise exception 'Perk hari ini otomatis saat member mengklaim nota'; end if;
  select * into m from kk_members where user_id = kk__cari_member(p_phone) for update;
  if not found then raise exception 'Nomor itu belum terdaftar sebagai member'; end if;
  v := kk__perk_catat(p, m.user_id, nullif(trim(coalesce(p_nota, '')), ''), auth.uid());
  if v = 'sudah' then raise exception 'Perk hari ini sudah dipakai %', m.nickname; end if;
  if v = 'habis' then raise exception 'Kuota perk ini bulan ini sudah habis'; end if;
  return jsonb_build_object('nickname', m.nickname, 'judul', p.judul);
end $$;

-- ---------- Pengaturan (KHUSUS PEMILIK dengan sesi kuat; admin, manajer, dan kru ditolak) ----------
create or replace function public.kk_perk_semua() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'judul', judul, 'detail', detail, 'jenis', jenis, 'hari', hari, 'mulai', mulai, 'sampai', sampai,
    'kuota', kuota, 'terpakai', kk__perk_terpakai(id), 'aktif', aktif) order by id), '[]'::jsonb) from kk_perk_daftar where dihapus is null);
end $$;

create or replace function public.kk_perk_simpan(p_id bigint, p_judul text, p_detail text, p_jenis text, p_hari int[],
  p_mulai date default null, p_sampai date default null, p_kuota int default null, p_aktif boolean default true) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_judul text := trim(coalesce(p_judul, '')); v_detail text := trim(coalesce(p_detail, '')); v_hari int[]; v_id bigint;
begin
  if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;
  if length(v_judul) not between 1 and 40 then raise exception 'Judul perk 1 sampai 40 huruf'; end if;
  if length(v_detail) > 160 then raise exception 'Keterangan paling banyak 160 huruf'; end if;
  if p_jenis is null or p_jenis not in ('kasir','poin_ganda','tarikan_ekstra') then raise exception 'Jenis perk tidak dikenal'; end if;
  select array_agg(distinct h order by h) into v_hari from unnest(p_hari) h;
  if v_hari is null then raise exception 'Pilih minimal satu hari'; end if;
  if not v_hari <@ array[1,2,3,4,5,6,7] then raise exception 'Hari tidak sah'; end if;
  if p_sampai < p_mulai then raise exception 'Tanggal selesai sebelum tanggal mulai'; end if;
  if p_kuota not between 1 and 10000 then raise exception 'Kuota 1 sampai 10000, atau kosongkan'; end if;
  if p_id is null then
    insert into kk_perk_daftar(judul, detail, jenis, hari, mulai, sampai, kuota, aktif)
      values (v_judul, v_detail, p_jenis, v_hari, p_mulai, p_sampai, p_kuota, coalesce(p_aktif, true)) returning id into v_id;
  else
    update kk_perk_daftar set judul = v_judul, detail = v_detail, jenis = p_jenis, hari = v_hari, mulai = p_mulai, sampai = p_sampai,
      kuota = p_kuota, aktif = coalesce(p_aktif, true) where id = p_id and dihapus is null returning id into v_id;
    if v_id is null then raise exception 'Perk tidak ada'; end if;
  end if;
  return v_id;
exception when unique_violation then raise exception 'Perk yang sama sudah ada';
end $$;

create or replace function public.kk_perk_hapus(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;
  update kk_perk_daftar set dihapus = now() where id = p_id and dihapus is null;
  if not found then raise exception 'Perk tidak ada'; end if;
end $$;

-- Formulir lama (satu perk per hari). p_jenis kosong = hari itu tanpa perk. Perk yang berlaku di beberapa hari hanya kehilangan hari ini.
create or replace function public.kk_perk_set(p_hari int, p_jenis text, p_judul text default '', p_detail text default '') returns void
language plpgsql security definer set search_path = public as $$
declare d kk_perk_daftar; v_jenis text := case p_jenis when 'upsize' then 'kasir' else p_jenis end;
begin
  if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_hari is null or p_hari not between 1 and 7 then raise exception 'Hari tidak sah'; end if;
  select * into d from kk_perk_daftar where id = (select max(id) from kk_perk where hari = p_hari);
  if cardinality(d.hari) > 1 then
    update kk_perk_daftar set hari = array_remove(hari, p_hari) where id = d.id;
    d := null;
  end if;
  if coalesce(v_jenis, '') = '' then
    update kk_perk_daftar set dihapus = now() where id = d.id;
    return;
  end if;
  perform kk_perk_simpan(d.id, left(trim(p_judul), 40), left(trim(coalesce(p_detail, '')), 160), v_jenis, array[p_hari], d.mulai, d.sampai, d.kuota);
end $$;

revoke execute on function public.kk__perk_kini(), public.kk__perk_terpakai(bigint), public.kk__perk_klaim(),
  public.kk__perk_catat(public.kk_perk_daftar, uuid, text, uuid) from public, anon, authenticated, service_role;
revoke execute on function public.kk_perk_saya(), public.kk_perk_status(text), public.kk_perk_pakai(text, text, bigint), public.kk_perk_semua(),
  public.kk_perk_simpan(bigint, text, text, text, int[], date, date, int, boolean), public.kk_perk_hapus(bigint), public.kk_perk_set(int, text, text, text) from public, anon, service_role;
grant execute on function public.kk_perk_saya(), public.kk_perk_status(text), public.kk_perk_pakai(text, text, bigint), public.kk_perk_semua(),
  public.kk_perk_simpan(bigint, text, text, text, int[], date, date, int, boolean), public.kk_perk_hapus(bigint), public.kk_perk_set(int, text, text, text) to authenticated;
