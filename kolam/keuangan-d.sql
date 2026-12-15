-- Keuangan pemilik · gelombang (d) + saran 47 · 16 Des 2026 · batalkan: kolam/batal-keuangan-d.sql
-- Cocokkan uang masuk (4), biaya promo vs hasil (19), untung per jam (10; per menu memakai pos_menu_margin milik Kasir),
-- simulasi harga (21), perkiraan penjualan + saran promo (47, sakelar: aktif sendiri setelah ada >= 28 hari data).
-- Butuh kolam/keuangan.sql + keuangan-c.sql. PRIVASI: semua fungsi khusus pemilik + 2 langkah. Tabel/fungsi Kasir hanya DIBACA.

alter table public.keu_settings add column if not exists perkiraan_nyala boolean not null default true;  -- saran 47

-- ---------- Cocokkan uang masuk per hari: uang yang benar-benar diterima vs catatan Kasir ----------
create table if not exists public.keu_cocok(
  tanggal date not null,
  metode text not null check (metode in ('tunai','qris','transfer','lain')),
  jumlah bigint not null check (jumlah >= 0 and jumlah <= 1000000000),
  ket text not null default '',
  at timestamptz not null default now(),
  primary key (tanggal, metode)
);
alter table public.keu_cocok enable row level security;
revoke all on public.keu_cocok from public, anon, authenticated;

-- Jenis metode Kasir → kelompok pencocokan (tunai / qris / transfer / lain) dari nama & jenis metode bayar.
create or replace function public.keu__kelompok(p_nama text, p_kind text) returns text
language sql immutable as $$
  select case when p_kind = 'tunai' then 'tunai' when p_kind = 'qris' or p_nama ilike '%qris%' then 'qris'
              when p_nama ilike '%transfer%' or p_nama ilike '%bank%' then 'transfer' else 'lain' end
$$;
revoke execute on function public.keu__kelompok(text, text) from public, anon, authenticated;

create or replace function public.keu_cocok_hari(p_tanggal date default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_tgl date := coalesce(p_tanggal, (now() at time zone 'Asia/Makassar')::date - 1);
  v_jual jsonb;
begin
  perform keu__pemilik();
  v_jual := pos__sales(v_tgl::timestamp at time zone 'Asia/Makassar', (v_tgl + 1)::timestamp at time zone 'Asia/Makassar');
  return jsonb_build_object('tanggal', v_tgl, 'baris', (
    select coalesce(jsonb_agg(jsonb_build_object('metode', g.k, 'kasir', coalesce(x.kasir, 0), 'masuk', c.jumlah, 'ket', c.ket,
              'selisih', case when c.jumlah is null then null else c.jumlah - coalesce(x.kasir, 0) end) order by g.o), '[]'::jsonb)
      from (values ('tunai', 1), ('qris', 2), ('transfer', 3), ('lain', 4)) g(k, o)
      left join (select keu__kelompok(e->>'name', m.kind) as k, sum((e->>'total')::bigint) as kasir
                   from jsonb_array_elements(v_jual->'by_method') e left join pos_pay_methods m on m.name = e->>'name'
                  group by 1) x on x.k = g.k
      left join keu_cocok c on c.tanggal = v_tgl and c.metode = g.k
     where x.kasir is not null or c.jumlah is not null));
end $$;

create or replace function public.keu_cocok_catat(p_tanggal date, p_metode text, p_jumlah bigint, p_ket text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform keu__pemilik();
  if p_tanggal is null or p_tanggal > (now() at time zone 'Asia/Makassar')::date then raise exception 'Tanggal tidak sah'; end if;
  if p_metode not in ('tunai','qris','transfer','lain') then raise exception 'Metode tidak dikenal'; end if;
  if p_jumlah is null or p_jumlah < 0 or p_jumlah > 1000000000 then raise exception 'Jumlah tidak wajar'; end if;
  perform keu__terbuka(p_tanggal);
  insert into keu_cocok(tanggal, metode, jumlah, ket) values (p_tanggal, p_metode, p_jumlah, left(trim(coalesce(p_ket, '')), 120))
    on conflict (tanggal, metode) do update set jumlah = excluded.jumlah, ket = excluded.ket, at = now();
  return keu_cocok_hari(p_tanggal);
end $$;

-- ---------- Analisa: promo vs hasil, untung per jam, perkiraan penjualan ----------
create or replace function public.keu_analisa(p_hari int default 30) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_to timestamptz := now(); v_from timestamptz; v_promo jsonb; v_hari_data int; s keu_settings;
  v_member_omzet bigint; v_member_aktif int; v_member_ulang int; v_omzet bigint;
begin
  perform keu__pemilik();
  if p_hari is null or p_hari < 7 or p_hari > 180 then raise exception 'Rentang 7 sampai 180 hari'; end if;
  select * into s from keu_settings where id = 1;
  v_from := v_to - make_interval(days => p_hari);
  v_promo := pos__promo(v_from, v_to);
  select coalesce(sum(total), 0) into v_omzet from pos_notas where status = 'lunas' and client_at >= v_from and client_at < v_to;
  -- hasil promo: belanja member (nota yang diklaim member) dan member yang datang lagi (>= 2 nota diklaim di rentang)
  select coalesce(sum(r.total), 0), count(distinct r.claimed_by) into v_member_omzet, v_member_aktif
    from kk_receipts r where r.claimed_by is not null and r.voided_at is null and r.created_at >= v_from and r.created_at < v_to;
  select count(*) into v_member_ulang from (select claimed_by from kk_receipts where claimed_by is not null and voided_at is null
      and created_at >= v_from and created_at < v_to group by claimed_by having count(*) >= 2) u;
  select count(distinct (client_at at time zone 'Asia/Makassar')::date) into v_hari_data from pos_notas where status = 'lunas';
  return jsonb_build_object(
    'hari', p_hari, 'omzet', v_omzet,
    'promo', jsonb_build_object('biaya', (v_promo->>'total')::bigint, 'anggaran', (v_promo->>'budget')::bigint,
       'omzet_member', v_member_omzet, 'member_aktif', v_member_aktif, 'member_ulang', v_member_ulang,
       'biaya_per_member_ulang', case when v_member_ulang > 0 then round((v_promo->>'total')::numeric / v_member_ulang)::bigint end,
       'rp_omzet_per_rp_promo', case when (v_promo->>'total')::bigint > 0 then round(v_member_omzet::numeric / (v_promo->>'total')::bigint, 1) end,
       'rincian', v_promo->'sumber'),
    -- untung kotor per jam (omzet − bahan), dirata-rata per hari dalam rentang
    'per_jam', coalesce((select jsonb_agg(jsonb_build_object('jam', jam, 'omzet', omzet, 'untung', omzet - hpp,
                  'nota', nota) order by jam)
        from (select extract(hour from n.client_at at time zone 'Asia/Makassar')::int as jam, sum(n.total)::bigint as omzet, count(*)::int as nota,
                     coalesce(sum((select sum(l.qty * pos__hpp_variant(l.variant_id)) from pos_nota_lines l where l.nota_id = n.id)), 0)::bigint as hpp
                from pos_notas n where n.status = 'lunas' and n.client_at >= v_from and n.client_at < v_to group by 1) j), '[]'::jsonb),
    -- perkiraan 7 hari ke depan: rata-rata omzet per hari-dalam-minggu 4 minggu terakhir (saran 47)
    'hari_data', v_hari_data,
    'perkiraan', case when not s.perkiraan_nyala then null when v_hari_data < 28 then jsonb_build_object('kurang_data', true, 'hari_data', v_hari_data)
      else jsonb_build_object('kurang_data', false, 'hari', (
        select jsonb_agg(jsonb_build_object('tanggal', d, 'omzet', coalesce(r.rata, 0)) order by d)
          from generate_series((now() at time zone 'Asia/Makassar')::date + 1, (now() at time zone 'Asia/Makassar')::date + 7, interval '1 day') d
          left join (select extract(isodow from h)::int as dow, round(avg(o))::bigint as rata
                       from (select (client_at at time zone 'Asia/Makassar')::date as h, sum(total) as o from pos_notas
                              where status = 'lunas' and client_at >= now() - interval '28 days' group by 1) x group by 1) r
            on r.dow = extract(isodow from d)::int),
        'hari_sepi', (select to_char(h, 'TMDay') from (select (client_at at time zone 'Asia/Makassar')::date as h, sum(total) as o from pos_notas
                       where status = 'lunas' and client_at >= now() - interval '28 days' group by 1) x
                      group by extract(isodow from h), to_char(h, 'TMDay') order by avg(o) limit 1),
        'jam_sepi', (select jam from (select extract(hour from client_at at time zone 'Asia/Makassar')::int as jam, count(*) as c from pos_notas
                       where status = 'lunas' and client_at >= now() - interval '28 days' group by 1 having count(*) > 0) x order by c limit 1)) end);
end $$;

-- ---------- Simulasi harga: harga jual baru dan/atau bahan naik X% → untung per cup & per bulan ----------
create or replace function public.keu_simulasi(p_variant bigint default null, p_harga_baru int default null, p_bahan_naik_pct numeric default 0)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_naik numeric := coalesce(p_bahan_naik_pct, 0) / 100;
begin
  perform keu__pemilik();
  if v_naik < -0.9 or v_naik > 3 then raise exception 'Kenaikan bahan -90%% sampai 300%%'; end if;
  if p_harga_baru is not null and (p_harga_baru < 0 or p_harga_baru > 10000000) then raise exception 'Harga tidak wajar'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('variant_id', v.id, 'menu', i.name || ' · ' || v.name,
            'harga', v.price, 'harga_baru', h.baru, 'hpp', round(h.hpp)::bigint, 'hpp_baru', round(h.hpp * (1 + v_naik))::bigint,
            'margin_pct', case when v.price > 0 then round((v.price - h.hpp) * 100 / v.price, 1) end,
            'margin_baru_pct', case when h.baru > 0 then round((h.baru - h.hpp * (1 + v_naik)) * 100 / h.baru, 1) end,
            'terjual_30', q.n,
            'untung_bulan', round(q.n * (v.price - h.hpp))::bigint,
            'untung_bulan_baru', round(q.n * (h.baru - h.hpp * (1 + v_naik)))::bigint) order by q.n desc, i.name)
     from pos_variants v join pos_items i on i.id = v.item_id
     cross join lateral (select coalesce(pos__hpp_variant(v.id), 0) as hpp,
                                case when v.id = p_variant and p_harga_baru is not null then p_harga_baru else v.price end as baru) h
     cross join lateral (select coalesce(sum(l.qty), 0)::int as n from pos_nota_lines l join pos_notas n on n.id = l.nota_id
                          where l.variant_id = v.id and not l.free and n.status = 'lunas' and n.client_at >= now() - interval '30 days') q
    where v.active and (p_variant is null or v.id = p_variant)), '[]'::jsonb);
end $$;

create or replace function public.keu_perkiraan_set(p_nyala boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform keu__pemilik();
  update keu_settings set perkiraan_nyala = coalesce(p_nyala, true) where id = 1;
  return keu_settings_get();
end $$;

revoke execute on function public.keu_cocok_hari(date), public.keu_cocok_catat(date, text, bigint, text), public.keu_analisa(int),
  public.keu_simulasi(bigint, int, numeric), public.keu_perkiraan_set(boolean) from public, anon;
grant execute on function public.keu_cocok_hari(date), public.keu_cocok_catat(date, text, bigint, text), public.keu_analisa(int),
  public.keu_simulasi(bigint, int, numeric), public.keu_perkiraan_set(boolean) to authenticated;
