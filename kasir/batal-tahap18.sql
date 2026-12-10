-- Batal Tahap 18: hapus batas waste; laporan stok kembali seperti Tahap 17 (tanpa waste_warn/waste_max/pakai_value).
drop function if exists public.pos_waste_set(numeric, numeric);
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
drop function if exists public.pos__waste_info(jsonb);
alter table public.pos_settings drop constraint if exists pos_settings_waste_ok;
alter table public.pos_settings drop column if exists waste_warn, drop column if exists waste_max;
