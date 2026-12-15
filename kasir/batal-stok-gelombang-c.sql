-- Batal stok gelombang (c): fungsi hitung kembali seperti setup.sql / gelombang (b). Hitungan buka & data lain tetap tersimpan.
drop trigger if exists pos_stock_counts_terlambat on public.pos_stock_counts;
drop function if exists public.pos__stok_tandai_terlambat();
drop function if exists public.pos_stok_jendela();
drop function if exists public.pos_stok_buka_list();
drop function if exists public.pos_stok_hitung_buka(jsonb);
drop function if exists public.pos_stok_tengah();
drop function if exists public.pos_stok_pemakaian(date, date);
drop function if exists public.pos_stok_riwayat(bigint, integer);
drop function if exists public.pos_stok_setelan_hitung(jsonb);
create or replace function public.pos__stock_count_apply(p_count bigint, p_items jsonb, p_allowed bigint[],
                                                         p_actor text, p_note text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare e record; v_lvl numeric; v_out jsonb := '[]'::jsonb; v_seen bigint[] := '{}';
begin
  for e in select (x->>'ingredient_id')::bigint as ing, x->>'counted' as c from jsonb_array_elements(p_items) x loop
    if e.ing is null or not (e.ing = any (p_allowed)) then raise exception 'Bahan tidak ada di daftar hitung'; end if;
    if e.ing = any (v_seen) then raise exception 'Bahan yang sama ditulis dua kali'; end if;
    if e.c is null or e.c !~ '^[0-9]+(\.[0-9]+)?$' or e.c::numeric > 1000000000 then
      raise exception 'Hitungan stok tidak valid';
    end if;
    v_seen := v_seen || e.ing;
    v_lvl := pos__stock_level_lokasi(e.ing, 'karavan');
    insert into pos_stock_moves(ingredient_id, kind, qty, counted, count_id, by_user, source, note)
    values (e.ing, 'hitung', e.c::numeric - v_lvl, e.c::numeric, p_count, auth.uid(), p_actor, p_note);
    v_out := v_out || jsonb_build_object('ingredient_id', e.ing, 'expected', v_lvl, 'counted', e.c::numeric,
                                         'selisih', e.c::numeric - v_lvl);
  end loop;
  return v_out;
end $$;
create or replace function public.pos_stock_count_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'unit', i.unit) order by i.id)
                     from pos_ingredients i
                    where i.active and exists (select 1 from pos_recipes r where r.ingredient_id = i.id)), '[]'::jsonb);
end $$;
create or replace function public.pos_stock_count_submit(p_items jsonb, p_photo_path text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_photo text := nullif(trim(coalesce(p_photo_path, '')), ''); v_shift pos_shifts; v_count bigint;
  v_list bigint[]; v_rows jsonb;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  select * into v_shift from pos_shifts where cashier = auth.uid() and closed_at is null
   order by opened_at desc, id desc limit 1;
  if v_shift.id is null then raise exception 'Tidak ada shift terbuka'; end if;
  if not pos_device_ok(v_shift.device) then raise exception 'Perangkat belum disetujui pemilik'; end if;
  if v_photo is null then raise exception 'Foto rak wajib'; end if;
  if not pos__photo_ok(v_photo) then raise exception 'Foto bukti tidak ditemukan'; end if;
  if pos__photo_used(v_photo, false) then raise exception 'Foto bukti sudah dipakai'; end if;
  select coalesce(array_agg(i.id), '{}') into v_list from pos_ingredients i
   where i.active and exists (select 1 from pos_recipes r where r.ingredient_id = i.id);
  if cardinality(v_list) = 0 then raise exception 'Belum ada bahan untuk dihitung'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'Isi hitungan semua bahan'; end if;
  if (select count(distinct (x->>'ingredient_id')) from jsonb_array_elements(p_items) x
       where (x->>'ingredient_id')::bigint = any (v_list)) < cardinality(v_list) then
    raise exception 'Isi hitungan semua bahan';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_stock', 0));
  insert into pos_stock_counts(shift_id, by_user, photo_path, kind) values (v_shift.id, auth.uid(), v_photo, 'tutup')
  returning id into v_count;
  v_rows := pos__stock_count_apply(v_count, p_items, v_list, 'app', null);
  perform pos__audit('pos_stock_counts', v_count::text, 'hitung', null,
    jsonb_build_object('kind', 'tutup', 'shift_id', v_shift.id, 'items', v_rows));
  return jsonb_build_object('ok', true, 'count_id', v_count);
end $$;
create or replace function public.pos_spot_submit(p_id bigint, p_items jsonb, p_photo_path text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c pos_spot_checks; v_photo text := nullif(trim(coalesce(p_photo_path, '')), ''); v_res jsonb;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  select * into c from pos_spot_checks where id = p_id for update;
  if c.id is null then raise exception 'Permintaan hitung tidak ada'; end if;
  if c.done_at is not null then raise exception 'Sudah dihitung'; end if;
  if v_photo is null then raise exception 'Foto rak wajib'; end if;
  if not pos__photo_ok(v_photo) then raise exception 'Foto bukti tidak ditemukan'; end if;
  if pos__photo_used(v_photo, false) or exists (select 1 from pos_spot_checks where photo_path = v_photo) then
    raise exception 'Foto bukti sudah dipakai';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'Isian hitung tidak valid'; end if;
  if exists (select 1 from unnest(c.ingredient_ids) g(id) where not exists (
       select 1 from jsonb_array_elements(p_items) x where (x->>'ingredient_id') = g.id::text
          and coalesce(x->>'counted', '') ~ '^[0-9]+(\.[0-9]+)?$')) then
    raise exception 'Isi hitungan semua bahan (angka 0 atau lebih)';
  end if;
  select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'unit', i.unit, 'counted', (x->>'counted')::numeric,
      'expected', round(pos__stock_level(i.id), 2), 'selisih', round((x->>'counted')::numeric - pos__stock_level(i.id), 2),
      'value', round(((x->>'counted')::numeric - pos__stock_level(i.id)) * i.cost_per_unit)) order by i.name)
    into v_res
    from pos_ingredients i join jsonb_array_elements(p_items) x on (x->>'ingredient_id') = i.id::text
   where i.id = any(c.ingredient_ids);
  update pos_spot_checks set done_at = now(), done_by = auth.uid(), photo_path = v_photo, results = v_res where id = p_id;
  perform pos__audit('pos_spot_checks', p_id::text, 'hitung', null, jsonb_build_object('late', now() > c.due_at));
  return jsonb_build_object('ok', true, 'late', now() > c.due_at);
end $$;
create or replace function public.pos_stok_lokasi() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform pos__stock_actor();
  return coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'jenis', i.jenis, 'etalase', i.etalase,
      'karavan', pos__stock_level_lokasi(i.id, 'karavan'), 'gudang', pos__stock_level_lokasi(i.id, 'gudang')) order by i.id)
    from pos_ingredients i where i.active), '[]');
end $$;
drop function if exists public.pos__stok_daftar_hitung();
drop function if exists public.pos__stock_level_pada(bigint, timestamptz);
drop function if exists public.pos__stok_kunci();
alter table public.pos_settings drop constraint if exists pos_settings_stok_c_ok;
alter table public.pos_settings drop column if exists shift_jam, drop column if exists hari_hitung_penuh;
alter table public.pos_ingredients drop column if exists kunci, drop column if exists urut_hitung;
alter table public.pos_stock_counts drop column if exists terlambat;
update public.pos_stock_counts set kind = 'pemilik' where kind = 'buka';
alter table public.pos_stock_counts drop constraint if exists pos_stock_counts_kind_check;
alter table public.pos_stock_counts add constraint pos_stock_counts_kind_check check (kind in ('tutup','pemilik'));
