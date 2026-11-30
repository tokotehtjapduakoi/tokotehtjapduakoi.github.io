-- Membatalkan Tahap 14 (kode undangan karyawan, keluarkan karyawan, status keamanan).
-- Data staf, shift, dan nota tidak tersentuh. Karyawan yang sudah bergabung tetap terdaftar.
begin;
drop function if exists public.pos_staff_invite_create(text);
drop function if exists public.pos_staff_join(text, text);
drop function if exists public.pos_staff_join(text, text, text);
drop function if exists public.pos_staff_remove(uuid, text, boolean);
drop function if exists public.pos_security_status();
drop table if exists public.pos_staff_join_tries;
drop table if exists public.pos_staff_invites;
commit;
