-- Batalkan Kartu Tjap Kunjungan (kolam/cap.sql). Voucher yang sudah keluar tetap ada di Hadiahku.
drop trigger if exists kk_cap_klaim on public.kk_receipts;
drop function if exists public.kk__cap_klaim();
drop trigger if exists kk_cap_void on public.kk_receipts;
drop function if exists public.kk__cap_void();
drop function if exists public.kk_cap_saya();
drop table if exists public.kk_cap_log;
alter table public.kk_members drop column if exists cap;
alter table public.kk_members drop column if exists cap_kartu;
alter table public.kk_settings drop column if exists cap_hadiah;
delete from public.kk_program where key in ('cap_aktif', 'cap_target', 'cap_min');
