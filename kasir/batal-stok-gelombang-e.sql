-- Batal stok gelombang (e). Stok di 'acara' dikembalikan ke karavan; catatan uji tetap (gerak koreksi).
update public.pos_stock_moves set lokasi = 'karavan' where lokasi = 'acara';
drop function if exists public.pos_stok_batch_tambah(bigint, numeric, date, date, text);
drop function if exists public.pos_stok_batch_habis(bigint);
drop function if exists public.pos_stok_batch_list();
drop function if exists public.pos_stok_perkiraan();
drop function if exists public.pos_stok_peringatan_harga();
drop function if exists public.pos_stok_nilai();
drop function if exists public.pos_stok_uji(jsonb, text);
drop function if exists public.pos_stok_tren_waste(integer);
drop function if exists public.pos_stok_rekap_belanja(date);
drop function if exists public.pos_stok_faktor_set(numeric);
drop function if exists public.pos_stok_faktor();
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
drop function if exists public.pos__stok_faktor_min();
drop table if exists public.pos_stock_batches;
alter table public.pos_settings drop constraint if exists pos_settings_faktor_ok;
alter table public.pos_settings drop column if exists faktor_akhir_pekan;
alter table public.pos_stock_moves drop constraint if exists pos_stock_moves_tujuan_ok;
alter table public.pos_stock_moves drop column if exists tujuan;
alter table public.pos_stock_moves drop constraint if exists pos_stock_moves_lokasi_ok;
alter table public.pos_stock_moves add constraint pos_stock_moves_lokasi_ok check (lokasi in ('karavan','gudang'));
