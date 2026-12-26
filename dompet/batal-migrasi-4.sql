-- Kalau migrasi-5.sql terpasang, jalankan batal-migrasi-5.sql dulu.
-- Membatalkan migrasi-4.sql: kode 2 langkah tidak lagi diwajibkan server. Data tidak tersentuh.
-- Izin baca insights untuk cadangan sengaja dibiarkan: kalau dicabut, cadangan harian Dompet gagal.
begin;
create or replace function public.is_member(h uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from members where household_id = h and user_id = auth.uid());
$$;
create or replace function public.my_role(h uuid) returns text
language sql security definer stable set search_path = public as $$
  select role from members where household_id = h and user_id = auth.uid();
$$;
drop function if exists public.sudah_2_langkah();
commit;
