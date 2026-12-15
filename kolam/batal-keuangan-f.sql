-- Batalkan kolam/keuangan-f.sql (gelombang f). Gelombang a–e tetap. Data acara, modal, utang, log baca ikut terhapus.
drop function if exists public.keu_sakelar_set(text, boolean), public.keu_neraca(), public.keu_gabungan(date), public.keu_pajak(int),
  public.keu_utang_bayar(bigint, bigint), public.keu_utang_tambah(text, bigint, date, text), public.keu_modal_tambah(text, bigint, text, int, date),
  public.keu_modal_daftar(), public.keu_acara_simpan(jsonb), public.keu_acara_daftar(int), public.keu_laporan_baca(date),
  public.keu_hak_saya(), public.keu_hak_set(uuid, int, int), public.keu_hak_daftar(), public.keu__tingkat();
drop table if exists public.keu_utang, public.keu_modal, public.keu_acara, public.keu_log_baca;
alter table public.kk_staff drop column if exists keu_sampai, drop column if exists keu_tingkat;
alter table public.keu_settings drop column if exists api_nyala, drop column if exists aset_nyala, drop column if exists neraca_nyala;
