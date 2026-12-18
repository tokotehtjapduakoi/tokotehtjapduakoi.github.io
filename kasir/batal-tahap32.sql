-- Batal Tahap 32 (nota otomatis ke WA): hapus pemicu, fungsi, antrean (isi antrean ikut terhapus) dan setelan WA.
-- Tombol wa.me "Kirim nota ke WA" di kasir tetap jalan seperti sebelumnya.
begin;
drop trigger if exists pos_preorders_wa_nota on public.pos_preorders;
drop function if exists public.pos__wa_dari_pesanan();
drop function if exists public.pos_wa_status(text, text, text);
drop function if exists public.pos_wa_hasil(bigint, boolean, text, text, boolean);
drop function if exists public.pos_wa_ambil(int);
drop function if exists public.pos_wa_atur(jsonb);
drop function if exists public.pos_wa_laporan();
drop function if exists public.pos_wa_nota_kirim(uuid, text, text);
drop function if exists public.pos_wa_aktif();
drop function if exists public.pos__wa_antre(uuid, text, text, text);
drop function if exists public.pos__wa_hp(text);
drop table if exists public.pos_wa_queue;
alter table public.pos_settings drop constraint if exists pos_settings_wa_check;
alter table public.pos_settings drop column if exists wa_auto;
alter table public.pos_settings drop column if exists wa_daily_limit;
alter table public.pos_settings drop column if exists wa_monthly_cap;
alter table public.pos_settings drop column if exists wa_cost;
commit;
