-- Stok bahan gelombang (b): saran 1, 4, 6, 10, 14, 18, 20, 21 + 60 (rekap kasir).
--  6  Dua tempat: kolom lokasi di pergerakan stok (karavan | gudang), pindah stok, hitung gudang oleh pemilik.
--     Hitung kru (tutup) membandingkan rak dengan stok KARAVAN saja; stok gudang tidak ikut dihitung kru.
--  4/10/14/60  Jenis barang: bahan | kemasan | hadiah | habis_pakai; tanda etalase untuk makanan siap jual.
--  1/18/20  Daftar belanja per toko: stok di bawah minimum atau cukup < 2 hari, dikurangi yang sudah dipesan.
--  21  Riwayat harga per toko (dari draf yang disetujui) + biaya promo porsi gratis (stok sudah terpotong di checkout).
-- Semua nilai rupiah hanya untuk pemilik (MFA) / Claude. Dijalankan SETELAH kasir/setup.sql dan stok-gelombang-a2.sql.
-- PENTING: bila kasir/setup.sql dijalankan ulang, jalankan lagi file ini (menimpa pos__stock_count_apply).
-- Batalkan: kasir/batal-stok-gelombang-b.sql.

alter table public.pos_stock_moves add column if not exists lokasi text not null default 'karavan';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'pos_stock_moves_lokasi_ok') then
    alter table public.pos_stock_moves add constraint pos_stock_moves_lokasi_ok check (lokasi in ('karavan','gudang'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'pos_ingredients_jenis_ok') then
    alter table public.pos_ingredients add column if not exists jenis text not null default 'bahan';
    alter table public.pos_ingredients add constraint pos_ingredients_jenis_ok
      check (jenis in ('bahan','kemasan','hadiah','habis_pakai'));
  end if;
end $$;
alter table public.pos_ingredients add column if not exists etalase boolean not null default false;
create index if not exists pos_stock_moves_lokasi on public.pos_stock_moves(ingredient_id, lokasi) where lokasi <> 'karavan';

create or replace function public.pos__stock_level_lokasi(p_ing bigint, p_lokasi text) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(qty), 0) from pos_stock_moves where ingredient_id = p_ing and lokasi = p_lokasi
$$;
revoke execute on function public.pos__stock_level_lokasi(bigint, text) from public, anon, authenticated;

-- Hitung kru/pemilik di karavan: dibandingkan dengan stok karavan (gudang tidak ikut). Sama dengan setup.sql kecuali v_lvl.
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
revoke execute on function public.pos__stock_count_apply(bigint, jsonb, bigint[], text, text) from public, anon, authenticated;

-- Pindah stok antar tempat (pemilik/Claude). Total stok tidak berubah.
create or replace function public.pos_stok_pindah(p_ing bigint, p_qty numeric, p_dari text, p_ke text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_actor text := pos__stock_actor(); v_ada numeric;
begin
  if p_dari not in ('karavan','gudang') or p_ke not in ('karavan','gudang') or p_dari = p_ke then raise exception 'Pilih dari dan ke'; end if;
  if not exists (select 1 from pos_ingredients where id = p_ing) then raise exception 'Bahan tidak ada'; end if;
  if p_qty is null or p_qty <= 0 or p_qty > 1000000000 then raise exception 'Jumlah tidak valid'; end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_stock', 0));
  v_ada := pos__stock_level_lokasi(p_ing, p_dari);
  if p_qty > v_ada then raise exception 'Stok di % hanya %', p_dari, round(v_ada, 2); end if;
  insert into pos_stock_moves(ingredient_id, kind, qty, note, by_user, source, lokasi) values
    (p_ing, 'koreksi', -p_qty, 'pindah ' || p_dari || ' → ' || p_ke, auth.uid(), v_actor, p_dari),
    (p_ing, 'koreksi', p_qty, 'pindah ' || p_dari || ' → ' || p_ke, auth.uid(), v_actor, p_ke);
  return jsonb_build_object('karavan', pos__stock_level_lokasi(p_ing, 'karavan'), 'gudang', pos__stock_level_lokasi(p_ing, 'gudang'));
end $$;

-- Hitung gudang (pemilik/Claude, mis. sebulan sekali di rumah). p_items: [{ingredient_id, counted}].
create or replace function public.pos_stok_hitung_gudang(p_items jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_actor text := pos__stock_actor(); x jsonb; v_ing bigint; v_lvl numeric; v_out jsonb := '[]';
begin
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Isi hitungan'; end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_stock', 0));
  for x in select * from jsonb_array_elements(p_items) loop
    if coalesce(x->>'ingredient_id', '') !~ '^[0-9]{1,18}$' or coalesce(x->>'counted', '') !~ '^[0-9]+(\.[0-9]+)?$' then
      raise exception 'Hitungan stok tidak valid';
    end if;
    v_ing := (x->>'ingredient_id')::bigint;
    if not exists (select 1 from pos_ingredients where id = v_ing) then raise exception 'Bahan tidak ada'; end if;
    v_lvl := pos__stock_level_lokasi(v_ing, 'gudang');
    insert into pos_stock_moves(ingredient_id, kind, qty, counted, by_user, source, note, lokasi)
    values (v_ing, 'hitung', (x->>'counted')::numeric - v_lvl, (x->>'counted')::numeric, auth.uid(), v_actor, 'hitung gudang', 'gudang');
    v_out := v_out || jsonb_build_object('ingredient_id', v_ing, 'counted', (x->>'counted')::numeric);
  end loop;
  return v_out;
end $$;

-- Jenis barang + etalase (pemilik). Hadiah/kemasan/habis pakai tetap memakai stok, minimum, dan daftar belanja yang sama.
create or replace function public.pos_stok_jenis_set(p_ing bigint, p_jenis text, p_etalase boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if coalesce(p_jenis, '') not in ('bahan','kemasan','hadiah','habis_pakai') then raise exception 'Jenis tidak dikenal'; end if;
  update pos_ingredients set jenis = p_jenis, etalase = coalesce(p_etalase, false) where id = p_ing;
  if not found then raise exception 'Bahan tidak ada'; end if;
  perform pos__audit('pos_ingredients', p_ing::text, 'jenis', null, jsonb_build_object('jenis', p_jenis, 'etalase', p_etalase));
end $$;

-- Stok per tempat + jenis (pemilik/Claude; tanpa rupiah).
create or replace function public.pos_stok_lokasi() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform pos__stock_actor();
  return coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'jenis', i.jenis, 'etalase', i.etalase,
      'karavan', pos__stock_level_lokasi(i.id, 'karavan'), 'gudang', pos__stock_level_lokasi(i.id, 'gudang')) order by i.id)
    from pos_ingredients i where i.active), '[]');
end $$;

-- Daftar belanja per toko (saran 1, 18, 20). Masuk daftar bila stok <= minimum ATAU cukup < 2 hari jualan.
-- Saran beli = sampai 2× minimum (atau 7 hari jualan bila lebih besar), dibulatkan ke kemasan. Yang sudah dipesan
-- (draf 'dipesan') dikurangkan. Harga terakhir per toko dari draf yang disetujui (hanya pemilik/Claude).
create or replace function public.pos_stok_belanja() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform pos__stock_actor();
  return coalesce((with laju as (
      select i.id, i.name, i.unit, i.jenis, i.buy_unit, i.buy_qty, i.min_qty, i.supplier_name, i.supplier_wa,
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

-- Riwayat harga satu bahan per toko (saran 21), dari draf yang disetujui. Pemilik/Claude.
create or replace function public.pos_stok_harga_riwayat(p_ing bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform pos__stock_actor();
  return coalesce((select jsonb_agg(jsonb_build_object('toko', d.toko, 'tanggal', d.tanggal, 'merek', y->>'merek',
      'per_satuan', round((y->>'harga_total')::numeric / ((y->>'jumlah_kemasan')::numeric * (y->>'isi_per_kemasan')::numeric), 2))
      order by d.tanggal desc, d.id desc)
    from pos_stock_drafts d, jsonb_array_elements(d.baris) y
   where d.status = 'disetujui' and (y->>'bahan_id')::bigint = p_ing and y ? 'harga_total'), '[]');
end $$;

-- Biaya promo porsi gratis (saran 21): nilai bahan dari baris nota gratis, per hari. HANYA pemilik.
create or replace function public.pos_stok_biaya_promo(p_dari date, p_sampai date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_dari is null or p_sampai is null or p_sampai < p_dari or p_sampai - p_dari > 366 then raise exception 'Rentang tanggal tidak valid'; end if;
  return (select jsonb_build_object('porsi', coalesce(sum(l.qty), 0),
      'nilai', coalesce(round(sum(l.qty * (select coalesce(sum(r.qty * i.cost_per_unit), 0) from pos_recipes r
                                            join pos_ingredients i on i.id = r.ingredient_id where r.variant_id = l.variant_id))), 0))
    from pos_nota_lines l join pos_notas n on n.id = l.nota_id
   where l.free and n.status = 'lunas' and (n.client_at at time zone 'Asia/Makassar')::date between p_dari and p_sampai);
end $$;

do $$ declare f text; begin
  foreach f in array array['public.pos_stok_pindah(bigint, numeric, text, text)', 'public.pos_stok_hitung_gudang(jsonb)',
    'public.pos_stok_jenis_set(bigint, text, boolean)', 'public.pos_stok_lokasi()', 'public.pos_stok_belanja()',
    'public.pos_stok_harga_riwayat(bigint)', 'public.pos_stok_biaya_promo(date, date)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;
