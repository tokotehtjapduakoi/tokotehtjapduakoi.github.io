-- Pembatal kolam/main-hitung.sql: pemicu, fungsi, dan semua hitungan main dihapus. Game dan ruang online tetap jalan.
begin;
set local lock_timeout = '5s';
drop function if exists public.kk__main_ruang() cascade;   -- hanya pemicu kk_main_hitung yang bergantung padanya
drop function if exists public.kk_main_catat(text);
drop function if exists public.kk_main_laporan();
drop function if exists public.kk__main_tambah(text, boolean);
drop table if exists public.kk_main_hitung;
commit;
