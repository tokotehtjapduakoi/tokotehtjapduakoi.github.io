-- =====================================================================
-- iPADBOOTH · Tjap Dua Koi — Japanese Modern Memory Atelier
-- Skema photobooth iPad: pengaturan, tema, sesi, memori (hasil + QR).
--
-- Cara pakai: jalankan SETELAH kolam/setup.sql dan kasir/setup.sql
-- (dipakai: kk_is_staff, kk_owner_mfa, pos__audit). Supabase > SQL Editor >
-- New query, tempel SELURUH isi file, Run. Aman dijalankan ulang: tabel
-- tidak dihapus, fungsi diperbarui.
--
-- Prinsip:
-- - Klien tidak menyentuh tabel booth_* langsung: semua lewat fungsi booth_*.
-- - iPad kiosk = akun staf (kk_staff, dikelola di Kasir) + iPad yang
--   disetujui pemilik di Pemilik Booth → Perangkat (booth_devices).
-- - Foto/video pelanggan di bucket PRIVAT 'booth'. Halaman QR hanya bisa
--   membuka berkas lewat token acak 128-bit (disimpan sebagai hash) yang
--   mengembalikan tanda tangan URL berbatas waktu.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------- Pengaturan (satu baris) ----------
create table if not exists public.booth_settings(
  id int primary key default 1 check (id = 1),
  retention_days int not null default 14 check (retention_days between 1 and 90),
  idle_seconds int not null default 90 check (idle_seconds between 30 and 600),
  motion_enabled boolean not null default true,
  mirror boolean not null default true,
  maintenance boolean not null default false,
  maintenance_note text not null default '' check (length(maintenance_note) <= 200),
  max_sessions_10min int not null default 40 check (max_sessions_10min between 1 and 500),
  updated_at timestamptz not null default now()
);
insert into public.booth_settings(id) values (1) on conflict (id) do nothing;

-- ---------- Perangkat kiosk ----------
-- Terpisah dari pos_devices: iPad booth dipegang pelanggan, jadi TIDAK boleh lolos pemeriksaan
-- perangkat kasir (pos_checkout dsb.). Disetujui pemilik di Pemilik Booth → Perangkat.
create table if not exists public.booth_devices(
  id text primary key check (id ~ '^[0-9a-f]{32}$'),
  label text not null default '' check (length(label) <= 80),
  requested_by uuid,
  requested_at timestamptz not null default now(),
  approved_at timestamptz,
  revoked_at timestamptz
);

-- ---------- Tema (Universal Theme Engine) ----------
-- config: warna, pola, judul, font (divalidasi booth__theme_cfg). overlay_path: PNG transparan
-- resmi di bucket publik 'booth-aset' (aset desain resmi, terpisah dari berkas pelanggan).
create table if not exists public.booth_themes(
  id text primary key check (id ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
  name text not null check (length(trim(name)) between 1 and 60),
  category text not null default 'originals' check (category in
    ('originals','music','movie','anime','gaming','retro','fantasy','seasonal','event','custom')),
  config jsonb not null default '{}'::jsonb,
  overlay_path text,
  active boolean not null default true,
  starts_at timestamptz,
  ends_at timestamptz,
  sort int not null default 0,
  updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);

-- ---------- Sesi pelanggan di kiosk ----------
create table if not exists public.booth_sessions(
  id uuid primary key default gen_random_uuid(),
  device text not null,
  started_by uuid not null,
  theme_id text references public.booth_themes(id) on delete set null,
  layout text not null check (layout in ('single','strip2','strip3','strip4','grid4')),
  lang text not null default 'id' check (lang in ('id','en')),
  status text not null default 'open' check (status in ('open','done','abandoned')),
  shots int not null default 0,
  retakes int not null default 0,
  capture_fails int not null default 0,
  motion boolean not null default false,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists booth_sessions_created on public.booth_sessions(created_at);
create index if not exists booth_sessions_device on public.booth_sessions(device, created_at);

-- ---------- Memori (hasil akhir, dibuka lewat QR) ----------
create table if not exists public.booth_memories(
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null unique references public.booth_sessions(id) on delete cascade,
  token_hash text not null unique,
  photo_path text not null,
  photo_sig text not null,
  motion_path text,
  motion_sig text,
  mirror boolean not null default false,
  bytes bigint not null default 0 check (bytes >= 0),
  theme_name text not null default '',
  layout text not null,
  views int not null default 0,
  last_view_at timestamptz,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  purged_at timestamptz
);
create index if not exists booth_memories_expires on public.booth_memories(expires_at);

-- ---------- Tema bawaan (Tjap Dua Koi Originals) ----------
-- Warna dari identitas toko: hijau #0E4D32, marun #7A1F2B, emas #C9A24B, krem #F6EFDF.
insert into public.booth_themes(id, name, category, config, sort) values
 ('koi-klasik', 'Koi Klasik', 'originals',
  '{"paper":"#F6EFDF","ink":"#0E4D32","accent":"#C9A24B","pattern":"fret","font":"serif","title":"Tjap Dua Koi","subtitle":"Sepasang koi, segelas teh","showLogo":true,"filter":"asli"}', 1),
 ('malam-emas', 'Malam Emas', 'originals',
  '{"paper":"#08301F","ink":"#F6EFDF","accent":"#C9A24B","pattern":"seigaiha","font":"serif","title":"Tjap Dua Koi","subtitle":"Memory Atelier","showLogo":true,"filter":"hangat"}', 2),
 ('lampion', 'Lampion Garden', 'originals',
  '{"paper":"#7A1F2B","ink":"#F6EFDF","accent":"#C9A24B","pattern":"dots","font":"serif","title":"Lampion Garden","subtitle":"Samarinda","showLogo":true,"filter":"hangat"}', 3),
 ('teh-sore', 'Teh Sore Retro', 'retro',
  '{"paper":"#EFE3C8","ink":"#5B3A1E","accent":"#B3262E","pattern":"wave","font":"mono","title":"Teh Sore","subtitle":"Tjap Dua Koi","showLogo":true,"filter":"sepia"}', 4)
on conflict (id) do nothing;

-- ---------- Tahap 2: Receipt Studio + Kartu Koi (TCG) ----------
-- Gaya baru 'receipt', 'card', 'poster' (Scene Memory), 'tiket' (Music Memory); semuanya 1 foto. extra = data sesi dari server (kartu: serial, rarity, kekuatan).
alter table public.booth_sessions add column if not exists extra jsonb not null default '{}'::jsonb;
alter table public.booth_sessions drop constraint if exists booth_sessions_layout_check;
alter table public.booth_sessions add constraint booth_sessions_layout_check
  check (layout in ('single','strip2','strip3','strip4','grid4','receipt','card','poster','tiket'));
-- Peluang rarity kartu (bobot relatif, diatur pemilik).
alter table public.booth_settings add column if not exists card_rates jsonb not null default
  '{"Common":40,"Uncommon":25,"Rare":15,"Super Rare":9,"Ultra Rare":5,"Epic":3,"Legendary":2,"Secret Rare":1}'::jsonb;
create sequence if not exists public.booth_card_serial;

-- ---------- Tahap 3: Bayar (tiket booth) ----------
-- Pemilik menyalakan pay_enabled → kiosk meminta KODE TIKET sebelum foto. Tiket didapat member Kolam Koi di
-- /booth/bayar/: tukar poin (langsung siap) atau QRIS + foto bukti (menunggu dicek kasir/admin di /booth/kasir/).
-- Voucher = tiket gratis buatan pemilik. Kartu Koi dari booth = kenang-kenangan, tidak bernilai tukar.
alter table public.booth_settings add column if not exists pay_enabled boolean not null default false;
alter table public.booth_settings add column if not exists pay_points boolean not null default true;
alter table public.booth_settings add column if not exists pay_qris boolean not null default true;
alter table public.booth_settings add column if not exists price_points int not null default 30 check (price_points between 1 and 10000);
alter table public.booth_settings add column if not exists price_rupiah int not null default 25000 check (price_rupiah between 1000 and 10000000);
alter table public.booth_settings add column if not exists proof_days int not null default 30 check (proof_days between 1 and 365);
-- Cetak hasil foto (Pemilik Booth -> Atur): aktif, otomatis setelah foto jadi (bawaan tidak), salinan 1-2,
-- lebar struk thermal 58/80, foto = printer foto 4R sudah ada (bawaan belum).
alter table public.booth_settings add column if not exists print jsonb not null
  default '{"aktif": true, "otomatis": false, "salinan": 1, "struk_mm": 80, "foto": false, "mutu": "tajam"}'::jsonb;
-- Musik video Struk Hidup per jenis struk: {"<jenis>|semua": {"path": "musik/...", "judul": "...", "mulai": detik, "izin": true}}.
-- File di bucket PRIVAT booth-musik. Pemilik wajib menyatakan punya izin memakai lagunya (izin = true).
alter table public.booth_settings add column if not exists musik jsonb not null default '{}'::jsonb;
-- Mutu foto thermal (tajam/halus/kontras): lengkapi baris lama yang belum punya kuncinya.
update public.booth_settings set print = print || '{"mutu": "tajam"}'::jsonb where id = 1 and not print ? 'mutu';

create table if not exists public.booth_tickets(
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z2-9]{6}$'),
  method text not null check (method in ('poin', 'qris', 'voucher')),
  status text not null default 'siap' check (status in ('menunggu', 'siap', 'ditolak', 'dipakai')),
  member_id uuid references public.kk_members(user_id) on delete set null,
  points int not null default 0,
  cards jsonb not null default '{}'::jsonb,
  amount int not null default 0,
  proof_path text unique,
  note text not null default '' check (length(note) <= 200),
  created_by uuid,
  created_at timestamptz not null default now(),
  decided_by uuid,
  decided_at timestamptz,
  used_at timestamptz,
  used_session uuid,
  used_device text,
  proof_purged_at timestamptz
);
create index if not exists booth_tickets_member on public.booth_tickets(member_id, created_at);
create index if not exists booth_tickets_status on public.booth_tickets(status, created_at);
alter table public.booth_sessions add column if not exists ticket_id uuid references public.booth_tickets(id) on delete set null;
-- Bayar QRIS langsung di iPad: tiket menunggu dibuat kiosk (tanpa member/foto), kasir menerima di /booth/kasir/.
alter table public.booth_tickets add column if not exists kiosk_device text;
alter table public.booth_tickets add column if not exists variant_id bigint;
-- Harga per produk: tiket dari kasir/QRIS iPad hanya berlaku untuk gaya produknya (null = semua gaya: poin, voucher, tiket lama).
alter table public.booth_tickets add column if not exists layouts text[];

-- ---------- Kunci tabel: RLS aktif, tanpa policy, tanpa hak untuk klien ----------
do $$ declare t record; begin
  for t in select c.oid::regclass as rel, c.relkind from pg_class c
           where c.relnamespace = 'public'::regnamespace and c.relname like 'booth\_%' and c.relkind in ('r', 'S') loop
    if t.relkind = 'r' then
      execute format('alter table %s enable row level security', t.rel);
      execute format('revoke all on table %s from public, anon, authenticated', t.rel);
      execute format('grant select, insert, update, delete on table %s to service_role', t.rel);
    else
      execute format('revoke all on sequence %s from public, anon, authenticated', t.rel);
      execute format('grant usage, select on sequence %s to service_role', t.rel);
    end if;
  end loop;
end $$;

-- ---------- Storage ----------
-- 'booth' PRIVAT: hasil pelanggan (JPEG + video gerak), paling besar 10 MB per berkas.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('booth', 'booth', false, 10485760, '{image/jpeg,video/mp4,video/webm}')
on conflict (id) do update set public = false, file_size_limit = 10485760,
  allowed_mime_types = '{image/jpeg,video/mp4,video/webm}';
-- 'booth-aset' PUBLIK: aset desain resmi (overlay bingkai PNG). Bukan tempat berkas pelanggan.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('booth-aset', 'booth-aset', true, 3145728, '{image/png,image/webp}')
on conflict (id) do update set public = true, file_size_limit = 3145728, allowed_mime_types = '{image/png,image/webp}';

-- 'booth-musik' PRIVAT: lagu untuk video Struk Hidup (diunggah pemilik). Tidak publik: lagu tidak bisa diunduh orang luar.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('booth-musik', 'booth-musik', false, 10485760, '{audio/mpeg,audio/mp4,audio/aac,audio/x-m4a,audio/wav,audio/x-wav}')
on conflict (id) do update set public = false, file_size_limit = 10485760,
  allowed_mime_types = '{audio/mpeg,audio/mp4,audio/aac,audio/x-m4a,audio/wav,audio/x-wav}';
drop policy if exists booth_musik_unggah on storage.objects;
create policy booth_musik_unggah on storage.objects for insert to authenticated
  with check (bucket_id = 'booth-musik' and public.kk_owner_mfa() and (storage.foldername(name))[1] = 'musik');
-- Baca (URL bertanda tangan): pemilik dan staf (iPad booth = akun staf) saja.
drop policy if exists booth_musik_baca on storage.objects;
create policy booth_musik_baca on storage.objects for select to authenticated
  using (bucket_id = 'booth-musik' and (public.kk_owner_mfa() or public.kk_is_staff()));
drop policy if exists booth_musik_hapus on storage.objects;
create policy booth_musik_hapus on storage.objects for delete to authenticated
  using (bucket_id = 'booth-musik' and public.kk_owner_mfa());

-- Unggah hasil: hanya ke <uid>/<sesi terbuka milik uid>/photo.jpg | motion.mp4 | motion.webm
create or replace function public.booth__upload_ok(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(
    (string_to_array(p_name, '/'))[1] = auth.uid()::text
    and cardinality(string_to_array(p_name, '/')) = 3
    and (string_to_array(p_name, '/'))[3] in ('photo.jpg', 'motion.mp4', 'motion.webm')
    and exists (select 1 from booth_sessions s
                 where s.id::text = (string_to_array(p_name, '/'))[2]
                   and s.started_by = auth.uid() and s.status = 'open'
                   and s.created_at > now() - interval '2 hours'), false)
$$;
revoke execute on function public.booth__upload_ok(text) from public, anon, authenticated;
grant execute on function public.booth__upload_ok(text) to authenticated; -- dipanggil policy storage (pemanggil = authenticated)

drop policy if exists booth_unggah on storage.objects;
create policy booth_unggah on storage.objects for insert to authenticated
  with check (bucket_id = 'booth' and public.kk_is_staff() and public.booth__upload_ok(name));
-- Baca (untuk membuat URL bertanda tangan): kiosk hanya berkas unggahannya sendiri yang masih baru; pemilik semua.
-- Cetak ulang dari Kasir: staf boleh membaca FOTO hasil (bukan video) yang dibuat 24 jam terakhir dan belum dicabut.
create or replace function public.booth__cetak_ok(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.kk_is_staff() and exists (select 1 from booth_memories m where m.photo_path = p_name
    and m.created_at > now() - interval '24 hours' and m.revoked_at is null and m.purged_at is null), false)
$$;
revoke execute on function public.booth__cetak_ok(text) from public, anon, authenticated;
grant execute on function public.booth__cetak_ok(text) to authenticated; -- dipanggil policy storage

drop policy if exists booth_baca on storage.objects;
create policy booth_baca on storage.objects for select to authenticated
  using (bucket_id = 'booth' and (public.kk_owner_mfa()
         or ((storage.foldername(name))[1] = auth.uid()::text and created_at > now() - interval '2 hours')
         or public.booth__cetak_ok(name)));
drop policy if exists booth_hapus on storage.objects;
create policy booth_hapus on storage.objects for delete to authenticated
  using (bucket_id = 'booth' and public.kk_owner_mfa());
-- Aset resmi: hanya pemilik (aal2) yang mengunggah/menghapus, di folder tema/.
drop policy if exists booth_aset_unggah on storage.objects;
create policy booth_aset_unggah on storage.objects for insert to authenticated
  with check (bucket_id = 'booth-aset' and public.kk_owner_mfa() and (storage.foldername(name))[1] = 'tema');
drop policy if exists booth_aset_baca on storage.objects;
create policy booth_aset_baca on storage.objects for select to authenticated
  using (bucket_id = 'booth-aset' and public.kk_owner_mfa());
drop policy if exists booth_aset_hapus on storage.objects;
create policy booth_aset_hapus on storage.objects for delete to authenticated
  using (bucket_id = 'booth-aset' and public.kk_owner_mfa());

-- 'booth-bukti' PRIVAT: foto bukti bayar QRIS dari member. Member hanya mengunggah ke foldernya sendiri
-- (<uid>/<uuid>.jpg|png|webp) dan tidak bisa membaca; staf membaca lewat URL bertanda tangan; pemilik menghapus.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('booth-bukti', 'booth-bukti', false, 5242880, '{image/jpeg,image/png,image/webp}')
on conflict (id) do update set public = false, file_size_limit = 5242880,
  allowed_mime_types = '{image/jpeg,image/png,image/webp}';
create or replace function public.booth__bukti_ok(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(
    (string_to_array(p_name, '/'))[1] = auth.uid()::text
    and cardinality(string_to_array(p_name, '/')) = 2
    and (string_to_array(p_name, '/'))[2] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
    and exists (select 1 from kk_members m where m.user_id = auth.uid()), false)
$$;
revoke execute on function public.booth__bukti_ok(text) from public, anon, authenticated;
grant execute on function public.booth__bukti_ok(text) to authenticated; -- dipanggil policy storage
drop policy if exists booth_bukti_unggah on storage.objects;
create policy booth_bukti_unggah on storage.objects for insert to authenticated
  with check (bucket_id = 'booth-bukti' and public.booth__bukti_ok(name));
drop policy if exists booth_bukti_baca on storage.objects;
create policy booth_bukti_baca on storage.objects for select to authenticated
  using (bucket_id = 'booth-bukti' and public.kk_is_staff());
drop policy if exists booth_bukti_hapus on storage.objects;
create policy booth_bukti_hapus on storage.objects for delete to authenticated
  using (bucket_id = 'booth-bukti' and public.kk_owner_mfa());

-- ---------- Internal ----------
create or replace function public.booth__device_status(p_device text) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select case when revoked_at is not null then 'revoked'
                               when approved_at is not null then 'approved' else 'pending' end
                     from booth_devices where id = p_device), 'unknown')
$$;
revoke execute on function public.booth__device_status(text) from public, anon, authenticated;

create or replace function public.booth__layout_shots(p_layout text) returns int
language sql immutable as $$
  select case p_layout when 'single' then 1 when 'strip2' then 2 when 'strip3' then 3
                       when 'strip4' then 4 when 'grid4' then 4 when 'receipt' then 1 when 'card' then 1 when 'poster' then 1 when 'tiket' then 1 end
$$;
revoke execute on function public.booth__layout_shots(text) from public, anon, authenticated;

create or replace function public.booth__theme_live(t public.booth_themes) returns boolean
language sql stable as $$
  select t.active and (t.starts_at is null or t.starts_at <= now()) and (t.ends_at is null or t.ends_at > now())
$$;
revoke execute on function public.booth__theme_live(public.booth_themes) from public, anon, authenticated;

-- Bersihkan config tema: hanya kunci yang dikenal, tipe dan panjang diperiksa.
create or replace function public.booth__theme_cfg(p jsonb) returns jsonb
language plpgsql immutable as $$
declare k text; v jsonb; hasil jsonb := '{}'::jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'Config tema harus objek'; end if;
  if length(p::text) > 4000 then raise exception 'Config tema terlalu panjang'; end if;
  for k, v in select * from jsonb_each(p) loop
    if k in ('paper', 'ink', 'accent') then
      if jsonb_typeof(v) <> 'string' or (v #>> '{}') !~ '^#[0-9A-Fa-f]{6}$' then raise exception 'Warna % tidak sah', k; end if;
    elsif k = 'pattern' then
      if (v #>> '{}') not in ('none', 'fret', 'seigaiha', 'wave', 'dots') then raise exception 'Pola tidak dikenal'; end if;
    elsif k = 'font' then
      if (v #>> '{}') not in ('serif', 'sans', 'mono') then raise exception 'Font tidak dikenal'; end if;
    elsif k = 'filter' then
      if (v #>> '{}') not in ('asli', 'hangat', 'sejuk', 'mono', 'sepia', 'pudar', 'cerah') then raise exception 'Filter tidak dikenal'; end if;
    elsif k in ('title', 'subtitle') then
      if jsonb_typeof(v) <> 'string' or length(v #>> '{}') > 40 then raise exception 'Teks % paling panjang 40 huruf', k; end if;
    elsif k = 'showLogo' then
      if jsonb_typeof(v) <> 'boolean' then raise exception 'showLogo harus true/false'; end if;
    else
      continue; -- kunci tak dikenal dibuang
    end if;
    hasil := hasil || jsonb_build_object(k, v);
  end loop;
  return hasil;
end $$;
revoke execute on function public.booth__theme_cfg(jsonb) from public, anon, authenticated;

-- Peluang kartu: tepat 8 rarity, bilangan bulat 0..1000, total > 0.
create or replace function public.booth__card_rates(p jsonb) returns jsonb
language plpgsql immutable as $$
declare k text; hasil jsonb := '{}'::jsonb; v int; total int := 0;
begin
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'Peluang kartu harus objek'; end if;
  foreach k in array array['Common','Uncommon','Rare','Super Rare','Ultra Rare','Epic','Legendary','Secret Rare'] loop
    -- coalesce: kunci yang tidak ada = NULL, dan "NULL <> 'number'" tidak pernah benar
    if coalesce(jsonb_typeof(p->k), '') <> 'number' then raise exception 'Peluang % wajib angka', k; end if;
    v := (p->>k)::numeric::int;
    if v < 0 or v > 1000 then raise exception 'Peluang % harus 0-1000', k; end if;
    total := total + v; hasil := hasil || jsonb_build_object(k, v);
  end loop;
  if total = 0 then raise exception 'Total peluang kartu tidak boleh 0'; end if;
  return hasil;
end $$;
revoke execute on function public.booth__card_rates(jsonb) from public, anon, authenticated;

create or replace function public.booth__theme_out(t public.booth_themes) returns jsonb
language sql stable as $$
  select jsonb_build_object('id', t.id, 'name', t.name, 'category', t.category, 'config', t.config,
    'overlay_path', t.overlay_path, 'sort', t.sort)
$$;
revoke execute on function public.booth__theme_out(public.booth_themes) from public, anon, authenticated;

create or replace function public.booth__settings_out() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('retention_days', s.retention_days, 'idle_seconds', s.idle_seconds,
    'motion_enabled', s.motion_enabled, 'mirror', s.mirror, 'maintenance', s.maintenance,
    'maintenance_note', s.maintenance_note, 'max_sessions_10min', s.max_sessions_10min, 'card_rates', s.card_rates,
    'pay_enabled', s.pay_enabled, 'pay_points', s.pay_points, 'pay_qris', s.pay_qris,
    'price_points', s.price_points, 'price_rupiah', s.price_rupiah, 'proof_days', s.proof_days, 'print', s.print, 'musik', s.musik)
  from booth_settings s where s.id = 1
$$;
revoke execute on function public.booth__settings_out() from public, anon, authenticated;

-- Sesi terbuka milik akun kiosk ini (dikunci untuk update), atau galat.
create or replace function public.booth__my_open(p_session uuid) returns public.booth_sessions
language plpgsql security definer set search_path = public as $$
declare s booth_sessions;
begin
  select * into s from booth_sessions where id = p_session for update;
  if s.id is null or s.started_by is distinct from auth.uid() then raise exception 'Sesi tidak ditemukan'; end if;
  if s.status <> 'open' then raise exception 'Sesi sudah selesai'; end if;
  if s.created_at < now() - interval '2 hours' then raise exception 'Sesi kedaluwarsa'; end if;
  return s;
end $$;
revoke execute on function public.booth__my_open(uuid) from public, anon, authenticated;

-- ---------- Kiosk ----------
create or replace function public.booth_device_request(p_device text, p_label text) returns text
language plpgsql security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  if coalesce(p_device, '') !~ '^[0-9a-f]{32}$' then raise exception 'Kode perangkat tidak sah'; end if;
  if length(coalesce(trim(p_label), '')) > 80 then raise exception 'Nama perangkat terlalu panjang'; end if;
  insert into booth_devices(id, label, requested_by) values (p_device, coalesce(trim(p_label), ''), auth.uid())
  on conflict (id) do nothing;
  if found then
    perform pos__audit('booth_devices', p_device, 'minta', null, (select to_jsonb(d) from booth_devices d where d.id = p_device));
  end if;
  return booth__device_status(p_device);
end $$;

-- Status perangkat + pengaturan + tema yang sedang tayang.
create or replace function public.booth_kiosk(p_device text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_status text;
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  v_status := booth__device_status(p_device);
  if v_status <> 'approved' then return jsonb_build_object('device', v_status); end if;
  return jsonb_build_object('device', v_status, 'settings', booth__settings_out(),
    'produk', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'price', v.price,
                 'layouts', s.kasir_variants -> v.id::text) order by v.price, v.id)
               from booth_settings s join pos_items i on i.id = s.kasir_item_id join pos_variants v on v.item_id = i.id
              where s.id = 1 and i.active and v.active and s.kasir_variants ? v.id::text), '[]'::jsonb),
    'themes', coalesce((select jsonb_agg(booth__theme_out(t) order by t.sort, t.name)
                          from booth_themes t where booth__theme_live(t)), '[]'::jsonb));
end $$;

-- Tiket dari sesi yang ditinggal (tanpa hasil) dikembalikan supaya pelanggan bisa mencoba lagi.
create or replace function public.booth__ticket_release(p_sessions uuid[]) returns void
language sql security definer set search_path = public as $$
  update booth_tickets set status = 'siap', used_at = null, used_session = null, used_device = null
   where status = 'dipakai' and used_session = any(p_sessions)
$$;
revoke execute on function public.booth__ticket_release(uuid[]) from public, anon, authenticated;

drop function if exists public.booth_session_start(text, text, text, text);
create or replace function public.booth_session_start(p_device text, p_layout text, p_theme text, p_lang text,
                                                      p_ticket text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare st booth_settings; v_id uuid; t booth_themes; tk booth_tickets; v_lama uuid[];
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  if booth__device_status(p_device) <> 'approved' then raise exception 'Perangkat belum disetujui pemilik'; end if;
  select * into st from booth_settings where id = 1;
  if st.maintenance then raise exception 'Booth sedang perawatan'; end if;
  if booth__layout_shots(p_layout) is null then raise exception 'Layout tidak dikenal'; end if;
  if coalesce(p_lang, '') not in ('id', 'en') then raise exception 'Bahasa tidak dikenal'; end if;
  select * into t from booth_themes where id = p_theme;
  if t.id is null or not booth__theme_live(t) then raise exception 'Tema tidak tersedia'; end if;
  -- satu kiosk diproses berurutan; sesi lama yang menggantung ditandai ditinggal
  perform pg_advisory_xact_lock(hashtextextended('booth:' || p_device, 0));
  with x as (update booth_sessions set status = 'abandoned'
              where device = p_device and status = 'open' and created_at < now() - interval '30 minutes' returning id)
  select array_agg(id) into v_lama from x;
  if v_lama is not null then perform booth__ticket_release(v_lama); end if;
  if (select count(*) from booth_sessions where device = p_device and created_at > now() - interval '10 minutes')
     >= st.max_sessions_10min then
    raise exception 'Terlalu banyak sesi, tunggu sebentar';
  end if;
  if st.pay_enabled then
    select * into tk from booth_tickets where code = upper(trim(coalesce(p_ticket, ''))) for update;
    if tk.id is null or tk.status <> 'siap' then raise exception 'Kode tiket tidak berlaku'; end if;
    if tk.layouts is not null and not (p_layout = any(tk.layouts)) then raise exception 'Kode tiket ini untuk gaya foto lain'; end if;
  end if;
  insert into booth_sessions(device, started_by, theme_id, layout, lang, ticket_id)
  values (p_device, auth.uid(), p_theme, p_layout, p_lang, tk.id) returning id into v_id;
  if tk.id is not null then
    update booth_tickets set status = 'dipakai', used_at = now(), used_session = v_id, used_device = p_device where id = tk.id;
  end if;
  return v_id;
end $$;

-- Cek kode tiket di kiosk sebelum pelanggan memilih gaya (tidak memakai tiket).
create or replace function public.booth_ticket_check(p_device text, p_code text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare tk booth_tickets;
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  if booth__device_status(p_device) <> 'approved' then raise exception 'Perangkat belum disetujui pemilik'; end if;
  select * into tk from booth_tickets where code = upper(trim(coalesce(p_code, '')));
  if tk.id is null then return jsonb_build_object('ok', false, 'why', 'tidak_ada'); end if;
  if tk.status <> 'siap' then return jsonb_build_object('ok', false, 'why', tk.status); end if;
  return jsonb_build_object('ok', true, 'method', tk.method, 'layouts', to_jsonb(tk.layouts));
end $$;

-- Catat ulang-foto / gagal-kamera (analitik kegagalan capture).
create or replace function public.booth_session_event(p_session uuid, p_kind text) returns void
language plpgsql security definer set search_path = public as $$
declare s booth_sessions;
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  s := booth__my_open(p_session);
  if p_kind = 'retake' then update booth_sessions set retakes = least(retakes + 1, 1000) where id = s.id;
  elsif p_kind = 'fail' then update booth_sessions set capture_fails = least(capture_fails + 1, 1000) where id = s.id;
  else raise exception 'Jenis kejadian tidak dikenal'; end if;
end $$;

create or replace function public.booth_session_abandon(p_session uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  update booth_sessions set status = 'abandoned', finished_at = now()
   where id = p_session and started_by = auth.uid() and status = 'open';
  if found then perform booth__ticket_release(array[p_session]); end if;
end $$;

-- Kartu Koi: rarity diundi DI SERVER (bobot booth_settings.card_rates), serial berurutan per kartu
-- (serial bukan kunci akses; akses tetap lewat token QR). Dipanggil ulang = hasil yang sama.
create or replace function public.booth_card_draw(p_session uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s booth_sessions; v_rates jsonb; v_total numeric; v_r numeric; v_acc numeric := 0; k text; v int;
        v_rar text; v_tier int; v_card jsonb;
        v_urut text[] := array['Common','Uncommon','Rare','Super Rare','Ultra Rare','Epic','Legendary','Secret Rare'];
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  s := booth__my_open(p_session);
  if s.layout <> 'card' then raise exception 'Sesi ini bukan kartu'; end if;
  if s.extra ? 'card' then return s.extra->'card'; end if;
  select card_rates into v_rates from booth_settings where id = 1;
  select coalesce(sum(greatest((v_rates->>x)::numeric, 0)), 0) into v_total from unnest(v_urut) x;
  if v_total <= 0 then raise exception 'Peluang kartu belum diatur'; end if;
  v_r := random() * v_total;
  foreach k in array v_urut loop
    v_acc := v_acc + greatest(coalesce((v_rates->>k)::numeric, 0), 0);
    if v_rar is null and v_r < v_acc then v_rar := k; end if;
  end loop;
  v_rar := coalesce(v_rar, 'Common');
  v_tier := array_position(v_urut, v_rar);
  v_card := jsonb_build_object('rarity', v_rar,
    'serial', 'KOI-' || to_char(now() at time zone 'Asia/Makassar', 'YYMM') || '-' || lpad(nextval('booth_card_serial')::text, 5, '0'),
    'power', 100 * v_tier + floor(random() * 300)::int, 'defense', 100 * v_tier + floor(random() * 300)::int);
  update booth_sessions set extra = extra || jsonb_build_object('card', v_card) where id = s.id;
  return v_card;
end $$;

-- Selesaikan sesi: berkas sudah terunggah, kiosk mengirim tanda tangan URL; server membuat token QR.
-- Token dikembalikan SEKALI; database hanya menyimpan hash-nya.
create or replace function public.booth_finish(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s booth_sessions; st booth_settings; v_photo text; v_motion text; v_token text; v_exp timestamptz;
        v_dasar text; v_theme text; v_bytes bigint;
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  s := booth__my_open((p->>'session')::uuid);
  select * into st from booth_settings where id = 1;
  v_dasar := auth.uid()::text || '/' || s.id::text || '/';
  v_photo := p->>'photo_path';
  if v_photo is distinct from v_dasar || 'photo.jpg' then raise exception 'Path foto tidak sah'; end if;
  if not exists (select 1 from storage.objects where bucket_id = 'booth' and name = v_photo) then
    raise exception 'Foto belum terunggah'; end if;
  -- Batas regex Postgres maks 255 pengulangan: panjang diperiksa terpisah.
  if coalesce(p->>'photo_sig', '') !~ '^[A-Za-z0-9._~-]+$' or length(p->>'photo_sig') not between 16 and 4000 then raise exception 'Tanda tangan foto tidak sah'; end if;
  v_motion := nullif(p->>'motion_path', '');
  if v_motion is not null then
    if not st.motion_enabled then raise exception 'Motion Memory sedang dimatikan'; end if;
    if v_motion not in (v_dasar || 'motion.mp4', v_dasar || 'motion.webm') then raise exception 'Path video tidak sah'; end if;
    if not exists (select 1 from storage.objects where bucket_id = 'booth' and name = v_motion) then
      raise exception 'Video belum terunggah'; end if;
    if coalesce(p->>'motion_sig', '') !~ '^[A-Za-z0-9._~-]+$' or length(p->>'motion_sig') not between 16 and 4000 then raise exception 'Tanda tangan video tidak sah'; end if;
  end if;
  if coalesce((p->>'shots')::int, 0) <> booth__layout_shots(s.layout) then raise exception 'Jumlah foto tidak sesuai layout'; end if;
  if s.layout = 'card' and not (s.extra ? 'card') then raise exception 'Kartu belum diundi'; end if;
  select coalesce(sum((o.metadata->>'size')::bigint), 0) into v_bytes from storage.objects o
   where o.bucket_id = 'booth' and o.name in (v_photo, v_motion);
  select name into v_theme from booth_themes where id = s.theme_id;
  v_token := encode(extensions.gen_random_bytes(16), 'hex');
  v_exp := now() + make_interval(days => st.retention_days);
  insert into booth_memories(session_id, token_hash, photo_path, photo_sig, motion_path, motion_sig, mirror, bytes,
                             theme_name, layout, expires_at)
  values (s.id, encode(extensions.digest(v_token, 'sha256'), 'hex'), v_photo, p->>'photo_sig', v_motion,
          case when v_motion is null then null else p->>'motion_sig' end, coalesce((p->>'mirror')::boolean, false),
          v_bytes, coalesce(v_theme, ''), s.layout, v_exp);
  update booth_sessions set status = 'done', finished_at = now(), shots = (p->>'shots')::int,
         motion = v_motion is not null where id = s.id;
  return jsonb_build_object('token', v_token, 'expires_at', v_exp);
end $$;

-- ---------- Halaman QR (publik, tanpa login) ----------
create or replace function public.booth_memory(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m booth_memories;
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{32}$' then return jsonb_build_object('status', 'not_found'); end if;
  select * into m from booth_memories where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if m.id is null then return jsonb_build_object('status', 'not_found'); end if;
  if m.revoked_at is not null or m.purged_at is not null then return jsonb_build_object('status', 'revoked'); end if;
  if m.expires_at <= now() then return jsonb_build_object('status', 'expired'); end if;
  update booth_memories set views = least(views + 1, 2000000000), last_view_at = now() where id = m.id;
  -- Tidak ada data pribadi: hanya berkas, tema, layout, waktu.
  return jsonb_build_object('status', 'ok', 'photo_path', m.photo_path, 'photo_sig', m.photo_sig,
    'motion_path', m.motion_path, 'motion_sig', m.motion_sig, 'mirror', m.mirror, 'theme_name', m.theme_name, 'layout', m.layout,
    'created_at', m.created_at, 'expires_at', m.expires_at,
    -- verifikasi kartu asli (data undian server, tanpa data pribadi)
    'card', (select s.extra->'card' from booth_sessions s where s.id = m.session_id));
end $$;

-- ---------- Pemilik (aal2) ----------
-- Peran staf saja (tanpa data lain), supaya halaman pemilik tidak meminta verifikasi 2 langkah ke kru biasa.
create or replace function public.booth_me() returns text
language sql stable security definer set search_path = public as $$
  select role from kk_staff where user_id = auth.uid()
$$;

create or replace function public.booth_devices_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return coalesce((select jsonb_agg(to_jsonb(d) || jsonb_build_object('status', booth__device_status(d.id),
            'by_name', (select st.name from kk_staff st where st.user_id = d.requested_by)) order by d.requested_at desc)
          from booth_devices d), '[]'::jsonb);
end $$;

create or replace function public.booth_device_decide(p_device text, p_approve boolean) returns void
language plpgsql security definer set search_path = public as $$
declare v_old jsonb;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  select to_jsonb(d) into v_old from booth_devices d where d.id = p_device;
  if v_old is null then raise exception 'Perangkat tidak ada'; end if;
  if p_approve then update booth_devices set approved_at = now(), revoked_at = null where id = p_device;
  else update booth_devices set revoked_at = now() where id = p_device; end if;
  perform pos__audit('booth_devices', p_device, case when p_approve then 'setujui' else 'cabut' end, v_old,
    (select to_jsonb(d) from booth_devices d where d.id = p_device));
end $$;

create or replace function public.booth_admin_overview(p_days int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_days int := least(greatest(coalesce(p_days, 7), 1), 90); v_dari timestamptz;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  v_dari := date_trunc('day', now() at time zone 'Asia/Makassar') at time zone 'Asia/Makassar'
            - make_interval(days => v_days - 1);
  return jsonb_build_object(
    'days', v_days,
    'totals', (select jsonb_build_object(
        'sessions', count(*), 'done', count(*) filter (where status = 'done'),
        'abandoned', count(*) filter (where status = 'abandoned'),
        'photos', coalesce(sum(shots) filter (where status = 'done'), 0),
        'motion', count(*) filter (where motion), 'retakes', coalesce(sum(retakes), 0),
        'capture_fails', coalesce(sum(capture_fails), 0),
        'avg_seconds', coalesce(round(avg(extract(epoch from finished_at - created_at)) filter (where status = 'done')), 0),
        'guest', count(*), 'member', 0)
      from booth_sessions where created_at >= v_dari),
    'daily', coalesce((select jsonb_agg(jsonb_build_object('day', d.day, 'sessions', d.n, 'done', d.selesai) order by d.day)
      from (select (created_at at time zone 'Asia/Makassar')::date as day, count(*) as n,
                   count(*) filter (where status = 'done') as selesai
              from booth_sessions where created_at >= v_dari group by 1) d), '[]'::jsonb),
    'by_theme', coalesce((select jsonb_agg(jsonb_build_object('theme', x.nama, 'sessions', x.n) order by x.n desc)
      from (select coalesce(t.name, '(terhapus)') as nama, count(*) as n from booth_sessions s
              left join booth_themes t on t.id = s.theme_id where s.created_at >= v_dari and s.status = 'done'
             group by 1) x), '[]'::jsonb),
    'by_layout', coalesce((select jsonb_agg(jsonb_build_object('layout', x.layout, 'sessions', x.n) order by x.n desc)
      from (select layout, count(*) as n from booth_sessions where created_at >= v_dari and status = 'done' group by 1) x), '[]'::jsonb),
    'memories', (select jsonb_build_object('active', count(*) filter (where revoked_at is null and purged_at is null and expires_at > now()),
        'views', coalesce(sum(views), 0)) from booth_memories),
    'storage_bytes', (select coalesce(sum((metadata->>'size')::bigint), 0) from storage.objects where bucket_id in ('booth', 'booth-aset')),
    'settings', booth__settings_out());
end $$;

create or replace function public.booth__print_bersih(p jsonb) returns jsonb
language plpgsql immutable set search_path = public as $$
begin
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'Setelan cetak tidak sah'; end if;
  return jsonb_build_object('aktif', coalesce((p->>'aktif')::boolean, true), 'otomatis', coalesce((p->>'otomatis')::boolean, false),
    'salinan', least(greatest(coalesce((p->>'salinan')::int, 1), 1), 2),
    'struk_mm', case when p->>'struk_mm' in ('58', '80') then (p->>'struk_mm')::int else 80 end,
    'foto', coalesce((p->>'foto')::boolean, false),
    'mutu', case when p->>'mutu' in ('halus', 'tajam', 'kontras') then p->>'mutu' else 'tajam' end);
end $$;
revoke execute on function public.booth__print_bersih(jsonb) from public, anon, authenticated;

-- Bersihkan peta musik: kunci = 'semua' atau jenis struk, isi wajib path musik/..., izin = true (pernyataan pemilik).
create or replace function public.booth__musik_bersih(p jsonb) returns jsonb
language plpgsql immutable set search_path = public as $$
declare k text; v jsonb; m jsonb := '{}'::jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'Setelan musik tidak sah'; end if;
  for k, v in select key, value from jsonb_each(p) loop
    if k not in ('semua', 'klasik', 'makanan', 'ramalan', 'playlist', 'hindia', 'perunggu', 'sahabat', 'ultah', 'kencan') then
      raise exception 'Jenis struk tidak dikenal: %', k; end if;
    if jsonb_typeof(v) <> 'object' or coalesce(v->>'path', '') !~ '^musik/[A-Za-z0-9._-]{1,120}$' then raise exception 'Berkas musik tidak sah'; end if;
    if coalesce((v->>'izin')::boolean, false) is not true then raise exception 'Centang pernyataan izin pemakaian lagu'; end if;
    m := m || jsonb_build_object(k, jsonb_build_object('path', v->>'path', 'judul', left(coalesce(v->>'judul', ''), 80),
      'mulai', least(greatest(coalesce((v->>'mulai')::int, 0), 0), 600), 'izin', true));
  end loop;
  return m;
end $$;
revoke execute on function public.booth__musik_bersih(jsonb) from public, anon, authenticated;

create or replace function public.booth_settings_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_old jsonb;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'Data tidak sah'; end if;
  v_old := booth__settings_out();
  update booth_settings set
    retention_days = coalesce((p->>'retention_days')::int, retention_days),
    idle_seconds = coalesce((p->>'idle_seconds')::int, idle_seconds),
    motion_enabled = coalesce((p->>'motion_enabled')::boolean, motion_enabled),
    mirror = coalesce((p->>'mirror')::boolean, mirror),
    maintenance = coalesce((p->>'maintenance')::boolean, maintenance),
    maintenance_note = coalesce(trim(p->>'maintenance_note'), maintenance_note),
    max_sessions_10min = coalesce((p->>'max_sessions_10min')::int, max_sessions_10min),
    card_rates = case when p ? 'card_rates' then booth__card_rates(p->'card_rates') else card_rates end,
    pay_enabled = coalesce((p->>'pay_enabled')::boolean, pay_enabled),
    pay_points = coalesce((p->>'pay_points')::boolean, pay_points),
    pay_qris = coalesce((p->>'pay_qris')::boolean, pay_qris),
    price_points = coalesce((p->>'price_points')::int, price_points),
    variant_points = case when jsonb_typeof(p->'variant_points') = 'object' then booth__poin_bersih(p->'variant_points') else variant_points end,
    price_rupiah = coalesce((p->>'price_rupiah')::int, price_rupiah),
    proof_days = coalesce((p->>'proof_days')::int, proof_days),
    musik = case when p ? 'musik' then booth__musik_bersih(p->'musik') else musik end,
    print = case when p ? 'print' then booth__print_bersih(case when jsonb_typeof(p->'print') = 'object' then print || (p->'print') else null end) else print end,
    updated_at = now()
  where id = 1;
  perform pos__audit('booth_settings', '1', 'ubah', v_old, booth__settings_out());
  return booth__settings_out();
end $$;

create or replace function public.booth_admin_themes() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return coalesce((select jsonb_agg(to_jsonb(t) || jsonb_build_object('live', booth__theme_live(t)) order by t.sort, t.name)
                     from booth_themes t), '[]'::jsonb);
end $$;

create or replace function public.booth_theme_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id text := lower(trim(p->>'id')); v_old jsonb; v_overlay text := nullif(trim(p->>'overlay_path'), ''); t booth_themes;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if coalesce(v_id, '') !~ '^[a-z0-9][a-z0-9-]{1,39}$' then raise exception 'Kode tema: huruf kecil, angka, tanda minus (2-40)'; end if;
  if length(trim(coalesce(p->>'name', ''))) not between 1 and 60 then raise exception 'Nama tema 1-60 huruf'; end if;
  if v_overlay is not null and not exists (select 1 from storage.objects where bucket_id = 'booth-aset' and name = v_overlay) then
    raise exception 'Berkas overlay tidak ditemukan';
  end if;
  select to_jsonb(x) into v_old from booth_themes x where x.id = v_id;
  insert into booth_themes(id, name, category, config, overlay_path, active, starts_at, ends_at, sort, updated_at)
  values (v_id, trim(p->>'name'), coalesce(p->>'category', 'originals'), booth__theme_cfg(coalesce(p->'config', '{}'::jsonb)),
          v_overlay, coalesce((p->>'active')::boolean, true), nullif(p->>'starts_at', '')::timestamptz,
          nullif(p->>'ends_at', '')::timestamptz, coalesce((p->>'sort')::int, 0), now())
  on conflict (id) do update set name = excluded.name, category = excluded.category, config = excluded.config,
    overlay_path = excluded.overlay_path, active = excluded.active, starts_at = excluded.starts_at,
    ends_at = excluded.ends_at, sort = excluded.sort, updated_at = now()
  returning * into t;
  perform pos__audit('booth_themes', v_id, case when v_old is null then 'tambah' else 'ubah' end, v_old, to_jsonb(t));
  return to_jsonb(t) || jsonb_build_object('live', booth__theme_live(t));
end $$;

create or replace function public.booth_admin_memories(p_limit int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'created_at', m.created_at, 'expires_at', m.expires_at,
      'theme_name', m.theme_name, 'layout', m.layout, 'motion', m.motion_path is not null, 'bytes', m.bytes,
      'views', m.views, 'photo_path', m.photo_path,
      'status', case when m.purged_at is not null then 'purged' when m.revoked_at is not null then 'revoked'
                     when m.expires_at <= now() then 'expired' else 'active' end) order by m.created_at desc)
    from (select * from booth_memories order by created_at desc limit least(greatest(coalesce(p_limit, 50), 1), 200)) m),
    '[]'::jsonb);
end $$;

create or replace function public.booth_memory_revoke(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_old jsonb;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  select to_jsonb(m) - 'token_hash' - 'photo_sig' - 'motion_sig' into v_old from booth_memories m where id = p_id;
  if v_old is null then raise exception 'Memori tidak ada'; end if;
  update booth_memories set revoked_at = coalesce(revoked_at, now()) where id = p_id;
  perform pos__audit('booth_memories', p_id::text, 'cabut', v_old, null);
end $$;

-- Berkas di bucket 'booth' yang boleh dihapus: milik memori kedaluwarsa/dicabut, atau yatim (> 1 hari tanpa memori).
create or replace function public.booth_cleanup_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return coalesce((select jsonb_agg(o.name order by o.name) from storage.objects o
    where o.bucket_id = 'booth' and (
      exists (select 1 from booth_memories m where o.name in (m.photo_path, m.motion_path)
                and (m.expires_at <= now() or m.revoked_at is not null))
      or (o.created_at < now() - interval '1 day'
          and not exists (select 1 from booth_memories m where o.name in (m.photo_path, m.motion_path))))), '[]'::jsonb);
end $$;

-- Setelah HP pemilik menghapus berkas: tandai memori yang berkasnya sudah tidak ada sebagai purged.
create or replace function public.booth_cleanup_done() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  update booth_memories m set purged_at = now()
   where m.purged_at is null and (m.expires_at <= now() or m.revoked_at is not null)
     and not exists (select 1 from storage.objects o where o.bucket_id = 'booth' and o.name = m.photo_path);
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------- Tiket booth (bayar) ----------
-- Kode 6 huruf tanpa huruf/angka yang mirip (0/O, 1/I/L).
create or replace function public.booth__ticket_code() returns text
language plpgsql volatile security definer set search_path = public, extensions as $$
declare a text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; b bytea; v text; x int;
begin
  loop
    v := '';
    while length(v) < 6 loop
      b := extensions.gen_random_bytes(16);
      for i in 0..15 loop
        x := get_byte(b, i);
        -- 248 = 8 × 31: byte di atasnya dibuang supaya setiap huruf sama peluangnya
        if x < 248 and length(v) < 6 then v := v || substr(a, x % 31 + 1, 1); end if;
      end loop;
    end loop;
    exit when not exists (select 1 from booth_tickets where code = v);
  end loop;
  return v;
end $$;
revoke execute on function public.booth__ticket_code() from public, anon, authenticated;

-- Tampilan tiket untuk member: kode hanya terlihat setelah tiket siap.
create or replace function public.booth__ticket_out(t public.booth_tickets) returns jsonb
language sql stable as $$
  select jsonb_build_object('id', t.id, 'code', case when t.status in ('siap', 'dipakai') then t.code end,
    'method', t.method, 'status', t.status, 'points', t.points, 'amount', t.amount, 'note', t.note,
    'created_at', t.created_at, 'decided_at', t.decided_at, 'used_at', t.used_at)
$$;
revoke execute on function public.booth__ticket_out(public.booth_tickets) from public, anon, authenticated;

-- Halaman /booth/bayar/: harga, poin & kartu yang bisa ditukar, tiket milik member.
create or replace function public.booth_member() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m kk_members; st booth_settings;
begin
  select * into m from kk_members where user_id = auth.uid();
  if m.user_id is null then raise exception 'Masuk sebagai member Kolam Koi dulu'; end if;
  select * into st from booth_settings where id = 1;
  return jsonb_build_object(
    'pay', jsonb_build_object('enabled', st.pay_enabled, 'points', st.pay_points, 'qris', st.pay_qris,
                              'price_points', st.price_points, 'price_rupiah', st.price_rupiah),
    'produk', booth__produk(false),
    'nickname', m.nickname, 'bank', m.bank,
    'cards', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'tier', c.tier, 'qty', i.qty)
                                         order by array_position(array['R','SR','UR'], c.tier), c.id)
                         from kk_inventory i join kk_cards c on c.id = i.card_id
                        where i.member_id = m.user_id and i.qty > 0), '[]'::jsonb),
    'tickets', coalesce((select jsonb_agg(booth__ticket_out(t) order by t.created_at desc)
                           from (select * from booth_tickets where member_id = m.user_id
                                  order by created_at desc limit 20) t), '[]'::jsonb));
end $$;

-- Tukar poin → tiket langsung siap. Aturan poin sama dengan kk_exchange (saldo + kartu R1/SR5/UR25, sisa ke saldo).
drop function if exists public.booth_buy_points(jsonb);
create or replace function public.booth_buy_points(p_cards jsonb, p_variant bigint default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m kk_members; st booth_settings; k text; q int; have int; v_tier text; pts int; t booth_tickets;
        pt jsonb := '{"R":1,"SR":5,"UR":25}'; v_harga int; v_gaya text[]; v_nama text := '';
begin
  select * into st from booth_settings where id = 1;
  if not (st.pay_enabled and st.pay_points) then raise exception 'Tukar poin untuk booth sedang ditutup'; end if;
  -- Harga poin per produk (Pemilik Booth -> Atur). Tanpa produk (aplikasi lama) = harga poin umum, semua gaya.
  v_harga := st.price_points;
  if p_variant is not null then
    select x->>'name', (x->>'points')::int into v_nama, v_harga from jsonb_array_elements(booth__produk(false)) x
     where (x->>'id')::bigint = p_variant;
    if v_harga is null then raise exception 'Produk booth ini tidak dijual'; end if;
    v_gaya := booth__gaya_varian(p_variant);
  end if;
  select * into m from kk_members where user_id = auth.uid() for update;
  if not found then raise exception 'Masuk sebagai member Kolam Koi dulu'; end if;
  if p_cards is not null and jsonb_typeof(p_cards) <> 'object' then raise exception 'Data kartu tidak sah'; end if;
  pts := m.bank;
  for k, q in select key, (value)::int from jsonb_each_text(coalesce(p_cards, '{}'::jsonb)) loop
    if q < 0 then raise exception 'Jumlah kartu tidak valid'; end if;
    if q = 0 then continue; end if;
    select tier into v_tier from kk_cards where id = k;
    if v_tier is null then raise exception 'Kartu tidak dikenal'; end if;
    select i.qty into have from kk_inventory i where i.member_id = m.user_id and i.card_id = k for update;
    if coalesce(have, 0) < q then raise exception 'Kartu % tidak cukup', k; end if;
    pts := pts + q * (pt->>v_tier)::int;
  end loop;
  if pts < v_harga then raise exception 'Poin belum cukup'; end if;
  for k, q in select key, (value)::int from jsonb_each_text(coalesce(p_cards, '{}'::jsonb)) loop
    if q > 0 then update kk_inventory set qty = qty - q where member_id = m.user_id and card_id = k; end if;
  end loop;
  update kk_members set bank = pts - v_harga where user_id = m.user_id;
  insert into booth_tickets(code, method, status, member_id, points, cards, created_by, layouts, note)
  values (booth__ticket_code(), 'poin', 'siap', m.user_id, v_harga, coalesce(p_cards, '{}'::jsonb), auth.uid(), v_gaya, v_nama)
  returning * into t;
  return booth__ticket_out(t) || jsonb_build_object('bank', pts - v_harga);
end $$;

-- QRIS: member sudah mengunggah foto bukti ke booth-bukti/<uid>/<uuid>.ext → tiket menunggu dicek staf.
drop function if exists public.booth_buy_qris(text);
create or replace function public.booth_buy_qris(p_proof text, p_variant bigint default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare st booth_settings; t booth_tickets; v_harga int; v_gaya text[]; v_nama text := '';
begin
  select * into st from booth_settings where id = 1;
  if not (st.pay_enabled and st.pay_qris) then raise exception 'Bayar QRIS untuk booth sedang ditutup'; end if;
  if not exists (select 1 from kk_members where user_id = auth.uid()) then raise exception 'Masuk sebagai member Kolam Koi dulu'; end if;
  if not booth__bukti_ok(p_proof) then raise exception 'Berkas bukti tidak sah'; end if;
  if not exists (select 1 from storage.objects where bucket_id = 'booth-bukti' and name = p_proof) then
    raise exception 'Foto bukti belum terunggah'; end if;
  if exists (select 1 from booth_tickets where proof_path = p_proof) then raise exception 'Bukti ini sudah dipakai'; end if;
  perform pg_advisory_xact_lock(hashtextextended('booth-qris:' || auth.uid()::text, 0));
  if (select count(*) from booth_tickets where member_id = auth.uid() and status = 'menunggu') >= 3 then
    raise exception 'Masih ada 3 bukti yang menunggu dicek kasir';
  end if;
  v_harga := st.price_rupiah;
  if p_variant is not null then
    select x->>'name', (x->>'price')::int into v_nama, v_harga from jsonb_array_elements(booth__produk(false)) x
     where (x->>'id')::bigint = p_variant;
    if v_harga is null then raise exception 'Produk booth ini tidak dijual'; end if;
    v_gaya := booth__gaya_varian(p_variant);
  end if;
  insert into booth_tickets(code, method, status, member_id, amount, proof_path, created_by, layouts, note, variant_id)
  values (booth__ticket_code(), 'qris', 'menunggu', auth.uid(), v_harga, p_proof, auth.uid(), v_gaya, v_nama, p_variant)
  returning * into t;
  return booth__ticket_out(t);
end $$;

-- Kasir/admin: daftar bukti QRIS (menunggu dulu, lalu yang diputuskan 24 jam terakhir).
create or replace function public.booth_qris_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  return coalesce((select jsonb_agg(x.j order by x.urut, x.w) from (
    select case when t.status = 'menunggu' then 0 else 1 end urut,
           case when t.status = 'menunggu' then extract(epoch from t.created_at) else -extract(epoch from t.decided_at) end w,
           jsonb_build_object('id', t.id, 'status', t.status, 'amount', t.amount, 'proof_path', t.proof_path,
             'note', t.note, 'created_at', t.created_at, 'decided_at', t.decided_at,
             'ipad', t.kiosk_device is not null, 'code', case when t.kiosk_device is not null then t.code end,
             'nota', t.kiosk_device is not null or t.variant_id is not null, 'produk', t.note,
             'nickname', m.nickname, 'phone4', right(m.phone, 4),
             'by_name', (select s.name from kk_staff s where s.user_id = t.decided_by)) j
      from booth_tickets t left join kk_members m on m.user_id = t.member_id
     where t.method = 'qris' and (t.status = 'menunggu' or t.decided_at > now() - interval '24 hours')
     order by 1, 2 limit 100) x), '[]'::jsonb);
end $$;

create or replace function public.booth_qris_decide(p_id uuid, p_ok boolean, p_note text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t booth_tickets; v_old jsonb; v_note text := trim(coalesce(p_note, ''));
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  select * into t from booth_tickets where id = p_id and method = 'qris' for update;
  if t.id is null then raise exception 'Bukti tidak ada'; end if;
  if t.status <> 'menunggu' then raise exception 'Bukti ini sudah diputuskan'; end if;
  if t.member_id = auth.uid() then raise exception 'Tidak boleh memeriksa bukti milik sendiri'; end if;
  -- QRIS dari iPad: akun kru yang membuatnya (login di iPad) tidak boleh menerima sendiri; kasir yang melihat uang masuk.
  if t.kiosk_device is not null and t.created_by = auth.uid() then raise exception 'Pembayaran dari iPad diterima akun kasir, bukan akun iPad'; end if;
  if p_ok is null then raise exception 'Pilih terima atau tolak'; end if;
  -- Terima QRIS = uang masuk toko: wajib foto bukti kasir + nota lunas (booth_qris_terima). Di sini hanya tolak.
  -- (tiket QRIS lama tanpa produk tetap boleh diterima di sini: tidak ada varian untuk nota)
  if p_ok and (t.kiosk_device is not null or t.variant_id is not null) then
    raise exception 'Terima QRIS booth harus dengan foto bukti kasir. Muat ulang aplikasi kasir.';
  end if;
  if not p_ok and length(v_note) not between 3 and 200 then raise exception 'Tulis alasan penolakan (3-200 huruf)'; end if;
  if length(v_note) > 200 then raise exception 'Catatan paling panjang 200 huruf'; end if;
  v_old := to_jsonb(t);
  update booth_tickets set status = case when p_ok then 'siap' else 'ditolak' end, note = v_note,
         decided_by = auth.uid(), decided_at = now()
   where id = p_id returning * into t;
  perform pos__audit('booth_tickets', p_id::text, case when p_ok then 'terima' else 'tolak' end, v_old, to_jsonb(t));
  return jsonb_build_object('id', t.id, 'status', t.status);
end $$;

-- Pemilik: voucher = tiket gratis siap pakai (kode diketik di kiosk).
create or replace function public.booth_voucher_create(p_count int, p_note text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_codes jsonb := '[]'::jsonb; t booth_tickets; v_note text := trim(coalesce(p_note, ''));
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if coalesce(p_count, 0) not between 1 and 50 then raise exception 'Jumlah voucher 1-50'; end if;
  if length(v_note) > 200 then raise exception 'Catatan paling panjang 200 huruf'; end if;
  for i in 1..p_count loop
    insert into booth_tickets(code, method, status, note, created_by)
    values (booth__ticket_code(), 'voucher', 'siap', v_note, auth.uid()) returning * into t;
    v_codes := v_codes || to_jsonb(t.code);
  end loop;
  perform pos__audit('booth_tickets', 'voucher', 'buat', null, jsonb_build_object('count', p_count, 'note', v_note, 'codes', v_codes));
  return v_codes;
end $$;

-- Pemilik: batalkan tiket yang belum dipakai (voucher bocor, salah terima, dll.).
create or replace function public.booth_ticket_cancel(p_id uuid, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare t booth_tickets; v_old jsonb; v_note text := trim(coalesce(p_note, ''));
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if length(v_note) not between 3 and 200 then raise exception 'Tulis alasan (3-200 huruf)'; end if;
  select * into t from booth_tickets where id = p_id for update;
  if t.id is null then raise exception 'Tiket tidak ada'; end if;
  if t.status not in ('siap', 'menunggu') then raise exception 'Tiket ini sudah dipakai atau ditolak'; end if;
  v_old := to_jsonb(t);
  update booth_tickets set status = 'ditolak', note = v_note, decided_by = auth.uid(), decided_at = now()
   where id = p_id returning * into t;
  perform pos__audit('booth_tickets', p_id::text, 'batal', v_old, to_jsonb(t));
end $$;

create or replace function public.booth_admin_tickets(p_limit int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_dari timestamptz := now() - interval '30 days';
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return jsonb_build_object(
    'summary', (select jsonb_build_object(
        'qris_rupiah', coalesce(sum(amount) filter (where method = 'qris' and status in ('siap', 'dipakai')), 0),
        'qris', count(*) filter (where method = 'qris' and status in ('siap', 'dipakai')),
        'qris_waiting', count(*) filter (where method = 'qris' and status = 'menunggu'),
        'points', coalesce(sum(points) filter (where method = 'poin'), 0),
        'poin', count(*) filter (where method = 'poin'),
        'voucher_used', count(*) filter (where method = 'voucher' and status = 'dipakai'),
        'unused', count(*) filter (where status = 'siap'))
      from booth_tickets where created_at >= v_dari),
    'tickets', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'code', t.code, 'method', t.method, 'status', t.status,
        'points', t.points, 'amount', t.amount, 'note', t.note, 'created_at', t.created_at, 'used_at', t.used_at,
        'nickname', m.nickname) order by t.created_at desc)
      from (select * from booth_tickets order by created_at desc limit least(greatest(coalesce(p_limit, 100), 1), 300)) t
      left join kk_members m on m.user_id = t.member_id), '[]'::jsonb));
end $$;

-- Foto bukti yang boleh dihapus: sudah diputuskan > proof_days hari, atau yatim (> 1 hari tanpa tiket).
create or replace function public.booth_proof_cleanup_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_hari int := (select proof_days from booth_settings where id = 1);
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return coalesce((select jsonb_agg(o.name order by o.name) from storage.objects o
    where o.bucket_id = 'booth-bukti' and (
      exists (select 1 from booth_tickets t where t.proof_path = o.name and t.status <> 'menunggu'
                and t.decided_at < now() - make_interval(days => v_hari))
      or (o.created_at < now() - interval '1 day'
          and not exists (select 1 from booth_tickets t where t.proof_path = o.name)))), '[]'::jsonb);
end $$;

create or replace function public.booth_proof_cleanup_done() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  update booth_tickets t set proof_purged_at = now()
   where t.proof_path is not null and t.proof_purged_at is null and t.status <> 'menunggu'
     and not exists (select 1 from storage.objects o where o.bucket_id = 'booth-bukti' and o.name = t.proof_path);
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------- Hak akses fungsi ----------
-- Hanya fungsi booth_* yang dicabut ulang (hak kk_*/pos_* tidak tersentuh), lalu diberi satu per satu.
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p
           where p.pronamespace = 'public'::regnamespace and p.proname like 'booth\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;
-- Internal tanpa hak klien: booth__device_status, booth__layout_shots, booth__theme_live, booth__theme_cfg,
-- booth__theme_out, booth__settings_out, booth__my_open. booth__upload_ok hanya untuk policy storage (authenticated).
grant execute on function public.booth__upload_ok(text), public.booth__bukti_ok(text), public.booth__cetak_ok(text) to authenticated;
grant execute on function public.booth_me(), public.booth_device_request(text, text), public.booth_devices_list(),
  public.booth_device_decide(text, boolean),
  public.booth_kiosk(text), public.booth_session_start(text, text, text, text, text), public.booth_ticket_check(text, text),
  public.booth_member(),
  public.booth_qris_list(), public.booth_qris_decide(uuid, boolean, text),
  public.booth_voucher_create(int, text), public.booth_ticket_cancel(uuid, text), public.booth_admin_tickets(int),
  public.booth_proof_cleanup_list(), public.booth_proof_cleanup_done(),
  public.booth_session_event(uuid, text), public.booth_session_abandon(uuid), public.booth_finish(jsonb),
  public.booth_card_draw(uuid),
  public.booth_admin_overview(int), public.booth_settings_save(jsonb), public.booth_admin_themes(),
  public.booth_theme_save(jsonb), public.booth_admin_memories(int), public.booth_memory_revoke(uuid),
  public.booth_cleanup_list(), public.booth_cleanup_done() to authenticated;
grant execute on function public.booth_memory(text) to anon, authenticated;


-- Keamanan (saran Supabase advisor, 30 Nov 2026): kunci search_path fungsi pembantu.
-- Taruh paling akhir supaya tetap berlaku setelah create or replace di atas.
alter function public.booth__card_rates(jsonb) set search_path = public;
alter function public.booth__layout_shots(text) set search_path = public;
alter function public.booth__theme_cfg(jsonb) set search_path = public;
alter function public.booth__theme_live(booth_themes) set search_path = public;
alter function public.booth__theme_out(booth_themes) set search_path = public;
alter function public.booth__ticket_out(booth_tickets) set search_path = public;

-- ---------- Tiket booth dari kasir (satu keranjang dengan menu) ----------
-- Item "iPadBooth (1 sesi)" ada di menu kasir & /menu/. Nota LUNAS yang memuatnya otomatis membuat tiket siap pakai
-- (1 tiket per porsi). Nota dibatalkan = tiket yang belum dipakai ikut batal. Nota uji tidak membuat tiket.
-- Item dibuat NONAKTIF: pemilik menyalakan + mengatur harga di Kasir → Atur → Menu.
alter table public.booth_tickets drop constraint if exists booth_tickets_method_check;
alter table public.booth_tickets add constraint booth_tickets_method_check check (method in ('poin', 'qris', 'voucher', 'kasir'));
alter table public.booth_tickets add column if not exists nota_id uuid references public.pos_notas(id) on delete set null;
create index if not exists booth_tickets_nota on public.booth_tickets(nota_id) where nota_id is not null;
alter table public.booth_settings add column if not exists kasir_item_id bigint references public.pos_items(id) on delete set null;

alter table public.booth_settings add column if not exists kasir_variants jsonb not null default '{}'::jsonb;

-- Item "iPadBooth" di kasir: satu varian per produk booth, harga diatur pemilik di Kasir -> Atur -> Menu.
-- kasir_variants: {"<variant_id>": [gaya...]}. Produk yang harganya menyusul dibuat nonaktif.
do $$
declare v_item bigint; v_var bigint; p record; m jsonb := '{}'::jsonb;
begin
  v_item := (select kasir_item_id from booth_settings where id = 1);
  if v_item is null then
    insert into pos_items(name, category, sort, active) values ('iPadBooth', 'Booth', 900, false) returning id into v_item;
    update booth_settings set kasir_item_id = v_item where id = 1;
  end if;
  if (select kasir_variants from booth_settings where id = 1) = '{}'::jsonb then
    update pos_variants set active = false where item_id = v_item; -- varian lama "1 sesi" (tiketnya berlaku semua gaya)
    for p in select * from (values ('Struk Kenangan', 8000, true, array['receipt']),
                                   ('Strip Foto', 15000, true, array['single','strip2','strip3','strip4','grid4']),
                                   ('Kartu Koi', 15000, false, array['card']),
                                   ('Poster Film', 15000, false, array['poster']),
                                   ('Tiket Konser', 15000, false, array['tiket'])) x(nama, harga, aktif, gaya) loop
      insert into pos_variants(item_id, name, price, active) values (v_item, p.nama, p.harga, p.aktif) returning id into v_var;
      insert into pos_price_history(variant_id, price) values (v_var, p.harga);
      m := m || jsonb_build_object(v_var::text, to_jsonb(p.gaya));
    end loop;
    update booth_settings set kasir_variants = m where id = 1;
  end if;
end $$;

-- Gaya yang dibuka satu varian kasir (null = semua gaya).
create or replace function public.booth__gaya_varian(p_variant bigint) returns text[]
language sql stable security definer set search_path = public as $$
  select array(select jsonb_array_elements_text(s.kasir_variants -> p_variant::text)) from booth_settings s
   where s.id = 1 and s.kasir_variants ? p_variant::text
$$;
revoke execute on function public.booth__gaya_varian(bigint) from public, anon, authenticated;

create or replace function public.booth__tiket_dari_nota() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_item bigint := (select kasir_item_id from booth_settings where id = 1); v_status text;
        v_link uuid := nullif(current_setting('booth.tiket_qris', true), '')::uuid;
begin
  if v_item is null or not exists (select 1 from pos_variants v where v.id = new.variant_id and v.item_id = v_item) then return new; end if;
  -- Nota untuk tiket QRIS yang diterima kasir (booth_qris_terima): tautkan tiket itu, jangan buat tiket baru.
  if v_link is not null then
    update booth_tickets set status = 'siap', nota_id = new.nota_id, decided_by = auth.uid(), decided_at = now()
     where id = v_link and status = 'menunggu';
    perform set_config('booth.tiket_qris', '', true);
    return new;
  end if;
  select status into v_status from pos_notas where id = new.nota_id;
  if v_status is distinct from 'lunas' then return new; end if;
  for i in 1..least(new.qty, 20) loop
    insert into booth_tickets(code, method, status, amount, nota_id, note, created_by, layouts)
    values (booth__ticket_code(), 'kasir', 'siap', new.price, new.nota_id, left(new.variant_name, 200), auth.uid(),
            booth__gaya_varian(new.variant_id));
  end loop;
  return new;
end $$;
drop trigger if exists booth_tiket_dari_nota on public.pos_nota_lines;
create trigger booth_tiket_dari_nota after insert on public.pos_nota_lines for each row execute function public.booth__tiket_dari_nota();

create or replace function public.booth__tiket_nota_batal() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'batal' and old.status is distinct from 'batal' then
    update booth_tickets set status = 'ditolak', note = 'Nota dibatalkan', decided_at = now()
     where nota_id = new.id and status = 'siap';
  end if;
  return new;
end $$;
drop trigger if exists booth_tiket_nota_batal on public.pos_notas;
create trigger booth_tiket_nota_batal after update of status on public.pos_notas for each row execute function public.booth__tiket_nota_batal();

-- Kasir: kode tiket booth untuk nota yang baru lunas (ditunjukkan ke pelanggan). [] bila nota tanpa booth.
create or replace function public.booth_tiket_nota(p_nota uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when kk_is_staff() then coalesce((select jsonb_agg(jsonb_build_object('code', t.code, 'status', t.status) order by t.created_at, t.code)
    from booth_tickets t where t.nota_id = p_nota), '[]'::jsonb) end
$$;
revoke execute on function public.booth__tiket_dari_nota(), public.booth__tiket_nota_batal() from public, anon, authenticated;
revoke execute on function public.booth_tiket_nota(uuid) from public, anon;
grant execute on function public.booth_tiket_nota(uuid) to authenticated;

-- ---------- Bayar QRIS langsung di iPad booth ----------
-- Kiosk membuat tiket QRIS "menunggu" + menampilkan QRIS toko dan kodenya. Pelanggan bayar, menunjukkan kode ke kasir.
-- Kasir mencocokkan uang masuk lalu menerima di /booth/kasir/ (booth_qris_decide yang sama). Kiosk memantau status
-- dan lanjut sendiri saat tiket siap. Satu tiket menunggu per iPad: membuat baru membatalkan yang lama.
drop function if exists public.booth_kiosk_qris(text);
create or replace function public.booth_kiosk_qris(p_device text, p_variant bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare st booth_settings; t booth_tickets; v pos_variants;
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  if booth__device_status(p_device) <> 'approved' then raise exception 'Perangkat belum disetujui pemilik'; end if;
  select * into st from booth_settings where id = 1;
  if not (st.pay_enabled and st.pay_qris) then raise exception 'Bayar QRIS untuk booth sedang ditutup'; end if;
  select x.* into v from pos_variants x join pos_items i on i.id = x.item_id
   where x.id = p_variant and i.id = st.kasir_item_id and i.active and x.active;
  if v.id is null then raise exception 'Produk booth ini tidak dijual'; end if;
  perform pg_advisory_xact_lock(hashtextextended('booth-kiosk-qris:' || p_device, 0));
  update booth_tickets set status = 'ditolak', note = 'Ditinggal di iPad', decided_at = now()
   where kiosk_device = p_device and status = 'menunggu';
  insert into booth_tickets(code, method, status, amount, kiosk_device, note, created_by, layouts, variant_id)
  values (booth__ticket_code(), 'qris', 'menunggu', v.price, p_device, left(v.name, 200), auth.uid(), booth__gaya_varian(v.id), v.id)
  returning * into t;
  return jsonb_build_object('id', t.id, 'code', t.code, 'amount', t.amount, 'name', v.name);
end $$;

create or replace function public.booth_kiosk_qris_status(p_device text, p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare t booth_tickets;
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  select * into t from booth_tickets where id = p_id and kiosk_device = p_device;
  if t.id is null then raise exception 'Tiket tidak ada'; end if;
  return jsonb_build_object('status', t.status, 'code', t.code, 'note', t.note, 'layouts', to_jsonb(t.layouts));
end $$;

create or replace function public.booth_kiosk_qris_cancel(p_device text, p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  update booth_tickets set status = 'ditolak', note = 'Dibatalkan di iPad', decided_at = now()
   where id = p_id and kiosk_device = p_device and status = 'menunggu';
end $$;
revoke execute on function public.booth_kiosk_qris(text, bigint), public.booth_kiosk_qris_status(text, uuid),
  public.booth_kiosk_qris_cancel(text, uuid) from public, anon;
grant execute on function public.booth_kiosk_qris(text, bigint), public.booth_kiosk_qris_status(text, uuid),
  public.booth_kiosk_qris_cancel(text, uuid) to authenticated;

-- ---------- Poin per produk booth ----------
-- variant_points: {"<variant_id>": poin}. Harga rupiah tetap di menu kasir; poin diatur di Pemilik Booth -> Atur.
alter table public.booth_settings add column if not exists variant_points jsonb not null default '{}'::jsonb;
do $$
declare k text; v_nama text; m jsonb := '{}'::jsonb;
begin
  if (select variant_points from booth_settings where id = 1) = '{}'::jsonb then
    for k in select jsonb_object_keys(kasir_variants) from booth_settings where id = 1 loop
      select name into v_nama from pos_variants where id = k::bigint;
      m := m || jsonb_build_object(k, case v_nama when 'Struk Kenangan' then 10 when 'Strip Foto' then 20 else 25 end);
    end loop;
    update booth_settings set variant_points = m where id = 1;
  end if;
end $$;

-- Produk booth: varian item kasir "iPadBooth" + gaya + poin. p_semua = juga yang nonaktif (pemilik).
create or replace function public.booth__produk(p_semua boolean) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'price', v.price, 'active', v.active and i.active,
           'points', (s.variant_points ->> v.id::text)::int, 'layouts', s.kasir_variants -> v.id::text) order by v.price, v.id), '[]'::jsonb)
    from booth_settings s join pos_items i on i.id = s.kasir_item_id join pos_variants v on v.item_id = i.id
   where s.id = 1 and s.kasir_variants ? v.id::text and (p_semua or (i.active and v.active))
$$;

-- Bersihkan masukan poin pemilik: hanya varian booth, 1..10000.
create or replace function public.booth__poin_bersih(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare k text; v text; m jsonb := '{}'::jsonb; st booth_settings;
begin
  select * into st from booth_settings where id = 1;
  for k, v in select key, value from jsonb_each_text(p) loop
    if not st.kasir_variants ? k then raise exception 'Produk booth tidak dikenal'; end if;
    if v !~ '^[0-9]{1,5}$' or v::int not between 1 and 10000 then raise exception 'Poin per produk 1-10000'; end if;
    m := m || jsonb_build_object(k, v::int);
  end loop;
  return st.variant_points || m;
end $$;

create or replace function public.booth_admin_produk() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return booth__produk(true);
end $$;

revoke execute on function public.booth__produk(boolean), public.booth__poin_bersih(jsonb) from public, anon, authenticated;
revoke execute on function public.booth_admin_produk(), public.booth_buy_points(jsonb, bigint), public.booth_buy_qris(text, bigint) from public, anon;
grant execute on function public.booth_admin_produk(), public.booth_buy_points(jsonb, bigint), public.booth_buy_qris(text, bigint) to authenticated;

-- ---------- Terima QRIS booth: foto bukti kasir + nota lunas ----------
-- Kasir memfoto layar uang masuk (Shopee Partner / aplikasi bank), foto diunggah ke bucket nota "bukti"
-- (<uid>/<nota>.jpg, sama dengan nota biasa), lalu RPC ini membuat nota LUNAS metode QRIS lewat pos_checkout
-- (shift, perangkat kasir, foto, nomor nota, laporan: semua aturan kasir berlaku) dan menautkan tiket yang ada.
-- p: {id (uuid nota), device, photo_path, code (kode klaim Kolam), test}. Kirim ulang id yang sama = hasil sama.
create or replace function public.booth_qris_terima(p_id uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t booth_tickets; v_old jsonb; v pos_variants; v_item bigint; v_method bigint; v_nota uuid; r jsonb;
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  if coalesce(p->>'id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'ID nota tidak valid'; end if;
  v_nota := (p->>'id')::uuid;
  select * into t from booth_tickets where id = p_id and method = 'qris' for update;
  if t.id is null then raise exception 'Bukti tidak ada'; end if;
  -- kiriman ulang setelah sukses (sinyal putus): kembalikan nota yang sama
  if t.status = 'siap' and t.nota_id = v_nota then
    return pos__nota_out(v_nota) || jsonb_build_object('tiket', t.id, 'status', t.status);
  end if;
  if t.status <> 'menunggu' then raise exception 'Bukti ini sudah diputuskan'; end if;
  if t.member_id = auth.uid() then raise exception 'Tidak boleh memeriksa bukti milik sendiri'; end if;
  if t.kiosk_device is not null and t.created_by = auth.uid() then raise exception 'Pembayaran dari iPad diterima akun kasir, bukan akun iPad'; end if;

  -- Produk tiket: varian item iPadBooth (tiket lama tanpa variant_id: dicari dari nama produk).
  select kasir_item_id into v_item from booth_settings where id = 1;
  select x.* into v from pos_variants x where x.item_id = v_item
     and (x.id = t.variant_id or (t.variant_id is null and x.name = t.note)) order by x.id limit 1;
  if v.id is null then raise exception 'Produk tiket ini tidak dikenal. Tolak, lalu minta pelanggan beli ulang.'; end if;
  if v.price <> t.amount then raise exception 'Harga produk berubah sejak pelanggan bayar. Tolak, lalu minta pelanggan bayar ulang.'; end if;
  select id into v_method from pos_pay_methods where kind = 'qris' and active order by sort, id limit 1;
  if v_method is null then raise exception 'Metode bayar QRIS belum aktif di Kasir'; end if;

  v_old := to_jsonb(t);
  perform set_config('booth.tiket_qris', t.id::text, true);
  r := pos_checkout(jsonb_build_object('id', v_nota, 'device', p->>'device', 'client_at', now(), 'offline', false,
         'lines', jsonb_build_array(jsonb_build_object('variant_id', v.id, 'qty', 1)), 'method_id', v_method,
         'total', v.price, 'photo_path', p->>'photo_path', 'code', p->>'code', 'test', coalesce((p->>'test')::boolean, false),
         'customer_name', case when t.kiosk_device is not null then 'iPad ' || t.code else 'Member booth' end));
  perform set_config('booth.tiket_qris', '', true);
  select * into t from booth_tickets where id = p_id;
  if t.nota_id is distinct from v_nota or t.status <> 'siap' then raise exception 'Tiket gagal ditautkan ke nota'; end if;
  perform pos__audit('booth_tickets', p_id::text, 'terima', v_old, to_jsonb(t));
  return r || jsonb_build_object('tiket', t.id, 'status', t.status);
end $$;
revoke execute on function public.booth_qris_terima(uuid, jsonb) from public, anon;
grant execute on function public.booth_qris_terima(uuid, jsonb) to authenticated;

-- ---------- Cetak ulang foto booth (Kasir -> tab Booth) ----------
-- Foto hasil 24 jam terakhir (belum dicabut/dihapus) untuk dicetak lagi bila pelanggan minta atau printer tadi gagal.
create or replace function public.booth_print_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'created_at', m.created_at, 'layout', m.layout,
      'theme_name', m.theme_name, 'photo_path', m.photo_path) order by m.created_at desc)
    from (select * from booth_memories where created_at > now() - interval '24 hours' and revoked_at is null and purged_at is null
           order by created_at desc limit 30) m), '[]'::jsonb);
end $$;
revoke execute on function public.booth_print_list() from public, anon;
grant execute on function public.booth_print_list() to authenticated;

-- ---------- Paket Struk Hidup ----------
-- Varian kasir "Struk Hidup" = struk cetak + video Story animasi (koi, lentera, hiasan setema). Tiketnya membawa
-- gaya ["receipt","hidup"]; "hidup" bukan layout, hanya penanda paket untuk iPad. Harga usulan Rp12.000 / 15 poin,
-- dibuat NONAKTIF: pemilik menyalakan di Kasir -> Atur -> Menu bila harga sudah pas. Aman dijalankan ulang.
do $$
declare v_item bigint := (select kasir_item_id from booth_settings where id = 1); v_var bigint;
begin
  if v_item is null then return; end if;
  select id into v_var from pos_variants where item_id = v_item and name = 'Struk Hidup' order by id limit 1;
  if v_var is null then
    insert into pos_variants(item_id, name, price, active) values (v_item, 'Struk Hidup', 12000, false) returning id into v_var;
  end if;
  update booth_settings set kasir_variants = kasir_variants || jsonb_build_object(v_var::text, jsonb_build_array('receipt', 'hidup')),
         variant_points = case when variant_points ? v_var::text then variant_points else variant_points || jsonb_build_object(v_var::text, 15) end
   where id = 1 and not (kasir_variants ? v_var::text);
end $$;
