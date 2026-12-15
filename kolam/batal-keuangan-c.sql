-- Batalkan kolam/keuangan-c.sql (gelombang c). Gelombang a+b (kolam/keuangan.sql) tetap.
-- PERHATIAN: tabel tagihan rutin, anggaran, dan dana cadangan ikut terhapus. Biaya yang sudah dicatat di keu_biaya tetap ada.
drop function if exists public.keu_pagi(), public.keu__rp(bigint), public.keu_rencana(), public.keu_saldo_usaha_set(bigint, int),
  public.keu_cadangan_catat(text, bigint, text), public.keu_anggaran_set(text, numeric, bigint), public.keu_rutin_bayar(bigint, date),
  public.keu_rutin_hapus(bigint), public.keu_rutin_simpan(jsonb), public.keu__dasar(), public.keu__biaya_tetap();
drop table if exists public.keu_cadangan, public.keu_anggaran, public.keu_rutin_bayar, public.keu_rutin;
alter table public.keu_settings drop column if exists saldo_usaha_at, drop column if exists saldo_usaha, drop column if exists cadangan_target_bulan;
