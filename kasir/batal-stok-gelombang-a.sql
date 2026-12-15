-- Batal stok gelombang (a): hapus draf terima barang dan ingatan merek.
-- Stok yang SUDAH disetujui tetap ada (pergerakan 'masuk' biasa) dan harga per satuan tidak dikembalikan;
-- harga lama bisa dilihat di pos_audit (action 'harga').
drop function if exists public.pos_stok_draf_tambah(jsonb);
drop function if exists public.pos_stok_draf_ubah(bigint, jsonb);
drop function if exists public.pos_stok_draf_list();
drop function if exists public.pos_stok_draf_setujui(bigint);
drop function if exists public.pos_stok_draf_tolak(bigint);
drop function if exists public.pos_stok_draf_tandai_dompet(bigint);
drop function if exists public.pos_stok_cari_bahan(text);
drop function if exists public.pos__draf_baris(jsonb);
drop table if exists public.pos_stock_drafts;
drop table if exists public.pos_ingredient_aliases;
drop function if exists public.pos_stok_hpp_cara_set(text);
alter table public.pos_settings drop constraint if exists pos_settings_hpp_cara_ok;
alter table public.pos_settings drop column if exists hpp_cara;
