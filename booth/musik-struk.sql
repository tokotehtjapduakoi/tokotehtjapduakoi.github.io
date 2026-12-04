-- Musik Struk Hidup (pemilik, 5 Des 2026). Jalankan SEKALI di SQL Editor Supabase Kolam Koi; aman diulang.
-- Sama dengan bagian di booth/setup.sql: kolom booth_settings.musik, bucket privat booth-musik + policy, simpan setelan.

begin;

-- Musik video Struk Hidup per jenis struk: {"<jenis>|semua": {"path": "musik/...", "judul": "...", "mulai": detik, "izin": true}}.
-- File di bucket PRIVAT booth-musik. Pemilik wajib menyatakan punya izin memakai lagunya (izin = true).
alter table public.booth_settings add column if not exists musik jsonb not null default '{}'::jsonb;

-- 'booth-musik' PRIVAT: lagu untuk video Struk Hidup (diunggah pemilik). Tidak publik: lagu tidak bisa diunduh orang luar.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('booth-musik', 'booth-musik', false, 10485760, '{audio/mpeg,audio/mp4,audio/aac,audio/x-m4a,audio/wav,audio/x-wav}')
on conflict (id) do update set public = false, file_size_limit = 10485760,
  allowed_mime_types = '{audio/mpeg,audio/mp4,audio/aac,audio/x-m4a,audio/wav,audio/x-wav}';
drop policy if exists booth_musik_unggah on storage.objects;
create policy booth_musik_unggah on storage.objects for insert to authenticated
  with check (bucket_id = 'booth-musik' and public.kk_owner_mfa() and (storage.foldername(name))[1] = 'musik');
-- Baca (URL bertanda tangan): pemilik dan staf (iPad booth = akun staf) saja.
drop policy if exists booth_musik_baca on storage.objects;
create policy booth_musik_baca on storage.objects for select to authenticated
  using (bucket_id = 'booth-musik' and (public.kk_owner_mfa() or public.kk_is_staff()));
drop policy if exists booth_musik_hapus on storage.objects;
create policy booth_musik_hapus on storage.objects for delete to authenticated
  using (bucket_id = 'booth-musik' and public.kk_owner_mfa());

create or replace function public.booth__settings_out() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('retention_days', s.retention_days, 'idle_seconds', s.idle_seconds,
    'motion_enabled', s.motion_enabled, 'mirror', s.mirror, 'maintenance', s.maintenance,
    'maintenance_note', s.maintenance_note, 'max_sessions_10min', s.max_sessions_10min, 'card_rates', s.card_rates,
    'pay_enabled', s.pay_enabled, 'pay_points', s.pay_points, 'pay_qris', s.pay_qris,
    'price_points', s.price_points, 'price_rupiah', s.price_rupiah, 'proof_days', s.proof_days, 'print', s.print, 'musik', s.musik)
  from booth_settings s where s.id = 1
$$;

-- Bersihkan peta musik: kunci = 'semua' atau jenis struk, isi wajib path musik/..., izin = true (pernyataan pemilik).
create or replace function public.booth__musik_bersih(p jsonb) returns jsonb
language plpgsql immutable set search_path = public as $$
declare k text; v jsonb; m jsonb := '{}'::jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'Setelan musik tidak sah'; end if;
  for k, v in select key, value from jsonb_each(p) loop
    if k not in ('semua', 'klasik', 'makanan', 'ramalan', 'playlist', 'hindia', 'perunggu', 'sahabat', 'ultah', 'kencan') then
      raise exception 'Jenis struk tidak dikenal: %', k; end if;
    if jsonb_typeof(v) <> 'object' or coalesce(v->>'path', '') !~ '^musik/[A-Za-z0-9._-]{1,120}$' then raise exception 'Berkas musik tidak sah'; end if;
    if coalesce((v->>'izin')::boolean, false) is not true then raise exception 'Centang pernyataan izin pemakaian lagu'; end if;
    m := m || jsonb_build_object(k, jsonb_build_object('path', v->>'path', 'judul', left(coalesce(v->>'judul', ''), 80),
      'mulai', least(greatest(coalesce((v->>'mulai')::int, 0), 0), 600), 'izin', true));
  end loop;
  return m;
end $$;
revoke execute on function public.booth__musik_bersih(jsonb) from public, anon, authenticated;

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
    musik = case when p ? 'musik' then booth__musik_bersih(p->'musik') else musik end,
    print = case when p ? 'print' then booth__print_bersih(case when jsonb_typeof(p->'print') = 'object' then print || (p->'print') else null end) else print end,
    updated_at = now()
  where id = 1;
  perform pos__audit('booth_settings', '1', 'ubah', v_old, booth__settings_out());
  return booth__settings_out();
end $$;

commit;
