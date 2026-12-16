-- Batal stok gelombang (a2): pesanan, utang, retur. Pesanan yang belum tiba jadi draf biasa; stok retur tetap tercatat (gerak koreksi).
drop function if exists public.pos_stok_po_buat(jsonb);
drop function if exists public.pos_stok_draf_bayar(bigint, text, date);
drop function if exists public.pos_stok_po_tiba(bigint);
drop function if exists public.pos_stok_utang_list();
drop function if exists public.pos_stok_utang_lunas(bigint);
drop function if exists public.pos_stok_retur(bigint, jsonb, integer, text);
drop table if exists public.pos_stock_returns;
update public.pos_stock_drafts set status = 'draf' where status = 'dipesan';
alter table public.pos_stock_drafts drop constraint if exists pos_stock_drafts_bayar_ok;
alter table public.pos_stock_drafts drop column if exists perkiraan_tiba, drop column if exists bayar, drop column if exists jatuh_tempo, drop column if exists lunas_at;
alter table public.pos_stock_drafts drop constraint if exists pos_stock_drafts_status_check;
alter table public.pos_stock_drafts add constraint pos_stock_drafts_status_check check (status in ('draf','disetujui','ditolak'));
