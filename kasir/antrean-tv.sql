-- Layar antrean untuk pembeli (TV karavan, booth/tv/?antrean=1): hanya NOMOR antrean, tanpa nama, isi, atau harga.
-- Baca saja dari pos_notas + pos_order_states (keadaan diisi kru lewat tombol SIAP / DIAMBIL yang sudah ada).
-- Jalankan SETELAH kasir/setup.sql. Aman diulang. Batal: kasir/batal-antrean-tv.sql.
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
revoke all on function public.pos_antrean_tv() from public;
grant execute on function public.pos_antrean_tv() to anon, authenticated;
