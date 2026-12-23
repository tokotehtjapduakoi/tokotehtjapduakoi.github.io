-- Batalkan kolam/hadiah-atur.sql (alat atur hadiah di Admin Kolam). Hanya membuang 2 fungsi; isi kk_rewards tidak disentuh.
drop function if exists public.kk_hadiah_simpan(integer, integer, text, text);
drop function if exists public.kk_hadiah_hapus(integer);
