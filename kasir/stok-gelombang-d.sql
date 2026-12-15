-- Stok bahan gelombang (d), bagian database untuk layar kru (saran 35): ringkasan tutup "besok perlu beli".
-- Kru hanya menerima NAMA barang (tanpa jumlah, harga, atau toko). Aturannya sama dengan pos_stok_belanja (pemilik):
-- stok <= batas menipis (× faktor akhir pekan) atau cukup < 2 hari, dan belum tertutup barang yang sedang dipesan.
-- Dijalankan SETELAH stok-gelombang-e.sql. Batalkan: kasir/batal-stok-gelombang-d.sql.
create or replace function public.pos_stok_besok_beli() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  return coalesce((select jsonb_agg(name order by name) from (
    select i.name, pos__stock_level(i.id) as lvl, i.min_qty * pos__stok_faktor_min() as mn,
           coalesce((select -sum(m.qty) / 14 from pos_stock_moves m where m.ingredient_id = i.id and m.kind in ('jual','waste')
                      and m.at > now() - interval '14 days'), 0) as per_hari,
           coalesce((select sum((y->>'jumlah_kemasan')::numeric * (y->>'isi_per_kemasan')::numeric)
                       from pos_stock_drafts d, jsonb_array_elements(d.baris) y
                      where d.status = 'dipesan' and (y->>'bahan_id')::bigint = i.id), 0) as dipesan
      from pos_ingredients i where i.active) t
   where ((mn > 0 and lvl <= mn) or (per_hari > 0 and lvl < per_hari * 2))
     and greatest(mn * 2, per_hari * 7) - lvl - dipesan > 0), '[]');
end $$;
revoke execute on function public.pos_stok_besok_beli() from public, anon;
grant execute on function public.pos_stok_besok_beli() to authenticated;

-- Untuk layar kasir (nomor kasir 15 tanda stok menipis + 71 takaran terpandu). Satu panggilan saat kasir dibuka.
-- Balasan: {threshold: 5, low_stock: [variant_id, ...], recipes: {"<variant_id>": [{name, qty, unit}, ...]}}
--   low_stock = menu aktif yang bahan stok karavannya cukup untuk kurang dari `threshold` porsi (dihitung dari resep).
-- TANPA rupiah, HPP, harga beli, atau jumlah stok. Khusus staf; anon ditolak. Ambang porsi = setelan pemilik (bawaan 5).
alter table public.pos_settings add column if not exists porsi_menipis int not null default 5;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'pos_settings_porsi_menipis_ok') then
    alter table public.pos_settings add constraint pos_settings_porsi_menipis_ok check (porsi_menipis between 1 and 100);
  end if;
end $$;

create or replace function public.pos_stok_untuk_kasir() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_ambang int := (select porsi_menipis from pos_settings where id = 1);
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  return (with r as (
      select v.id as vid, i.name, r.qty, i.unit, greatest(pos__stock_level_lokasi(i.id, 'karavan'), 0) as lvl
        from pos_variants v join pos_items it on it.id = v.item_id
        join pos_recipes r on r.variant_id = v.id join pos_ingredients i on i.id = r.ingredient_id
       where v.active and it.active)
    select jsonb_build_object('threshold', v_ambang,
      'low_stock', coalesce((select jsonb_agg(vid order by vid) from (select vid from r group by vid
                                having min(floor(lvl / qty)) < v_ambang) t), '[]'),
      'recipes', coalesce((select jsonb_object_agg(vid::text, isi) from (select vid, jsonb_agg(jsonb_build_object('name', name, 'qty', qty, 'unit', unit)
                                order by name) as isi from r group by vid) t), '{}')));
end $$;
revoke execute on function public.pos_stok_untuk_kasir() from public, anon;
grant execute on function public.pos_stok_untuk_kasir() to authenticated;

create or replace function public.pos_stok_porsi_menipis_set(p_porsi int) returns int
language plpgsql security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_porsi is null or p_porsi not between 1 and 100 then raise exception 'Ambang 1–100 porsi'; end if;
  update pos_settings set porsi_menipis = p_porsi where id = 1;
  perform pos__audit('pos_settings', '1', 'porsi_menipis', null, jsonb_build_object('porsi', p_porsi));
  return p_porsi;
end $$;
revoke execute on function public.pos_stok_porsi_menipis_set(int) from public, anon;
grant execute on function public.pos_stok_porsi_menipis_set(int) to authenticated;
