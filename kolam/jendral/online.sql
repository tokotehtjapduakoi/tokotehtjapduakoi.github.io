-- Main online Jendral, 3 sampai 4 kursi (member dan komputer). Server jadi wasit karena kartu lawan rahasia.
-- Hanya MENAMBAH tabel dan fungsi berawalan jr_. Tidak mengubah tabel atau fungsi yang sudah ada. Boleh dijalankan ulang.
-- Perlu lebih dulu: kolam/setup.sql (kk_members) dan mahjong/setup.sql (mj_blocks, daftar akun yang dihentikan). Pembatal: kolam/jendral/batal-online.sql
-- Gratis: tanpa kredit, jatah, Skor Juara, atau taruhan. Tidak ada riwayat yang disimpan; ruang tanpa gerak 2 jam dihapus saat ruang baru dibuat.
--
-- BAGIAN 1 aturan kartu: fungsi murni atas satu baris jr_hands. Harus sama dengan kolam/jendral/inti.js (CONFIG bawaan); dijaga _uji/test_jendral_online.mjs.
-- BAGIAN 2 ruang: kursi, giliran, batas waktu, tampilan per pemain. Hanya memanggil bagian 1 lewat jr__bagi, jr__sah, jr__jalan, jr__putus, jr__pikir, jr__empat.
-- BAGIAN 3 fungsi untuk member dan hak akses.
begin;
set local lock_timeout = '5s';

create table if not exists public.jr_rooms(
  id uuid primary key default gen_random_uuid(),
  kode text not null unique,
  host uuid not null references public.kk_members(user_id) on delete cascade,
  status text not null default 'lobi' check (status in ('lobi','main','selesai')),
  orang smallint not null check (orang in (3, 4)),
  versi bigint not null default 1,          -- naik tiap ada yang boleh dilihat semua orang
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- member_id kosong = komputer. Akun yang dihapus otomatis menjadi kursi komputer.
create table if not exists public.jr_seats(
  room_id uuid not null references public.jr_rooms(id) on delete cascade,
  seat smallint not null check (seat between 0 and 3),
  member_id uuid references public.kk_members(user_id) on delete set null,
  diam smallint not null default 0,         -- berapa kali berturut kehabisan waktu; 2 = dijalankan komputer
  reaksi smallint,
  reaksi_at timestamptz,
  primary key (room_id, seat),
  unique (room_id, member_id)
);
create index if not exists jr_seats_member on public.jr_seats(member_id);
-- Satu baris per ruang: permainan yang sedang jalan. Kartu 0..51 = gambar * 13 + angka, sama dengan inti.js.
create table if not exists public.jr_hands(
  room_id uuid primary key references public.jr_rooms(id) on delete cascade,
  ke integer not null default 1,            -- permainan ke berapa di ruang ini
  no integer not null default 1,            -- nomor langkah; ketukan dengan nomor lama ditolak
  n smallint not null,
  letak smallint[] not null,                -- letak[kartu + 1]: 0..3 di tangan kursi itu, 4 dibuang tertutup (RAHASIA, bertiga), 5 sudah keluar. Kartu tidak mungkin hilang atau dobel.
  giliran smallint,                         -- kosong selama kesempatan nembak
  wajib smallint,                           -- kartu pembuka putaran pertama
  meja integer[],
  meja_dari smallint,
  tembak boolean not null default false,    -- kesempatan nembak sedang dibuka
  jawab smallint[],                         -- RAHASIA: jawaban kesempatan nembak per kursi; -1 = tidak, 0..12 = angka empat samanya
  lewat boolean[] not null,
  selesai smallint[] not null default '{}',
  korban smallint,
  tamat boolean not null default false,
  pemenang smallint,                        -- pemenang putaran pada langkah terakhir (kosong = putaran belum habis)
  tumpukan jsonb not null default '[]',
  catatan jsonb not null default '[]',      -- 12 kejadian terbuka terakhir, untuk gerak di layar
  kocok integer not null default 0,
  batas timestamptz                         -- kapan server boleh melangkah sendiri
);
alter table public.jr_rooms enable row level security;
alter table public.jr_seats enable row level security;
alter table public.jr_hands enable row level security;

-- =====================================================================
-- BAGIAN 1: ATURAN KARTU
-- =====================================================================
create or replace function public.jr__urut(a integer[]) returns integer[]
language sql immutable set search_path = public as $$ select coalesce(array_agg(x order by x % 13, x), '{}') from unnest(a) x $$;
create or replace function public.jr__tangan(h jr_hands, p integer) returns integer[]
language sql immutable set search_path = public as $$
  select coalesce(array_agg((i - 1)::int order by (i - 1) % 13, i), '{}') from unnest(h.letak) with ordinality u(x, i) where x = p $$;
create or replace function public.jr__jumlah(h jr_hands, p integer) returns integer
language sql immutable set search_path = public as $$ select count(*)::int from unnest(h.letak) x where x = p $$;
create or replace function public.jr__aktif(h jr_hands, p integer) returns boolean
language sql immutable set search_path = public as $$ select not p = any(h.selesai) $$;
-- Empat sama paling rendah di tangan p (angkanya), atau kosong.
create or replace function public.jr__empat(h jr_hands, p integer) returns integer
language sql immutable set search_path = public as $$
  select min(r) from generate_series(0, 12) r where h.letak[r + 1] = p and h.letak[r + 14] = p and h.letak[r + 27] = p and h.letak[r + 40] = p $$;
-- 2 keriting < 2 wajik < 2 hati < 2 sekop. Nomor gambar: 0 sekop, 1 hati, 2 keriting, 3 wajik.
create or replace function public.jr__tingkat_dua(c integer) returns integer
language sql immutable set search_path = public as $$ select (array[3, 2, 0, 1])[c / 13 + 1] $$;

create or replace function public.jr__bentuk(kk integer[], out jenis text, out tinggi integer, out panjang integer, out gambar integer, out alasan text)
language plpgsql immutable set search_path = public as $$
declare a integer[] := jr__urut(kk); r integer[]; i integer; dua integer;
begin
  panjang := cardinality(a); gambar := a[1] / 13;
  r := array(select x % 13 from unnest(a) with ordinality u(x, o) order by o);
  if panjang = 1 then jenis := 'satuan'; tinggi := r[1]; return; end if;
  if r[1] = r[panjang] then
    if panjang = 2 then alasan := 'sepasang'; else jenis := case panjang when 3 then 'tiga' else 'empat' end; tinggi := r[1]; end if;
    return;
  end if;
  if panjang = 5 and r[1] = r[2] and r[4] = r[5] and (r[3] = r[2] or r[3] = r[4]) then
    dua := case when r[3] = r[2] then r[5] else r[1] end;
    if r[3] = 0 or dua < r[3] then jenis := 'gandeng'; tinggi := r[3]; else alasan := 'gandeng'; end if;
    return;
  end if;
  if panjang < 3 then alasan := 'bentuk'; return; end if;
  for i in 2 .. panjang loop if r[i] <> r[i - 1] + 1 then alasan := 'bentuk'; return; end if; end loop;
  for i in 2 .. panjang loop if a[i] / 13 <> gambar then alasan := 'urut-gambar'; return; end if; end loop;
  jenis := 'urut'; tinggi := r[panjang];
end $$;

-- Kosong = boleh; selain itu kode alasan yang sama dengan inti.js. Dipanggil dengan kk berisi.
create or replace function public.jr__sah(h jr_hands, p integer, kk integer[]) returns text
language plpgsql immutable set search_path = public as $$
declare b record; m record; c integer;
begin
  if p is null or p < 0 or p >= h.n then return 'giliran'; end if;
  if h.tamat or p = any(h.selesai) then return 'selesai'; end if;
  if h.lewat[p + 1] then return 'lewat'; end if;
  if h.tembak then   -- semua pemegang empat sama ditanya bersamaan; yang tidak ditanya dijawab seperti bukan gilirannya
    if p = h.meja_dari or h.jawab[p + 1] is not null or jr__empat(h, p) is null then return 'giliran'; end if;
  elsif h.giliran is distinct from p then return 'giliran'; end if;
  if coalesce(cardinality(kk), 0) = 0 then return 'kosong'; end if;
  foreach c in array kk loop
    if c is null or c < 0 or c > 51 or h.letak[c + 1] <> p then return 'tangan'; end if;
  end loop;
  if (select count(distinct x) from unnest(kk) x) <> cardinality(kk) then return 'tangan'; end if;
  if h.wajib is not null and (cardinality(kk) > 1 or kk[1] <> h.wajib) then return 'wajib'; end if;
  b := jr__bentuk(kk);
  if b.alasan is not null then return b.alasan; end if;
  if h.meja is null then return case when b.jenis = 'empat' then 'empat' end; end if;
  if h.tembak then return case when b.jenis <> 'empat' then 'tembak-empat' end; end if;
  m := jr__bentuk(h.meja);
  if m.jenis = 'satuan' and m.tinggi = 12 then
    if b.jenis = 'empat' then return 'tembak-nanti'; end if;
    return case when b.jenis = 'satuan' and b.tinggi = 12 and jr__tingkat_dua(kk[1]) > jr__tingkat_dua(h.meja[1]) then null else 'rendah-2' end;
  end if;
  if b.jenis = 'empat' then return 'tembak'; end if;
  if b.jenis <> m.jenis then return 'bentuk-beda'; end if;
  if b.jenis = 'satuan' and b.gambar <> m.gambar then return 'gambar'; end if;
  if b.jenis = 'urut' and b.panjang < m.panjang then return 'panjang'; end if;
  return case when b.tinggi <= m.tinggi then 'rendah' end;
end $$;

-- Semua langkah sah kursi p, urutannya sama dengan semuaLangkah di inti.js (dipakai untuk memutus nilai yang seri).
create or replace function public.jr__langkah(h jr_hands, p integer) returns setof integer[]
language plpgsql immutable set search_path = public as $$
declare t integer[] := jr__tangan(h, p); per jsonb; jen text; r integer; q integer; g integer; i integer; x integer[]; y integer[]; lari integer[]; tiga integer[]; dua integer[];
begin
  if h.giliran is distinct from p or h.tamat then return; end if;
  if h.wajib is not null then return next array[h.wajib::int]; return; end if;
  if h.meja is not null then jen := (jr__bentuk(h.meja)).jenis; end if;
  if jen is null or jen = 'satuan' or jen = 'tiga' then
    for r in 0 .. 12 loop
      x := array(select c from unnest(t) c where c % 13 = r order by c);
      if jen is distinct from 'tiga' then foreach i in array x loop if jr__sah(h, p, array[i]) is null then return next array[i]; end if; end loop; end if;
      if jen is distinct from 'satuan' and cardinality(x) > 2 then for tiga in select * from jr__ambil(x, 3) loop if jr__sah(h, p, tiga) is null then return next tiga; end if; end loop; end if;
    end loop;
  end if;
  if jen is null or jen = 'gandeng' then
    for r in 0 .. 12 loop
      x := array(select c from unnest(t) c where c % 13 = r order by c);
      continue when cardinality(x) < 3;
      for tiga in select * from jr__ambil(x, 3) loop
        for q in 0 .. 12 loop
          continue when q = r or (r > 0 and q > r);
          y := array(select c from unnest(t) c where c % 13 = q order by c);
          continue when cardinality(y) < 2;
          for dua in select * from jr__ambil(y, 2) loop if jr__sah(h, p, tiga || dua) is null then return next tiga || dua; end if; end loop;
        end loop;
      end loop;
    end loop;
  end if;
  if jen is null or jen = 'urut' then
    for g in 0 .. 3 loop for i in 0 .. 10 loop
      lari := '{}';
      for q in i .. 12 loop
        exit when h.letak[g * 13 + q + 1] <> p;
        lari := lari || (g * 13 + q);
        if cardinality(lari) > 2 and jr__sah(h, p, lari) is null then return next lari; end if;
      end loop;
    end loop; end loop;
  end if;
end $$;
-- Semua cara mengambil k kartu dari paling banyak empat kartu yang angkanya sama.
create or replace function public.jr__ambil(a integer[], k integer) returns setof integer[]
language sql immutable set search_path = public as $$
  select array[a[i], a[j]] from generate_series(1, cardinality(a)) i, generate_series(i + 1, cardinality(a)) j where k = 2
  union all
  (select array[a[i], a[j], a[l]] from generate_series(1, cardinality(a)) i, generate_series(i + 1, cardinality(a)) j, generate_series(j + 1, cardinality(a)) l where k = 3
   order by i, j, l) $$;

-- Bertiga: 17 kartu per orang, 1 kartu acak dibuang tertutup dan tidak pernah dikirim (pemilik 24 Des). Yang terbuang 3 daun = terbaca dari kartu pembukanya.
-- Permainan baru dari letak kartu yang sudah jadi: yang membuka = pemegang daun (keriting) terkecil.
create or replace function public.jr__mulai(p_letak smallint[], p_n integer) returns jr_hands
language plpgsql immutable set search_path = public as $$
declare h jr_hands; i integer;
begin
  h.n := p_n; h.letak := p_letak; h.ke := 1; h.no := 1; h.tembak := false; h.tamat := false; h.selesai := '{}'; h.kocok := 0;
  h.lewat := array_fill(false, array[p_n]); h.tumpukan := '[]'; h.catatan := '[]';
  for i in 26 .. 38 loop if p_letak[i + 1] < p_n then h.wajib := i; h.giliran := p_letak[i + 1]; exit; end if; end loop;
  return h;
end $$;
-- Mengocok. gen_random_uuid() mengambil 122 bit dari sumber acak kriptografis sistem (pg_strong_random), jadi mengurutkan 52 kartu
-- menurut uuid baru = susunan acak merata yang tidak bisa ditebak dari kocokan sebelumnya. random() tidak dipakai: deretnya bisa dihitung balik.
-- Ada tangan tanpa J, Q, atau K = kocok ulang semua. Susunan acaknya tidak disimpan di tempat lain.
create or replace function public.jr__bagi(p_n integer) returns jr_hands
language plpgsql volatile set search_path = public as $$
declare l smallint[]; per integer := 52 / p_n; ulang integer := 0; h jr_hands;
begin
  loop
    select array_agg((case when u <= p_n * per then (u - 1) / per else 4 end)::smallint order by c) into l
      from (select c, row_number() over (order by acak) u from (select c, gen_random_uuid() acak from generate_series(0, 51) c) z) y;
    exit when (select count(distinct x) from unnest(l) with ordinality u(x, i) where x < p_n and (i - 1) % 13 between 8 and 10) = p_n;
    ulang := ulang + 1;
  end loop;
  h := jr__mulai(l, p_n); h.kocok := ulang;
  return h;
end $$;

-- Dari kartu yang sudah terbuka saja: masih mungkinkah ada lawan pemilik 2 yang memegang empat sama? Sengaja tidak melihat tangan siapa pun,
-- dan kartu yang dibuang tertutup dianggap masih beredar (kalau tidak, jendela yang dilewati membocorkan kartu itu).
create or replace function public.jr__mungkin_empat(h jr_hands) returns boolean
language sql immutable set search_path = public as $$
  select exists (select 1 from generate_series(0, h.n - 1) x where x <> h.meja_dari and jr__aktif(h, x) and jr__jumlah(h, x) > 3)
     and exists (select 1 from generate_series(0, 12) r where greatest(h.letak[r + 1], h.letak[r + 14], h.letak[r + 27], h.letak[r + 40]) < 5) $$;
create or replace function public.jr__tutup(h jr_hands) returns jr_hands
language plpgsql immutable set search_path = public as $$
begin
  h.selesai := h.selesai || array(select x::smallint from generate_series(0, h.n - 1) x where jr__aktif(h, x) order by jr__jumlah(h, x), x);
  h.tamat := true; h.tembak := false; h.giliran := null;
  return h;
end $$;
create or replace function public.jr__putaran_habis(h jr_hands) returns jr_hands
language plpgsql immutable set search_path = public as $$
declare w smallint := h.meja_dari; i integer;
begin
  h.pemenang := w; h.giliran := null; h.meja := null; h.meja_dari := null; h.tembak := false; h.jawab := null; h.tumpukan := '[]'; h.lewat := array_fill(false, array[h.n]);
  if h.n - cardinality(h.selesai) = 1 then return jr__tutup(h); end if;
  for i in 0 .. h.n - 1 loop   -- pemenang yang kartunya habis diganti orang di kanannya
    if jr__aktif(h, (w + i) % h.n) then h.giliran := (w + i) % h.n; exit; end if;
  end loop;
  return h;
end $$;
-- Giliran sesudah p. Kartu 2 yang tidak ditinggikan lagi membuka kesempatan nembak untuk SEMUA lawan sekaligus, dengan lama yang tetap,
-- ada atau tidak ada yang memegang empat sama. Jadi tidak ada yang bisa membaca isi tangan dari giliran atau lamanya menunggu.
create or replace function public.jr__lanjut(h jr_hands, p integer) returns jr_hands
language plpgsql immutable set search_path = public as $$
declare i integer; q integer; m record;
begin
  for i in 1 .. h.n loop
    q := (p + i) % h.n;
    if q <> h.meja_dari and jr__aktif(h, q) and not h.lewat[q + 1] then h.giliran := q; return h; end if;
  end loop;
  m := jr__bentuk(h.meja);
  if m.jenis = 'satuan' and m.tinggi = 12 and jr__mungkin_empat(h) then
    h.tembak := true; h.giliran := null; h.lewat := array_fill(false, array[h.n]); h.jawab := array_fill(null::smallint, array[h.n]);
    return h;
  end if;
  return jr__putaran_habis(h);
end $$;
create or replace function public.jr__catat(h jr_hands, p integer, kk integer[], p_habis boolean, p_tembak boolean) returns jr_hands
language plpgsql immutable set search_path = public as $$
begin
  h.no := h.no + 1;
  h.catatan := h.catatan || jsonb_build_array(jsonb_build_object('n', h.no, 'p', p, 'k', to_jsonb(kk), 'w', h.pemenang, 'h', p_habis, 't', p_tembak));
  if jsonb_array_length(h.catatan) > 12 then h.catatan := h.catatan - 0; end if;
  return h;
end $$;
-- Memutus kesempatan nembak: penembak yang duduk paling dekat di kanan pemilik 2 yang menang. Selama ada yang lebih dekat dan belum menjawab,
-- tunggu. p_habis = waktunya habis, yang belum menjawab dianggap tidak.
create or replace function public.jr__putus(h jr_hands, p_habis boolean) returns jr_hands
language plpgsql immutable set search_path = public as $$
declare w smallint := h.meja_dari; i integer; x smallint; r integer; kk integer[];
begin
  for i in 1 .. h.n - 1 loop
    x := (w + i) % h.n;
    continue when not jr__aktif(h, x) or jr__empat(h, x) is null;
    r := h.jawab[x + 1];
    if r is null and not p_habis then return h; end if;
    continue when r is null or r < 0;
    kk := array[r, r + 13, r + 26, r + 39];   -- permainan langsung selesai: penembak naik, pemilik 2 paling bawah
    for r in 1 .. 4 loop h.letak[kk[r] + 1] := 5; end loop;
    h.meja := kk; h.meja_dari := x; h.pemenang := null; h.jawab := null; h.tumpukan := h.tumpukan || jsonb_build_array(jsonb_build_object('pemain', x, 'kartu', to_jsonb(kk)));
    h.selesai := array_remove(h.selesai, w) || x; h := jr__tutup(h); h.selesai := array_remove(h.selesai, w) || w; h.korban := w;
    return jr__catat(h, x, kk, jr__jumlah(h, x) = 0, true);
  end loop;
  if not p_habis then return h; end if;
  h := jr__putaran_habis(h);
  return jr__catat(h, null, null, false, false);
end $$;
-- Satu langkah yang sudah lolos jr__sah (kk kosong = lewat).
create or replace function public.jr__jalan(h jr_hands, p integer, kk integer[]) returns jr_hands
language plpgsql immutable set search_path = public as $$
declare c integer; habis boolean; m record;
begin
  h.pemenang := null; kk := nullif(jr__urut(kk), '{}');
  if h.tembak then h.jawab[p + 1] := coalesce(kk[1], -1); return jr__putus(h, false); end if;   -- angka empat sama = kartu terkecilnya (sekop)
  if kk is null then
    h.lewat[p + 1] := true; h := jr__lanjut(h, p);
    return jr__catat(h, p, null, false, false);
  end if;
  foreach c in array kk loop h.letak[c + 1] := 5; end loop;
  h.wajib := null; h.meja := kk; h.meja_dari := p; h.tumpukan := h.tumpukan || jsonb_build_array(jsonb_build_object('pemain', p, 'kartu', to_jsonb(kk)));
  habis := jr__jumlah(h, p) = 0; m := jr__bentuk(kk);
  if habis then h.selesai := h.selesai || p::smallint; end if;
  if habis and h.n - cardinality(h.selesai) = 1 then
    if m.jenis = 'satuan' and m.tinggi = 12 and jr__mungkin_empat(h) then
      h.lewat := array_fill(true, array[h.n]); h := jr__lanjut(h, p);   -- tinggal satu lawan: meninggikan 2 tidak mengubah hasil, langsung ke kesempatan nembak
    else h := jr__tutup(h); end if;
  else h := jr__lanjut(h, p); end if;
  return jr__catat(h, p, kk, habis, false);
end $$;

-- ---------- Komputer: sama dengan pikir(v, "sedang") di inti.js. Hanya membaca tangannya sendiri dan kartu di meja. ----------
-- Kira-kira berapa kali jalan lagi sampai tangan habis. m = kartu per gambar sebagai bit angka.
create or replace function public.jr__beban(t integer[]) returns double precision
language plpgsql immutable set search_path = public as $$
declare awal integer[] := array[0, 0, 0, 0]; m integer[]; cara integer; bagian integer; c integer; r integer; g integer; b integer; k integer; l integer; q integer; urut integer; tiga integer[]; x double precision; hasil double precision;
begin
  foreach c in array t loop awal[c / 13 + 1] := awal[c / 13 + 1] | (1 << (c % 13)); end loop;
  for cara in 1 .. 2 loop
    m := awal; tiga := '{}'; urut := 0;
    for bagian in 1 .. 2 loop
      if cara = bagian then
        for r in 0 .. 12 loop
          b := 1 << r;
          if ((m[1] >> r) & 1) + ((m[2] >> r) & 1) + ((m[3] >> r) & 1) + ((m[4] >> r) & 1) > 2 then
            k := 0;
            for g in 1 .. 4 loop if k < 3 and m[g] & b > 0 then m[g] := m[g] - b; k := k + 1; end if; end loop;
            tiga := tiga || r;
          end if;
        end loop;
      else
        for g in 1 .. 4 loop
          l := 0;
          for r in 0 .. 13 loop
            if (m[g] >> r) & 1 = 1 then l := l + 1;
            else if l > 2 then m[g] := m[g] & ~(((1 << l) - 1) << (r - l)); urut := urut + 1; end if; l := 0; end if;
          end loop;
        end loop;
      end if;
    end loop;
    foreach r in array tiga loop   -- tiga sama membawa sepasang yang lebih kecil
      for q in 0 .. 12 loop
        exit when r > 0 and q >= r;
        if ((m[1] >> q) & 1) + ((m[2] >> q) & 1) + ((m[3] >> q) & 1) + ((m[4] >> q) & 1) = 2 then
          for g in 1 .. 4 loop m[g] := m[g] & ~(1 << q); end loop; exit;
        end if;
      end loop;
    end loop;
    x := (urut + cardinality(tiga)) * .7::float8;
    for r in 0 .. 12 loop x := x + (((m[1] >> r) & 1) + ((m[2] >> r) & 1) + ((m[3] >> r) & 1) + ((m[4] >> r) & 1)) * (1 - r * .06::float8); end loop;
    hasil := least(hasil, x);
  end loop;
  return hasil;
end $$;
-- Kartu yang dipilih komputer, kosong = lewat.
create or replace function public.jr__pikir(h jr_hands, p integer) returns integer[]
language plpgsql immutable set search_path = public as $$
declare t integer[] := jr__tangan(h, p); kini double precision := jr__beban(t); nilai double precision := case when h.meja is null then '-infinity'::float8 else 0 end;
  hasil integer[]; l record; sisa integer[]; b double precision; dua integer; x double precision;
begin
  for l in select kk, (jr__bentuk(kk)).tinggi tg, cardinality(kk) pj from jr__langkah(h, p) with ordinality u(kk, o) order by 2, 3, kk[1], o loop
    sisa := array(select c from unnest(t) c where c <> all(l.kk)); b := jr__beban(sisa); x := kini - b;
    dua := (select count(*) from unnest(l.kk) c where c % 13 = 12);
    if cardinality(sisa) = 0 then x := x + 100; end if;
    if b > 4 then x := x - dua * .7::float8; end if;                                  -- simpan 2 selama masih banyak yang harus dikeluarkan
    x := x + case when h.meja is null then l.pj * .3::float8 - l.tg * .05::float8 else .4::float8 end;
    if x > nilai + 1e-9::float8 then nilai := x; hasil := l.kk; end if;
  end loop;
  return hasil;
end $$;

-- =====================================================================
-- BAGIAN 2: RUANG
-- =====================================================================
create or replace function public.jr__member() returns uuid
language plpgsql stable set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null or not exists (select 1 from kk_members where user_id = me) then raise exception 'Masuk sebagai member dulu'; end if;
  if exists (select 1 from mj_blocks where member_id = me) then raise exception 'Akses game untuk akun ini dihentikan. Hubungi toko.'; end if;
  return me;
end $$;
create or replace function public.jr__bump(p_room uuid) returns void
language sql set search_path = public as $$ update jr_rooms set versi = versi + 1, updated_at = now() where id = p_room $$;
create or replace function public.jr__active(p_me uuid) returns uuid
language sql stable set search_path = public as $$
  select r.id from jr_seats s join jr_rooms r on r.id = s.room_id where s.member_id = p_me and r.updated_at > now() - interval '2 hours' order by r.updated_at desc limit 1 $$;
-- Kursi yang dijalankan server: komputer, atau orang yang dua kali berturut diam.
create or replace function public.jr__otomatis(p_room uuid, p_seat integer) returns boolean
language sql stable set search_path = public as $$ select member_id is null or diam > 1 from jr_seats where room_id = p_room and seat = p_seat $$;

-- Simpan langkah baru + batas waktunya. Lama kesempatan nembak selalu 7 detik, tidak bergantung pada siapa yang memegang apa.
create or replace function public.jr__simpan(h jr_hands) returns void
language plpgsql set search_path = public as $$
begin
  h.batas := case when h.tamat then null when h.tembak then now() + interval '7 seconds'
    else now() + case when jr__otomatis(h.room_id, h.giliran) then interval '1.3 seconds' else interval '30 seconds' end
             + case when h.pemenang is not null then interval '1.2 seconds' else interval '0' end end;   -- memberi waktu gerak akhir putaran
  delete from jr_hands where room_id = h.room_id;
  insert into jr_hands select h.*;
  if h.tamat then update jr_rooms set status = 'selesai' where id = h.room_id; end if;
  perform jr__bump(h.room_id);
end $$;
create or replace function public.jr__kocok(p_room uuid) returns void
language plpgsql set search_path = public as $$
declare lama jr_hands; h jr_hands;
begin
  select * into lama from jr_hands where room_id = p_room;
  h := jr__bagi((select orang from jr_rooms where id = p_room)); h.room_id := p_room;
  h.ke := coalesce(lama.ke, 0) + 1; h.no := coalesce(lama.no, 0) + 1;   -- nomor tidak pernah mundur: ketukan dari permainan sebelumnya tetap basi
  update jr_rooms set status = 'main' where id = p_room;
  update jr_seats set diam = 0 where room_id = p_room;
  perform jr__simpan(h);
  update jr_hands set batas = batas + interval '2 seconds' where room_id = p_room;   -- kartu sedang dibagikan di layar
end $$;
-- Satu langkah server bila batas waktu lewat. Dipanggil dengan baris ruang terkunci. true = meja berubah.
create or replace function public.jr__maju(p_room uuid) returns boolean
language plpgsql set search_path = public as $$
declare h jr_hands; x integer; kk integer[];
begin
  select * into h from jr_hands where room_id = p_room;
  if not found or h.tamat or h.batas > now() then return false; end if;
  if h.tembak then
    for x in 0 .. h.n - 1 loop   -- komputer selalu menembak: itu langsung menang
      if h.jawab[x + 1] is null and jr__otomatis(p_room, x) then h.jawab[x + 1] := jr__empat(h, x); end if;
    end loop;
    perform jr__simpan(jr__putus(h, true));
    return true;
  end if;
  x := h.giliran;
  if jr__otomatis(p_room, x) then kk := jr__pikir(h, x);
  else
    update jr_seats set diam = diam + 1 where room_id = p_room and seat = x;
    if h.meja is null then kk := array[coalesce(h.wajib::int, (jr__tangan(h, x))[1])]; end if;
  end if;
  perform jr__simpan(jr__jalan(h, x, kk));
  return true;
end $$;

-- Tampilan satu pemain. SATU-SATUNYA tempat keadaan permainan keluar dari server: tangan lawan dan kartu yang dibuang hanya jumlahnya, jawaban nembak orang lain tidak ada.
create or replace function public.jr__view(p_room uuid, p_me uuid) returns jsonb
language plpgsql stable set search_path = public as $$
declare r jr_rooms; h jr_hands; me smallint; e integer;
begin
  select seat into me from jr_seats where room_id = p_room and member_id = p_me;
  if me is null then return jsonb_build_object('ruang', jsonb_build_object('status', 'batal')); end if;
  select * into r from jr_rooms where id = p_room;
  if r.status <> 'lobi' then select * into h from jr_hands where room_id = p_room; end if;
  if h.tembak and h.meja_dari <> me and jr__aktif(h, me) then e := jr__empat(h, me); end if;
  return jsonb_build_object(
    'ruang', jsonb_build_object('id', r.id, 'kode', r.kode, 'status', r.status, 'orang', r.orang, 'versi', r.versi, 'tuan', r.host = p_me),
    'aku', me,
    'kursi', (select jsonb_agg(jsonb_build_object('kursi', s.seat, 'nama', case when s.member_id is null then (array['Teko','Cangkir','Lampion','Kendi'])[s.seat + 1] else coalesce(nullif(trim(m.nickname), ''), 'Member') end,
        'aku', s.seat = me, 'tuan', coalesce(s.member_id = r.host, false), 'komputer', s.member_id is null, 'otomatis', s.member_id is not null and s.diam > 1,
        'jumlah', case when h.room_id is not null then jr__jumlah(h, s.seat) end,
        'reaksi', case when s.reaksi_at > now() - interval '8 seconds' then jsonb_build_object('nomor', s.reaksi, 'id', floor(extract(epoch from s.reaksi_at) * 1000)) end) order by s.seat)
      from jr_seats s left join kk_members m on m.user_id = s.member_id where s.room_id = p_room),
    'meja', case when h.room_id is not null then jsonb_build_object('ke', h.ke, 'no', h.no, 'kocok', h.kocok, 'giliran', h.giliran, 'wajib', h.wajib,
        'meja', case when h.meja is not null then jsonb_build_object('pemain', h.meja_dari, 'kartu', h.meja) end, 'tembak', h.tembak, 'tumpukan', h.tumpukan,
        'lewat', h.lewat, 'selesai', h.selesai, 'tamat', h.tamat, 'korban', h.korban, 'dibuang', jr__jumlah(h, 4), 'catatan', h.catatan,
        'sisa_ms', case when h.batas is not null then greatest(0, round(extract(epoch from h.batas - now()) * 1000)) end) end,
    'tangan', case when h.room_id is not null then jr__tangan(h, me) end,
    'tembakku', case when e is not null then case when h.jawab[me + 1] is null then 'tanya' when h.jawab[me + 1] < 0 then 'lewat' else 'nembak' end end);
end $$;

-- Lepaskan kursi. Dipanggil dengan baris ruang terkunci. Orang terakhir pergi = ruang dihapus; tuan rumah pergi = perannya pindah.
create or replace function public.jr__lepas(p_room uuid, p_me uuid) returns void
language plpgsql set search_path = public as $$
declare s smallint; baru uuid;
begin
  if (select status from jr_rooms where id = p_room) = 'main' then
    update jr_seats set member_id = null, diam = 0, reaksi_at = null where room_id = p_room and member_id = p_me returning seat into s;
    update jr_hands set batas = least(batas, now() + interval '1.3 seconds') where room_id = p_room and giliran = s and not tembak;
  else delete from jr_seats where room_id = p_room and member_id = p_me returning seat into s; end if;
  if s is null then return; end if;
  select member_id into baru from jr_seats where room_id = p_room and member_id is not null order by seat limit 1;
  if baru is null then delete from jr_rooms where id = p_room; return; end if;
  update jr_rooms set host = baru where id = p_room and host = p_me;
  perform jr__bump(p_room);
end $$;
-- Sebelum buat atau masuk ruang lain: kursi di lobi atau permainan yang sudah tamat dilepas sendiri, permainan yang masih jalan ditolak.
create or replace function public.jr__pindah(p_me uuid) returns void
language plpgsql set search_path = public as $$
declare r jr_rooms;
begin
  perform 1 from kk_members where user_id = p_me for no key update;   -- satu orang tidak bisa duduk di dua ruang lewat dua ketukan bersamaan
  for r in select x.* from jr_rooms x join jr_seats s on s.room_id = x.id where s.member_id = p_me for update of x loop
    if r.status = 'main' and r.updated_at > now() - interval '2 hours' then raise exception 'Kamu masih main di ruang %. Kembali ke sana atau keluar dulu.', r.kode; end if;
    perform jr__lepas(r.id, p_me);
  end loop;
end $$;

-- =====================================================================
-- BAGIAN 3: FUNGSI MEMBER. Pelaku selalu dari auth.uid(), tidak pernah dari kiriman HP.
-- =====================================================================
create or replace function public.jr_me() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := jr__member();
begin
  return jsonb_build_object('ruang', (select jsonb_build_object('id', id, 'kode', kode, 'status', status) from jr_rooms where id = jr__active(me)));
end $$;

create or replace function public.jr_ruang_buat(p_orang integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := jr__member(); rid uuid; b bytea; c text;
begin
  if p_orang is null or p_orang not in (3, 4) then raise exception 'Pilih 3 atau 4 kursi'; end if;
  perform jr__pindah(me);
  -- Ruang tanpa gerak 2 jam dibuang di sini (tanpa jadwal); yang sedang dipegang orang lain dilewati.
  delete from jr_rooms where id in (select id from jr_rooms where updated_at < now() - interval '2 hours' limit 200 for update skip locked);
  for i in 1 .. 20 loop
    b := uuid_send(gen_random_uuid());   -- 5 bita pertama uuid acak penuh; 32 huruf, jadi pembagiannya rata
    select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', get_byte(b, x) % 32 + 1, 1), '') into c from generate_series(0, 4) x;
    insert into jr_rooms(kode, host, orang) values (c, me, p_orang) on conflict (kode) do nothing returning id into rid;
    exit when rid is not null;
  end loop;
  if rid is null then raise exception 'Coba lagi'; end if;
  insert into jr_seats(room_id, seat, member_id) values (rid, 0, me);
  return jr__view(rid, me);
end $$;

create or replace function public.jr_ruang_masuk(p_kode text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := jr__member(); r jr_rooms; s smallint; v text := upper(regexp_replace(left(coalesce(p_kode, ''), 40), '\s', '', 'g'));
begin
  select * into r from jr_rooms where kode = v;
  if exists (select 1 from jr_seats where room_id = r.id and member_id = me) then return jr__view(r.id, me); end if;
  perform jr__pindah(me);
  select * into r from jr_rooms where kode = v for update;
  if not found or r.updated_at < now() - interval '2 hours' then raise exception 'Ruang tidak ditemukan. Periksa lagi kodenya.'; end if;
  if r.status <> 'lobi' then raise exception 'Permainan di ruang ini sudah mulai. Tunggu sampai selesai, lalu minta diajak lagi.'; end if;
  select min(x) into s from generate_series(0, r.orang - 1) x where x not in (select seat from jr_seats where room_id = r.id);
  if s is null then   -- penuh: teman menggantikan satu komputer
    delete from jr_seats where room_id = r.id and seat = (select max(seat) from jr_seats where room_id = r.id and member_id is null) returning seat into s;
  end if;
  if s is null then raise exception 'Ruang ini sudah penuh.'; end if;
  insert into jr_seats(room_id, seat, member_id) values (r.id, s, me);
  perform jr__bump(r.id);
  return jr__view(r.id, me);
end $$;

create or replace function public.jr_ruang_keluar(p_ruang uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := jr__member();
begin
  perform 1 from jr_rooms where id = p_ruang for update;
  perform jr__lepas(p_ruang, me);
end $$;

create or replace function public.jr_ruang_komputer(p_ruang uuid, p_tambah boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := jr__member(); r jr_rooms; s smallint;
begin
  if p_tambah is null then raise exception 'Pilih tambah atau lepas komputer'; end if;
  select * into r from jr_rooms where id = p_ruang for update;
  if not found or r.host <> me then raise exception 'Hanya tuan rumah yang bisa mengatur komputer'; end if;
  if r.status <> 'lobi' then raise exception 'Komputer hanya bisa diatur sebelum main'; end if;
  if p_tambah then
    select min(x) into s from generate_series(0, r.orang - 1) x where x not in (select seat from jr_seats where room_id = r.id);
    if s is null then raise exception 'Ruang ini sudah penuh.'; end if;
    insert into jr_seats(room_id, seat) values (r.id, s);
  else
    delete from jr_seats where room_id = r.id and seat = (select max(seat) from jr_seats where room_id = r.id and member_id is null);
  end if;
  perform jr__bump(r.id);
  return jr__view(r.id, me);
end $$;

create or replace function public.jr_ruang_mulai(p_ruang uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := jr__member(); r jr_rooms;
begin
  select * into r from jr_rooms where id = p_ruang for update;
  if not found or r.host <> me then raise exception 'Hanya tuan rumah yang bisa memulai'; end if;
  if r.status <> 'lobi' then raise exception 'Permainan sudah mulai'; end if;
  if (select count(*) from jr_seats where room_id = r.id) < r.orang then raise exception 'Kursi belum penuh. Tunggu teman atau isi dengan komputer.'; end if;
  perform jr__kocok(r.id);
  return jr__view(r.id, me);
end $$;

-- Main lagi di ruang yang sama. Tuan rumah kapan saja; orang lain kalau tuan rumahnya 45 detik tidak menekan. Kursi ada yang kosong = kembali ke lobi.
create or replace function public.jr_lagi(p_ruang uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := jr__member(); r jr_rooms;
begin
  select * into r from jr_rooms where id = p_ruang for update;
  if r.status = 'selesai' and exists (select 1 from jr_seats where room_id = r.id and member_id = me) then
    if r.host <> me and r.updated_at > now() - interval '45 seconds' then raise exception 'Tunggu tuan rumah mengocok lagi'; end if;
    if (select count(*) from jr_seats where room_id = r.id) = r.orang then perform jr__kocok(r.id);
    else update jr_rooms set status = 'lobi' where id = r.id; perform jr__bump(r.id); end if;
  end if;
  return jr__view(p_ruang, me);
end $$;

-- Tanya keadaan. Versi sama = {"sama": true}. Panggilan ini juga yang memajukan komputer dan pemain yang kehabisan waktu (tanpa jadwal server).
create or replace function public.jr_keadaan(p_ruang uuid, p_versi bigint default 0) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := jr__member();
begin
  if not exists (select 1 from jr_seats where room_id = p_ruang and member_id = me) then return jr__view(p_ruang, me); end if;
  if exists (select 1 from jr_hands where room_id = p_ruang and batas <= now()) then
    perform 1 from jr_rooms where id = p_ruang for update;
    perform jr__maju(p_ruang);
  end if;
  if exists (select 1 from jr_rooms where id = p_ruang and versi = p_versi) then return '{"sama": true}'; end if;
  return jr__view(p_ruang, me);
end $$;

-- Satu ketukan pemain. p_versi = meja.no yang dilihat HP; p_kartu kosong = lewat. Ditolak = tampilan terbaru + "alasan" atau "basi".
create or replace function public.jr_main(p_ruang uuid, p_versi bigint, p_kartu integer[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := jr__member(); r jr_rooms; h jr_hands; s smallint; kk integer[]; a text; no_lama integer;
begin
  if cardinality(p_kartu) > 13 then raise exception 'Kartunya terlalu banyak'; end if;
  select * into r from jr_rooms where id = p_ruang for update;
  select seat into s from jr_seats where room_id = r.id and member_id = me;
  if s is null then return jr__view(p_ruang, me); end if;
  if r.status <> 'main' then return jr__view(p_ruang, me) || '{"alasan": "selesai"}'; end if;
  if jr__maju(r.id) then return jr__view(r.id, me) || '{"basi": true}'; end if;
  select * into h from jr_hands where room_id = r.id;
  if p_versi is distinct from h.no then return jr__view(r.id, me) || '{"basi": true}'; end if;
  kk := array(select x from unnest(p_kartu) x);   -- diratakan: susunan bertingkat atau berindeks aneh jadi daftar biasa
  a := jr__sah(h, s, kk);
  if a = 'kosong' then a := case when h.meja is null then 'mulai' end; end if;
  if a is not null then return jr__view(r.id, me) || jsonb_build_object('alasan', a); end if;
  if (select diam from jr_seats where room_id = r.id and seat = s) > 0 then update jr_seats set diam = 0 where room_id = r.id and seat = s; end if;
  no_lama := h.no; h := jr__jalan(h, s, kk);
  -- Jawaban kesempatan nembak yang belum memutus apa pun disimpan diam-diam: versi tidak naik, jadi yang lain tidak tahu ada yang menjawab.
  if h.no = no_lama then update jr_hands set jawab = h.jawab where room_id = r.id;
  else perform jr__simpan(h); end if;
  return jr__view(r.id, me);
end $$;

-- Pemain yang sempat dijalankan komputer menekan "Aku kembali".
create or replace function public.jr_hadir(p_ruang uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := jr__member(); s smallint;
begin
  perform 1 from jr_rooms where id = p_ruang for update;
  update jr_seats set diam = 0 where room_id = p_ruang and member_id = me and diam > 1 returning seat into s;
  if s is not null then
    update jr_hands set batas = now() + interval '30 seconds' where room_id = p_ruang and giliran = s;
    perform jr__bump(p_ruang);
  end if;
  return jr__view(p_ruang, me);
end $$;

-- Empat reaksi tetap (nomor 0..3, kalimatnya ada di layar). Jeda 3 detik. true = terkirim.
create or replace function public.jr_reaksi(p_ruang uuid, p_nomor integer) returns boolean
language plpgsql security definer set search_path = public as $$
declare me uuid := jr__member();
begin
  if p_nomor is null or p_nomor not between 0 and 3 then return false; end if;
  perform 1 from jr_rooms where id = p_ruang for update;
  update jr_seats set reaksi = p_nomor, reaksi_at = now() where room_id = p_ruang and member_id = me and (reaksi_at is null or reaksi_at < now() - interval '3 seconds');
  if not found then return false; end if;
  perform jr__bump(p_ruang);
  return true;
end $$;

-- ---------- Hak akses ----------
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig, p.proname like 'jr\_\_%' dalam from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'jr\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    if not f.dalam then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
revoke all on table public.jr_rooms, public.jr_seats, public.jr_hands from public, anon, authenticated;
commit;
