-- Batal Tahap 21: menu hadiah dinonaktifkan (nota lama tetap), batas tester & pengajuannya dihapus, fungsi kembali seperti Tahap 20.
-- Kuota bonus posting dimatikan tanpa menghapus catatan: update public.kk_program set value = 0 where key = 'posting_kuota_bulan';
drop trigger if exists pos_hadiah_line_guard on public.pos_nota_lines;
drop function if exists public.pos__hadiah_line_guard(), public.pos_waste_request_list(), public.pos_waste_request_decide(bigint, boolean), public.pos_tester_max_set(int);
update public.pos_items set active = false where category = 'Hadiah';
create or replace function public.pos_waste_record(p_variant bigint, p_ingredient bigint, p_qty numeric,
  p_reason text, p_note text, p_photo_path text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_owner boolean := kk_owner_mfa(); v_photo text := nullif(trim(coalesce(p_photo_path, '')), '');
  v_note text := nullif(left(trim(coalesce(p_note, '')), 200), ''); v_shift bigint; v_at timestamptz := clock_timestamp();
  v_items jsonb; v_value bigint;
begin
  if not v_owner and not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if (p_variant is null) = (p_ingredient is null) then raise exception 'Pilih satu: menu atau bahan'; end if;
  if coalesce(p_reason, '') not in ('tumpah','basi','tester','gagal','lainnya') then raise exception 'Pilih alasan waste'; end if;
  if p_reason = 'lainnya' and length(coalesce(v_note, '')) < 3 then raise exception 'Tulis alasannya (minimal 3 huruf)'; end if;
  if p_qty is null or p_qty <= 0 then raise exception 'Jumlah tidak valid'; end if;
  if p_variant is not null and (p_qty > 50 or p_qty <> trunc(p_qty)) then raise exception 'Jumlah gelas 1 sampai 50'; end if;
  if p_ingredient is not null and p_qty > 100000 then raise exception 'Jumlah bahan terlalu besar'; end if;
  if v_photo is null then raise exception 'Foto wajib'; end if;
  if not pos__photo_ok(v_photo) then raise exception 'Foto bukti tidak ditemukan'; end if;
  if pos__photo_used(v_photo, false) then raise exception 'Foto bukti sudah dipakai'; end if;
  select id into v_shift from pos_shifts where cashier = auth.uid() and closed_at is null order by opened_at desc, id desc limit 1;
  if v_shift is null and not v_owner then raise exception 'Buka shift dulu'; end if;
  if p_variant is not null then
    if not exists (select 1 from pos_variants where id = p_variant) then raise exception 'Menu tidak ada'; end if;
    select jsonb_agg(jsonb_build_object('ing', ingredient_id, 'qty', qty * p_qty)) into v_items from pos_recipes where variant_id = p_variant;
    if v_items is null then raise exception 'Menu ini belum punya resep. Pilih bahannya satu per satu.'; end if;
    v_note := left(concat_ws(' · ', (select i.name || ' ' || v.name || ' × ' || p_qty::int from pos_variants v
                                       join pos_items i on i.id = v.item_id where v.id = p_variant), v_note), 200);
  else
    if not exists (select 1 from pos_ingredients where id = p_ingredient and active) then raise exception 'Bahan tidak ada'; end if;
    v_items := jsonb_build_array(jsonb_build_object('ing', p_ingredient, 'qty', p_qty));
  end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_stock', 0));
  insert into pos_stock_moves(ingredient_id, kind, qty, note, reason, photo_path, by_user, source, at)
  select (x->>'ing')::bigint, 'waste', -(x->>'qty')::numeric, v_note, p_reason, v_photo, auth.uid(), 'app', v_at
    from jsonb_array_elements(v_items) x;
  select coalesce(round(sum((x->>'qty')::numeric * coalesce(i.cost_per_unit, 0))), 0)::bigint into v_value
    from jsonb_array_elements(v_items) x join pos_ingredients i on i.id = (x->>'ing')::bigint;
  perform pos__audit('pos_stock_moves', null, 'waste', null,
    jsonb_build_object('shift_id', v_shift, 'variant', p_variant, 'ingredient', p_ingredient, 'qty', p_qty,
                       'reason', p_reason, 'note', v_note, 'items', v_items, 'value', v_value));
  return jsonb_build_object('ok', true, 'value', v_value, 'n', jsonb_array_length(v_items));
end $$;

create or replace function public.pos_promo_set(p_pct numeric, p_struk int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_pct is null or p_pct < 0 or p_pct > 50 then raise exception 'Anggaran promo 0 sampai 50 persen'; end if;
  if p_struk is null or p_struk < 0 or p_struk > 1000000 then raise exception 'Biaya per struk tidak valid'; end if;
  update pos_settings set promo_budget_pct = p_pct, promo_struk_hpp = p_struk where id = 1;
  perform pos__audit('pos_settings', '1', 'promo', null, jsonb_build_object('pct', p_pct, 'struk', p_struk));
end $$;

create or replace function public.pos_promo_report(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_from is null or p_to is null or p_to < p_from then raise exception 'Pilih tanggal awal dan akhir'; end if;
  if p_to - p_from + 1 > 366 then raise exception 'Rentang paling panjang 366 hari'; end if;
  return jsonb_build_object('from', p_from, 'to', p_to)
    || pos__promo(p_from::timestamp at time zone 'Asia/Makassar', (p_to + 1)::timestamp at time zone 'Asia/Makassar');
end $$;

create or replace function public.pos_public_menu() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'items', coalesce((select jsonb_agg(jsonb_build_object('name', i.name, 'category', i.category, 'description', i.description,
        'variants', (select jsonb_agg(jsonb_build_object('name', x.name, 'price', x.price) order by x.price, x.id)
                       from pos_variants x where x.item_id = i.id and x.active)) order by i.sort, i.id)
      from pos_items i where i.active and exists (select 1 from pos_variants x where x.item_id = i.id and x.active)), '[]'::jsonb),
    'options', coalesce((select jsonb_agg(jsonb_build_object('grp', o.grp, 'name', o.name, 'price', o.price) order by o.sort, o.id)
      from pos_options o where o.active), '[]'::jsonb))
$$;

create or replace function public.pos_public_order_menu() returns jsonb
language sql stable security definer set search_path = public as $$
  with so as (select pos__sold_out() as ids),
       op as (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'grp', o.grp, 'name', o.name, 'price', o.price,
                'single', o.single) order by o.sort, o.id), '[]'::jsonb) as j from pos_options o where o.active)
  select coalesce(jsonb_agg(jsonb_build_object('name', i.name, 'category', i.category, 'description', i.description,
      'options', case when i.has_options then op.j else '[]'::jsonb end,
      'variants', (select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'price', x.price,
                     'sold_out', x.id = any(so.ids)) order by x.price, x.id)
                     from pos_variants x where x.item_id = i.id and x.active)) order by i.sort, i.id), '[]'::jsonb)
    from pos_items i cross join so cross join op
   where i.active and exists (select 1 from pos_variants x where x.item_id = i.id and x.active)
$$;

drop table if exists public.pos_waste_requests;
alter table public.pos_settings drop column if exists tester_max_shift, drop column if exists promo_struk_perkiraan;
