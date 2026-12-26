-- Main online Gaple dan Cangkulan, 2 sampai 4 kursi (member dan komputer). Server jadi wasit karena balok dan kartu lawan rahasia.
-- Satu mesin ruang untuk kedua game. Hanya MENAMBAH tabel dan fungsi berawalan mk_. Tidak mengubah yang sudah ada. Boleh dijalankan ulang.
-- Perlu lebih dulu: kolam/setup.sql (kk_members) dan mahjong/setup.sql (mj_blocks). Pembatal: kolam/game-bersama/batal-ruang-kartu.sql
-- Gratis: tanpa kredit, jatah, Skor Juara, atau taruhan. Tidak ada riwayat yang disimpan; ruang tanpa gerak 2 jam dihapus saat ruang baru dibuat.
--
-- BAGIAN 1 aturan: fungsi murni atas satu jsonb keadaan dengan nama isi yang sama seperti di gaple/inti.js dan cangkulan/inti.js (CONFIG bawaan);
--   kesamaannya dijaga _uji/test_ruang_kartu.mjs. Kejadian terakhir dititipkan di kunci "e", diambil mk__simpan.
-- BAGIAN 2 ruang: kursi, giliran, batas waktu, tampilan per pemain.
-- BAGIAN 3 fungsi untuk member dan hak akses.
begin;
set local lock_timeout = '5s';

create table if not exists public.mk_rooms(
  id uuid primary key default gen_random_uuid(),
  kode text not null unique,
  game text not null check (game in ('gaple','cangkulan')),
  host uuid not null references public.kk_members(user_id) on delete cascade,
  status text not null default 'lobi' check (status in ('lobi','main','selesai')),
  orang smallint not null check (orang between 2 and 4),
  satu boolean not null default false,      -- Gaple: hanya satu ronde
  versi bigint not null default 1,          -- naik tiap ada yang boleh dilihat semua orang
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- member_id kosong = komputer. Akun yang dihapus otomatis menjadi kursi komputer.
create table if not exists public.mk_seats(
  room_id uuid not null references public.mk_rooms(id) on delete cascade,
  seat smallint not null check (seat between 0 and 3),
  member_id uuid references public.kk_members(user_id) on delete set null,
  diam smallint not null default 0,         -- berapa kali berturut kehabisan waktu; 2 = dijalankan komputer
  reaksi smallint,
  reaksi_at timestamptz,
  primary key (room_id, seat),
  unique (room_id, member_id)
);
create index if not exists mk_seats_member on public.mk_seats(member_id);
create table if not exists public.mk_hands(
  room_id uuid primary key references public.mk_rooms(id) on delete cascade,
  ke integer not null default 1,            -- permainan ke berapa di ruang ini
  no integer not null default 1,            -- nomor langkah; ketukan dengan nomor lama ditolak
  s jsonb not null,                         -- RAHASIA: keadaan penuh, termasuk semua tangan dan tumpukan. Keluar hanya lewat mk__view.
  catatan jsonb not null default '[]',      -- 12 kejadian terbuka terakhir, untuk gerak di layar
  batas timestamptz                         -- kapan server boleh melangkah sendiri
);
alter table public.mk_rooms enable row level security;
alter table public.mk_seats enable row level security;
alter table public.mk_hands enable row level security;

-- =====================================================================
-- BAGIAN 1: ATURAN
-- =====================================================================
create or replace function public.mk__arr(j jsonb) returns integer[]
language sql immutable set search_path = public as $$ select coalesce(array_agg(x::int order by o), '{}') from jsonb_array_elements_text(j) with ordinality u(x, o) $$;
create or replace function public.mk__tangan(s jsonb, p integer) returns integer[]
language sql immutable set search_path = public as $$ select mk__arr(s->'tangan'->p) $$;

-- ---------- Gaple. Balok 0..27 = pasangan angka a <= b. ----------
create or replace function public.mk__gp_a(c integer) returns integer
language sql immutable set search_path = public as $$ select ('{0,0,0,0,0,0,0,1,1,1,1,1,1,2,2,2,2,2,3,3,3,3,4,4,4,5,5,6}'::int[])[c + 1] $$;
create or replace function public.mk__gp_b(c integer) returns integer
language sql immutable set search_path = public as $$ select ('{0,1,2,3,4,5,6,1,2,3,4,5,6,2,3,4,5,6,3,4,5,6,4,5,6,5,6,6}'::int[])[c + 1] $$;
create or replace function public.mk__gp_punya(c integer, n integer) returns boolean
language sql immutable set search_path = public as $$ select mk__gp_a(c) = n or mk__gp_b(c) = n $$;
create or replace function public.mk__gp_lain(c integer, n integer) returns integer
language sql immutable set search_path = public as $$ select case when mk__gp_a(c) = n then mk__gp_b(c) else mk__gp_a(c) end $$;
-- Ronde baru dari susunan dek. p_mulai = pembuka, -1 = ronde pertama: pemegang 0-0 (atau kembar berikutnya bila 0-0 disisihkan) wajib membuka dengannya.
create or replace function public.mk__gp_buka(s jsonb, dek integer[], p_mulai integer) returns jsonb
language plpgsql immutable set search_path = public as $$
declare n integer := s->'n'; per integer := 28 / n; w integer := -1; k integer;
begin
  s := s || jsonb_build_object('tangan', (select jsonb_agg((select jsonb_agg(c order by c) from unnest(dek[p * per + 1 : (p + 1) * per]) c) order by p) from generate_series(0, n - 1) p),
    'keluar', to_jsonb(dek[n * per + 1 :]), 'kosong', (select jsonb_agg('[]'::jsonb) from generate_series(1, n)), 'rantai', '[]'::jsonb, 'pertama', -1, 'ujung', null, 'hasil', null);
  if p_mulai < 0 then
    foreach k in array '{0,7,13,18,22,25,27}'::int[] loop
      select p into p_mulai from generate_series(0, n - 1) p where s->'tangan'->p @> to_jsonb(k);
      if found then w := k; exit; end if;
    end loop;
  end if;
  return s || jsonb_build_object('wajib', w, 'giliran', p_mulai, 'pembuka', p_mulai);
end $$;
-- gen_random_uuid() mengambil 122 bit dari sumber acak kriptografis sistem, jadi urutannya tidak bisa ditebak dari kocokan sebelumnya (random() bisa).
create or replace function public.mk__gp_bagi(p_n integer, p_satu boolean) returns jsonb
language sql volatile set search_path = public as $$
  select mk__gp_buka(jsonb_build_object('n', p_n, 'batas', case when p_satu then 0 when p_n = 2 then 25 else 50 end, 'ronde', 1, 'skor', (select jsonb_agg(0) from generate_series(1, p_n)), 'tamat', false, 'juara', '[]'::jsonb),
    array(select c from generate_series(0, 27) c order by gen_random_uuid()), -1) $$;
create or replace function public.mk__gp_lanjut(s jsonb) returns jsonb
language sql volatile set search_path = public as $$
  select mk__gp_buka(s || jsonb_build_object('ronde', (s->>'ronde')::int + 1), array(select c from generate_series(0, 27) c order by gen_random_uuid()), (s->'hasil'->'pemenang'->>0)::int)
    || jsonb_build_object('e', jsonb_build_object('r', (s->>'ronde')::int + 1)) $$;
create or replace function public.mk__gp_sah(s jsonb, p integer, c integer, sisi integer) returns text
language plpgsql immutable set search_path = public as $$
begin
  if s->'hasil' <> 'null' or (s->>'giliran')::int <> p then return 'giliran'; end if;
  if c is null then return case when exists (select 1 from mk__gp_langkah(s, p)) then 'punya' end; end if;
  if not c = any(mk__tangan(s, p)) then return 'tangan'; end if;
  if sisi is null or sisi not in (0, 1) then return 'ujung'; end if;
  if s->'ujung' = 'null' then return case when (s->>'wajib')::int >= 0 and c <> (s->>'wajib')::int then 'wajib' end; end if;
  return case when mk__gp_punya(c, (s->'ujung'->>sisi)::int) then null when mk__gp_punya(c, (s->'ujung'->>(1 - sisi))::int) then 'ujung' else 'beda' end;
end $$;
-- Semua pilihan p, urut seperti di inti.js. Dua ujung berangka sama atau meja kosong = satu pilihan saja, di kanan.
create or replace function public.mk__gp_langkah(s jsonb, p integer) returns table(c integer, sisi integer)
language sql immutable set search_path = public as $$
  select t.c, k from unnest(mk__tangan(s, p)) with ordinality t(c, o), generate_series(case when s->'ujung' = 'null' or s->'ujung'->0 = s->'ujung'->1 then 1 else 0 end, 1) k
  where case when s->'ujung' = 'null' then (s->>'wajib')::int in (-1, t.c) else mk__gp_punya(t.c, (s->'ujung'->>k)::int) end order by o, k $$;
-- Akhir ronde. p kosong = macet (gaple): titik paling sedikit menang; seri = pemegang balok terkecil.
create or replace function public.mk__gp_hitung(s jsonb, p integer) returns jsonb
language plpgsql immutable set search_path = public as $$
declare n integer := s->'n'; t integer[]; k integer[]; w integer; banyak integer; tambah integer[]; skor integer[]; juara integer[];
begin
  select array_agg(coalesce(x.t, 0) order by i), array_agg(coalesce(x.k, 999) order by i) into t, k from generate_series(0, n - 1) i,
    lateral (select sum(mk__gp_a(c) + mk__gp_b(c))::int t, min((mk__gp_a(c) + mk__gp_b(c)) * 10 + mk__gp_a(c)) k from unnest(mk__tangan(s, i)) c) x;
  w := coalesce(p, (select i - 1 from generate_series(1, n) i order by t[i], k[i] limit 1));
  banyak := (select max(x) from unnest(t) x);
  tambah := array(select case when i - 1 = w then 0 else t[i] end from generate_series(1, n) i order by i);
  skor := array(select (s->'skor'->>(i - 1))::int + tambah[i] from generate_series(1, n) i order by i);
  s := s || jsonb_build_object('giliran', -1, 'skor', to_jsonb(skor), 'hasil', jsonb_build_object('jenis', case when p is null then 'macet' else 'habis' end, 'titik', to_jsonb(t), 'pemenang', jsonb_build_array(w),
    'kalah', (select coalesce(jsonb_agg(i - 1 order by i), '[]') from generate_series(1, n) i where t[i] = banyak and i - 1 <> w),
    'urutan', (select jsonb_agg(i - 1 order by (i - 1 = w) desc, t[i], k[i], i) from generate_series(1, n) i), 'tambah', to_jsonb(tambah)));
  if (s->>'batas')::int = 0 then return s || jsonb_build_object('tamat', true, 'juara', jsonb_build_array(w)); end if;
  if (select max(x) from unnest(skor) x) >= (s->>'batas')::int then
    juara := array(select i - 1 from generate_series(1, n) i where skor[i] = (select min(x) from unnest(skor) x) order by i);
    if cardinality(juara) = 1 then s := s || jsonb_build_object('tamat', true, 'juara', to_jsonb(juara)); end if;   -- seri = satu ronde lagi
  end if;
  return s;
end $$;
-- Satu langkah yang sudah lolos mk__gp_sah (c kosong = lewat).
create or replace function public.mk__gp_jalan(s jsonb, p integer, c integer, sisi integer) returns jsonb
language plpgsql immutable set search_path = public as $$
declare u integer; m integer; r jsonb;
begin
  if c is null then
    s := jsonb_set(s, array['kosong', p::text], (s->'kosong'->p) || (select coalesce(jsonb_agg(x order by o), '[]') from (select x, min(o) o from jsonb_array_elements(s->'ujung') with ordinality v(x, o) group by x) y where not s->'kosong'->p @> x));
  else
    s := jsonb_set(s, array['tangan', p::text], to_jsonb(array_remove(mk__tangan(s, p), c)));
    if s->'ujung' = 'null' then
      s := s || jsonb_build_object('rantai', jsonb_build_array(jsonb_build_object('c', c, 'a', mk__gp_a(c), 'b', mk__gp_b(c), 'p', p)), 'pertama', c, 'ujung', jsonb_build_array(mk__gp_a(c), mk__gp_b(c)), 'wajib', -1);
    else
      u := s->'ujung'->sisi; m := mk__gp_lain(c, u);
      if sisi = 1 then r := (s->'rantai') || jsonb_build_object('c', c, 'a', u, 'b', m, 'p', p);
      else r := jsonb_build_array(jsonb_build_object('c', c, 'a', m, 'b', u, 'p', p)) || (s->'rantai'); end if;
      s := jsonb_set(s || jsonb_build_object('rantai', r), array['ujung', sisi::text], to_jsonb(m));
    end if;
  end if;
  s := s || jsonb_build_object('e', jsonb_strip_nulls(jsonb_build_object('p', p, 'c', c, 'k', case when c is not null then sisi end)));
  if jsonb_array_length(s->'tangan'->p) = 0 then return mk__gp_hitung(s, p); end if;
  if not exists (select 1 from jsonb_array_elements(s->'tangan') t, jsonb_array_elements_text(t) x where mk__gp_punya(x::int, (s->'ujung'->>0)::int) or mk__gp_punya(x::int, (s->'ujung'->>1)::int)) then
    return mk__gp_hitung(s, null);
  end if;
  return s || jsonb_build_object('giliran', (p + 1) % (s->>'n')::int);
end $$;
-- Komputer: sama dengan pikir(v, "sedang"). Buang titik besar dan kembar dulu, sisakan teman untuk ujung yang baru. {kartu, sisi}; kosong = lewat.
create or replace function public.mk__gp_pikir(s jsonb, p integer) returns integer[]
language sql immutable set search_path = public as $$
  select array[l.c, l.sisi] from mk__gp_langkah(s, p) l,
    lateral (select case when s->'ujung' = 'null' then mk__gp_a(l.c) when l.sisi = 0 then mk__gp_lain(l.c, (s->'ujung'->>0)::int) else (s->'ujung'->>0)::int end u,
                    case when s->'ujung' = 'null' then mk__gp_b(l.c) when l.sisi = 1 then mk__gp_lain(l.c, (s->'ujung'->>1)::int) else (s->'ujung'->>1)::int end v) x
  order by mk__gp_a(l.c) + mk__gp_b(l.c) + case when mk__gp_a(l.c) = mk__gp_b(l.c) then 5 else 0 end
    + 2.5 * (select count(*) from unnest(mk__tangan(s, p)) t where t <> l.c and (mk__gp_punya(t, x.u) or mk__gp_punya(t, x.v))) desc, l.c, l.sisi limit 1 $$;

-- ---------- Cangkulan. Kartu 0..51 = gambar * 13 + angka, As paling tinggi. ----------
create or replace function public.mk__cg_tinggi(c integer) returns integer
language sql immutable set search_path = public as $$ select case when c % 13 = 0 then 13 else c % 13 end $$;
create or replace function public.mk__cg_aktif(s jsonb, p integer) returns boolean
language sql immutable set search_path = public as $$ select not s->'selesai' @> to_jsonb(p) $$;
-- Kursi yang masih main, mulai p, menurut arah putar.
create or replace function public.mk__cg_dari(s jsonb, p integer) returns integer[]
language sql immutable set search_path = public as $$
  select coalesce(array_agg(x order by i), '{}') from (select i, (p + i) % (s->>'n')::int x from generate_series(0, (s->>'n')::int - 1) i) y where mk__cg_aktif(s, x) $$;
create or replace function public.mk__cg_putaran(s jsonb, p integer) returns jsonb
language sql immutable set search_path = public as $$
  select s || jsonb_build_object('meja', '[]'::jsonb, 'gambar', -1, 'lewat', '[]'::jsonb, 'awal', p, 'antre', to_jsonb(a), 'giliran', a[1]) from (select mk__cg_dari(s, p) a) x $$;
create or replace function public.mk__cg_buka(dek integer[], p_n integer, p_mulai integer) returns jsonb
language sql immutable set search_path = public as $$
  select mk__cg_putaran(jsonb_build_object('n', p_n, 'tangan', (select jsonb_agg(to_jsonb(dek[p * 7 + 1 : p * 7 + 7]) order by p) from generate_series(0, p_n - 1) p), 'tumpuk', to_jsonb(dek[p_n * 7 + 1 : 51]),
      'buang', '[]'::jsonb, 'selesai', '[]'::jsonb, 'putaran', 0, 'tamat', false), p_mulai)
    || jsonb_build_object('meja', jsonb_build_array(jsonb_build_object('p', -1, 'c', dek[52])), 'gambar', dek[52] / 13) $$;
create or replace function public.mk__cg_bagi(p_n integer) returns jsonb
language sql volatile set search_path = public as $$
  select mk__cg_buka(array(select c from generate_series(0, 51) c order by gen_random_uuid()), p_n, (select x from generate_series(0, p_n - 1) x order by gen_random_uuid() limit 1)) $$;
create or replace function public.mk__cg_cocok(s jsonb, p integer) returns integer[]
language sql immutable set search_path = public as $$
  select coalesce(array_agg(c order by o), '{}') from unnest(mk__tangan(s, p)) with ordinality u(c, o) where (s->>'gambar')::int in (-1, c / 13) $$;
-- c kosong = nyangkul.
create or replace function public.mk__cg_sah(s jsonb, p integer, c integer) returns text
language plpgsql immutable set search_path = public as $$
begin
  if (s->>'tamat')::boolean or (s->>'giliran')::int <> p then return 'giliran'; end if;
  if c is null then return case when cardinality(mk__cg_cocok(s, p)) > 0 then 'punya' end; end if;
  if not c = any(mk__tangan(s, p)) then return 'tangan'; end if;
  return case when not c = any(mk__cg_cocok(s, p)) then 'gambar' end;
end $$;
create or replace function public.mk__cg_tutup(s jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select s || jsonb_build_object('tamat', true, 'giliran', -1, 'antre', '[]'::jsonb, 'selesai', (s->'selesai') || (select coalesce(jsonb_agg(p order by jsonb_array_length(s->'tangan'->p), p), '[]') from unnest(mk__cg_dari(s, 0)) p)) $$;
-- Giliran berikutnya. Semua sudah jalan = putaran selesai: pemenang (e.w) memimpin, kartu di meja dibuang atau dipungut yang tidak punya gambarnya (e.g).
create or replace function public.mk__cg_maju(s jsonb) returns jsonb
language plpgsql immutable set search_path = public as $$
declare w integer; x record; l integer[] := mk__arr(s->'lewat'); g jsonb := '[]'; q integer;
begin
  s := s || jsonb_build_object('antre', (s->'antre') - 0);
  if jsonb_array_length(s->'antre') > 0 then return s || jsonb_build_object('giliran', s->'antre'->0); end if;
  select (m->>'p')::int into w from jsonb_array_elements(s->'meja') with ordinality u(m, o) where (m->>'p')::int >= 0 order by mk__cg_tinggi((m->>'c')::int) desc, o limit 1;
  w := coalesce(w, (s->>'awal')::int);
  for x in select (m->>'c')::int c, o - 1 i from jsonb_array_elements(s->'meja') with ordinality u(m, o) order by o loop
    if cardinality(l) > 0 then
      q := l[x.i % cardinality(l) + 1]; g := g || jsonb_build_object('p', q, 'c', x.c); s := jsonb_set(s, array['tangan', q::text], (s->'tangan'->q) || to_jsonb(x.c));
    else s := s || jsonb_build_object('buang', (s->'buang') || to_jsonb(x.c)); end if;
  end loop;
  s := mk__cg_putaran(s || jsonb_build_object('putaran', (s->>'putaran')::int + 1, 'e', (s->'e') || jsonb_build_object('w', w, 'g', g)), (mk__cg_dari(s, w))[1]);
  return case when (s->>'putaran')::int >= 60 then mk__cg_tutup(s || '{"batas": true}') else s end;   -- batas aman
end $$;
-- Satu langkah yang sudah lolos mk__cg_sah. Nyangkul yang berhasil langsung mengeluarkan kartu dapatannya (hanya itu yang boleh keluar), jadi satu kejadian.
-- e = { p, a: jumlah kartu dicangkul, c: kartu yang keluar, h: tangannya habis, w: pemenang putaran, g: kartu yang dipungut }. Isi kartu yang dicangkul tidak ikut.
create or replace function public.mk__cg_jalan(s jsonb, p integer, c integer) returns jsonb
language plpgsql immutable set search_path = public as $$
declare t integer[] := mk__tangan(s, p); d integer[]; n integer := 0; gb integer := s->'gambar'; habis boolean;
begin
  if c is null then
    d := mk__arr(s->'tumpuk');
    while cardinality(d) > 0 and c is null loop
      n := n + 1; t := t || d[cardinality(d)]; if d[cardinality(d)] / 13 = gb then c := d[cardinality(d)]; end if; d := d[1 : cardinality(d) - 1];
    end loop;
    s := s || jsonb_build_object('tumpuk', to_jsonb(d));
  end if;
  habis := c is not null and cardinality(t) = 1;
  s := s || jsonb_build_object('e', jsonb_strip_nulls(jsonb_build_object('p', p, 'a', nullif(n, 0), 'c', c, 'h', nullif(habis, false))));
  if c is null then return mk__cg_maju(jsonb_set(s, array['tangan', p::text], to_jsonb(t)) || jsonb_build_object('lewat', (s->'lewat') || to_jsonb(p))); end if;
  s := jsonb_set(s, array['tangan', p::text], to_jsonb(array_remove(t, c))) || jsonb_build_object('meja', (s->'meja') || jsonb_build_object('p', p, 'c', c), 'gambar', case when gb < 0 then c / 13 else gb end);
  if habis then
    s := s || jsonb_build_object('selesai', (s->'selesai') || to_jsonb(p));
    if (s->>'n')::int - jsonb_array_length(s->'selesai') = 1 then return mk__cg_tutup(s); end if;
  end if;
  return mk__cg_maju(s);
end $$;
-- Komputer: sama dengan pikir(v, "sedang"). Memulai dari gambar terbanyak, kartu terendahnya; mengikuti dengan yang menang, kalau tidak bisa buang yang terendah.
create or replace function public.mk__cg_pikir(s jsonb, p integer) returns integer
language plpgsql immutable set search_path = public as $$
declare b integer[] := mk__cg_cocok(s, p); atas integer; h integer; akhir boolean := jsonb_array_length(s->'antre') = 1;
begin
  if jsonb_array_length(s->'meja') = 0 then
    select c into h from unnest(b) with ordinality u(c, o) order by (select count(*) from unnest(b) x where x / 13 = c / 13) desc, mk__cg_tinggi(c), o limit 1;
    return h;
  end if;
  select coalesce(max(mk__cg_tinggi((m->>'c')::int)), -1) into atas from jsonb_array_elements(s->'meja') m where (m->>'p')::int >= 0;
  select c into h from unnest(b) c order by mk__cg_tinggi(c) > atas desc, case when mk__cg_tinggi(c) > atas and not akhir then -mk__cg_tinggi(c) else mk__cg_tinggi(c) end limit 1;
  return h;
end $$;

-- ---------- Pintu ke aturan tiap game ----------
create or replace function public.mk__sah(p_game text, s jsonb, p integer, c integer, sisi integer) returns text
language sql immutable set search_path = public as $$ select case p_game when 'gaple' then mk__gp_sah(s, p, c, sisi) else mk__cg_sah(s, p, c) end $$;
create or replace function public.mk__jalan(p_game text, s jsonb, p integer, c integer, sisi integer) returns jsonb
language sql immutable set search_path = public as $$ select case p_game when 'gaple' then mk__gp_jalan(s, p, c, sisi) else mk__cg_jalan(s, p, c) end $$;
create or replace function public.mk__pikir(p_game text, s jsonb, p integer) returns integer[]
language sql immutable set search_path = public as $$ select case p_game when 'gaple' then mk__gp_pikir(s, p) else array[mk__cg_pikir(s, p), 1] end $$;

-- =====================================================================
-- BAGIAN 2: RUANG
-- =====================================================================
create or replace function public.mk__member() returns uuid
language plpgsql stable set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null or not exists (select 1 from kk_members where user_id = me) then raise exception 'Masuk sebagai member dulu'; end if;
  if exists (select 1 from mj_blocks where member_id = me) then raise exception 'Akses game untuk akun ini dihentikan. Hubungi toko.'; end if;
  return me;
end $$;
create or replace function public.mk__bump(p_room uuid) returns void
language sql set search_path = public as $$ update mk_rooms set versi = versi + 1, updated_at = now() where id = p_room $$;
-- Kursi yang dijalankan server: komputer, atau orang yang dua kali berturut diam.
create or replace function public.mk__otomatis(p_room uuid, p_seat integer) returns boolean
language sql stable set search_path = public as $$ select member_id is null or diam > 1 from mk_seats where room_id = p_room and seat = p_seat $$;

-- Simpan keadaan baru, catat kejadiannya, tentukan batas waktunya. Tidak punya pilihan (harus lewat atau nyangkul) = cukup 5 detik, lalu server yang menekan.
create or replace function public.mk__simpan(p_room uuid, p_game text, s jsonb, p_ke integer, p_no integer, p_catatan jsonb) returns void
language plpgsql set search_path = public as $$
declare e jsonb := s->'e'; x integer := s->'giliran'; t numeric;
begin
  s := s - 'e';
  if e is not null then
    p_catatan := p_catatan || (e || jsonb_build_object('n', p_no));
    if jsonb_array_length(p_catatan) > 12 then p_catatan := p_catatan - 0; end if;
  end if;
  if not (s->>'tamat')::boolean then
    t := case when x < 0 then 12   -- Gaple: titik ronde dibaca dulu, lalu server membagi ronde berikutnya
      else case when mk__otomatis(p_room, x) then 1.3 when mk__sah(p_game, s, x, null, null) is null then 5 else 30 end end
      -- memberi waktu gerak di layar: balok dibagikan, kartu dicangkul satu per satu, kartu meja disapu ke pemenang
      + case when e is null or e ? 'r' then 2 else 0 end + case when e ? 'a' then .8 + least((e->>'a')::int, 12) * .25 else 0 end + case when e ? 'w' then 1.6 else 0 end;
  end if;
  insert into mk_hands(room_id, ke, no, s, catatan, batas) values (p_room, p_ke, p_no, s, p_catatan, now() + make_interval(secs => t::float8))
    on conflict (room_id) do update set ke = excluded.ke, no = excluded.no, s = excluded.s, catatan = excluded.catatan, batas = excluded.batas;
  if (s->>'tamat')::boolean then update mk_rooms set status = 'selesai' where id = p_room; end if;
  perform mk__bump(p_room);
end $$;
create or replace function public.mk__kocok(p_room uuid) returns void
language plpgsql set search_path = public as $$
declare r mk_rooms; h mk_hands;
begin
  select * into r from mk_rooms where id = p_room; select * into h from mk_hands where room_id = p_room;
  update mk_rooms set status = 'main' where id = p_room;
  update mk_seats set diam = 0 where room_id = p_room;
  perform mk__simpan(p_room, r.game, case r.game when 'gaple' then mk__gp_bagi(r.orang, r.satu) else mk__cg_bagi(r.orang) end,
    coalesce(h.ke, 0) + 1, coalesce(h.no, 0) + 1, '[]');   -- nomor tidak pernah mundur: ketukan dari permainan sebelumnya tetap basi
end $$;
-- Satu langkah server bila batas waktu lewat. Dipanggil dengan baris ruang terkunci. true = meja berubah.
create or replace function public.mk__maju(p_room uuid) returns boolean
language plpgsql set search_path = public as $$
declare h mk_hands; g text; x integer; k integer[]; i integer := 0;
begin
  select * into h from mk_hands where room_id = p_room;
  if not found or h.batas is null or h.batas > now() then return false; end if;
  select game into g from mk_rooms where id = p_room;
  if h.s->'hasil' <> 'null' then h.s := mk__gp_lanjut(h.s);
  else
    x := h.s->'giliran'; k := mk__pikir(g, h.s, x);
    if k[1] is not null and not mk__otomatis(p_room, x) then update mk_seats set diam = diam + 1 where room_id = p_room and seat = x; end if;
    h.s := mk__jalan(g, h.s, x, k[1], k[2]);
    -- Cangkulan: semua orang sudah habis kartunya = sisa komputer diselesaikan sekarang juga, tidak ada yang perlu menunggu.
    while g = 'cangkulan' and not (h.s->>'tamat')::boolean and i < 1000 and not exists (select 1 from mk_seats where room_id = p_room and member_id is not null and mk__cg_aktif(h.s, seat)) loop
      x := h.s->'giliran'; h.s := mk__cg_jalan(h.s, x, mk__cg_pikir(h.s, x)); h.no := h.no + 1; i := i + 1;   -- nomornya melompat, jadi HP langsung ke hasil akhir
    end loop;
  end if;
  perform mk__simpan(p_room, g, h.s, h.ke, h.no + 1, h.catatan);
  return true;
end $$;

-- Tampilan satu pemain. SATU-SATUNYA tempat keadaan permainan keluar dari server. Isinya didaftar satu per satu: tangan lawan, tumpukan, dan balok
-- yang disisihkan hanya jumlahnya. Tangan semua orang baru dikirim saat ronde Gaple selesai, karena titiknya dihitung di depan semua.
create or replace function public.mk__view(p_room uuid, p_me uuid) returns jsonb
language plpgsql stable set search_path = public as $$
declare r mk_rooms; h mk_hands; me smallint; m jsonb;
begin
  select seat into me from mk_seats where room_id = p_room and member_id = p_me;
  if me is null then return jsonb_build_object('ruang', jsonb_build_object('status', 'batal')); end if;
  select * into r from mk_rooms where id = p_room;
  if r.status <> 'lobi' then select * into h from mk_hands where room_id = p_room; end if;
  if h.room_id is not null then
    m := jsonb_build_object('ke', h.ke, 'no', h.no, 'catatan', h.catatan, 'giliran', h.s->'giliran', 'tamat', h.s->'tamat', 'sisa_ms', case when h.batas is not null then greatest(0, round(extract(epoch from h.batas - now()) * 1000)) end)
      || case r.game when 'gaple' then jsonb_build_object('batas', h.s->'batas', 'ronde', h.s->'ronde', 'skor', h.s->'skor', 'juara', h.s->'juara', 'rantai', h.s->'rantai', 'pertama', h.s->'pertama', 'ujung', h.s->'ujung',
          'wajib', h.s->'wajib', 'pembuka', h.s->'pembuka', 'kosong', h.s->'kosong', 'hasil', h.s->'hasil', 'keluar', jsonb_array_length(h.s->'keluar'), 'terbuka', case when h.s->'hasil' <> 'null' then h.s->'tangan' end)
        else jsonb_build_object('meja', h.s->'meja', 'gambar', h.s->'gambar', 'awal', h.s->'awal', 'antre', h.s->'antre', 'lewat', h.s->'lewat', 'selesai', h.s->'selesai', 'putaran', h.s->'putaran', 'batas', h.s ? 'batas',
          'buang', h.s->'buang', 'sisa', jsonb_array_length(h.s->'tumpuk')) end;
  end if;
  return jsonb_build_object(
    'ruang', jsonb_build_object('id', r.id, 'kode', r.kode, 'game', r.game, 'status', r.status, 'orang', r.orang, 'satu', r.satu, 'versi', r.versi, 'tuan', r.host = p_me),
    'aku', me,
    'kursi', (select jsonb_agg(jsonb_build_object('kursi', s.seat, 'nama', case when s.member_id is null then (array['Teko','Cangkir','Lampion','Kendi'])[s.seat + 1] else coalesce(nullif(trim(k.nickname), ''), 'Member') end,
        'aku', s.seat = me, 'tuan', coalesce(s.member_id = r.host, false), 'komputer', s.member_id is null, 'otomatis', s.member_id is not null and s.diam > 1,
        'jumlah', case when h.room_id is not null then jsonb_array_length(h.s->'tangan'->s.seat) end,
        'reaksi', case when s.reaksi_at > now() - interval '8 seconds' then jsonb_build_object('nomor', s.reaksi, 'id', floor(extract(epoch from s.reaksi_at) * 1000)) end) order by s.seat)
      from mk_seats s left join kk_members k on k.user_id = s.member_id where s.room_id = p_room),
    'meja', m,
    'tangan', case when h.room_id is not null then h.s->'tangan'->me end);
end $$;

-- Lepaskan kursi. Dipanggil dengan baris ruang terkunci. Orang terakhir pergi = ruang dihapus; tuan rumah pergi = perannya pindah.
create or replace function public.mk__lepas(p_room uuid, p_me uuid) returns void
language plpgsql set search_path = public as $$
declare v_kursi smallint; baru uuid;
begin
  if (select status from mk_rooms where id = p_room) = 'main' then
    update mk_seats set member_id = null, diam = 0, reaksi_at = null where room_id = p_room and member_id = p_me returning seat into v_kursi;
    update mk_hands h set batas = least(batas, now() + interval '1.3 seconds') where room_id = p_room and (h.s->>'giliran')::int = v_kursi;
  else delete from mk_seats where room_id = p_room and member_id = p_me returning seat into v_kursi; end if;
  if v_kursi is null then return; end if;
  select member_id into baru from mk_seats where room_id = p_room and member_id is not null order by seat limit 1;
  if baru is null then delete from mk_rooms where id = p_room; return; end if;
  update mk_rooms set host = baru where id = p_room and host = p_me;
  perform mk__bump(p_room);
end $$;
-- Sebelum buat atau masuk ruang lain: kursi di lobi atau permainan yang sudah tamat dilepas sendiri, permainan yang masih jalan ditolak.
create or replace function public.mk__pindah(p_me uuid) returns void
language plpgsql set search_path = public as $$
declare r mk_rooms;
begin
  perform 1 from kk_members where user_id = p_me for no key update;   -- satu orang tidak bisa duduk di dua ruang lewat dua ketukan bersamaan
  for r in select x.* from mk_rooms x join mk_seats s on s.room_id = x.id where s.member_id = p_me for update of x loop
    if r.status = 'main' and r.updated_at > now() - interval '2 hours' then raise exception 'Kamu masih main % di ruang %. Kembali ke sana atau keluar dulu.', initcap(r.game), r.kode; end if;
    perform mk__lepas(r.id, p_me);
  end loop;
end $$;

-- =====================================================================
-- BAGIAN 3: FUNGSI MEMBER. Pelaku selalu dari auth.uid(), tidak pernah dari kiriman HP.
-- =====================================================================
create or replace function public.mk_me(p_game text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := mk__member();
begin
  return jsonb_build_object('ruang', (select jsonb_build_object('id', r.id, 'kode', r.kode, 'status', r.status) from mk_seats s join mk_rooms r on r.id = s.room_id
    where s.member_id = me and r.game = p_game and r.updated_at > now() - interval '2 hours' order by r.updated_at desc limit 1));
end $$;

create or replace function public.mk_ruang_buat(p_game text, p_orang integer, p_satu boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := mk__member(); rid uuid; b bytea; c text;
begin
  if p_game is null or p_game not in ('gaple', 'cangkulan') then raise exception 'Game ini belum bisa main online'; end if;
  if p_orang is null or p_orang not between 2 and 4 then raise exception 'Pilih 2 sampai 4 kursi'; end if;
  perform mk__pindah(me);
  -- Ruang tanpa gerak 2 jam dibuang di sini (tanpa jadwal); yang sedang dipegang orang lain dilewati.
  delete from mk_rooms where id in (select id from mk_rooms where updated_at < now() - interval '2 hours' limit 200 for update skip locked);
  for i in 1 .. 20 loop
    b := uuid_send(gen_random_uuid());   -- 5 bita pertama uuid acak penuh; 32 huruf, jadi pembagiannya rata
    select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', get_byte(b, x) % 32 + 1, 1), '') into c from generate_series(0, 4) x;
    insert into mk_rooms(kode, game, host, orang, satu) values (c, p_game, me, p_orang, p_game = 'gaple' and coalesce(p_satu, false)) on conflict (kode) do nothing returning id into rid;
    exit when rid is not null;
  end loop;
  if rid is null then raise exception 'Coba lagi'; end if;
  insert into mk_seats(room_id, seat, member_id) values (rid, 0, me);
  return mk__view(rid, me);
end $$;

create or replace function public.mk_ruang_masuk(p_game text, p_kode text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := mk__member(); r mk_rooms; s smallint; v text := upper(regexp_replace(left(coalesce(p_kode, ''), 40), '\s', '', 'g'));
begin
  select * into r from mk_rooms where kode = v;
  if r.game <> p_game and r.updated_at > now() - interval '2 hours' then raise exception 'Kode itu untuk game %. Buka % dulu, lalu masukkan kodenya di sana.', initcap(r.game), initcap(r.game); end if;
  if exists (select 1 from mk_seats where room_id = r.id and member_id = me) then return mk__view(r.id, me); end if;
  perform mk__pindah(me);
  select * into r from mk_rooms where kode = v and game = p_game for update;
  if not found or r.updated_at < now() - interval '2 hours' then raise exception 'Ruang tidak ditemukan. Periksa lagi kodenya.'; end if;
  if r.status <> 'lobi' then raise exception 'Permainan di ruang ini sudah mulai. Tunggu sampai selesai, lalu minta diajak lagi.'; end if;
  select min(x) into s from generate_series(0, r.orang - 1) x where x not in (select seat from mk_seats where room_id = r.id);
  if s is null then   -- penuh: teman menggantikan satu komputer
    delete from mk_seats where room_id = r.id and seat = (select max(seat) from mk_seats where room_id = r.id and member_id is null) returning seat into s;
  end if;
  if s is null then raise exception 'Ruang ini sudah penuh.'; end if;
  insert into mk_seats(room_id, seat, member_id) values (r.id, s, me);
  perform mk__bump(r.id);
  return mk__view(r.id, me);
end $$;

create or replace function public.mk_ruang_keluar(p_ruang uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := mk__member();
begin
  perform 1 from mk_rooms where id = p_ruang for update;
  perform mk__lepas(p_ruang, me);
end $$;

create or replace function public.mk_ruang_komputer(p_ruang uuid, p_tambah boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := mk__member(); r mk_rooms; s smallint;
begin
  if p_tambah is null then raise exception 'Pilih tambah atau lepas komputer'; end if;
  select * into r from mk_rooms where id = p_ruang for update;
  if not found or r.host <> me then raise exception 'Hanya tuan rumah yang bisa mengatur komputer'; end if;
  if r.status <> 'lobi' then raise exception 'Komputer hanya bisa diatur sebelum main'; end if;
  if p_tambah then
    select min(x) into s from generate_series(0, r.orang - 1) x where x not in (select seat from mk_seats where room_id = r.id);
    if s is null then raise exception 'Ruang ini sudah penuh.'; end if;
    insert into mk_seats(room_id, seat) values (r.id, s);
  else
    delete from mk_seats where room_id = r.id and seat = (select max(seat) from mk_seats where room_id = r.id and member_id is null);
  end if;
  perform mk__bump(r.id);
  return mk__view(r.id, me);
end $$;

create or replace function public.mk_ruang_mulai(p_ruang uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := mk__member(); r mk_rooms;
begin
  select * into r from mk_rooms where id = p_ruang for update;
  if not found or r.host <> me then raise exception 'Hanya tuan rumah yang bisa memulai'; end if;
  if r.status <> 'lobi' then raise exception 'Permainan sudah mulai'; end if;
  if (select count(*) from mk_seats where room_id = r.id) < r.orang then raise exception 'Kursi belum penuh. Tunggu teman atau isi dengan komputer.'; end if;
  perform mk__kocok(r.id);
  return mk__view(r.id, me);
end $$;

-- Main lagi di ruang yang sama. Tuan rumah kapan saja; orang lain kalau tuan rumahnya 45 detik tidak menekan. Kursi ada yang kosong = kembali ke lobi.
create or replace function public.mk_lagi(p_ruang uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := mk__member(); r mk_rooms;
begin
  select * into r from mk_rooms where id = p_ruang for update;
  if r.status = 'selesai' and exists (select 1 from mk_seats where room_id = r.id and member_id = me) then
    if r.host <> me and r.updated_at > now() - interval '45 seconds' then raise exception 'Tunggu tuan rumah mengocok lagi'; end if;
    if (select count(*) from mk_seats where room_id = r.id) = r.orang then perform mk__kocok(r.id);
    else update mk_rooms set status = 'lobi' where id = r.id; perform mk__bump(r.id); end if;
  end if;
  return mk__view(p_ruang, me);
end $$;

-- Tanya keadaan. Versi sama = {"sama": true}. Panggilan ini juga yang memajukan komputer dan pemain yang kehabisan waktu (tanpa jadwal server).
create or replace function public.mk_keadaan(p_ruang uuid, p_versi bigint default 0) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := mk__member();
begin
  if not exists (select 1 from mk_seats where room_id = p_ruang and member_id = me) then return mk__view(p_ruang, me); end if;
  if exists (select 1 from mk_hands where room_id = p_ruang and batas <= now()) then
    perform 1 from mk_rooms where id = p_ruang for update;
    perform mk__maju(p_ruang);
  end if;
  if exists (select 1 from mk_rooms where id = p_ruang and versi = p_versi) then return '{"sama": true}'; end if;
  return mk__view(p_ruang, me);
end $$;

-- Satu ketukan pemain. p_versi = meja.no yang dilihat HP; p_kartu kosong = lewat (Gaple) atau nyangkul (Cangkulan); p_sisi = ujung rangkaian Gaple.
-- Ditolak = tampilan terbaru + "alasan" atau "basi".
create or replace function public.mk_main(p_ruang uuid, p_versi bigint, p_kartu integer default null, p_sisi integer default 1) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := mk__member(); r mk_rooms; h mk_hands; s smallint; a text;
begin
  select * into r from mk_rooms where id = p_ruang for update;
  select seat into s from mk_seats where room_id = r.id and member_id = me;
  if s is null then return mk__view(p_ruang, me); end if;
  if r.status <> 'main' then return mk__view(p_ruang, me) || '{"alasan": "selesai"}'; end if;
  if mk__maju(r.id) then return mk__view(r.id, me) || '{"basi": true}'; end if;
  select * into h from mk_hands where room_id = r.id;
  if p_versi is distinct from h.no then return mk__view(r.id, me) || '{"basi": true}'; end if;
  a := mk__sah(r.game, h.s, s, p_kartu, p_sisi);
  if a is not null then return mk__view(r.id, me) || jsonb_build_object('alasan', a); end if;
  update mk_seats set diam = 0 where room_id = r.id and seat = s and diam > 0;
  perform mk__simpan(r.id, r.game, mk__jalan(r.game, h.s, s, p_kartu, p_sisi), h.ke, h.no + 1, h.catatan);
  return mk__view(r.id, me);
end $$;

-- Pemain yang sempat dijalankan komputer menekan "Aku kembali".
create or replace function public.mk_hadir(p_ruang uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := mk__member(); v smallint;
begin
  perform 1 from mk_rooms where id = p_ruang for update;
  update mk_seats set diam = 0 where room_id = p_ruang and member_id = me and diam > 1 returning seat into v;
  if v is not null then
    update mk_hands set batas = now() + interval '30 seconds' where room_id = p_ruang and (s->>'giliran')::int = v;
    perform mk__bump(p_ruang);
  end if;
  return mk__view(p_ruang, me);
end $$;

-- Empat reaksi tetap (nomor 0..3, kalimatnya ada di layar). Jeda 3 detik. true = terkirim.
create or replace function public.mk_reaksi(p_ruang uuid, p_nomor integer) returns boolean
language plpgsql security definer set search_path = public as $$
declare me uuid := mk__member();
begin
  if p_nomor is null or p_nomor not between 0 and 3 then return false; end if;
  perform 1 from mk_rooms where id = p_ruang for update;
  update mk_seats set reaksi = p_nomor, reaksi_at = now() where room_id = p_ruang and member_id = me and (reaksi_at is null or reaksi_at < now() - interval '3 seconds');
  if not found then return false; end if;
  update mk_rooms set versi = versi + 1 where id = p_ruang;   -- updated_at sengaja tetap: mengobrol tidak menunda "Main lagi"
  return true;
end $$;

-- ---------- Hak akses ----------
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig, p.proname like 'mk\_\_%' dalam from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'mk\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    if not f.dalam then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
revoke all on table public.mk_rooms, public.mk_seats, public.mk_hands from public, anon, authenticated;
commit;
