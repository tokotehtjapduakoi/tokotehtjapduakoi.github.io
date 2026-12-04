-- Cetak foto booth (pemilik, 4 Des 2026). Jalankan SEKALI di SQL Editor Supabase Kolam Koi; aman diulang.
-- Isinya sama persis dengan bagian di booth/setup.sql. Menambah kolom booth_settings.print (setelan cetak),
-- daftar foto 24 jam untuk cetak ulang di Kasir (booth_print_list), dan izin staf membaca FOTO 24 jam itu saja.
-- Batalkan izin staf: jalankan ulang policy booth_baca versi lama (tanpa baris booth__cetak_ok).

begin;

-- Cetak hasil foto (Pemilik Booth -> Atur): aktif, otomatis setelah foto jadi (bawaan tidak), salinan 1-2,
-- lebar struk thermal 58/80, foto = printer foto 4R sudah ada (bawaan belum).
alter table public.booth_settings add column if not exists print jsonb not null
  default '{"aktif": true, "otomatis": false, "salinan": 1, "struk_mm": 80, "foto": false}'::jsonb;

create or replace function public.booth__settings_out() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('retention_days', s.retention_days, 'idle_seconds', s.idle_seconds,
    'motion_enabled', s.motion_enabled, 'mirror', s.mirror, 'maintenance', s.maintenance,
    'maintenance_note', s.maintenance_note, 'max_sessions_10min', s.max_sessions_10min, 'card_rates', s.card_rates,
    'pay_enabled', s.pay_enabled, 'pay_points', s.pay_points, 'pay_qris', s.pay_qris,
    'price_points', s.price_points, 'price_rupiah', s.price_rupiah, 'proof_days', s.proof_days, 'print', s.print)
  from booth_settings s where s.id = 1
$$;

create or replace function public.booth__print_bersih(p jsonb) returns jsonb
language plpgsql immutable set search_path = public as $$
begin
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'Setelan cetak tidak sah'; end if;
  return jsonb_build_object('aktif', coalesce((p->>'aktif')::boolean, true), 'otomatis', coalesce((p->>'otomatis')::boolean, false),
    'salinan', least(greatest(coalesce((p->>'salinan')::int, 1), 1), 2),
    'struk_mm', case when p->>'struk_mm' in ('58', '80') then (p->>'struk_mm')::int else 80 end,
    'foto', coalesce((p->>'foto')::boolean, false));
end $$;
revoke execute on function public.booth__print_bersih(jsonb) from public, anon, authenticated;

create or replace function public.booth_settings_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_old jsonb;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'Data tidak sah'; end if;
  v_old := booth__settings_out();
  update booth_settings set
    retention_days = coalesce((p->>'retention_days')::int, retention_days),
    idle_seconds = coalesce((p->>'idle_seconds')::int, idle_seconds),
    motion_enabled = coalesce((p->>'motion_enabled')::boolean, motion_enabled),
    mirror = coalesce((p->>'mirror')::boolean, mirror),
    maintenance = coalesce((p->>'maintenance')::boolean, maintenance),
    maintenance_note = coalesce(trim(p->>'maintenance_note'), maintenance_note),
    max_sessions_10min = coalesce((p->>'max_sessions_10min')::int, max_sessions_10min),
    card_rates = case when p ? 'card_rates' then booth__card_rates(p->'card_rates') else card_rates end,
    pay_enabled = coalesce((p->>'pay_enabled')::boolean, pay_enabled),
    pay_points = coalesce((p->>'pay_points')::boolean, pay_points),
    pay_qris = coalesce((p->>'pay_qris')::boolean, pay_qris),
    price_points = coalesce((p->>'price_points')::int, price_points),
    variant_points = case when jsonb_typeof(p->'variant_points') = 'object' then booth__poin_bersih(p->'variant_points') else variant_points end,
    price_rupiah = coalesce((p->>'price_rupiah')::int, price_rupiah),
    proof_days = coalesce((p->>'proof_days')::int, proof_days),
    print = case when p ? 'print' then booth__print_bersih(case when jsonb_typeof(p->'print') = 'object' then print || (p->'print') else null end) else print end,
    updated_at = now()
  where id = 1;
  perform pos__audit('booth_settings', '1', 'ubah', v_old, booth__settings_out());
  return booth__settings_out();
end $$;

-- Cetak ulang dari Kasir: staf boleh membaca FOTO hasil (bukan video) yang dibuat 24 jam terakhir dan belum dicabut.
create or replace function public.booth__cetak_ok(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.kk_is_staff() and exists (select 1 from booth_memories m where m.photo_path = p_name
    and m.created_at > now() - interval '24 hours' and m.revoked_at is null and m.purged_at is null), false)
$$;
revoke execute on function public.booth__cetak_ok(text) from public, anon, authenticated;
grant execute on function public.booth__cetak_ok(text) to authenticated; -- dipanggil policy storage

drop policy if exists booth_baca on storage.objects;
create policy booth_baca on storage.objects for select to authenticated
  using (bucket_id = 'booth' and (public.kk_owner_mfa()
         or ((storage.foldername(name))[1] = auth.uid()::text and created_at > now() - interval '2 hours')
         or public.booth__cetak_ok(name)));

-- ---------- Cetak ulang foto booth (Kasir -> tab Booth) ----------
-- Foto hasil 24 jam terakhir (belum dicabut/dihapus) untuk dicetak lagi bila pelanggan minta atau printer tadi gagal.
create or replace function public.booth_print_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'created_at', m.created_at, 'layout', m.layout,
      'theme_name', m.theme_name, 'photo_path', m.photo_path) order by m.created_at desc)
    from (select * from booth_memories where created_at > now() - interval '24 hours' and revoked_at is null and purged_at is null
           order by created_at desc limit 30) m), '[]'::jsonb);
end $$;
revoke execute on function public.booth_print_list() from public, anon;
grant execute on function public.booth_print_list() to authenticated;

commit;
