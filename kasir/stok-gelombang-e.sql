-- Stok bahan gelombang (e): saran 5, 8, 11, 13, 15, 22, 25, 28, 29, 30 (+27 label & 43 CSV di layar pemilik).
--  25 Acara luar: lokasi 'acara' (pindah ke acara lalu kembali; sisa acara tidak ikut hitung kru).
--   5 Batch racikan/kedaluwarsa: tanggal buat + kedaluwarsa per batch, peringatan 2 hari sebelum, tandai habis (FIFO = pakai yang lama dulu).
--   8 Perkiraan mingguan: kebutuhan 7 hari dari rata-rata 14 hari, saran beli & racikan harian.
--  11/13 Peringatan harga naik (>= 10% dari beli sebelumnya) dan menu dengan HPP di atas 35% harga jual (margin 65%).
--  15 Nilai stok per tempat & jenis.  22 Uji resep (R&D): pemakaian dicatat terpisah, bukan selisih.
--  28 Tren waste bulanan vs batas.  29 Minimum naik jelang akhir pekan (faktor Kamis–Sabtu).  30 Rekap belanja bulanan per toko & jenis.
-- Rupiah hanya untuk pemilik (MFA). Dijalankan SETELAH stok-gelombang-c.sql. Batalkan: kasir/batal-stok-gelombang-e.sql.

alter table public.pos_stock_moves drop constraint if exists pos_stock_moves_lokasi_ok;
alter table public.pos_stock_moves add constraint pos_stock_moves_lokasi_ok check (lokasi in ('karavan','gudang','acara'));
alter table public.pos_stock_moves add column if not exists tujuan text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'pos_stock_moves_tujuan_ok') then
    alter table public.pos_stock_moves add constraint pos_stock_moves_tujuan_ok check (tujuan is null or tujuan in ('uji'));
  end if;
end $$;
alter table public.pos_settings add column if not exists faktor_akhir_pekan numeric not null default 1;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'pos_settings_faktor_ok') then
    alter table public.pos_settings add constraint pos_settings_faktor_ok check (faktor_akhir_pekan between 1 and 3);
  end if;
end $$;

create table if not exists public.pos_stock_batches(
  id bigserial primary key,
  ingredient_id bigint not null references public.pos_ingredients(id),
  qty numeric not null check (qty > 0),
  dibuat date not null,
  kedaluwarsa date not null,
  habis_at timestamptz,
  catatan text check (catatan is null or length(catatan) <= 120),
  at timestamptz not null default now(),
  check (kedaluwarsa >= dibuat)
);
create index if not exists pos_stock_batches_aktif on public.pos_stock_batches(kedaluwarsa) where habis_at is null;
alter table public.pos_stock_batches enable row level security;
revoke all on table public.pos_stock_batches from public, anon, authenticated;
revoke all on sequence public.pos_stock_batches_id_seq from public, anon, authenticated;
grant select, insert, update, delete on table public.pos_stock_batches to service_role;
grant usage, select on sequence public.pos_stock_batches_id_seq to service_role;

-- 29: faktor minimum hari ini (Kamis, Jumat, Sabtu WITA memakai faktor akhir pekan).
create or replace function public.pos__stok_faktor_min() returns numeric
language sql stable security definer set search_path = public as $$
  select case when extract(dow from now() at time zone 'Asia/Makassar') in (4, 5, 6)
              then (select faktor_akhir_pekan from pos_settings where id = 1) else 1 end
$$;
revoke execute on function public.pos__stok_faktor_min() from public, anon, authenticated;

-- Pindah stok: sama dengan gelombang (b) + tempat 'acara'.
create or replace function public.pos_stok_pindah(p_ing bigint, p_qty numeric, p_dari text, p_ke text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_actor text := pos__stock_actor(); v_ada numeric;
begin
  if p_dari not in ('karavan','gudang','acara') or p_ke not in ('karavan','gudang','acara') or p_dari = p_ke then raise exception 'Pilih dari dan ke'; end if;
  if not exists (select 1 from pos_ingredients where id = p_ing) then raise exception 'Bahan tidak ada'; end if;
  if p_qty is null or p_qty <= 0 or p_qty > 1000000000 then raise exception 'Jumlah tidak valid'; end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_stock', 0));
  v_ada := pos__stock_level_lokasi(p_ing, p_dari);
  if p_qty > v_ada then raise exception 'Stok di % hanya %', p_dari, round(v_ada, 2); end if;
  insert into pos_stock_moves(ingredient_id, kind, qty, note, by_user, source, lokasi) values
    (p_ing, 'koreksi', -p_qty, 'pindah ' || p_dari || ' → ' || p_ke, auth.uid(), v_actor, p_dari),
    (p_ing, 'koreksi', p_qty, 'pindah ' || p_dari || ' → ' || p_ke, auth.uid(), v_actor, p_ke);
  return jsonb_build_object('karavan', pos__stock_level_lokasi(p_ing, 'karavan'), 'gudang', pos__stock_level_lokasi(p_ing, 'gudang'),
    'acara', pos__stock_level_lokasi(p_ing, 'acara'));
end $$;

-- Daftar belanja: sama dengan gelombang (b), minimum dikali faktor akhir pekan.
create or replace function public.pos_stok_belanja() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform pos__stock_actor();
  return coalesce((with laju as (
      select i.id, i.name, i.unit, i.jenis, i.buy_unit, i.buy_qty, i.min_qty * pos__stok_faktor_min() as min_qty, i.supplier_name, i.supplier_wa,
             pos__stock_level(i.id) as lvl,
             coalesce((select -sum(m.qty) / 14 from pos_stock_moves m where m.ingredient_id = i.id and m.kind in ('jual','waste')
                        and m.at > now() - interval '14 days'), 0) as per_hari,
             coalesce((select sum((y->>'jumlah_kemasan')::numeric * (y->>'isi_per_kemasan')::numeric)
                         from pos_stock_drafts d, jsonb_array_elements(d.baris) y
                        where d.status = 'dipesan' and (y->>'bahan_id')::bigint = i.id), 0) as dipesan,
             (select jsonb_build_object('toko', d.toko, 'tanggal', d.tanggal,
                       'per_satuan', round((y->>'harga_total')::numeric / ((y->>'jumlah_kemasan')::numeric * (y->>'isi_per_kemasan')::numeric), 2))
                from pos_stock_drafts d, jsonb_array_elements(d.baris) y
               where d.status = 'disetujui' and (y->>'bahan_id')::bigint = i.id and y ? 'harga_total'
               order by d.tanggal desc, d.id desc limit 1) as terakhir
        from pos_ingredients i where i.active),
    perlu as (
      select *, greatest(min_qty * 2, per_hari * 7) - lvl - dipesan as kurang from laju
       where (min_qty > 0 and lvl <= min_qty) or (per_hari > 0 and lvl < per_hari * 2))
    select jsonb_agg(jsonb_build_object('toko', coalesce(nullif(toko, ''), 'Belum ada toko'), 'wa', wa, 'barang', barang) order by toko)
      from (select coalesce(supplier_name, terakhir->>'toko', '') as toko, max(supplier_wa) as wa,
                   jsonb_agg(jsonb_build_object('id', id, 'nama', name, 'satuan', unit, 'jenis', jenis, 'sisa', round(lvl, 2),
                     'hari', case when per_hari > 0 then round(lvl / per_hari, 1) end, 'dipesan', dipesan,
                     'beli', case when kurang <= 0 then 0 when buy_qty > 1 then ceil(kurang / buy_qty) else ceil(kurang) end,
                     'kemasan', case when buy_qty > 1 then buy_unit else unit end, 'terakhir', terakhir) order by name) as barang
              from perlu group by 1) g), '[]');
end $$;

-- 5: batch racikan / kedaluwarsa (pemilik/Claude). Kru melihat peringatan lewat pemilik (kru tidak buka layar ini).
create or replace function public.pos_stok_batch_tambah(p_ing bigint, p_qty numeric, p_dibuat date, p_kedaluwarsa date, p_catatan text)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  perform pos__stock_actor();
  if not exists (select 1 from pos_ingredients where id = p_ing) then raise exception 'Bahan tidak ada'; end if;
  if p_qty is null or p_qty <= 0 or p_qty > 1000000000 then raise exception 'Jumlah tidak valid'; end if;
  if p_dibuat is null or p_kedaluwarsa is null or p_kedaluwarsa < p_dibuat or p_kedaluwarsa - p_dibuat > 730 then raise exception 'Tanggal tidak valid'; end if;
  insert into pos_stock_batches(ingredient_id, qty, dibuat, kedaluwarsa, catatan)
  values (p_ing, p_qty, p_dibuat, p_kedaluwarsa, nullif(left(trim(coalesce(p_catatan, '')), 120), '')) returning id into v_id;
  return v_id;
end $$;

create or replace function public.pos_stok_batch_habis(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform pos__stock_actor();
  update pos_stock_batches set habis_at = now() where id = p_id and habis_at is null;
  if not found then raise exception 'Batch tidak ada atau sudah habis'; end if;
end $$;

-- Batch yang belum habis, yang paling dulu kedaluwarsa di atas (FIFO). 'segera' = kedaluwarsa <= 2 hari lagi.
create or replace function public.pos_stok_batch_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform pos__stock_actor();
  return coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'bahan_id', b.ingredient_id, 'nama', i.name, 'satuan', i.unit,
      'qty', b.qty, 'dibuat', b.dibuat, 'kedaluwarsa', b.kedaluwarsa, 'catatan', b.catatan,
      'segera', b.kedaluwarsa <= (now() at time zone 'Asia/Makassar')::date + 2,
      'lewat', b.kedaluwarsa < (now() at time zone 'Asia/Makassar')::date) order by b.kedaluwarsa, b.id)
    from pos_stock_batches b join pos_ingredients i on i.id = b.ingredient_id where b.habis_at is null), '[]');
end $$;

-- 8: perkiraan 7 hari ke depan (tanpa rupiah).
create or replace function public.pos_stok_perkiraan() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform pos__stock_actor();
  return coalesce((select jsonb_agg(x order by x->>'nama') from (
    select jsonb_build_object('id', i.id, 'nama', i.name, 'satuan', i.unit, 'olahan', i.processed,
        'per_hari', round(h.per_hari, 2), 'butuh_7_hari', round(h.per_hari * 7, 2), 'sisa', round(pos__stock_level(i.id), 2),
        'kurang', round(greatest(h.per_hari * 7 - pos__stock_level(i.id), 0), 2)) as x
      from pos_ingredients i
      cross join lateral (select coalesce(-sum(m.qty) / 14, 0) as per_hari from pos_stock_moves m
                           where m.ingredient_id = i.id and m.kind in ('jual','produksi_keluar','waste') and m.at > now() - interval '14 days') h
     where i.active and h.per_hari > 0) q), '[]');
end $$;

-- 11/13: peringatan harga (HANYA pemilik): bahan yang harga beli terakhirnya naik >= 10%, dan menu dengan HPP > 35% harga jual.
create or replace function public.pos_stok_peringatan_harga() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return jsonb_build_object(
    'harga_naik', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'nama', nama, 'toko', toko, 'lama', lama, 'baru', baru,
        'naik_persen', round((baru - lama) * 100 / lama, 1)) order by nama) from (
      select i.id, i.name as nama, p.toko, p.per_satuan as baru,
             lag(p.per_satuan) over (partition by i.id order by p.tanggal, p.did) as lama,
             row_number() over (partition by i.id order by p.tanggal desc, p.did desc) as rn
        from pos_ingredients i
        join lateral (select d.id as did, d.toko, d.tanggal,
                        (y->>'harga_total')::numeric / ((y->>'jumlah_kemasan')::numeric * (y->>'isi_per_kemasan')::numeric) as per_satuan
                        from pos_stock_drafts d, jsonb_array_elements(d.baris) y
                       where d.status = 'disetujui' and (y->>'bahan_id')::bigint = i.id and y ? 'harga_total') p on true) t
      where rn = 1 and lama > 0 and baru >= lama * 1.1), '[]'),
    'margin', coalesce((select jsonb_agg(jsonb_build_object('variant_id', v.id, 'menu', it.name || ' ' || v.name, 'harga', v.price,
        'hpp', round(c.hpp), 'persen', round(c.hpp * 100 / v.price, 1), 'harga_minimal', ceil(c.hpp / 0.35 / 500) * 500) order by it.name, v.name)
      from pos_variants v join pos_items it on it.id = v.item_id
      cross join lateral (select coalesce(sum(r.qty * i.cost_per_unit), 0) as hpp from pos_recipes r
                           join pos_ingredients i on i.id = r.ingredient_id where r.variant_id = v.id) c
     where v.active and v.price > 0 and c.hpp > v.price * 0.35), '[]'));
end $$;

-- 15: nilai stok per tempat & jenis (HANYA pemilik).
create or replace function public.pos_stok_nilai() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return (with x as (select m.lokasi, i.jenis, greatest(sum(m.qty), 0) * i.cost_per_unit as n
                       from pos_stock_moves m join pos_ingredients i on i.id = m.ingredient_id
                      where i.active group by m.lokasi, i.jenis, i.id, i.cost_per_unit)
    select jsonb_build_object('total', coalesce(round(sum(n)), 0),
      'per_tempat', coalesce((select jsonb_object_agg(lokasi, v) from (select lokasi, round(sum(n)) v from x group by lokasi) a), '{}'),
      'per_jenis', coalesce((select jsonb_object_agg(jenis, v) from (select jenis, round(sum(n)) v from x group by jenis) b), '{}'))
    from x);
end $$;

-- 22: uji resep / R&D (pemilik/Claude). Bahan keluar sebagai 'koreksi' bertanda tujuan 'uji' -> bukan selisih tak terjelaskan.
create or replace function public.pos_stok_uji(p_items jsonb, p_catatan text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_actor text := pos__stock_actor(); x jsonb; v_cat text := trim(coalesce(p_catatan, ''));
begin
  if length(v_cat) not between 3 and 200 then raise exception 'Tulis resep yang diuji (3–200 huruf)'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Isi bahan yang dipakai'; end if;
  for x in select * from jsonb_array_elements(p_items) loop
    if coalesce(x->>'ingredient_id', '') !~ '^[0-9]{1,18}$' or coalesce(x->>'qty', '') !~ '^[0-9]+(\.[0-9]+)?$'
       or (x->>'qty')::numeric <= 0 or (x->>'qty')::numeric > 1000000 then raise exception 'Isian uji tidak valid'; end if;
    if not exists (select 1 from pos_ingredients where id = (x->>'ingredient_id')::bigint) then raise exception 'Bahan tidak ada'; end if;
    insert into pos_stock_moves(ingredient_id, kind, qty, note, by_user, source, tujuan)
    values ((x->>'ingredient_id')::bigint, 'koreksi', -(x->>'qty')::numeric, left('uji resep · ' || v_cat, 200), auth.uid(), v_actor, 'uji');
  end loop;
  return jsonb_build_object('ok', true, 'n', jsonb_array_length(p_items));
end $$;

-- 28: tren waste per bulan (HANYA pemilik): nilai waste, nilai uji, dan persen waste terhadap pemakaian.
create or replace function public.pos_stok_tren_waste(p_bulan int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('bulan', to_char(b, 'YYYY-MM'), 'waste', w, 'uji', u, 'pakai', p,
      'persen', case when p > 0 then round(w * 100 / p, 1) end) order by b)
    from (select date_trunc('month', m.at at time zone 'Asia/Makassar') as b,
                 round(coalesce(-sum(m.qty * i.cost_per_unit) filter (where m.kind = 'waste'), 0)) as w,
                 round(coalesce(-sum(m.qty * i.cost_per_unit) filter (where m.tujuan = 'uji'), 0)) as u,
                 round(coalesce(-sum(m.qty * i.cost_per_unit) filter (where m.kind in ('jual','batal','produksi_keluar')), 0)) as p
            from pos_stock_moves m join pos_ingredients i on i.id = m.ingredient_id
           where m.at > date_trunc('month', now()) - make_interval(months => least(greatest(coalesce(p_bulan, 6), 1), 24))
           group by 1) t), '[]');
end $$;

-- 30: rekap belanja satu bulan per toko & jenis (HANYA pemilik). p_bulan = tanggal mana pun di bulan itu.
create or replace function public.pos_stok_rekap_belanja(p_bulan date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return (with x as (
      select d.toko, coalesce(i.jenis, 'bahan') as jenis, (y->>'harga_total')::numeric as harga
        from pos_stock_drafts d cross join jsonb_array_elements(d.baris) y
        left join pos_ingredients i on i.id = (y->>'bahan_id')::bigint
       where d.status = 'disetujui' and y ? 'harga_total' and date_trunc('month', d.tanggal) = date_trunc('month', p_bulan))
    select jsonb_build_object('total', coalesce(sum(harga), 0),
      'per_toko', coalesce((select jsonb_object_agg(toko, v) from (select toko, sum(harga) v from x group by toko) a), '{}'),
      'per_jenis', coalesce((select jsonb_object_agg(jenis, v) from (select jenis, sum(harga) v from x group by jenis) b), '{}'),
      'retur', coalesce((select sum(r.nilai) from pos_stock_returns r join pos_stock_drafts d on d.id = r.draft_id
                          where date_trunc('month', d.tanggal) = date_trunc('month', p_bulan)), 0)) from x);
end $$;

create or replace function public.pos_stok_faktor_set(p_faktor numeric) returns numeric
language plpgsql security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_faktor is null or p_faktor < 1 or p_faktor > 3 then raise exception 'Faktor 1–3'; end if;
  update pos_settings set faktor_akhir_pekan = round(p_faktor, 2) where id = 1;
  perform pos__audit('pos_settings', '1', 'faktor_akhir_pekan', null, jsonb_build_object('faktor', p_faktor));
  return round(p_faktor, 2);
end $$;

create or replace function public.pos_stok_faktor() returns numeric
language plpgsql stable security definer set search_path = public as $$
begin
  perform pos__stock_actor();
  return (select faktor_akhir_pekan from pos_settings where id = 1);
end $$;

do $$ declare f text; begin
  foreach f in array array['public.pos_stok_batch_tambah(bigint, numeric, date, date, text)', 'public.pos_stok_batch_habis(bigint)',
    'public.pos_stok_batch_list()', 'public.pos_stok_perkiraan()', 'public.pos_stok_peringatan_harga()', 'public.pos_stok_nilai()',
    'public.pos_stok_uji(jsonb, text)', 'public.pos_stok_tren_waste(integer)', 'public.pos_stok_rekap_belanja(date)',
    'public.pos_stok_faktor_set(numeric)', 'public.pos_stok_faktor()'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;
