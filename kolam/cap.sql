-- =====================================================================
-- KOLAM KOI: KARTU TJAP KUNJUNGAN (8 Des 2026, menunggu oke pemilik; 9 Des: cap gratis awal 3 -> 5)
-- Jalankan SETELAH kolam/setup.sql (dan kasir/setup.sql bila ada). Aman diulang. Batal: kolam/batal-cap.sql.
--
-- Aturan (keputusan pemilik 8 Des):
--  * 10 cap = 1 voucher Teh Tarik Tjap Dua Koi SIZE M gratis di Hadiahku (dipakai di Kasir lewat kode TK-, sama seperti hadiah lain).
--  * Kartu pertama mulai dari 5 cap gratis: member baru DAN member lama saat file ini pertama dijalankan.
--    Setelah penuh, kartu berikutnya mulai dari 0.
--  * 1 cap per kunjungan: nota yang diklaim (kode atau nota lama) dengan total minimal cap_min, maksimal 1 cap per hari (WITA).
--  * Cap TAMBAHAN: tarikan gacha, level, perk, ajak teman, bonus posting, ulang tahun tidak berubah.
--  * Semua hitungan di server (trigger saat nota diklaim). HP hanya membaca lewat kk_cap_saya().
--  * Pemilik bisa mematikan: Table Editor > kk_program > cap_aktif = 0. Angka lain: cap_target, cap_min.
-- =====================================================================

-- default 5 = kartu pertama (member lama ikut dapat 5 saat kolom ini dibuat)
alter table public.kk_members add column if not exists cap integer not null default 5;
alter table public.kk_members add column if not exists cap_kartu integer not null default 0;

insert into public.kk_program(key, value, note) values
  ('cap_aktif', 1, 'Kartu Tjap Kunjungan: 1 = jalan, 0 = berhenti memberi cap'),
  ('cap_target', 10, 'Jumlah cap untuk 1 hadiah'),
  ('cap_min', 20000, 'Total nota minimal (Rp) untuk 1 cap')
on conflict (key) do nothing;
alter table public.kk_settings add column if not exists cap_hadiah text not null default 'Teh Tarik Tjap Dua Koi SIZE M gratis';

create table if not exists public.kk_cap_log(
  member_id uuid not null references public.kk_members(user_id) on delete cascade,
  hari date not null,
  nota text not null,
  at timestamptz not null default now(),
  primary key (member_id, hari)
);
alter table public.kk_cap_log enable row level security;
drop policy if exists baca on public.kk_cap_log;
create policy baca on public.kk_cap_log for select using (member_id = auth.uid() or public.kk_is_staff());
grant select on public.kk_cap_log to authenticated;
revoke insert, update, delete, truncate on public.kk_cap_log from public, anon, authenticated;

-- Saat nota diklaim (kk__draw mengisi claimed_by): 1 cap per hari; penuh -> voucher + kartu baru dari 0.
create or replace function public.kk__cap_klaim() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_target int := greatest(1, kk__prog('cap_target', 10)); v_cap int;
begin
  if kk__prog('cap_aktif', 1) <> 1 or new.total < kk__prog('cap_min', 20000) then return new; end if;
  insert into kk_cap_log(member_id, hari, nota)
    values (new.claimed_by, (now() at time zone 'Asia/Makassar')::date, new.nota)
    on conflict (member_id, hari) do nothing;
  if not found then return new; end if;
  update kk_members set cap = cap + 1 where user_id = new.claimed_by returning cap into v_cap;
  if v_cap >= v_target then
    perform kk__give_bonus(new.claimed_by, coalesce((select cap_hadiah from kk_settings where id = 1), 'Teh Tarik Tjap Dua Koi SIZE M gratis') || ' · kartu cap');
    update kk_members set cap = 0, cap_kartu = cap_kartu + 1 where user_id = new.claimed_by;
  end if;
  return new;
end $$;
revoke execute on function public.kk__cap_klaim() from public, anon, authenticated;
drop trigger if exists kk_cap_klaim on public.kk_receipts;
create trigger kk_cap_klaim after update of claimed_by on public.kk_receipts for each row
  when (old.claimed_by is null and new.claimed_by is not null) execute function public.kk__cap_klaim();

-- Nota di-void kasir (kasir/setup.sql menurunkan trx/spent & menarik kartu): cap dari nota itu ikut dicabut.
-- Bila cap itu sudah menggenapkan kartu (voucher sudah keluar), voucher tetap; kartu baru tidak dikurangi di bawah 0.
create or replace function public.kk__cap_void() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from kk_cap_log where nota = new.nota and member_id = new.claimed_by;
  if found then update kk_members set cap = greatest(cap - 1, 0) where user_id = new.claimed_by; end if;
  return new;
end $$;
revoke execute on function public.kk__cap_void() from public, anon, authenticated;
drop trigger if exists kk_cap_void on public.kk_receipts;
create trigger kk_cap_void after update of voided_at on public.kk_receipts for each row
  when (old.voided_at is null and new.voided_at is not null and new.claimed_by is not null) execute function public.kk__cap_void();

-- Member: isi kartu cap miliknya.
create or replace function public.kk_cap_saya() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m kk_members;
begin
  select * into m from kk_members where user_id = auth.uid();
  if not found then return null; end if;
  return jsonb_build_object('aktif', kk__prog('cap_aktif', 1) = 1, 'cap', m.cap, 'target', greatest(1, kk__prog('cap_target', 10)),
    'kartu', m.cap_kartu, 'min', kk__prog('cap_min', 20000),
    'hadiah', coalesce((select cap_hadiah from kk_settings where id = 1), 'Teh Tarik Tjap Dua Koi SIZE M gratis'),
    'hari_ini', exists (select 1 from kk_cap_log where member_id = m.user_id and hari = (now() at time zone 'Asia/Makassar')::date));
end $$;
revoke execute on function public.kk_cap_saya() from public, anon;
grant execute on function public.kk_cap_saya() to authenticated;
