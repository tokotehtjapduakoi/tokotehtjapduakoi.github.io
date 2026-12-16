-- =====================================================================
-- "Biasanya dipesan bareng" untuk keranjang /menu (rekap kasir 27, chat Scan Pesan). 16 Des 2026, pratinjau.
-- Publik (anon) hanya menerima NAMA maks 2 menu yang sering ada di nota yang sama dengan isi keranjang:
-- tanpa jumlah, harga, omzet, kasir, atau pembeli. Ambang 5 nota berbeda supaya tidak bisa dipakai mengintip penjualan.
-- Nota 30 hari terakhir, status lunas, baris bukan gratis. Mati sampai kk_program saran_bareng_aktif = 1.
-- Batal: kolam/batal-saran-bareng.sql
-- =====================================================================
insert into public.kk_program(key, value, note) values
 ('saran_bareng_aktif', 0, 'Saran "Biasanya dipesan bareng" di keranjang /menu (1 = nyala)')
on conflict (key) do nothing;

create or replace function public.koi_saran_bareng(p_items text[])
returns table(nama text)
language sql stable security definer
set search_path = public
as $$
  with isi as (
    select distinct left(btrim(x), 80) x from unnest(coalesce(p_items, '{}'::text[])) x
    where btrim(coalesce(x, '')) <> ''
    limit 20),
  nota as (
    select distinct l.nota_id from pos_nota_lines l join pos_notas n on n.id = l.nota_id
    where n.status = 'lunas' and not l.free and n.client_at >= now() - interval '30 days'
      and l.item_name in (select x from isi))
  select l.item_name
  from pos_nota_lines l join nota t on t.nota_id = l.nota_id
  where kk__prog('saran_bareng_aktif', 0) = 1
    and coalesce(array_length(p_items, 1), 0) <= 20
    and not l.free and l.item_name not in (select x from isi)
  group by l.item_name
  having count(distinct l.nota_id) >= 5
  order by count(distinct l.nota_id) desc, l.item_name
  limit 2
$$;
revoke execute on function public.koi_saran_bareng(text[]) from public;
grant execute on function public.koi_saran_bareng(text[]) to anon, authenticated;
