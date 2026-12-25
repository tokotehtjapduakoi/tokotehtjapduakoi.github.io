-- Dompet Koi migrasi 4 (26 Des 2026): verifikasi 2 langkah dijaga di server.
-- Jalankan sekali di Supabase project Dompet Koi: SQL Editor > New query > tempel semua > Run.
-- Aman dijalankan ulang. Data tidak tersentuh. Akun yang BELUM memasang 2 langkah tidak merasakan perubahan apa pun.
-- Pasang ini DULU, baru halaman web. Batalkan: jalankan batal-migrasi-4.sql.
-- HP hilang dan kertas kunci juga hilang: Supabase > SQL Editor > delete from auth.mfa_factors where user_id = '<id akun>';
begin;
set local lock_timeout = '5s';

-- true = sesi ini sudah memasukkan kode, atau akunnya memang belum memasang 2 langkah.
create or replace function public.sudah_2_langkah() returns boolean
language sql security definer stable set search_path = '' as $$
  select coalesce(auth.jwt()->>'aal', '') = 'aal2'
    or not exists (select 1 from auth.mfa_factors where user_id = auth.uid() and status = 'verified');
$$;
revoke all on function public.sudah_2_langkah() from public, anon;
grant execute on function public.sudah_2_langkah() to authenticated;

-- Semua aturan baca/tulis dan fungsi lain melewati dua fungsi ini (is_owner dan can_write memakai my_role).
create or replace function public.is_member(h uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select public.sudah_2_langkah() and exists (select 1 from members where household_id = h and user_id = auth.uid());
$$;
create or replace function public.my_role(h uuid) returns text
language sql security definer stable set search_path = public as $$
  select role from members where household_id = h and user_id = auth.uid() and public.sudah_2_langkah();
$$;

-- Catatan Laporan ikut cadangan harian (.github/workflows/backup.yml).
grant select on public.insights to service_role;
commit;
