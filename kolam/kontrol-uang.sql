-- Kontrol uang + laporan pemilik lewat email (29 Des 2026). Rancangan: RANCANGAN/koi/admin/esb-29des/RANCANGAN.md
-- Izin database: pemilik, chat Dasbor 29 Des ("1 iya"). Aman dijalankan ulang. Batal: kolam/batal-kontrol-uang.sql
-- * keu_kontrol: nota batal, laci kurang, struk cetak ulang, gratis, diskon; per kru; dibanding 28 hari sebelumnya.
-- * Email laporan: tutup toko, harian (07.00), bulanan (tanggal 1). MATI sampai pemilik menyalakan sendiri.
--   Penerima bawaannya email akun pemilik. Alamat lain baru dipakai sesudah kode 6 angka yang dikirim ke alamat itu diketik di Admin,
--   jadi salah ketik tidak mengirim omzet ke orang asing.
-- * Batas "di luar kebiasaan", jam, penerima, dan nyala/mati diatur pemilik di Admin > Beranda > Kontrol uang (aturan pemilik 29 Des).
begin;

-- Batas "di luar kebiasaan". "sebelum" = isi sebelum perubahan terakhir, untuk tombol Kembalikan.
create table if not exists public.keu_kontrol_batas(id int primary key default 1 check (id = 1), isi jsonb not null default '{}', sebelum jsonb, diubah timestamptz not null default now());
alter table public.keu_kontrol_batas enable row level security;
revoke all on public.keu_kontrol_batas from public, anon, authenticated;
create or replace function public.keu__batas_bawaan() returns jsonb language sql immutable set search_path = public as
  $$ select '{"nyala":true,"kali":2,"batal_n":2,"laci_n":1,"laci_rp":5000,"ulang_n":3,"gratis_rp":50000,"diskon_rp":50000}'::jsonb $$;
create or replace function public.keu__batas() returns jsonb language sql stable security definer set search_path = public as
  $$ select keu__batas_bawaan() || coalesce((select isi from keu_kontrol_batas), '{}') $$;
create or replace function public.keu_kontrol_atur_baca() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;
  return jsonb_build_object('isi', keu__batas(), 'bawaan', keu__batas_bawaan(), 'bisa_kembali', coalesce((select sebelum is not null from keu_kontrol_batas), false));
end $$;
create or replace function public.keu_kontrol_atur(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k text; v jsonb := '{}'; lama jsonb; maks jsonb := '{"kali":10,"batal_n":50,"laci_n":50,"laci_rp":1000000,"ulang_n":100,"gratis_rp":10000000,"diskon_rp":10000000}';
begin
  if not kk__pemilik_mfa() or not kk__kode() then raise exception 'Khusus pemilik'; end if;
  insert into keu_kontrol_batas(id) values (1) on conflict do nothing;
  perform 1 from keu_kontrol_batas for update;
  lama := keu__batas();
  if p = '{"kembali":true}' then
    v := coalesce((select sebelum from keu_kontrol_batas), lama);
  else
    if jsonb_typeof(p) is distinct from 'object' or p = '{}' then raise exception 'Isian tidak valid'; end if;
    for k in select jsonb_object_keys(p) loop
      if k = 'nyala' and jsonb_typeof(p->k) = 'boolean' then continue; end if;
      if not maks ? k or jsonb_typeof(p->k) <> 'number' or p->>k !~ '^[0-9]{1,8}$' then raise exception 'Isian tidak valid'; end if;
      if (p->>k)::int > (maks->>k)::int or ((p->>k)::int < 1 and k !~ '_rp$') then raise exception 'Isian tidak valid'; end if;
    end loop;
    v := lama || p;
  end if;
  update keu_kontrol_batas set isi = v, sebelum = lama, diubah = now() where v <> lama;
  perform pos__audit('keu_kontrol_batas', '1', 'atur', lama, v);
  return keu_kontrol_atur_baca();
end $$;

-- Hitungan mentah satu rentang hari toko (hari berganti sesuai pos__jam_ganti). Nota latihan (uji) tidak ikut.
create or replace function public.keu__kontrol(p_dari date, p_sampai date) returns jsonb
language sql stable security definer set search_path = public as $$
  with b as (select pos__awal_hari(p_dari) as a, pos__awal_hari(p_sampai + 1) as z),
  batal as (
    select coalesce(st.name, '') as nama, n.total as rp from b, pos_notas n
      left join lateral (select q.requested_by from pos_void_requests q where q.nota_id = n.id and q.approved order by q.id desc limit 1) q on true
      left join kk_staff st on st.user_id = coalesce(q.requested_by, n.cashier)
     where n.status = 'batal' and n.voided_at >= b.a and n.voided_at < b.z),
  laci as (
    select coalesce(st.name, '') as nama, -x.sel as rp from (
      select s.cashier, coalesce(s.cash_counted, case when s.forced_at is not null then s.received_count end) - pos_shift_expected(s.id) as sel
        from b, pos_shifts s where not coalesce(s.practice, false) and s.closed_at >= b.a and s.closed_at < b.z) x
      left join kk_staff st on st.user_id = x.cashier where x.sel < 0),
  ulang as (
    select coalesce(st.name, '') as nama, 0 as rp from b, pos_cetak_ulang c left join kk_staff st on st.user_id = c.by_user
     where c.at >= b.a and c.at < b.z),
  lunas as (select n.* from b, pos_notas n where n.status = 'lunas' and n.client_at >= b.a and n.client_at < b.z),
  gratis as (select l.qty, l.qty * l.price as rp from lunas n join pos_nota_lines l on l.nota_id = n.id where l.free),
  semua as (select 'batal' as k, nama, rp from batal union all select 'laci', nama, rp from laci union all select 'ulang', nama, rp from ulang),
  per as (select k, jsonb_agg(jsonb_build_object('nama', nama, 'n', n) order by n desc, nama) as j
            from (select k, nama, count(*) as n from semua group by k, nama) g group by k)
  select jsonb_build_object(
    'hari', (select count(distinct pos__hari(client_at)) from lunas),
    'batal', jsonb_build_object('n', (select count(*) from batal), 'rp', (select coalesce(sum(rp), 0) from batal), 'per', coalesce((select j from per where k = 'batal'), '[]')),
    'laci', jsonb_build_object('n', (select count(*) from laci), 'rp', (select coalesce(sum(rp), 0) from laci), 'per', coalesce((select j from per where k = 'laci'), '[]')),
    'ulang', jsonb_build_object('n', (select count(*) from ulang), 'rp', 0, 'per', coalesce((select j from per where k = 'ulang'), '[]')),
    'gratis', jsonb_build_object('n', (select coalesce(sum(qty), 0) from gratis), 'rp', (select coalesce(sum(rp), 0) from gratis), 'per', '[]'::jsonb),
    'diskon', jsonb_build_object('n', (select count(*) from lunas where discount_amt > 0), 'rp', (select coalesce(sum(discount_amt), 0) from lunas), 'per', '[]'::jsonb))
$$;

-- Tambahkan "biasa" (28 hari sebelum rentang, disamakan jumlah hari jualannya) dan "tanda" (di luar kebiasaan).
-- Kebiasaan baru dihitung sesudah 7 hari jualan; sebelumnya "biasa" kosong, dan gratis/diskon tidak ditandai.
create or replace function public.keu__kontrol_banding(p_dari date, p_sampai date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare k jsonb := keu__kontrol(p_dari, p_sampai); l jsonb := keu__kontrol(p_dari - 28, p_dari - 1);
  v_hari numeric := greatest((k->>'hari')::int, 1); v_dasar int := (l->>'hari')::int; g jsonb := keu__batas(); j text; m text; nilai numeric; biasa numeric; batas numeric; v_tanda int := 0; t boolean;
begin
  foreach j in array array['batal', 'laci', 'ulang', 'gratis', 'diskon'] loop
    m := case when j in ('gratis', 'diskon') then 'rp' else 'n' end;
    batas := (g->>(j || '_' || m))::numeric;
    nilai := (k->j->>m)::numeric;
    biasa := case when v_dasar >= 7 then round((l->j->>m)::numeric * v_hari / v_dasar, case when m = 'rp' then -3 else 0 end) end;
    t := nilai >= batas and nilai > 0 and nilai > (g->>'kali')::numeric * coalesce(biasa, 0) and (m = 'n' or biasa is not null)
         and (j <> 'laci' or (k->j->>'rp')::numeric >= (g->>'laci_rp')::numeric);
    if t then v_tanda := v_tanda + 1; end if;
    k := jsonb_set(k, array[j], (k->j) || jsonb_build_object('biasa', biasa, 'tanda', t));
  end loop;
  return k || jsonb_build_object('tanda', v_tanda, 'dari', p_dari, 'sampai', p_sampai);
end $$;

create or replace function public.keu_kontrol(p_rentang text default 'minggu') returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d date := pos__hari(now());
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if not (keu__batas()->>'nyala')::boolean then return null; end if;
  return case p_rentang when 'hari' then keu__kontrol_banding(d, d) when 'minggu' then keu__kontrol_banding(d - 6, d)
    when 'bulan' then keu__kontrol_banding(date_trunc('month', d)::date, d) end;
end $$;

/* ---------- Laporan lewat email ---------- */
create table if not exists public.keu_laporan_email(
  user_id uuid primary key references auth.users(id) on delete cascade,
  tutup boolean not null default false, harian boolean not null default false, bulanan boolean not null default false,
  diubah timestamptz not null default now());
create table if not exists public.keu_laporan_antre(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  jenis text not null check (jenis in ('tutup', 'harian', 'bulanan')),
  tanggal date not null,
  status text not null default 'antre' check (status in ('antre', 'terkirim', 'gagal')),
  coba int not null default 0, ambil_at timestamptz, kirim_at timestamptz, dibuat timestamptz not null default now(),
  unique (user_id, jenis, tanggal));
alter table public.keu_laporan_email add column if not exists jam int not null default 7, add column if not exists tujuan text, -- null = email akun
  add column if not exists calon text, add column if not exists kode text, add column if not exists kode_at timestamptz, add column if not exists kode_salah int not null default 0;
alter table public.keu_laporan_antre drop constraint if exists keu_laporan_antre_jenis_check;
alter table public.keu_laporan_antre add constraint keu_laporan_antre_jenis_check check (jenis in ('tutup', 'harian', 'bulanan', 'kode'));
alter table public.keu_laporan_email enable row level security;
alter table public.keu_laporan_antre enable row level security;
revoke all on public.keu_laporan_email, public.keu_laporan_antre from public, anon, authenticated;

create or replace function public.keu_laporan_atur_baca() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;
  return jsonb_build_object('email', (select email from auth.users where id = auth.uid()))
    || coalesce((select jsonb_build_object('tutup', tutup, 'harian', harian, 'bulanan', bulanan, 'jam', jam, 'lain', tujuan is not null,
                    'calon', case when kode_at > now() - interval '30 minutes' then calon end)
                  || case when tujuan is null then '{}' else jsonb_build_object('email', tujuan) end from keu_laporan_email where user_id = auth.uid()),
                '{"tutup":false,"harian":false,"bulanan":false,"jam":7,"lain":false,"calon":null}')
    || jsonb_build_object('terakhir', (select jsonb_build_object('jenis', jenis, 'tanggal', tanggal, 'status', status)
         from keu_laporan_antre where user_id = auth.uid() and jenis <> 'kode' order by dibuat desc limit 1));
end $$;

-- Membuka jalan uang keluar dari aplikasi: harus akun pemilik (bukan peran lain) dan kode Authenticator.
create or replace function public.keu_laporan_atur(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k text; lama jsonb;
begin
  if not kk__pemilik_mfa() or not kk__kode() then raise exception 'Khusus pemilik'; end if;
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'Isian tidak valid'; end if;
  for k in select jsonb_object_keys(p) loop
    if k = 'jam' and jsonb_typeof(p->k) = 'number' and p->>k ~ '^[0-9]{1,2}$' and (p->>k)::int between 5 and 20 then continue; end if;
    if k not in ('tutup', 'harian', 'bulanan') or jsonb_typeof(p->k) <> 'boolean' then raise exception 'Isian tidak valid'; end if;
  end loop;
  select jsonb_build_object('tutup', tutup, 'harian', harian, 'bulanan', bulanan, 'jam', jam) into lama from keu_laporan_email e where user_id = auth.uid();
  insert into keu_laporan_email(user_id, jam, tutup, harian, bulanan)
    values (auth.uid(), coalesce((p->>'jam')::int, 7), coalesce((p->>'tutup')::boolean, false), coalesce((p->>'harian')::boolean, false), coalesce((p->>'bulanan')::boolean, false))
    on conflict (user_id) do update set jam = coalesce((p->>'jam')::int, keu_laporan_email.jam), tutup = coalesce((p->>'tutup')::boolean, keu_laporan_email.tutup),
      harian = coalesce((p->>'harian')::boolean, keu_laporan_email.harian), bulanan = coalesce((p->>'bulanan')::boolean, keu_laporan_email.bulanan), diubah = now();
  perform pos__audit('keu_laporan_email', auth.uid()::text, 'atur', lama, p);
  return keu_laporan_atur_baca();
end $$;

-- Ganti penerima: null = kembali ke email akun. Alamat lain menunggu dibuktikan dengan kode (30 menit, 5 kali coba).
create or replace function public.keu_laporan_tujuan(p_email text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v text := lower(btrim(coalesce(p_email, ''), ' ')); e keu_laporan_email;
begin
  if not kk__pemilik_mfa() or not kk__kode() then raise exception 'Khusus pemilik'; end if;
  insert into keu_laporan_email(user_id) values (auth.uid()) on conflict do nothing;
  select * into e from keu_laporan_email where user_id = auth.uid() for update;
  if v = '' or v = (select lower(email) from auth.users where id = auth.uid()) then
    update keu_laporan_email set tujuan = null, calon = null, kode = null, diubah = now() where user_id = auth.uid();
  else
    if v !~ '^[a-z0-9._%+-]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,24}$' or length(v) > 200 then raise exception 'Email tidak valid'; end if;
    if e.kode_at > now() - interval '2 minutes' then raise exception 'Tunggu 2 menit sebelum meminta kode lagi'; end if;
    update keu_laporan_email set calon = v, kode_at = now(), kode_salah = 0,
      kode = lpad((('x' || substr(md5(gen_random_uuid()::text), 1, 8))::bit(32)::bigint % 1000000)::text, 6, '0') where user_id = auth.uid();
    insert into keu_laporan_antre(user_id, jenis, tanggal) values (auth.uid(), 'kode', current_date)
      on conflict (user_id, jenis, tanggal) do update set status = 'antre', coba = 0, ambil_at = null, dibuat = now();
  end if;
  perform pos__audit('keu_laporan_email', auth.uid()::text, case when v = '' then 'penerima_akun' else 'penerima_diminta' end, null, null);
  return keu_laporan_atur_baca();
end $$;
create or replace function public.keu_laporan_tujuan_sah(p_kode text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare e keu_laporan_email; v_salah boolean := true;
begin
  if not kk__pemilik_mfa() or not kk__kode() then raise exception 'Khusus pemilik'; end if;
  select * into e from keu_laporan_email where user_id = auth.uid() for update;
  if e.calon is not null and e.kode is not null and e.kode_at > now() - interval '30 minutes' and p_kode = e.kode then
    update keu_laporan_email set tujuan = calon, calon = null, kode = null, diubah = now() where user_id = auth.uid();
    perform pos__audit('keu_laporan_email', auth.uid()::text, 'penerima_diganti', null, null);
    v_salah := false;
  else -- dihitung, bukan raise, supaya hitungannya tidak ikut dibatalkan
    update keu_laporan_email set kode_salah = kode_salah + 1, calon = case when kode_salah < 4 then calon end, kode = case when kode_salah < 4 then kode end where user_id = auth.uid();
  end if;
  return keu_laporan_atur_baca() || jsonb_build_object('salah', v_salah);
end $$;

create or replace function public.keu__laporan_isi(p_jenis text, p_tanggal date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_sampai date := case when p_jenis = 'bulanan' then (p_tanggal + interval '1 month')::date - 1 else p_tanggal end;
  v_lalu date := case when p_jenis = 'bulanan' then (p_tanggal - interval '1 month')::date else p_tanggal - 7 end;
  a timestamptz := pos__awal_hari(p_tanggal); z timestamptz := pos__awal_hari(v_sampai + 1); s jsonb := pos__sales(a, z);
begin
  return jsonb_build_object('omzet', s->'omzet', 'notas', s->'notas', 'bayar', s->'by_method', 'laris', (select coalesce(jsonb_agg(x), '[]') from (select x from jsonb_array_elements(s->'top_items') x limit 3) t),
    'lalu', pos__sales(pos__awal_hari(v_lalu), case when p_jenis = 'bulanan' then a else pos__awal_hari(v_lalu + 1) end)->'omzet',
    'kontrol', case when (keu__batas()->>'nyala')::boolean then keu__kontrol_banding(p_tanggal, v_sampai) end,
    'tutup', case when p_jenis <> 'bulanan' then (select jsonb_build_object('at', sh.closed_at, 'oleh', coalesce(st.name, '')) from pos_shifts sh left join kk_staff st on st.user_id = sh.cashier
       where not coalesce(sh.practice, false) and sh.opened_at >= a and sh.opened_at < z and sh.closed_at is not null order by sh.closed_at desc limit 1) end,
    'belanja', case when p_jenis = 'bulanan' then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('nama', q.name, 'hari', q.hari, 'beli', q.beli, 'kemasan', q.kemasan) order by q.hari nulls last, q.name)
      from (select i.name, case when i.buy_qty > 1 and i.buy_unit <> '' then i.buy_unit else i.unit end as kemasan, case when t.laju > 0 then round(greatest(t.lvl, 0) / t.laju, 1) end as hari,
                   greatest(1, ceil((greatest(t.laju * 7, i.min_qty * 2) - t.lvl) / i.buy_qty)) as beli
              from pos_ingredients i cross join lateral (select pos__stock_level(i.id) as lvl, coalesce((select -sum(m.qty) / 14 from pos_stock_moves m
                     where m.ingredient_id = i.id and m.kind in ('jual', 'waste') and m.at > now() - interval '14 days'), 0) as laju) t
             where i.active and ((i.min_qty > 0 and t.lvl <= i.min_qty) or (t.laju > 0 and t.lvl < t.laju * 2)) limit 8) q), '[]'::jsonb) end);
end $$;

-- Dipanggil Edge Function saja (service_role): buat antrean yang sudah waktunya, lalu ambil. Hari tanpa nota tidak dikirimi.
create or replace function public.keu_laporan_ambil(p_max int default 5) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w timestamp := now() at time zone 'Asia/Makassar'; v jsonb; sh pos_shifts;
begin
  select * into sh from pos_shifts where not coalesce(practice, false) and closed_at is not null order by closed_at desc limit 1;
  insert into keu_laporan_antre(user_id, jenis, tanggal)
    select e.user_id, x.jenis, x.tanggal from keu_laporan_email e
      join kk_staff st on st.user_id = e.user_id and st.role = 'pemilik'
      cross join lateral (
        select 'tutup' as jenis, pos__hari(sh.opened_at) as tanggal, pos__hari(sh.opened_at) as sampai where e.tutup and sh.id is not null
          and sh.closed_at between now() - interval '3 hours' and now() - interval '3 minutes' and not coalesce(sh.handover, false)
          and not exists (select 1 from pos_shifts o where o.closed_at is null and not coalesce(o.practice, false))
        union all select 'harian', w::date - 1, w::date - 1 where e.harian and extract(hour from w) between e.jam and e.jam + 4
        union all select 'bulanan', (date_trunc('month', w) - interval '1 month')::date, date_trunc('month', w)::date - 1 where e.bulanan and extract(day from w) = 1 and extract(hour from w) >= e.jam) x
     where exists (select 1 from pos_notas n where n.status = 'lunas' and n.client_at >= pos__awal_hari(x.tanggal) and n.client_at < pos__awal_hari(x.sampai + 1))
    on conflict do nothing;
  with x as (select a.id from keu_laporan_antre a join keu_laporan_email e on e.user_id = a.user_id join kk_staff st on st.user_id = a.user_id and st.role = 'pemilik'
              where a.status = 'antre' and a.dibuat > now() - interval '1 day' and (a.ambil_at is null or a.ambil_at < now() - interval '10 minutes')
                and case a.jenis when 'tutup' then e.tutup when 'harian' then e.harian when 'bulanan' then e.bulanan else e.calon is not null and e.kode_at > now() - interval '30 minutes' end
              order by a.dibuat limit least(greatest(coalesce(p_max, 5), 0), 10) for update of a skip locked),
    y as (update keu_laporan_antre a set ambil_at = now(), coba = coba + 1 from x where a.id = x.id returning a.*)
  select coalesce(jsonb_agg(jsonb_build_object('id', y.id, 'email', case when y.jenis = 'kode' then e.calon else coalesce(e.tujuan, u.email) end, 'jenis', y.jenis, 'tanggal', y.tanggal,
      'isi', case when y.jenis = 'kode' then jsonb_build_object('kode', e.kode) else keu__laporan_isi(y.jenis, y.tanggal) end)), '[]'::jsonb)
    into v from y join keu_laporan_email e on e.user_id = y.user_id join auth.users u on u.id = y.user_id and u.email_confirmed_at is not null;
  return v;
end $$;
create or replace function public.keu_laporan_hasil(p_id uuid, p_ok boolean) returns void
language sql security definer set search_path = public as $$
  update keu_laporan_antre set status = case when p_ok then 'terkirim' when coba >= 5 then 'gagal' else 'antre' end,
    kirim_at = case when p_ok then now() end where id = p_id and status = 'antre' $$;

revoke execute on function public.keu__batas_bawaan(), public.keu__batas(), public.keu_kontrol_atur_baca(), public.keu_kontrol_atur(jsonb), public.keu_laporan_tujuan(text), public.keu_laporan_tujuan_sah(text), public.keu__kontrol(date, date), public.keu__kontrol_banding(date, date), public.keu_kontrol(text), public.keu_laporan_atur_baca(), public.keu_laporan_atur(jsonb),
  public.keu__laporan_isi(text, date), public.keu_laporan_ambil(int), public.keu_laporan_hasil(uuid, boolean) from public, anon, authenticated;
grant execute on function public.keu_kontrol_atur_baca(), public.keu_kontrol_atur(jsonb), public.keu_laporan_tujuan(text), public.keu_laporan_tujuan_sah(text), public.keu_kontrol(text), public.keu_laporan_atur_baca(), public.keu_laporan_atur(jsonb) to authenticated;
grant execute on function public.keu_laporan_ambil(int), public.keu_laporan_hasil(uuid, boolean) to service_role;

-- Tiap 5 menit, dan hanya kalau ada sakelar yang menyala atau kode penerima yang menunggu. Rahasia cron sama dengan email nota.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') and exists (select 1 from pg_extension where extname = 'pg_net') and exists (select 1 from pg_extension where extname = 'supabase_vault') then
    execute $s$ select cron.schedule('laporan-pemilik', '*/5 * * * *', $c$
      select net.http_post(url := 'https://trqjrhgtvvfviwcdhccp.supabase.co/functions/v1/laporan-pemilik',
        headers := jsonb_build_object('content-type', 'application/json', 'apikey', 'sb_publishable_u1ddXj_2pbs27cqPpJi9Zg_Q78So7lr', 'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'wa_cron_secret')),
        body := '{}'::jsonb, timeout_milliseconds := 60000)
      where exists (select 1 from public.keu_laporan_email where tutup or harian or bulanan or (calon is not null and kode_at > now() - interval '30 minutes')) $c$) $s$;
  end if;
end $$;
commit;
