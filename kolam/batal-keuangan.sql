-- Batalkan kolam/keuangan.sql (keuangan pemilik gelombang a+b). Fungsi & tabel Kasir tidak disentuh.
-- PERHATIAN: tabel keu_* ikut terhapus (catatan kas di tangan, biaya bulanan, tutup buku). Ekspor dulu bila perlu.
drop function if exists public.keu_mingguan(), public.keu_tutup_buku(date), public.keu_laba_rugi(date), public.keu__hitung(date),
  public.keu_biaya_hapus(bigint), public.keu_biaya_tambah(date, text, bigint, text), public.keu_kas_status(),
  public.keu_kas_hapus(bigint), public.keu_kas_hitung(bigint), public.keu_kas_catat(text, bigint, text, text, date),
  public.keu_settings_set(jsonb), public.keu_settings_get(), public.keu__kas_saldo(), public.keu__terbuka(date), public.keu__pemilik();
drop table if exists public.keu_tutup, public.keu_biaya, public.keu_kas, public.keu_settings;
