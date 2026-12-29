-- Stok gelombang (g) · Pemilik mandiri: tiga sakelar laporan bahan kru (Kasir > Stok > Hitung): saat buka, tengah shift, tutup toko.
-- Semua bawaan nyala, jadi tidak ada yang berubah sampai pemilik mematikannya. Centang per bahan tidak ikut berubah.
-- Buka mati = daftar kru kosong, dan layar Kasir sudah membuka Jual bila daftarnya kosong. pos_stok_hitung_buka sengaja tetap menerima:
-- HP yang daftarnya sudah terbuka tidak tertahan. Tengah mati = tidak ada permintaan otomatis; permintaan pemilik sendiri tetap jalan.
-- Tutup mati = laci bisa ditutup tanpa hitung stok; akibatnya selisih dan pemakaian shift itu tidak terhitung.
-- Jalankan SETELAH stok-gelombang-f.sql. Aman diulang. Batal: batal-stok-gelombang-g.sql.
alter table public.pos_settings add column if not exists laporan_buka boolean not null default true,
  add column if not exists laporan_tengah boolean not null default true,
  add column if not exists laporan_tutup boolean not null default true;

create or replace function public.pos_stok_buka_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_shift bigint;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  select id into v_shift from pos_shifts where cashier = auth.uid() and closed_at is null order by opened_at desc, id desc limit 1;
  return jsonb_build_object('sudah', exists (select 1 from pos_stock_counts where shift_id = v_shift and kind = 'buka'),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'unit', i.unit, 'jenis', i.jenis)
                         order by case i.jenis when 'kemasan' then 0 when 'cadangan' then 1 else 2 end, coalesce(i.urut_hitung, 50), i.name, i.id)
                       from pos_ingredients i where i.id = any (pos__stok_kunci())
                         and (select laporan_buka from pos_settings where id = 1)), '[]'),
    'alasan', '["timbangan rusak","tidak ada di karavan","lainnya"]'::jsonb);
end $$;

create or replace function public.pos_stok_setelan_hitung(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p ? 'shift_jam' then
    if coalesce(p->>'shift_jam', '') !~ '^[0-9]{1,2}(\.[0-9])?$' or (p->>'shift_jam')::numeric not between 2 and 16 then raise exception 'Lama shift 2–16 jam'; end if;
    update pos_settings set shift_jam = (p->>'shift_jam')::numeric where id = 1;
  end if;
  if p ? 'hari_hitung_penuh' then
    if jsonb_typeof(p->'hari_hitung_penuh') <> 'null' and coalesce(p->>'hari_hitung_penuh', '') !~ '^[0-6]$' then raise exception 'Hari 0–6'; end if;
    update pos_settings set hari_hitung_penuh = (p->>'hari_hitung_penuh')::int where id = 1;
  end if;
  if p ?| array['laporan_buka', 'laporan_tengah', 'laporan_tutup'] then
    if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;  -- sakelar: admin pun tidak
    if exists (select 1 from jsonb_each(p) x where x.key like 'laporan\_%' and jsonb_typeof(x.value) <> 'boolean') then
      raise exception 'Laporan bahan: pilih nyala atau mati';
    end if;
    update pos_settings set laporan_buka = coalesce((p->>'laporan_buka')::boolean, laporan_buka),
      laporan_tengah = coalesce((p->>'laporan_tengah')::boolean, laporan_tengah),
      laporan_tutup = coalesce((p->>'laporan_tutup')::boolean, laporan_tutup) where id = 1;
  end if;
  if p ? 'bahan' then
    if coalesce(p->'bahan'->>'id', '') !~ '^[0-9]{1,18}$' then raise exception 'Bahan tidak ada'; end if;
    update pos_ingredients set kunci = coalesce((p->'bahan'->>'kunci')::boolean, kunci),
      urut_hitung = case when p->'bahan' ? 'urut' then nullif(p->'bahan'->>'urut', '')::int else urut_hitung end
     where id = (p->'bahan'->>'id')::bigint;
    if not found then raise exception 'Bahan tidak ada'; end if;
  end if;
  if p <> '{}'::jsonb then perform pos__audit('pos_settings', '1', 'stok_hitung', null, p); end if;
  return (select jsonb_build_object('shift_jam', shift_jam, 'hari_hitung_penuh', hari_hitung_penuh, 'laporan_buka', laporan_buka,
    'laporan_tengah', laporan_tengah, 'laporan_tutup', laporan_tutup) from pos_settings where id = 1);
end $$;

revoke execute on function public.pos_stok_buka_list(), public.pos_stok_setelan_hitung(jsonb) from public, anon;
grant execute on function public.pos_stok_buka_list() to authenticated;
grant execute on function public.pos_stok_setelan_hitung(jsonb) to authenticated, service_role;

create or replace function public.pos_stok_tengah() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_shift pos_shifts; v_jam numeric := (select shift_jam from pos_settings where id = 1); v_ids bigint[];
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  select * into v_shift from pos_shifts where cashier = auth.uid() and closed_at is null order by opened_at desc, id desc limit 1;
  if (select laporan_tengah from pos_settings where id = 1) and v_shift.id is not null and now() >= v_shift.opened_at + make_interval(secs => v_jam * 1800) then
    perform pg_advisory_xact_lock(hashtextextended('pos_stok_tengah', v_shift.id));
    if not exists (select 1 from pos_spot_checks where requested_at >= v_shift.opened_at) then
      select array_agg(id) into v_ids from (select id from (select i.id from pos_ingredients i
          where i.active and exists (select 1 from pos_recipes r where r.ingredient_id = i.id)
          order by greatest(pos__stock_level_lokasi(i.id, 'karavan'), 0) * i.cost_per_unit desc, i.id limit 6) top
        order by random() limit 2) pilih;
      if cardinality(v_ids) > 0 then
        insert into pos_spot_checks(ingredient_ids, due_at) values (v_ids, now() + interval '60 minutes');
      end if;
    end if;
  end if;
  return pos_spot_pending();
end $$;

create or replace function public.pos__stock_required() returns boolean
language sql stable security definer set search_path = public as $$
  select (select laporan_tutup from pos_settings where id = 1)
     and exists (select 1 from pos_recipes r join pos_ingredients i on i.id = r.ingredient_id where i.active)
$$;
revoke execute on function public.pos_stok_tengah() from public, anon;
grant execute on function public.pos_stok_tengah() to authenticated;
revoke execute on function public.pos__stock_required() from public, anon, authenticated;
