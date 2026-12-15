-- =====================================================================
-- KOLAM KOI: KARTU TJAP PUTARAN PERTAMA (15 Des 2026, RANCANGAN, menunggu "oke naik" pemilik)
-- Jalankan SETELAH kolam/cap.sql. Aman diulang. Batal: kolam/batal-cap-putaran1.sql.
--
-- Kata pemilik: "kalau daftar 5 stamp gratis ... datang selanjutnya dapat esteh gratis ... stamp ke 8 dapat
-- photo receipt gratis ... kedatangan ke 10 dapat yang kita gratis itu sama roti beef ayam kita",
-- "Itu kek kalau putaran pertama aja gitu".
--
-- Aturan (hanya KARTU PERTAMA tiap member, cap_kartu = 0):
--  * 5 cap gratis saat daftar: sudah ada di cap.sql (default kolom cap = 5).
--  * Hari daftar = hari pertama: belanja di hari itu TIDAK menambah cap (5 cap itu sudah termasuk kunjungan pertama),
--    tarikan koi tetap sesuai belanja. Pemilik 15 Des: "dihari mereka pertama kali daftar & beli mereka yah dapat 5 stempel itu dan tarikan koi sesuai dari belanjaan mereka".
--  * Cap ke-6 (kunjungan pertama sesudah daftar) -> voucher es teh gratis langsung masuk Hadiahku,
--    bisa dipakai saat itu juga di Kasir. Syarat belanja otomatis terpenuhi: cap hanya keluar dari nota >= cap_min.
--  * Cap ke-8 -> voucher photo receipt gratis.
--  * Cap ke-10 -> hadiah kartu biasa (Teh Tarik SIZE M) + voucher roti gratis.
--  * Member lewat ajakan teman sama dengan member lain (5 cap, es teh di cap ke-6); pengajak dapat Struk Kenangan (lihat AJAK TEMAN di bawah).
--  * Kartu kedua mulai dari 3 cap gratis (cap2_awal); kartu ketiga dst dari 0, tanpa hadiah tambahan.
--    Pemilik 15 Des: "Kartu ke dua 3 cap gratis boleh member yang daftar lewat ajakan teman dapat photobooth receipt aja".
--  * Tiap hadiah SEKALI per member (tabel kk_cap1_log, kunci member + tahap). Nota di-void: cap turun, hadiah yang
--    sudah keluar tetap (sama dengan aturan cap.sql).
--  * Pemilik bisa mematikan: kk_program > cap1_aktif = 0. Nama hadiah di kk_settings (cap1_hadiah_6/8/10).
-- =====================================================================

insert into public.kk_program(key, value, note) values
  ('cap1_aktif', 1, 'Kartu Tjap putaran pertama: 1 = hadiah tambahan di cap 6/8/10 kartu pertama, 0 = mati'),
  ('cap2_awal', 3, 'Kartu Tjap: cap gratis di awal kartu kedua (hanya saat putaran pertama aktif)')
on conflict (key) do nothing;
alter table public.kk_settings add column if not exists cap1_hadiah_6 text not null default 'Es teh gratis';
alter table public.kk_settings add column if not exists cap1_hadiah_8 text not null default 'Struk Kenangan (photo receipt) gratis';
alter table public.kk_settings add column if not exists cap1_hadiah_10 text not null default 'Roti beef/ayam gratis';

alter table public.kk_cap_log add column if not exists dihitung boolean not null default true;   -- false = kunjungan hari daftar (tidak menambah cap)

create table if not exists public.kk_cap1_log(
  member_id uuid not null references public.kk_members(user_id) on delete cascade,
  tahap int not null check (tahap in (6, 8, 10)),
  voucher text not null,
  at timestamptz not null default now(),
  primary key (member_id, tahap)
);
alter table public.kk_cap1_log enable row level security;
drop policy if exists baca on public.kk_cap1_log;
create policy baca on public.kk_cap1_log for select using (member_id = auth.uid() or public.kk_is_staff());
grant select on public.kk_cap1_log to authenticated;
revoke insert, update, delete, truncate on public.kk_cap1_log from public, anon, authenticated;

-- Hadiah tahap kartu pertama: sekali per member + tahap.
create or replace function public.kk__cap1_hadiah(p_member uuid, p_tahap int) returns void
language plpgsql security definer set search_path = public as $$
declare v_nama text;
begin
  if kk__prog('cap1_aktif', 1) <> 1 then return; end if;
  if exists (select 1 from kk_cap1_log where member_id = p_member and tahap = p_tahap) then return; end if;
  select case p_tahap when 6 then cap1_hadiah_6 when 8 then cap1_hadiah_8 else cap1_hadiah_10 end
    into v_nama from kk_settings where id = 1;
  insert into kk_cap1_log(member_id, tahap, voucher)
    values (p_member, p_tahap, kk__give_bonus(p_member, coalesce(v_nama, 'Hadiah') || ' · kartu pertama'))
    on conflict do nothing;
end $$;
revoke execute on function public.kk__cap1_hadiah(uuid, int) from public, anon, authenticated;

-- kk__cap_klaim dari cap.sql + hadiah putaran pertama (bagian bertanda "putaran 1").
create or replace function public.kk__cap_klaim() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_target int := greatest(1, kk__prog('cap_target', 10)); v_cap int; v_kartu int;
begin
  if kk__prog('cap_aktif', 1) <> 1 or new.total < kk__prog('cap_min', 20000) then return new; end if;
  insert into kk_cap_log(member_id, hari, nota)
    values (new.claimed_by, (now() at time zone 'Asia/Makassar')::date, new.nota)
    on conflict (member_id, hari) do nothing;
  if not found then return new; end if;
  -- putaran 1: kunjungan di hari daftar sudah tercakup 5 cap gratis
  if kk__prog('cap1_aktif', 1) = 1 and exists (select 1 from kk_members where user_id = new.claimed_by and cap_kartu = 0
       and (created_at at time zone 'Asia/Makassar')::date = (now() at time zone 'Asia/Makassar')::date) then
    update kk_cap_log set dihitung = false where member_id = new.claimed_by and nota = new.nota;
    return new;
  end if;
  update kk_members set cap = cap + 1 where user_id = new.claimed_by returning cap, cap_kartu into v_cap, v_kartu;
  -- putaran 1: hadiah tambahan di kartu pertama (cap 6 dan 8; cap 10 di bawah, bersama hadiah kartu)
  if v_kartu = 0 and v_cap in (6, 8) then perform kk__cap1_hadiah(new.claimed_by, v_cap); end if;
  if v_cap >= v_target then
    perform kk__give_bonus(new.claimed_by, coalesce((select cap_hadiah from kk_settings where id = 1), 'Teh Tarik Tjap Dua Koi SIZE M gratis') || ' · kartu cap');
    if v_kartu = 0 then perform kk__cap1_hadiah(new.claimed_by, 10); end if;   -- putaran 1
    update kk_members set cap = case when v_kartu = 0 and kk__prog('cap1_aktif', 1) = 1 then greatest(0, kk__prog('cap2_awal', 3)) else 0 end,
      cap_kartu = cap_kartu + 1 where user_id = new.claimed_by;   -- putaran 1: kartu kedua mulai 3 cap
  end if;
  return new;
end $$;
revoke execute on function public.kk__cap_klaim() from public, anon, authenticated;

-- kk__cap_void dari cap.sql: cap hanya dicabut kalau kunjungan itu memang menambah cap (bukan kunjungan hari daftar).
create or replace function public.kk__cap_void() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_dihitung boolean;
begin
  delete from kk_cap_log where nota = new.nota and member_id = new.claimed_by returning dihitung into v_dihitung;
  if found and v_dihitung then update kk_members set cap = greatest(cap - 1, 0) where user_id = new.claimed_by; end if;
  return new;
end $$;
revoke execute on function public.kk__cap_void() from public, anon, authenticated;

-- kk_cap_saya dari cap.sql + daftar hadiah putaran pertama (hanya selama kartu pertama).
create or replace function public.kk_cap_saya() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m kk_members; s kk_settings; v jsonb;
begin
  select * into m from kk_members where user_id = auth.uid();
  if not found then return null; end if;
  select * into s from kk_settings where id = 1;
  v := jsonb_build_object('aktif', kk__prog('cap_aktif', 1) = 1, 'cap', m.cap, 'target', greatest(1, kk__prog('cap_target', 10)),
    'kartu', m.cap_kartu, 'min', kk__prog('cap_min', 20000),
    'hadiah', coalesce(s.cap_hadiah, 'Teh Tarik Tjap Dua Koi SIZE M gratis'),
    'hari_ini', exists (select 1 from kk_cap_log where member_id = m.user_id and hari = (now() at time zone 'Asia/Makassar')::date),
    'awal', case when m.cap_kartu = 0 then 5 when m.cap_kartu = 1 and kk__prog('cap1_aktif', 1) = 1 then kk__prog('cap2_awal', 3) else 0 end);
  if m.cap_kartu = 0 and kk__prog('cap1_aktif', 1) = 1 then
    v := v || jsonb_build_object('putaran1', jsonb_build_array(
      jsonb_build_object('cap', 6, 'hadiah', s.cap1_hadiah_6, 'sudah', exists (select 1 from kk_cap1_log where member_id = m.user_id and tahap = 6)),
      jsonb_build_object('cap', 8, 'hadiah', s.cap1_hadiah_8, 'sudah', exists (select 1 from kk_cap1_log where member_id = m.user_id and tahap = 8)),
      jsonb_build_object('cap', 10, 'hadiah', s.cap1_hadiah_10, 'sudah', exists (select 1 from kk_cap1_log where member_id = m.user_id and tahap = 10))));
  end if;
  return v;
end $$;
revoke execute on function public.kk_cap_saya() from public, anon;
grant execute on function public.kk_cap_saya() to authenticated;


-- =====================================================================
-- AJAK TEMAN versi kartu pertama (pemilik 15 Des): "Member yang daftar lewat ajakan teman dapat 5 stempel nih terus
-- yang ngundang itu dapat photobooth receipt gratis yang khusus 8 ribuan".
-- Teman baru: es teh gratis dari Ajak Teman (seperti sekarang) + 5 cap; cap ke-6 tetap es teh untuk semua member.
-- Pemilik 15 Des (koreksi): "kalau dia daftar dari temannya dia dapat es teh gratis tapi terus temannya yang ngundang dapat
-- photobooth receipt gratis tapi cap ke enam tetap sama semua dapat esteh dulu".
-- Pengajak: Struk Kenangan (photo receipt Rp8.000) gratis, tetap dengan batas ajak_maks_per_bulan.
-- Nama hadiah di kk_settings: ajak_hadiah_teman ('' = tidak ada), ajak_hadiah_pengajak.
-- =====================================================================
alter table public.kk_settings add column if not exists ajak_hadiah_teman text not null default 'Es teh gratis';
alter table public.kk_settings add column if not exists ajak_hadiah_pengajak text not null default 'Struk Kenangan (photo receipt) gratis';

-- kk__draw dari setup.sql, hadiah Ajak Teman dibaca dari kk_settings.
create or replace function public.kk__draw(p_member uuid, p_receipt text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  m kk_members; r kk_receipts; n integer; res jsonb;
  v_ajak jsonb := null; v_code text; v_by kk_members; v_cnt integer; v_h_teman text; v_h_ajak text;
  mon timestamptz := date_trunc('month', now() at time zone 'Asia/Makassar') at time zone 'Asia/Makassar';
begin
  select * into m from kk_members where user_id = p_member for update;
  select * into r from kk_receipts where kk_receipts.nota = p_receipt for update;

  select pulls into n from kk_tiers where min_total <= r.total order by min_total desc limit 1;
  update kk_receipts set claimed_by = m.user_id, claimed_at = now() where kk_receipts.nota = r.nota;
  update kk_members set trx = trx + 1, spent = spent + r.total, fails = 0, fail_day = current_date where user_id = m.user_id;

  -- Ajak Teman: belanja pertama yang memenuhi syarat -> teman & pengajak dapat es teh
  if m.referred_by is not null and m.ref_done_at is null and r.total >= kk__prog('ajak_min_belanja', 20000) then
    -- Ajak Teman versi kartu pertama: teman baru es teh, pengajak Struk Kenangan
    select nullif(trim(ajak_hadiah_teman), ''), coalesce(nullif(trim(ajak_hadiah_pengajak), ''), 'Es teh gratis') into v_h_teman, v_h_ajak from kk_settings where id = 1;
    if v_h_teman is not null then v_code := kk__give_bonus(m.user_id, v_h_teman || ' · hadiah teman baru'); end if;
    select * into v_by from kk_members where user_id = m.referred_by for update;
    select count(*) into v_cnt from kk_members f where f.referred_by = v_by.user_id and f.ref_paid and f.ref_done_at >= mon;
    if v_cnt < kk__prog('ajak_maks_per_bulan', 15) then
      perform kk__give_bonus(v_by.user_id, v_h_ajak || ' · ajak ' || m.nickname);
      update kk_members set ref_done_at = now(), ref_paid = true where user_id = m.user_id;
    else
      update kk_members set ref_done_at = now(), ref_paid = false where user_id = m.user_id;
    end if;
    v_ajak := case when v_code is null then null else jsonb_build_object('code', v_code, 'oleh', v_by.nickname, 'hadiah', v_h_teman) end;
  end if;

  if n is null then
    return jsonb_build_object('status', 'too_small', 'total', r.total, 'ajak', v_ajak);
  end if;
  res := kk__pulls(m.user_id, n, r.nota);
  return jsonb_build_object('status', 'ok', 'total', r.total, 'pulls', n, 'cards', res->'cards', 'secret', (res->>'secret')::boolean, 'ajak', v_ajak);
end $$;
revoke execute on function public.kk__draw(uuid, text) from public, anon, authenticated;
