-- =====================================================================
-- KOLAM KOI: PELANGGAN GELOMBANG A (16 Des 2026, pratinjau; pasang hanya setelah izin pemilik)
-- Jalankan SETELAH setup.sql, cap.sql, cap-putaran1.sql, sumber.sql, sambutan.sql. Aman diulang.
-- Batal: kolam/batal-pelanggan.sql
--
-- Isi (semua MATI sampai pemilik menyalakan lewat Admin Kolam > Pelanggan):
--  * "Tahu Koi dari mana?" + QR asal daftar (rekap promosi 4, 5)
--  * Kritik & saran per nota, masuk ke pemilik (rekap kasir 28)
--  * Ajakan ulasan Google di kunjungan kedua, sekali, tanpa hadiah (rekap promosi 3)
--  * Sahabat Kolam: 5 kunjungan dalam 90 hari, tenggang 30 hari, hadiah tarikan (rekap kasir 21)
--  * Misi mingguan: datang 2x seminggu, coba menu baru (rekap kasir 21)
--  * Corong mingguan + asal member (rekap promosi 1)
--  * Biaya promo bulan ini dari voucher yang dipakai × biaya per voucher (rekap kasir 72; khusus pemilik)
-- Kunjungan = hari (WITA) berbeda dengan nota yang diklaim dan tidak batal.
-- =====================================================================

insert into public.kk_program(key, value, note) values
 ('tahu_dari_aktif', 0, 'Tanya "Tahu Koi dari mana?" sesudah daftar (1 = nyala)'),
 ('kritik_aktif', 0, 'Kartu kritik & saran sesudah klaim nota (1 = nyala)'),
 ('ulasan_aktif', 0, 'Ajakan ulasan Google di kunjungan kedua (1 = nyala, butuh link ulasan)'),
 ('sahabat_aktif', 0, 'Tingkat Sahabat Kolam (1 = nyala)'),
 ('sahabat_kunjungan', 5, 'Kunjungan untuk jadi Sahabat Kolam'),
 ('sahabat_hari', 90, 'Kunjungan dihitung dalam berapa hari terakhir'),
 ('sahabat_tenggang', 30, 'Hari tetap Sahabat sesudah syarat tidak terpenuhi lagi'),
 ('sahabat_tarikan', 0, 'Tarikan hadiah saat naik jadi Sahabat (sekali per 365 hari, 0 = tanpa hadiah)'),
 ('misi_aktif', 0, 'Misi mingguan (1 = nyala)'),
 ('misi_dua_kali_tarikan', 1, 'Tarikan untuk misi "datang 2x minggu ini"'),
 ('misi_menu_baru_tarikan', 2, 'Tarikan untuk misi "coba menu yang belum pernah"'),
 ('promo_anggaran_bulan', 0, 'Anggaran biaya promo per bulan (Rp), diisi pemilik di Admin')
on conflict (key) do nothing;

alter table public.kk_members add column if not exists tahu_dari text
  check (tahu_dari in ('karavan','teman','ig','tiktok','maps','lain','lewati'));
alter table public.kk_members add column if not exists daftar_dari text;
alter table public.kk_members add column if not exists ulasan_at timestamptz;
alter table public.kk_members add column if not exists sahabat_sampai date;
alter table public.kk_members add column if not exists sahabat_hadiah date;

-- Teks setelan pemilik (link ulasan Google). Tidak bisa dibaca langsung; lewat RPC saja.
create table if not exists public.kk_teks(key text primary key, value text not null);
alter table public.kk_teks enable row level security;
revoke all on table public.kk_teks from public, anon, authenticated;

create table if not exists public.kk_kritik(
  id bigserial primary key,
  nota text not null unique references public.kk_receipts(nota) on delete cascade,
  member_id uuid not null references public.kk_members(user_id) on delete cascade,
  bintang int not null check (bintang between 1 and 5),
  isi text not null default '' check (char_length(isi) <= 500),
  created_at timestamptz not null default now(),
  selesai_at timestamptz
);
alter table public.kk_kritik enable row level security;
revoke all on table public.kk_kritik from public, anon, authenticated;

create table if not exists public.kk_misi_log(
  member_id uuid not null references public.kk_members(user_id) on delete cascade,
  misi text not null,
  minggu date not null,
  tarikan int not null,
  at timestamptz not null default now(),
  primary key (member_id, misi, minggu)
);
alter table public.kk_misi_log enable row level security;
revoke all on table public.kk_misi_log from public, anon, authenticated;

-- Biaya per voucher (nama barang voucher). Angka uang: khusus pemilik.
create table if not exists public.kk_promo_biaya(item text primary key, biaya int not null check (biaya between 0 and 1000000));
alter table public.kk_promo_biaya enable row level security;
revoke all on table public.kk_promo_biaya from public, anon, authenticated;

-- ---------- Pembantu ----------
create or replace function public.kk__hari_wita(p_at timestamptz) returns date
language sql immutable set search_path = public as $$ select (p_at at time zone 'Asia/Makassar')::date $$;
revoke execute on function public.kk__hari_wita(timestamptz) from public, anon, authenticated;

create or replace function public.kk__kunjungan(p_member uuid, p_sejak date) returns int
language sql stable security definer set search_path = public as $$
  select count(distinct kk__hari_wita(r.claimed_at))::int from kk_receipts r
  where r.claimed_by = p_member and r.voided_at is null and r.claimed_at is not null
    and kk__hari_wita(r.claimed_at) >= p_sejak
$$;
revoke execute on function public.kk__kunjungan(uuid, date) from public, anon, authenticated;

-- ---------- Member ----------
-- Sekali isi. p_dari = kode QR asal (?dari=...) yang diingat HP saat daftar; asing/kosong = tidak dicatat.
create or replace function public.kk_tahu_dari_set(p_tahu text, p_dari text default null) returns void
language plpgsql security definer set search_path = public as $$
declare m kk_members;
begin
  select * into m from kk_members where user_id = auth.uid();
  if not found then raise exception 'Belum terdaftar'; end if;
  if p_tahu is null or p_tahu not in ('karavan','teman','ig','tiktok','maps','lain','lewati') then raise exception 'Pilihan tidak dikenal'; end if;
  update kk_members set tahu_dari = coalesce(tahu_dari, p_tahu),
    daftar_dari = coalesce(daftar_dari, (select d.kode from kk_sumber_daftar d where d.kode = lower(left(coalesce(p_dari, ''), 24))
                                          and m.created_at > now() - interval '2 days'))
  where user_id = m.user_id;
end $$;

-- Satu panggilan untuk semua kartu pelanggan di HP member. Sekalian memberi hadiah Sahabat & misi
-- yang syaratnya sudah terpenuhi (sekali per periode, dicatat).
create or replace function public.kk_pelanggan_saya() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  m kk_members; v_hari date := kk__hari_wita(now()); v_senin date; v_kunj int; v_syarat int; v_sahabat boolean := false;
  v_nota text; v_url text; v_misi jsonb := '[]'::jsonb; v_t int; v_baru boolean; v_dua int; v_hadiah int := 0;
begin
  select * into m from kk_members where user_id = auth.uid();
  if not found then return null; end if;
  v_senin := v_hari - (extract(isodow from v_hari)::int - 1);

  -- Sahabat Kolam
  if kk__prog('sahabat_aktif', 0) = 1 then
    v_syarat := greatest(1, kk__prog('sahabat_kunjungan', 5));
    v_kunj := kk__kunjungan(m.user_id, v_hari - greatest(1, kk__prog('sahabat_hari', 90)) + 1);
    if v_kunj >= v_syarat then
      update kk_members set sahabat_sampai = v_hari + kk__prog('sahabat_tenggang', 30) where user_id = m.user_id
        returning * into m;
    end if;
    v_sahabat := v_kunj >= v_syarat or (m.sahabat_sampai is not null and v_hari <= m.sahabat_sampai);
    v_t := kk__prog('sahabat_tarikan', 0);
    if v_sahabat and v_t > 0 and (m.sahabat_hadiah is null or m.sahabat_hadiah <= v_hari - 365) then
      update kk_members set bonus_pulls = bonus_pulls + v_t, sahabat_hadiah = v_hari where user_id = m.user_id;
      v_hadiah := v_hadiah + v_t;
    end if;
  end if;

  -- Misi minggu ini (Senin-Minggu WITA)
  if kk__prog('misi_aktif', 0) = 1 then
    v_dua := kk__kunjungan(m.user_id, v_senin);
    v_t := kk__prog('misi_dua_kali_tarikan', 1);
    if v_t > 0 and v_dua >= 2 then
      insert into kk_misi_log(member_id, misi, minggu, tarikan) values (m.user_id, 'dua_kali', v_senin, v_t) on conflict do nothing;
      if found then update kk_members set bonus_pulls = bonus_pulls + v_t where user_id = m.user_id; v_hadiah := v_hadiah + v_t; end if;
    end if;
    -- Menu baru: nota POS minggu ini memuat menu (bukan gratis) yang belum pernah ada di nota member sebelum minggu ini.
    select exists (
      select 1 from kk_receipts r join pos_nota_lines l on l.nota_id = r.pos_nota_id
      where r.claimed_by = m.user_id and r.voided_at is null and kk__hari_wita(r.claimed_at) >= v_senin and not l.free
        and not exists (select 1 from kk_receipts r2 join pos_nota_lines l2 on l2.nota_id = r2.pos_nota_id
                        where r2.claimed_by = m.user_id and r2.voided_at is null and kk__hari_wita(r2.claimed_at) < v_senin
                          and l2.item_name = l.item_name)
        and exists (select 1 from kk_receipts r3 where r3.claimed_by = m.user_id and r3.voided_at is null
                    and kk__hari_wita(r3.claimed_at) < v_senin)) into v_baru;
    v_t := kk__prog('misi_menu_baru_tarikan', 2);
    if v_t > 0 and v_baru then
      insert into kk_misi_log(member_id, misi, minggu, tarikan) values (m.user_id, 'menu_baru', v_senin, v_t) on conflict do nothing;
      if found then update kk_members set bonus_pulls = bonus_pulls + v_t where user_id = m.user_id; v_hadiah := v_hadiah + v_t; end if;
    end if;
    select jsonb_agg(jsonb_build_object('kode', x.kode, 'tarikan', x.t,
             'selesai', exists (select 1 from kk_misi_log g where g.member_id = m.user_id and g.misi = x.kode and g.minggu = v_senin))
             order by x.urut)
      into v_misi
      from (values ('dua_kali', kk__prog('misi_dua_kali_tarikan', 1), 1), ('menu_baru', kk__prog('misi_menu_baru_tarikan', 2), 2)) x(kode, t, urut)
      where x.t > 0;
  end if;

  -- Kritik: nota terakhir yang diklaim dalam 3 hari dan belum dinilai
  if kk__prog('kritik_aktif', 0) = 1 then
    select r.nota into v_nota from kk_receipts r
    where r.claimed_by = m.user_id and r.voided_at is null and r.claimed_at > now() - interval '3 days'
      and not exists (select 1 from kk_kritik k where k.nota = r.nota)
    order by r.claimed_at desc limit 1;
  end if;

  -- Ulasan: kunjungan kedua atau lebih, sekali seumur member
  if kk__prog('ulasan_aktif', 0) = 1 and m.ulasan_at is null and kk__kunjungan(m.user_id, date '2000-01-01') >= 2 then
    select value into v_url from kk_teks where key = 'ulasan_url';
  end if;

  return jsonb_build_object(
    'tanya_tahu', kk__prog('tahu_dari_aktif', 0) = 1 and m.tahu_dari is null and m.created_at > now() - interval '30 days',
    'sahabat', case when kk__prog('sahabat_aktif', 0) = 1 then jsonb_build_object('ya', v_sahabat, 'kunjungan', v_kunj,
                 'syarat', v_syarat, 'hari', kk__prog('sahabat_hari', 90), 'sampai', m.sahabat_sampai) end,
    'misi', case when kk__prog('misi_aktif', 0) = 1 then coalesce(v_misi, '[]'::jsonb) end,
    'hadiah_baru', v_hadiah,
    'kritik_nota', v_nota,
    'ulasan_url', v_url);
end $$;

-- Kirim kritik untuk nota milik sendiri (diklaim <= 3 hari). Salah pencet: boleh dikirim ulang dalam 10 menit.
create or replace function public.kk_kritik_kirim(p_nota text, p_bintang int, p_isi text default '') returns void
language plpgsql security definer set search_path = public as $$
declare v_isi text := left(btrim(coalesce(p_isi, '')), 500); k kk_kritik;
begin
  if kk__prog('kritik_aktif', 0) <> 1 then raise exception 'Fitur belum dibuka'; end if;
  if p_bintang is null or p_bintang not between 1 and 5 then raise exception 'Pilih bintang 1 sampai 5'; end if;
  if not exists (select 1 from kk_receipts where nota = p_nota and claimed_by = auth.uid() and voided_at is null
                 and claimed_at > now() - interval '3 days') then raise exception 'Nota tidak ditemukan'; end if;
  select * into k from kk_kritik where nota = p_nota;
  if found then
    if k.created_at < now() - interval '10 minutes' then raise exception 'Penilaian nota ini sudah terkirim'; end if;
    update kk_kritik set bintang = p_bintang, isi = v_isi where id = k.id;
  else
    insert into kk_kritik(nota, member_id, bintang, isi) values (p_nota, auth.uid(), p_bintang, v_isi);
  end if;
end $$;

create or replace function public.kk_ulasan_tutup() returns void
language sql security definer set search_path = public as $$
  update kk_members set ulasan_at = coalesce(ulasan_at, now()) where user_id = auth.uid()
$$;

-- ---------- Pemilik ----------
create or replace function public.kk_pelanggan_atur() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return jsonb_build_object(
    'program', (select jsonb_object_agg(key, value) from kk_program where key in ('tahu_dari_aktif','kritik_aktif','ulasan_aktif',
               'sahabat_aktif','sahabat_kunjungan','sahabat_hari','sahabat_tenggang','sahabat_tarikan','misi_aktif',
               'misi_dua_kali_tarikan','misi_menu_baru_tarikan')),
    'ulasan_url', (select value from kk_teks where key = 'ulasan_url'));
end $$;

create or replace function public.kk_pelanggan_set(p_key text, p_value int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_value is null or p_value < 0 then raise exception 'Angka tidak wajar'; end if;
  if p_key in ('tahu_dari_aktif','kritik_aktif','ulasan_aktif','sahabat_aktif','misi_aktif') then
    if p_value > 1 then raise exception 'Angka tidak wajar'; end if;
  elsif p_key in ('sahabat_kunjungan') then if p_value not between 1 and 50 then raise exception 'Angka tidak wajar'; end if;
  elsif p_key in ('sahabat_hari') then if p_value not between 7 and 365 then raise exception 'Angka tidak wajar'; end if;
  elsif p_key in ('sahabat_tenggang') then if p_value > 180 then raise exception 'Angka tidak wajar'; end if;
  elsif p_key in ('sahabat_tarikan','misi_dua_kali_tarikan','misi_menu_baru_tarikan') then if p_value > 20 then raise exception 'Angka tidak wajar'; end if;
  else raise exception 'Angka ini tidak diatur di sini'; end if;
  update kk_program set value = p_value where key = p_key;
end $$;

-- Link ulasan: hanya alamat Google (search.google.com / g.page / maps.app.goo.gl / google.com/maps). Kosong = hapus.
create or replace function public.kk_ulasan_url_set(p_url text) returns void
language plpgsql security definer set search_path = public as $$
declare v text := btrim(coalesce(p_url, ''));
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if v = '' then delete from kk_teks where key = 'ulasan_url'; return; end if;
  if length(v) > 300 or v !~ '^https://(search\.google\.com/local/writereview\?|g\.page/r/|maps\.app\.goo\.gl/|(www\.)?google\.com/maps/)[A-Za-z0-9_./?=&%:#-]*$'
    then raise exception 'Pakai link ulasan dari Google Maps (https://g.page/r/... atau https://search.google.com/local/writereview?...)'; end if;
  insert into kk_teks(key, value) values ('ulasan_url', v) on conflict (key) do update set value = excluded.value;
end $$;

-- Kritik terbaru: nama panggilan saja (tanpa nomor HP).
create or replace function public.kk_kritik_daftar(p_selesai boolean default false) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return coalesce((select jsonb_agg(x order by x->>'at' desc) from (
    select jsonb_build_object('id', k.id, 'nota', k.nota, 'bintang', k.bintang, 'isi', k.isi, 'at', k.created_at,
                              'selesai', k.selesai_at is not null, 'nama', m.nickname) x
    from kk_kritik k join kk_members m on m.user_id = k.member_id
    where p_selesai or k.selesai_at is null
    order by k.created_at desc limit 100) s), '[]'::jsonb);
end $$;

create or replace function public.kk_kritik_selesai(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  update kk_kritik set selesai_at = coalesce(selesai_at, now()) where id = p_id;
end $$;

-- Corong per minggu (Senin WITA): nota diklaim -> daftar -> datang lagi <= 14 hari -> kartu cap selesai.
-- Plus asal member 30 hari: QR daftar & jawaban "tahu dari mana".
create or replace function public.kk_corong(p_minggu int default 8) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_hari date := kk__hari_wita(now()); v_senin date; n int := least(greatest(coalesce(p_minggu, 8), 1), 26);
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  v_senin := v_hari - (extract(isodow from v_hari)::int - 1);
  return jsonb_build_object(
    'minggu', (select jsonb_agg(jsonb_build_object('senin', w.s,
        'nota', (select count(*) from kk_receipts r where r.claimed_at is not null and r.voided_at is null
                   and kk__hari_wita(r.claimed_at) between w.s and w.s + 6),
        'daftar', (select count(*) from kk_members m where kk__hari_wita(m.created_at) between w.s and w.s + 6),
        'balik', (select count(*) from kk_members m where kk__hari_wita(m.created_at) between w.s and w.s + 6
                   and (select count(distinct kk__hari_wita(r.claimed_at)) from kk_receipts r
                        where r.claimed_by = m.user_id and r.voided_at is null and r.claimed_at is not null
                          and kk__hari_wita(r.claimed_at) <= kk__hari_wita(m.created_at) + 14) >= 2),
        'kartu', (select count(*) from kk_exchanges e where e.kind = 'bonus' and e.item like '% · kartu cap'
                   and kk__hari_wita(e.created_at) between w.s and w.s + 6)
               + (select count(*) from kk_cap1_log c where c.tahap = 10 and kk__hari_wita(c.at) between w.s and w.s + 6))
        order by w.s desc)
      from (select (v_senin - 7 * g)::date s from generate_series(0, n - 1) g) w),
    'daftar_dari', (select coalesce(jsonb_object_agg(k, c), '{}'::jsonb) from (
        select coalesce(daftar_dari, 'tanpa_qr') k, count(*) c from kk_members where created_at > now() - interval '30 days' group by 1) s),
    'tahu_dari', (select coalesce(jsonb_object_agg(k, c), '{}'::jsonb) from (
        select coalesce(tahu_dari, 'belum') k, count(*) c from kk_members where created_at > now() - interval '30 days' group by 1) s));
end $$;

-- Biaya promo bulan ini: voucher yang DIPAKAI bulan ini (WITA) dikelompokkan per nama hadiah × biaya per voucher.
-- Khusus pemilik (bukan admin), angka uang tidak keluar ke kru.
create or replace function public.kk_biaya_promo() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_awal date := date_trunc('month', kk__hari_wita(now()))::date; v_anggaran int := kk__prog('promo_anggaran_bulan', 0); v_baris jsonb; v_total bigint;
begin
  if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;
  with e as (select regexp_replace(item, ' · .*$', '') item, used_at, created_at from kk_exchanges where kind in ('hadiah','bonus')),
  d as (select item, count(*) n from e where used_at is not null and kk__hari_wita(used_at) >= v_awal group by 1),
  nama as (select item from d union select item from kk_promo_biaya union select item from e where created_at > now() - interval '90 days')
  select coalesce(jsonb_agg(jsonb_build_object('item', x.item, 'dipakai', coalesce(d.n, 0), 'biaya', b.biaya)
                            order by coalesce(d.n, 0) desc, x.item), '[]'::jsonb),
         coalesce(sum(coalesce(d.n, 0) * coalesce(b.biaya, 0)), 0)
    into v_baris, v_total
    from nama x left join d on d.item = x.item left join kk_promo_biaya b on b.item = x.item;
  return jsonb_build_object('anggaran', v_anggaran, 'total', v_total,
    'persen', case when v_anggaran > 0 then round(v_total * 100.0 / v_anggaran) end, 'baris', v_baris);
end $$;

create or replace function public.kk_biaya_promo_set(p_item text, p_biaya int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_item is null or btrim(p_item) = '' or length(p_item) > 120 then raise exception 'Nama hadiah tidak valid'; end if;
  if p_biaya is null or p_biaya not between 0 and 1000000 then raise exception 'Biaya tidak wajar'; end if;
  insert into kk_promo_biaya(item, biaya) values (btrim(p_item), p_biaya) on conflict (item) do update set biaya = excluded.biaya;
end $$;

create or replace function public.kk_anggaran_promo_set(p_rp int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_rp is null or p_rp not between 0 and 100000000 then raise exception 'Anggaran tidak wajar'; end if;
  update kk_program set value = p_rp where key = 'promo_anggaran_bulan';
end $$;

do $$ begin
  execute 'revoke execute on function public.kk_tahu_dari_set(text, text), public.kk_pelanggan_saya(), public.kk_kritik_kirim(text, int, text),
    public.kk_ulasan_tutup(), public.kk_pelanggan_atur(), public.kk_pelanggan_set(text, int), public.kk_ulasan_url_set(text),
    public.kk_kritik_daftar(boolean), public.kk_kritik_selesai(bigint), public.kk_corong(int), public.kk_biaya_promo(),
    public.kk_biaya_promo_set(text, int), public.kk_anggaran_promo_set(int) from public, anon';
  execute 'grant execute on function public.kk_tahu_dari_set(text, text), public.kk_pelanggan_saya(), public.kk_kritik_kirim(text, int, text),
    public.kk_ulasan_tutup(), public.kk_pelanggan_atur(), public.kk_pelanggan_set(text, int), public.kk_ulasan_url_set(text),
    public.kk_kritik_daftar(boolean), public.kk_kritik_selesai(bigint), public.kk_corong(int), public.kk_biaya_promo(),
    public.kk_biaya_promo_set(text, int), public.kk_anggaran_promo_set(int) to authenticated';
end $$;
