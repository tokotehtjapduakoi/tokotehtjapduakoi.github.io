-- Membatalkan migrasi-3.sql: aplikasi tidak bisa lagi membaca Catatan Claude (kartunya hilang dari Laporan).
-- Isi catatan dan angka titik impas sengaja TIDAK dihapus. Hapus manual kalau benar-benar yakin:
--   drop table public.insights;
--   alter table public.households drop column shop_breakeven_daily;
begin;
drop policy if exists insights_read on public.insights;
revoke all on table public.insights from anon, authenticated;
commit;
