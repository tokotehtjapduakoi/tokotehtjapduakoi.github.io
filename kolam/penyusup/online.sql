-- Penyusup di Kedai: tebak peran 5 sampai 10 member, tiap orang dari HP sendiri. Server jadi wasit karena perannya rahasia.
-- Hanya MENAMBAH tabel dan fungsi berawalan py_. Tidak mengubah tabel atau fungsi yang sudah ada. Boleh dijalankan ulang.
-- Perlu lebih dulu: kolam/setup.sql (kk_members) dan mahjong/setup.sql (mj_blocks, daftar akun yang dihentikan). Pembatal: kolam/penyusup/batal-online.sql
-- Gratis: tanpa kredit, jatah, Skor Juara, atau taruhan. Ruang tanpa gerak 2 jam dihapus saat ruang baru dibuat.
--
-- BAGIAN 1 aturan: fungsi atas satu baris py_games. Harus sama dengan kolam/penyusup/inti.js; dijaga _uji/test_penyusup_online.mjs.
-- BAGIAN 2 ruang: kursi, pergantian fase, tampilan per pemain.
-- BAGIAN 3 fungsi untuk member dan hak akses.
begin;
set local lock_timeout = '5s';

create table if not exists public.py_rooms(
  id uuid primary key default gen_random_uuid(),
  kode text not null unique,
  host uuid not null references public.kk_members(user_id) on delete cascade,
  status text not null default 'lobi' check (status in ('lobi','main','selesai')),
  versi bigint not null default 1,          -- naik HANYA bila ada yang berubah untuk semua orang; ketukan malam dan suara tidak menaikkannya
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.py_seats(
  room_id uuid not null references public.py_rooms(id) on delete cascade,
  seat smallint not null check (seat between 0 and 9),
  member_id uuid references public.kk_members(user_id) on delete set null,   -- kosong = orangnya sudah pergi di tengah permainan
  nama text not null default 'Member',      -- dicatat saat mulai, supaya ringkasan tetap bernama
  dilihat timestamptz not null default now(),   -- terakhir HP-nya bertanya ke server
  reaksi smallint,
  reaksi_at timestamptz,
  primary key (room_id, seat),
  unique (room_id, member_id)
);
create index if not exists py_seats_member on public.py_seats(member_id);
-- Satu baris per ruang. Semua daftar per kursi berisi 10: nilai kursi k ada di [k + 1], kosong = tidak ada orangnya.
create table if not exists public.py_games(
  room_id uuid primary key references public.py_rooms(id) on delete cascade,
  ke integer not null default 1,            -- permainan ke berapa di ruang ini
  no integer not null default 1,            -- nomor fase; ketukan dengan nomor lama ditolak
  n smallint not null,
  peran smallint[] not null,                -- RAHASIA: 0 kru, 1 penyusup, 2 pencicip, 3 penjaga teko
  hidup boolean[] not null,                 -- masih di kedai
  fase text not null check (fase in ('peran','malam','pagi','debat','pilih','putusan','tamat')),
  hari smallint not null default 0,
  pilih smallint[] not null,                -- RAHASIA: ketukan malam atau suara di fase ini; -1 = Lewati
  siap boolean[] not null,
  tambah smallint not null default 0,       -- berapa kali tuan rumah menambah waktu debat
  jaga_lalu smallint,                       -- RAHASIA: yang dijaga malam sebelumnya
  cicip jsonb not null default '[]',        -- RAHASIA: hasil Pencicip
  riwayat jsonb not null default '[]',      -- per hari: ketuk dan sasaran (RAHASIA sampai tamat), korban, suara, pulang
  menang text,                              -- kru, penyusup, atau kosong (dihentikan tuan rumah)
  batas timestamptz                         -- kapan server boleh pindah fase sendiri
);
alter table public.py_rooms enable row level security;
alter table public.py_seats enable row level security;
alter table public.py_games enable row level security;

-- =====================================================================
-- BAGIAN 1: ATURAN
-- =====================================================================
-- Disetel lewat simulasi. tenang = malam pertama belum ada yang sakit; cicip = Pencicip sudah mendapat hasil di malam pertama.
create or replace function public.py__aturan(p_n integer, out penyusup integer, out tenang boolean, out cicip boolean)
language sql immutable set search_path = public as $$
  select case when p_n < 6 then 1 when p_n < 9 then 2 else 3 end, p_n not in (5, 8), p_n not in (5, 7, 8) $$;
-- Bagi peran ke kursi yang terisi. gen_random_uuid() memakai sumber acak kriptografis (pg_strong_random); random() bisa dihitung balik.
create or replace function public.py__bagi(p_kursi integer[]) returns smallint[]
language sql volatile set search_path = public as $$
  select array_agg(case when u.o is null then null when u.o = 1 then 2 when u.o = 2 then 3 when u.o <= 2 + (py__aturan(cardinality(p_kursi))).penyusup then 1 else 0 end::smallint order by k)
    from generate_series(0, 9) k left join (select x, row_number() over (order by acak) o from (select x, gen_random_uuid() acak from unnest(p_kursi) x) z) u on u.x = k $$;
create or replace function public.py__sisa(g py_games, p_jahat boolean) returns integer
language sql immutable set search_path = public as $$ select count(*)::int from unnest(g.peran, g.hidup) u(r, h) where h and (r = 1) = p_jahat $$;
create or replace function public.py__kursi(g py_games, p_peran integer) returns integer
language sql immutable set search_path = public as $$ select array_position(g.peran, p_peran::smallint) - 1 $$;

-- Kosong = boleh; selain itu kode alasan yang sama dengan inti.js. t = kursi yang ditunjuk, -1 = Lewati (hanya saat memilih).
-- Yang sudah pulang tetap mengetuk di malam hari: tebakannya hanya untuk skor mata jeli.
create or replace function public.py__boleh(g py_games, p integer, t integer) returns text
language sql immutable set search_path = public as $$
  select case
    when g.fase not in ('malam', 'pilih') then 'fase'
    when g.fase = 'pilih' and not g.hidup[p + 1] then 'pulang'
    when g.pilih[p + 1] is not null then 'sudah'
    when t = -1 and g.fase = 'pilih' then null
    when t is null or t not between 0 and 9 or t = p or g.hidup[t + 1] is not true then 'sasaran'
    when g.fase = 'malam' and g.hidup[p + 1] and g.peran[p + 1] = 1 and g.peran[t + 1] = 1 then 'teman'
    when g.fase = 'malam' and g.hidup[p + 1] and g.peran[p + 1] = 3 and g.jaga_lalu = t then 'jaga'
  end $$;
create or replace function public.py__lengkap(g py_games) returns boolean
language sql immutable set search_path = public as $$ select not exists (select 1 from unnest(g.hidup, g.pilih) u(h, x) where h and x is null) $$;
-- Siapa yang menang dengan orang yang tersisa. Dipanggil sesudah ada yang pulang.
create or replace function public.py__cek(g py_games) returns py_games
language plpgsql immutable set search_path = public as $$
declare jahat integer := py__sisa(g, true);
begin
  g.menang := case when jahat = 0 then 'kru' when jahat >= py__sisa(g, false) or (g.fase = 'putusan' and g.hari >= 10) then 'penyusup' end;
  if g.menang is not null then g.fase := 'tamat'; end if;
  return g;
end $$;
-- Fase ini selesai: hitung hasilnya, pindah ke fase berikutnya.
create or replace function public.py__tutup(g py_games) returns py_games
language plpgsql volatile set search_path = public as $$
declare a record; sasaran integer; jaga smallint; korban integer; c integer; banyak integer; atas integer[]; r jsonb;
begin
  if g.fase = 'malam' then
    a := py__aturan(g.n);
    select x into sasaran from (select x, count(*) j from unnest(g.peran, g.hidup, g.pilih) u(pr, h, x) where h and pr = 1 and x is not null group by x) z order by j desc, gen_random_uuid() limit 1;
    c := py__kursi(g, 3); if g.hidup[c + 1] then jaga := g.pilih[c + 1]; end if;
    if sasaran is distinct from jaga and not (g.hari = 1 and a.tenang) then korban := sasaran; end if;
    if korban is not null then g.hidup[korban + 1] := false; end if;
    c := py__kursi(g, 2);
    if g.hidup[c + 1] and g.pilih[c + 1] is not null and (g.hari > 1 or a.cicip) then
      g.cicip := g.cicip || jsonb_build_array(jsonb_build_object('kursi', g.pilih[c + 1], 'penyusup', g.peran[g.pilih[c + 1] + 1] = 1));
    end if;
    g.jaga_lalu := jaga; g.fase := 'pagi';
    g.riwayat := g.riwayat || jsonb_build_array(jsonb_build_object('hari', g.hari, 'ketuk', to_jsonb(g.pilih), 'sasaran', sasaran, 'korban', korban, 'suara', null, 'pulang', null));
  elsif g.fase = 'pilih' then
    select max(j), array_agg(x) filter (where j = m) into banyak, atas from (select x::int x, count(*) j, max(count(*)) over () m from unnest(g.pilih) x where x is not null group by x) z;
    if cardinality(atas) = 1 and atas[1] >= 0 then korban := atas[1]; g.hidup[korban + 1] := false; end if;
    r := coalesce(g.riwayat -> -1, jsonb_build_object('hari', g.hari, 'ketuk', to_jsonb(array_fill(null::smallint, array[10])), 'sasaran', null, 'korban', null));
    g.riwayat := (case when jsonb_array_length(g.riwayat) > 0 then g.riwayat - (-1) else g.riwayat end) || jsonb_build_array(r || jsonb_build_object('suara', to_jsonb(g.pilih), 'pulang', korban));
    g.fase := 'putusan';
  else
    g.fase := case g.fase when 'pagi' then 'debat' when 'debat' then 'pilih' else 'malam' end;
    if g.fase = 'malam' then g.hari := g.hari + 1; end if;
  end if;
  g.pilih := array_fill(null::smallint, array[10]);
  if g.fase in ('pagi', 'putusan') then g := py__cek(g); end if;
  return g;
end $$;

-- =====================================================================
-- BAGIAN 2: RUANG
-- =====================================================================
create or replace function public.py__member() returns uuid
language plpgsql stable set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null or not exists (select 1 from kk_members where user_id = me) then raise exception 'Masuk sebagai member dulu'; end if;
  if exists (select 1 from mj_blocks where member_id = me) then raise exception 'Akses game untuk akun ini dihentikan. Hubungi toko.'; end if;
  return me;
end $$;
create or replace function public.py__bump(p_room uuid) returns void
language sql set search_path = public as $$ update py_rooms set versi = versi + 1, updated_at = now() where id = p_room $$;

-- Simpan fase baru + batas waktunya. Lama tiap fase tetap, tidak bergantung pada peran atau siapa yang bertindak.
create or replace function public.py__simpan(g py_games) returns void
language plpgsql set search_path = public as $$
begin
  g.no := g.no + 1; g.siap := array_fill(false, array[10]); g.tambah := 0;
  g.batas := now() + case g.fase when 'peran' then interval '40 seconds' when 'malam' then interval '45 seconds' when 'pagi' then interval '9 seconds'
    when 'debat' then interval '120 seconds' when 'pilih' then interval '30 seconds' when 'putusan' then interval '11 seconds' end;
  delete from py_games where room_id = g.room_id;
  insert into py_games select g.*;
  if g.fase = 'tamat' then update py_rooms set status = 'selesai' where id = g.room_id; end if;
  perform py__bump(g.room_id);
end $$;
-- Pindah fase bila waktunya habis atau semua yang masih di kedai sudah mengetuk. Dipanggil dengan baris ruang terkunci. true = fase berganti.
create or replace function public.py__maju(p_room uuid) returns boolean
language plpgsql set search_path = public as $$
declare g py_games; baru uuid;
begin
  select * into g from py_games where room_id = p_room;
  if not found or g.batas is null or (g.batas > now() and not (g.fase in ('malam', 'pilih') and py__lengkap(g))) then return false; end if;
  -- tuan rumah yang sudah semenit hilang digantikan orang yang masih tersambung
  if exists (select 1 from py_rooms r join py_seats s on s.room_id = r.id and s.member_id = r.host where r.id = p_room and s.dilihat < now() - interval '1 minute') then
    select member_id into baru from py_seats where room_id = p_room and member_id is not null and dilihat > now() - interval '30 seconds' order by seat limit 1;
    update py_rooms set host = coalesce(baru, host) where id = p_room;
  end if;
  perform py__simpan(py__tutup(g));
  return true;
end $$;

-- Tampilan satu pemain. SATU-SATUNYA tempat keadaan permainan keluar dari server.
-- Sebelum tamat: peran sendiri saja, ketukan sendiri saja, dan tidak ada tanda siapa yang sudah mengetuk. "isi" menyamakan panjang jawaban semua peran.
create or replace function public.py__view(p_room uuid, p_me uuid) returns jsonb
language plpgsql stable set search_path = public as $$
declare r py_rooms; g py_games; me smallint; mr smallint; h jsonb; v jsonb;
begin
  select seat into me from py_seats where room_id = p_room and member_id = p_me;
  if me is null then return jsonb_build_object('ruang', jsonb_build_object('status', 'batal')); end if;
  select * into r from py_rooms where id = p_room;
  if r.status <> 'lobi' then select * into g from py_games where room_id = p_room; end if;
  v := jsonb_build_object(
    'ruang', jsonb_build_object('id', r.id, 'kode', r.kode, 'status', r.status, 'versi', r.versi, 'tuan', r.host = p_me),
    'aku', me,
    'kursi', (select jsonb_agg(jsonb_build_object('kursi', s.seat, 'nama', case when r.status = 'lobi' then coalesce(nullif(trim(m.nickname), ''), 'Member') else s.nama end,
        'aku', s.seat = me, 'tuan', coalesce(s.member_id = r.host, false), 'pulang', g.room_id is not null and g.hidup[s.seat + 1] is not true,
        'ada', s.member_id is not null and s.dilihat > now() - interval '30 seconds',
        'reaksi', case when s.reaksi_at > now() - interval '8 seconds' then jsonb_build_object('nomor', s.reaksi, 'id', floor(extract(epoch from s.reaksi_at) * 1000)) end) order by s.seat)
      from py_seats s left join kk_members m on m.user_id = s.member_id where s.room_id = p_room),
    'main', null);
  if g.room_id is null then return v; end if;
  mr := g.peran[me + 1];
  h := jsonb_build_object('peran', mr,
    'teman', case when mr = 1 then (select coalesce(jsonb_agg(o - 1 order by o), '[]') from unnest(g.peran) with ordinality u(x, o) where x = 1 and o <> me + 1) else '[]' end,
    'cicip', case when mr = 2 then g.cicip else '[]' end,
    'jaga', case when mr = 3 then g.jaga_lalu end);
  return v || jsonb_build_object(
    'main', jsonb_build_object('ke', g.ke, 'no', g.no, 'n', g.n, 'fase', g.fase, 'hari', g.hari, 'hidup', g.hidup[me + 1], 'pilihku', g.pilih[me + 1], 'siapku', g.siap[me + 1], 'menang', g.menang, 'tambah', g.tambah,
      'siap', case when g.fase = 'debat' then (select count(*) from unnest(g.siap) x where x) end,
      'kabar', (select coalesce(jsonb_agg(jsonb_build_object('hari', x -> 'hari', 'korban', x -> 'korban', 'suara', x -> 'suara', 'pulang', x -> 'pulang') order by o), '[]') from jsonb_array_elements(g.riwayat) with ordinality u(x, o)),
      'sisa_ms', case when g.batas is not null then greatest(0, round(extract(epoch from g.batas - now()) * 1000)) end),
    'rahasia', h || jsonb_build_object('isi', repeat('.', greatest(0, 500 - length(h::text)))))
    || case when g.fase = 'tamat' then jsonb_build_object('buka', jsonb_build_object('peran', to_jsonb(g.peran), 'riwayat', g.riwayat)) else '{}' end;
end $$;

-- Lepaskan kursi. Dipanggil dengan baris ruang terkunci. Orang terakhir pergi = ruang dihapus; tuan rumah pergi = perannya pindah.
create or replace function public.py__lepas(p_room uuid, p_seat integer) returns void
language plpgsql set search_path = public as $$
declare st text; h uuid; siapa uuid; baru uuid; g py_games;
begin
  select status, host into st, h from py_rooms where id = p_room;
  select member_id into siapa from py_seats where room_id = p_room and seat = p_seat;
  if not found then return; end if;
  if st = 'lobi' then delete from py_seats where room_id = p_room and seat = p_seat;
  else update py_seats set member_id = null, reaksi_at = null where room_id = p_room and seat = p_seat; end if;
  select member_id into baru from py_seats where room_id = p_room and member_id is not null order by dilihat > now() - interval '30 seconds' desc, seat limit 1;
  if baru is null then delete from py_rooms where id = p_room; return; end if;
  if siapa = h then update py_rooms set host = baru where id = p_room; end if;
  if st = 'main' then   -- pergi di tengah main = dianggap pulang; bisa langsung menentukan pemenang
    select * into g from py_games where room_id = p_room;
    if g.hidup[p_seat + 1] then
      g.hidup[p_seat + 1] := false; g.pilih[p_seat + 1] := null; g := py__cek(g);
      if g.fase = 'tamat' then perform py__simpan(g); return; end if;
      update py_games set hidup = g.hidup, pilih = g.pilih where room_id = p_room;
      if py__maju(p_room) then return; end if;
    end if;
  end if;
  perform py__bump(p_room);
end $$;
-- Sebelum buat atau masuk ruang lain: kursi di lobi atau permainan yang sudah tamat dilepas sendiri, permainan yang masih jalan ditolak.
create or replace function public.py__pindah(p_me uuid) returns void
language plpgsql set search_path = public as $$
declare r record;
begin
  perform 1 from kk_members where user_id = p_me for update;   -- satu orang tidak bisa duduk di dua ruang lewat dua ketukan bersamaan
  for r in select x.id, x.kode, x.status, x.updated_at, s.seat from py_rooms x join py_seats s on s.room_id = x.id where s.member_id = p_me for update of x loop
    if r.status = 'main' and r.updated_at > now() - interval '2 hours' then raise exception 'Kamu masih main di ruang %. Kembali ke sana atau keluar dulu.', r.kode; end if;
    perform py__lepas(r.id, r.seat);
  end loop;
end $$;
-- Kursi pemanggil di ruang ini, sesudah baris ruangnya dikunci. Kosong = bukan pemain di ruang ini.
create or replace function public.py__duduk(p_room uuid, p_me uuid) returns integer
language plpgsql set search_path = public as $$
begin
  perform 1 from py_rooms where id = p_room for update;
  return (select seat from py_seats where room_id = p_room and member_id = p_me);
end $$;
create or replace function public.py__tuan(p_room uuid, p_me uuid) returns py_rooms
language plpgsql set search_path = public as $$
declare r py_rooms;
begin
  select * into r from py_rooms where id = p_room for update;
  if not found or r.host <> p_me then raise exception 'Hanya tuan rumah yang bisa melakukan ini'; end if;
  return r;
end $$;

-- =====================================================================
-- BAGIAN 3: FUNGSI MEMBER. Pelaku selalu dari auth.uid(), tidak pernah dari kiriman HP.
-- =====================================================================
create or replace function public.py_me() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := py__member();
begin
  return jsonb_build_object('ruang', (select jsonb_build_object('id', r.id, 'kode', r.kode, 'status', r.status) from py_seats s join py_rooms r on r.id = s.room_id
    where s.member_id = me and r.updated_at > now() - interval '2 hours' order by r.updated_at desc limit 1));
end $$;

create or replace function public.py_ruang_buat() returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := py__member(); rid uuid; b bytea; c text;
begin
  perform py__pindah(me);
  -- Ruang tanpa gerak 2 jam dibuang di sini (tanpa jadwal); yang sedang dipegang orang lain dilewati.
  delete from py_rooms where id in (select id from py_rooms where updated_at < now() - interval '2 hours' limit 200 for update skip locked);
  for i in 1 .. 20 loop
    b := uuid_send(gen_random_uuid());   -- 5 bita pertama uuid acak penuh; 32 huruf, jadi pembagiannya rata
    select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', get_byte(b, x) % 32 + 1, 1), '') into c from generate_series(0, 4) x;
    insert into py_rooms(kode, host) values (c, me) on conflict (kode) do nothing returning id into rid;
    exit when rid is not null;
  end loop;
  if rid is null then raise exception 'Coba lagi'; end if;
  insert into py_seats(room_id, seat, member_id) values (rid, 0, me);
  return py__view(rid, me);
end $$;

create or replace function public.py_ruang_masuk(p_kode text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := py__member(); r py_rooms; s smallint; v text := upper(regexp_replace(left(coalesce(p_kode, ''), 40), '\s', '', 'g'));
begin
  select * into r from py_rooms where kode = v;
  if exists (select 1 from py_seats where room_id = r.id and member_id = me) then return py__view(r.id, me); end if;
  perform py__pindah(me);
  select * into r from py_rooms where kode = v for update;
  if not found or r.updated_at < now() - interval '2 hours' then raise exception 'Ruang tidak ditemukan. Periksa lagi kodenya.'; end if;
  if r.status <> 'lobi' then raise exception 'Permainan di ruang ini sudah mulai. Tunggu sampai selesai, lalu masuk lagi.'; end if;
  select min(x) into s from generate_series(0, 9) x where x not in (select seat from py_seats where room_id = r.id);
  if s is null then raise exception 'Ruang ini sudah penuh, sudah 10 orang.'; end if;
  insert into py_seats(room_id, seat, member_id) values (r.id, s, me);
  perform py__bump(r.id);
  return py__view(r.id, me);
end $$;

create or replace function public.py_ruang_keluar(p_ruang uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform py__lepas(p_ruang, py__duduk(p_ruang, py__member()));
end $$;

-- Tuan rumah melepas kursi orang lain: bebas di lobi; saat main hanya yang HP-nya sudah 45 detik tidak terdengar.
create or replace function public.py_kursi_lepas(p_ruang uuid, p_kursi integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := py__member(); r py_rooms := py__tuan(p_ruang, me); s py_seats;
begin
  select * into s from py_seats where room_id = r.id and seat = p_kursi;
  if not found or s.member_id = me then raise exception 'Pilih kursi pemain lain'; end if;
  if r.status = 'main' and s.member_id is not null and s.dilihat > now() - interval '45 seconds' then raise exception 'HP pemain ini masih tersambung. Tunggu sebentar lagi.'; end if;
  perform py__lepas(r.id, p_kursi);
  return py__view(r.id, me);
end $$;

create or replace function public.py_ruang_mulai(p_ruang uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := py__member(); r py_rooms := py__tuan(p_ruang, me); k integer[]; lama py_games; g py_games;
begin
  if r.status <> 'lobi' then raise exception 'Permainan sudah mulai'; end if;
  select array_agg(seat::int order by seat) into k from py_seats where room_id = r.id and member_id is not null;
  if cardinality(k) < 5 then raise exception 'Minimal 5 orang. Ajak teman dulu.'; end if;
  update py_seats s set nama = left(coalesce(nullif(trim(m.nickname), ''), 'Member'), 40), reaksi_at = null from kk_members m where s.room_id = r.id and m.user_id = s.member_id;
  select * into lama from py_games where room_id = r.id;
  g.room_id := r.id; g.ke := coalesce(lama.ke, 0) + 1; g.no := coalesce(lama.no, 0);   -- nomor tidak pernah mundur: ketukan dari permainan sebelumnya tetap basi
  g.n := cardinality(k); g.peran := py__bagi(k); g.hidup := array(select case when x = any(k) then true end from generate_series(0, 9) x order by x);
  g.fase := 'peran'; g.hari := 0; g.pilih := array_fill(null::smallint, array[10]); g.cicip := '[]'; g.riwayat := '[]';
  update py_rooms set status = 'main' where id = r.id;
  perform py__simpan(g);
  return py__view(r.id, me);
end $$;

-- Tanya keadaan. Versi sama = {"sama": true}. Panggilan ini juga yang memindahkan fase yang waktunya habis (tanpa jadwal server).
create or replace function public.py_keadaan(p_ruang uuid, p_versi bigint default 0) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := py__member();
begin
  if not exists (select 1 from py_seats where room_id = p_ruang and member_id = me) then return py__view(p_ruang, me); end if;
  if exists (select 1 from py_games where room_id = p_ruang and batas <= now()) then
    perform 1 from py_rooms where id = p_ruang for update;
    perform py__maju(p_ruang);
  end if;
  update py_seats set dilihat = now() where room_id = p_ruang and member_id = me and dilihat < now() - interval '8 seconds';
  if exists (select 1 from py_rooms where id = p_ruang and versi = p_versi) then return '{"sama": true}'; end if;
  return py__view(p_ruang, me);
end $$;

-- Ketukan malam atau suara. p_nomor = main.no yang dilihat HP. Ditolak = tampilan terbaru + "alasan" atau "basi".
-- Versi TIDAK naik selama fasenya belum selesai, jadi HP lain tidak bisa melihat siapa atau berapa yang sudah mengetuk.
create or replace function public.py_ketuk(p_ruang uuid, p_nomor integer, p_kursi integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := py__member(); s integer := py__duduk(p_ruang, me); g py_games; a text;
begin
  if s is null then return py__view(p_ruang, me); end if;
  if py__maju(p_ruang) then return py__view(p_ruang, me) || '{"basi": true}'; end if;
  select * into g from py_games where room_id = p_ruang;
  if g.no is distinct from p_nomor then return py__view(p_ruang, me) || '{"basi": true}'; end if;
  a := py__boleh(g, s, p_kursi);
  if a is not null then return py__view(p_ruang, me) || jsonb_build_object('alasan', a); end if;
  update py_games set pilih[s + 1] = p_kursi where room_id = p_ruang;
  perform py__maju(p_ruang);
  return py__view(p_ruang, me);
end $$;

-- "Sudah tahu peranku" (semua = lanjut, hitungannya tidak ditampilkan) atau "Siap memilih" saat debat (lebih dari separuh = lanjut).
create or replace function public.py_siap(p_ruang uuid, p_nomor integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := py__member(); s integer := py__duduk(p_ruang, me); g py_games; belum integer; sudah integer;
begin
  if s is null then return py__view(p_ruang, me); end if;
  if py__maju(p_ruang) then return py__view(p_ruang, me) || '{"basi": true}'; end if;
  select * into g from py_games where room_id = p_ruang;
  if g.no is distinct from p_nomor then return py__view(p_ruang, me) || '{"basi": true}'; end if;
  if g.fase not in ('peran', 'debat') then return py__view(p_ruang, me) || '{"alasan": "fase"}'; end if;
  if not g.hidup[s + 1] then return py__view(p_ruang, me) || '{"alasan": "pulang"}'; end if;
  if not g.siap[s + 1] then
    g.siap[s + 1] := true; update py_games set siap = g.siap where room_id = p_ruang;
    select count(*) filter (where h and x), count(*) filter (where h and not x) into sudah, belum from unnest(g.hidup, g.siap) u(h, x);
    if (g.fase = 'peran' and belum = 0) or (g.fase = 'debat' and sudah > belum) then perform py__simpan(py__tutup(g));
    elsif g.fase = 'debat' then perform py__bump(p_ruang); end if;
  end if;
  return py__view(p_ruang, me);
end $$;

-- Alat tuan rumah: tambah (1 menit debat, paling banyak 3 kali), lanjut (pagi, debat, putusan), akhiri (berhenti dan buka semua peran).
create or replace function public.py_tuan(p_ruang uuid, p_nomor integer, p_apa text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := py__member(); r py_rooms := py__tuan(p_ruang, me); g py_games;
begin
  if p_apa is null or p_apa not in ('tambah', 'lanjut', 'akhiri') then raise exception 'Pilihan tidak dikenal'; end if;
  if r.status <> 'main' then return py__view(p_ruang, me) || '{"basi": true}'; end if;
  if p_apa = 'akhiri' then
    select * into g from py_games where room_id = p_ruang;
    g.fase := 'tamat'; g.menang := null; perform py__simpan(g); return py__view(p_ruang, me);
  end if;
  if py__maju(p_ruang) then return py__view(p_ruang, me) || '{"basi": true}'; end if;
  select * into g from py_games where room_id = p_ruang;
  if g.no is distinct from p_nomor then return py__view(p_ruang, me) || '{"basi": true}'; end if;
  if p_apa = 'tambah' and g.fase = 'debat' and g.tambah < 3 then
    update py_games set tambah = tambah + 1, batas = batas + interval '1 minute' where room_id = p_ruang; perform py__bump(p_ruang);
  elsif p_apa = 'lanjut' and g.fase in ('pagi', 'debat', 'putusan') then perform py__simpan(py__tutup(g)); end if;
  return py__view(p_ruang, me);
end $$;

-- Main lagi: kembali ke lobi ruang yang sama, supaya yang baru datang bisa ikut. Tuan rumah kapan saja; orang lain kalau 45 detik tidak ditekan.
create or replace function public.py_lagi(p_ruang uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := py__member(); s integer := py__duduk(p_ruang, me); r py_rooms;
begin
  select * into r from py_rooms where id = p_ruang;
  if r.status = 'selesai' and s is not null then
    if r.host <> me and r.updated_at > now() - interval '45 seconds' then raise exception 'Tunggu tuan rumah membuka ruangnya lagi'; end if;
    delete from py_seats where room_id = r.id and member_id is null;
    update py_rooms set status = 'lobi' where id = r.id; perform py__bump(r.id);
  end if;
  return py__view(p_ruang, me);
end $$;

-- Empat reaksi tetap (nomor 0..3, kalimatnya ada di layar). Jeda 3 detik. Tidak ada saat bagi peran, malam, dan memilih. true = terkirim.
create or replace function public.py_reaksi(p_ruang uuid, p_nomor integer) returns boolean
language plpgsql security definer set search_path = public as $$
declare me uuid := py__member(); s integer := py__duduk(p_ruang, me);
begin
  if s is null or p_nomor is null or p_nomor not between 0 and 3 then return false; end if;
  if exists (select 1 from py_rooms r join py_games g on g.room_id = r.id where r.id = p_ruang and r.status = 'main' and g.fase in ('peran', 'malam', 'pilih')) then return false; end if;
  update py_seats set reaksi = p_nomor, reaksi_at = now() where room_id = p_ruang and seat = s and (reaksi_at is null or reaksi_at < now() - interval '3 seconds');
  if not found then return false; end if;
  perform py__bump(p_ruang);
  return true;
end $$;

-- ---------- Hak akses ----------
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig, p.proname like 'py\_\_%' dalam from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'py\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    if not f.dalam then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
revoke all on table public.py_rooms, public.py_seats, public.py_games from public, anon, authenticated;
commit;
