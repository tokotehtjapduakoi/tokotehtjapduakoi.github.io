drop function if exists public.pos_stok_besok_beli();
drop function if exists public.pos_stok_untuk_kasir();
drop function if exists public.pos_stok_porsi_menipis_set(int);
alter table public.pos_settings drop constraint if exists pos_settings_porsi_menipis_ok;
alter table public.pos_settings drop column if exists porsi_menipis;
