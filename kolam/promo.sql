-- =====================================================================
-- KOLAM KOI: MESIN PROMO (gelombang C sisi Kolam, 16 Des 2026, pratinjau)
-- Jalankan SETELAH kolam/pelanggan.sql. Aman diulang. Batal: kolam/batal-promo.sql
--
-- Rekap kasir 16, 17, 18, 49, 72 + 25:
--  * kk_promo = aturan: hari, jam (WITA), minimum belanja, kelipatan, kode, sasaran (semua / member baru /
--    Sahabat Kolam / ulang tahun / harga kelompok), hadiah (persen, rupiah, produk gratis, tarikan, poin),
--    kuota per bulan, per member per bulan, biaya per pakai. Bawaan MATI (aktif = false).
--  * Berhenti sendiri: kuota bulan habis, atau total biaya promo bulan ini (kk_biaya_promo) sudah >= anggaran.
--  * Kasir (chat Kasir, lewat PUSAT) memanggil kk_promo_berlaku() saat menghitung nota dan kk_promo_pakai()
--    sesudah nota lunas. Tabel/fungsi pos_* tidak diubah di sini.
--  * Member: lihat promo yang sedang jalan + cek kode promo (dibatasi 10 kali/hari).
--  * kk_favorit_member: menu favorit + catatan pelanggan untuk layar Kasir (staf saja).
-- =====================================================================

insert into public.kk_program(key, value, note) values
 ('promo_aktif', 0, 'Mesin promo otomatis di Kasir (1 = nyala). Tiap promo tetap punya sakelar sendiri.'),
 ('harga_kelompok_aktif', 0, 'Promo bersasaran "harga kelompok" (rekap 49). Mati sampai pemilik menyalakan.')
on conflict (key) do nothing;

create table if not exists public.kk_promo(
  id bigserial primary key,
  nama text not null check (char_length(nama) between 2 and 60),
  aktif boolean not null default false,
  hari int[] check (hari is null or hari <@ array[1,2,3,4,5,6,7]),     -- isodow WITA; null = tiap hari
  jam_dari int check (jam_dari between 0 and 23),
  jam_sampai int check (jam_sampai between 0 and 24),
  min_belanja int not null default 0 check (min_belanja >= 0),
  kelipatan int check (kelipatan is null or kelipatan >= 1000),         -- hadiah dikali floor(total / kelipatan)
  kode text unique check (kode is null or kode ~ '^[A-Z0-9]{4,16}$'),
  sasaran text not null default 'semua' check (sasaran in ('semua','baru','sahabat','ultah','kelompok')),
  hadiah_jenis text not null check (hadiah_jenis in ('persen','rupiah','produk','tarikan','poin')),
  hadiah_nilai int not null default 0 check (hadiah_nilai >= 0),
  hadiah_produk text check (hadiah_produk is null or char_length(hadiah_produk) <= 80),
  maks_diskon int check (maks_diskon is null or maks_diskon >= 0),
  kuota_bulan int not null default 0 check (kuota_bulan >= 0),          -- 0 = belum diisi = tidak berlaku
  per_member_bulan int not null default 1 check (per_member_bulan >= 1),
  biaya_per_pakai int not null default 0 check (biaya_per_pakai >= 0),
  mulai date,
  sampai date,
  created_at timestamptz not null default now(),
  check (hadiah_jenis <> 'persen' or hadiah_nilai <= 100),
  check (hadiah_jenis <> 'produk' or hadiah_produk is not null)
);
alter table public.kk_promo enable row level security;
revoke all on table public.kk_promo from public, anon, authenticated;

create table if not exists public.kk_promo_pakai(
  id bigserial primary key,
  promo_id bigint not null references public.kk_promo(id) on delete cascade,
  member_id uuid references public.kk_members(user_id) on delete set null,
  nota text not null,
  diskon int not null default 0,
  at timestamptz not null default now(),
  unique (promo_id, nota)
);
create index if not exists kk_promo_pakai_waktu on public.kk_promo_pakai(promo_id, at);
alter table public.kk_promo_pakai enable row level security;
revoke all on table public.kk_promo_pakai from public, anon, authenticated;

create table if not exists public.kk_promo_coba(member_id uuid not null, hari date not null, n int not null default 0, primary key (member_id, hari));
alter table public.kk_promo_coba enable row level security;
revoke all on table public.kk_promo_coba from public, anon, authenticated;

-- Catatan pelanggan untuk barista (diisi member sendiri, mis. "gula setengah").
alter table public.kk_members add column if not exists catatan text check (catatan is null or char_length(catatan) <= 80);

-- ---------- Pembantu ----------
create or replace function public.kk__awal_bulan() returns timestamptz
language sql stable set search_path = public as $$ select (date_trunc('month', now() at time zone 'Asia/Makassar')) at time zone 'Asia/Makassar' $$;
revoke execute on function public.kk__awal_bulan() from public, anon, authenticated;

-- Biaya promo bulan ini: voucher dipakai (kk_promo_biaya) + promo mesin (biaya_per_pakai x pemakaian).
create or replace function public.kk__biaya_bulan() returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce((select sum(b.biaya) from kk_exchanges e join kk_promo_biaya b on b.item = regexp_replace(e.item, ' · .*$', '')
                   where e.kind in ('hadiah','bonus') and e.used_at >= kk__awal_bulan()), 0)
       + coalesce((select sum(p.biaya_per_pakai) from kk_promo_pakai u join kk_promo p on p.id = u.promo_id
                   where u.at >= kk__awal_bulan()), 0)
$$;
revoke execute on function public.kk__biaya_bulan() from public, anon, authenticated;

-- Apakah promo p berlaku untuk member (boleh null = bukan member), total, waktu, kode yang diketik.
create or replace function public.kk__promo_cocok(p kk_promo, p_member uuid, p_total int, p_at timestamptz, p_kode text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v_hari date := kk__hari_wita(p_at); v_jam int := extract(hour from p_at at time zone 'Asia/Makassar'); m kk_members; v_anggaran int := kk__prog('promo_anggaran_bulan', 0);
begin
  if not p.aktif or kk__prog('promo_aktif', 0) <> 1 or p.kuota_bulan <= 0 then return false; end if;
  if p.mulai is not null and v_hari < p.mulai or p.sampai is not null and v_hari > p.sampai then return false; end if;
  if p.hari is not null and not (extract(isodow from v_hari)::int = any(p.hari)) then return false; end if;
  if p.jam_dari is not null and p.jam_sampai is not null and p.jam_dari <> p.jam_sampai and not (
       case when p.jam_dari < p.jam_sampai then v_jam >= p.jam_dari and v_jam < p.jam_sampai
            else v_jam >= p.jam_dari or v_jam < p.jam_sampai end) then return false; end if;
  if coalesce(p_total, 0) < p.min_belanja or (p.kelipatan is not null and coalesce(p_total, 0) < p.kelipatan) then return false; end if;
  if p.kode is not null and upper(coalesce(p_kode, '')) <> p.kode then return false; end if;
  if (select count(*) from kk_promo_pakai u where u.promo_id = p.id and u.at >= kk__awal_bulan()) >= p.kuota_bulan then return false; end if;
  if v_anggaran > 0 and kk__biaya_bulan() >= v_anggaran then return false; end if;
  if p.sasaran <> 'semua' or p.kode is not null then
    if p_member is null then return false; end if;
    select * into m from kk_members where user_id = p_member;
    if not found then return false; end if;
    if (select count(*) from kk_promo_pakai u where u.promo_id = p.id and u.member_id = p_member and u.at >= kk__awal_bulan()) >= p.per_member_bulan then return false; end if;
    if p.sasaran = 'baru' and m.created_at < now() - interval '30 days' then return false; end if;
    if p.sasaran = 'sahabat' and not (coalesce(m.sahabat_sampai, date '2000-01-01') >= v_hari
         or kk__kunjungan(m.user_id, v_hari - kk__prog('sahabat_hari', 90) + 1) >= kk__prog('sahabat_kunjungan', 5)) then return false; end if;
    if p.sasaran = 'ultah' and (m.birthday is null or abs(v_hari - kk__ultah_hari(m.birthday, v_hari)) > 7) then return false; end if;
    if p.sasaran = 'kelompok' and (kk__prog('harga_kelompok_aktif', 0) <> 1 or m.sahabat_sampai is null) then return false; end if;
  end if;
  return true;
end $$;
revoke execute on function public.kk__promo_cocok(kk_promo, uuid, int, timestamptz, text) from public, anon, authenticated;

create or replace function public.kk__promo_nilai(p kk_promo, p_total int) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object('id', p.id, 'nama', p.nama, 'jenis', p.hadiah_jenis, 'produk', p.hadiah_produk,
    'kali', case when p.kelipatan is null then 1 else p_total / p.kelipatan end,
    'diskon', case p.hadiah_jenis
       when 'persen' then least(coalesce(p.maks_diskon, 2147483647), p_total * p.hadiah_nilai / 100)
       when 'rupiah' then least(p_total, coalesce(p.maks_diskon, 2147483647), p.hadiah_nilai * case when p.kelipatan is null then 1 else p_total / p.kelipatan end)
       else 0 end,
    'nilai', p.hadiah_nilai * case when p.kelipatan is null then 1 else p_total / p.kelipatan end)
$$;
revoke execute on function public.kk__promo_nilai(kk_promo, int) from public, anon, authenticated;

-- ---------- Untuk Kasir (dipanggil dari fungsi Kasir yang security definer; tidak untuk browser) ----------
-- Semua promo yang berlaku. Aturan gabung yang disarankan ke Kasir: satu diskon uang terbesar + semua hadiah non-uang.
create or replace function public.kk_promo_berlaku(p_member uuid, p_total int, p_at timestamptz default now(), p_kode text default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(kk__promo_nilai(p, p_total) order by p.id), '[]'::jsonb)
  from kk_promo p where kk__promo_cocok(p, p_member, p_total, p_at, p_kode)
$$;
revoke execute on function public.kk_promo_berlaku(uuid, int, timestamptz, text) from public, anon, authenticated;

-- Dicatat sesudah nota lunas. Mengecek ulang (kuota bisa habis di antara hitung dan lunas). Tarikan/poin langsung masuk.
create or replace function public.kk_promo_pakai(p_promo bigint, p_member uuid, p_nota text, p_total int, p_kode text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p kk_promo; v jsonb;
begin
  select * into p from kk_promo where id = p_promo for update;
  if not found or not kk__promo_cocok(p, p_member, p_total, now(), p_kode) then return null; end if;
  v := kk__promo_nilai(p, p_total);
  insert into kk_promo_pakai(promo_id, member_id, nota, diskon) values (p.id, p_member, p_nota, (v->>'diskon')::int) on conflict do nothing;
  if not found then return null; end if;
  if p_member is not null and p.hadiah_jenis = 'tarikan' then update kk_members set bonus_pulls = bonus_pulls + least((v->>'nilai')::int, 33) where user_id = p_member; end if;
  if p_member is not null and p.hadiah_jenis = 'poin' then update kk_members set bank = bank + least((v->>'nilai')::int, 1000) where user_id = p_member; end if;
  return v;
end $$;
revoke execute on function public.kk_promo_pakai(bigint, uuid, text, int, text) from public, anon, authenticated;

-- Menu favorit + catatan pelanggan untuk layar Kasir (rekap 25). Staf saja; tanpa nomor HP lengkap.
create or replace function public.kk_favorit_member(p_phone text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m kk_members;
begin
  if not kk_is_staff() then raise exception 'Khusus kru'; end if;
  select * into m from kk_members where phone = p_phone;
  if not found then return null; end if;
  return jsonb_build_object('nama', m.nickname, 'catatan', m.catatan,
    'kunjungan', kk__kunjungan(m.user_id, date '2000-01-01'),
    'sahabat', coalesce(m.sahabat_sampai, date '2000-01-01') >= kk__hari_wita(now()),
    'favorit', coalesce((select jsonb_agg(jsonb_build_object('menu', x.item_name, 'kali', x.n) order by x.n desc, x.item_name)
       from (select l.item_name, count(*) n from kk_receipts r join pos_nota_lines l on l.nota_id = r.pos_nota_id
             where r.claimed_by = m.user_id and r.voided_at is null and not l.free group by 1 order by 2 desc, 1 limit 3) x), '[]'::jsonb));
end $$;

-- ---------- Member ----------
create or replace function public.kk_catatan_set(p_catatan text) returns void
language plpgsql security definer set search_path = public as $$
declare v text := nullif(left(btrim(regexp_replace(coalesce(p_catatan, ''), '\s+', ' ', 'g')), 80), '');
begin
  update kk_members set catatan = v where user_id = auth.uid();
  if not found then raise exception 'Belum terdaftar'; end if;
end $$;

-- Promo yang sedang jalan dan cocok untuk member ini (tanpa kode). Kode promo tidak pernah dibocorkan.
create or replace function public.kk_promo_saya() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('catatan', (select catatan from kk_members where user_id = auth.uid()), 'promo',
  coalesce(jsonb_agg(jsonb_build_object('nama', p.nama, 'jenis', p.hadiah_jenis, 'nilai', p.hadiah_nilai, 'produk', p.hadiah_produk,
           'min', p.min_belanja, 'kelipatan', p.kelipatan, 'hari', p.hari, 'jam_dari', p.jam_dari, 'jam_sampai', p.jam_sampai) order by p.id), '[]'::jsonb))
  from kk_promo p
  where p.kode is null and kk__prog('promo_aktif', 0) = 1 and exists (select 1 from kk_members where user_id = auth.uid())
    and kk__promo_cocok(p, auth.uid(), greatest(p.min_belanja, coalesce(p.kelipatan, 0)), now(), null)
$$;

-- Cek kode promo: maks 10 kali per member per hari (cegah tebak-tebakan).
create or replace function public.kk_promo_kode_cek(p_kode text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_hari date := kk__hari_wita(now()); n int; p kk_promo; v_kode text := upper(left(regexp_replace(coalesce(p_kode, ''), '[^A-Za-z0-9]', '', 'g'), 16));
begin
  if not exists (select 1 from kk_members where user_id = auth.uid()) then raise exception 'Belum terdaftar'; end if;
  insert into kk_promo_coba(member_id, hari, n) values (auth.uid(), v_hari, 1)
    on conflict (member_id, hari) do update set n = kk_promo_coba.n + 1 returning kk_promo_coba.n into n;
  if n > 10 then raise exception 'Terlalu banyak percobaan hari ini. Coba lagi besok.'; end if;
  select * into p from kk_promo where kode = v_kode;
  if not found or not kk__promo_cocok(p, auth.uid(), greatest(p.min_belanja, coalesce(p.kelipatan, 0)), now(), v_kode) then
    return jsonb_build_object('ok', false); end if;
  return jsonb_build_object('ok', true, 'kode', p.kode, 'nama', p.nama, 'jenis', p.hadiah_jenis, 'nilai', p.hadiah_nilai,
    'produk', p.hadiah_produk, 'min', p.min_belanja);
end $$;

-- ---------- Pemilik ----------
create or replace function public.kk_promo_daftar() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;
  return jsonb_build_object('mesin', kk__prog('promo_aktif', 0), 'biaya_bulan', kk__biaya_bulan(), 'anggaran', kk__prog('promo_anggaran_bulan', 0),
    'promo', coalesce((select jsonb_agg(to_jsonb(p) || jsonb_build_object('terpakai',
        (select count(*) from kk_promo_pakai u where u.promo_id = p.id and u.at >= kk__awal_bulan())) order by p.id) from kk_promo p), '[]'::jsonb));
end $$;

-- Simpan (id null = baru). Kolom diisi satu per satu dari jsonb (bukan dimasukkan mentah).
create or replace function public.kk_promo_simpan(p jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint := nullif(p->>'id', '')::bigint; r kk_promo;
begin
  if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;
  r.nama := btrim(p->>'nama');
  r.aktif := coalesce((p->>'aktif')::boolean, false);
  r.hari := case when jsonb_typeof(p->'hari') = 'array' and jsonb_array_length(p->'hari') > 0
                 then array(select (x)::int from jsonb_array_elements_text(p->'hari') x) end;
  r.jam_dari := nullif(p->>'jam_dari', '')::int;  r.jam_sampai := nullif(p->>'jam_sampai', '')::int;
  r.min_belanja := coalesce(nullif(p->>'min_belanja', '')::int, 0);
  r.kelipatan := nullif(nullif(p->>'kelipatan', '')::int, 0);
  r.kode := nullif(upper(btrim(coalesce(p->>'kode', ''))), '');
  r.sasaran := coalesce(nullif(p->>'sasaran', ''), 'semua');
  r.hadiah_jenis := p->>'hadiah_jenis';
  r.hadiah_nilai := coalesce(nullif(p->>'hadiah_nilai', '')::int, 0);
  r.hadiah_produk := nullif(btrim(coalesce(p->>'hadiah_produk', '')), '');
  r.maks_diskon := nullif(p->>'maks_diskon', '')::int;
  r.kuota_bulan := coalesce(nullif(p->>'kuota_bulan', '')::int, 0);
  r.per_member_bulan := coalesce(nullif(p->>'per_member_bulan', '')::int, 1);
  r.biaya_per_pakai := coalesce(nullif(p->>'biaya_per_pakai', '')::int, 0);
  r.mulai := nullif(p->>'mulai', '')::date;  r.sampai := nullif(p->>'sampai', '')::date;
  if r.hadiah_jenis = 'rupiah' and r.hadiah_nilai > 1000000 or r.hadiah_jenis in ('tarikan','poin') and r.hadiah_nilai > 100 then
    raise exception 'Nilai hadiah tidak wajar'; end if;
  if v_id is null then
    insert into kk_promo(nama, aktif, hari, jam_dari, jam_sampai, min_belanja, kelipatan, kode, sasaran, hadiah_jenis, hadiah_nilai,
      hadiah_produk, maks_diskon, kuota_bulan, per_member_bulan, biaya_per_pakai, mulai, sampai)
    values (r.nama, r.aktif, r.hari, r.jam_dari, r.jam_sampai, r.min_belanja, r.kelipatan, r.kode, r.sasaran, r.hadiah_jenis, r.hadiah_nilai,
      r.hadiah_produk, r.maks_diskon, r.kuota_bulan, r.per_member_bulan, r.biaya_per_pakai, r.mulai, r.sampai) returning id into v_id;
  else
    update kk_promo set nama = r.nama, aktif = r.aktif, hari = r.hari, jam_dari = r.jam_dari, jam_sampai = r.jam_sampai,
      min_belanja = r.min_belanja, kelipatan = r.kelipatan, kode = r.kode, sasaran = r.sasaran, hadiah_jenis = r.hadiah_jenis,
      hadiah_nilai = r.hadiah_nilai, hadiah_produk = r.hadiah_produk, maks_diskon = r.maks_diskon, kuota_bulan = r.kuota_bulan,
      per_member_bulan = r.per_member_bulan, biaya_per_pakai = r.biaya_per_pakai, mulai = r.mulai, sampai = r.sampai where id = v_id;
    if not found then raise exception 'Promo tidak ditemukan'; end if;
  end if;
  return v_id;
end $$;

create or replace function public.kk_promo_set(p_key text, p_value int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_key not in ('promo_aktif','harga_kelompok_aktif') or p_value not in (0, 1) then raise exception 'Angka ini tidak diatur di sini'; end if;
  update kk_program set value = p_value where key = p_key;
end $$;

do $$ begin
  execute 'revoke execute on function public.kk_favorit_member(text), public.kk_catatan_set(text), public.kk_promo_saya(), public.kk_promo_kode_cek(text),
    public.kk_promo_daftar(), public.kk_promo_simpan(jsonb), public.kk_promo_set(text, int) from public, anon';
  execute 'grant execute on function public.kk_favorit_member(text), public.kk_catatan_set(text), public.kk_promo_saya(), public.kk_promo_kode_cek(text),
    public.kk_promo_daftar(), public.kk_promo_simpan(jsonb), public.kk_promo_set(text, int) to authenticated';
end $$;
