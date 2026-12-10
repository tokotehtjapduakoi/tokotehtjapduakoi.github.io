-- Batal Tahap 18: waste tercatat jadi 'koreksi' (stok tetap sama, alasan masuk catatan), batas selisih dihapus,
-- laporan stok kembali seperti Tahap 17.
drop function if exists public.pos_waste_record(bigint, bigint, numeric, text, text, text);
drop function if exists public.pos_selisih_batas_set(numeric, numeric);
update public.pos_stock_moves set kind = 'koreksi', note = left(concat_ws(' · ', 'waste ' || reason, note), 200) where kind = 'waste';
alter table public.pos_stock_moves drop constraint if exists pos_stock_moves_kind_check;
alter table public.pos_stock_moves add constraint pos_stock_moves_kind_check
  check (kind in ('masuk','jual','produksi_masuk','produksi_keluar','hitung','koreksi','batal'));
alter table public.pos_stock_moves drop constraint if exists pos_stock_moves_reason_ok;
drop index if exists public.pos_stock_moves_waste;
alter table public.pos_stock_moves drop column if exists reason;
create or replace function public.pos__stock_rows(p_from timestamptz, p_to timestamptz) returns jsonb
language sql stable security definer set search_path = public as $$
  with c14 as (select name, max(qty) as qty from pos__resep_c() where size = '14' group by name),
  x as (
    select i.id, i.name, i.unit, i.cost_per_unit, i.active, c14.qty as qty14,
           coalesce(sum(m.qty) filter (where m.at < p_from), 0) as start,
           coalesce(sum(m.qty) filter (where m.at >= p_from and m.kind = 'masuk'), 0) as masuk,
           coalesce(sum(m.qty) filter (where m.at >= p_from and m.kind = 'jual'), 0) as jual,
           coalesce(sum(m.qty) filter (where m.at >= p_from and m.kind in ('produksi_masuk', 'produksi_keluar')), 0) as produksi,
           coalesce(sum(m.qty) filter (where m.at >= p_from and (m.kind = 'batal' or (m.kind = 'hitung' and m.nota_id is not null))), 0) as batal,
           coalesce(sum(m.qty) filter (where m.at >= p_from and m.kind = 'koreksi'), 0) as koreksi,
           coalesce(sum(m.qty) filter (where m.at >= p_from and m.kind = 'hitung' and m.nota_id is null), 0) as selisih,
           count(*) filter (where m.at >= p_from and m.kind = 'hitung' and m.nota_id is null) as hitung_n,
           count(*) filter (where m.at >= p_from) as gerak_n
      from pos_ingredients i
      left join pos_stock_moves m on m.ingredient_id = i.id and m.at < p_to
      left join c14 on c14.name = i.name
     group by i.id, i.name, i.unit, i.cost_per_unit, i.active, c14.qty)
  select coalesce(jsonb_agg(jsonb_build_object(
           'ingredient_id', x.id, 'name', x.name, 'unit', x.unit, 'cost_per_unit', x.cost_per_unit,
           'start', x.start, 'masuk', x.masuk, 'jual', x.jual, 'produksi', x.produksi, 'batal', x.batal,
           'koreksi', x.koreksi,
           'expected_end', x.start + x.masuk + x.jual + x.produksi + x.batal + x.koreksi,
           'end', x.start + x.masuk + x.jual + x.produksi + x.batal + x.koreksi + x.selisih,
           'counts', x.hitung_n,
           'last_counted', l.counted, 'last_count_at', l.at,
           'selisih', x.selisih,
           'value', round(x.selisih * x.cost_per_unit)::bigint,
           'cups', case when x.qty14 is null or x.hitung_n = 0 then null else round(x.selisih / x.qty14, 1) end)
         order by x.id), '[]'::jsonb)
    from x
    left join lateral (select m.counted, m.at from pos_stock_moves m
                        where m.ingredient_id = x.id and m.kind = 'hitung' and m.nota_id is null and m.at >= p_from and m.at < p_to
                        order by m.at desc, m.id desc limit 1) l on true
   where x.active or x.gerak_n > 0
$$;

create or replace function public.pos_stock_report(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_from timestamptz; v_to timestamptz; v_rows jsonb;
begin
  perform pos__stock_actor();
  if p_from is null or p_to is null then raise exception 'Pilih tanggal awal dan akhir'; end if;
  if p_to < p_from then raise exception 'Tanggal akhir tidak boleh sebelum tanggal awal'; end if;
  if p_to - p_from + 1 > 366 then raise exception 'Rentang paling panjang 366 hari'; end if;
  v_from := p_from::timestamp at time zone 'Asia/Makassar';
  v_to := (p_to + 1)::timestamp at time zone 'Asia/Makassar';
  v_rows := pos__stock_rows(v_from, v_to);
  return jsonb_build_object('from', p_from, 'to', p_to, 'rows', v_rows,
    'counts', (select count(*) from pos_stock_counts where at >= v_from and at < v_to),
    'selisih_value', coalesce((select sum((e->>'value')::bigint) from jsonb_array_elements(v_rows) e), 0),
    'selisih_minus', coalesce((select sum((e->>'value')::bigint) from jsonb_array_elements(v_rows) e
                                 where (e->>'value')::bigint < 0), 0));
end $$;


create or replace function public.pos__stock_summary(p_from timestamptz, p_to timestamptz) returns jsonb
language sql stable security definer set search_path = public as $$
  with r as (select e from jsonb_array_elements(pos__stock_rows(p_from, p_to)) e)
  select jsonb_build_object(
    'counts', (select count(*) from pos_stock_counts where at >= p_from and at < p_to),
    'selisih_value', coalesce((select sum((e->>'value')::bigint) from r), 0),
    -- kekurangan saja (nilai minus), supaya kelebihan satu bahan tidak menutupi kekurangan bahan lain
    'selisih_minus', coalesce((select sum((e->>'value')::bigint) from r where (e->>'value')::bigint < 0), 0),
    'worst', coalesce((select jsonb_agg(w.e order by abs((w.e->>'value')::numeric) desc, abs((w.e->>'selisih')::numeric) desc)
                         from (select jsonb_build_object('name', e->>'name', 'unit', e->>'unit',
                                        'selisih', (e->>'selisih')::numeric, 'value', (e->>'value')::bigint,
                                        'cups', e->'cups') as e
                                 from r where (e->>'selisih')::numeric <> 0
                                order by abs((e->>'value')::numeric) desc, abs((e->>'selisih')::numeric) desc limit 5) w),
                      '[]'::jsonb))
$$;
revoke execute on function public.pos__stock_summary(timestamptz, timestamptz) from public, anon, authenticated;
drop function if exists public.pos__waste_detail(timestamptz, timestamptz);
drop function if exists public.pos__waste_info(jsonb);
drop function if exists public.pos__pakai(jsonb);
alter table public.pos_settings drop constraint if exists pos_settings_selisih_ok;
alter table public.pos_settings drop column if exists selisih_warn, drop column if exists selisih_max;
drop function if exists public.pos_klaim_kasir(date, date);
