-- Papan kapur "Favorit minggu ini" di beranda koi.dkandco.id (assets/beranda-tambah.js).
-- Publik (anon) hanya menerima NAMA 3 menu terlaris 7 hari terakhir: tanpa jumlah, harga, omzet, kasir, atau pembeli.
-- Nota batal / uji dan baris gratis tidak dihitung; menu baru masuk papan setelah terjual minimal 5.
-- Batal: kolam/batal-favorit.sql
create or replace function public.koi_favorit_minggu()
returns table(nama text)
language sql stable security definer
set search_path = public
as $$
  select l.item_name
  from pos_nota_lines l
  join pos_notas n on n.id = l.nota_id
  where n.status = 'lunas' and not l.free
    and n.client_at >= now() - interval '7 days'
  group by l.item_name
  having sum(l.qty) >= 5
  order by sum(l.qty) desc, l.item_name
  limit 3
$$;
revoke all on function public.koi_favorit_minggu() from public;
grant execute on function public.koi_favorit_minggu() to anon, authenticated;
