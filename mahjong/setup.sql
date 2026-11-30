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
               and (valid_until is null or valid_until > now())) then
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
  if g.locked and g.price_points is null and g.price_rp is null then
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

-- ---------- Hak akses ----------
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p
           where p.pronamespace = 'public'::regnamespace and p.proname like 'mj\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;
-- mj__* internal, sengaja tidak di-grant.
grant execute on function public.mj_me(), public.mj_start(uuid, text), public.mj_finish(uuid, jsonb, boolean),
  public.mj_board(date), public.mj_admin(), public.mj_admin_set(jsonb), public.mj_block(text, boolean, text),
  public.mj_unlock_points(uuid, text), public.mj_unlock_qris(uuid, text, text), public.mj_pass_list(),
  public.mj_pass_decide(uuid, boolean, text), public.mj_gate_set(text, jsonb),
  public.mj_code_use(text), public.mj_code_make(text, jsonb), public.mj_code_off(text)
  to authenticated;

do $$ declare t record; begin
  for t in select c.oid::regclass as rel, c.relkind from pg_class c
           where c.relnamespace = 'public'::regnamespace and c.relname like 'mj\_%' and c.relkind in ('r', 'S') loop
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
