-- Papan Juara game Kolam Koi (izin pemilik 23 Des 2026 di chat Game: 2 tabel baru + 5 fungsi baru, tanpa mengubah tabel/aturan lama).
-- Skor Juara BUKAN poin Kolam: tidak bisa ditukar. Hadiah bawaan MATI (kk_juara_hadiah kosong); voucher belum dikeluarkan dari sini.
-- Pembatal: kolam/batal-juara.sql
-- shortcut: HP melapor "menang"; server hanya menjaga akun, masa bebas main, batas harian, jeda. Sebelum hadiah bernilai besar: putar ulang langkah di server.

create table if not exists public.kk_juara_skor(
  member_id uuid not null references public.kk_members(user_id) on delete cascade,
  permainan text not null check (permainan ~ '^[A-Za-z0-9_-]{8,40}$'),   -- tanda satu permainan dari HP: kirim dua kali = satu baris
  game text not null,
  tingkat smallint not null,
  skor smallint not null,
  hari date not null,                                                    -- tanggal WITA
  at timestamptz not null default now(),
  primary key (member_id, permainan)
);
create index if not exists kk_juara_skor_hari on public.kk_juara_skor(hari);
alter table public.kk_juara_skor enable row level security;              -- tanpa policy: hanya lewat fungsi di bawah
revoke all on public.kk_juara_skor from public, anon, authenticated;

create table if not exists public.kk_juara_hadiah(
  id bigint generated always as identity primary key,
  peringkat smallint not null check (peringkat between 0 and 50),        -- 0 = Juara Minggu
  nama text not null check (char_length(nama) between 1 and 80),
  jumlah smallint not null default 1 check (jumlah between 1 and 10),
  berlaku_hari smallint not null default 30 check (berlaku_hari between 1 and 90),
  hpp integer check (hpp is null or hpp between 0 and 1000000),          -- hanya pemilik (login 2 langkah) yang melihat dan mengisi
  aktif boolean not null default false,
  diubah_oleh uuid,
  diubah_at timestamptz not null default now()
);
alter table public.kk_juara_hadiah enable row level security;
revoke all on public.kk_juara_hadiah from public, anon, authenticated;

-- 1. HP melapor satu kemenangan. Akun selalu dari auth.uid().
create or replace function public.kk_juara_catat(p_permainan text, p_game text, p_tingkat integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_hari date := (now() at time zone 'Asia/Makassar')::date; v_skor int; v_n int;
begin
  if v_uid is null or not exists (select 1 from kk_members where user_id = v_uid) then return jsonb_build_object('ok', false, 'alasan', 'masuk'); end if;
  if exists (select 1 from kk_staff where user_id = v_uid) then return jsonb_build_object('ok', false, 'alasan', 'kru'); end if;
  if p_permainan is null or p_permainan !~ '^[A-Za-z0-9_-]{8,40}$'
     or p_game is null or p_game <> all (array['congklak','pasangan','ular-tangga','lima-lampion','petak-kolam','empat-sejajar','dam','sudoku','balik-kartu','ludo','catur','solitaire','silang-bulat','geser-kolam','ranjau-kolam','mancala','labirin','cari-kata','tebak-huruf','perang-kapal','jendral','warna-kedai','juragan-mahakam','gaple','cangkulan'])
     or p_tingkat is null or p_tingkat not between 1 and 3 then return jsonb_build_object('ok', false, 'alasan', 'isi'); end if;
  -- masa bebas main: nota (>= cap_min) diklaim dalam 24 jam terakhir
  if not exists (select 1 from kk_cap_log where member_id = v_uid and at > now() - interval '24 hours') then return jsonb_build_object('ok', false, 'alasan', 'nota'); end if;
  perform pg_advisory_xact_lock(hashtextextended('kk_juara:' || v_uid::text, 0));   -- dua kiriman bersamaan tidak melewati batas
  if exists (select 1 from kk_juara_skor where member_id = v_uid and permainan = p_permainan) then return jsonb_build_object('ok', true, 'ulang', true); end if;
  if exists (select 1 from kk_juara_skor where member_id = v_uid and at > now() - interval '20 seconds') then return jsonb_build_object('ok', false, 'alasan', 'cepat'); end if;
  select count(*) into v_n from kk_juara_skor where member_id = v_uid and hari = v_hari;
  if v_n >= 10 then return jsonb_build_object('ok', false, 'alasan', 'batas-hari'); end if;
  select count(*) into v_n from kk_juara_skor where member_id = v_uid and hari = v_hari and game = p_game;
  if v_n >= 3 then return jsonb_build_object('ok', false, 'alasan', 'batas-game'); end if;
  v_skor := case p_tingkat when 1 then 1 when 2 then 3 else 5 end;
  insert into kk_juara_skor(member_id, permainan, game, tingkat, skor, hari) values (v_uid, p_permainan, p_game, p_tingkat, v_skor, v_hari);
  return jsonb_build_object('ok', true, 'skor', v_skor);
end $$;
revoke execute on function public.kk_juara_catat(text, text, integer) from public, anon;
grant execute on function public.kk_juara_catat(text, text, integer) to authenticated;

-- 2. Papan: 'minggu' (Senin–Minggu WITA) atau 'bulan'. Hanya nama Kolam + skor; tanpa id akun.
create or replace function public.kk_juara_papan(p_lingkup text default 'bulan') returns jsonb
language sql stable security definer set search_path = public as $$
  with w as (select (now() at time zone 'Asia/Makassar')::date as hari),
  awal as (select case when p_lingkup = 'minggu' then date_trunc('week', hari)::date else date_trunc('month', hari)::date end as d from w),
  t as (select s.member_id, sum(s.skor)::int as skor, count(distinct s.hari)::int as hari_main, min(s.at) as mula
        from kk_juara_skor s, awal where s.hari >= awal.d and not exists (select 1 from kk_staff k where k.user_id = s.member_id) group by s.member_id),
  u as (select t.*, row_number() over (order by skor desc, mula asc)::int as urut from t)
  select jsonb_build_object(
    'lingkup', case when p_lingkup = 'minggu' then 'minggu' else 'bulan' end,
    'peserta', (select count(*) from u),
    'papan', coalesce((select jsonb_agg(jsonb_build_object('urut', u.urut, 'nama', case when m.show_on_board then left(m.nickname, 20) else 'Member' end,
               'skor', u.skor, 'hari_main', u.hari_main, 'aku', u.member_id = auth.uid()) order by u.urut)
               from u join kk_members m on m.user_id = u.member_id where u.urut <= 20), '[]'::jsonb),
    'aku', (select jsonb_build_object('urut', u.urut, 'skor', u.skor) from u where u.member_id = auth.uid()),
    'hadiah', coalesce((select jsonb_agg(jsonb_build_object('peringkat', h.peringkat, 'nama', h.nama, 'jumlah', h.jumlah) order by h.peringkat, h.id)
               from kk_juara_hadiah h where h.aktif), '[]'::jsonb))
$$;
revoke execute on function public.kk_juara_papan(text) from public;
grant execute on function public.kk_juara_papan(text) to anon, authenticated;

-- 3–5. Pengaturan hadiah di Admin: pemilik, dan supervisor yang sudah memasukkan kode 2 langkah (pemilik 23 Des: "buat aku dan manager").
-- HPP hanya pemilik dengan login 2 langkah (kk_owner_mfa). kk_is_owner() tidak dipakai di sini: sejak 10 Des fungsi kk_* khusus pemilik,
-- jadi hak supervisor diperiksa sendiri dan HANYA berlaku untuk tiga fungsi hadiah di bawah.
-- to_jsonb(s)->>'jabatan': tetap jalan (pemilik saja) kalau kolam/jabatan.sql belum dipasang.
create or replace function public.kk__juara_atur() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from kk_staff s where s.user_id = auth.uid() and (
    s.role = 'pemilik'
    or (s.role = 'admin' and to_jsonb(s)->>'jabatan' = 'supervisor' and coalesce(auth.jwt()->>'aal', '') = 'aal2')))
$$;
revoke execute on function public.kk__juara_atur() from public, anon, authenticated;
create or replace function public.kk_juara_hadiah_baca() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_h boolean := kk_owner_mfa();
begin
  if not kk__juara_atur() then raise exception 'tidak ditemukan' using errcode = 'P0002'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'peringkat', peringkat, 'nama', nama, 'jumlah', jumlah, 'berlaku_hari', berlaku_hari,
    'hpp', case when v_h then hpp end, 'aktif', aktif, 'diubah_at', diubah_at) order by peringkat, id) from kk_juara_hadiah), '[]'::jsonb);
end $$;
create or replace function public.kk_juara_hadiah_simpan(p_id bigint, p_peringkat integer, p_nama text, p_jumlah integer, p_berlaku_hari integer, p_hpp integer, p_aktif boolean) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint; v_h boolean := kk_owner_mfa(); v_nama text := btrim(coalesce(p_nama, ''));
begin
  if not kk__juara_atur() then raise exception 'tidak ditemukan' using errcode = 'P0002'; end if;
  if p_id is null then
    if (select count(*) from kk_juara_hadiah) >= 30 then raise exception 'Daftar hadiah sudah penuh (30 baris).'; end if;
    insert into kk_juara_hadiah(peringkat, nama, jumlah, berlaku_hari, hpp, aktif, diubah_oleh)
      values (p_peringkat, v_nama, coalesce(p_jumlah, 1), coalesce(p_berlaku_hari, 30), case when v_h then p_hpp end, coalesce(p_aktif, false), auth.uid()) returning id into v_id;
  else
    update kk_juara_hadiah set peringkat = p_peringkat, nama = v_nama, jumlah = coalesce(p_jumlah, 1), berlaku_hari = coalesce(p_berlaku_hari, 30),
      hpp = case when v_h then p_hpp else hpp end, aktif = coalesce(p_aktif, false), diubah_oleh = auth.uid(), diubah_at = now() where id = p_id returning id into v_id;
    if v_id is null then raise exception 'tidak ditemukan' using errcode = 'P0002'; end if;
  end if;
  return v_id;
end $$;
create or replace function public.kk_juara_hadiah_hapus(p_id bigint) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not kk__juara_atur() then raise exception 'tidak ditemukan' using errcode = 'P0002'; end if;
  delete from kk_juara_hadiah where id = p_id;
  return found;
end $$;
revoke execute on function public.kk_juara_hadiah_baca() from public, anon;
revoke execute on function public.kk_juara_hadiah_simpan(bigint, integer, text, integer, integer, integer, boolean) from public, anon;
revoke execute on function public.kk_juara_hadiah_hapus(bigint) from public, anon;
grant execute on function public.kk_juara_hadiah_baca() to authenticated;
grant execute on function public.kk_juara_hadiah_simpan(bigint, integer, text, integer, integer, integer, boolean) to authenticated;
grant execute on function public.kk_juara_hadiah_hapus(bigint) to authenticated;
