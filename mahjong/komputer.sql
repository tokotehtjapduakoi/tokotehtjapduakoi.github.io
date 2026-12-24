-- Lawan komputer untuk Mahjong 4 Pemain (pemilik 24 Des 2026: "Kalau mahjong ber 4 bisa komputer boleh juga").
-- Berisi hanya perubahan terhadap mahjong/setup.sql yang sudah terpasang; isinya sama persis dengan setup.sql baru (dijaga _uji/test_mahjong_komputer.mjs).
-- Boleh dijalankan ulang. Room yang sedang main tidak terganggu. Pembatal: mahjong/batal-komputer.sql
-- Sebelum memasang: cocokkan dulu isi 7 fungsi lama yang diganti (mh__view, mh_me, mh_room_create, mh_room_join, mh_room_leave, mh_state, mh_act) dengan yang live.
begin;
set local lock_timeout = '5s';   -- jangan menahan pemain kalau tabel sedang sibuk; gagal bersih, ulangi saja

-- Kursi komputer: member_id kosong, bot = nomor nama (mh__bot_nama). Tiap kursi tepat satu: orang atau komputer.
alter table public.mh_seats add column if not exists bot smallint;
alter table public.mh_seats alter column member_id drop not null;
alter table public.mh_seats drop constraint if exists mh_seats_isi;
alter table public.mh_seats add constraint mh_seats_isi check (num_nonnulls(member_id, bot) = 1 and bot between 1 and 3);
create unique index if not exists mh_seats_bot on public.mh_seats(room_id, bot);

-- Periksa lalu jalankan satu aksi untuk satu kursi. Dipakai orang (mh_act) dan komputer (mh__bot), jadi aturannya sama.
create or replace function public.mh__laku(p_room uuid, s smallint, a text, t text) returns void
language plpgsql as $$
declare h mh_hands; hs mh_hand_seats; opts jsonb;
begin
  opts := mh__options(p_room, s);
  if a in ('kong','chow') and t is null then raise exception 'Pilih ubinnya'; end if;
  if a = 'buang' then
    if not opts @> '[{"a":"buang"}]' then raise exception 'Bukan giliranmu membuang'; end if;
    select * into hs from mh_hand_seats where room_id = p_room and seat = s;
    if t is null or not t = any(hs.concealed) then raise exception 'Ubin tidak ada di tanganmu'; end if;
    perform mh__discard(p_room, s, t);
  elsif not opts @> jsonb_build_array(case when t is null then jsonb_build_object('a', a) else jsonb_build_object('a', a, 't', t) end) then
    raise exception 'Aksi ini tidak bisa sekarang';
  else
    select * into h from mh_hands where room_id = p_room;
    if h.phase = 'buang' then
      if a = 'menang' then
        perform mh__end(p_room, s, null, true, false, h.last_draw);
      elsif a = 'kong' then
        select * into hs from mh_hand_seats where room_id = p_room and seat = s;
        if mh__cnt(hs.concealed, t) = 4 then
          update mh_hand_seats set concealed = mh__rm(concealed, t, 4),
            melds = melds || jsonb_build_array(jsonb_build_object('t', 'K', 'k', t, 'o', false)) where room_id = p_room and seat = s;
          perform mh__turn(p_room, s, true, true);
        else
          update mh_hand_seats set concealed = mh__rm(concealed, t, 1),
            melds = (select jsonb_agg(case when m->>'t' = 'P' and m->>'k' = t then m || '{"t":"K"}' else m end) from jsonb_array_elements(melds) m)
           where room_id = p_room and seat = s;
          perform mh__after_discard(p_room, s, t, 'rampok');   -- lawan boleh merampok kong untuk menang
        end if;
      end if;
    else
      update mh_hands set claims = claims || jsonb_build_object(s::text, jsonb_build_object('a', a, 't', t)) where room_id = p_room;
      perform mh__resolve(p_room, false);
    end if;
  end if;
end $$;

-- ---------- Komputer ----------
create or replace function public.mh__bot_nama(n smallint) returns text
language sql immutable as $$ select (array['Si Teko','Si Cangkir','Si Toples'])[n] $$;

-- Nilai kerapian satu jenis (9 hitungan ubin): set 200, pasang 90, calon urutan 70-88, ubin sendirian 5-12; susunan terbaik.
-- Berjalan dari angka 1 ke 9; f[p*5+q+1] = nilai terbaik bila p ubin angka ini dan q ubin angka berikutnya sudah terpakai urutan sebelumnya.
create or replace function public.mh__rapi(c integer[]) returns integer
language plpgsql immutable as $$
declare f integer[] := array_fill(-1, array[25]); g integer[]; diri integer[]; satu integer; dekat integer; n integer; a integer; b integer; v0 integer; v integer; ke integer;
begin
  c := c || array[0, 0]; f[1] := 0;
  for i in 1 .. 9 loop
    g := array_fill(-1, array[25]);
    satu := case when i in (1, 9) then 5 when i in (2, 8) then 8 else 12 end;
    dekat := case when i in (1, 8) then 70 else 88 end;
    diri := array[0, satu, 90, 200, 200 + satu];
    for p in 0 .. c[i] loop
      for q in 0 .. c[i + 1] loop
        v0 := f[p * 5 + q + 1]; continue when v0 < 0;
        n := c[i] - p; a := c[i + 1] - q; b := c[i + 2];
        for x in 0 .. least(n, a, b) loop                       -- urutan jadi
          for y in 0 .. least(n - x, a - x) loop                -- calon: angka berdampingan
            for z in 0 .. least(n - x - y, b - x) loop          -- calon: selang satu angka
              v := v0 + 200 * x + dekat * y + 70 * z + diri[n - x - y - z + 1];
              ke := (q + x + y) * 5 + x + z + 1;
              if v > g[ke] then g[ke] := v; end if;
            end loop;
          end loop;
        end loop;
      end loop;
    end loop;
    f := g;
  end loop;
  return f[1];
end $$;

-- Nilai kerapian seluruh tangan. p_nilai: naga & angin yang memberi faan untuk kursi ini.
create or replace function public.mh__nilai(c integer[], p_nilai text[]) returns integer
language sql immutable as $$
  select mh__rapi(c[1:9]) + mh__rapi(c[10:18]) + mh__rapi(c[19:27])
       + (select sum(case when c[i] >= 3 then 200 when c[i] = 2 then 90 when c[i] = 0 then 0 when mh__t(i) = any(p_nilai) then 6 else 2 end)::int
            from generate_series(28, 34) i)
       + case when 2 = any(c) then 50 else 0 end $$;   -- masih punya calon pasang

-- Pilihan komputer: {"a","t"}. Hanya memakai tangannya sendiri dan buangan yang terlihat semua orang; tembok & tangan lain tidak dibaca.
create or replace function public.mh__bot_pilih(p_room uuid, p_seat smallint) returns jsonb
language plpgsql stable as $$
declare opts jsonb := mh__options(p_room, p_seat); min_faan integer; bernilai text[]; fase text; buangan text; tangan text[]; c integer[];
        x jsonb; a text; t text; sisa text[]; v0 integer; v integer; terbaik integer; hasil jsonb;
begin
  if opts @> '[{"a":"menang"}]' then return '{"a":"menang"}'; end if;
  select r.min_faan, array['n1','n2','n3','w' || r.round_wind,'w' || mh__wind(p_room, p_seat)] into min_faan, bernilai from mh_rooms r where r.id = p_room;
  select phase, discard_tile into fase, buangan from mh_hands where room_id = p_room;
  select concealed into tangan from mh_hand_seats where room_id = p_room and seat = p_seat;
  c := mh__counts(tangan); v0 := mh__nilai(c, bernilai);
  for x in select * from jsonb_array_elements(opts) y where y->>'a' in ('kong','pung','chow') loop
    a := x->>'a'; t := coalesce(x->>'t', buangan);
    if fase = 'klaim' and min_faan >= 3 and not t = any(bernilai) then continue; end if;   -- set terbuka tanpa faan menjauhkan dari syarat
    if a = 'chow' then
      sisa := tangan;
      for i in 0 .. 2 loop
        if left(t, 1) || (substr(t, 2)::int + i) <> buangan then sisa := mh__rm(sisa, left(t, 1) || (substr(t, 2)::int + i), 1); end if;
      end loop;
    elsif a = 'pung' then sisa := mh__rm(tangan, t, 2);
    else sisa := array_remove(tangan, t); end if;
    v := mh__nilai(mh__counts(sisa), bernilai);
    if fase = 'klaim' then
      v := v + 200 + case when t = any(bernilai) then 100 else 0 end;
      if v < v0 + 80 then continue; end if;      -- ambil hanya kalau mendekatkan ke jadi
    else
      v := v + case when mh__cnt(tangan, t) = 4 then 200 else 0 end;
      if v < v0 - 20 then continue; end if;      -- kong sendiri hanya kalau tidak merusak susunan
    end if;
    if terbaik is null or v > terbaik then terbaik := v; hasil := x; end if;
  end loop;
  if hasil is not null then return hasil; end if;
  if fase = 'klaim' then return '{"a":"lewat"}'; end if;
  -- Buang ubin yang paling sendirian; kalau sama, yang paling sering sudah dibuang orang.
  select jsonb_build_object('a', 'buang', 't', z.u) into hasil
    from (select distinct u from unnest(tangan) u) z
   order by mh__nilai(mh__counts(mh__rm(tangan, z.u, 1)), bernilai) desc,
            (select count(*) from mh_hand_seats o, unnest(o.discards) d where o.room_id = p_room and d = z.u) desc, mh__k(z.u) desc
   limit 1;
  return hasil;
end $$;

-- Ada komputer yang harus jalan? Jeda 1 detik sejak perubahan meja terakhir supaya langkahnya terlihat.
create or replace function public.mh__bot_perlu(p_room uuid) returns boolean
language sql stable as $$
  select exists (select 1 from mh_rooms r join mh_hands h on h.room_id = r.id join mh_seats s on s.room_id = r.id and s.bot is not null
   where r.id = p_room and r.status = 'main' and (r.updated_at <= now() - interval '1 second' or h.deadline <= now())
     and ((h.phase = 'buang' and h.turn = s.seat) or (h.phase = 'klaim' and s.seat = any(h.eligible) and not h.claims ? s.seat::text))) $$;

-- Satu langkah komputer: satu buangan/kong/menang, atau jawaban semua komputer atas satu ubin buangan. Dipanggil dengan baris room terkunci.
-- true = meja berubah. Jawaban klaim selama orang masih memilih tidak menaikkan versi, supaya ketukan orang itu tidak jadi basi.
create or replace function public.mh__bot(p_room uuid) returns boolean
language plpgsql as $$
declare h mh_hands; s smallint; p jsonb;
begin
  if not mh__bot_perlu(p_room) then return false; end if;
  select * into h from mh_hands where room_id = p_room;
  for s in select seat from mh_seats where room_id = p_room and bot is not null
      and (seat = h.turn or (h.phase = 'klaim' and seat = any(h.eligible) and not h.claims ? seat::text)) order by seat loop
    p := mh__bot_pilih(p_room, s);
    perform mh__laku(p_room, s, p->>'a', p->>'t');
  end loop;
  return h.phase = 'buang' or (select phase from mh_hands where room_id = p_room) <> 'klaim';
end $$;

-- Majukan meja: komputer dulu, baru waktu habis. Dipanggil dengan baris room terkunci.
create or replace function public.mh__maju(p_room uuid) returns boolean
language plpgsql as $$
begin
  if mh__bot(p_room) then return true; end if;
  return mh__tick(p_room);
end $$;

-- Tampilan untuk satu pemain: hanya tangannya sendiri yang terlihat.
create or replace function public.mh__view(p_room uuid, p_me uuid) returns jsonb
language plpgsql stable as $$
declare r mh_rooms; h mh_hands; me smallint; o smallint[];
begin
  select * into r from mh_rooms where id = p_room;
  select seat into me from mh_seats where room_id = p_room and member_id = p_me;
  select * into h from mh_hands where room_id = p_room;
  o := mh__order(p_room);
  return jsonb_build_object(
    'room', jsonb_build_object('id', r.id, 'code', r.code, 'status', r.status, 'host', r.host = p_me,
       'max_hands', r.max_hands, 'min_faan', r.min_faan, 'hand_no', r.hand_no, 'round_wind', r.round_wind,
       'dealer', r.dealer, 'version', r.version),
    'me', me,
    'seats', coalesce((select jsonb_agg(jsonb_build_object('seat', s.seat, 'name', coalesce(mh__bot_nama(s.bot), nullif(m.nickname, ''), 'Member'),
        'bot', s.bot is not null, 'me', coalesce(s.member_id = p_me, false), 'host', coalesce(s.member_id = r.host, false), 'score', s.score,
        'wind', case when r.dealer is not null then mh__dist(o, r.dealer, s.seat) + 1 end,
        'count', cardinality(hs.concealed), 'melds',
          coalesce((select jsonb_agg(case when (x->>'o')::boolean or s.member_id = p_me or h.phase = 'selesai' then x
                                          else jsonb_build_object('t', 'K', 'k', null, 'o', false) end)
                      from jsonb_array_elements(hs.melds) x), '[]'::jsonb),
        'flowers', to_jsonb(coalesce(hs.flowers, '{}')), 'discards', to_jsonb(coalesce(hs.discards, '{}'))) order by s.seat)
      from mh_seats s left join kk_members m on m.user_id = s.member_id
      left join mh_hand_seats hs on hs.room_id = s.room_id and hs.seat = s.seat
     where s.room_id = p_room), '[]'::jsonb),
    'hand', case when h.room_id is null then null else jsonb_build_object('phase', h.phase, 'turn', h.turn,
       'deadline', h.deadline, 'wall_left', greatest(h.back_pos - h.draw_pos + 1, 0), 'discard', h.discard_tile,
       'discard_seat', h.discard_seat, 'kind', h.claim_kind, 'last_draw', case when h.turn = me then h.last_draw end,
       'waiting', (select count(*) from unnest(h.eligible) e where not h.claims ? e::text),
       'result', h.result) end,
    'mine', (select to_jsonb(mh__sort(concealed)) from mh_hand_seats where room_id = p_room and seat = me),
    'actions', case when r.status = 'main' and me is not null then mh__options(p_room, me) else '[]'::jsonb end,
    'history', coalesce((select jsonb_agg(jsonb_build_object('hand', x.hand_no, 'winner', x.winner, 'faan', x.faan,
        'points', x.points, 'self', x.self_draw) order by x.id) from mh_results x where x.room_id = p_room), '[]'::jsonb),
    'credit', case when r.status = 'lobi' and r.host = p_me then mj__gate(p_me, 'mahjong4') end,
    'now', now());
end $$;

-- ---------- Fungsi member ----------
create or replace function public.mh_me() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := mh__member(); rid uuid := mh__active(me);
begin
  return jsonb_build_object('room', (select jsonb_build_object('id', id, 'code', code, 'status', status) from mh_rooms where id = rid),
    'credit', mj__gate(me, 'mahjong4'), 'bank', (select bank from kk_members where user_id = me),
    'komputer', true);   -- HP menampilkan pilihan komputer hanya kalau kunci ini ada
end $$;

-- p_max_hands: jumlah tangan satu room. p_min_faan: syarat faan minimal untuk menang (0 = bebas).
create or replace function public.mh_room_create(p_max_hands integer, p_min_faan integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := mh__member(); rid uuid; c text; i integer;
begin
  perform 1 from kk_members where user_id = me for update;
  if mh__active(me) is not null then raise exception 'Kamu masih ada di room lain. Keluar dulu dari room itu.'; end if;
  -- Room berisi komputer yang ditinggal > 3 jam ditutup di sini (tanpa cron); yang sedang dipakai orang dilewati.
  update mh_rooms set status = 'batal', ended_at = now() where id in (
    select r.id from mh_rooms r where r.status = 'main' and r.updated_at < now() - interval '3 hours'
       and exists (select 1 from mh_seats where room_id = r.id and bot is not null) for update skip locked);
  if p_max_hands not in (4, 8, 16) then raise exception 'Pilih 4, 8, atau 16 tangan'; end if;
  if p_min_faan not in (0, 1, 3) then raise exception 'Pilih faan minimal 0, 1, atau 3'; end if;
  for i in 1 .. 20 loop
    c := 'R-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 5));
    begin
      insert into mh_rooms(code, host, max_hands, min_faan) values (c, me, p_max_hands, p_min_faan) returning id into rid;
      exit;
    exception when unique_violation then rid := null;
    end;
  end loop;
  if rid is null then raise exception 'Coba lagi'; end if;
  insert into mh_seats(room_id, seat, member_id) values (rid, 0, me);
  return mh__view(rid, me);
end $$;

create or replace function public.mh_room_join(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := mh__member(); r mh_rooms; s smallint; v text := upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g'));
begin
  perform 1 from kk_members where user_id = me for update;
  if v !~ '^R-' then v := 'R-' || v; end if;
  select * into r from mh_rooms where code = v for update;
  if not found or r.status <> 'lobi' or r.updated_at < now() - interval '2 hours' then
    raise exception 'Room tidak ditemukan atau sudah mulai. Periksa kodenya.';
  end if;
  if exists (select 1 from mh_seats where room_id = r.id and member_id = me) then return mh__view(r.id, me); end if;
  if mh__active(me) is not null then raise exception 'Kamu masih ada di room lain. Keluar dulu dari room itu.'; end if;
  select min(x) into s from generate_series(0, 3) x where x not in (select seat from mh_seats where room_id = r.id);
  if s is null then   -- penuh: teman menggantikan satu komputer
    delete from mh_seats where room_id = r.id and seat = (select max(seat) from mh_seats where room_id = r.id and bot is not null) returning seat into s;
  end if;
  if s is null then raise exception 'Room sudah penuh (4 orang)'; end if;
  insert into mh_seats(room_id, seat, member_id) values (r.id, s, me);
  perform mh__bump(r.id);
  return mh__view(r.id, me);
end $$;

create or replace function public.mh_room_leave(p_room uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := mh__member(); r mh_rooms;
begin
  select * into r from mh_rooms where id = p_room for update;
  if not found or not exists (select 1 from mh_seats where room_id = p_room and member_id = me) then return; end if;
  if r.status = 'main' and not exists (select 1 from mh_seats where room_id = p_room and member_id <> me) then
    update mh_rooms set status = 'batal', ended_at = now() where id = p_room;   -- lawannya komputer semua: room berakhir
    perform mh__bump(p_room);
    return;
  end if;
  if r.status = 'main' then raise exception 'Room sedang main. Tunggu sampai selesai (giliranmu berjalan otomatis kalau kamu diam).'; end if;
  if r.status = 'lobi' and r.host = me then update mh_rooms set status = 'batal', ended_at = now() where id = p_room;
  else delete from mh_seats where room_id = p_room and member_id = me; end if;
  perform mh__bump(p_room);
end $$;

-- Tuan rumah menambah (true) atau melepas (false) satu komputer, hanya di lobi.
create or replace function public.mh_room_bot(p_room uuid, p_tambah boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := mh__member(); r mh_rooms; s smallint;
begin
  if p_tambah is null then raise exception 'Pilih tambah atau lepas komputer'; end if;
  select * into r from mh_rooms where id = p_room for update;
  if not found or r.host <> me then raise exception 'Hanya tuan rumah yang bisa mengatur komputer'; end if;
  if r.status <> 'lobi' or r.updated_at < now() - interval '2 hours' then raise exception 'Komputer hanya bisa diatur sebelum main dimulai'; end if;
  if p_tambah then
    select min(x) into s from generate_series(0, 3) x where x not in (select seat from mh_seats where room_id = p_room);
    if s is null then raise exception 'Room sudah penuh (4 kursi)'; end if;
    insert into mh_seats(room_id, seat, bot)
      select p_room, s, min(n) from generate_series(1, 3) n where n not in (select bot from mh_seats where room_id = p_room and bot is not null);
  else
    delete from mh_seats where room_id = p_room and seat = (select max(seat) from mh_seats where room_id = p_room and bot is not null) returning seat into s;
    if s is null then raise exception 'Belum ada komputer di room ini'; end if;
  end if;
  perform mh__bump(p_room);
  return mh__view(p_room, me);
end $$;

-- Tanya keadaan. p_version sama & tidak ada yang berubah -> {"same": true} (ringan, untuk polling).
create or replace function public.mh_state(p_room uuid, p_version bigint default 0) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := mh__member(); r mh_rooms; dl timestamptz;
begin
  if not exists (select 1 from mh_seats where room_id = p_room and member_id = me) then
    select * into r from mh_rooms where id = p_room;
    if found and r.status = 'batal' then return jsonb_build_object('room', jsonb_build_object('status', 'batal')); end if;
    raise exception 'Kamu tidak ada di room ini';
  end if;
  select deadline into dl from mh_hands where room_id = p_room;
  if dl <= now() or mh__bot_perlu(p_room) then
    perform 1 from mh_rooms where id = p_room for update;
    if mh__maju(p_room) then perform mh__bump(p_room); end if;
  end if;
  select * into r from mh_rooms where id = p_room;
  if p_version = r.version then return jsonb_build_object('same', true, 'now', now()); end if;
  return mh__view(p_room, me);
end $$;

-- Aksi pemain. p: {"a":"buang|menang|kong|pung|chow|lewat","t":"k3"}. p_version harus sama dengan yang dilihat HP.
create or replace function public.mh_act(p_room uuid, p_version bigint, p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := mh__member(); r mh_rooms; s smallint;
begin
  select * into r from mh_rooms where id = p_room for update;
  select seat into s from mh_seats where room_id = p_room and member_id = me;
  if not found or s is null then raise exception 'Kamu tidak ada di room ini'; end if;
  if r.status <> 'main' then raise exception 'Room tidak sedang main'; end if;
  if mh__maju(p_room) then perform mh__bump(p_room); return mh__view(p_room, me) || '{"stale": true}'; end if;
  if p_version <> r.version then return mh__view(p_room, me) || '{"stale": true}'; end if;
  perform mh__laku(p_room, s, p->>'a', p->>'t');
  perform mh__bump(p_room);
  return mh__view(p_room, me);
end $$;

-- ---------- Hak akses (sama seperti fungsi sejenis: mh__* hanya untuk server, mh_* hanya untuk member yang masuk) ----------
revoke execute on function public.mh__laku(uuid, smallint, text, text),
  public.mh__bot_nama(smallint),
  public.mh__rapi(integer[]),
  public.mh__nilai(integer[], text[]),
  public.mh__bot_pilih(uuid, smallint),
  public.mh__bot_perlu(uuid),
  public.mh__bot(uuid),
  public.mh__maju(uuid),
  public.mh__view(uuid, uuid),
  public.mh_me(),
  public.mh_room_create(integer, integer),
  public.mh_room_join(text),
  public.mh_room_leave(uuid),
  public.mh_room_bot(uuid, boolean),
  public.mh_state(uuid, bigint),
  public.mh_act(uuid, bigint, jsonb)
  from public, anon, authenticated;
grant execute on function public.mh_me(),
  public.mh_room_create(integer, integer),
  public.mh_room_join(text),
  public.mh_room_leave(uuid),
  public.mh_room_bot(uuid, boolean),
  public.mh_state(uuid, bigint),
  public.mh_act(uuid, bigint, jsonb)
  to authenticated;

-- create or replace menghapus kunci search_path: pasang lagi.
alter function public.mh__laku(uuid, smallint, text, text) set search_path = public;
alter function public.mh__bot_nama(smallint) set search_path = public;
alter function public.mh__rapi(integer[]) set search_path = public;
alter function public.mh__nilai(integer[], text[]) set search_path = public;
alter function public.mh__bot_pilih(uuid, smallint) set search_path = public;
alter function public.mh__bot_perlu(uuid) set search_path = public;
alter function public.mh__bot(uuid) set search_path = public;
alter function public.mh__maju(uuid) set search_path = public;
alter function public.mh__view(uuid, uuid) set search_path = public;

notify pgrst, 'reload schema';
commit;
