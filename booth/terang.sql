-- Terang otomatis untuk foto gelap, diatur di Pemilik Booth (100 penuh, 50 halus, 0 mati). Bawaan penuh. Isi fungsi = gif.sql + auto_bright.
-- Cocokkan dulu dengan fungsi live. Jalankan sekali; aman diulang. Pembatal: terang-batal.sql
begin;
alter table public.booth_settings add column if not exists auto_bright smallint not null default 100
  constraint booth_settings_auto_bright_check check (auto_bright in (0, 50, 100));

create or replace function public.booth__settings_out() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('retention_days', s.retention_days, 'idle_seconds', s.idle_seconds,
    'motion_enabled', s.motion_enabled, 'gif_enabled', s.gif_enabled, 'auto_bright', s.auto_bright, 'mirror', s.mirror, 'maintenance', s.maintenance,
    'maintenance_note', s.maintenance_note, 'max_sessions_10min', s.max_sessions_10min, 'card_rates', s.card_rates,
    'pay_enabled', s.pay_enabled, 'pay_points', s.pay_points, 'pay_qris', s.pay_qris,
    'price_points', s.price_points, 'price_rupiah', s.price_rupiah, 'proof_days', s.proof_days, 'print', s.print)
  from booth_settings s where s.id = 1
$$;

create or replace function public.booth_settings_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_old jsonb;
begin
  if not kk__kode() then raise exception 'Khusus pemilik'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'Data tidak sah'; end if;
  v_old := booth__settings_out();
  update booth_settings set
    retention_days = coalesce((p->>'retention_days')::int, retention_days),
    idle_seconds = coalesce((p->>'idle_seconds')::int, idle_seconds),
    motion_enabled = coalesce((p->>'motion_enabled')::boolean, motion_enabled),
    gif_enabled = coalesce((p->>'gif_enabled')::boolean, gif_enabled),
    auto_bright = coalesce((p->>'auto_bright')::smallint, auto_bright),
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
commit;
