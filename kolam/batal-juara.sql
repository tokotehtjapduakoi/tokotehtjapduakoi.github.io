-- Pembatal kolam/juara.sql. Menghapus skor dan daftar hadiah Papan Juara; tidak menyentuh tabel lain.
drop function if exists public.kk_juara_catat(text, text, integer);
drop function if exists public.kk_juara_papan(text);
drop function if exists public.kk_juara_hadiah_baca();
drop function if exists public.kk_juara_hadiah_simpan(bigint, integer, text, integer, integer, integer, boolean);
drop function if exists public.kk_juara_hadiah_hapus(bigint);
drop function if exists public.kk__juara_atur();
drop table if exists public.kk_juara_skor;
drop table if exists public.kk_juara_hadiah;
