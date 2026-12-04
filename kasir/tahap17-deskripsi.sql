-- ===== Tahap 17 (4 Des 2026): deskripsi kecil di bawah nama menu =====
-- Muncul di menu online (/menu/) di bawah nama; diubah pemilik di Kasir > Atur > Menu. Kosong = tidak tampil. Maks 120 huruf.
-- Teks awal jujur: teh dikocok dengan frother, jadi tidak ada klaim "ditarik". Isi awal hanya untuk menu yang deskripsinya masih kosong.
-- Batalkan: jalankan kasir/batal-tahap17.sql (kolom deskripsi dihapus, fungsi kembali seperti Tahap 16).
alter table public.pos_items add column if not exists description text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'pos_items_description_len') then
    alter table public.pos_items add constraint pos_items_description_len check (char_length(description) <= 120);
  end if;
end $$;
update public.pos_items i set description = v.d
  from (values ('TEH SUSU TARIK', 'Milk tea / teh susu kental ala kopitiam, dikocok berbusa'),
               ('TEH TARIK', 'Milk tea / teh susu kental ala kopitiam, dikocok berbusa'),
               ('MILO TEH TARIK', 'Teh tarik dengan bubuk Milo'),
               ('MATCHA TEH TARIK', 'Teh tarik dengan matcha ceremonial'),
               ('HOUJICHA TEH TARIK', 'Teh tarik dengan houjicha murni')) as v(n, d)
 where upper(trim(i.name)) = v.n and i.description is null;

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

create or replace function public.pos_catalog_all() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return jsonb_build_object(
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'category', i.category,
        'sort', i.sort, 'active', i.active, 'has_options', i.has_options, 'description', i.description,
        'variants', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'price', x.price,
                                    'active', x.active) order by x.id)
                               from pos_variants x where x.item_id = i.id), '[]'::jsonb))
        order by i.sort, i.id) from pos_items i), '[]'::jsonb),
    'methods', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'kind', m.kind,
        'active', m.active, 'sort', m.sort) order by m.sort, m.id) from pos_pay_methods m), '[]'::jsonb),
    'discounts', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'kind', d.kind,
        'value', d.value, 'active', d.active, 'hour_from', d.hour_from, 'hour_to', d.hour_to) order by d.id) from pos_discounts d), '[]'::jsonb),
    'options', coalesce((select jsonb_agg(to_jsonb(o) || jsonb_build_object('ingredient',
        (select name from pos_ingredients g where g.id = o.ingredient_id)) order by o.sort, o.id) from pos_options o), '[]'::jsonb));
end $$;

create or replace function public.pos_item_save(p jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint := nullif(p->>'id', '')::bigint; v_old jsonb; v_new jsonb;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if char_length(trim(coalesce(p->>'description', ''))) > 120 then raise exception 'Deskripsi maksimal 120 huruf'; end if;
  if v_id is null then
    if coalesce(trim(p->>'name'), '') = '' then raise exception 'Nama menu wajib diisi'; end if;
    insert into pos_items(name, category, sort, active, description)
    values (trim(p->>'name'), coalesce(p->>'category', ''), coalesce((p->>'sort')::int, 0),
            coalesce((p->>'active')::boolean, true), nullif(trim(p->>'description'), ''))
    returning id into v_id;
  else
    select to_jsonb(i) into v_old from pos_items i where i.id = v_id;
    if v_old is null then raise exception 'Menu tidak ada'; end if;
    update pos_items set name = coalesce(nullif(trim(p->>'name'), ''), name),
      category = coalesce(p->>'category', category), sort = coalesce((p->>'sort')::int, sort),
      active = coalesce((p->>'active')::boolean, active),
      has_options = coalesce((p->>'has_options')::boolean, has_options),
      description = case when p ? 'description' then nullif(trim(p->>'description'), '') else description end where id = v_id;
  end if;
  select to_jsonb(i) into v_new from pos_items i where i.id = v_id;
  perform pos__audit('pos_items', v_id::text, case when v_old is null then 'tambah' else 'ubah' end, v_old, v_new);
  return v_id;
end $$;
