-- =====================================================================
-- KOLAM KOI: PAKET SAMBUTAN + PERK MINGGUAN (5 Des 2026, menunggu oke pemilik)
-- Jalankan SETELAH kolam/setup.sql. Aman dijalankan ulang. Batal: kolam/batal-sambutan.sql.
-- Semua angka di bawah DRAF: pemilik mengubahnya di Admin Kolam Koi -> Member -> Program member.
-- Biaya upsize gratis: cek di file HPP pribadi pemilik (angka HPP tidak ditulis di repo).
-- =====================================================================

-- ---------- Paket Sambutan ----------
insert into public.kk_program(key, value, note) values
 ('sambutan_poin', 10, 'Paket Sambutan: poin awal member baru (hadiah pertama 12 poin)'),
 ('sambutan_tarikan', 1, 'Paket Sambutan: tarikan gacha gratis'),
 ('sambutan_kartu', 1, 'Paket Sambutan: 1 = kartu Kohaku pembuka masuk koleksi, 0 = tidak'),
 ('sambutan_sampai', 20261231, 'Paket Sambutan untuk yang daftar sampai tanggal ini (TTTTBBHH, WITA). 0 = mati')
on conflict (key) do nothing;
alter table public.kk_members add column if not exists sambutan_at timestamptz;
-- Asal tarikan bonus, supaya tercatat terpisah di kk_pulls (nota 'SAMBUTAN' / 'PERK-TARIKAN' / 'BONUS-POSTING').
-- bonus_pulls tetap jumlah total yang tampil di halaman member.
alter table public.kk_members add column if not exists sambutan_sisa integer not null default 0;
alter table public.kk_members add column if not exists perk_sisa integer not null default 0;

-- Sekali per member: dipicu saat baris member dibuat (daftar), jadi daftar ganda / kirim 2x tidak memberi dua kali
-- (nomor HP unik di kk_members; sambutan_at dicek ulang).
create or replace function public.kk__sambutan() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_sampai int := kk__prog('sambutan_sampai', 0);
begin
  if v_sampai <= 0 or to_char(now() at time zone 'Asia/Makassar', 'YYYYMMDD')::int > v_sampai then return new; end if;
  update kk_members set bank = bank + greatest(kk__prog('sambutan_poin', 0), 0),
         bonus_pulls = bonus_pulls + greatest(kk__prog('sambutan_tarikan', 0), 0),
         sambutan_sisa = sambutan_sisa + greatest(kk__prog('sambutan_tarikan', 0), 0), sambutan_at = now()
   where user_id = new.user_id and sambutan_at is null;
  if found and kk__prog('sambutan_kartu', 0) > 0 and exists (select 1 from kk_cards where id = 'kohaku') then
    insert into kk_inventory(member_id, card_id, qty) values (new.user_id, 'kohaku', 1)
      on conflict (member_id, card_id) do update set qty = kk_inventory.qty + 1;
    insert into kk_collection(member_id, card_id) values (new.user_id, 'kohaku') on conflict do nothing;
  end if;
  return new;
end $$;
revoke execute on function public.kk__sambutan() from public, anon, authenticated;
drop trigger if exists kk_sambutan on public.kk_members;
create trigger kk_sambutan after insert on public.kk_members for each row execute function public.kk__sambutan();

-- ---------- Perk mingguan (hari ISO: 1 = Senin ... 7 = Minggu) ----------
create table if not exists public.kk_perk(
  hari int primary key check (hari between 1 and 7),
  jenis text not null check (jenis in ('upsize','poin_ganda','tarikan_ekstra')),
  judul text not null,
  detail text not null default '',
  aktif boolean not null default true
);
insert into public.kk_perk(hari, jenis, judul, detail) values
 (1, 'upsize', 'Upsize gratis', 'SIZE M jadi SIZE L, 1x per member. Tidak digabung dengan voucher Upgrade ke SIZE L di minuman yang sama. Tunjukkan Kolam Koi ke kasir.'),
 (3, 'poin_ganda', 'Poin ganda', 'Nota pertama yang kamu klaim hari ini dapat poin tambahan sebanyak jumlah tarikannya.'),
 (4, 'tarikan_ekstra', 'Tarikan ekstra', 'Klaim nota hari ini: +1 tarikan gacha bonus.')
on conflict (hari) do nothing;

-- Satu perk per member per hari.
create table if not exists public.kk_perk_log(
  member_id uuid not null references public.kk_members(user_id) on delete cascade,
  hari date not null,
  jenis text not null,
  nota text,
  oleh uuid references auth.users(id) on delete set null,
  at timestamptz not null default now(),
  primary key (member_id, hari)
);
alter table public.kk_perk enable row level security;
alter table public.kk_perk_log enable row level security;
drop policy if exists baca on public.kk_perk;
create policy baca on public.kk_perk for select using (true);
drop policy if exists baca on public.kk_perk_log;
create policy baca on public.kk_perk_log for select using (member_id = auth.uid() or public.kk_is_staff());
grant select on public.kk_perk to anon, authenticated;
grant select on public.kk_perk_log to authenticated;
revoke insert, update, delete, truncate on public.kk_perk, public.kk_perk_log from public, anon, authenticated;

create or replace function public.kk__perk_hari_ini() returns public.kk_perk
language sql stable security definer set search_path = public as $$
  select * from kk_perk where aktif and hari = extract(isodow from now() at time zone 'Asia/Makassar')::int
$$;
revoke execute on function public.kk__perk_hari_ini() from public, anon, authenticated;

-- Poin ganda & tarikan ekstra: otomatis saat nota diklaim (kk_claim / kk_claim_code) di hari perk-nya.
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
revoke execute on function public.kk__perk_klaim() from public, anon, authenticated;
drop trigger if exists kk_perk_klaim on public.kk_receipts;
create trigger kk_perk_klaim after update of claimed_by on public.kk_receipts for each row
  when (old.claimed_by is null and new.claimed_by is not null) execute function public.kk__perk_klaim();

-- Tarikan bonus: sama seperti kolam/setup.sql, hanya label notanya mengikuti asal tarikan (sambutan dulu, lalu perk,
-- lalu bonus posting/ulang tahun). Peluang & pity tetap dari kk__pulls yang sama. Batal: kolam/batal-sambutan.sql.
create or replace function public.kk_pull_bonus() returns jsonb
language plpgsql security definer set search_path = public as $$
declare m kk_members; res jsonb; v_label text;
begin
  select * into m from kk_members where user_id = auth.uid() for update;
  if not found then raise exception 'Masuk sebagai member dulu'; end if;
  if m.bonus_pulls < 1 then raise exception 'Tidak ada tarikan bonus'; end if;
  v_label := case when m.sambutan_sisa > 0 then 'SAMBUTAN' when m.perk_sisa > 0 then 'PERK-TARIKAN' else 'BONUS-POSTING' end;
  update kk_members set bonus_pulls = bonus_pulls - 1,
         sambutan_sisa = sambutan_sisa - (v_label = 'SAMBUTAN')::int, perk_sisa = perk_sisa - (v_label = 'PERK-TARIKAN')::int
   where user_id = m.user_id;
  res := kk__pulls(m.user_id, 1, v_label);
  return jsonb_build_object('status', 'ok', 'pulls', 1, 'cards', res->'cards', 'secret', (res->>'secret')::boolean);
end $$;

-- Member: perk minggu ini + Paket Sambutan miliknya.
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

-- Kasir: perk hari ini untuk satu member (dicari dari nomor HP) dan apakah sudah dipakai.
create or replace function public.kk_perk_status(p_phone text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m kk_members; p kk_perk := kk__perk_hari_ini(); l kk_perk_log;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  select * into m from kk_members where phone = p_phone;
  if not found then return null; end if;
  select * into l from kk_perk_log where member_id = m.user_id and hari = (now() at time zone 'Asia/Makassar')::date;
  return jsonb_build_object('nickname', m.nickname,
    'perk', case when p.hari is null then null else jsonb_build_object('jenis', p.jenis, 'judul', p.judul, 'detail', p.detail) end,
    'dipakai', l.member_id is not null, 'dipakai_at', l.at, 'otomatis', p.jenis in ('poin_ganda', 'tarikan_ekstra'));
end $$;

-- Kasir menandai upsize gratis terpakai (sekali per member per hari). Poin ganda & tarikan ekstra otomatis.
create or replace function public.kk_perk_pakai(p_phone text, p_nota text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m kk_members; p kk_perk := kk__perk_hari_ini();
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if p.hari is null then raise exception 'Hari ini tidak ada perk'; end if;
  if p.jenis <> 'upsize' then raise exception 'Perk hari ini otomatis saat member mengklaim nota'; end if;
  select * into m from kk_members where phone = p_phone for update;
  if not found then raise exception 'Nomor itu belum terdaftar sebagai member'; end if;
  insert into kk_perk_log(member_id, hari, jenis, nota, oleh)
    values (m.user_id, (now() at time zone 'Asia/Makassar')::date, p.jenis, nullif(trim(coalesce(p_nota, '')), ''), auth.uid())
    on conflict (member_id, hari) do nothing;
  if not found then raise exception 'Perk hari ini sudah dipakai %', m.nickname; end if;
  return jsonb_build_object('nickname', m.nickname, 'judul', p.judul);
end $$;

-- ---------- Pengaturan (KHUSUS PEMILIK + 2 langkah; peran admin tidak pernah boleh) ----------
create or replace function public.kk__pemilik_mfa() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from kk_staff where user_id = auth.uid() and role = 'pemilik') and coalesce(auth.jwt()->>'aal', '') = 'aal2'
$$;
revoke execute on function public.kk__pemilik_mfa() from public, anon, authenticated;

create or replace function public.kk_program_set(p_key text, p_value int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_key not in ('sambutan_poin','sambutan_tarikan','sambutan_kartu','sambutan_sampai') then raise exception 'Angka ini tidak diatur di sini'; end if;
  if p_value is null or p_value < 0 or (p_key in ('sambutan_poin','sambutan_tarikan') and p_value > 100) or (p_key = 'sambutan_kartu' and p_value > 1)
     then raise exception 'Angka tidak wajar'; end if;
  if p_key = 'sambutan_sampai' and p_value <> 0 and to_date(p_value::text, 'YYYYMMDD') is null then raise exception 'Tanggal tidak sah'; end if;
  update kk_program set value = p_value where key = p_key;
end $$;

-- p_jenis null/'' = hari itu tanpa perk.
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

revoke execute on function public.kk_perk_saya(), public.kk_perk_status(text), public.kk_perk_pakai(text, text),
  public.kk_program_set(text, int), public.kk_perk_set(int, text, text, text) from public, anon;
grant execute on function public.kk_perk_saya(), public.kk_perk_status(text), public.kk_perk_pakai(text, text),
  public.kk_program_set(text, int), public.kk_perk_set(int, text, text, text) to authenticated;
