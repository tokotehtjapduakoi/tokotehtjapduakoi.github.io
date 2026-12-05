-- Batalkan kolam/sambutan.sql. Poin, tarikan, dan kartu yang sudah diterima member TIDAK ditarik kembali.
drop trigger if exists kk_sambutan on public.kk_members;
drop trigger if exists kk_perk_klaim on public.kk_receipts;
drop function if exists public.kk__sambutan();
drop function if exists public.kk__perk_klaim();
drop function if exists public.kk_perk_saya();
drop function if exists public.kk_perk_status(text);
drop function if exists public.kk_perk_pakai(text, text);
drop function if exists public.kk_program_set(text, int);
drop function if exists public.kk_perk_set(int, text, text, text);
drop function if exists public.kk__perk_hari_ini();
drop function if exists public.kk__pemilik_mfa();
drop table if exists public.kk_perk_log;
drop table if exists public.kk_perk;
delete from public.kk_program where key in ('sambutan_poin','sambutan_tarikan','sambutan_kartu','sambutan_sampai');
-- kolom kk_members.sambutan_at dibiarkan (catatan siapa yang sudah menerima)
