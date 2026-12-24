-- Pembatal mahjong/komputer.sql: mengembalikan 7 fungsi lama dan kolom mh_seats seperti semula. Boleh dijalankan ulang.
-- Room berisi komputer yang masih di lobi atau sedang main ditutup (batal). Kursi komputer dihapus, jadi skor komputer di room lama ikut hilang;
-- kursi, skor, dan kredit member tidak disentuh. Kredit yang sudah dipakai untuk room yang ditutup tidak kembali otomatis.
begin;
set local lock_timeout = '5s';

do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'mh_seats' and column_name = 'bot') then
    update public.mh_rooms set status = 'batal', ended_at = now(), version = version + 1, updated_at = now()
     where status in ('lobi', 'main') and id in (select room_id from public.mh_seats where bot is not null);
    delete from public.mh_seats where bot is not null;
  end if;
end $$;
drop index if exists public.mh_seats_bot;
alter table public.mh_seats drop constraint if exists mh_seats_isi;
alter table public.mh_seats drop column if exists bot;
alter table public.mh_seats alter column member_id set not null;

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
    'seats', coalesce((select jsonb_agg(jsonb_build_object('seat', s.seat, 'name', coalesce(nullif(m.nickname, ''), 'Member'),
        'me', s.member_id = p_me, 'host', s.member_id = r.host, 'score', s.score,
        'wind', case when r.dealer is not null then mh__dist(o, r.dealer, s.seat) + 1 end,
        'count', cardinality(hs.concealed), 'melds',
          coalesce((select jsonb_agg(case when (x->>'o')::boolean or s.member_id = p_me or h.phase = 'selesai' then x
                                          else jsonb_build_object('t', 'K', 'k', null, 'o', false) end)
                      from jsonb_array_elements(hs.melds) x), '[]'::jsonb),
        'flowers', to_jsonb(coalesce(hs.flowers, '{}')), 'discards', to_jsonb(coalesce(hs.discards, '{}'))) order by s.seat)
      from mh_seats s join kk_members m on m.user_id = s.member_id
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
    'credit', mj__gate(me, 'mahjong4'), 'bank', (select bank from kk_members where user_id = me));
end $$;

-- p_max_hands: jumlah tangan satu room. p_min_faan: syarat faan minimal untuk menang (0 = bebas).
create or replace function public.mh_room_create(p_max_hands integer, p_min_faan integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := mh__member(); rid uuid; c text; i integer;
begin
  perform 1 from kk_members where user_id = me for update;
  if mh__active(me) is not null then raise exception 'Kamu masih ada di room lain. Keluar dulu dari room itu.'; end if;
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
  if r.status = 'main' then raise exception 'Room sedang main. Tunggu sampai selesai (giliranmu berjalan otomatis kalau kamu diam).'; end if;
  if r.status = 'lobi' and r.host = me then update mh_rooms set status = 'batal', ended_at = now() where id = p_room;
  else delete from mh_seats where room_id = p_room and member_id = me; end if;
  perform mh__bump(p_room);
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
  if dl is not null and dl <= now() then
    perform 1 from mh_rooms where id = p_room for update;
    if mh__tick(p_room) then perform mh__bump(p_room); end if;
  end if;
  select * into r from mh_rooms where id = p_room;
  if p_version = r.version then return jsonb_build_object('same', true, 'now', now()); end if;
  return mh__view(p_room, me);
end $$;

-- Aksi pemain. p: {"a":"buang|menang|kong|pung|chow|lewat","t":"k3"}. p_version harus sama dengan yang dilihat HP.
create or replace function public.mh_act(p_room uuid, p_version bigint, p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := mh__member(); r mh_rooms; h mh_hands; hs mh_hand_seats; s smallint; a text := p->>'a'; t text := p->>'t';
        opts jsonb; robbers integer;
begin
  select * into r from mh_rooms where id = p_room for update;
  select seat into s from mh_seats where room_id = p_room and member_id = me;
  if not found or s is null then raise exception 'Kamu tidak ada di room ini'; end if;
  if r.status <> 'main' then raise exception 'Room tidak sedang main'; end if;
  if mh__tick(p_room) then perform mh__bump(p_room); return mh__view(p_room, me) || '{"stale": true}'; end if;
  if p_version <> r.version then return mh__view(p_room, me) || '{"stale": true}'; end if;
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
  perform mh__bump(p_room);
  return mh__view(p_room, me);
end $$;

alter function public.mh__view(uuid, uuid) set search_path = public;

drop function if exists public.mh__laku(uuid, smallint, text, text),
  public.mh__bot_nama(smallint),
  public.mh__rapi(integer[]),
  public.mh__nilai(integer[], text[]),
  public.mh__bot_pilih(uuid, smallint),
  public.mh__bot_perlu(uuid),
  public.mh__bot(uuid),
  public.mh__maju(uuid),
  public.mh_room_bot(uuid, boolean);

notify pgrst, 'reload schema';
commit;
