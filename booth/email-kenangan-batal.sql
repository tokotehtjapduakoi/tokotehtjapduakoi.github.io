-- Batal booth/email-kenangan.sql
begin;
drop function if exists public.booth_email_catat(text);
alter table public.booth_memories drop column if exists email_kirim;
notify pgrst, 'reload schema';
commit;
