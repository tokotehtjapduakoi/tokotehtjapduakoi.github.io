-- Menaikkan main online Warna Kedai yang sudah live ke versi dua mode (Santai dan Lengkap). Boleh dijalankan ulang.
-- Isinya potongan online.sql yang berubah, disalin apa adanya; hasilnya sama dengan memasang online.sql penuh (dijaga _uji/test_warna_kedai_mode.mjs).
-- Aman saat ada yang main: ruang lama menjadi 'lengkap' dan permainannya diteruskan. Pasang SEBELUM halaman baru naik; halaman lama tetap jalan.
-- Kembali ke versi lama: pasang ulang versi online.sql sebelum ini sesudah batal-online.sql (ruang yang sedang main hilang).
begin;
set local lock_timeout = '5s';

-- Mode dipilih tuan rumah saat membuat ruang dan tidak berubah. Dipasang lewat alter supaya ruang lama ikut mendapat nilai bawaannya.
alter table public.wk_rooms add column if not exists mode text not null default 'lengkap' check (mode in ('lengkap','santai'));
alter table public.wk_hands add column if not exists arah smallint not null default 1;   -- 1 = ke kursi berikutnya, -1 = sebaliknya (hanya Santai)

-- =====================================================================
-- BAGIAN 1: ATURAN KARTU
-- =====================================================================
-- Rasa 0..3, tanpa rasa -1. Kunci kartu: 1..9 angka, 10 Traktir, 11 Es Tumpah (+2), 12 Tukar Meja, 13 Racikan Koki, dan hanya Santai: 14 Hujan Es (+4), 15 Antre Dulu, 16 Aduk Balik.
-- Mode permainan dikenali dari panjang letak: 128 = Lengkap (termasuk ruang dari versi sebelum ada mode), 168 = Santai.
create or replace function public.wk__santai(h wk_hands) returns boolean
language sql immutable set search_path = public as $$ select cardinality(h.letak) > 128 $$;

create or replace function public.wk__r(c integer) returns integer
language sql immutable set search_path = public as $$ select case when c < 72 then c / 18 when c < 120 then (c - 72) / 12 when c > 135 then (c - 136) / 4 % 4 else -1 end $$;

create or replace function public.wk__k(c integer) returns integer
language sql immutable set search_path = public as $$ select case when c < 72 then c % 18 / 2 + 1 when c < 120 then 10 + (c - 72) % 12 / 4 when c < 128 then 13 when c < 136 then 14 when c < 152 then 15 else 16 end $$;

create or replace function public.wk__mulai(p_letak integer[], p_tumpukan integer[], p_atas integer, p_n integer, p_giliran integer) returns wk_hands
language plpgsql immutable set search_path = public as $$
declare h wk_hands;
begin
  h.letak := p_letak; h.tumpukan := p_tumpukan; h.atas := p_atas; h.rasa := wk__r(p_atas); h.n := p_n; h.giliran := p_giliran;
  h.ke := 1; h.no := 1; h.putar := 1; h.arah := 1; h.tumpah := 0; h.siap := false; h.tamat := false; h.langkah := 0; h.kocok := 0; h.dapat := '{}'; h.catatan := '[]';
  return h;
end $$;

-- Lengkap: 100 kartu = 72 angka, 2 dari tiap kartu aksi per rasa, 4 Racikan Koki; 12 kartu per orang.
-- Santai: 104 kartu = 72 angka, 2 Es Tumpah, 2 Antre Dulu, 2 Aduk Balik per rasa, 4 Racikan Koki, 4 Hujan Es; 7 kartu per orang. Pembuka = kartu angka teratas.
drop function if exists public.wk__bagi(integer);
create or replace function public.wk__bagi(p_n integer, p_mode text default 'lengkap') returns wk_hands
language plpgsql volatile set search_path = public as $$
declare d integer[]; l integer[]; a integer; i integer; m integer := case p_mode when 'santai' then 7 else 12 end;
begin
  if p_mode = 'santai' then
    l := array_fill(-1, array[168]);
    d := wk__acak(array(select c from generate_series(0, 167) c where c < 72 or wk__k(c) = 11 and c % 4 < 2 or c between 120 and 123 or c between 128 and 131 or c > 135 and c % 4 < 2));
  else
    l := array_fill(-1, array[128]);
    d := wk__acak(array(select c from generate_series(0, 127) c where c < 72 or c > 119 and c < 124 or c between 72 and 119 and c % 4 < 2));
  end if;
  for i in 1 .. cardinality(d) loop l[d[i] + 1] := case when i <= p_n * m then (i - 1) / m else 4 end; end loop;
  d := d[p_n * m + 1 : cardinality(d)];
  select x into a from unnest(d) with ordinality u(x, o) where wk__k(x) < 10 order by o desc limit 1;
  l[a + 1] := 5;
  return wk__mulai(l, array_remove(d, a), a, p_n, (wk__acak(array(select generate_series(0, p_n - 1))))[1]);
end $$;

-- Boleh keluar dari tangan t? Kosong = boleh, selain itu kode alasan yang sama dengan periksa() di inti.js.
create or replace function public.wk__periksa(h wk_hands, t integer[], kk integer[]) returns text
language plpgsql immutable set search_path = public as $$
declare k integer; c integer; cocok boolean := false;
begin
  if coalesce(cardinality(kk), 0) = 0 then return 'kosong'; end if;
  foreach c in array kk loop if c is null or c <> all(t) then return 'milik'; end if; end loop;
  if cardinality(kk) > 1 and (select count(distinct x) from unnest(kk) x) < cardinality(kk) then return 'milik'; end if;
  k := wk__k(kk[1]);
  foreach c in array kk loop
    if cardinality(kk) > 1 and (wk__santai(h) or k > 9 or wk__k(c) <> k) then return 'ganda'; end if;
    cocok := cocok or case when h.tumpah > 0 then k = 14 or k = 11 and wk__k(h.atas) <> 14 else k in (13, 14) or wk__r(c) = h.rasa or k = wk__k(h.atas) end;
  end loop;
  if h.diambil <> all(kk) then return 'diambil'; end if;
  if not cocok then return case when h.tumpah > 0 then 'es' else 'beda' end; end if;
  if k = 12 and cardinality(t) = 1 then return 'tukar-akhir'; end if;
  if k = 10 and cardinality(t) = 2 then return 'traktir-akhir'; end if;
  return null;
end $$;

create or replace function public.wk__sah(h wk_hands, p integer, p_jenis text, kk integer[], p_sasaran integer, p_beri integer, p_rasa integer) returns text
language plpgsql immutable set search_path = public as $$
declare t integer[]; a text; k integer;
begin
  if h.tamat then return 'tamat'; end if;
  if h.giliran is distinct from p then return 'giliran'; end if;
  if p_jenis = 'ambil' then return case when h.diambil is not null then 'sudah' end; end if;
  if p_jenis = 'lewat' then return case when h.diambil is null then 'lewat' end; end if;
  t := wk__tangan(h, p); a := wk__periksa(h, t, kk);
  if a is not null then return a; end if;
  if cardinality(t) = cardinality(kk) then return null; end if;   -- kartu terakhir tidak perlu pilihan
  k := wk__k(kk[1]);
  if k in (10, 12) and (p_sasaran is null or p_sasaran < 0 or p_sasaran >= h.n or p_sasaran = p) then return 'sasaran'; end if;
  if k = 10 and (p_beri is null or p_beri <> all(t) or p_beri = any(kk)) then return 'beri'; end if;
  if k in (13, 14) and (p_rasa is null or p_rasa not between 0 and 3) then return 'rasa'; end if;
  return null;
end $$;

-- Urutan akhir: pemenang, lalu nilai kartu sisa terkecil. Dikirim hanya sesudah tamat.
create or replace function public.wk__akhir(h wk_hands) returns jsonb
language sql immutable set search_path = public as $$
  select jsonb_agg(jsonb_build_object('kursi', q, 'nilai', v, 'sisa', m) order by q is distinct from h.pemenang, v, m, q)
  from (select q, count(c) m, coalesce(sum(case when c is null then 0 when wk__k(c) < 10 then wk__k(c) when wk__k(c) in (13, 14) then 15 else 10 end), 0) v
        from generate_series(0, h.n - 1) q left join lateral unnest(wk__tangan(h, q)) c on true group by q) z $$;

create or replace function public.wk__akhiri(h wk_hands, p integer) returns wk_hands
language plpgsql immutable set search_path = public as $$
begin
  if h.lupa <> p then h.lupa := null; end if;   -- satu giliran penuh lewat tanpa ketahuan
  h.giliran := (p + h.arah + h.n) % h.n; h.diambil := null; h.siap := false;
  if h.langkah >= 1500 then h.tamat := true; h.pemenang := (wk__akhir(h) -> 0 ->> 'kursi')::int; end if;
  return h;
end $$;

-- Tiap kejadian membawa keadaan terbuka sesudahnya, supaya layar bisa memutar beberapa kejadian berurutan.
create or replace function public.wk__catat(h wk_hands, e jsonb) returns wk_hands
language plpgsql immutable set search_path = public as $$
begin
  h.no := h.no + 1;
  h.catatan := h.catatan || jsonb_build_array(jsonb_strip_nulls(e) || jsonb_build_object('n', h.no, 'a', h.atas, 'w', h.rasa, 't', h.tumpah, 'g', h.giliran, 'jml', wk__jumlah(h)) || case when wk__santai(h) then jsonb_build_object('h', h.arah) else '{}' end);
  if jsonb_array_length(h.catatan) > 8 then h.catatan := h.catatan - 0; end if;
  return h;
end $$;

-- Satu langkah yang sudah lolos wk__sah.
create or replace function public.wk__jalan(h wk_hands, p integer, p_jenis text, kk integer[], p_sasaran integer, p_beri integer, p_rasa integer) returns wk_hands
language plpgsql volatile set search_path = public as $$
declare k integer := wk__k(kk[1]); c integer; es integer := h.tumpah; aman boolean := h.siap; lama integer := h.kocok; sisa boolean;
begin
  h.langkah := h.langkah + 1; h.putar := h.putar + 1;
  if p_jenis = 'lewat' then return wk__catat(wk__akhiri(h, p), jsonb_build_object('p', p, 'j', 'l')); end if;
  if p_jenis = 'ambil' then
    h := wk__tarik(h, p, greatest(es, 1)); h.tumpah := 0; h.siap := false;
    if h.lupa = p and (wk__jumlah(h))[p + 1] <> 1 then h.lupa := null; end if;   -- berdua di Santai: yang lupa bisa langsung jalan lagi
    if es = 0 and cardinality(h.dapat) > 0 and wk__periksa(h, wk__tangan(h, p), h.dapat) is null then h.diambil := h.dapat[1];
    elsif es = 0 or wk__santai(h) then h := wk__akhiri(h, p); end if;   -- Lengkap: sesudah ketumpahan es gilirannya masih lanjut; Santai: lewat
    return wk__catat(h, jsonb_build_object('p', p, 'j', 'a', 'q', cardinality(h.dapat), 'd', h.dapat, 'u', nullif(h.kocok > lama, false)));
  end if;
  foreach c in array kk loop h.letak[c + 1] := 5; end loop;
  h.atas := c; sisa := p = any(h.letak);
  if wk__r(c) >= 0 then h.rasa := wk__r(c); end if;
  if not sisa then
    h.tamat := true; h.pemenang := p; h.lupa := null; h.tumpah := 0;
    return wk__catat(h, jsonb_build_object('p', p, 'j', 'm', 'k', kk));
  end if;
  if k = 11 then h.tumpah := h.tumpah + 2;
  elsif k = 13 then h.rasa := p_rasa;
  elsif k = 14 then h.rasa := p_rasa; h.tumpah := h.tumpah + 4;
  elsif k = 16 then h.arah := -h.arah;
  elsif k = 10 then h.letak[p_beri + 1] := p_sasaran;
  elsif k = 12 then h.letak := array(select case x when p then p_sasaran when p_sasaran then p else x end from unnest(h.letak) with ordinality u(x, i) order by i); end if;
  if (wk__jumlah(h))[h.lupa + 1] <> 1 then h.lupa := null; end if;   -- yang lupa ditraktir atau tangannya ditukar
  h := wk__akhiri(h, p);
  if k = 15 or k = 16 and h.n = 2 then h.giliran := (h.giliran + h.arah + h.n) % h.n; end if;   -- berdua: Aduk Balik = Antre Dulu
  if not aman and not h.tamat and (wk__jumlah(h))[p + 1] = 1 then h.lupa := p; end if;
  return wk__catat(h, jsonb_build_object('p', p, 'j', 'm', 'k', kk, 's', case when k in (10, 12) then p_sasaran end, 'b', case when k = 10 then p_beri end));
end $$;

-- Arti bel bagi kursi p saat ini: aman (menyelamatkan diri), tegur (memergoki), siap (dipencet lebih dulu), kosong = belum ada gunanya.
create or replace function public.wk__jenis_bel(h wk_hands, p integer) returns text
language plpgsql immutable set search_path = public as $$
declare t integer[]; m integer; j integer[];
begin
  if h.tamat then return null; end if;
  if h.lupa is not null then return case when h.lupa = p then 'aman' else 'tegur' end; end if;
  if h.giliran <> p or h.siap then return null; end if;
  t := wk__tangan(h, p); m := cardinality(t); j := wk__jumlah(h);
  if exists (select 1 from unnest(t) c where wk__periksa(h, t, array[c]) is null and case wk__k(c)
      when 12 then exists (select 1 from unnest(j) with ordinality u(x, i) where x = 1 and i <> p + 1) when 10 then m = 3
      else case when wk__santai(h) or wk__k(c) > 9 then m = 2 else m > 1 and m - 1 <= (select count(*) from unnest(t) x where wk__k(x) = wk__k(c)) end end) then return 'siap'; end if;
  return null;
end $$;

-- ---------- Komputer: sama dengan pikir(v, "sedang") di inti.js. Hanya membaca tangannya sendiri dan jumlah kartu lawan. ----------
create or replace function public.wk__berat(t integer[]) returns double precision
language sql immutable set search_path = public as $$
  select coalesce(sum(case when k in (13, 14) then .55 when k = 12 then .9 when k > 9 then .8 end), 0)::float8 + count(distinct k) filter (where k < 10) from (select wk__k(c) k from unnest(t) c) z $$;

-- Semua langkah sah kursi p beserta nilainya.
create or replace function public.wk__calon(h wk_hands, p integer) returns table(kk integer[], sasaran integer, beri integer, rasa integer, skor double precision)
language plpgsql immutable set search_path = public as $$
declare t integer[] := wk__tangan(h, p); jml integer[] := wk__jumlah(h); jd integer := jml[(p + h.arah + h.n) % h.n + 1]; jb integer := jml[(p - h.arah + h.n) % h.n + 1]; bahaya integer; kini float8 := wk__berat(t);
begin
  select min(x) into bahaya from unnest(jml) with ordinality u(x, i) where i <> p + 1;
  return query
  with satu as (select array[c] a, wk__k(c) k from unnest(t) c where wk__periksa(h, t, array[c]) is null),
  ganda as (select a, 1 k from (select array(select x from unnest(t) x where wk__k(x) = wk__k(c) and x <> c) || c a from unnest(t) c where wk__k(c) < 10 and not wk__santai(h)) z where cardinality(a) > 1 and wk__periksa(h, t, a) is null),
  l as (
    select a, k, null::int s, null::int b, null::int r from satu where k < 10 or k in (11, 15, 16) or cardinality(t) = 1
    union all select a, k, null, null, null from ganda
    union all select a, k, null, null, r from satu, generate_series(0, 3) r where k in (13, 14) and cardinality(t) > 1
    union all select a, k, q, null, null from satu, generate_series(0, h.n - 1) q where k = 12 and q <> p
    union all select a, k, q, x, null from satu, generate_series(0, h.n - 1) q, unnest(t) x where k = 10 and q <> p and x <> a[1])
  select l.a, l.s, l.b, l.r, case when m = 0 then 1000 when k = 12 then (wk__berat(sisa) - jml[s + 1] * .85::float8) * 1.5 - .5
      else kini - wk__berat(sisa) + least(sambung, 3) * .35::float8 + case when sambung > 0 then .5 else 0 end
        + case when k in (13, 14) and m > 3 and bahaya > 2 then -1.2 else 0 end
        + case when k = 16 and h.n > 2 and jd >= jb then -.1 when k in (11, 14, 15, 16) then case when jd <= 2 then 2.5 when jd <= 4 then .8 else -.1 end
               when k = 10 then .3 + case when jml[s + 1] = bahaya then .5 else 0 end + case when jml[s + 1] = 1 then 1.5 else 0 end else 0 end end
  from l, lateral (select array(select x from unnest(t) x where x <> all(a) and x is distinct from b) sisa) y,
    lateral (select count(*) m, count(*) filter (where wk__r(x) = coalesce(r, wk__r(a[cardinality(a)])) or wk__k(x) in (13, 14, wk__k(a[1]))) sambung from unnest(sisa) x) z;
end $$;

create or replace function public.wk__kocok(p_room uuid) returns void
language plpgsql set search_path = public as $$
declare lama wk_hands; h wk_hands;
begin
  select * into lama from wk_hands where room_id = p_room;
  select * into h from wk__bagi((select orang from wk_rooms where id = p_room), (select mode from wk_rooms where id = p_room)); h.room_id := p_room;
  h.ke := coalesce(lama.ke, 0) + 1; h.no := coalesce(lama.no, 0) + 1; h.putar := coalesce(lama.putar, 0) + 1;   -- nomor tidak pernah mundur: ketukan dari permainan sebelumnya tetap basi
  update wk_rooms set status = 'main' where id = p_room;
  update wk_seats set diam = 0 where room_id = p_room;
  perform wk__simpan(h);
  update wk_hands set batas = batas + interval '2 seconds' where room_id = p_room;   -- kartu sedang dibagikan di layar
end $$;

-- Tampilan satu pemain. SATU-SATUNYA tempat keadaan permainan keluar dari server: tangan lawan dan tumpukan hanya jumlahnya, kartu Traktir (b) hanya
-- untuk pemberi dan penerima, kartu yang diambil (d) hanya untuk pengambilnya, dan pencetan bel yang masih ditahan tidak disebut.
create or replace function public.wk__view(p_room uuid, p_me uuid) returns jsonb
language plpgsql stable set search_path = public as $$
declare r wk_rooms; h wk_hands; me smallint;
begin
  select seat into me from wk_seats where room_id = p_room and member_id = p_me;
  if me is null then return jsonb_build_object('ruang', jsonb_build_object('status', 'batal')); end if;
  select * into r from wk_rooms where id = p_room;
  if r.status <> 'lobi' then select * into h from wk_hands where room_id = p_room; end if;
  return jsonb_build_object(
    'ruang', jsonb_build_object('id', r.id, 'kode', r.kode, 'status', r.status, 'orang', r.orang, 'mode', r.mode, 'versi', r.versi, 'tuan', r.host = p_me),
    'aku', me,
    'kursi', (select jsonb_agg(jsonb_build_object('kursi', s.seat, 'nama', case when s.member_id is null then (array['Teko','Cangkir','Lampion','Kendi'])[s.seat + 1] else coalesce(nullif(trim(m.nickname), ''), 'Member') end,
        'aku', s.seat = me, 'tuan', coalesce(s.member_id = r.host, false), 'komputer', s.member_id is null, 'otomatis', s.member_id is not null and s.diam > 1,
        'jumlah', case when h.room_id is not null then (wk__jumlah(h))[s.seat + 1] end,
        'reaksi', case when s.reaksi_at > now() - interval '8 seconds' then jsonb_build_object('nomor', s.reaksi, 'id', floor(extract(epoch from s.reaksi_at) * 1000)) end) order by s.seat)
      from wk_seats s left join kk_members m on m.user_id = s.member_id where s.room_id = p_room),
    'meja', case when h.room_id is not null then jsonb_build_object('ke', h.ke, 'no', h.no, 'putar', h.putar, 'atas', h.atas, 'rasa', h.rasa, 'giliran', h.giliran, 'tumpah', h.tumpah, 'tumpukan', cardinality(h.tumpukan),
        'diambil', case when h.giliran = me then h.diambil end, 'siap', h.giliran = me and h.siap, 'lupa', h.lupa, 'jendela', h.jendela is not null, 'tamat', h.tamat, 'pemenang', h.pemenang,
        'akhir', case when h.tamat then wk__akhir(h) end,
        'catatan', (select coalesce(jsonb_agg(e - case when (e ->> 'p')::int = me then '{}'::text[] when (e ->> 's')::int = me then '{d}' else '{b,d}' end order by o), '[]') from jsonb_array_elements(h.catatan) with ordinality u(e, o)),
        'sisa_ms', case when h.batas is not null then greatest(0, round(extract(epoch from coalesce(h.jendela, h.batas) - now()) * 1000)) end)
        || case when wk__santai(h) then jsonb_build_object('arah', h.arah) else '{}' end end,
    'tangan', case when h.room_id is not null then wk__tangan(h, me) end);
end $$;

-- =====================================================================
-- BAGIAN 3: FUNGSI MEMBER. Pelaku selalu dari auth.uid(), tidak pernah dari kiriman HP.
-- =====================================================================
create or replace function public.wk_me() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := wk__member();
begin
  return jsonb_build_object('ruang', (select jsonb_build_object('id', id, 'kode', kode, 'status', status) from wk_rooms where id = wk__active(me)),
    'mode', array['lengkap', 'santai']);   -- halaman menawarkan pilihan mode hanya kalau daftar ini ada
end $$;

-- Versi lama (satu argumen) dibuang dulu: dua fungsi senama membuat panggilan halaman lama rancu.
drop function if exists public.wk_ruang_buat(integer);
create or replace function public.wk_ruang_buat(p_orang integer, p_mode text default 'lengkap') returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := wk__member(); rid uuid; b bytea; c text;
begin
  if p_orang is null or p_orang not between 2 and 4 then raise exception 'Pilih 2 sampai 4 kursi'; end if;
  if p_mode is null or p_mode not in ('lengkap', 'santai') then raise exception 'Pilih Santai atau Lengkap'; end if;
  perform wk__pindah(me);
  -- Ruang tanpa gerak 2 jam dibuang di sini (tanpa jadwal); yang sedang dipegang orang lain dilewati.
  delete from wk_rooms where id in (select id from wk_rooms where updated_at < now() - interval '2 hours' limit 200 for update skip locked);
  for i in 1 .. 20 loop
    b := uuid_send(gen_random_uuid());   -- 5 bita pertama uuid acak penuh; 32 huruf, jadi pembagiannya rata
    select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', get_byte(b, x) % 32 + 1, 1), '') into c from generate_series(0, 4) x;
    insert into wk_rooms(kode, host, orang, mode) values (c, me, p_orang, p_mode) on conflict (kode) do nothing returning id into rid;
    exit when rid is not null;
  end loop;
  if rid is null then raise exception 'Coba lagi'; end if;
  insert into wk_seats(room_id, seat, member_id) values (rid, 0, me);
  return wk__view(rid, me);
end $$;

-- ---------- Hak akses ----------
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig, p.proname like 'wk\_\_%' dalam from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'wk\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    if not f.dalam then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
revoke all on table public.wk_rooms, public.wk_seats, public.wk_hands from public, anon, authenticated;
commit;
