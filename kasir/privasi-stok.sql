-- Privasi keuangan (16 Des 2026): pos_waste_record tidak lagi mengirim nilai rupiah ke akun kasir.
-- Pemilik (MFA) tetap menerima 'value'; laporan pemilik tidak berubah. Isinya sama dengan definisi terbaru di kasir/setup.sql.
-- Aman dijalankan ulang. Kasir.js lama tetap jalan (hanya tidak menampilkan rupiah).
create or replace function public.pos_waste_record(p_variant bigint, p_ingredient bigint, p_qty numeric,
  p_reason text, p_note text, p_photo_path text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_owner boolean := kk_owner_mfa(); v_photo text := nullif(trim(coalesce(p_photo_path, '')), '');
  v_note text := nullif(left(trim(coalesce(p_note, '')), 200), ''); v_shift bigint; v_at timestamptz := clock_timestamp();
  v_items jsonb; v_value bigint; v_n int; v_req bigint;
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
  if pos__photo_used(v_photo, false) or exists (select 1 from pos_waste_requests where photo_path = v_photo) then
    raise exception 'Foto bukti sudah dipakai';
  end if;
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
  select coalesce(round(sum((x->>'qty')::numeric * coalesce(i.cost_per_unit, 0))), 0)::bigint into v_value
    from jsonb_array_elements(v_items) x join pos_ingredients i on i.id = (x->>'ing')::bigint;
  -- Tester (pemilik 10 Des): kasir maksimal N per shift (bawaan 5); berikutnya menunggu persetujuan pemilik, stok belum dipotong.
  if p_reason = 'tester' and not v_owner then
    select count(distinct m.at) + (select count(*) from pos_waste_requests q where q.shift_id = v_shift and q.status = 'menunggu') into v_n
      from pos_stock_moves m where m.kind = 'waste' and m.reason = 'tester'
       and m.at >= (select opened_at from pos_shifts where id = v_shift);
    if v_n >= (select tester_max_shift from pos_settings where id = 1) then
      insert into pos_waste_requests(shift_id, user_id, items, note, photo_path, value) values (v_shift, auth.uid(), v_items, v_note, v_photo, v_value)
      returning id into v_req;
      perform pos__audit('pos_waste_requests', v_req::text, 'ajukan', null, jsonb_build_object('items', v_items, 'value', v_value));
      -- nilai rupiah hanya untuk pemilik (privasi keuangan, 16 Des 2026)
      return jsonb_build_object('ok', true, 'pending', true, 'n', jsonb_array_length(v_items))
             || case when v_owner then jsonb_build_object('value', v_value) else '{}'::jsonb end;
    end if;
  end if;
  insert into pos_stock_moves(ingredient_id, kind, qty, note, reason, photo_path, by_user, source, at)
  select (x->>'ing')::bigint, 'waste', -(x->>'qty')::numeric, v_note, p_reason, v_photo, auth.uid(), 'app', v_at
    from jsonb_array_elements(v_items) x;
  perform pos__audit('pos_stock_moves', null, 'waste', null,
    jsonb_build_object('shift_id', v_shift, 'variant', p_variant, 'ingredient', p_ingredient, 'qty', p_qty,
                       'reason', p_reason, 'note', v_note, 'items', v_items, 'value', v_value));
  return jsonb_build_object('ok', true, 'n', jsonb_array_length(v_items))
         || case when v_owner then jsonb_build_object('value', v_value) else '{}'::jsonb end;
end $$;
