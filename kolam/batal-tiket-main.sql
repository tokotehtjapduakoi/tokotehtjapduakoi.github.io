-- Pembatal kolam/tiket-main.sql. Menghapus semua Tiket Main (juga yang sudah terjual dan belum ditukar); tidak menyentuh tabel lain.
drop function if exists public.kk_tiket_saya();
drop function if exists public.kk_tiket_tukar(text);
drop function if exists public.kk_tiket_buat(integer, text, text);
drop function if exists public.kk_tiket_daftar();
drop function if exists public.kk_tiket_batal(text);
drop table if exists public.kk_tiket_coba;
drop table if exists public.kk_tiket_main;
