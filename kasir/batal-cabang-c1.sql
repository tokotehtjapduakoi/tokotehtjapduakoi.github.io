-- Batalkan Banyak cabang C1. Aman selama C2 belum terpasang (belum ada tabel lain yang memakai cabang).
-- Catatan audit di pos_audit tetap disimpan.
begin;
drop function if exists public.pos_staff_cabang_set(uuid, int[], boolean);
drop function if exists public.pos_device_cabang_set(text, int);
drop function if exists public.pos_cabang_save(jsonb);
drop function if exists public.pos_cabang_list();
drop function if exists public.pos_cabang_publik();
drop function if exists public.pos_cabang_saya(text);
drop function if exists public.pos__cabang_saya(text);
drop function if exists public.pos_cabang_boleh(int);
drop function if exists public.pos__cabang_boleh(uuid, int);
drop table if exists public.kk_staff_cabang;
alter table public.pos_devices drop column if exists cabang_id;
alter table public.booth_devices drop column if exists cabang_id;
drop table if exists public.pos_cabang;
commit;
