-- Membatalkan kolam/sumber.sql (penghitung sumber kunjungan). Data hitungan ikut terhapus.
drop function if exists public.kk_sumber_ringkas();
drop function if exists public.kk_catat_sumber(text, text, text);
drop table if exists public.kk_sumber_log;
drop table if exists public.kk_sumber_daftar;
