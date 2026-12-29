-- Batalkan admin-google.sql: kembali ke sandi + kode saja.
-- Jalankan kolam/batal-kontrol-uang.sql dan kasir/batal-qris.sql dulu bila terpasang (memakai kk__kode).
begin;
set local lock_timeout = '5s';
do $$
declare r record; d text; n int; f regprocedure;
begin
  for r in select * from (values
    ('kk_admin_summary', $a$'mfa', kk__kuat(), 'kode', coalesce(auth.jwt()->>'aal', '') = 'aal2'$a$, $a$'mfa', coalesce(auth.jwt()->>'aal', '') = 'aal2'$a$),
    ('kk_peran_saya', $a$'mfa', kk__kuat()$a$, $a$'mfa', coalesce(auth.jwt()->>'aal', '') = 'aal2'$a$),
    ('pos_me', $a$'mfa', kk__kuat()$a$, $a$'mfa', coalesce(auth.jwt()->>'aal', '') = 'aal2'$a$),
    ('kk_peran_log', 'kk__kuat()', $a$coalesce(auth.jwt()->>'aal', '') = 'aal2'$a$),
    ('kk_set_peran', 'not kk__kode()', $a$coalesce(auth.jwt()->>'aal', '') <> 'aal2'$a$),
    ('kk_set_jabatan', 'not kk__kode()', $a$coalesce(auth.jwt()->>'aal', '') <> 'aal2'$a$),
    ('kk_set_staff', 'kk__kode()', 'kk_owner_mfa()'),
    ('pos_staff_invite_create', 'kk__kode()', 'kk_owner_mfa()'),
    ('pos_staff_remove', 'kk__kode()', 'kk_owner_mfa()'),
    ('booth_settings_save', 'kk__kode()', 'kk_owner_mfa()'),
    ('pos_staff_cabang_set', 'kk__kode()', 'kk_owner_mfa()'),
    ('pos_uji_hapus', 'kk__kode()', 'kk_owner_mfa()'),
    ('keu_hak_set', 'perform keu__pemilik(); perform kk__kode();', 'perform keu__pemilik();'),
    ('pos_backup', $a$if pos__stock_actor() = 'app' and not kk__kode() then return null; end if;$a$, 'perform pos__stock_actor();')) v(nama, dari, ke)
  loop
    select p.oid::regprocedure into strict f from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.nama;
    d := pg_get_functiondef(f);
    n := (length(d) - length(replace(d, r.dari, ''))) / length(r.dari);
    if n = 0 and position(r.ke in d) > 0 then continue; end if;
    if n <> 1 then raise exception 'batal-admin-google: % tidak dikenal (% kali)', r.nama, n; end if;
    execute replace(d, r.dari, r.ke);
  end loop;
end $$;
create or replace function public.kk_owner_mfa() returns boolean
language sql stable security definer set search_path = public as $$ select public.kk_is_owner() and coalesce(auth.jwt()->>'aal', '') = 'aal2' $$;
create or replace function public.kk__pemilik_mfa() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from kk_staff where user_id = auth.uid() and role = 'pemilik') and coalesce(auth.jwt()->>'aal', '') = 'aal2'
$$;
drop function public.kk_pemilik_keluarkan(uuid), public.kk_keamanan_pemilik(), public.kk_sesi_catat(), public.kk__kode(), public.kk__kuat();
drop table public.kk_sesi_pemilik, public.kk_pemilik_google;
commit;
