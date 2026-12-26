-- Batal kasir/antrean-online.sql: /menu kembali berhenti di "Diterima kasir". Tidak ada data pesanan yang hilang.
begin;
drop function if exists public.pos_preorder_antrean(text, text);
drop function if exists public.pos_antrean_online_set(boolean, int);
delete from public.kk_program where key in ('antrean_online', 'antrean_online_menit');
commit;
