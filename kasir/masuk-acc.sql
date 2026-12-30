-- =====================================================================
-- Karyawan masuk harus disetujui pemilik (pemilik, 31 Des 2026: "Sebelum disetujuin nda bisa apa apa").
-- Jalankan SETELAH kasir/nota-lama.sql. Aman diulang. Batal: kasir/batal-masuk-acc.sql
--
-- Satu penjaga: kk_is_staff() baru bernilai benar untuk karyawan kalau SESI login ini tersambung ke izin yang disetujui.
-- Semua fungsi karyawan dan aturan berkas sudah memanggil kk_is_staff(), jadi semuanya ikut tertutup. Gagal = tertutup.
-- Izin = orang + HP + hari kerja. Pemilik tidak pernah tertahan. Sakelar bawaan NYALA: Kasir > Atur > Persetujuan masuk.
-- PENTING: kolam/setup.sql dan kolam/hub-admin.sql juga mendefinisikan kk_is_staff()/kk_is_owner(). Kalau dijalankan ulang, jalankan ulang file ini.
-- =====================================================================
begin;
create table if not exists public.pos_masuk_setelan(
  id int primary key default 1 check (id = 1), nyala boolean not null default true,
  jam_maks int not null default 16 check (jam_maks between 4 and 20),          -- paling lama satu izin, jam
  beres_menit int not null default 60 check (beres_menit between 15 and 180),  -- sesudah tutup toko: hitung stok, absen pulang
  lama jsonb);                                                                 -- setelan sebelum yang terakhir
insert into public.pos_masuk_setelan(id) values (1) on conflict do nothing;
create table if not exists public.pos_masuk(
  id uuid primary key default gen_random_uuid(), user_id uuid not null, device text not null, hari date not null,
  diminta timestamptz not null default now(), diputus timestamptz, oleh uuid, setuju boolean,
  habis timestamptz, berhenti timestamptz,
  akhir text check (akhir in ('pulang', 'tutup', 'dikeluarkan')));
create index if not exists pos_masuk_orang on public.pos_masuk(user_id, device, diminta desc);
create index if not exists pos_masuk_hari on public.pos_masuk(hari);
create table if not exists public.pos_masuk_sesi(
  session_id text primary key, masuk_id uuid not null references public.pos_masuk(id) on delete cascade, user_id uuid not null);
create index if not exists pos_masuk_sesi_izin on public.pos_masuk_sesi(masuk_id);
-- Kabar ke pemilik lewat email (Edge Function laporan-pemilik).
create table if not exists public.pos_masuk_kabar(
  id uuid primary key default gen_random_uuid(), masuk_id uuid not null references public.pos_masuk(id) on delete cascade, user_id uuid not null,
  terkirim boolean not null default false, coba int not null default 0, ambil_at timestamptz, unique (masuk_id, user_id));
do $$ declare t text; begin
  foreach t in array array['pos_masuk_setelan', 'pos_masuk', 'pos_masuk_sesi', 'pos_masuk_kabar'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to service_role', t);
  end loop; end $$;
alter table public.pos_attendance add column if not exists at_asli timestamptz;  -- jam tombol absen ditekan, bila jam minta masuk yang dipakai

create or replace function public.pos__masuk_nyala() returns boolean
language sql stable security definer set search_path = public as $$ select coalesce((select nyala from pos_masuk_setelan where id = 1), true) $$;

-- Izin masih berlaku? Shift yang sedang terbuka menahan izin yang habis (toko buka tidak terputus), kecuali dikeluarkan.
create or replace function public.pos__masuk_berlaku(m public.pos_masuk) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(m.setuju and m.akhir is distinct from 'dikeluarkan' and pos__device_status(m.device) = 'approved'
    and (m.habis > now() or exists (select 1 from pos_shifts s where s.cashier = m.user_id and s.closed_at is null and s.opened_at < m.habis)), false)
$$;
create or replace function public.pos__masuk_sah() returns boolean
language sql stable security definer set search_path = public as $$
  select not pos__masuk_nyala() or exists (select 1 from pos_masuk_sesi s join pos_masuk m on m.id = s.masuk_id and m.user_id = s.user_id
    where s.session_id = auth.jwt()->>'session_id' and s.user_id = auth.uid() and pos__masuk_berlaku(m))
$$;
create or replace function public.kk_is_staff() returns boolean
language sql stable security definer set search_path = public as
$$ select exists(select 1 from kk_staff s where s.user_id = auth.uid() and (s.role = 'pemilik' or pos__masuk_sah())) $$;

-- Sisa kiriman: nota dan foto yang dibuat selama izin berlaku tetap boleh dikirim sesudah izin berakhir (paling lama 3 hari).
create or replace function public.pos_masuk_sisa() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from kk_staff where user_id = auth.uid()) and exists (select 1 from pos_masuk where user_id = auth.uid() and setuju and diputus > now() - interval '4 days')
$$;
-- Namanya kk_, bukan pos_: dipakai aturan berkas, dan kasir/setup.sql mencabut hak semua pos_* saat dijalankan ulang.
-- Booth: sesi foto yang dimulai akun ini selagi diizinkan boleh diselesaikan (foto, unggah, simpan, cetak, email). Sesi baru tetap ditolak.
-- Tiap fungsinya masih mencocokkan sesi dengan pemilik sesinya (started_by).
create or replace function public.kk_masuk_booth() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from kk_staff where user_id = auth.uid()) and exists (select 1 from booth_sessions
    where started_by = auth.uid() and (status = 'open' and created_at > now() - interval '2 hours' or status = 'done' and finished_at > now() - interval '1 hour'))
$$;
-- Booth: QRIS yang dibuat akun ini di iPad ini selagi diizinkan. Uangnya mungkin sudah masuk, jadi statusnya tetap terbaca dan
-- tiketnya (sudah lunas, belum dipakai) boleh memulai satu sesi. Bayar dimatikan = tiket tidak ikut terpakai, jadi tidak berlaku di sini.
create or replace function public.kk_masuk_tiket(p_device text, p_id uuid, p_code text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from kk_staff where user_id = auth.uid()) and exists (select 1 from booth_tickets t
    where t.created_by = auth.uid() and t.method = 'qris' and t.kiosk_device = p_device and t.created_at > now() - interval '2 hours'
      and (t.id = p_id or t.code = upper(trim(p_code)) and t.status = 'siap' and (select pay_enabled from booth_settings where id = 1)))
$$;
revoke execute on function public.kk_masuk_tiket(text, uuid, text) from public, anon, authenticated;
-- 'biasa' | 'tahan' (orangnya dikeluarkan: diterima, tetapi diperiksa pemilik dulu) | null (tidak boleh)
create or replace function public.pos__masuk_kiriman(p_device text, p_at timestamptz) returns text
language sql stable security definer set search_path = public as $$
  select case when m.akhir = 'dikeluarkan' then 'tahan' else 'biasa' end from pos_masuk m
   where m.user_id = auth.uid() and m.device = p_device and m.setuju and m.diputus <= p_at and (m.berhenti is null or p_at < m.berhenti)
     and exists (select 1 from kk_staff where user_id = auth.uid()) order by m.diputus desc limit 1
$$;

-- Satu-satunya pintu untuk karyawan yang belum disetujui: meminta izin dan menanyakan jawabannya. Tidak mengembalikan data toko.
-- p_lagi: tekan "Minta lagi" sesudah ditolak, habis, pulang, atau dikeluarkan.
create or replace function public.pos_masuk(p_device text, p_label text default '', p_lagi boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); v_sesi text := auth.jwt()->>'session_id'; st kk_staff; m pos_masuk; v_hari date := pos__hari(now()); v text;
begin
  select * into st from kk_staff where user_id = u;
  if u is null or st.user_id is null then raise exception 'Khusus kasir'; end if;
  if st.role = 'pemilik' or not pos__masuk_nyala() then return jsonb_build_object('status', 'boleh', 'nyala', false); end if;
  if v_sesi is null then raise exception 'Keluar dulu, lalu masuk lagi'; end if;
  if coalesce(p_device, '') !~ '^[A-Za-z0-9_-]{8,64}$' then raise exception 'Kode perangkat tidak valid'; end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_masuk:' || u::text, 0));
  insert into pos_devices(id, label, requested_by) values (p_device, left(coalesce(trim(p_label), ''), 80), u) on conflict (id) do nothing;
  if found then perform pos__audit('pos_devices', p_device, 'minta', null, (select to_jsonb(d) from pos_devices d where d.id = p_device)); end if;
  if pos__device_status(p_device) = 'revoked' then return jsonb_build_object('status', 'blokir', 'nyala', true, 'nama', st.name); end if;
  select * into m from pos_masuk where user_id = u and device = p_device order by diminta desc limit 1;
  if m.id is not null and m.hari <> v_hari and not pos__masuk_berlaku(m) then m := null; end if;  -- permintaan hari lain tidak dihitung
  if m.id is null or (coalesce(p_lagi, false) and m.diputus is not null and not pos__masuk_berlaku(m)) then
    if (select count(*) from pos_masuk where user_id = u and hari = v_hari) >= 6 then raise exception 'Terlalu sering meminta hari ini. Hubungi pemilik.'; end if;
    insert into pos_masuk(user_id, device, hari) values (u, p_device, v_hari) returning * into m;
    insert into pos_masuk_kabar(masuk_id, user_id) select m.id, s.user_id from kk_staff s where s.role = 'pemilik';
    perform pos__masuk_kirim();
  end if;
  insert into pos_masuk_sesi(session_id, masuk_id, user_id) values (v_sesi, m.id, u)
    on conflict (session_id) do update set masuk_id = excluded.masuk_id, user_id = excluded.user_id;
  v := case when m.setuju is null then 'tunggu' when not m.setuju then 'ditolak' when pos__masuk_berlaku(m) then 'boleh' else coalesce(m.akhir, 'habis') end;
  return jsonb_build_object('status', v, 'nyala', true, 'nama', st.name, 'diminta', m.diminta, 'habis', m.habis);
end $$;

-- Jadwal hari itu: {jam: "15.00 sampai 22.00", luar: true bila diminta lebih dari 1 jam sebelum mulai, sesudah selesai, atau saat libur}. Belum ada jadwal = null.
create or replace function public.pos__masuk_jadwal(m public.pos_masuk) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('jam', case when x.off then 'libur' else to_char(x.a, 'HH24.MI') || ' sampai ' || to_char(x.z, 'HH24.MI') end,
    'luar', x.off or w.t < m.hari + x.a - interval '1 hour' or w.t > m.hari + x.z + case when x.z <= x.a then interval '1 day' else interval '0' end)
  from (select m.diminta at time zone 'Asia/Makassar' as t) w, lateral (
    select 1 as urut, s.start_time as a, s.end_time as z, s.off from pos_schedule s where s.user_id = m.user_id and s.day = m.hari
    union all select 2, p.start_time, p.end_time, false from pos_schedule_pattern p where p.user_id = m.user_id and p.dow = extract(isodow from m.hari)::int
    order by urut limit 1) x
$$;

-- ---------- Pemilik (2 langkah) ----------
create or replace function public.pos_masuk_daftar() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce(kk_owner_mfa(), false) then raise exception 'Khusus pemilik'; end if;
  return (select jsonb_build_object('nyala', pos__masuk_nyala(),
    'menunggu', coalesce(jsonb_agg(b.x order by b.diminta) filter (where b.setuju is null and b.hari = pos__hari(now())), '[]'),
    'aktif', coalesce(jsonb_agg(b.x order by b.diminta) filter (where b.jalan), '[]')) from (
    select m.diminta, m.setuju, m.hari, pos__masuk_berlaku(m) as jalan, jsonb_build_object('id', m.id, 'nama', coalesce(nullif(trim(s.name), ''), 'Karyawan'),
      'hp', d.label, 'kode', left(m.device, 8), 'hp_baru', d.approved_at is null, 'diminta', m.diminta, 'diputus', m.diputus, 'habis', m.habis,
      'jadwal', j.v->>'jam', 'luar', coalesce((j.v->>'luar')::boolean, false),
      'shift', exists (select 1 from pos_shifts z where z.cashier = m.user_id and z.closed_at is null)) as x
      from pos_masuk m join kk_staff s on s.user_id = m.user_id join pos_devices d on d.id = m.device left join lateral (select pos__masuk_jadwal(m) as v) j on true
     where m.hari >= pos__hari(now()) - 1) b);
end $$;
create or replace function public.pos_masuk_putus(p_id uuid, p_ok boolean) returns void
language plpgsql security definer set search_path = public as $$
declare m pos_masuk;
begin
  if not coalesce(kk_owner_mfa(), false) then raise exception 'Khusus pemilik'; end if;
  if p_ok is null then raise exception 'Pilih setujui atau tolak'; end if;
  select * into m from pos_masuk where id = p_id for update;
  if m.id is null or not exists (select 1 from kk_staff where user_id = m.user_id) then raise exception 'Permintaan tidak ada'; end if;
  if m.setuju is not null then raise exception 'Sudah diputuskan'; end if;
  if m.hari <> pos__hari(now()) then raise exception 'Permintaan ini sudah lewat'; end if;
  if p_ok and pos__device_status(m.device) = 'revoked' then raise exception 'HP ini diblokir. Buka dulu di Atur, Perangkat.'; end if;
  if p_ok and pos__device_status(m.device) <> 'approved' then perform pos_device_decide(m.device, true); end if;
  -- berlaku sampai batas jam atau ganti hari kerja, mana yang lebih dulu
  update pos_masuk set setuju = p_ok, diputus = now(), oleh = auth.uid(), habis = case when p_ok then
    least(now() + make_interval(hours => coalesce((select jam_maks from pos_masuk_setelan where id = 1), 16)), pos__awal_hari(m.hari + 1)) end where id = p_id;
  perform pos__audit('pos_masuk', p_id::text, case when p_ok then 'setujui' else 'tolak' end, null, jsonb_build_object('user', m.user_id, 'device', m.device));
end $$;
create or replace function public.pos_masuk_keluarkan(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m pos_masuk;
begin
  if not coalesce(kk_owner_mfa(), false) then raise exception 'Khusus pemilik'; end if;
  update pos_masuk set akhir = 'dikeluarkan', habis = now(), berhenti = now() where id = p_id and setuju and akhir is distinct from 'dikeluarkan' returning * into m;
  if m.id is null then raise exception 'Orang ini sudah keluar'; end if;
  perform pos__audit('pos_masuk', p_id::text, 'keluarkan', null, jsonb_build_object('user', m.user_id, 'device', m.device));
  return jsonb_build_object('shift_buka', exists (select 1 from pos_shifts where cashier = m.user_id and closed_at is null));
end $$;
create or replace function public.pos_masuk_atur(p_nyala boolean default null, p_jam int default null, p_beres int default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a pos_masuk_setelan;
begin
  if not coalesce(kk_owner_mfa(), false) then raise exception 'Khusus pemilik'; end if;
  if p_jam not between 4 and 20 then raise exception 'Isi 4 sampai 20 jam'; end if;
  if p_beres not between 15 and 180 then raise exception 'Isi 15 sampai 180 menit'; end if;
  insert into pos_masuk_setelan(id) values (1) on conflict do nothing;
  select * into a from pos_masuk_setelan where id = 1 for update;
  if (coalesce(p_nyala, a.nyala), coalesce(p_jam, a.jam_maks), coalesce(p_beres, a.beres_menit)) is distinct from (a.nyala, a.jam_maks, a.beres_menit) then
    update pos_masuk_setelan set nyala = coalesce(p_nyala, nyala), jam_maks = coalesce(p_jam, jam_maks), beres_menit = coalesce(p_beres, beres_menit),
      lama = to_jsonb(a) - 'id' - 'lama' where id = 1;
    if p_nyala and not a.nyala then perform pos__masuk_lanjut(); end if;
    perform pos__audit('pos_masuk_setelan', '1', 'atur', to_jsonb(a) - 'lama', (select to_jsonb(s) - 'lama' from pos_masuk_setelan s where id = 1));
  end if;
  return (select to_jsonb(s) - 'id' from pos_masuk_setelan s where id = 1);
end $$;
create or replace function public.pos_masuk_kembalikan() returns jsonb
language plpgsql security definer set search_path = public as $$
declare l jsonb := (select lama from pos_masuk_setelan where id = 1);
begin
  if not coalesce(kk_owner_mfa(), false) then raise exception 'Khusus pemilik'; end if;
  return pos_masuk_atur((l->>'nyala')::boolean, (l->>'jam_maks')::int, (l->>'beres_menit')::int);
end $$;

-- Toko yang sedang buka saat penjaga dinyalakan tidak terputus: kasirnya langsung punya izin hari ini (sesinya tersambung sendiri).
create or replace function public.pos__masuk_lanjut() returns void
language sql security definer set search_path = public as $$
  insert into pos_masuk(user_id, device, hari, diputus, setuju, habis)
    select distinct on (s.cashier) s.cashier, s.device, pos__hari(now()), now(), true, now() + make_interval(hours => (select jam_maks from pos_masuk_setelan where id = 1))
      from pos_shifts s join kk_staff k on k.user_id = s.cashier and k.role <> 'pemilik'
     where s.closed_at is null and pos__device_status(s.device) = 'approved' and not exists (select 1 from pos_masuk m where m.user_id = s.cashier and m.hari >= pos__hari(now()) - 1)
$$;

-- ---------- Izin berakhir sendiri ----------
create or replace function public.pos__masuk_tutup() returns trigger
language plpgsql security definer set search_path = public as $$
declare v timestamptz := now() + make_interval(mins => coalesce((select beres_menit from pos_masuk_setelan where id = 1), 60));
  v_toko boolean := not coalesce(new.handover, false) and not exists (select 1 from pos_shifts where closed_at is null and id <> new.id);
begin
  -- yang menutup laci selalu dapat waktu beres-beres dan absen pulang, walau batas jamnya sudah lewat
  update pos_masuk set habis = case when v_toko then v else greatest(habis, v) end, akhir = case when v_toko then 'tutup' else akhir end
   where user_id = new.cashier and setuju and diputus <= new.opened_at and hari >= pos__hari(new.opened_at) and coalesce(akhir, 'tutup') = 'tutup';
  if v_toko then update pos_masuk set habis = least(habis, v), akhir = 'tutup' where user_id <> new.cashier and setuju and akhir is null and habis > now(); end if;
  return null;
end $$;
drop trigger if exists pos_masuk_tutup on public.pos_shifts;
create trigger pos_masuk_tutup after update of closed_at on public.pos_shifts for each row
  when (old.closed_at is null and new.closed_at is not null) execute function public.pos__masuk_tutup();

create or replace function public.pos__masuk_absen() returns trigger
language plpgsql security definer set search_path = public as $$
declare m pos_masuk;
begin
  if coalesce(new.practice, false) or new.photo_path like 'koreksi:%' then return new; end if;
  if new.kind = 'pulang' then
    update pos_masuk set akhir = 'pulang', habis = least(habis, now()) where user_id = new.user_id and setuju and diputus <= new.at and akhir is distinct from 'dikeluarkan' and hari >= pos__hari(now()) - 1;
  elsif new.offline_diterima is null then
    -- Menunggu pemilik bukan telat: jam minta yang dipakai, asal absennya paling lambat 15 menit sesudah disetujui.
    select * into m from pos_masuk where user_id = new.user_id and device = new.device and setuju and hari = pos__hari(now()) order by diminta desc limit 1;
    if m.id is not null and new.at <= m.diputus + interval '15 minutes' and m.diminta < new.at
       and not exists (select 1 from pos_attendance where user_id = new.user_id and at >= m.diminta) then
      new.at_asli := new.at; new.at := m.diminta;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists pos_masuk_absen on public.pos_attendance;
create trigger pos_masuk_absen before insert on public.pos_attendance for each row execute function public.pos__masuk_absen();

-- ---------- Kabar email ke pemilik ----------
create or replace function public.pos_masuk_kabar_ambil(p_max int default 5) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  with x as (select k.id from pos_masuk_kabar k join pos_masuk m on m.id = k.masuk_id join kk_staff s on s.user_id = k.user_id and s.role = 'pemilik'
              where not k.terkirim and k.coba < 4 and m.setuju is null and m.diminta > now() - interval '2 hours' and (k.ambil_at is null or k.ambil_at < now() - interval '3 minutes')
              order by m.diminta limit least(greatest(coalesce(p_max, 5), 0), 10) for update of k skip locked),
    y as (update pos_masuk_kabar k set ambil_at = now(), coba = coba + 1 from x where k.id = x.id returning k.*)
  select coalesce(jsonb_agg(jsonb_build_object('id', y.id, 'email', coalesce(e.tujuan, a.email), 'jenis', 'masuk', 'tanggal', m.hari, 'isi',
      jsonb_build_object('nama', coalesce(nullif(trim(s.name), ''), 'Karyawan'), 'hp', d.label, 'hp_baru', d.approved_at is null, 'jam', m.diminta, 'luar', coalesce((pos__masuk_jadwal(m)->>'luar')::boolean, false)))), '[]')
    into v from y join pos_masuk m on m.id = y.masuk_id join kk_staff s on s.user_id = m.user_id join pos_devices d on d.id = m.device
      join auth.users a on a.id = y.user_id and a.email_confirmed_at is not null left join keu_laporan_email e on e.user_id = y.user_id;
  return v;
end $$;
create or replace function public.pos_masuk_kabar_hasil(p_id uuid, p_ok boolean) returns void
language sql security definer set search_path = public as $$ update pos_masuk_kabar set terkirim = p_ok where id = p_id $$;
-- Langsung dikirim saat diminta; yang gagal diulang jadwal tiap menit. Gagal mengirim tidak pernah menggagalkan permintaan.
create or replace function public.pos__masuk_kirim() returns void
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_net') and exists (select 1 from pg_extension where extname = 'supabase_vault') then
    execute $q$ select net.http_post(url := 'https://trqjrhgtvvfviwcdhccp.supabase.co/functions/v1/laporan-pemilik',
      headers := jsonb_build_object('content-type', 'application/json', 'apikey', 'sb_publishable_u1ddXj_2pbs27cqPpJi9Zg_Q78So7lr', 'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'wa_cron_secret')),
      body := '{}'::jsonb, timeout_milliseconds := 60000) $q$;
  end if;
exception when others then raise warning 'kabar masuk belum terkirim';
end $$;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute $s$ select cron.schedule('kabar-masuk', '* * * * *', $c$ select public.pos__masuk_kirim() where exists (select 1 from public.pos_masuk_kabar k join public.pos_masuk m on m.id = k.masuk_id
      where not k.terkirim and k.coba < 4 and m.setuju is null and m.diminta > now() - interval '2 hours') $c$) $s$;
  end if;
end $$;

-- ---------- Tambalan di tempat (isi lain tidak disalin, supaya versi yang lebih baru tidak tertimpa). Pola harus ketemu tepat sekali. ----------
do $$
declare r record; d text; n int; f regprocedure;
begin
  for r in select * from (values
    ('kk_is_owner', 's.role = ''admin'' and coalesce(', 's.role = ''admin'' and pos__masuk_sah() and coalesce('),
    ('pos__batal_manajer', 'jabatan = ''manajer'')', 'jabatan = ''manajer'') and pos__masuk_sah()'),
    ('kk__juara_atur', 's.role = ''admin'' and to_jsonb', 's.role = ''admin'' and pos__masuk_sah() and to_jsonb'),
    ('keu__tingkat', 's.role = ''admin''', 's.role = ''admin'' and pos__masuk_sah()'),
    ('pos_member_email', 'if not exists (select 1 from kk_staff where user_id = auth.uid()) then', 'if not kk_is_staff() then'),
    ('pos_cabang_boleh', 'select auth.uid() is not null and', 'select auth.uid() is not null and (public.kk_is_staff() or not exists (select 1 from public.kk_staff where user_id = auth.uid())) and'),
    ('pos_checkout', 'v_held boolean := false;', 'v_held boolean := false; v_sisa text;'),
    ('pos_checkout', 'if not kk_is_staff() then raise exception ''Khusus kasir''; end if;',
      'if not kk_is_staff() then
    if (p->>''offline'')::boolean then v_sisa := pos__masuk_kiriman(p->>''device'', (p->>''client_at'')::timestamptz); end if;
    if v_sisa is null then raise exception ''Khusus kasir''; end if;
    v_held := v_sisa = ''tahan'';
  end if;'),
    ('booth_card_draw', 'if not kk_is_staff() then', 'if not kk_is_staff() and not kk_masuk_booth() then'),
    ('booth_finish', 'if not kk_is_staff() then', 'if not kk_is_staff() and not kk_masuk_booth() then'),
    ('booth_izin', 'if not kk_is_staff() then', 'if not kk_is_staff() and not kk_masuk_booth() then'),
    ('booth_session_event', 'if not kk_is_staff() then', 'if not kk_is_staff() and not kk_masuk_booth() then'),
    ('booth_session_abandon', 'if not kk_is_staff() then', 'if not kk_is_staff() and not kk_masuk_booth() then'),
    ('booth_antre_kirim', 'if not kk_is_staff() then', 'if not kk_is_staff() and not kk_masuk_booth() then'),
    ('booth_antre_status', 'if not kk_is_staff() then', 'if not kk_is_staff() and not kk_masuk_booth() then'),
    ('booth_email_catat', 'if not kk_is_staff() then', 'if not kk_is_staff() and not kk_masuk_booth() then'),
    ('booth_kiosk_qris_status', 'if not kk_is_staff() then', 'if not kk_is_staff() and not kk_masuk_tiket(p_device, p_id, null) then'),
    ('booth_ticket_check', 'if not kk_is_staff() then', 'if not kk_is_staff() and not kk_masuk_tiket(p_device, null, p_code) then'),
    ('booth_session_start', 'if not kk_is_staff() then', 'if not kk_is_staff() and not kk_masuk_tiket(p_device, null, p_ticket) then'),
    ('booth__r2_unggah_ok', 'public.kk_is_staff() and', '(public.kk_is_staff() or public.kk_masuk_booth()) and'),
    ('pos_attend_offline', 'if not kk_is_staff() then', 'if not kk_is_staff() and pos__masuk_kiriman(p_device, now() - (p_hp_now - p_at_hp)) is distinct from ''biasa'' then')) v(nama, dari, ke)
  loop
    -- papan juara dan bagian booth yang belum dipasang: dilewati
    if (r.nama = 'kk__juara_atur' or r.nama like 'booth%') and not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.nama) then continue; end if;
    select p.oid::regprocedure into strict f from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.nama;
    d := pg_get_functiondef(f);
    if position(r.ke in d) > 0 then continue; end if;  -- sudah ditambal
    n := (length(d) - length(replace(d, r.dari, ''))) / length(r.dari);
    if n <> 1 then raise exception 'Tambalan % tidak cocok (% kali)', r.nama, n; end if;
    execute replace(d, r.dari, r.ke);
  end loop;
end $$;
drop policy if exists pos_bukti_unggah on storage.objects;
create policy pos_bukti_unggah on storage.objects for insert to authenticated
  with check (bucket_id = 'bukti' and (public.kk_is_staff() or public.pos_masuk_sisa()) and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists booth_unggah on storage.objects;
create policy booth_unggah on storage.objects for insert to authenticated
  with check (bucket_id = 'booth' and (public.kk_is_staff() or public.kk_masuk_booth()) and public.booth__upload_ok(name));

revoke execute on function public.pos__masuk_nyala(), public.pos__masuk_berlaku(public.pos_masuk), public.pos__masuk_sah(), public.pos__masuk_kiriman(text, timestamptz),
  public.pos__masuk_jadwal(public.pos_masuk), public.pos__masuk_tutup(), public.pos__masuk_absen(), public.pos__masuk_kirim(), public.pos__masuk_lanjut(),
  public.pos_masuk_kabar_ambil(int), public.pos_masuk_kabar_hasil(uuid, boolean) from public, anon, authenticated;
revoke execute on function public.pos_masuk_sisa(), public.kk_masuk_booth(), public.pos_masuk(text, text, boolean), public.pos_masuk_daftar(), public.pos_masuk_putus(uuid, boolean),
  public.pos_masuk_keluarkan(uuid), public.pos_masuk_atur(boolean, int, int), public.pos_masuk_kembalikan() from public, anon;
grant execute on function public.pos_masuk_sisa(), public.kk_masuk_booth(), public.pos_masuk(text, text, boolean), public.pos_masuk_daftar(), public.pos_masuk_putus(uuid, boolean),
  public.pos_masuk_keluarkan(uuid), public.pos_masuk_atur(boolean, int, int), public.pos_masuk_kembalikan() to authenticated;
grant execute on function public.pos_masuk_kabar_ambil(int), public.pos_masuk_kabar_hasil(uuid, boolean) to service_role;
select public.pos__masuk_lanjut() where public.pos__masuk_nyala();
commit;
