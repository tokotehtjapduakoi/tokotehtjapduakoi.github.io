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
