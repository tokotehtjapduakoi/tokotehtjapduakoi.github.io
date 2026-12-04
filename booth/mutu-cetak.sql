-- Mutu foto struk thermal (pemilik, 4 Des 2026). Jalankan SEKALI di SQL Editor Supabase Kolam Koi; aman diulang.
-- Sama dengan bagian di booth/setup.sql: setelan print.mutu = tajam (bawaan) / halus / kontras.

begin;

create or replace function public.booth__print_bersih(p jsonb) returns jsonb
language plpgsql immutable set search_path = public as $$
begin
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'Setelan cetak tidak sah'; end if;
  return jsonb_build_object('aktif', coalesce((p->>'aktif')::boolean, true), 'otomatis', coalesce((p->>'otomatis')::boolean, false),
    'salinan', least(greatest(coalesce((p->>'salinan')::int, 1), 1), 2),
    'struk_mm', case when p->>'struk_mm' in ('58', '80') then (p->>'struk_mm')::int else 80 end,
    'foto', coalesce((p->>'foto')::boolean, false),
    'mutu', case when p->>'mutu' in ('halus', 'tajam', 'kontras') then p->>'mutu' else 'tajam' end);
end $$;
revoke execute on function public.booth__print_bersih(jsonb) from public, anon, authenticated;

-- Mutu foto thermal (tajam/halus/kontras): lengkapi baris lama yang belum punya kuncinya.
update public.booth_settings set print = print || '{"mutu": "tajam"}'::jsonb where id = 1 and not print ? 'mutu';

commit;
