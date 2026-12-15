-- Stok bahan gelombang (c): saran 3, 9, 22, 24, 28 + keputusan pemilik 16 Des (hitung tutup/serah terima).
--  Cap waktu per bahan: tiap isian hitung boleh membawa 'at' (jam bahan itu ditimbang). Selisih dibandingkan dengan stok
--    karavan PADA JAM ITU; penjualan sesudahnya tetap terpotong resep -> kru boleh tetap melayani sambil menghitung.
--  Urutan hitung: kemasan/hadiah/habis pakai (cadangan) dulu, bahan yang sedang dipakai terakhir (urut_hitung bisa diatur).
--  Jendela: layar hitung tutup dibuka 30 menit sebelum jam tutup (pos_settings.open_to); selesai > 30 menit sesudahnya
--    -> pos_stock_counts.terlambat = true, tampil di laporan pemilik.
--  24 Hitung BUKA bahan kunci (tanpa foto, sekali per shift). 9 Hitung tengah shift otomatis (pertengahan shift, 2 bahan).
--  22 Pemakaian nyata vs resep per shift (buka -> tutup). 28 Hitung penuh mingguan (hari diatur; semua bahan aktif).
--  3 Riwayat gerak per bahan (jenis gerak terlihat).
-- Kru hanya menerima nama/satuan/status; angka seharusnya, selisih, dan rupiah hanya untuk pemilik.
-- Dijalankan SETELAH stok-gelombang-b.sql. Bila kasir/setup.sql dijalankan ulang, jalankan lagi b lalu c.
-- Batalkan: kasir/batal-stok-gelombang-c.sql.

alter table public.pos_stock_counts drop constraint if exists pos_stock_counts_kind_check;
alter table public.pos_stock_counts add constraint pos_stock_counts_kind_check check (kind in ('tutup','pemilik','buka'));
alter table public.pos_stock_counts add column if not exists terlambat boolean not null default false;
alter table public.pos_ingredients add column if not exists kunci boolean not null default false;
alter table public.pos_ingredients add column if not exists urut_hitung int;
alter table public.pos_settings add column if not exists shift_jam numeric not null default 8;
alter table public.pos_settings add column if not exists hari_hitung_penuh int;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'pos_settings_stok_c_ok') then
    alter table public.pos_settings add constraint pos_settings_stok_c_ok
      check (shift_jam between 2 and 16 and (hari_hitung_penuh is null or hari_hitung_penuh between 0 and 6));
  end if;
end $$;

-- Bahan yang wajib dihitung saat tutup: bahan beresep; pada hari hitung penuh: semua bahan aktif.
create or replace function public.pos__stok_daftar_hitung() returns bigint[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(i.id), '{}') from pos_ingredients i
   where i.active and (exists (select 1 from pos_recipes r where r.ingredient_id = i.id)
         or extract(dow from now() at time zone 'Asia/Makassar') = (select hari_hitung_penuh from pos_settings where id = 1))
$$;
revoke execute on function public.pos__stok_daftar_hitung() from public, anon, authenticated;

-- Stok karavan pada satu jam tertentu.
create or replace function public.pos__stock_level_pada(p_ing bigint, p_at timestamptz) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(qty), 0) from pos_stock_moves where ingredient_id = p_ing and lokasi = 'karavan' and at <= p_at
$$;
revoke execute on function public.pos__stock_level_pada(bigint, timestamptz) from public, anon, authenticated;

-- Hitung karavan dengan cap waktu per bahan. 'at' opsional (bawaan: sekarang), paling lama 3 jam lalu.
create or replace function public.pos__stock_count_apply(p_count bigint, p_items jsonb, p_allowed bigint[],
                                                         p_actor text, p_note text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare e record; v_lvl numeric; v_out jsonb := '[]'::jsonb; v_seen bigint[] := '{}'; v_at timestamptz;
begin
  for e in select (x->>'ingredient_id')::bigint as ing, x->>'counted' as c, x->>'at' as at from jsonb_array_elements(p_items) x loop
    if e.ing is null or not (e.ing = any (p_allowed)) then raise exception 'Bahan tidak ada di daftar hitung'; end if;
    if e.ing = any (v_seen) then raise exception 'Bahan yang sama ditulis dua kali'; end if;
    if e.c is null or e.c !~ '^[0-9]+(\.[0-9]+)?$' or e.c::numeric > 1000000000 then
      raise exception 'Hitungan stok tidak valid';
    end if;
    v_at := now();
    if e.at is not null then
      begin v_at := e.at::timestamptz; exception when others then raise exception 'Jam hitung tidak valid'; end;
      if v_at > now() + interval '2 minutes' or v_at < now() - interval '3 hours' then raise exception 'Jam hitung tidak valid'; end if;
      v_at := least(v_at, now());
    end if;
    v_seen := v_seen || e.ing;
    v_lvl := pos__stock_level_pada(e.ing, v_at);
    insert into pos_stock_moves(ingredient_id, kind, qty, counted, count_id, by_user, source, note, at)
    values (e.ing, 'hitung', e.c::numeric - v_lvl, e.c::numeric, p_count, auth.uid(), p_actor, p_note, v_at);
    v_out := v_out || jsonb_build_object('ingredient_id', e.ing, 'expected', v_lvl, 'counted', e.c::numeric,
                                         'selisih', e.c::numeric - v_lvl, 'at', v_at);
  end loop;
  return v_out;
end $$;
revoke execute on function public.pos__stock_count_apply(bigint, jsonb, bigint[], text, text) from public, anon, authenticated;

-- Daftar hitung tutup untuk kru: urut (cadangan & kemasan dulu, yang sedang dipakai terakhir) + jendela waktu.
create or replace function public.pos_stock_count_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'unit', i.unit, 'jenis', i.jenis)
                     order by coalesce(i.urut_hitung, case when i.jenis <> 'bahan' then 0 when i.kunci then 90 else 50 end), i.id)
                     from pos_ingredients i where i.id = any (pos__stok_daftar_hitung())), '[]'::jsonb);
end $$;

-- Jendela hitung tutup (untuk layar kru): mulai 30 menit sebelum jam tutup, batas 30 menit sesudahnya.
create or replace function public.pos_stok_jendela() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_to int := (select open_to from pos_settings where id = 1); v_tutup timestamp; v_now timestamp := now() at time zone 'Asia/Makassar';
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if v_to is null then return jsonb_build_object('ada', false); end if;
  v_tutup := date_trunc('day', v_now) + make_interval(hours => v_to);
  if v_tutup < v_now - interval '6 hours' then v_tutup := v_tutup + interval '1 day';
  elsif v_tutup > v_now + interval '18 hours' then v_tutup := v_tutup - interval '1 day'; end if;
  return jsonb_build_object('ada', true, 'mulai', v_tutup - interval '30 minutes', 'batas', v_tutup + interval '30 minutes',
    'buka', v_now >= v_tutup - interval '30 minutes', 'lewat', v_now > v_tutup + interval '30 minutes',
    'penuh', extract(dow from v_now) = (select hari_hitung_penuh from pos_settings where id = 1));
end $$;

-- Tandai hitung tutup terlambat (> 30 menit sesudah jam tutup).
create or replace function public.pos__stok_tandai_terlambat() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_to int := (select open_to from pos_settings where id = 1); v_lewat interval;
begin
  if new.kind = 'tutup' and v_to is not null then
    v_lewat := ((now() at time zone 'Asia/Makassar')::time - make_time(v_to, 0, 0));
    if v_lewat < interval '0' then v_lewat := v_lewat + interval '24 hours'; end if;
    new.terlambat := v_lewat > interval '30 minutes' and v_lewat < interval '6 hours';
  end if;
  return new;
end $$;
revoke execute on function public.pos__stok_tandai_terlambat() from public, anon, authenticated;
drop trigger if exists pos_stock_counts_terlambat on public.pos_stock_counts;
create trigger pos_stock_counts_terlambat before insert on public.pos_stock_counts
  for each row execute function public.pos__stok_tandai_terlambat();

-- Hitung tutup kru: sama dengan setup.sql, kecuali daftar bahan dari pos__stok_daftar_hitung() (hitung penuh mingguan).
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
  v_list := pos__stok_daftar_hitung();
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

-- Hitung tengah shift: sama dengan setup.sql, kecuali dibandingkan dengan stok karavan.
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
      'expected', round(pos__stock_level_lokasi(i.id, 'karavan'), 2), 'selisih', round((x->>'counted')::numeric - pos__stock_level_lokasi(i.id, 'karavan'), 2),
      'value', round(((x->>'counted')::numeric - pos__stock_level_lokasi(i.id, 'karavan')) * i.cost_per_unit)) order by i.name)
    into v_res
    from pos_ingredients i join jsonb_array_elements(p_items) x on (x->>'ingredient_id') = i.id::text
   where i.id = any(c.ingredient_ids);
  update pos_spot_checks set done_at = now(), done_by = auth.uid(), photo_path = v_photo, results = v_res where id = p_id;
  perform pos__audit('pos_spot_checks', p_id::text, 'hitung', null, jsonb_build_object('late', now() > c.due_at));
  return jsonb_build_object('ok', true, 'late', now() > c.due_at);
end $$;

-- 24: bahan kunci untuk hitung BUKA (kru). Bila pemilik belum memilih: 5 bahan beresep dengan pemakaian terbesar 14 hari.
create or replace function public.pos__stok_kunci() returns bigint[]
language sql stable security definer set search_path = public as $$
  select case when exists (select 1 from pos_ingredients where kunci and active)
    then (select array_agg(id) from pos_ingredients where kunci and active)
    else coalesce((select array_agg(id) from (select i.id from pos_ingredients i
           where i.active and exists (select 1 from pos_recipes r where r.ingredient_id = i.id)
           order by coalesce((select -sum(m.qty) * i.cost_per_unit from pos_stock_moves m where m.ingredient_id = i.id
                               and m.kind = 'jual' and m.at > now() - interval '14 days'), 0) desc, i.id limit 5) t), '{}') end
$$;
revoke execute on function public.pos__stok_kunci() from public, anon, authenticated;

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

-- Hitung buka (kru): bahan kunci, tanpa foto, sekali per shift. Kru tidak menerima angka seharusnya.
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

-- 9: hitung tengah shift otomatis. Dipanggil layar kru; membuat SATU permintaan per shift pada pertengahan shift
-- (jam buka shift + setengah lama shift), 2 bahan acak dari 6 bahan beresep dengan nilai stok terbesar. Lalu = pos_spot_pending.
create or replace function public.pos_stok_tengah() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_shift pos_shifts; v_jam numeric := (select shift_jam from pos_settings where id = 1); v_ids bigint[];
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  select * into v_shift from pos_shifts where cashier = auth.uid() and closed_at is null order by opened_at desc, id desc limit 1;
  if v_shift.id is not null and now() >= v_shift.opened_at + make_interval(secs => v_jam * 1800) then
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

-- 22: pemakaian nyata vs resep per shift (buka -> tutup), bahan yang dihitung di keduanya. HANYA pemilik.
create or replace function public.pos_stok_pemakaian(p_dari date, p_sampai date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_dari is null or p_sampai is null or p_sampai < p_dari or p_sampai - p_dari > 92 then raise exception 'Rentang tanggal tidak valid'; end if;
  return coalesce((select jsonb_agg(x order by x->>'buka_at' desc) from (
    select jsonb_build_object('shift_id', s.id, 'kasir', coalesce(st.name, ''), 'buka_at', b.at, 'tutup_at', t.at,
        'terlambat', tc.terlambat, 'nama', i.name, 'satuan', i.unit, 'buka', b.counted, 'tutup', t.counted,
        'tambah', w.tambah, 'resep', w.resep, 'waste', w.waste,
        'nyata', b.counted + w.tambah - t.counted,
        'selisih', (b.counted + w.tambah - t.counted) - w.resep - w.waste,
        'persen', case when w.resep > 0 then round(((b.counted + w.tambah - t.counted) - w.resep - w.waste) * 100 / w.resep, 1) end,
        'nilai', round(((b.counted + w.tambah - t.counted) - w.resep - w.waste) * i.cost_per_unit)) as x
      from pos_shifts s
      join pos_stock_counts bc on bc.shift_id = s.id and bc.kind = 'buka'
      join pos_stock_counts tc on tc.shift_id = s.id and tc.kind = 'tutup'
      join pos_stock_moves b on b.count_id = bc.id
      join pos_stock_moves t on t.count_id = tc.id and t.ingredient_id = b.ingredient_id
      join pos_ingredients i on i.id = b.ingredient_id
      left join kk_staff st on st.user_id = s.cashier
      cross join lateral (select
          coalesce(sum(m.qty) filter (where m.kind in ('masuk','produksi_masuk','koreksi')), 0) as tambah,
          coalesce(-sum(m.qty) filter (where m.kind in ('jual','batal','produksi_keluar')), 0) as resep,
          coalesce(-sum(m.qty) filter (where m.kind = 'waste'), 0) as waste
        from pos_stock_moves m where m.ingredient_id = b.ingredient_id and m.lokasi = 'karavan'
         and m.at > b.at and m.at <= t.at and m.kind <> 'hitung') w
     where (s.opened_at at time zone 'Asia/Makassar')::date between p_dari and p_sampai) q), '[]');
end $$;

-- Stok per tempat + jenis + setelan hitung (pemilik/Claude; tanpa rupiah). Sama dengan gelombang (b) + kunci & urut.
create or replace function public.pos_stok_lokasi() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform pos__stock_actor();
  return coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'jenis', i.jenis, 'etalase', i.etalase, 'kunci', i.kunci, 'urut', i.urut_hitung,
      'karavan', pos__stock_level_lokasi(i.id, 'karavan'), 'gudang', pos__stock_level_lokasi(i.id, 'gudang')) order by i.id)
    from pos_ingredients i where i.active), '[]');
end $$;

-- 3: riwayat gerak satu bahan (jenis gerak, tempat, catatan; tanpa rupiah). Pemilik/Claude.
create or replace function public.pos_stok_riwayat(p_ing bigint, p_limit int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform pos__stock_actor();
  return coalesce((select jsonb_agg(jsonb_build_object('at', m.at, 'kind', m.kind, 'qty', m.qty, 'counted', m.counted,
      'lokasi', m.lokasi, 'note', m.note, 'reason', m.reason, 'source', m.source) order by m.at desc, m.id desc)
    from (select * from pos_stock_moves where ingredient_id = p_ing order by at desc, id desc limit least(greatest(coalesce(p_limit, 30), 1), 200)) m), '[]');
end $$;

-- Setelan hitung (pemilik): lama shift (jam), hari hitung penuh (0=Minggu..6, null=tidak), per bahan: kunci & urutan.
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
  if p ? 'bahan' then
    if coalesce(p->'bahan'->>'id', '') !~ '^[0-9]{1,18}$' then raise exception 'Bahan tidak ada'; end if;
    update pos_ingredients set kunci = coalesce((p->'bahan'->>'kunci')::boolean, kunci),
      urut_hitung = case when p->'bahan' ? 'urut' then nullif(p->'bahan'->>'urut', '')::int else urut_hitung end
     where id = (p->'bahan'->>'id')::bigint;
    if not found then raise exception 'Bahan tidak ada'; end if;
  end if;
  if p <> '{}'::jsonb then perform pos__audit('pos_settings', '1', 'stok_hitung', null, p); end if;
  return (select jsonb_build_object('shift_jam', shift_jam, 'hari_hitung_penuh', hari_hitung_penuh) from pos_settings where id = 1);
end $$;

do $$ declare f text; begin
  foreach f in array array['public.pos_stock_count_list()', 'public.pos_stock_count_submit(jsonb, text)', 'public.pos_spot_submit(bigint, jsonb, text)',
    'public.pos_stok_jendela()', 'public.pos_stok_buka_list()', 'public.pos_stok_hitung_buka(jsonb)', 'public.pos_stok_tengah()'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  foreach f in array array['public.pos_stok_pemakaian(date, date)', 'public.pos_stok_riwayat(bigint, integer)',
    'public.pos_stok_setelan_hitung(jsonb)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;
