-- Dompet Koi migrasi 5 (26 Des 2026): ganti nama panggilan juga perlu kode 2 langkah (bila akunnya memasang).
-- Jalankan sesudah migrasi-4.sql. Aman dijalankan ulang. Data tidak tersentuh. Batalkan: batal-migrasi-5.sql.
begin;
set local lock_timeout = '5s';
alter policy mem_update_self on public.members
  using (user_id = auth.uid() and public.sudah_2_langkah())
  with check (user_id = auth.uid() and public.sudah_2_langkah());
commit;
