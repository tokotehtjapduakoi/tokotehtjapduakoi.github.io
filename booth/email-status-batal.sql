-- Batal booth/email-status.sql. Pasang kembali kirim-kenangan versi 4 LEBIH DULU (versi baru memanggil fungsi ini).
begin;
drop function if exists public.booth_email_mulai(text, text, boolean);
drop function if exists public.booth_email_selesai(text, text, boolean, boolean);
drop function if exists public.booth_email_status(text, text);
drop table if exists public.booth_email_kiriman;
notify pgrst, 'reload schema';
commit;
