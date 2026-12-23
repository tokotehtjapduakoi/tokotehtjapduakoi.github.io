-- Batal booth/email-tamu.sql
begin;
drop function if exists public.booth_email_tamu(text);
notify pgrst, 'reload schema';
commit;
