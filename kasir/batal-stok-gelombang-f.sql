-- Batal stok gelombang (f): kembalikan daftar & hitung buka versi gelombang (c). Data pos_stock_skips dan centang kunci TETAP ada.
drop function if exists public.pos_stok_lewati(int);
alter table public.pos_ingredients alter column kunci set default false;

create or replace function public.pos__stok_kunci() returns bigint[]
language sql stable security definer set search_path = public as $$
  select case when exists (select 1 from pos_ingredients where kunci and active)
    then (select array_agg(id) from pos_ingredients where kunci and active)
    else coalesce((select array_agg(id) from (select i.id from pos_ingredients i
           where i.active and exists (select 1 from pos_recipes r where r.ingredient_id = i.id)
           order by coalesce((select -sum(m.qty) * i.cost_per_unit from pos_stock_moves m where m.ingredient_id = i.id
                               and m.kind = 'jual' and m.at > now() - interval '14 days'), 0) desc, i.id limit 5) t), '{}') end
$$;

create or replace function public.pos_stok_buka_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_shift bigint;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  select id into v_shift from pos_shifts where cashier = auth.uid() and closed_at is null order by opened_at desc, id desc limit 1;
  return jsonb_build_object('sudah', exists (select 1 from pos_stock_counts where shift_id = v_shift and kind = 'buka'),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'unit', i.unit)
                         order by coalesce(i.urut_hitung, 50), i.id) from pos_ingredients i where i.id = any (pos__stok_kunci())), '[]'));
end $$;

create or replace function public.pos_stok_hitung_buka(p_items jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_shift pos_shifts; v_count bigint; v_list bigint[] := pos__stok_kunci(); v_rows jsonb;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  select * into v_shift from pos_shifts where cashier = auth.uid() and closed_at is null order by opened_at desc, id desc limit 1;
  if v_shift.id is null then raise exception 'Tidak ada shift terbuka'; end if;
  if not pos_device_ok(v_shift.device) then raise exception 'Perangkat belum disetujui pemilik'; end if;
  if cardinality(v_list) = 0 then raise exception 'Belum ada bahan untuk dihitung'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' or (select count(distinct (x->>'ingredient_id')) from jsonb_array_elements(p_items) x
       where (x->>'ingredient_id') ~ '^[0-9]{1,18}$' and (x->>'ingredient_id')::bigint = any (v_list)) < cardinality(v_list) then
    raise exception 'Isi hitungan semua bahan';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_stock', 0));
  if exists (select 1 from pos_stock_counts where shift_id = v_shift.id and kind = 'buka') then
    return jsonb_build_object('ok', true, 'ulang', true);  -- kiriman ulang dari HP (sinyal buruk): tidak dobel
  end if;
  insert into pos_stock_counts(shift_id, by_user, kind) values (v_shift.id, auth.uid(), 'buka') returning id into v_count;
  v_rows := pos__stock_count_apply(v_count, p_items, v_list, 'app', 'hitung buka');
  perform pos__audit('pos_stock_counts', v_count::text, 'hitung', null, jsonb_build_object('kind', 'buka', 'shift_id', v_shift.id, 'items', v_rows));
  return jsonb_build_object('ok', true);
end $$;

revoke execute on function public.pos__stok_kunci() from public, anon, authenticated;
