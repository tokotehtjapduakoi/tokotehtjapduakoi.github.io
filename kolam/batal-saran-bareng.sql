-- Batal kolam/saran-bareng.sql
begin;
drop function if exists public.koi_saran_bareng(text[]);
delete from public.kk_program where key = 'saran_bareng_aktif';
commit;
