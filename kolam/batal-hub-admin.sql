-- Batalkan kolam/hub-admin.sql: semua admin kembali jadi kasir, kk_is_owner() kembali "hanya pemilik".
-- Riwayat di pos_audit tidak dihapus.
update public.kk_staff set role = 'kasir' where role = 'admin';
create or replace function public.kk_is_owner() returns boolean
language sql stable security definer set search_path = public as
$$ select exists(select 1 from kk_staff where user_id = auth.uid() and role = 'pemilik') $$;
drop function if exists public.kk_set_peran(uuid, text, jsonb);
drop function if exists public.kk_set_peran(uuid, text, text[]);
drop function if exists public.kk_peran_log();
drop function if exists public.kk_peran_saya();
drop function if exists public.kk__modul(text);
drop function if exists public.kk__khusus_pemilik();
alter table public.kk_staff drop constraint if exists kk_staff_modules_check;
alter table public.kk_staff drop column if exists modules;
alter table public.kk_staff drop constraint if exists kk_staff_role_check;
alter table public.kk_staff add constraint kk_staff_role_check check (role in ('pemilik','kasir'));
drop trigger if exists pos_void_admin_guard on public.pos_void_requests;
drop function if exists public.pos__void_admin_guard();
drop function if exists public.pos_admin_void_max_set(int);
alter table public.pos_settings drop column if exists admin_void_max;
