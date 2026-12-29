-- Membatalkan kasir/qris.sql. Layar yang sudah memakai pos_qris_toko() akan menulis "Bayar di kasir", jadi kembalikan layarnya dulu.
-- Tabel pos_qris (riwayat) sengaja ditinggal, tertutup untuk semua orang.
drop function if exists public.pos_qris_kembali(int, int), public.pos_qris_ganti(text, int, text), public.pos_qris_periksa(text), public.pos_qris_riwayat(),
  public.pos_qris_toko(), public.pos__qris_simpan(jsonb, int, int), public.pos__qris_baca(text), public.pos__qris_crc(text), public.pos__qris_pecah(text);
