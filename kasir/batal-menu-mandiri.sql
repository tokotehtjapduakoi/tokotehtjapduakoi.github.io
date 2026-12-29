-- Batalkan kasir/menu-mandiri.sql. Fungsi lama kembali seperti di database asli 29 Des 2026.
-- Yang hilang: tanda habis, sakelar, dan kaitan foto. Berkas foto tetap ada di bucket menu-foto (hapus lewat Storage bila perlu).
begin;
drop trigger if exists booth_antre_sakelar on public.booth_antre;
create or replace function public.pos_pesan_online() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('buka', x.sebab is null, 'sebab', x.sebab, 'libur_sampai', case when x.sebab = 'libur' then x.closed_until end)
    from (select s.closed_until, case when pos__shift_jalan() then case when pos__pesan_ditutup() then 'terakhir' end
                                      when s.closed_until >= (now() at time zone 'Asia/Makassar')::date then 'libur' else 'belum_buka' end as sebab
            from pos_settings s where s.id = 1) x
$$;

create or replace function public.pos__pesan_jam_cek() returns trigger
language plpgsql security definer set search_path = public as $$
declare v text := pos_pesan_online()->>'sebab';
begin
  if v = 'libur' then raise exception 'Toko sedang libur, jadi pesanan online ditutup dulu. Sampai ketemu saat kami buka lagi.'; end if;
  if v = 'belum_buka' then raise exception 'Toko sedang tutup, jadi pesanan online belum bisa diterima. Silakan pesan lagi saat toko buka.'; end if;
  return new;
end $$;

create or replace function public.pos__sold_out() returns bigint[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct r.variant_id), '{}') from pos_recipes r join pos_ingredients i on i.id = r.ingredient_id
   where i.active and pos__stock_level(r.ingredient_id) < r.qty
     and exists (select 1 from pos_stock_moves m where m.ingredient_id = r.ingredient_id
                  and m.kind in ('masuk', 'hitung', 'produksi_masuk'))
$$;

create or replace function public.pos_antrean_tv() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('now', now(),
    'dibuat', coalesce((select jsonb_agg(x.nomor order by x.at) from (
        select nullif(regexp_replace(split_part(n.no, '-', 2), '\D', '', 'g'), '')::int nomor, n.client_at at
          from pos_notas n left join pos_order_states o on o.nota_id = n.id
         where n.status = 'lunas' and n.client_at >= now() - interval '4 hours' and o.state is null) x
       where x.nomor is not null), '[]'::jsonb),
    'siap', coalesce((select jsonb_agg(jsonb_build_object('nomor', x.nomor, 'at', x.at) order by x.at) from (
        select nullif(regexp_replace(split_part(n.no, '-', 2), '\D', '', 'g'), '')::int nomor, o.at
          from pos_notas n join pos_order_states o on o.nota_id = n.id
         where n.status = 'lunas' and n.client_at >= now() - interval '4 hours' and o.state = 'siap') x
       where x.nomor is not null), '[]'::jsonb))
$$;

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
   where i.active and i.category is distinct from 'Hadiah' and exists (select 1 from pos_variants x where x.item_id = i.id and x.active)
$$;
drop function if exists public.pos_online_tutup_set(boolean, timestamptz, text), public.pos_habis_set(bigint, boolean), public.pos_habis_kini(), public.pos_sakelar_set(text, boolean), public.pos_sakelar(),
  public.pos_menu_tambah(jsonb), public.pos_menu_ukuran(jsonb), public.pos_menu_urut(bigint[]), public.pos_menu_riwayat(bigint), public.pos_menu_kembalikan(bigint), public.pos__menu_ubahan(pos_audit),
  public.pos__online_ditutup(), public.pos__habis_kini(), public.pos__antrean_cetak_cek(), public.pos__kategori_rapi(text), public.pos__menu_cek_lama(jsonb, jsonb);
delete from public.kk_program where key in ('antrean_minuman', 'antrean_cetak');
drop policy if exists menu_foto_unggah on storage.objects;
drop policy if exists menu_foto_baca on storage.objects;
alter table public.pos_items drop column if exists foto;
alter table public.pos_variants drop column if exists habis_hari;
alter table public.pos_settings drop column if exists online_tutup, drop column if exists online_tutup_sampai, drop column if exists online_tutup_pesan;
commit;
