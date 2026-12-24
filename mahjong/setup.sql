-- =====================================================================
-- MAHJONG KOI · Toko Teh Tjap Dua Koi
-- Mahjong Solitaire (cocokkan pasangan ubin) untuk member Kolam Koi.
--
-- Cara pakai: jalankan SETELAH kolam/setup.sql (memakai kk_members,
-- kk_owner_mfa, kk__give_bonus). Supabase > SQL Editor > New query, tempel
-- seluruh isi file ini, Run. Aman dijalankan ulang.
-- Cara mencabut seluruhnya: lihat bagian paling bawah (CABUT).
--
-- Aturan yang dijaga di server:
-- - Tidak ada taruhan dan tidak ada undian hadiah. Bawaan gratis; pemilik bisa mengunci game
--   (buka dengan tukar poin, atau bayar QRIS toko + foto bukti yang disetujui kasir/pemilik).
-- - Papan dibuat server dan selalu bisa diselesaikan; jawabannya tidak pernah dikirim ke HP.
-- - HP hanya mengirim daftar langkah. Server memutar ulang langkahnya dan menghitung skor sendiri.
-- - Hadiah pasti (skor >= ambang), dari kuota bulanan pemilik. Bawaan: hadiah MATI.
-- - Klien tidak bisa membaca/menulis tabel mj_* langsung: semua lewat fungsi mj_*.
-- =====================================================================

-- ---------- Tabel ----------
create table if not exists public.mj_settings(
  id integer primary key default 1 check (id = 1),
  enabled boolean not null default true,
  ranked_per_day integer not null default 3 check (ranked_per_day between 0 and 50),
  reward_on boolean not null default false,
  reward_min_score integer not null default 1500 check (reward_min_score between 0 and 100000),
  reward_item text not null default 'Es teh gratis · Mahjong Koi',
  reward_quota_month integer not null default 0 check (reward_quota_month between 0 and 10000),
  reward_per_member_month integer not null default 1 check (reward_per_member_month between 0 and 100),
  min_seconds integer not null default 60 check (min_seconds between 0 and 3600),
  max_seconds integer not null default 3600 check (max_seconds between 60 and 86400),
  updated_at timestamptz,
  updated_by uuid references auth.users(id) on delete set null
);
insert into public.mj_settings(id) values (1) on conflict do nothing;

-- Satu baris = satu permainan. id dibuat HP (idempoten: kiriman ulang memakai id yang sama).
create table if not exists public.mj_games(
  id uuid primary key,
  member_id uuid not null references public.kk_members(user_id) on delete cascade,
  mode text not null check (mode in ('latihan','harian')),
  day date not null default ((now() at time zone 'Asia/Makassar')::date),
  board jsonb not null,          -- [[x,y,z,ubin], ...] dikirim ke HP
  solution jsonb not null,       -- [[i,j], ...] urutan yang pasti selesai; TIDAK pernah dikirim ke HP
  status text not null default 'main' check (status in ('main','selesai','menyerah','kedaluwarsa','ditolak')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  moves jsonb,
  pairs integer,
  cleared boolean,
  seconds integer,
  score integer,
  flag text,                     -- alasan anomali (tidak masuk peringkat, tidak dapat hadiah)
  reward_code text,
  reward_note text
);
create index if not exists mj_games_member_day on public.mj_games(member_id, day);
create index if not exists mj_games_finished on public.mj_games(finished_at);

create table if not exists public.mj_blocks(
  member_id uuid primary key references public.kk_members(user_id) on delete cascade,
  reason text not null default '',
  by_user uuid references auth.users(id) on delete set null,
  at timestamptz not null default now()
);

create table if not exists public.mj_audit(
  id bigserial primary key,
  at timestamptz not null default now(),
  by_user uuid references auth.users(id) on delete set null,
  action text not null,
  detail jsonb not null default '{}'::jsonb
);

-- Kunci game. Satu baris per game (nanti game lain cukup menambah baris). Bawaan: TIDAK dikunci.
create table if not exists public.mj_gates(
  game text primary key check (game ~ '^[a-z0-9_]{2,30}$'),
  name text not null,
  locked boolean not null default false,
  price_points integer check (price_points between 1 and 100000),   -- kosong = tidak bisa dibuka dengan poin
  price_rp integer check (price_rp between 1000 and 1000000),       -- kosong = tidak bisa dibuka dengan QRIS
  days integer check (days between 1 and 3650),                     -- lama terbuka; kosong = selamanya
  updated_at timestamptz,
  updated_by uuid references auth.users(id) on delete set null
);
insert into public.mj_gates(game, name) values ('mahjong', 'Mahjong Koi') on conflict do nothing;

-- Satu baris = satu pengajuan buka kunci. id dibuat HP (kiriman ulang aman).
create table if not exists public.mj_passes(
  id uuid primary key,
  member_id uuid not null references public.kk_members(user_id) on delete cascade,
  game text not null references public.mj_gates(game) on delete cascade,
  via text not null check (via in ('poin','qris','kode')),
  code text,                     -- kode akses yang dipakai (via = 'kode')
  points integer,
  amount_rp integer,
  proof text unique,             -- path foto bukti QRIS di bucket 'bukti-game'
  status text not null default 'menunggu' check (status in ('menunggu','aktif','ditolak')),
  note text,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references auth.users(id) on delete set null,
  valid_until timestamptz        -- kosong = selamanya
);
create index if not exists mj_passes_member on public.mj_passes(member_id, game, status);
alter table public.mj_gates add column if not exists per_room boolean not null default false;  -- kredit sekali pakai per room
alter table public.mj_passes add column if not exists used_room uuid;
insert into public.mj_gates(game, name, locked, per_room) values ('mahjong4', 'Mahjong 4 Pemain', true, true)
  on conflict do nothing;

-- Kode akses dari pemilik: untuk tes, hadiah, atau tamu. Membuka game tanpa poin/QRIS.
create table if not exists public.mj_codes(
  code text primary key,
  game text not null references public.mj_gates(game) on delete cascade,
  days integer check (days between 1 and 3650),            -- lama terbuka; kosong = selamanya
  max_uses integer not null default 1 check (max_uses between 1 and 10000),
  used integer not null default 0,
  note text not null default '',
  active boolean not null default true,
  expires_at timestamptz,                                  -- kode tidak bisa dipakai setelah ini; kosong = tidak ada batas
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);
alter table public.mj_codes enable row level security;
create index if not exists mj_passes_status on public.mj_passes(status, created_at);

alter table public.mj_gates enable row level security;
alter table public.mj_passes enable row level security;
alter table public.mj_settings enable row level security;
alter table public.mj_games enable row level security;
alter table public.mj_blocks enable row level security;
alter table public.mj_audit enable row level security;
-- Tanpa policy: klien tidak membaca/menulis tabel ini sama sekali.

-- ---------- Papan ----------
-- Tata letak 80 ubin (3 lapis, rata): lapis 0 6x8, lapis 1 4x6, lapis 2 2x4.
-- Ubin bebas = tidak tertutup ubin di atasnya DAN sisi kiri atau kanan kosong.
create or replace function public.mj__grid() returns integer[]
language sql immutable as $$
  with c as (
    select x, y, 0 z from generate_series(0,5) x, generate_series(0,7) y
    union all select x, y, 1 from generate_series(1,4) x, generate_series(1,6) y
    union all select x, y, 2 from generate_series(2,3) x, generate_series(2,5) y),
  t as (select row_number() over (order by z, y, x)::int i, x, y, z from c)
  -- tiap baris: x, y, z, ubin di atas, ubin kiri, ubin kanan (0 = tidak ada)
  select array_agg(array[t.x, t.y, t.z,
      coalesce((select u.i from t u where u.x = t.x and u.y = t.y and u.z = t.z + 1), 0),
      coalesce((select u.i from t u where u.x = t.x - 1 and u.y = t.y and u.z = t.z), 0),
      coalesce((select u.i from t u where u.x = t.x + 1 and u.y = t.y and u.z = t.z), 0)] order by t.i)
    from t
$$;

-- Bebas? g = mj__grid(), alive = ubin yang masih ada (indeks 1..n).
create or replace function public.mj__free(g integer[], alive boolean[], i integer) returns boolean
language sql immutable as $$
  select alive[i]
     and (g[i][4] = 0 or not alive[g[i][4]])
     and (g[i][5] = 0 or g[i][6] = 0 or not alive[g[i][5]] or not alive[g[i][6]])
$$;

-- Bagikan papan: lepas pasangan bebas acak dari papan penuh (urutan lepas = jawaban),
-- lalu beri gambar yang sama ke tiap pasangan. Karena itu papan pasti bisa diselesaikan.
create or replace function public.mj__deal() returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  p integer[] := mj__grid(); n integer := array_length(p, 1);
  kinds text[]; faces text[] := array_fill(''::text, array[n]); alive boolean[];
  free_i integer[]; a integer; b integer; k integer; try integer; ok boolean; sol jsonb; board jsonb := '[]'::jsonb;
begin
  -- 34 jenis ubin: karakter (k), bambu (b), bulat (d) 1-9, angin (w) 1-4, naga (n) 1-3
  select array_agg(s || g order by s, g) into kinds
    from unnest(array['k','b','d']) s, generate_series(1,9) g;
  kinds := kinds || array['w1','w2','w3','w4','n1','n2','n3'];
  -- 40 pasangan: tiap jenis sekali + 6 jenis acak dua kali, diacak
  select array_agg(f order by random()) into kinds from (
    select unnest(kinds) f union all (select f from unnest(kinds) f order by random() limit (n / 2 - 34))) t;

  for try in 1..200 loop
    alive := array_fill(true, array[n]); sol := '[]'::jsonb; ok := true;
    for k in 1..n / 2 loop
      select array_agg(i order by random()) into free_i from generate_series(1, n) i where mj__free(p, alive, i);
      if coalesce(array_length(free_i, 1), 0) < 2 then ok := false; exit; end if;
      a := free_i[1]; b := free_i[2];
      alive[a] := false; alive[b] := false;
      faces[a] := kinds[k]; faces[b] := kinds[k];
      sol := sol || jsonb_build_array(jsonb_build_array(a - 1, b - 1));
    end loop;
    exit when ok;
  end loop;
  if not ok then raise exception 'Papan gagal dibuat. Coba lagi.'; end if;
  for k in 1..n loop
    board := board || jsonb_build_array(jsonb_build_array(p[k][1], p[k][2], p[k][3], faces[k]));
  end loop;
  return jsonb_build_object('board', board, 'solution', sol);
end $$;
revoke execute on function public.mj__deal() from public, anon, authenticated;

create or replace function public.mj__today() returns date
language sql stable as $$ select (now() at time zone 'Asia/Makassar')::date $$;

create or replace function public.mj__month_start() returns timestamptz
language sql stable as $$
  select date_trunc('month', now() at time zone 'Asia/Makassar') at time zone 'Asia/Makassar' $$;

create or replace function public.mj__audit(p_action text, p_detail jsonb) returns void
language sql security definer set search_path = public as $$
  insert into mj_audit(by_user, action, detail) values (auth.uid(), p_action, coalesce(p_detail, '{}'::jsonb)) $$;
revoke execute on function public.mj__audit(text, jsonb) from public, anon, authenticated;

-- Bentuk permainan yang boleh dilihat HP (tanpa jawaban)
create or replace function public.mj__out(g mj_games) returns jsonb
language sql stable as $$
  select jsonb_build_object('id', g.id, 'mode', g.mode, 'board', g.board, 'status', g.status,
    'started_at', g.started_at, 'finished_at', g.finished_at, 'pairs', g.pairs, 'cleared', g.cleared,
    'seconds', g.seconds, 'score', g.score, 'flag', g.flag, 'reward_code', g.reward_code,
    'reward_note', g.reward_note, 'now', now()) $$;

-- ---------- Foto bukti QRIS (bucket privat) ----------
-- Member hanya mengunggah ke foldernya sendiri; yang bisa melihat: member itu dan staf toko.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('bukti-game', 'bukti-game', false, 204800, '{image/jpeg}')
on conflict (id) do update set public = false, file_size_limit = 204800, allowed_mime_types = '{image/jpeg}';
drop policy if exists mj_bukti_unggah on storage.objects;
create policy mj_bukti_unggah on storage.objects for insert to authenticated
  with check (bucket_id = 'bukti-game' and (storage.foldername(name))[1] = auth.uid()::text
              and exists (select 1 from public.kk_members where user_id = auth.uid()));
drop policy if exists mj_bukti_baca on storage.objects;
create policy mj_bukti_baca on storage.objects for select to authenticated
  using (bucket_id = 'bukti-game' and ((storage.foldername(name))[1] = auth.uid()::text or public.kk_is_staff()));

-- Status kunci satu game untuk satu member.
create or replace function public.mj__gate(p_me uuid, p_game text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('game', g.game, 'name', g.name, 'locked', g.locked,
    'price_points', g.price_points, 'price_rp', g.price_rp, 'days', g.days,
    'open', not g.locked or a.id is not null,
    'until', a.valid_until,
    'pending', (select jsonb_build_object('id', p.id, 'at', p.created_at, 'amount_rp', p.amount_rp)
                  from mj_passes p where p.member_id = p_me and p.game = g.game and p.status = 'menunggu'
                 order by p.created_at desc limit 1),
    'rejected', (select case when p.status = 'ditolak' then jsonb_build_object('at', p.decided_at, 'note', p.note) end
                  from mj_passes p where p.member_id = p_me and p.game = g.game
                 order by p.created_at desc limit 1))
  from mj_gates g
  left join lateral (select p.id, p.valid_until from mj_passes p
                      where p.member_id = p_me and p.game = g.game and p.status = 'aktif'
                        and (p.valid_until is null or p.valid_until > now())
                        and (not g.per_room or p.used_room is null)   -- kredit room yang belum dipakai
                      order by p.valid_until desc nulls first limit 1) a on true
  where g.game = p_game $$;

-- ---------- Fungsi member ----------
create or replace function public.mj_me() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s mj_settings; me uuid := auth.uid(); m kk_members;
begin
  select * into m from kk_members where user_id = me;
  if not found then raise exception 'Masuk sebagai member dulu'; end if;
  select * into s from mj_settings where id = 1;
  return jsonb_build_object(
    'enabled', coalesce(s.enabled, false),
    'blocked', exists (select 1 from mj_blocks where member_id = me),
    'nickname', m.nickname,
    'ranked_per_day', coalesce(s.ranked_per_day, 0),
    'ranked_today', (select count(*) from mj_games where member_id = me and mode = 'harian' and day = mj__today()),
    'reward_on', coalesce(s.reward_on, false) and coalesce(s.reward_quota_month, 0) > 0,
    'reward_min_score', s.reward_min_score,
    'reward_item', s.reward_item,
    'reward_left_month', greatest(coalesce(s.reward_quota_month, 0) -
       (select count(*) from mj_games where reward_code is not null and finished_at >= mj__month_start()), 0),
    'eligible', m.trx > 0,
    'bank', m.bank,
    'gate', mj__gate(me, 'mahjong'),
    'max_seconds', s.max_seconds,
    'best_month', (select max(score) from mj_games where member_id = me and mode = 'harian' and cleared
                     and flag is null and finished_at >= mj__month_start()),
    'open', (select mj__out(g) from mj_games g where g.member_id = me and g.status = 'main'
               and g.started_at > now() - make_interval(secs => s.max_seconds) order by g.started_at desc limit 1),
    'recent', coalesce((select jsonb_agg(x order by x->>'started_at' desc) from (
       select jsonb_build_object('mode', mode, 'status', status, 'score', score, 'seconds', seconds, 'pairs', pairs,
              'cleared', cleared, 'started_at', started_at, 'reward_code', reward_code) x
         from mj_games where member_id = me and status <> 'main' order by started_at desc limit 10) r), '[]'::jsonb));
end $$;

create or replace function public.mj_start(p_id uuid, p_mode text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s mj_settings; me uuid := auth.uid(); m kk_members; g mj_games; d jsonb; used integer;
begin
  if p_id is null then raise exception 'Permintaan tidak valid'; end if;
  if p_mode not in ('latihan','harian') then raise exception 'Mode tidak dikenal'; end if;
  select * into m from kk_members where user_id = me for update;   -- satu permintaan per member sekaligus
  if not found then raise exception 'Masuk sebagai member dulu'; end if;

  select * into g from mj_games where id = p_id;
  if found then
    if g.member_id <> me then raise exception 'Permintaan tidak valid'; end if;
    return mj__out(g);                                              -- kiriman ulang: permainan yang sama
  end if;

  select * into s from mj_settings where id = 1;
  if not coalesce(s.enabled, false) then raise exception 'Mahjong Koi sedang ditutup'; end if;
  if exists (select 1 from mj_blocks where member_id = me) then raise exception 'Akses Mahjong Koi untuk akun ini dihentikan. Hubungi toko.'; end if;
  if not coalesce((mj__gate(me, 'mahjong')->>'open')::boolean, true) then
    raise exception 'Mahjong Koi terkunci. Buka dulu dengan poin atau QRIS.';
  end if;

  -- permainan lama yang ditinggal: kedaluwarsa
  update mj_games set status = 'kedaluwarsa', finished_at = now()
   where member_id = me and status = 'main' and started_at < now() - make_interval(secs => s.max_seconds);

  if p_mode = 'harian' then
    select count(*) into used from mj_games where member_id = me and mode = 'harian' and day = mj__today();
    if used >= s.ranked_per_day then raise exception 'Jatah main harian habis. Coba lagi besok, atau main latihan.'; end if;
  end if;

  d := mj__deal();
  insert into mj_games(id, member_id, mode, board, solution) values (p_id, me, p_mode, d->'board', d->'solution')
    returning * into g;
  return mj__out(g);
end $$;

-- p_moves: [[i,j], ...] indeks ubin (mulai 0) yang dipasangkan, urut. p_give_up: berhenti sebelum selesai.
create or replace function public.mj_finish(p_id uuid, p_moves jsonb, p_give_up boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s mj_settings; me uuid := auth.uid(); m kk_members; g mj_games;
  p integer[] := mj__grid(); n integer := array_length(p, 1); alive boolean[]; faces text[];
  mv jsonb; a integer; b integer; cnt integer := 0; bad text := null; secs integer; sc integer;
  v_code text := null; v_note text := null; v_flag text := null; used_m integer; used_all integer;
begin
  -- urutan kunci sama dengan mj_start (member dulu, lalu permainan, lalu pengaturan): tanpa deadlock
  select * into m from kk_members where user_id = me for update;
  if not found then raise exception 'Masuk sebagai member dulu'; end if;
  select * into g from mj_games where id = p_id for update;
  if not found or g.member_id is distinct from me then raise exception 'Permainan tidak ditemukan'; end if;
  if g.status <> 'main' then return mj__out(g); end if;               -- sudah selesai: hasil yang sama, hadiah tidak dobel
  select * into s from mj_settings where id = 1 for update;           -- kuota hadiah: satu per satu

  secs := greatest(floor(extract(epoch from now() - g.started_at))::integer, 0);
  if secs > s.max_seconds then
    update mj_games set status = 'kedaluwarsa', finished_at = now(), seconds = secs where id = g.id returning * into g;
    return mj__out(g);
  end if;

  p_moves := coalesce(p_moves, '[]'::jsonb);
  if jsonb_typeof(p_moves) <> 'array' then bad := 'langkah tidak sah';
  elsif jsonb_array_length(p_moves) > n / 2 then bad := 'langkah tidak sah';
  else
    alive := array_fill(true, array[n]);
    select array_agg(e->>3 order by o) into faces from jsonb_array_elements(g.board) with ordinality t(e, o);
    for mv in select value from jsonb_array_elements(p_moves) loop
      -- cek bertahap (Postgres tidak menjamin urutan evaluasi OR)
      if jsonb_typeof(mv) <> 'array' then bad := 'langkah tidak sah'; exit; end if;
      if jsonb_array_length(mv) <> 2 or jsonb_typeof(mv->0) <> 'number' or jsonb_typeof(mv->1) <> 'number' then
        bad := 'langkah tidak sah'; exit; end if;
      if (mv->>0)::numeric % 1 <> 0 or (mv->>1)::numeric % 1 <> 0
         or abs((mv->>0)::numeric) > 1000 or abs((mv->>1)::numeric) > 1000 then bad := 'langkah tidak sah'; exit; end if;
      a := (mv->>0)::numeric::integer + 1; b := (mv->>1)::numeric::integer + 1;
      if a = b or a < 1 or b < 1 or a > n or b > n then bad := 'langkah tidak sah'; exit; end if;
      if faces[a] <> faces[b] or not mj__free(p, alive, a) or not mj__free(p, alive, b) then
        bad := 'langkah tidak sah'; exit; end if;
      alive[a] := false; alive[b] := false; cnt := cnt + 1;
    end loop;
  end if;

  if bad is not null then
    update mj_games set status = 'ditolak', finished_at = now(), moves = p_moves, seconds = secs, pairs = 0,
      cleared = false, score = 0, flag = bad where id = g.id returning * into g;
    return mj__out(g);
  end if;
  if cnt < n / 2 and not coalesce(p_give_up, false) then raise exception 'Papan belum selesai'; end if;

  sc := cnt * 10 + case when cnt = n / 2 then 1000 + greatest(0, 900 - secs) * 2 else 0 end;
  if cnt = n / 2 and secs < s.min_seconds then v_flag := 'terlalu cepat'; end if;

  -- Hadiah pasti: hanya mode harian, papan selesai, tanpa anomali, skor cukup, pernah belanja, dalam kuota.
  if g.mode = 'harian' and cnt = n / 2 then
    select count(*) into used_m from mj_games where member_id = me and reward_code is not null and finished_at >= mj__month_start();
    select count(*) into used_all from mj_games where reward_code is not null and finished_at >= mj__month_start();
    if not s.reward_on or s.reward_quota_month = 0 then v_note := null;
    elsif v_flag is not null then v_note := 'Tidak ada hadiah: permainan ditandai untuk diperiksa.';
    elsif sc < s.reward_min_score then v_note := 'Skor belum mencapai ' || s.reward_min_score || ' untuk hadiah.';
    elsif m.trx < 1 then v_note := 'Hadiah untuk member yang sudah pernah memasukkan nota belanja.';
    elsif used_m >= s.reward_per_member_month then v_note := 'Hadiah bulan ini untukmu sudah diambil.';
    elsif used_all >= s.reward_quota_month then v_note := 'Kuota hadiah bulan ini sudah habis.';
    else v_code := kk__give_bonus(me, s.reward_item);
    end if;
  end if;

  update mj_games set status = case when cnt = n / 2 then 'selesai' else 'menyerah' end, finished_at = now(),
    moves = p_moves, pairs = cnt, cleared = (cnt = n / 2), seconds = secs, score = sc, flag = v_flag,
    reward_code = v_code, reward_note = v_note where id = g.id returning * into g;
  return mj__out(g);
end $$;

-- Peringkat bulanan (WITA): skor terbaik tiap member di mode harian, papan selesai, tanpa anomali.
create or replace function public.mj_board(p_month date default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  d date := date_trunc('month', coalesce(p_month, mj__today()));
  a timestamptz := d::timestamp at time zone 'Asia/Makassar';
  b timestamptz := (d + interval '1 month')::timestamp at time zone 'Asia/Makassar';
  me uuid := auth.uid();
begin
  return jsonb_build_object('month', d, 'rows', coalesce((
    select jsonb_agg(row_to_json(x) order by x.v desc, x.t) from (
      select case when m.show_on_board or m.user_id = me then m.nickname else 'Teman Koi' end n,
             max(g.score) v, min(g.seconds) t, m.user_id = me me
        from mj_games g join kk_members m on m.user_id = g.member_id
       where g.mode = 'harian' and g.cleared and g.flag is null and g.finished_at >= a and g.finished_at < b
         and not exists (select 1 from mj_blocks k where k.member_id = g.member_id)
       group by m.user_id order by max(g.score) desc, min(g.seconds) limit 20) x), '[]'::jsonb));
end $$;

-- ---------- Buka kunci (member) ----------
-- Tukar poin: langsung terbuka. Poin dipotong dari poin Kolam Koi (kk_members.bank).
create or replace function public.mj_unlock_points(p_id uuid, p_game text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); m kk_members; g mj_gates; p mj_passes;
begin
  if p_id is null then raise exception 'Permintaan tidak valid'; end if;
  select * into m from kk_members where user_id = me for update;   -- satu permintaan per member sekaligus
  if not found then raise exception 'Masuk sebagai member dulu'; end if;
  select * into p from mj_passes where id = p_id;
  if found then
    if p.member_id <> me then raise exception 'Permintaan tidak valid'; end if;
    return mj__gate(me, p.game) || jsonb_build_object('bank', m.bank);   -- kiriman ulang
  end if;
  select * into g from mj_gates where game = p_game;
  if not found then raise exception 'Game tidak dikenal'; end if;
  if exists (select 1 from mj_blocks where member_id = me) then raise exception 'Akses game untuk akun ini dihentikan. Hubungi toko.'; end if;
  if not g.locked then raise exception 'Game ini tidak dikunci'; end if;
  if g.price_points is null then raise exception 'Game ini tidak bisa dibuka dengan poin'; end if;
  if (mj__gate(me, g.game)->>'open')::boolean then raise exception 'Game ini sudah terbuka untukmu'; end if;
  if m.bank < g.price_points then raise exception 'Poin belum cukup (perlu %, punya %)', g.price_points, m.bank; end if;
  update kk_members set bank = bank - g.price_points where user_id = me;
  insert into mj_passes(id, member_id, game, via, points, status, decided_at, valid_until)
    values (p_id, me, g.game, 'poin', g.price_points, 'aktif', now(),
            case when g.days is null then null else now() + make_interval(days => g.days) end);
  return mj__gate(me, g.game) || jsonb_build_object('bank', m.bank - g.price_points);
end $$;

-- QRIS: member bayar ke QRIS toko, unggah foto bukti, lalu kasir/pemilik menyetujui (mj_pass_decide).
create or replace function public.mj_unlock_qris(p_id uuid, p_game text, p_proof text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); m kk_members; g mj_gates; p mj_passes;
begin
  if p_id is null then raise exception 'Permintaan tidak valid'; end if;
  select * into m from kk_members where user_id = me for update;
  if not found then raise exception 'Masuk sebagai member dulu'; end if;
  select * into p from mj_passes where id = p_id;
  if found then
    if p.member_id <> me then raise exception 'Permintaan tidak valid'; end if;
    return mj__gate(me, p.game);
  end if;
  select * into g from mj_gates where game = p_game;
  if not found then raise exception 'Game tidak dikenal'; end if;
  if exists (select 1 from mj_blocks where member_id = me) then raise exception 'Akses game untuk akun ini dihentikan. Hubungi toko.'; end if;
  if not g.locked then raise exception 'Game ini tidak dikunci'; end if;
  if g.price_rp is null then raise exception 'Game ini tidak bisa dibuka dengan QRIS'; end if;
  if (mj__gate(me, g.game)->>'open')::boolean then raise exception 'Game ini sudah terbuka untukmu'; end if;
  if exists (select 1 from mj_passes where member_id = me and game = g.game and status = 'menunggu') then
    raise exception 'Bukti pembayaranmu masih dicek kasir. Tunggu sebentar.';
  end if;
  if p_proof is null or p_proof !~ ('^' || me::text || '/[A-Za-z0-9_-]{1,64}\.jpg$')
     or not exists (select 1 from storage.objects o where o.bucket_id = 'bukti-game' and o.name = p_proof) then
    raise exception 'Foto bukti belum terunggah. Coba kirim lagi.';
  end if;
  if exists (select 1 from mj_passes where proof = p_proof) then raise exception 'Foto bukti ini sudah pernah dikirim'; end if;
  insert into mj_passes(id, member_id, game, via, amount_rp, proof) values (p_id, me, g.game, 'qris', g.price_rp, p_proof);
  return mj__gate(me, g.game);
end $$;

-- Pakai kode akses. Tidak memakai kode kalau game sudah terbuka untuk member ini.
create or replace function public.mj_code_use(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); m kk_members; c mj_codes; v text := upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g'));
begin
  select * into m from kk_members where user_id = me for update;
  if not found then raise exception 'Masuk sebagai member dulu'; end if;
  if v !~ '^MJ-' then v := 'MJ-' || v; end if;
  select * into c from mj_codes where code = v for update;
  if not found or not c.active or (c.expires_at is not null and c.expires_at < now()) then
    raise exception 'Kode tidak berlaku. Periksa lagi hurufnya.';
  end if;
  if exists (select 1 from mj_blocks where member_id = me) then raise exception 'Akses game untuk akun ini dihentikan. Hubungi toko.'; end if;
  if exists (select 1 from mj_passes where member_id = me and code = c.code) then raise exception 'Kode ini sudah kamu pakai'; end if;
  if c.used >= c.max_uses then raise exception 'Kode ini sudah habis dipakai'; end if;
  if exists (select 1 from mj_passes where member_id = me and game = c.game and status = 'aktif'
               and (valid_until is null or valid_until > now())
               and (used_room is null or not (select per_room from mj_gates where game = c.game))) then
    raise exception 'Game ini sudah terbuka untukmu. Simpan kodenya untuk orang lain.';
  end if;
  update mj_codes set used = used + 1 where code = c.code;
  insert into mj_passes(id, member_id, game, via, code, status, decided_at, valid_until)
    values (gen_random_uuid(), me, c.game, 'kode', c.code, 'aktif', now(),
            case when c.days is null then null else now() + make_interval(days => c.days) end);
  return mj__gate(me, c.game);
end $$;

-- ---------- Cek bukti QRIS (semua staf: kasir & pemilik) ----------
create or replace function public.mj_pass_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus staf toko'; end if;
  return jsonb_build_object(
    'pending', coalesce((select jsonb_agg(x order by x->>'at') from (
       select jsonb_build_object('id', p.id, 'at', p.created_at, 'game', g.name, 'amount_rp', p.amount_rp,
              'proof', p.proof, 'nickname', m.nickname, 'phone', m.phone) x
         from mj_passes p join kk_members m on m.user_id = p.member_id join mj_gates g on g.game = p.game
        where p.status = 'menunggu' order by p.created_at limit 50) a), '[]'::jsonb),
    'recent', coalesce((select jsonb_agg(x order by x->>'at' desc) from (
       select jsonb_build_object('at', p.decided_at, 'game', g.name, 'via', p.via, 'status', p.status,
              'amount_rp', p.amount_rp, 'points', p.points, 'note', p.note, 'nickname', m.nickname, 'phone', m.phone,
              'by', s.name) x
         from mj_passes p join kk_members m on m.user_id = p.member_id join mj_gates g on g.game = p.game
         left join kk_staff s on s.user_id = p.decided_by
        where p.status <> 'menunggu' order by p.decided_at desc limit 20) b), '[]'::jsonb));
end $$;

create or replace function public.mj_pass_decide(p_id uuid, p_ok boolean, p_note text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare p mj_passes; v_days integer;
begin
  if not kk_is_staff() then raise exception 'Khusus staf toko'; end if;
  if p_ok is null then raise exception 'Permintaan tidak valid'; end if;
  select * into p from mj_passes where id = p_id for update;
  if not found then raise exception 'Pengajuan tidak ditemukan'; end if;
  if p.status <> 'menunggu' then raise exception 'Pengajuan ini sudah diputuskan'; end if;
  if not p_ok and length(trim(coalesce(p_note, ''))) < 3 then raise exception 'Tulis alasan penolakan (minimal 3 huruf)'; end if;
  select days into v_days from mj_gates where game = p.game;
  update mj_passes set status = case when p_ok then 'aktif' else 'ditolak' end,
         note = nullif(left(trim(coalesce(p_note, '')), 200), ''), decided_at = now(), decided_by = auth.uid(),
         valid_until = case when p_ok and v_days is not null then now() + make_interval(days => v_days) end
   where id = p_id returning * into p;
  perform mj__audit(case when p_ok then 'qris_setuju' else 'qris_tolak' end,
    jsonb_build_object('id', p_id, 'amount_rp', p.amount_rp, 'note', p.note));
  return jsonb_build_object('id', p.id, 'status', p.status);
end $$;

-- ---------- Fungsi pemilik (wajib verifikasi 2 langkah) ----------
create or replace function public.mj_admin() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s mj_settings; t date := mj__today(); mon timestamptz := mj__month_start();
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  select * into s from mj_settings where id = 1;
  return jsonb_build_object(
    'settings', to_jsonb(s) - 'updated_by',
    'today', jsonb_build_object(
      'games', (select count(*) from mj_games where day = t),
      'players', (select count(distinct member_id) from mj_games where day = t),
      'cleared', (select count(*) from mj_games where day = t and cleared)),
    'month', jsonb_build_object(
      'games', (select count(*) from mj_games where started_at >= mon),
      'players', (select count(distinct member_id) from mj_games where started_at >= mon),
      'finished', (select count(*) from mj_games where started_at >= mon and status <> 'main'),
      'cleared', (select count(*) from mj_games where started_at >= mon and cleared),
      'expired', (select count(*) from mj_games where started_at >= mon and status = 'kedaluwarsa'),
      'avg_seconds', (select round(avg(seconds)) from mj_games where started_at >= mon and cleared),
      'harian', (select count(*) from mj_games where started_at >= mon and mode = 'harian'),
      'latihan', (select count(*) from mj_games where started_at >= mon and mode = 'latihan'),
      'rewards', (select count(*) from mj_games where reward_code is not null and finished_at >= mon)),
    'flagged', coalesce((select jsonb_agg(x order by x->>'at' desc) from (
       select jsonb_build_object('at', g.finished_at, 'flag', g.flag, 'score', g.score, 'seconds', g.seconds,
              'mode', g.mode, 'nickname', m.nickname, 'phone', m.phone) x
         from mj_games g join kk_members m on m.user_id = g.member_id
        where g.flag is not null order by g.finished_at desc limit 30) f), '[]'::jsonb),
    'rewards', coalesce((select jsonb_agg(x order by x->>'at' desc) from (
       select jsonb_build_object('at', g.finished_at, 'code', g.reward_code, 'score', g.score,
              'nickname', m.nickname, 'phone', m.phone, 'used', e.used_at is not null) x
         from mj_games g join kk_members m on m.user_id = g.member_id
         left join kk_exchanges e on e.code = g.reward_code
        where g.reward_code is not null and g.finished_at >= mon order by g.finished_at desc limit 50) r), '[]'::jsonb),
    'blocked', coalesce((select jsonb_agg(jsonb_build_object('phone', m.phone, 'nickname', m.nickname,
              'reason', k.reason, 'at', k.at) order by k.at desc)
         from mj_blocks k join kk_members m on m.user_id = k.member_id), '[]'::jsonb),
    'gates', coalesce((select jsonb_agg(to_jsonb(g) - 'updated_by' order by g.game) from mj_gates g), '[]'::jsonb),
    'codes', coalesce((select jsonb_agg(x order by x->>'created_at' desc) from (
       select to_jsonb(c) - 'created_by' x from mj_codes c order by c.created_at desc limit 30) k), '[]'::jsonb),
    'passes', jsonb_build_object(
      'pending', (select count(*) from mj_passes where status = 'menunggu'),
      'poin_month', (select count(*) from mj_passes where via = 'poin' and status = 'aktif' and created_at >= mon),
      'points_month', (select coalesce(sum(points), 0) from mj_passes where via = 'poin' and status = 'aktif' and created_at >= mon),
      'qris_month', (select count(*) from mj_passes where via = 'qris' and status = 'aktif' and decided_at >= mon),
      'rp_month', (select coalesce(sum(amount_rp), 0) from mj_passes where via = 'qris' and status = 'aktif' and decided_at >= mon)));
end $$;

-- Buat kode akses (pemilik). p: {"days":7,"max_uses":1,"note":"tes pemilik","expires_days":30}
create or replace function public.mj_code_make(p_game text, p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k text; c mj_codes; v_exp integer;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if jsonb_typeof(p) <> 'object' then raise exception 'Pengaturan tidak valid'; end if;
  for k in select jsonb_object_keys(p) loop
    if k not in ('days','max_uses','note','expires_days') then raise exception 'Pengaturan % tidak dikenal', k; end if;
  end loop;
  if not exists (select 1 from mj_gates where game = p_game) then raise exception 'Game tidak dikenal'; end if;
  v_exp := nullif(p->>'expires_days', '')::integer;
  if v_exp is not null and v_exp not between 1 and 3650 then raise exception 'Batas pakai kode 1-3650 hari'; end if;
  insert into mj_codes(code, game, days, max_uses, note, expires_at, created_by)
    values ('MJ-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)), p_game,
            nullif(p->>'days', '')::integer, coalesce(nullif(p->>'max_uses', '')::integer, 1),
            left(trim(coalesce(p->>'note', '')), 80),
            case when v_exp is null then null else now() + make_interval(days => v_exp) end, auth.uid())
    returning * into c;
  perform mj__audit('kode_buat', jsonb_build_object('code', c.code, 'max_uses', c.max_uses, 'days', c.days));
  return to_jsonb(c) - 'created_by';
end $$;

create or replace function public.mj_code_off(p_code text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  update mj_codes set active = false where code = p_code;
  if not found then raise exception 'Kode tidak ditemukan'; end if;
  perform mj__audit('kode_matikan', jsonb_build_object('code', p_code));
end $$;

-- p: {"locked":true,"price_points":50,"price_rp":5000,"days":30}. null = kosongkan harga/lama.
create or replace function public.mj_gate_set(p_game text, p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k text; g mj_gates;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if jsonb_typeof(p) <> 'object' then raise exception 'Pengaturan tidak valid'; end if;
  for k in select jsonb_object_keys(p) loop
    if k not in ('locked','price_points','price_rp','days') then raise exception 'Pengaturan % tidak dikenal', k; end if;
  end loop;
  update mj_gates set
    locked = case when p ? 'locked' then coalesce((p->>'locked')::boolean, false) else locked end,
    price_points = case when p ? 'price_points' then nullif(p->>'price_points', '')::integer else price_points end,
    price_rp = case when p ? 'price_rp' then nullif(p->>'price_rp', '')::integer else price_rp end,
    days = case when p ? 'days' then nullif(p->>'days', '')::integer else days end,
    updated_at = now(), updated_by = auth.uid()
  where game = p_game returning * into g;
  if not found then raise exception 'Game tidak dikenal'; end if;
  if g.locked and not g.per_room and g.price_points is null and g.price_rp is null then   -- room berbayar boleh hanya lewat kode
    raise exception 'Isi harga poin atau harga QRIS sebelum mengunci';
  end if;
  perform mj__audit('kunci', jsonb_build_object('game', p_game) || p);
  return to_jsonb(g) - 'updated_by';
end $$;

-- p: sebagian kunci mj_settings. Kunci yang tidak dikenal ditolak.
create or replace function public.mj_admin_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k text; s mj_settings;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if jsonb_typeof(p) <> 'object' then raise exception 'Pengaturan tidak valid'; end if;
  for k in select jsonb_object_keys(p) loop
    if k not in ('enabled','ranked_per_day','reward_on','reward_min_score','reward_item','reward_quota_month',
                 'reward_per_member_month','min_seconds','max_seconds') then
      raise exception 'Pengaturan % tidak dikenal', k;
    end if;
  end loop;
  if p ? 'reward_item' and length(trim(p->>'reward_item')) not between 3 and 80 then
    raise exception 'Nama hadiah 3-80 huruf';
  end if;
  update mj_settings set
    enabled = coalesce((p->>'enabled')::boolean, enabled),
    ranked_per_day = coalesce((p->>'ranked_per_day')::integer, ranked_per_day),
    reward_on = coalesce((p->>'reward_on')::boolean, reward_on),
    reward_min_score = coalesce((p->>'reward_min_score')::integer, reward_min_score),
    reward_item = coalesce(trim(p->>'reward_item'), reward_item),
    reward_quota_month = coalesce((p->>'reward_quota_month')::integer, reward_quota_month),
    reward_per_member_month = coalesce((p->>'reward_per_member_month')::integer, reward_per_member_month),
    min_seconds = coalesce((p->>'min_seconds')::integer, min_seconds),
    max_seconds = coalesce((p->>'max_seconds')::integer, max_seconds),
    updated_at = now(), updated_by = auth.uid()
  where id = 1 returning * into s;
  perform mj__audit('atur', p);
  return to_jsonb(s) - 'updated_by';
end $$;

-- Hentikan / buka akses Mahjong satu member (nomor 62...). Tidak menyentuh kartu, poin, atau voucher.
create or replace function public.mj_block(p_phone text, p_on boolean, p_reason text default '') returns void
language plpgsql security definer set search_path = public as $$
declare m kk_members;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  select * into m from kk_members where phone = p_phone;
  if not found then raise exception 'Nomor itu belum terdaftar sebagai member'; end if;
  if p_on then
    insert into mj_blocks(member_id, reason, by_user) values (m.user_id, left(coalesce(p_reason, ''), 200), auth.uid())
      on conflict (member_id) do update set reason = excluded.reason, by_user = excluded.by_user, at = now();
  else
    delete from mj_blocks where member_id = m.user_id;
  end if;
  perform mj__audit(case when p_on then 'blokir' else 'buka_blokir' end,
    jsonb_build_object('phone', p_phone, 'reason', p_reason));
end $$;

-- =====================================================================
-- MAHJONG 4 PEMAIN (aturan Hong Kong lengkap; 2-3 pemain pakai aturan Sanma: tanpa Karakter 2-8, tanpa chow)
-- - Tuan rumah membayar 1 room (kredit 'mahjong4': poin / QRIS / kode akses), teman member masuk gratis.
-- - Server memegang tembok & tangan semua pemain. HP hanya melihat tangannya sendiri.
-- - Skor hanya angka di dalam game: tidak bisa ditukar poin, voucher, atau uang. Tidak ada taruhan.
-- - Pemain yang diam: waktu habis -> ubin terakhir dibuang otomatis / klaim dilewati.
-- - Kursi kosong boleh diisi komputer (pemilik 24 Des 2026): dijalankan server, tidak pernah jadi tuan rumah, tanpa akun & tanpa kredit.
-- =====================================================================

create table if not exists public.mh_rooms(
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  host uuid not null references public.kk_members(user_id) on delete cascade,
  status text not null default 'lobi' check (status in ('lobi','main','selesai','batal')),
  max_hands integer not null default 4 check (max_hands between 1 and 32),
  min_faan integer not null default 0 check (min_faan between 0 and 5),
  hand_no integer not null default 0,
  round_wind smallint not null default 1,
  dealer smallint,
  version bigint not null default 1,
  pass_id uuid,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  ended_at timestamptz,
  updated_at timestamptz not null default now()
);
create table if not exists public.mh_seats(
  room_id uuid not null references public.mh_rooms(id) on delete cascade,
  seat smallint not null check (seat between 0 and 3),
  member_id uuid not null references public.kk_members(user_id) on delete cascade,
  score integer not null default 0,
  joined_at timestamptz not null default now(),
  primary key (room_id, seat),
  unique (room_id, member_id)
);
create index if not exists mh_seats_member on public.mh_seats(member_id);
-- Kursi komputer: member_id kosong, bot = nomor nama (mh__bot_nama). Tiap kursi tepat satu: orang atau komputer.
alter table public.mh_seats add column if not exists bot smallint;
alter table public.mh_seats alter column member_id drop not null;
alter table public.mh_seats drop constraint if exists mh_seats_isi;
alter table public.mh_seats add constraint mh_seats_isi check (num_nonnulls(member_id, bot) = 1 and bot between 1 and 3);
create unique index if not exists mh_seats_bot on public.mh_seats(room_id, bot);
-- Satu baris per room: keadaan tangan yang sedang dimainkan.
create table if not exists public.mh_hands(
  room_id uuid primary key references public.mh_rooms(id) on delete cascade,
  wall text[] not null,
  draw_pos integer not null,       -- ambil dari depan
  back_pos integer not null,       -- ubin pengganti (bunga/kong) dari belakang
  turn smallint,
  phase text not null check (phase in ('buang','klaim','selesai')),
  deadline timestamptz,
  last_draw text,
  kong_draw boolean not null default false,
  discard_tile text,
  discard_seat smallint,
  claim_kind text,                 -- 'buang' | 'rampok' (rampok kong)
  eligible smallint[] not null default '{}',
  claims jsonb not null default '{}'::jsonb,
  result jsonb
);
create table if not exists public.mh_hand_seats(
  room_id uuid not null references public.mh_rooms(id) on delete cascade,
  seat smallint not null,
  concealed text[] not null default '{}',
  melds jsonb not null default '[]'::jsonb,   -- [{"t":"C|P|K","k":"k3","o":true}]
  flowers text[] not null default '{}',
  discards text[] not null default '{}',
  primary key (room_id, seat)
);
create table if not exists public.mh_results(
  id bigserial primary key,
  room_id uuid not null references public.mh_rooms(id) on delete cascade,
  hand_no integer not null,
  winner smallint,
  from_seat smallint,
  self_draw boolean,
  faan integer,
  points integer,
  detail jsonb not null default '{}'::jsonb,
  at timestamptz not null default now()
);
alter table public.mh_rooms enable row level security;
alter table public.mh_seats enable row level security;
alter table public.mh_hands enable row level security;
alter table public.mh_hand_seats enable row level security;
alter table public.mh_results enable row level security;

-- ---------- Ubin ----------
-- Kode: k1-k9 karakter, b1-b9 bambu, d1-d9 bulat, w1-w4 angin (Timur..Utara), n1-n3 naga (merah, hijau, putih), f1-f8 bunga.
create or replace function public.mh__k(t text) returns integer
language sql immutable as $$
  select case left(t, 1) when 'k' then 0 when 'b' then 9 when 'd' then 18 when 'w' then 27 when 'n' then 31 end
         + substr(t, 2)::integer $$;
create or replace function public.mh__t(i integer) returns text
language sql immutable as $$
  select case when i <= 9 then 'k' || i when i <= 18 then 'b' || (i - 9) when i <= 27 then 'd' || (i - 18)
              when i <= 31 then 'w' || (i - 27) else 'n' || (i - 31) end $$;
create or replace function public.mh__sort(a text[]) returns text[]
language sql immutable as $$
  select coalesce(array_agg(x order by case when left(x, 1) = 'f' then 100 + substr(x, 2)::int else mh__k(x) end), '{}')
    from unnest(a) x $$;
create or replace function public.mh__counts(a text[]) returns integer[]
language sql immutable as $$
  select array_agg(coalesce(c.n, 0) order by g.i)
    from generate_series(1, 34) g(i)
    left join (select mh__k(x) i, count(*)::int n from unnest(a) x group by 1) c on c.i = g.i $$;
create or replace function public.mh__cnt(a text[], t text) returns integer
language sql immutable as $$ select count(*)::int from unnest(a) x where x = t $$;
-- Buang n ubin t dari daftar (galat kalau tidak cukup).
create or replace function public.mh__rm(a text[], t text, n integer) returns text[]
language plpgsql immutable as $$
declare o text[] := '{}'; x text; sisa integer := n;
begin
  foreach x in array coalesce(a, '{}') loop
    if x = t and sisa > 0 then sisa := sisa - 1; else o := o || x; end if;
  end loop;
  if sisa > 0 then raise exception 'Ubin tidak ada di tangan'; end if;
  return o;
end $$;

-- Semua cara menyusun hitungan ubin jadi set (C=chow, P=pung) + tepat satu pasang (E) bila need_pair.
create or replace function public.mh__sets(c integer[], need_pair boolean) returns setof text[]
language plpgsql immutable as $$
declare i integer; c2 integer[]; r text[];
begin
  select min(x) into i from generate_subscripts(c, 1) x where c[x] > 0;
  if i is null then
    if not need_pair then return next '{}'::text[]; end if;
    return;
  end if;
  if need_pair and c[i] >= 2 then
    c2 := c; c2[i] := c2[i] - 2;
    for r in select * from mh__sets(c2, false) loop return next array['E:' || mh__t(i)] || r; end loop;
  end if;
  if c[i] >= 3 then
    c2 := c; c2[i] := c2[i] - 3;
    for r in select * from mh__sets(c2, need_pair) loop return next array['P:' || mh__t(i)] || r; end loop;
  end if;
  if i <= 27 and (i - 1) % 9 <= 6 and c[i + 1] > 0 and c[i + 2] > 0 then
    c2 := c; c2[i] := c2[i] - 1; c2[i + 1] := c2[i + 1] - 1; c2[i + 2] := c2[i + 2] - 1;
    for r in select * from mh__sets(c2, need_pair) loop return next array['C:' || mh__t(i)] || r; end loop;
  end if;
  return;
end $$;

create or replace function public.mh__thirteen(c integer[]) returns boolean
language sql immutable as $$
  select (select bool_and(c[i] >= 1) from unnest(array[1,9,10,18,19,27,28,29,30,31,32,33,34]) i)
     and (select sum(x) from unnest(c) x) = 14
     and (select coalesce(sum(c[i]), 0) from generate_series(1, 34) i
           where i not in (1,9,10,18,19,27,28,29,30,31,32,33,34)) = 0 $$;

-- Hitung faan satu susunan. ctx: self, closed, seat_wind, round_wind, flowers[], kong_draw, robbed, last_tile.
create or replace function public.mh__faan(sets text[], ctx jsonb) returns jsonb
language plpgsql immutable as $$
declare
  it jsonb := '[]'; g text; ty text; t text; s text; v integer;
  nc integer := 0; np integer := 0; pair text := ''; suits text[] := '{}'; hon boolean := false;
  term_only boolean := true; th_only boolean := true; dp integer := 0; wp integer := 0;
  sw text := 'w' || (ctx->>'seat_wind'); rw text := 'w' || (ctx->>'round_wind'); swn integer := (ctx->>'seat_wind')::int;
  fl text[] := coalesce((select array_agg(x) from jsonb_array_elements_text(ctx->'flowers') x), '{}');
  m integer;
begin
  foreach g in array sets loop
    ty := split_part(g, ':', 1); t := split_part(g, ':', 2); s := left(t, 1); v := substr(t, 2)::int;
    if ty = 'C' then nc := nc + 1; elsif ty in ('P','K') then np := np + 1; else pair := t; end if;
    if s in ('k','b','d') then
      if not s = any(suits) then suits := suits || s; end if;
      if ty = 'C' or v not in (1, 9) then term_only := false; th_only := false; end if;
    else
      hon := true; term_only := false;
    end if;
    if ty in ('P','K') and s = 'n' then dp := dp + 1; end if;
    if ty in ('P','K') and s = 'w' then wp := wp + 1; end if;
    if ty in ('P','K') and t = sw then it := it || jsonb_build_array(jsonb_build_array('Angin kursi', 1)); end if;
    if ty in ('P','K') and t = rw then it := it || jsonb_build_array(jsonb_build_array('Angin ronde', 1)); end if;
  end loop;
  if (ctx->>'self')::boolean then it := it || jsonb_build_array(jsonb_build_array('Menang sendiri', 1)); end if;
  if (ctx->>'closed')::boolean and not (ctx->>'self')::boolean then it := it || jsonb_build_array(jsonb_build_array('Tangan tertutup', 1)); end if;
  if nc = 4 then it := it || jsonb_build_array(jsonb_build_array('Semua chow', 1)); end if;
  if np = 4 then it := it || jsonb_build_array(jsonb_build_array('Semua pung', 3)); end if;
  if cardinality(suits) = 0 then it := it || jsonb_build_array(jsonb_build_array('Semua honor', 10));
  elsif cardinality(suits) = 1 and hon then it := it || jsonb_build_array(jsonb_build_array('Satu jenis campur', 3));
  elsif cardinality(suits) = 1 then it := it || jsonb_build_array(jsonb_build_array('Satu jenis murni', 7)); end if;
  if term_only then it := it || jsonb_build_array(jsonb_build_array('Semua ujung', 10));
  elsif th_only and hon and cardinality(suits) > 0 then it := it || jsonb_build_array(jsonb_build_array('Ujung dan honor', 4)); end if;
  if dp = 3 then it := it || jsonb_build_array(jsonb_build_array('Tiga naga besar', 8));
  elsif dp = 2 and left(pair, 1) = 'n' then it := it || jsonb_build_array(jsonb_build_array('Tiga naga kecil', 5)); end if;
  if dp > 0 then it := it || jsonb_build_array(jsonb_build_array('Pung naga', dp)); end if;
  if wp = 4 then it := it || jsonb_build_array(jsonb_build_array('Empat angin besar', 13));
  elsif wp = 3 and left(pair, 1) = 'w' then it := it || jsonb_build_array(jsonb_build_array('Empat angin kecil', 10)); end if;
  if cardinality(fl) = 0 then it := it || jsonb_build_array(jsonb_build_array('Tanpa bunga', 1));
  else
    select count(*) into m from unnest(fl) x where substr(x, 2)::int in (swn, swn + 4);
    if m > 0 then it := it || jsonb_build_array(jsonb_build_array('Bunga kursi', m)); end if;
    if array['f1','f2','f3','f4'] <@ fl then it := it || jsonb_build_array(jsonb_build_array('Satu set bunga', 2)); end if;
    if array['f5','f6','f7','f8'] <@ fl then it := it || jsonb_build_array(jsonb_build_array('Satu set musim', 2)); end if;
  end if;
  if (ctx->>'kong_draw')::boolean then it := it || jsonb_build_array(jsonb_build_array('Menang dari ubin kong', 1)); end if;
  if (ctx->>'robbed')::boolean then it := it || jsonb_build_array(jsonb_build_array('Rampok kong', 1)); end if;
  if (ctx->>'last_tile')::boolean then it := it || jsonb_build_array(jsonb_build_array('Ubin terakhir', 1)); end if;
  return jsonb_build_object('faan', least(13, (select coalesce(sum((x->>1)::int), 0) from jsonb_array_elements(it) x)),
                            'items', it, 'sets', to_jsonb(sets));
end $$;

create or replace function public.mh__pts(f integer) returns integer
language sql immutable as $$ select (array[1,2,4,8,16,24,32,48,64,96,128,192,256,384])[least(greatest(f, 0), 13) + 1] $$;

-- ---------- Kursi ----------
create or replace function public.mh__order(p_room uuid) returns smallint[]
language sql stable as $$ select coalesce(array_agg(seat order by seat), '{}') from mh_seats where room_id = p_room $$;
create or replace function public.mh__next(o smallint[], s smallint) returns smallint
language sql immutable as $$ select o[(array_position(o, s) % cardinality(o)) + 1] $$;
-- Jarak giliran dari a ke b (0 = sama).
create or replace function public.mh__dist(o smallint[], a smallint, b smallint) returns integer
language sql immutable as $$ select (array_position(o, b) - array_position(o, a) + cardinality(o)) % cardinality(o) $$;
-- Angin kursi: 1 = Timur (bandar), lalu Selatan, Barat, Utara sesuai urutan duduk.
create or replace function public.mh__wind(p_room uuid, s smallint) returns integer
language sql stable as $$ select mh__dist(mh__order(p_room), r.dealer, s) + 1 from mh_rooms r where r.id = p_room $$;

-- Tangan menang? Kembalikan {faan, items, sets} terbaik, atau null.
create or replace function public.mh__win(p_room uuid, p_seat smallint, p_tiles text[], p_self boolean, p_robbed boolean)
returns jsonb language plpgsql stable as $$
declare r mh_rooms; h mh_hands; hs mh_hand_seats; c integer[]; md text[]; d text[]; res jsonb; best jsonb; ctx jsonb;
begin
  if cardinality(p_tiles) % 3 <> 2 then return null; end if;
  select * into r from mh_rooms where id = p_room;
  select * into h from mh_hands where room_id = p_room;
  select * into hs from mh_hand_seats where room_id = p_room and seat = p_seat;
  select coalesce(array_agg((m->>'t') || ':' || (m->>'k')), '{}') into md from jsonb_array_elements(hs.melds) m;
  ctx := jsonb_build_object('self', p_self, 'closed', not exists (select 1 from jsonb_array_elements(hs.melds) m where (m->>'o')::boolean),
    'seat_wind', mh__wind(p_room, p_seat), 'round_wind', r.round_wind, 'flowers', to_jsonb(hs.flowers),
    'kong_draw', p_self and h.kong_draw, 'robbed', p_robbed, 'last_tile', h.draw_pos > h.back_pos);
  c := mh__counts(p_tiles);
  if cardinality(md) = 0 and mh__thirteen(c) then
    best := jsonb_build_object('faan', 13, 'items', jsonb_build_array(jsonb_build_array('Tiga belas yatim', 13)), 'sets', '[]'::jsonb);
  end if;
  for d in select * from mh__sets(c, true) loop
    res := mh__faan(d || md, ctx);
    if best is null or (res->>'faan')::int > (best->>'faan')::int then best := res; end if;
  end loop;
  if best is null or (best->>'faan')::int < r.min_faan then return null; end if;
  return best;
end $$;

-- ---------- Jalannya tangan ----------
create or replace function public.mh__deal(p_room uuid) returns void
language plpgsql as $$
declare r mh_rooms; o smallint[]; w text[]; dp integer := 1; bp integer; s smallint; hand text[]; fl text[]; x text; i integer; ld text;
begin
  select * into r from mh_rooms where id = p_room;
  o := mh__order(p_room);
  select array_agg(t order by gen_random_uuid()) into w from (
    -- 2-3 pemain (aturan Sanma): Karakter 2-8 tidak dipakai, tembok 116 ubin
    select s2 || g t from unnest(array['k','b','d']) s2, generate_series(1, 9) g, generate_series(1, 4)
     where cardinality(o) = 4 or s2 <> 'k' or g in (1, 9)
    union all select 'w' || g from generate_series(1, 4) g, generate_series(1, 4)
    union all select 'n' || g from generate_series(1, 3) g, generate_series(1, 4)
    union all select 'f' || g from generate_series(1, 8) g) z;
  bp := cardinality(w);
  delete from mh_hand_seats where room_id = p_room;
  for i in 0 .. cardinality(o) - 1 loop
    s := o[((array_position(o, r.dealer) - 1 + i) % cardinality(o)) + 1];
    hand := w[dp:dp + 12]; dp := dp + 13;
    if s = r.dealer then hand := hand || w[dp]; dp := dp + 1; end if;
    fl := '{}';
    loop
      exit when not exists (select 1 from unnest(hand) y where left(y, 1) = 'f');
      foreach x in array hand loop
        if left(x, 1) = 'f' then fl := fl || x; hand := mh__rm(hand, x, 1) || w[bp]; bp := bp - 1; end if;
      end loop;
    end loop;
    if s = r.dealer then ld := hand[cardinality(hand)]; end if;
    insert into mh_hand_seats(room_id, seat, concealed, flowers) values (p_room, s, hand, fl);
  end loop;
  insert into mh_hands(room_id, wall, draw_pos, back_pos, turn, phase, deadline, last_draw)
    values (p_room, w, dp, bp, r.dealer, 'buang', now() + interval '40 seconds', ld)
  on conflict (room_id) do update set wall = excluded.wall, draw_pos = excluded.draw_pos, back_pos = excluded.back_pos,
    turn = excluded.turn, phase = 'buang', deadline = excluded.deadline, last_draw = excluded.last_draw, kong_draw = false,
    discard_tile = null, discard_seat = null, claim_kind = null, eligible = '{}', claims = '{}', result = null;
  update mh_rooms set hand_no = hand_no + 1 where id = p_room;
end $$;

-- Ambil satu ubin (bunga langsung disisihkan & diganti dari belakang). null = tembok habis.
create or replace function public.mh__draw(p_room uuid, p_seat smallint, p_back boolean) returns text
language plpgsql as $$
declare h mh_hands; t text; back boolean := p_back;
begin
  select * into h from mh_hands where room_id = p_room;
  loop
    if h.draw_pos > h.back_pos then
      update mh_hands set draw_pos = h.draw_pos, back_pos = h.back_pos where room_id = p_room;
      return null;
    end if;
    if back then t := h.wall[h.back_pos]; h.back_pos := h.back_pos - 1;
    else t := h.wall[h.draw_pos]; h.draw_pos := h.draw_pos + 1; end if;
    exit when left(t, 1) <> 'f';
    update mh_hand_seats set flowers = flowers || t where room_id = p_room and seat = p_seat;
    back := true;
  end loop;
  update mh_hands set draw_pos = h.draw_pos, back_pos = h.back_pos, last_draw = t where room_id = p_room;
  update mh_hand_seats set concealed = concealed || t where room_id = p_room and seat = p_seat;
  return t;
end $$;

create or replace function public.mh__end(p_room uuid, p_winner smallint, p_from smallint, p_self boolean, p_robbed boolean, p_tile text)
returns void language plpgsql as $$
declare r mh_rooms; hs mh_hand_seats; tiles text[]; res jsonb; p integer; o smallint[]; s smallint; pay jsonb := '{}'; n integer;
begin
  select * into r from mh_rooms where id = p_room;
  o := mh__order(p_room); n := cardinality(o);
  if p_winner is null then
    update mh_hands set phase = 'selesai', turn = null, deadline = now() + interval '20 seconds',
      result = jsonb_build_object('seri', true, 'dealer_stays', true) where room_id = p_room;
    insert into mh_results(room_id, hand_no, detail) values (p_room, r.hand_no, '{"seri": true}');
    return;
  end if;
  select * into hs from mh_hand_seats where room_id = p_room and seat = p_winner;
  tiles := hs.concealed || case when p_self then '{}'::text[] else array[p_tile] end;
  res := mh__win(p_room, p_winner, tiles, p_self, p_robbed);
  if res is null then raise exception 'Tangan belum menang'; end if;
  p := mh__pts((res->>'faan')::int);
  update mh_hand_seats set concealed = mh__sort(tiles) where room_id = p_room and seat = p_winner;
  foreach s in array o loop
    if s = p_winner then pay := pay || jsonb_build_object(s::text, p * (n - 1));
    elsif p_self then pay := pay || jsonb_build_object(s::text, -p);
    elsif s = p_from then pay := pay || jsonb_build_object(s::text, -p * (n - 1));
    else pay := pay || jsonb_build_object(s::text, 0); end if;
  end loop;
  update mh_seats set score = score + (pay->>seat::text)::int where room_id = p_room;
  res := res || jsonb_build_object('winner', p_winner, 'from', p_from, 'self', p_self, 'tile', p_tile,
    'points', p, 'pay', pay, 'hand', to_jsonb(mh__sort(tiles)), 'melds', hs.melds, 'flowers', to_jsonb(hs.flowers),
    'dealer_stays', p_winner = r.dealer);
  update mh_hands set phase = 'selesai', turn = null, deadline = now() + interval '20 seconds', result = res where room_id = p_room;
  insert into mh_results(room_id, hand_no, winner, from_seat, self_draw, faan, points, detail)
    values (p_room, r.hand_no, p_winner, p_from, p_self, (res->>'faan')::int, p, res);
end $$;

-- Mulai giliran seat: ambil ubin lalu harus membuang.
create or replace function public.mh__turn(p_room uuid, p_seat smallint, p_back boolean, p_kong boolean) returns void
language plpgsql as $$
begin
  if mh__draw(p_room, p_seat, p_back) is null then perform mh__end(p_room, null, null, false, false, null); return; end if;
  update mh_hands set turn = p_seat, phase = 'buang', deadline = now() + interval '40 seconds', kong_draw = p_kong,
    discard_tile = null, discard_seat = null, claim_kind = null, eligible = '{}', claims = '{}' where room_id = p_room;
end $$;

-- Pilihan yang sah untuk satu kursi saat ini. p_all: abaikan "sudah menjawab" (untuk menghitung siapa yang berhak klaim).
create or replace function public.mh__options(p_room uuid, p_seat smallint, p_all boolean default false) returns jsonb
language plpgsql stable as $$
declare h mh_hands; hs mh_hand_seats; o jsonb := '[]'; k integer; m jsonb; t text; v integer; st integer; c integer;
        sisa integer; seats smallint[];
begin
  select * into h from mh_hands where room_id = p_room;
  if not found then return o; end if;
  select * into hs from mh_hand_seats where room_id = p_room and seat = p_seat;
  if not found then return o; end if;
  sisa := h.back_pos - h.draw_pos + 1;
  if h.phase = 'buang' and h.turn = p_seat then
    o := o || '[{"a":"buang"}]'::jsonb;
    if h.last_draw is not null and mh__win(p_room, p_seat, hs.concealed, true, false) is not null then o := o || '[{"a":"menang"}]'::jsonb; end if;
    if sisa > 0 then
      for k in select distinct mh__k(x) from unnest(hs.concealed) x loop
        if mh__cnt(hs.concealed, mh__t(k)) = 4 then o := o || jsonb_build_array(jsonb_build_object('a', 'kong', 't', mh__t(k))); end if;
      end loop;
      for m in select * from jsonb_array_elements(hs.melds) loop
        if m->>'t' = 'P' and (m->>'k') = any(hs.concealed) then o := o || jsonb_build_array(jsonb_build_object('a', 'kong', 't', m->>'k')); end if;
      end loop;
    end if;
  elsif h.phase = 'klaim' and p_seat <> h.discard_seat and (p_all or not h.claims ? p_seat::text) then
    t := h.discard_tile;
    if mh__win(p_room, p_seat, hs.concealed || t, false, h.claim_kind = 'rampok') is not null then
      o := o || '[{"a":"menang"}]'::jsonb;
    end if;
    if h.claim_kind = 'buang' then
      c := mh__cnt(hs.concealed, t);
      if c >= 2 then o := o || '[{"a":"pung"}]'::jsonb; end if;
      if c >= 3 and sisa > 0 then o := o || jsonb_build_array(jsonb_build_object('a', 'kong', 't', t)); end if;
      seats := mh__order(p_room);
      if cardinality(seats) = 4 and left(t, 1) in ('k','b','d') and p_seat = mh__next(seats, h.discard_seat) then   -- 2-3 pemain: tanpa chow
        v := substr(t, 2)::int;
        for st in greatest(1, v - 2) .. least(7, v) loop
          if (select bool_and(i = v or left(t, 1) || i = any(hs.concealed)) from generate_series(st, st + 2) i) then
            o := o || jsonb_build_array(jsonb_build_object('a', 'chow', 't', left(t, 1) || st));
          end if;
        end loop;
      end if;
    end if;
    if jsonb_array_length(o) > 0 then o := o || '[{"a":"lewat"}]'::jsonb; end if;
  end if;
  return o;
end $$;

create or replace function public.mh__after_discard(p_room uuid, p_seat smallint, p_tile text, p_kind text) returns void
language plpgsql as $$
declare el smallint[];
begin
  update mh_hands set discard_tile = p_tile, discard_seat = p_seat, claim_kind = p_kind, claims = '{}', last_draw = null,
    phase = 'klaim', turn = null where room_id = p_room;
  select coalesce(array_agg(s), '{}') into el from unnest(mh__order(p_room)) s
   where s <> p_seat and jsonb_array_length(mh__options(p_room, s, true)) > 0;
  if cardinality(el) = 0 then
    if p_kind = 'rampok' then perform mh__turn(p_room, p_seat, true, true);
    else perform mh__turn(p_room, mh__next(mh__order(p_room), p_seat), false, false); end if;
  else
    update mh_hands set eligible = el, deadline = now() + interval '12 seconds' where room_id = p_room;
  end if;
end $$;

create or replace function public.mh__discard(p_room uuid, p_seat smallint, p_tile text) returns void
language plpgsql as $$
begin
  update mh_hand_seats set concealed = mh__rm(concealed, p_tile, 1), discards = discards || p_tile
   where room_id = p_room and seat = p_seat;
  perform mh__after_discard(p_room, p_seat, p_tile, 'buang');
end $$;

-- Putuskan klaim atas ubin buangan: menang > pung/kong > chow; sesama menang: yang paling dekat sesudah pembuang.
create or replace function public.mh__resolve(p_room uuid, p_force boolean) returns void
language plpgsql as $$
declare h mh_hands; o smallint[]; s smallint; a text; ct text; t text; d smallint; lain text[];
begin
  select * into h from mh_hands where room_id = p_room;
  if h.phase <> 'klaim' then return; end if;
  if not p_force and exists (select 1 from unnest(h.eligible) e where not h.claims ? e::text) then return; end if;
  o := mh__order(p_room); t := h.discard_tile; d := h.discard_seat;
  select k::smallint, v->>'a', v->>'t' into s, a, ct from jsonb_each(h.claims) j(k, v)
   where v->>'a' <> 'lewat'
   order by case v->>'a' when 'menang' then 0 when 'kong' then 1 when 'pung' then 1 else 2 end, mh__dist(o, d, k::smallint)
   limit 1;
  if s is null then
    if h.claim_kind = 'rampok' then perform mh__turn(p_room, d, true, true);
    else perform mh__turn(p_room, mh__next(o, d), false, false); end if;
    return;
  end if;
  if a = 'menang' then
    if h.claim_kind = 'rampok' then
      update mh_hand_seats set melds = (select jsonb_agg(case when m->>'t' = 'K' and m->>'k' = t then m || '{"t":"P"}' else m end)
                                          from jsonb_array_elements(melds) m)
       where room_id = p_room and seat = d;
    else
      update mh_hand_seats set discards = discards[1:cardinality(discards) - 1] where room_id = p_room and seat = d;
    end if;
    perform mh__end(p_room, s, d, false, h.claim_kind = 'rampok', t);
    return;
  end if;
  update mh_hand_seats set discards = discards[1:cardinality(discards) - 1] where room_id = p_room and seat = d;
  if a = 'pung' then
    update mh_hand_seats set concealed = mh__rm(concealed, t, 2), melds = melds || jsonb_build_array(jsonb_build_object('t', 'P', 'k', t, 'o', true))
     where room_id = p_room and seat = s;
  elsif a = 'kong' then
    update mh_hand_seats set concealed = mh__rm(concealed, t, 3), melds = melds || jsonb_build_array(jsonb_build_object('t', 'K', 'k', t, 'o', true))
     where room_id = p_room and seat = s;
    perform mh__turn(p_room, s, true, true);
    return;
  else  -- chow: ct = ubin awal urutan; ambil dua ubin lain dari tangan
    lain := array_remove(array[ct, left(ct, 1) || (substr(ct, 2)::int + 1), left(ct, 1) || (substr(ct, 2)::int + 2)], t);
    update mh_hand_seats set concealed = mh__rm(mh__rm(concealed, lain[1], 1), lain[2], 1),
       melds = melds || jsonb_build_array(jsonb_build_object('t', 'C', 'k', ct, 'o', true))
     where room_id = p_room and seat = s;
  end if;
  update mh_hands set turn = s, phase = 'buang', deadline = now() + interval '40 seconds', last_draw = null, kong_draw = false,
    discard_tile = null, discard_seat = null, claim_kind = null, eligible = '{}', claims = '{}' where room_id = p_room;
end $$;

-- Waktu habis: buang otomatis / lewati klaim / tangan berikutnya. Dipanggil dengan baris room terkunci.
create or replace function public.mh__tick(p_room uuid) returns boolean
language plpgsql as $$
declare r mh_rooms; h mh_hands; hs mh_hand_seats; t text; o smallint[]; nd smallint;
begin
  select * into r from mh_rooms where id = p_room;
  select * into h from mh_hands where room_id = p_room;
  if r.status <> 'main' or h.room_id is null or h.deadline is null or h.deadline > now() then return false; end if;
  if h.phase = 'buang' then
    select * into hs from mh_hand_seats where room_id = p_room and seat = h.turn;
    t := case when h.last_draw = any(hs.concealed) then h.last_draw else (mh__sort(hs.concealed))[cardinality(hs.concealed)] end;
    perform mh__discard(p_room, h.turn, t);
  elsif h.phase = 'klaim' then
    perform mh__resolve(p_room, true);
  else
    if r.hand_no >= r.max_hands then
      update mh_rooms set status = 'selesai', ended_at = now() where id = p_room;
      update mh_hands set deadline = null where room_id = p_room;
    else
      o := mh__order(p_room);
      if not coalesce((h.result->>'dealer_stays')::boolean, true) then
        nd := mh__next(o, r.dealer);
        update mh_rooms set dealer = nd, round_wind = case when nd = o[1] then round_wind % 4 + 1 else round_wind end where id = p_room;
      end if;
      perform mh__deal(p_room);
    end if;
  end if;
  return true;
end $$;

create or replace function public.mh__bump(p_room uuid) returns void
language sql as $$ update mh_rooms set version = version + 1, updated_at = now() where id = p_room $$;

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

-- Room yang masih hidup untuk member (lobi < 2 jam, main < 3 jam tanpa gerak).
create or replace function public.mh__active(p_me uuid) returns uuid
language sql stable as $$
  select r.id from mh_seats s join mh_rooms r on r.id = s.room_id
   where s.member_id = p_me and ((r.status = 'lobi' and r.updated_at > now() - interval '2 hours')
                              or (r.status = 'main' and r.updated_at > now() - interval '3 hours'))
   order by r.updated_at desc limit 1 $$;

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

create or replace function public.mh__member() returns uuid
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if not exists (select 1 from kk_members where user_id = me) then raise exception 'Masuk sebagai member dulu'; end if;
  if exists (select 1 from mj_blocks where member_id = me) then raise exception 'Akses game untuk akun ini dihentikan. Hubungi toko.'; end if;
  return me;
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

-- Tuan rumah memulai. Memakai 1 kredit Mahjong 4 Pemain (kecuali game sedang tidak dikunci pemilik).
create or replace function public.mh_room_start(p_room uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := mh__member(); r mh_rooms; g mj_gates; pid uuid;
begin
  perform 1 from kk_members where user_id = me for update;
  select * into r from mh_rooms where id = p_room for update;
  if not found or r.host <> me then raise exception 'Hanya tuan rumah yang bisa memulai'; end if;
  if r.status <> 'lobi' then raise exception 'Room ini sudah dimulai atau ditutup'; end if;
  if (select count(*) from mh_seats where room_id = p_room) < 2 then raise exception 'Butuh minimal 2 pemain'; end if;
  select * into g from mj_gates where game = 'mahjong4';
  if g.locked then
    select id into pid from mj_passes where member_id = me and game = 'mahjong4' and status = 'aktif' and used_room is null
      and (valid_until is null or valid_until > now()) order by created_at limit 1 for update;
    if pid is null then raise exception 'Belum ada kredit room. Buka dulu dengan poin, QRIS, atau kode.'; end if;
    update mj_passes set used_room = p_room where id = pid;
  end if;
  update mh_rooms set status = 'main', started_at = now(), dealer = (select min(seat) from mh_seats where room_id = p_room),
    round_wind = 1, pass_id = pid where id = p_room;
  perform mh__deal(p_room);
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

-- ---------- Hak akses ----------
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p
           where p.pronamespace = 'public'::regnamespace and (p.proname like 'mj\_%' or p.proname like 'mh\_%') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;
-- mj__* internal, sengaja tidak di-grant.
grant execute on function public.mj_me(), public.mj_start(uuid, text), public.mj_finish(uuid, jsonb, boolean),
  public.mj_board(date), public.mj_admin(), public.mj_admin_set(jsonb), public.mj_block(text, boolean, text),
  public.mj_unlock_points(uuid, text), public.mj_unlock_qris(uuid, text, text), public.mj_pass_list(),
  public.mj_pass_decide(uuid, boolean, text), public.mj_gate_set(text, jsonb),
  public.mj_code_use(text), public.mj_code_make(text, jsonb), public.mj_code_off(text),
  public.mh_me(), public.mh_room_create(integer, integer), public.mh_room_join(text), public.mh_room_leave(uuid),
  public.mh_room_start(uuid), public.mh_state(uuid, bigint), public.mh_act(uuid, bigint, jsonb),
  public.mh_room_bot(uuid, boolean)
  to authenticated;

do $$ declare t record; begin
  for t in select c.oid::regclass as rel, c.relkind from pg_class c
           where c.relnamespace = 'public'::regnamespace and (c.relname like 'mj\_%' or c.relname like 'mh\_%') and c.relkind in ('r', 'S') loop
    execute format('revoke all on %s %s from public, anon, authenticated',
                   case when t.relkind = 'r' then 'table' else 'sequence' end, t.rel);
    if t.relkind = 'r' then execute format('grant select, insert, update, delete on table %s to service_role', t.rel);
    else execute format('grant usage, select on sequence %s to service_role', t.rel); end if;
  end loop;
end $$;

-- =====================================================================
-- CABUT (jalankan hanya kalau Mahjong Koi mau dihapus total). Tidak menyentuh
-- data Kolam Koi / Kasir Koi. Voucher yang sudah keluar tetap ada di kk_exchanges.
--
--   drop function if exists public.mj_me(), public.mj_start(uuid, text),
--     public.mj_finish(uuid, jsonb, boolean), public.mj_board(date), public.mj_admin(),
--     public.mj_admin_set(jsonb), public.mj_block(text, boolean, text), public.mj__deal(),
--     public.mj__free(integer[], boolean[], integer), public.mj__grid(), public.mj__today(),
--     public.mj__month_start(), public.mj__audit(text, jsonb), public.mj__out(public.mj_games),
--     public.mj__gate(uuid, text), public.mj_unlock_points(uuid, text), public.mj_unlock_qris(uuid, text, text),
--     public.mj_pass_list(), public.mj_pass_decide(uuid, boolean, text), public.mj_gate_set(text, jsonb),
--     public.mj_code_use(text), public.mj_code_make(text, jsonb), public.mj_code_off(text);
--   drop policy if exists mj_bukti_unggah on storage.objects;
--   drop policy if exists mj_bukti_baca on storage.objects;
--   drop table if exists public.mj_codes, public.mj_passes, public.mj_gates, public.mj_audit, public.mj_blocks, public.mj_games, public.mj_settings;
--   (Foto bukti di bucket 'bukti-game' hapus lewat Supabase > Storage bila perlu.)
--
-- Cara menutup sementara tanpa menghapus: Admin Kolam Koi → Mahjong → matikan "Mahjong dibuka".
-- Cara membuka kunci untuk semua: Admin Kolam Koi → Mahjong → Kunci game → matikan "Dikunci".
-- =====================================================================


-- Keamanan (saran Supabase advisor, 30 Nov 2026): kunci search_path fungsi pembantu.
-- Taruh paling akhir supaya tetap berlaku setelah create or replace di atas.
alter function public.mh__active(uuid) set search_path = public;
alter function public.mh__after_discard(uuid, smallint, text, text) set search_path = public;
alter function public.mh__bump(uuid) set search_path = public;
alter function public.mh__cnt(text[], text) set search_path = public;
alter function public.mh__counts(text[]) set search_path = public;
alter function public.mh__deal(uuid) set search_path = public;
alter function public.mh__discard(uuid, smallint, text) set search_path = public;
alter function public.mh__dist(smallint[], smallint, smallint) set search_path = public;
alter function public.mh__draw(uuid, smallint, boolean) set search_path = public;
alter function public.mh__end(uuid, smallint, smallint, boolean, boolean, text) set search_path = public;
alter function public.mh__faan(text[], jsonb) set search_path = public;
alter function public.mh__k(text) set search_path = public;
alter function public.mh__next(smallint[], smallint) set search_path = public;
alter function public.mh__options(uuid, smallint, boolean) set search_path = public;
alter function public.mh__order(uuid) set search_path = public;
alter function public.mh__pts(integer) set search_path = public;
alter function public.mh__resolve(uuid, boolean) set search_path = public;
alter function public.mh__rm(text[], text, integer) set search_path = public;
alter function public.mh__sets(integer[], boolean) set search_path = public;
alter function public.mh__sort(text[]) set search_path = public;
alter function public.mh__t(integer) set search_path = public;
alter function public.mh__thirteen(integer[]) set search_path = public;
alter function public.mh__tick(uuid) set search_path = public;
alter function public.mh__turn(uuid, smallint, boolean, boolean) set search_path = public;
alter function public.mh__view(uuid, uuid) set search_path = public;
alter function public.mh__win(uuid, smallint, text[], boolean, boolean) set search_path = public;
alter function public.mh__wind(uuid, smallint) set search_path = public;
alter function public.mj__free(integer[], boolean[], integer) set search_path = public;
alter function public.mj__grid() set search_path = public;
alter function public.mj__month_start() set search_path = public;
alter function public.mj__out(mj_games) set search_path = public;
alter function public.mj__today() set search_path = public;
alter function public.mh__bot(uuid) set search_path = public;
alter function public.mh__bot_nama(smallint) set search_path = public;
alter function public.mh__bot_perlu(uuid) set search_path = public;
alter function public.mh__bot_pilih(uuid, smallint) set search_path = public;
alter function public.mh__laku(uuid, smallint, text, text) set search_path = public;
alter function public.mh__maju(uuid) set search_path = public;
alter function public.mh__nilai(integer[], text[]) set search_path = public;
alter function public.mh__rapi(integer[]) set search_path = public;
