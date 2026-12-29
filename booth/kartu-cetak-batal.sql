-- Mengembalikan keadaan sebelum kartu-cetak.sql. Kembalikan dulu kasir.js lama. Kartu yang belum dipakai ikut hilang.
begin;
create or replace function public.booth__cetak_ok(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.kk_is_staff() and exists (select 1 from booth_memories m where m.photo_path = p_name
    and m.created_at > now() - interval '24 hours' and m.revoked_at is null and m.purged_at is null), false)
$$;
create or replace function public.booth_print_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'created_at', m.created_at, 'layout', m.layout,
      'theme_name', m.theme_name, 'photo_path', m.photo_path) order by m.created_at desc)
    from (select * from booth_memories where created_at > now() - interval '24 hours' and revoked_at is null and purged_at is null
           order by created_at desc limit 30) m), '[]'::jsonb);
end $$;
drop function if exists public.booth_cetak_ulang_mulai(uuid), public.booth_cetak_ulang_batal(uuid), public.booth_kartu_buat(uuid), public.booth_kartu_pakai(text), public.booth_kartu_batal(text), public.booth__foto_kemarin(uuid), public.booth_cetak_gratis();
drop table if exists public.booth_kartu_cetak, public.booth_cetak_ulang;
notify pgrst, 'reload schema';
commit;
