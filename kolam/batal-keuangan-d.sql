-- Batalkan kolam/keuangan-d.sql (gelombang d). Gelombang a+b dan c tetap.
drop function if exists public.keu_perkiraan_set(boolean), public.keu_simulasi(bigint, int, numeric), public.keu_analisa(int),
  public.keu_cocok_catat(date, text, bigint, text), public.keu_cocok_hari(date), public.keu__kelompok(text, text);
drop table if exists public.keu_cocok;
alter table public.keu_settings drop column if exists perkiraan_nyala;
