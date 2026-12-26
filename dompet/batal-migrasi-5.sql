-- Membatalkan migrasi-5.sql. Jalankan ini SEBELUM batal-migrasi-4.sql.
begin;
alter policy mem_update_self on public.members using (user_id = auth.uid()) with check (user_id = auth.uid());
commit;
