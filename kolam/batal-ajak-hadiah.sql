-- Batal kolam/ajak-hadiah.sql. Nama hadiah yang sedang berlaku tetap; hanya isian Admin dan bacaan publiknya yang hilang.
begin;
drop function if exists public.kk_ajak_publik();
drop function if exists public.kk_ajak_hadiah_simpan(text, text, boolean);
drop function if exists public.kk_ajak_hadiah_baca();
drop function if exists public.kk__ajak_hadiah();
alter table public.kk_settings drop column if exists ajak_hadiah_lama;
commit;
