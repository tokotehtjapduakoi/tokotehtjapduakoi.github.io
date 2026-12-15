-- Batalkan kolam/keuangan-e.sql (gelombang e). Gelombang a–d tetap. Draf & catatan pinjam ikut terhapus.
drop function if exists public.keu_pinjam_selesai(bigint, text), public.keu_pinjam_catat(text, bigint, text), public.keu_pinjam_daftar(),
  public.keu_draf_putus(bigint, boolean), public.keu_draf_daftar(), public.keu_ringkas_claude(date, date),
  public.keu_draf_tambah(text, bigint, text, text, date, text, text);
drop table if exists public.keu_pinjam, public.keu_draf;
