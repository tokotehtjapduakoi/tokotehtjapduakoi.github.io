-- Batalkan kolam/jabatan.sql. Peran & modul tiap staf TETAP (hanya label jabatan yang hilang). Riwayat di pos_audit tidak dihapus.
drop trigger if exists kk_staff_jabatan_cek on public.kk_staff;
drop function if exists public.kk_set_jabatan(uuid, text), public.kk__jabatan_cek(), public.kk__jabatan_peta(text);
alter table public.kk_staff drop constraint if exists kk_staff_jabatan_check;
alter table public.kk_staff drop column if exists jabatan;
-- Kembalikan kk_peran_log versi kolam/hub-admin.sql.
create or replace function public.kk_peran_log() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not (exists (select 1 from kk_staff where user_id = auth.uid() and role = 'pemilik')
          and coalesce(auth.jwt()->>'aal', '') = 'aal2') then raise exception 'Khusus pemilik'; end if;
  if to_regclass('public.pos_audit') is null then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(x order by (x->>'at') desc) from (
    select jsonb_build_object('at', a.at, 'oleh', coalesce(s.name, ''), 'siapa', coalesce(a.new->>'name', a.old->>'name', ''),
             'dari', a.old->>'role', 'ke', a.new->>'role', 'modules', a.new->'modules') x
      from pos_audit a left join kk_staff s on s.user_id = a.by_user
     where a.tbl = 'kk_staff' and a.action = 'peran' order by a.at desc limit 50) y), '[]'::jsonb);
end $$;
