-- Membatalkan isi/setup.sql: halaman kembali memakai isi bawaan di kode.
-- Tabel (draf dan riwayat) sengaja ditinggal supaya tulisan pemilik tidak hilang; tanpa fungsi, tabelnya tertutup untuk semua orang.
drop function if exists public.isi_kembalikan(text, int), public.isi__pasang(jsonb, text[], jsonb), public.isi_riwayat(text), public.isi_terbitkan(text, int),
  public.isi_draf_simpan(text, jsonb, int), public.isi_draf(text), public.isi_baca(text), public.isi__versi_baru(text, jsonb, int),
  public.isi__beda(jsonb, jsonb), public.isi__terbit(text), public.isi__buka(text, boolean), public.isi__periksa(text, jsonb, boolean);
