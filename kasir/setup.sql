-- =====================================================================
-- KASIR · Toko Teh Tjap Dua Koi
-- Skema POS: perangkat, katalog (menu, harga, metode bayar, diskon), audit.
--
-- Cara pakai: jalankan SETELAH kolam/setup.sql (fungsi kk_is_staff,
-- kk_is_owner, kk_owner_mfa dipakai di sini). Buka Supabase > SQL Editor >
-- New query, tempel SELURUH isi file ini, lalu Run. Aman dijalankan ulang.
--
-- Klien tidak membaca/menulis tabel pos_* langsung: semua lewat fungsi pos_*.
-- =====================================================================

-- ---------- Tabel ----------
create table if not exists public.pos_devices(
  id text primary key,
  label text not null default '',
  requested_by uuid,
  requested_at timestamptz not null default now(),
  approved_by uuid,
  approved_at timestamptz,
  revoked_at timestamptz
);

create table if not exists public.pos_items(
  id bigserial primary key,
  name text not null,
  category text not null default '',
  sort int not null default 0,
  active boolean not null default true
);

create table if not exists public.pos_variants(
  id bigserial primary key,
  item_id bigint not null references public.pos_items(id),
  name text not null,
  price int not null check (price >= 0),
  active boolean not null default true
);

create table if not exists public.pos_price_history(
  variant_id bigint not null references public.pos_variants(id),
  price int not null,
  valid_from timestamptz not null default now(),
  set_by uuid
);

create table if not exists public.pos_pay_methods(
  id bigserial primary key,
  name text not null unique,
  kind text not null check (kind in ('tunai','qris','transfer')),
  active boolean not null default true,
  sort int not null default 0
);
-- Metode bawaan hanya saat daftar masih kosong (daftar milik pemilik tidak ditambahi lagi).
insert into public.pos_pay_methods(name, kind, sort)
select v.name, v.kind, v.sort from (values ('Tunai','tunai',1), ('QRIS','qris',2), ('Transfer bank','transfer',3))
  as v(name, kind, sort)
where not exists (select 1 from public.pos_pay_methods);

create table if not exists public.pos_discounts(
  id bigserial primary key,
  name text not null,
  kind text not null check (kind in ('persen','rupiah')),
  value int not null check (value >= 0),
  active boolean not null default true
);
alter table public.pos_discounts drop constraint if exists pos_discounts_persen_maks;
alter table public.pos_discounts add constraint pos_discounts_persen_maks check (kind <> 'persen' or value <= 100);
-- Happy hour: diskon hanya berlaku jam hour_from sampai sebelum hour_to (WITA); boleh lewat tengah malam. null = selalu.
alter table public.pos_discounts add column if not exists hour_from int check (hour_from between 0 and 23);
alter table public.pos_discounts add column if not exists hour_to int check (hour_to between 0 and 23);
create or replace function public.pos__disc_hour_ok(p_from int, p_to int, p_at timestamptz) returns boolean
language sql immutable set search_path = public as $$
  select p_from is null or p_to is null or p_from = p_to or case
    when p_from < p_to then extract(hour from p_at at time zone 'Asia/Makassar') >= p_from and extract(hour from p_at at time zone 'Asia/Makassar') < p_to
    else extract(hour from p_at at time zone 'Asia/Makassar') >= p_from or extract(hour from p_at at time zone 'Asia/Makassar') < p_to end
$$;
revoke execute on function public.pos__disc_hour_ok(int, int, timestamptz) from public, anon, authenticated;

create table if not exists public.pos_audit(
  id bigserial primary key,
  tbl text not null,
  row_id text,
  action text not null,
  old jsonb,
  new jsonb,
  by_user uuid,
  at timestamptz not null default now(),
  source text not null default 'app'
);

-- Shift kasir. Shift terbuka = closed_at kosong. Aturan buka/tutup/serah terima: fungsi pos_shift_* di bawah.
create table if not exists public.pos_shifts(
  id bigserial primary key,
  cashier uuid,
  device text,
  opened_at timestamptz default now(),
  cash_start int,
  received_from bigint,
  closed_at timestamptz,
  cash_counted int,
  close_photo text,
  received_count int,
  received_by uuid,
  received_at timestamptz
);
-- Kolom tambahan (aman dijalankan ulang): shift ditutup untuk serah terima (true) atau tutup toko (false).
alter table public.pos_shifts add column if not exists handover boolean;
-- Tutup paksa oleh pemilik (kasir lupa tutup/keluar): siapa, kapan, alasan; forced_ack_at = HP kasir sudah keluar.
alter table public.pos_shifts add column if not exists forced_by uuid;
alter table public.pos_shifts add column if not exists forced_at timestamptz;
alter table public.pos_shifts add column if not exists forced_reason text;
-- Shift latihan (pemilik sedang mencoba sistem): selisih kasnya tidak dihitung di laporan mana pun.
alter table public.pos_shifts add column if not exists practice boolean not null default false;
alter table public.pos_shifts add column if not exists forced_ack_at timestamptz;
-- Satu laci: paling banyak satu shift "memegang laci" = terbuka, atau tertutup untuk serah terima
-- yang belum diterima. Dijaga di tingkat database, di luar pemeriksaan fungsi.
create unique index if not exists pos_shifts_satu_laci on public.pos_shifts ((true))
  where closed_at is null or (coalesce(handover, false) and received_at is null);
-- Satu foto tutup shift hanya untuk satu shift.
create unique index if not exists pos_shifts_foto_unik on public.pos_shifts(close_photo)
  where close_photo is not null;

-- Nota lunas. Terkunci setelah dibuat: hanya status, voided_at, held yang boleh berubah (trigger di bawah).
create table if not exists public.pos_notas(
  id uuid primary key,                    -- dibuat HP (idempoten untuk kiriman ulang)
  no text not null unique,                -- K + yymmdd + '-' + urut harian (WITA)
  cashier uuid not null,
  device text not null,
  shift_id bigint not null references public.pos_shifts(id),
  client_at timestamptz not null,
  received_at timestamptz not null default now(),
  offline boolean not null default false,
  subtotal int not null,
  discount_id bigint references public.pos_discounts(id),
  discount_amt int not null default 0,
  total int not null check (total >= 0),  -- total yang tercatat di HP
  server_total int not null,              -- hitungan server dari harga yang berlaku
  price_mismatch boolean not null default false,
  method_id bigint not null references public.pos_pay_methods(id),
  cash_received int,
  change int,
  photo_path text not null unique,
  customer_phone text,
  voucher_code text,
  status text not null default 'lunas' check (status in ('lunas','batal')),
  voided_at timestamptz,
  held boolean not null default false
);
-- Nota offline yang memakai diskon/metode bayar yang saat diterima server sudah nonaktif (diperiksa pemilik).
alter table public.pos_notas add column if not exists discount_inactive boolean not null default false;
alter table public.pos_notas add column if not exists method_inactive boolean not null default false;
create index if not exists pos_notas_shift on public.pos_notas(shift_id);
-- Bayar campur: bagian tunai dari nota bermetode non-tunai (sisanya lewat QRIS/transfer). 0 = tidak campur.
alter table public.pos_notas add column if not exists cash_part int not null default 0;
alter table public.pos_notas drop constraint if exists pos_notas_cash_part_check;
alter table public.pos_notas add constraint pos_notas_cash_part_check check (cash_part >= 0 and cash_part <= total);
-- Mode uji: status 'uji' = nota latihan (tidak masuk omzet, kas, stok, kartu Kolam Koi).
alter table public.pos_notas drop constraint if exists pos_notas_status_check;
alter table public.pos_notas add constraint pos_notas_status_check check (status in ('lunas','batal','uji'));
-- Mode uji per HP, dinyalakan pemilik untuk waktu terbatas.
alter table public.pos_devices add column if not exists test_from timestamptz;
alter table public.pos_devices add column if not exists test_until timestamptz;
create index if not exists pos_notas_client_at on public.pos_notas(client_at);

create table if not exists public.pos_nota_lines(
  id bigserial primary key,
  nota_id uuid not null references public.pos_notas(id),
  variant_id bigint not null references public.pos_variants(id),
  item_name text not null,
  variant_name text not null,
  qty int not null check (qty > 0),
  price int not null check (price >= 0),
  free boolean not null default false
);
create index if not exists pos_nota_lines_nota on public.pos_nota_lines(nota_id);

-- Pengajuan void nota. Maksimal satu pengajuan terbuka (decided_at kosong) per nota.
create table if not exists public.pos_void_requests(
  id bigserial primary key,
  nota_id uuid not null references public.pos_notas(id),
  reason text not null,
  requested_by uuid,
  requested_at timestamptz not null default now(),
  decided_by uuid,
  decided_at timestamptz,
  approved boolean,
  cards_note text
);
create unique index if not exists pos_void_satu_terbuka on public.pos_void_requests(nota_id) where decided_at is null;

-- Nomor urut nota per hari WITA.
create table if not exists public.pos_counters(
  day date primary key,
  seq int not null
);

-- Ambil / tambah uang laci oleh pemilik (mis. setor ke bank, tambah uang kecil). Menempel ke shift yang
-- memegang laci: shift terbuka, atau tutup toko terakhir (after_close = true: dicatat setelah toko tutup,
-- tidak mengubah selisih shift itu tetapi mengubah modal yang diharapkan saat toko dibuka lagi).
create table if not exists public.pos_cash_moves(
  id bigserial primary key,
  shift_id bigint not null references public.pos_shifts(id),
  kind text not null check (kind in ('ambil','tambah')),
  amount int not null check (amount > 0),
  reason text not null check (length(trim(reason)) >= 3),
  photo_path text,
  by_user uuid,
  at timestamptz not null default now(),
  after_close boolean not null default false,
  constraint pos_cash_moves_foto_ambil check (kind <> 'ambil' or photo_path is not null)
);
create index if not exists pos_cash_moves_shift on public.pos_cash_moves(shift_id);
-- Pengeluaran kecil oleh kasir (es batu, gas, ...): langsung mengurangi uang seharusnya di laci (uangnya memang keluar),
-- status 'menunggu' sampai pemilik memutuskan. 'ditolak' = tidak diakui, jadi muncul sebagai selisih kas shift itu.
alter table public.pos_cash_moves add column if not exists by_cashier boolean not null default false;
alter table public.pos_cash_moves add column if not exists status text not null default 'ok';
alter table public.pos_cash_moves drop constraint if exists pos_cash_moves_status_check;
alter table public.pos_cash_moves add constraint pos_cash_moves_status_check check (status in ('ok','menunggu','ditolak'));
alter table public.pos_cash_moves add column if not exists decided_by uuid;
alter table public.pos_cash_moves add column if not exists decided_at timestamptz;
create index if not exists pos_cash_moves_at on public.pos_cash_moves(at);
create unique index if not exists pos_cash_moves_foto_unik on public.pos_cash_moves(photo_path)
  where photo_path is not null;

-- ---------- Stok bahan ----------
-- Bahan dengan satuan dasar (g, ml, pcs, porsi). buy_unit/buy_qty = kemasan belanja (mis. kaleng = 490 g).
-- cost_per_unit = harga per satuan dasar (sudah termasuk buffer). processed = bahan olahan (konsentrat, gula cair).
create table if not exists public.pos_ingredients(
  id bigserial primary key,
  name text not null unique,
  unit text not null check (unit in ('g','ml','pcs','porsi')),
  buy_unit text not null default '',
  buy_qty numeric not null default 1 check (buy_qty > 0),
  cost_per_unit numeric not null default 0 check (cost_per_unit >= 0),
  min_qty numeric not null default 0 check (min_qty >= 0),
  active boolean not null default true,
  processed boolean not null default false
);

-- Resep per ukuran menu (varian): bahan yang terpakai untuk satu porsi.
create table if not exists public.pos_recipes(
  variant_id bigint not null references public.pos_variants(id),
  ingredient_id bigint not null references public.pos_ingredients(id),
  qty numeric not null check (qty > 0),
  primary key (variant_id, ingredient_id)
);

-- Sesi hitung stok: kasir saat tutup toko ('tutup', buta, foto rak wajib) atau pemilik/Claude ('pemilik').
create table if not exists public.pos_stock_counts(
  id bigserial primary key,
  shift_id bigint references public.pos_shifts(id),
  by_user uuid,
  at timestamptz not null default now(),
  photo_path text unique,
  kind text not null check (kind in ('tutup','pemilik')),
  source text not null default 'app' check (source in ('app','claude')),
  constraint pos_stock_counts_foto_tutup check (kind <> 'tutup' or photo_path is not null)
);
create index if not exists pos_stock_counts_shift on public.pos_stock_counts(shift_id);

-- Pergerakan stok. Sisa stok = jumlah qty per bahan (qty bertanda). 'hitung' menyimpan selisih terhadap
-- stok seharusnya (counted = angka hitungan), jadi setelah hitung jumlahnya sama dengan hitungan.
create table if not exists public.pos_stock_moves(
  id bigserial primary key,
  ingredient_id bigint not null references public.pos_ingredients(id),
  kind text not null check (kind in ('masuk','jual','produksi_masuk','produksi_keluar','hitung','koreksi','batal')),
  qty numeric not null,
  counted numeric,
  nota_id uuid references public.pos_notas(id),
  count_id bigint references public.pos_stock_counts(id),
  cost numeric,
  note text,
  photo_path text,
  by_user uuid,
  source text not null default 'app' check (source in ('app','claude')),
  at timestamptz not null default now()
);
create index if not exists pos_stock_moves_bahan on public.pos_stock_moves(ingredient_id, at);
create index if not exists pos_stock_moves_at on public.pos_stock_moves(at);
create index if not exists pos_stock_moves_nota on public.pos_stock_moves(nota_id) where nota_id is not null;

-- Bahan awal tanpa harga: harga diisi pemilik di Stok > Sisa stok (repo ini publik, jangan menulis harga asli).
-- Hanya menambah bahan yang belum ada (nama sama tidak ditimpa). Resep tidak diisi di sini.
insert into public.pos_ingredients(name, unit, buy_unit, buy_qty, cost_per_unit, processed)
select v.name, v.unit, v.buy_unit, v.buy_qty, 0, v.processed
  from (values
    ('Teh daun', 'g', 'kg', 1000, false),
    ('Air konsentrat', 'ml', 'liter', 1000, false),
    ('Konsentrat teh', 'ml', 'liter', 1000, true),
    ('SKM Tiga Sapi', 'g', 'kaleng', 490, false),
    ('Evaporasi Tiga Sapi', 'g', 'kotak', 500, false),
    ('Rich milk Diamond', 'ml', 'kotak 1 L', 1000, false),
    ('Gula pasir', 'g', 'kg', 1000, false),
    ('Gula cair', 'ml', 'liter', 1000, true),
    ('Milo', 'g', 'pouch', 990, false),
    ('Matcha', 'g', 'kaleng', 100, false),
    ('Houjicha', 'g', 'kaleng', 100, false),
    ('Cup 14 oz set', 'pcs', 'pcs', 1, false),
    ('Cup 22 oz set', 'pcs', 'pcs', 1, false),
    ('Es batu 14 oz', 'porsi', 'porsi', 1, false),
    ('Es batu 22 oz', 'porsi', 'porsi', 1, false),
    -- belum dipakai resep awal
    ('SKM Carnation', 'g', '', 1, false),
    ('SKM Omela', 'g', '', 1, false),
    ('Dairy Champ', 'g', '', 1, false),
    ('Dairy Crown', 'g', '', 1, false),
    ('Evaporasi Carnation', 'g', '', 1, false),
    ('Krimer', 'g', '', 1, false),
    ('Gula aren', 'g', '', 1, false),
    ('Saus / sirup', 'ml', '', 1, false))
    as v(name, unit, buy_unit, buy_qty, processed)
on conflict (name) do nothing;

-- ---------- Pilihan pesanan (less sugar, less ice, extra shot, ...) ----------
-- single = paling banyak satu pilihan per grup (Gula, Es); grup lain boleh banyak. Harga ditambah ke harga baris;
-- bahan (opsional) ikut terpotong stok per porsi. Menu memakai pilihan hanya bila pos_items.has_options.
create table if not exists public.pos_options(
  id bigserial primary key,
  grp text not null,
  name text not null,
  price int not null default 0 check (price >= 0),
  single boolean not null default true,
  ingredient_id bigint references public.pos_ingredients(id),
  ingredient_qty numeric check (ingredient_qty is null or ingredient_qty > 0),
  sort int not null default 0,
  active boolean not null default true,
  unique (grp, name)
);
alter table public.pos_nota_lines add column if not exists options text not null default '';
alter table public.pos_nota_lines add column if not exists option_ids bigint[] not null default '{}';
-- Catatan per item (mis. nama di cup), maks 60 huruf, tidak mengubah harga.
alter table public.pos_nota_lines add column if not exists note text not null default '';
-- Menu minuman (nama berisi "tarik") memakai pilihan: hanya saat kolom pertama kali dibuat,
-- jadi pilihan pemilik tidak tertimpa saat SQL dijalankan ulang.
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'pos_items'
                   and column_name = 'has_options') then
    alter table public.pos_items add column has_options boolean not null default false;
    update public.pos_items set has_options = true where name ilike '%tarik%';
  end if;
end $$;
-- Pilihan awal (sekali, bila belum ada pilihan sama sekali). Bahan extra shot diatur pemilik (beda per menu).
insert into public.pos_options(grp, name, price, single, sort)
select v.grp, v.name, v.price, v.single, v.sort
  from (values ('Gula', 'Less sugar', 0, true, 1), ('Gula', 'Tanpa gula', 0, true, 2),
               ('Es', 'Less ice', 0, true, 3), ('Es', 'Tanpa es', 0, true, 4),
               ('Extra', 'Extra shot', 3000, false, 5)) as v(grp, name, price, single, sort)
 where not exists (select 1 from public.pos_options);

-- ---------- Pengaturan toko (satu baris) ----------
-- auto_close_hour: jam WITA (0-23) shift yang masih terbuka ditutup otomatis (seperti tutup paksa); null = mati.
create table if not exists public.pos_settings(
  id int primary key default 1 check (id = 1),
  auto_close_hour int check (auto_close_hour between 0 and 23)
);
insert into public.pos_settings(id, auto_close_hour) values (1, 3) on conflict (id) do nothing;
-- daily_target: target omzet harian (Rp), drawer_limit: batas uang di laci sebelum pemilik diingatkan setor. null = mati.
alter table public.pos_settings add column if not exists daily_target int check (daily_target > 0);
alter table public.pos_settings add column if not exists drawer_limit int check (drawer_limit > 0);
-- Catatan hari (cuaca, acara di Lampion Garden) oleh pemilik, untuk membaca laporan.
create table if not exists public.pos_day_notes(
  day date primary key,
  note text not null check (length(note) <= 300),
  by_user uuid,
  at timestamptz not null default now()
);

-- ---------- Kunci tabel: RLS aktif, tanpa policy, tanpa hak untuk klien ----------
-- Berlaku untuk SEMUA tabel dan sequence pos_* (termasuk yang ditambah nanti). service_role diberi hak eksplisit.
do $$ declare t record; begin
  for t in select c.oid::regclass as rel, c.relkind from pg_class c
           where c.relnamespace = 'public'::regnamespace and c.relname like 'pos\_%' and c.relkind in ('r', 'S') loop
    if t.relkind = 'r' then
      execute format('alter table %s enable row level security', t.rel);
      execute format('revoke all on table %s from public, anon, authenticated', t.rel);
      -- service_role (skrip uji asap & perbaikan oleh pemilik; kunci secret tidak pernah ada di website)
      execute format('grant select, insert, update, delete on table %s to service_role', t.rel);
    else
      execute format('revoke all on sequence %s from public, anon, authenticated', t.rel);
      execute format('grant usage, select on sequence %s to service_role', t.rel);
    end if;
  end loop;
end $$;

-- ---------- Bukti (foto) ----------
-- Foto bukti: JPEG saja, paling besar 200 KB (HP mengecilkan ke ±40 KB).
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('bukti', 'bukti', false, 204800, '{image/jpeg}')
on conflict (id) do update set public = false, file_size_limit = 204800, allowed_mime_types = '{image/jpeg}';

drop policy if exists pos_bukti_unggah on storage.objects;
create policy pos_bukti_unggah on storage.objects for insert to authenticated
  with check (bucket_id = 'bukti' and public.kk_is_staff() and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists pos_bukti_baca on storage.objects;
create policy pos_bukti_baca on storage.objects for select to authenticated
  using (bucket_id = 'bukti' and public.kk_is_staff());
-- Tidak ada policy update. Hapus hanya foto lebih dari 90 hari, oleh pemilik (aal2), lewat tombol Atur → Backup.
drop policy if exists pos_bukti_hapus_lama on storage.objects;
create policy pos_bukti_hapus_lama on storage.objects for delete to authenticated
  using (bucket_id = 'bukti' and public.kk_owner_mfa() and created_at < now() - interval '90 days');

-- ---------- Internal ----------
-- Tiap fungsi internal langsung dicabut haknya setelah dibuat (tidak di-grant ke klien).
create or replace function public.pos__audit(p_tbl text, p_row text, p_action text, p_old jsonb, p_new jsonb)
returns void language sql security definer set search_path = public as $$
  -- sumber 'claude' bila dipanggil dengan kunci service (Claude lewat chat), selain itu 'app'
  insert into pos_audit(tbl, row_id, action, old, new, by_user, source)
  values (p_tbl, p_row, p_action, p_old, p_new, auth.uid(),
          case when coalesce(auth.jwt()->>'role', '') = 'service_role'
                     and coalesce(current_setting('role', true), '') = 'service_role' then 'claude' else 'app' end)
$$;
revoke execute on function public.pos__audit(text, text, text, jsonb, jsonb) from public, anon, authenticated;

create or replace function public.pos__device_status(p_device text) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select case when revoked_at is not null then 'revoked'
                               when approved_at is not null then 'approved'
                               else 'pending' end
                     from pos_devices where id = p_device), 'unknown')
$$;
revoke execute on function public.pos__device_status(text) from public, anon, authenticated;

create or replace function public.pos_device_ok(p_device text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.pos__device_status(p_device) = 'approved'
$$;
revoke execute on function public.pos_device_ok(text) from public, anon, authenticated;

-- Aturan foto bukti: path di folder kasir yang login dan sudah terunggah di bucket 'bukti'.
create or replace function public.pos__photo_ok(p_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(starts_with(p_path, auth.uid()::text || '/'), false)
     and exists (select 1 from storage.objects o where o.bucket_id = 'bukti' and o.name = p_path)
$$;
revoke execute on function public.pos__photo_ok(text) from public, anon, authenticated;

-- Foto sudah dipakai sebagai bukti lain (nota, tutup shift, kas, hitung stok, belanja). p_masuk = true:
-- untuk belanja masuk, nota belanja yang sama boleh dipakai beberapa bahan (satu nota, banyak barang).
create or replace function public.pos__photo_used(p_path text, p_masuk boolean) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from pos_notas where photo_path = p_path)
      or exists (select 1 from pos_shifts where close_photo = p_path)
      or exists (select 1 from pos_cash_moves where photo_path = p_path)
      or exists (select 1 from pos_stock_counts where photo_path = p_path)
      or exists (select 1 from pos_stock_moves where photo_path = p_path and not (p_masuk and kind = 'masuk'))
$$;
revoke execute on function public.pos__photo_used(text, boolean) from public, anon, authenticated;

-- ---------- Stok: internal ----------
-- Siapa yang mencatat stok: pemilik (2 langkah) = 'app'; kunci service (Claude lewat chat) = 'claude'.
-- Selain itu ditolak. Fungsi stok pemilik di-grant ke authenticated DAN service_role.
create or replace function public.pos__stock_actor() returns text
language plpgsql stable security definer set search_path = public as $$
begin
  if kk_owner_mfa() then return 'app'; end if;
  -- klaim JWT DAN peran database harus service_role (PostgREST: set local role service_role)
  if coalesce(auth.jwt()->>'role', '') = 'service_role'
     and coalesce(current_setting('role', true), '') = 'service_role' then return 'claude'; end if;
  raise exception 'Khusus pemilik';
end $$;
revoke execute on function public.pos__stock_actor() from public, anon, authenticated;

-- Foto bukti stok: pemilik = di foldernya sendiri; Claude = berkas apa pun yang ada di bucket 'bukti'.
create or replace function public.pos__stock_photo_ok(p_path text, p_actor text) returns boolean
language sql stable security definer set search_path = public as $$
  select case when p_actor = 'claude'
              then exists (select 1 from storage.objects o where o.bucket_id = 'bukti' and o.name = p_path)
              else pos__photo_ok(p_path) end
$$;
revoke execute on function public.pos__stock_photo_ok(text, text) from public, anon, authenticated;

-- Sisa stok satu bahan = jumlah semua pergerakan.
create or replace function public.pos__stock_level(p_ing bigint) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(qty), 0) from pos_stock_moves where ingredient_id = p_ing
$$;
revoke execute on function public.pos__stock_level(bigint) from public, anon, authenticated;

-- Hitung stok wajib saat tutup toko bila sudah ada resep (bahan aktif). Belum ada resep = tidak wajib.
create or replace function public.pos__stock_required() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from pos_recipes r join pos_ingredients i on i.id = r.ingredient_id where i.active)
$$;
revoke execute on function public.pos__stock_required() from public, anon, authenticated;

-- Shift sudah dihitung stoknya (tutup toko) setelah nota terakhirnya.
create or replace function public.pos__stock_count_ok(p_shift bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from pos_stock_counts c where c.shift_id = p_shift and c.kind = 'tutup'
                    and c.at >= coalesce((select max(n.received_at) from pos_notas n where n.shift_id = p_shift and n.status <> 'uji'),
                                         '-infinity'::timestamptz))
$$;
revoke execute on function public.pos__stock_count_ok(bigint) from public, anon, authenticated;

-- Resep dasar teh tarik: per 14 oz; 22 oz = bahan cair/bubuk × 1,6 + cup & es 22 oz.
-- powder null = bahan dasar semua teh tarik; 'milo' / 'matcha' / 'houjicha' = tambahan rasa.
-- Takarannya hanya di tabel ini (repo ini publik, jangan menulis takaran asli). Diubah lewat Supabase > Table Editor.
create table if not exists public.pos_resep_dasar(
  name text not null,
  powder text check (powder in ('milo', 'matcha', 'houjicha')),
  qty numeric not null check (qty > 0),
  unique nulls not distinct (name, powder)
);
alter table public.pos_resep_dasar enable row level security;
revoke all on public.pos_resep_dasar from public, anon, authenticated;
-- Database lama: takaran disalin sekali dari fungsi versi sebelumnya.
do $$ begin
  if not exists (select 1 from public.pos_resep_dasar) and to_regprocedure('public.pos__resep_c()') is not null then
    insert into public.pos_resep_dasar(name, powder, qty)
    select name, powder, qty from public.pos__resep_c() where size = '14' and name not in ('Cup 14 oz set', 'Es batu 14 oz');
  end if;
end $$;
create or replace function public.pos__resep_c() returns table(size text, powder text, name text, qty numeric)
language sql stable security definer set search_path = public as $$
  with dasar as (select powder, name, qty from pos_resep_dasar)
  select '14', powder, name, qty from dasar
  union all select '14', null, 'Cup 14 oz set', 1
  union all select '14', null, 'Es batu 14 oz', 1
  union all select '22', powder, name, qty * 1.6 from dasar
  union all select '22', null, 'Cup 22 oz set', 1
  union all select '22', null, 'Es batu 22 oz', 1
$$;
revoke execute on function public.pos__resep_c() from public, anon, authenticated;

-- ---------- Perangkat ----------
create or replace function public.pos_device_request(p_device text, p_label text) returns text
language plpgsql security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if coalesce(trim(p_device), '') = '' then raise exception 'Kode perangkat kosong'; end if;
  if length(p_device) > 64 then raise exception 'Kode perangkat terlalu panjang'; end if;
  if length(coalesce(trim(p_label), '')) > 80 then raise exception 'Nama perangkat terlalu panjang'; end if;
  -- on conflict: dua permintaan bersamaan untuk HP yang sama tidak gagal
  insert into pos_devices(id, label, requested_by) values (p_device, coalesce(trim(p_label), ''), auth.uid())
  on conflict (id) do nothing;
  if found then
    perform pos__audit('pos_devices', p_device, 'minta', null,
      (select to_jsonb(d) from pos_devices d where d.id = p_device));
  end if;
  return pos__device_status(p_device);
end $$;

create or replace function public.pos_devices_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return coalesce((select jsonb_agg(to_jsonb(d) || jsonb_build_object('status', pos__device_status(d.id))
                                    order by d.requested_at desc) from pos_devices d), '[]'::jsonb);
end $$;

create or replace function public.pos_device_decide(p_device text, p_approve boolean) returns void
language plpgsql security definer set search_path = public as $$
declare v_old jsonb; v_new jsonb;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  select to_jsonb(d) into v_old from pos_devices d where d.id = p_device;
  if v_old is null then raise exception 'Perangkat tidak ada'; end if;
  if p_approve then
    update pos_devices set approved_by = auth.uid(), approved_at = now(), revoked_at = null where id = p_device;
  else
    update pos_devices set revoked_at = now() where id = p_device;
  end if;
  select to_jsonb(d) into v_new from pos_devices d where d.id = p_device;
  perform pos__audit('pos_devices', p_device, case when p_approve then 'setujui' else 'cabut' end, v_old, v_new);
end $$;

-- Mode uji untuk satu HP: p_minutes 1..240 = nyala sampai sekian menit lagi, 0 = matikan.
create or replace function public.pos_test_mode(p_device text, p_minutes int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_old jsonb; v_new jsonb;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_minutes is null or p_minutes < 0 or p_minutes > 240 then raise exception 'Lama mode uji 0 sampai 240 menit'; end if;
  select to_jsonb(d) into v_old from pos_devices d where d.id = p_device;
  if v_old is null then raise exception 'Perangkat tidak ada'; end if;
  if p_minutes > 0 and pos__device_status(p_device) <> 'approved' then raise exception 'Perangkat belum disetujui'; end if;
  if p_minutes = 0 then
    update pos_devices set test_until = least(test_until, now()) where id = p_device;
  else
    update pos_devices set test_from = now(), test_until = now() + make_interval(mins => p_minutes) where id = p_device;
  end if;
  select to_jsonb(d) into v_new from pos_devices d where d.id = p_device;
  perform pos__audit('pos_devices', p_device, case when p_minutes = 0 then 'uji_mati' else 'uji_nyala' end, v_old, v_new);
  return jsonb_build_object('device', p_device, 'test_until', v_new->'test_until');
end $$;

-- ---------- Katalog ----------
-- Ukuran yang bahannya tercatat kurang dari satu porsi (hanya bahan yang pernah dibeli/dihitung): "stok habis".
-- Satu aturan untuk kasir (pos_catalog), menu publik, dan pesanan online. Internal.
create or replace function public.pos__sold_out() returns bigint[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct r.variant_id), '{}') from pos_recipes r join pos_ingredients i on i.id = r.ingredient_id
   where i.active and pos__stock_level(r.ingredient_id) < r.qty
     and exists (select 1 from pos_stock_moves m where m.ingredient_id = r.ingredient_id
                  and m.kind in ('masuk', 'hitung', 'produksi_masuk'))
$$;
revoke execute on function public.pos__sold_out() from public, anon, authenticated;

create or replace function public.pos_catalog() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  v := jsonb_build_object(
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'category', i.category,
        'has_options', i.has_options,
        'variants', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'price', x.price)
                                    order by x.id)
                               from pos_variants x where x.item_id = i.id and x.active), '[]'::jsonb))
        order by i.sort, i.id) from pos_items i where i.active), '[]'::jsonb),
    'options', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'grp', o.grp, 'name', o.name, 'price', o.price,
        'single', o.single) order by o.sort, o.id) from pos_options o where o.active), '[]'::jsonb),
    'methods', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'kind', m.kind)
        order by m.sort, m.id) from pos_pay_methods m where m.active), '[]'::jsonb),
    'discounts', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'kind', d.kind, 'value', d.value,
        'hour_from', d.hour_from, 'hour_to', d.hour_to)
        order by d.id) from pos_discounts d where d.active), '[]'::jsonb));
  -- Ukuran yang bahannya tercatat kurang dari satu porsi (hanya bahan yang pernah dibeli/dihitung): tanda "stok habis"
  -- di layar kasir, tetap bisa dijual (angka stok bisa belum akurat). Di luar 'version' supaya katalog tidak dianggap berubah.
  -- popular: 6 menu terlaris 14 hari (tombol cepat di atas). Di luar 'version' seperti sold_out.
  return v || jsonb_build_object('version', md5(v::text), 'popular', coalesce((
    select jsonb_agg(t.item_id order by t.qty desc, t.item_id) from (
      select x.item_id, sum(l.qty) as qty from pos_nota_lines l join pos_notas n on n.id = l.nota_id
        join pos_variants x on x.id = l.variant_id join pos_items i on i.id = x.item_id
       where n.status = 'lunas' and n.client_at >= now() - interval '14 days' and i.active
       group by x.item_id order by sum(l.qty) desc, x.item_id limit 6) t), '[]'::jsonb), 'sold_out', to_jsonb(pos__sold_out()));
end $$;

-- Menu publik untuk QR di meja (/menu/): nama, kategori, ukuran & harga aktif, pilihan pesanan. Tanpa login.
create or replace function public.pos_public_menu() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'items', coalesce((select jsonb_agg(jsonb_build_object('name', i.name, 'category', i.category,
        'variants', (select jsonb_agg(jsonb_build_object('name', x.name, 'price', x.price) order by x.price, x.id)
                       from pos_variants x where x.item_id = i.id and x.active)) order by i.sort, i.id)
      from pos_items i where i.active and exists (select 1 from pos_variants x where x.item_id = i.id and x.active)), '[]'::jsonb),
    'options', coalesce((select jsonb_agg(jsonb_build_object('grp', o.grp, 'name', o.name, 'price', o.price) order by o.sort, o.id)
      from pos_options o where o.active), '[]'::jsonb))
$$;

-- Semua menu, ukuran, metode, dan diskon termasuk yang nonaktif (layar Atur pemilik).
create or replace function public.pos_catalog_all() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return jsonb_build_object(
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'category', i.category,
        'sort', i.sort, 'active', i.active, 'has_options', i.has_options,
        'variants', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'price', x.price,
                                    'active', x.active) order by x.id)
                               from pos_variants x where x.item_id = i.id), '[]'::jsonb))
        order by i.sort, i.id) from pos_items i), '[]'::jsonb),
    'methods', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'kind', m.kind,
        'active', m.active, 'sort', m.sort) order by m.sort, m.id) from pos_pay_methods m), '[]'::jsonb),
    'discounts', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'kind', d.kind,
        'value', d.value, 'active', d.active, 'hour_from', d.hour_from, 'hour_to', d.hour_to) order by d.id) from pos_discounts d), '[]'::jsonb),
    'options', coalesce((select jsonb_agg(to_jsonb(o) || jsonb_build_object('ingredient',
        (select name from pos_ingredients g where g.id = o.ingredient_id)) order by o.sort, o.id) from pos_options o), '[]'::jsonb));
end $$;

-- ---------- Simpan (pemilik + 2 langkah). p.id null = baru; kolom yang tak disebut tidak diubah ----------
create or replace function public.pos_item_save(p jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint := nullif(p->>'id', '')::bigint; v_old jsonb; v_new jsonb;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if v_id is null then
    if coalesce(trim(p->>'name'), '') = '' then raise exception 'Nama menu wajib diisi'; end if;
    insert into pos_items(name, category, sort, active)
    values (trim(p->>'name'), coalesce(p->>'category', ''), coalesce((p->>'sort')::int, 0),
            coalesce((p->>'active')::boolean, true))
    returning id into v_id;
  else
    select to_jsonb(i) into v_old from pos_items i where i.id = v_id;
    if v_old is null then raise exception 'Menu tidak ada'; end if;
    update pos_items set name = coalesce(nullif(trim(p->>'name'), ''), name),
      category = coalesce(p->>'category', category), sort = coalesce((p->>'sort')::int, sort),
      active = coalesce((p->>'active')::boolean, active),
      has_options = coalesce((p->>'has_options')::boolean, has_options) where id = v_id;
  end if;
  select to_jsonb(i) into v_new from pos_items i where i.id = v_id;
  perform pos__audit('pos_items', v_id::text, case when v_old is null then 'tambah' else 'ubah' end, v_old, v_new);
  return v_id;
end $$;

-- Tambah / ubah pilihan pesanan. p.id null = baru (grp + name wajib). Kolom yang tak disebut tidak diubah.
-- ingredient_id 0 = lepas bahan.
create or replace function public.pos_option_save(p jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint; v_old jsonb; v_new jsonb; v_ing bigint;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'Isian pilihan tidak valid'; end if;
  if p->>'id' is not null and p->>'id' !~ '^[0-9]+$' then raise exception 'Pilihan tidak ada'; end if;
  if p->>'price' is not null and p->>'price' !~ '^[0-9]{1,7}$' then raise exception 'Harga pilihan harus angka 0 atau lebih'; end if;
  if p->>'ingredient_id' is not null and p->>'ingredient_id' !~ '^[0-9]+$' then raise exception 'Bahan tidak ada'; end if;
  if p->>'ingredient_qty' is not null and p->>'ingredient_qty' !~ '^[0-9]+(\.[0-9]+)?$' then
    raise exception 'Jumlah bahan harus angka';
  end if;
  if p->>'active' is not null and p->>'active' not in ('true', 'false') then raise exception 'Pilihan aktif tidak valid'; end if;
  if p->>'single' is not null and p->>'single' not in ('true', 'false') then raise exception 'Pilihan satu per grup tidak valid'; end if;
  if length(coalesce(p->>'name', '')) > 40 or length(coalesce(p->>'grp', '')) > 30 then raise exception 'Nama terlalu panjang'; end if;
  v_id := nullif(p->>'id', '')::bigint;
  v_ing := nullif(p->>'ingredient_id', '')::bigint;
  if v_ing is not null and v_ing <> 0 and not exists (select 1 from pos_ingredients where id = v_ing) then
    raise exception 'Bahan tidak ada';
  end if;
  begin
    if v_id is null then
      if coalesce(trim(p->>'grp'), '') = '' or coalesce(trim(p->>'name'), '') = '' then
        raise exception 'Grup dan nama pilihan wajib diisi';
      end if;
      insert into pos_options(grp, name, price, single, ingredient_id, ingredient_qty, sort, active)
      values (trim(p->>'grp'), trim(p->>'name'), coalesce((p->>'price')::int, 0), coalesce((p->>'single')::boolean, true),
              nullif(v_ing, 0), (p->>'ingredient_qty')::numeric, coalesce((p->>'sort')::int, 0),
              coalesce((p->>'active')::boolean, true))
      returning id into v_id;
    else
      select to_jsonb(o) into v_old from pos_options o where o.id = v_id;
      if v_old is null then raise exception 'Pilihan tidak ada'; end if;
      update pos_options set grp = coalesce(nullif(trim(p->>'grp'), ''), grp), name = coalesce(nullif(trim(p->>'name'), ''), name),
        price = coalesce((p->>'price')::int, price), single = coalesce((p->>'single')::boolean, single),
        ingredient_id = case when p ? 'ingredient_id' then nullif(v_ing, 0) else ingredient_id end,
        ingredient_qty = case when p ? 'ingredient_id' and coalesce(v_ing, 0) = 0 then null
                              else coalesce((p->>'ingredient_qty')::numeric, ingredient_qty) end,
        sort = coalesce((p->>'sort')::int, sort), active = coalesce((p->>'active')::boolean, active)
       where id = v_id;
    end if;
  exception when unique_violation then raise exception 'Pilihan dengan nama itu sudah ada di grup ini';
  end;
  select to_jsonb(o) into v_new from pos_options o where o.id = v_id;
  if (v_new->>'ingredient_id') is not null and (v_new->>'ingredient_qty') is null then
    raise exception 'Isi jumlah bahan per porsi';
  end if;
  perform pos__audit('pos_options', v_id::text, case when v_old is null then 'tambah' else 'ubah' end, v_old, v_new);
  return v_id;
end $$;

create or replace function public.pos_variant_save(p jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint := nullif(p->>'id', '')::bigint; v_old jsonb; v_new jsonb; v_price int;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if v_id is null then
    if coalesce(trim(p->>'name'), '') = '' then raise exception 'Nama ukuran wajib diisi'; end if;
    if p->>'price' is null then raise exception 'Harga wajib diisi'; end if;
    insert into pos_variants(item_id, name, price, active)
    values ((p->>'item_id')::bigint, trim(p->>'name'), (p->>'price')::int, coalesce((p->>'active')::boolean, true))
    returning id into v_id;
  else
    select to_jsonb(x) into v_old from pos_variants x where x.id = v_id;
    if v_old is null then raise exception 'Ukuran tidak ada'; end if;
    update pos_variants set item_id = coalesce((p->>'item_id')::bigint, item_id),
      name = coalesce(nullif(trim(p->>'name'), ''), name), price = coalesce((p->>'price')::int, price),
      active = coalesce((p->>'active')::boolean, active) where id = v_id;
  end if;
  select to_jsonb(x) into v_new from pos_variants x where x.id = v_id;
  v_price := (v_new->>'price')::int;
  if v_old is null or (v_old->>'price')::int is distinct from v_price then
    insert into pos_price_history(variant_id, price, set_by) values (v_id, v_price, auth.uid());
  end if;
  perform pos__audit('pos_variants', v_id::text, case when v_old is null then 'tambah' else 'ubah' end, v_old, v_new);
  return v_id;
end $$;

create or replace function public.pos_method_save(p jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint := nullif(p->>'id', '')::bigint; v_old jsonb; v_new jsonb;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if v_id is null then
    if coalesce(trim(p->>'name'), '') = '' then raise exception 'Nama metode wajib diisi'; end if;
    insert into pos_pay_methods(name, kind, active, sort)
    values (trim(p->>'name'), p->>'kind', coalesce((p->>'active')::boolean, true), coalesce((p->>'sort')::int, 0))
    returning id into v_id;
  else
    select to_jsonb(m) into v_old from pos_pay_methods m where m.id = v_id;
    if v_old is null then raise exception 'Metode tidak ada'; end if;
    update pos_pay_methods set name = coalesce(nullif(trim(p->>'name'), ''), name), kind = coalesce(p->>'kind', kind),
      active = coalesce((p->>'active')::boolean, active), sort = coalesce((p->>'sort')::int, sort) where id = v_id;
  end if;
  select to_jsonb(m) into v_new from pos_pay_methods m where m.id = v_id;
  perform pos__audit('pos_pay_methods', v_id::text, case when v_old is null then 'tambah' else 'ubah' end, v_old, v_new);
  return v_id;
end $$;

create or replace function public.pos_discount_save(p jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint := nullif(p->>'id', '')::bigint; v_old jsonb; v_new jsonb;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if v_id is null then
    if coalesce(trim(p->>'name'), '') = '' then raise exception 'Nama diskon wajib diisi'; end if;
    insert into pos_discounts(name, kind, value, active, hour_from, hour_to)
    values (trim(p->>'name'), p->>'kind', (p->>'value')::int, coalesce((p->>'active')::boolean, true),
            nullif(p->>'hour_from', '')::int, nullif(p->>'hour_to', '')::int)
    returning id into v_id;
  else
    select to_jsonb(d) into v_old from pos_discounts d where d.id = v_id;
    if v_old is null then raise exception 'Diskon tidak ada'; end if;
    update pos_discounts set name = coalesce(nullif(trim(p->>'name'), ''), name), kind = coalesce(p->>'kind', kind),
      value = coalesce((p->>'value')::int, value), active = coalesce((p->>'active')::boolean, active) where id = v_id;
  end if;
  select to_jsonb(d) into v_new from pos_discounts d where d.id = v_id;
  perform pos__audit('pos_discounts', v_id::text, case when v_old is null then 'tambah' else 'ubah' end, v_old, v_new);
  return v_id;
end $$;

-- ---------- Siapa saya ----------
-- Tutup otomatis: shift yang dibuka sebelum jam tutup otomatis terakhir (mis. 03.00 WITA) dan masih terbuka
-- ditutup seperti tutup paksa (laci dihitung kasir berikutnya, HP kasir keluar). Dipanggil dari pos_me,
-- pos_cash_status, buka/terima shift; tanpa penjadwal. Internal.
create or replace function public.pos__auto_close() returns void
language plpgsql security definer set search_path = public as $$
declare v_h int; v_cut timestamptz; v_old pos_shifts;
begin
  select auto_close_hour into v_h from pos_settings where id = 1;
  if v_h is null then return; end if;
  v_cut := ((now() at time zone 'Asia/Makassar')::date + make_interval(hours => v_h))::timestamp at time zone 'Asia/Makassar';
  if v_cut > now() then v_cut := v_cut - interval '1 day'; end if;
  if not exists (select 1 from pos_shifts where closed_at is null and opened_at < v_cut) then return; end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_shift', 0));
  for v_old in select * from pos_shifts where closed_at is null and opened_at < v_cut for update loop
    update pos_shifts set closed_at = now(), handover = true, cash_counted = null, close_photo = null,
           forced_by = null, forced_at = now(),
           forced_reason = 'Otomatis: shift masih terbuka jam ' || lpad(v_h::text, 2, '0') || '.00'
     where id = v_old.id;
    perform pos__audit('pos_shifts', v_old.id::text, 'tutup_otomatis', to_jsonb(v_old),
      (select to_jsonb(s) from pos_shifts s where s.id = v_old.id));
  end loop;
end $$;
revoke execute on function public.pos__auto_close() from public, anon, authenticated;

-- Pengaturan toko (pemilik): {"auto_close_hour": 0-23 atau null}.
create or replace function public.pos_settings_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_old jsonb; v_new jsonb;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'Isian tidak valid'; end if;
  if p ? 'auto_close_hour' and jsonb_typeof(p->'auto_close_hour') <> 'null'
     and coalesce(p->>'auto_close_hour', '') !~ '^([0-9]|1[0-9]|2[0-3])$' then
    raise exception 'Jam tutup otomatis 0 sampai 23';
  end if;
  if p ? 'daily_target' and jsonb_typeof(p->'daily_target') <> 'null' and coalesce(p->>'daily_target', '') !~ '^[1-9][0-9]{0,8}$' then
    raise exception 'Target harian harus angka';
  end if;
  if p ? 'drawer_limit' and jsonb_typeof(p->'drawer_limit') <> 'null' and coalesce(p->>'drawer_limit', '') !~ '^[1-9][0-9]{0,8}$' then
    raise exception 'Batas laci harus angka';
  end if;
  if (p ? 'open_from' and jsonb_typeof(p->'open_from') <> 'null' and coalesce(p->>'open_from', '') !~ '^([0-9]|1[0-9]|2[0-3])$')
     or (p ? 'open_to' and jsonb_typeof(p->'open_to') <> 'null' and coalesce(p->>'open_to', '') !~ '^([0-9]|1[0-9]|2[0-3])$') then
    raise exception 'Jam buka 0 sampai 23';
  end if;
  select to_jsonb(s) into v_old from pos_settings s where id = 1;
  update pos_settings set auto_close_hour = case when p ? 'auto_close_hour' then (p->>'auto_close_hour')::int else auto_close_hour end,
         daily_target = case when p ? 'daily_target' then (p->>'daily_target')::int else daily_target end,
         drawer_limit = case when p ? 'drawer_limit' then (p->>'drawer_limit')::int else drawer_limit end
   where id = 1;
  -- kolom jam buka dibuat di bagian akhir file; diubah lewat SQL dinamis supaya fungsi ini tetap sah sebelum kolomnya ada
  if p ? 'open_from' or p ? 'open_to' then
    execute 'update pos_settings set open_from = case when $1 then $2 else open_from end, open_to = case when $3 then $4 else open_to end where id = 1'
      using p ? 'open_from', (p->>'open_from')::int, p ? 'open_to', (p->>'open_to')::int;
  end if;
  select to_jsonb(s) into v_new from pos_settings s where id = 1;
  perform pos__audit('pos_settings', '1', 'ubah', v_old, v_new);
  return v_new;
end $$;

-- Catatan hari (pemilik). Teks kosong = hapus catatan hari itu.
create or replace function public.pos_day_note_save(p_day date, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare v text := trim(coalesce(p_note, ''));
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_day is null then raise exception 'Pilih tanggal'; end if;
  if length(v) > 300 then raise exception 'Catatan maksimal 300 huruf'; end if;
  if v = '' then delete from pos_day_notes where day = p_day;
  else insert into pos_day_notes(day, note, by_user) values (p_day, v, auth.uid())
       on conflict (day) do update set note = excluded.note, by_user = excluded.by_user, at = now();
  end if;
  perform pos__audit('pos_day_notes', p_day::text, 'catatan', null, jsonb_build_object('note', v));
end $$;

-- Riwayat masuk aplikasi (sekali per akun per HP per hari WITA), 14 hari terakhir. Pemilik.
create or replace function public.pos_login_log() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('at', a.at, 'name', coalesce(st.name, ''),
      'device', coalesce(d.label, a.row_id)) order by a.at desc)
    from pos_audit a left join kk_staff st on st.user_id = a.by_user left join pos_devices d on d.id = a.row_id
   where a.tbl = 'masuk' and a.at >= now() - interval '14 days'), '[]'::jsonb);
end $$;

create or replace function public.pos_me(p_device text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_shift pos_shifts; v_wait pos_shifts; v_forced pos_shifts;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  perform pos__auto_close();
  -- log masuk: sekali per akun per HP per hari WITA
  if p_device is not null and not exists (select 1 from pos_audit where tbl = 'masuk' and by_user = auth.uid() and row_id = p_device
       and at >= (now() at time zone 'Asia/Makassar')::date::timestamp at time zone 'Asia/Makassar') then
    perform pos__audit('masuk', left(p_device, 80), 'masuk', null, null);
  end if;
  select * into v_shift from pos_shifts where cashier = auth.uid() and closed_at is null
   order by opened_at desc, id desc limit 1;
  select * into v_wait from pos_shifts where closed_at is not null and coalesce(handover, false)
     and received_at is null order by id desc limit 1;
  -- shift saya yang ditutup paksa pemilik dan HP-nya belum keluar
  select * into v_forced from pos_shifts where cashier = auth.uid() and forced_at is not null and forced_ack_at is null
   order by id desc limit 1;
  return jsonb_build_object(
    -- naikkan setiap kali setup.sql berubah dan aplikasi memakai fungsi/kolom barunya (cocokkan SKEMA di kasir.js)
    'schema', 13,
    'forced_close', case when v_forced.id is null then null else jsonb_build_object(
      'shift_id', v_forced.id, 'at', v_forced.forced_at, 'reason', v_forced.forced_reason) end,
    'role', (select role from kk_staff where user_id = auth.uid()),
    'name', (select name from kk_staff where user_id = auth.uid()),
    'mfa', coalesce(auth.jwt()->>'aal', '') = 'aal2',
    'device', pos__device_status(p_device),
    -- target omzet harian: persen tercapai saja (kasir tidak perlu angka rupiah)
    'target_pct', (select case when pos__target((now() at time zone 'Asia/Makassar')::date) is null then null else least(999, round(coalesce((select sum(total) from pos_notas
                       where status = 'lunas' and client_at >= (now() at time zone 'Asia/Makassar')::date::timestamp at time zone 'Asia/Makassar'), 0)
                       * 100.0 / pos__target((now() at time zone 'Asia/Makassar')::date)))::int end from pos_settings s where s.id = 1),
    'test_until', (select test_until from pos_devices where id = p_device and test_until > now()),
    -- kasir hanya tahu ADA ambil/tambah kas hari ini (tanpa jumlah); hitungan laci tetap buta
    'my_expenses', case when v_shift.id is null then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object(
        'id', c.id, 'amount', c.amount, 'reason', c.reason, 'status', c.status, 'at', c.at) order by c.id)
        from pos_cash_moves c where c.shift_id = v_shift.id and c.by_cashier), '[]'::jsonb) end,
    'cash_moves_today', exists (select 1 from pos_cash_moves
                                 where at >= (now() at time zone 'Asia/Makassar')::date::timestamp at time zone 'Asia/Makassar'),
    'shift', case when v_shift.id is null then null else jsonb_build_object(
      'id', v_shift.id, 'opened_at', v_shift.opened_at, 'cash_start', v_shift.cash_start,
      -- hitung stok saat tutup toko: wajib bila ada resep; done = sudah dihitung setelah nota terakhir (tanpa angka)
      'stock_count', jsonb_build_object('required', pos__stock_required(), 'done', pos__stock_count_ok(v_shift.id))) end,
    'handover_waiting', case when v_wait.id is null then null else jsonb_build_object(
      'shift_id', v_wait.id, 'is_mine', v_wait.cashier = auth.uid(), 'forced', v_wait.forced_at is not null,
      'cashier_name', (select name from kk_staff where user_id = v_wait.cashier))
      -- hitungan penutup hanya terlihat pemilik; kasir penerima menghitung buta
      || case when kk_is_owner() then jsonb_build_object('cash_counted', v_wait.cash_counted)
              else '{}'::jsonb end
      end);
end $$;

-- ---------- Shift & serah terima kas ----------
-- Tunai seharusnya di laci untuk satu shift = modal awal + nota tunai lunas − ambil + tambah kas pemilik
-- selama shift (yang dicatat setelah tutup toko tidak dihitung di sini). Internal (tidak di-grant).
create or replace function public.pos_shift_expected(p_shift bigint) returns int
language sql stable security definer set search_path = public as $$
  select s.cash_start + coalesce((
    select sum(n.total) from pos_notas n join pos_pay_methods m on m.id = n.method_id
     where n.shift_id = s.id and n.status = 'lunas' and m.kind = 'tunai'), 0)::int
    + coalesce((select sum(n.cash_part) from pos_notas n
     where n.shift_id = s.id and n.status = 'lunas' and n.cash_part > 0), 0)::int
    + coalesce((select sum(case when c.kind = 'tambah' then c.amount else -c.amount end)
                  from pos_cash_moves c where c.shift_id = s.id and not c.after_close and c.status <> 'ditolak'), 0)::int
    from pos_shifts s where s.id = p_shift
$$;
revoke execute on function public.pos_shift_expected(bigint) from public, anon, authenticated;

-- Tambah − ambil kas pemilik yang dicatat setelah shift ini ditutup sebagai tutup toko. Internal.
create or replace function public.pos__cash_after(p_shift bigint) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(sum(case when kind = 'tambah' then amount else -amount end), 0)::int
    from pos_cash_moves where shift_id = p_shift and after_close and status <> 'ditolak'
$$;
revoke execute on function public.pos__cash_after(bigint) from public, anon, authenticated;

-- Shift yang sekarang memegang laci untuk ambil/tambah kas: shift terbuka (kasir siapa pun), atau tutup toko
-- terakhir yang belum disusul shift baru. Laci yang sedang diserahterimakan tidak bisa dicatat. Internal.
create or replace function public.pos__cash_target() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select jsonb_build_object('shift_id', s.id, 'open', true, 'cashier', coalesce(st.name, ''),
                               'expected', pos_shift_expected(s.id))
       from pos_shifts s left join kk_staff st on st.user_id = s.cashier
      where s.closed_at is null order by s.id desc limit 1),
    (select jsonb_build_object('shift_id', s.id, 'open', false, 'cashier', coalesce(st.name, ''),
                               'expected', s.cash_counted + pos__cash_after(s.id), 'closed_at', s.closed_at)
       from pos_shifts s left join kk_staff st on st.user_id = s.cashier
      where s.id = (select max(p.id) from pos_shifts p where exists (select 1 from kk_staff k where k.user_id = p.cashier))
        and s.closed_at is not null and s.handover = false))
$$;
revoke execute on function public.pos__cash_target() from public, anon, authenticated;

-- Daftar ambil/tambah kas untuk laporan (rentang waktu [p_from, p_to)), terbaru dulu. Internal.
create or replace function public.pos__cash_moves(p_from timestamptz, p_to timestamptz, p_limit int) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'at', x.at, 'kind', x.kind, 'amount', x.amount,
                    'reason', x.reason, 'by', x.by, 'shift_id', x.shift_id, 'after_close', x.after_close,
                    'by_cashier', x.by_cashier, 'status', x.status)
                  order by x.at desc, x.id desc), '[]'::jsonb)
    from (select c.*, coalesce(st.name, '') as by from pos_cash_moves c left join kk_staff st on st.user_id = c.by_user
           where c.at >= p_from and c.at < p_to order by c.at desc, c.id desc limit p_limit) x
$$;
revoke execute on function public.pos__cash_moves(timestamptz, timestamptz, int) from public, anon, authenticated;

create or replace function public.pos__shift_out(p_id bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', id, 'opened_at', opened_at, 'cash_start', cash_start)
    from pos_shifts where id = p_id
$$;
revoke execute on function public.pos__shift_out(bigint) from public, anon, authenticated;

-- Buka shift pertama (modal awal diketik). Ditolak bila laci masih dipegang shift lain.
create or replace function public.pos_shift_open(p_device text, p_cash_start int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if not pos_device_ok(p_device) then raise exception 'Perangkat belum disetujui pemilik'; end if;
  if p_cash_start is null or p_cash_start < 0 then raise exception 'Modal awal tidak valid'; end if;
  if (select (to_jsonb(s)->>'closed_until')::date from pos_settings s where id = 1) >= (now() at time zone 'Asia/Makassar')::date then
    raise exception 'Toko sedang libur (diatur pemilik), tidak bisa buka toko';
  end if;
  perform pos__auto_close();
  perform pg_advisory_xact_lock(hashtextextended('pos_shift', 0));
  if exists (select 1 from pos_shifts where closed_at is null) then
    raise exception 'Masih ada shift terbuka';
  end if;
  if exists (select 1 from pos_shifts where closed_at is not null and coalesce(handover, false) and received_at is null) then
    raise exception 'Ada serah terima kas yang menunggu, terima dulu';
  end if;
  insert into pos_shifts(cashier, device, cash_start) values (auth.uid(), p_device, p_cash_start)
  returning id into v_id;
  return pos__shift_out(v_id);
end $$;

-- Tutup shift sendiri. p_handover = true: laci menunggu kasir berikutnya; false: tutup toko.
create or replace function public.pos_shift_close(p_cash_counted int, p_photo_path text, p_handover boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_photo text := nullif(trim(p_photo_path), ''); v_id bigint;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if p_cash_counted is null or p_cash_counted < 0 then raise exception 'Hitungan uang tidak valid'; end if;
  if p_handover is null then raise exception 'Pilih serah terima atau tutup toko'; end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_shift', 0));
  -- FOR UPDATE: bentrok dengan FOR KEY SHARE di pos_checkout, jadi tutup shift dan checkout berurutan.
  select id into v_id from pos_shifts where cashier = auth.uid() and closed_at is null
   order by opened_at desc, id desc limit 1 for update;
  if v_id is null then raise exception 'Tidak ada shift terbuka'; end if;
  -- SOP: tutup toko (bukan serah terima) wajib hitung stok dulu, bila resep sudah diatur.
  if not p_handover and pos__stock_required() and not pos__stock_count_ok(v_id) then
    if exists (select 1 from pos_stock_counts where shift_id = v_id and kind = 'tutup') then
      raise exception 'Ada penjualan setelah hitung stok. Hitung stok lagi sebelum tutup toko';
    end if;
    raise exception 'Hitung stok dulu sebelum tutup toko';
  end if;
  if v_photo is null then raise exception 'Foto bukti wajib'; end if;
  if not pos__photo_ok(v_photo) then raise exception 'Foto bukti tidak ditemukan'; end if;
  if pos__photo_used(v_photo, false) then
    raise exception 'Foto bukti sudah dipakai';
  end if;
  update pos_shifts set closed_at = now(), cash_counted = p_cash_counted, close_photo = v_photo,
         handover = p_handover where id = v_id;
  return jsonb_build_object('shift_id', v_id, 'handover', p_handover);
end $$;

-- Kasir lain (atau pemilik) menerima laci: hitungannya dicatat, shift baru dibuka dengan modal = hitungan itu.
create or replace function public.pos_shift_receive(p_device text, p_count int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_old pos_shifts; v_id bigint;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if not pos_device_ok(p_device) then raise exception 'Perangkat belum disetujui pemilik'; end if;
  if p_count is null or p_count < 0 then raise exception 'Hitungan uang tidak valid'; end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_shift', 0));
  select * into v_old from pos_shifts where closed_at is not null and coalesce(handover, false)
     and received_at is null order by id desc limit 1 for update;
  if v_old.id is null then raise exception 'Tidak ada serah terima yang menunggu'; end if;
  -- Laci tutup paksa belum dihitung siapa pun, jadi kasir yang sama boleh menghitungnya.
  if v_old.cashier = auth.uid() and v_old.forced_at is null then
    raise exception 'Serah terima harus diterima kasir lain';
  end if;
  update pos_shifts set received_count = p_count, received_by = auth.uid(), received_at = now()
   where id = v_old.id;
  insert into pos_shifts(cashier, device, cash_start, received_from)
  values (auth.uid(), p_device, p_count, v_old.id) returning id into v_id;
  -- tutup paksa: dibanding uang yang seharusnya ada (tanpa hitungan penutup)
  return jsonb_build_object('shift', pos__shift_out(v_id), 'forced', v_old.forced_at is not null,
    'selisih', p_count - coalesce(v_old.cash_counted, pos_shift_expected(v_old.id)));
end $$;

-- Pemilik menutup paksa shift yang masih terbuka (kasir lupa tutup/keluar). Laci menunggu dihitung kasir
-- berikutnya (seperti serah terima, tanpa hitungan penutup); HP kasir keluar sendiri saat membaca pos_me.
create or replace function public.pos_shift_force_close(p_shift bigint, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_reason text := trim(coalesce(p_reason, '')); v_old pos_shifts;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if length(v_reason) < 3 then raise exception 'Tulis alasan (minimal 3 huruf)'; end if;
  if length(v_reason) > 200 then raise exception 'Alasan terlalu panjang'; end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_shift', 0));
  -- FOR UPDATE: sama seperti pos_shift_close, checkout yang sedang berjalan selesai dulu.
  select * into v_old from pos_shifts where id = p_shift for update;
  if v_old.id is null then raise exception 'Shift tidak ada'; end if;
  if v_old.closed_at is not null then raise exception 'Shift sudah ditutup'; end if;
  update pos_shifts set closed_at = now(), handover = true, cash_counted = null, close_photo = null,
         forced_by = auth.uid(), forced_at = now(), forced_reason = v_reason
   where id = v_old.id;
  perform pos__audit('pos_shifts', v_old.id::text, 'tutup_paksa', to_jsonb(v_old),
    (select to_jsonb(s) from pos_shifts s where s.id = v_old.id));
  return jsonb_build_object('shift_id', v_old.id, 'expected', pos_shift_expected(v_old.id),
    'cashier', (select name from kk_staff where user_id = v_old.cashier));
end $$;

-- HP kasir sudah keluar setelah tutup paksa: pemberitahuan tidak muncul lagi saat kasir masuk kembali.
create or replace function public.pos_shift_forced_ack(p_shift bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  update pos_shifts set forced_ack_at = now()
   where id = p_shift and cashier = auth.uid() and forced_at is not null and forced_ack_at is null;
end $$;

-- ---------- Ambil / tambah uang laci (pemilik) ----------
-- 'ambil' wajib foto bukti dan tidak boleh melebihi uang yang seharusnya ada di laci; 'tambah' foto boleh kosong.
create or replace function public.pos_cash_move(p_kind text, p_amount int, p_reason text, p_photo_path text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_reason text := trim(coalesce(p_reason, '')); v_photo text := nullif(trim(coalesce(p_photo_path, '')), '');
  v_t jsonb; v_id bigint; v_new jsonb; v_exp int;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_kind is null or p_kind not in ('ambil', 'tambah') then raise exception 'Pilih ambil atau tambah kas'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Jumlah uang tidak valid'; end if;
  if length(v_reason) < 3 then raise exception 'Tulis alasan (minimal 3 huruf)'; end if;
  if length(v_reason) > 200 then raise exception 'Alasan terlalu panjang (maksimal 200 huruf)'; end if;
  if p_kind = 'ambil' and v_photo is null then raise exception 'Foto bukti wajib untuk ambil kas'; end if;
  if v_photo is not null then
    if not pos__photo_ok(v_photo) then raise exception 'Foto bukti tidak ditemukan'; end if;
    if pos__photo_used(v_photo, false) then
      raise exception 'Foto bukti sudah dipakai';
    end if;
  end if;
  -- Kunci yang sama dengan buka/tutup/terima shift: laci tidak berpindah selama dicatat.
  perform pg_advisory_xact_lock(hashtextextended('pos_shift', 0));
  v_t := pos__cash_target();
  if v_t is null then raise exception 'Tidak ada laci yang bisa dicatat'; end if;
  v_exp := (v_t->>'expected')::int;
  if p_kind = 'ambil' and p_amount > v_exp then
    raise exception 'Ambil kas melebihi uang di laci (seharusnya %)', replace(to_char(v_exp, 'FM999G999G999G990'), ',', '.');
  end if;
  insert into pos_cash_moves(shift_id, kind, amount, reason, photo_path, by_user, at, after_close)
  values ((v_t->>'shift_id')::bigint, p_kind, p_amount, v_reason, v_photo, auth.uid(), clock_timestamp(),
          not (v_t->>'open')::boolean)
  returning id, to_jsonb(pos_cash_moves.*) into v_id, v_new;
  perform pos__audit('pos_cash_moves', v_id::text, p_kind, null, v_new);
  return jsonb_build_object('id', v_id, 'shift_id', (v_t->>'shift_id')::bigint, 'kind', p_kind, 'amount', p_amount,
    'after_close', not (v_t->>'open')::boolean,
    'expected', v_exp + case when p_kind = 'tambah' then p_amount else -p_amount end);
end $$;

-- Kasir mencatat pengeluaran kecil dari laci (shift sendiri, foto wajib, maks Rp200.000). Menunggu keputusan pemilik.
create or replace function public.pos_cash_expense(p_amount int, p_reason text, p_photo_path text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_reason text := trim(coalesce(p_reason, '')); v_photo text := nullif(trim(coalesce(p_photo_path, '')), '');
  v_shift bigint; v_id bigint; v_new jsonb;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Jumlah uang tidak valid'; end if;
  if p_amount > 200000 then raise exception 'Pengeluaran kasir maksimal Rp200.000, minta pemilik'; end if;
  if length(v_reason) < 3 then raise exception 'Tulis untuk apa (minimal 3 huruf)'; end if;
  if length(v_reason) > 200 then raise exception 'Alasan terlalu panjang (maksimal 200 huruf)'; end if;
  if v_photo is null then raise exception 'Foto nota/barang wajib'; end if;
  if not pos__photo_ok(v_photo) then raise exception 'Foto bukti tidak ditemukan'; end if;
  if pos__photo_used(v_photo, false) then raise exception 'Foto bukti sudah dipakai'; end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_shift', 0));
  select id into v_shift from pos_shifts where cashier = auth.uid() and closed_at is null
   order by opened_at desc, id desc limit 1 for key share;
  if v_shift is null then raise exception 'Buka shift dulu'; end if;
  if p_amount > pos_shift_expected(v_shift) then raise exception 'Uang di laci tidak cukup'; end if;
  insert into pos_cash_moves(shift_id, kind, amount, reason, photo_path, by_user, at, after_close, by_cashier, status)
  values (v_shift, 'ambil', p_amount, v_reason, v_photo, auth.uid(), clock_timestamp(), false, true, 'menunggu')
  returning id, to_jsonb(pos_cash_moves.*) into v_id, v_new;
  perform pos__audit('pos_cash_moves', v_id::text, 'pengeluaran', null, v_new);
  return jsonb_build_object('id', v_id, 'amount', p_amount, 'status', 'menunggu');
end $$;

-- Pengeluaran kasir yang menunggu keputusan pemilik (terlama dulu).
create or replace function public.pos_cash_expense_pending() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'amount', c.amount, 'reason', c.reason, 'at', c.at,
      'photo_path', c.photo_path, 'cashier', coalesce(st.name, '')) order by c.id)
    from pos_cash_moves c left join kk_staff st on st.user_id = c.by_user where c.status = 'menunggu'), '[]'::jsonb);
end $$;

-- Pemilik menyetujui (ok) atau menolak (ditolak: uang dianggap belum keluar, jadi selisih kas shift itu).
create or replace function public.pos_cash_expense_decide(p_id bigint, p_approve boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_old pos_cash_moves; v_new jsonb;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_approve is null then raise exception 'Pilih setujui atau tolak'; end if;
  select * into v_old from pos_cash_moves where id = p_id for update;
  if v_old.id is null or not v_old.by_cashier then raise exception 'Pengeluaran tidak ada'; end if;
  if v_old.status <> 'menunggu' then raise exception 'Pengeluaran sudah diputuskan'; end if;
  update pos_cash_moves set status = case when p_approve then 'ok' else 'ditolak' end,
         decided_by = auth.uid(), decided_at = now() where id = p_id
  returning to_jsonb(pos_cash_moves.*) into v_new;
  perform pos__audit('pos_cash_moves', p_id::text, case when p_approve then 'pengeluaran_setuju' else 'pengeluaran_tolak' end,
                     to_jsonb(v_old), v_new);
  return jsonb_build_object('id', p_id, 'status', v_new->>'status', 'amount', v_old.amount);
end $$;

-- Keadaan laci untuk pemilik: shift pemegang laci + uang yang seharusnya ada + ambil/tambah kas hari ini (WITA).
create or replace function public.pos_cash_status() returns jsonb
language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'Asia/Makassar')::date;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  perform pos__auto_close();
  return jsonb_build_object('target', pos__cash_target(),
    'auto_close_hour', (select auto_close_hour from pos_settings where id = 1),
    'daily_target', (select daily_target from pos_settings where id = 1),
    'drawer_limit', (select drawer_limit from pos_settings where id = 1),
    'open_from', (select to_jsonb(s)->'open_from' from pos_settings s where id = 1),
    'open_to', (select to_jsonb(s)->'open_to' from pos_settings s where id = 1),
    'handover_waiting', exists (select 1 from pos_shifts where closed_at is not null and coalesce(handover, false)
                                   and received_at is null),
    'forced_waiting', exists (select 1 from pos_shifts where closed_at is not null and forced_at is not null
                                 and received_at is null),
    'moves', pos__cash_moves(d::timestamp at time zone 'Asia/Makassar', (d + 1)::timestamp at time zone 'Asia/Makassar', 100));
end $$;

-- ---------- Nota terkunci ----------
create or replace function public.pos__nota_lock() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then raise exception 'Nota terkunci: tidak bisa dihapus'; end if;
  if (to_jsonb(new) - '{status,voided_at,held}'::text[]) is distinct from (to_jsonb(old) - '{status,voided_at,held}'::text[]) then
    raise exception 'Nota terkunci: hanya status yang boleh berubah';
  end if;
  -- status hanya lunas -> batal (sekali); voided_at hanya diisi sekali
  if new.status is distinct from old.status and not (old.status = 'lunas' and new.status = 'batal') then
    raise exception 'Nota terkunci: status hanya bisa lunas -> batal';
  end if;
  if new.voided_at is distinct from old.voided_at and old.voided_at is not null then
    raise exception 'Nota terkunci: waktu batal tidak bisa diubah';
  end if;
  return new;
end $$;
revoke execute on function public.pos__nota_lock() from public, anon, authenticated;
drop trigger if exists pos_nota_lock on public.pos_notas;
create trigger pos_nota_lock before update or delete on public.pos_notas
  for each row execute function public.pos__nota_lock();

create or replace function public.pos__nota_lines_lock() returns trigger
language plpgsql set search_path = public as $$
begin
  raise exception 'Nota terkunci: baris item tidak bisa diubah';
end $$;
revoke execute on function public.pos__nota_lines_lock() from public, anon, authenticated;
drop trigger if exists pos_nota_lines_lock on public.pos_nota_lines;
create trigger pos_nota_lines_lock before update or delete on public.pos_nota_lines
  for each row execute function public.pos__nota_lines_lock();

-- Hasil checkout dari data tersimpan (dipakai juga untuk kiriman ulang, jadi hasilnya selalu sama).
create or replace function public.pos__nota_out(p_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', n.id, 'no', n.no, 'total', n.total, 'change', n.change, 'cash_part', n.cash_part,
    'pulls', case when r.nota is null then 0
                  else coalesce((select t.pulls from kk_tiers t where t.min_total <= r.total
                                  order by t.min_total desc limit 1), 0) end,
    'code_status', case when r.nota is null then 'tidak_ada' when r.held then 'ditahan' else 'aktif' end,
    'expires_at', r.expires_at)
  from pos_notas n left join kk_receipts r on r.pos_nota_id = n.id
  where n.id = p_id
$$;
revoke execute on function public.pos__nota_out(uuid) from public, anon, authenticated;

-- ---------- Checkout ----------
-- p: {id, device, client_at, offline, lines:[{variant_id, qty}], discount_id, voucher_code,
--     method_id, total, cash_received, photo_path, customer_phone, code}
-- Satu transaksi: nota + baris + voucher + kk_receipts (kode klaim, hanya hash-nya).
create or replace function public.pos_checkout(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_now timestamptz := now();
  v_id uuid;
  v_device text := p->>'device';
  v_offline boolean;
  v_client_at timestamptz;
  v_photo text := nullif(trim(p->>'photo_path'), '');
  v_voucher text := nullif(upper(trim(p->>'voucher_code')), '');
  v_total int;
  v_cashier uuid;
  v_dev pos_devices;
  v_held boolean := false;
  v_shift bigint;
  e record;
  v_var record;
  v_price int;
  v_lines jsonb := '[]'::jsonb;
  v_first jsonb;
  v_sub int;
  v_paid int;
  v_disc pos_discounts;
  v_disc_amt int := 0;
  v_server int;
  v_method pos_pay_methods;
  v_po_id bigint; -- pesanan online (pos_preorders dibuat lebih bawah di berkas ini, jadi bukan tipe baris)
  v_cash int;
  v_change int;
  v_phone text;
  v_code text;
  v_day date;
  v_seq int;
  v_no text;
  v_constraint text;
  v_kk_total int;
  v_test boolean := coalesce((p->>'test')::boolean, false);
  v_opt_ids bigint[];
  v_opt_label text;
  v_opt_price int;
  v_cash_part int := coalesce(nullif(p->>'cash_part', '')::int, 0);
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if coalesce(p->>'id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'ID nota tidak valid';
  end if;
  v_id := (p->>'id')::uuid;
  v_offline := coalesce((p->>'offline')::boolean, false);
  v_client_at := (p->>'client_at')::timestamptz;
  v_total := (p->>'total')::int;

  -- Idempoten: kiriman ulang (id sama, kasir sama) mengembalikan hasil yang sama tanpa perubahan.
  perform pg_advisory_xact_lock(hashtextextended('pos_checkout:' || v_id::text, 0));
  select cashier into v_cashier from pos_notas where id = v_id;
  if found then
    if v_cashier is distinct from v_uid then raise exception 'ID nota sudah dipakai'; end if;
    return pos__nota_out(v_id);
  end if;

  if v_client_at is null then raise exception 'Waktu nota kosong'; end if;
  if v_client_at > v_now + interval '5 minutes' then raise exception 'Jam HP tidak sesuai, periksa jam HP'; end if;
  -- Nota online dibuat saat ini juga: jam HP harus dalam 5 menit dari jam server.
  if not v_offline and v_client_at < v_now - interval '5 minutes' then
    raise exception 'Jam HP tidak sesuai, periksa jam HP';
  end if;
  if v_client_at < v_now - interval '3 days' then
    raise exception 'Nota lebih dari 3 hari, laporkan ke pemilik';
  end if;

  -- Perangkat: harus disetujui. Nota offline yang dibuat sebelum HP dicabut tetap diterima tapi ditahan.
  if pos__device_status(v_device) <> 'approved' then
    select * into v_dev from pos_devices where id = v_device;
    if v_offline and v_dev.approved_at is not null and v_dev.revoked_at is not null
       and v_client_at < v_dev.revoked_at then
      v_held := true;
    else
      raise exception 'Perangkat belum disetujui pemilik';
    end if;
  end if;

  -- Nota uji: HP ini sedang mode uji pada jam nota dibuat (offline pun dicek dengan jam nota).
  if v_test then
    if not exists (select 1 from pos_devices where id = v_device and v_client_at >= test_from and v_client_at < test_until) then
      raise exception 'Mode uji sudah berakhir';
    end if;
    if v_held then raise exception 'Perangkat belum disetujui pemilik'; end if;
    if nullif(upper(trim(p->>'voucher_code')), '') is not null then raise exception 'Voucher tidak bisa dipakai di mode uji'; end if;
  end if;

  -- Online: shift terbuka kasir. Offline: shift kasir yang berlaku pada client_at (boleh sudah tertutup).
  -- Baris shift dikunci key share supaya penutupan bersamaan tidak menyelinap.
  if v_offline then
    select id into v_shift from pos_shifts
     where cashier = v_uid and opened_at <= v_client_at and (closed_at is null or closed_at >= v_client_at)
     order by opened_at desc, id desc limit 1 for key share;
    if v_shift is null then raise exception 'Tidak ada shift saat nota dibuat'; end if;
  else
    select id into v_shift from pos_shifts where cashier = v_uid and closed_at is null
     order by opened_at desc, id desc limit 1 for key share;
    if v_shift is null then raise exception 'Buka shift dulu'; end if;
  end if;

  -- Foto bukti: wajib, di folder kasir sendiri, sudah terunggah, belum dipakai nota lain.
  if v_photo is null then raise exception 'Foto bukti wajib'; end if;
  if not pos__photo_ok(v_photo) then
    raise exception 'Foto bukti tidak ditemukan';
  end if;
  if pos__photo_used(v_photo, false) then
    raise exception 'Foto bukti sudah dipakai nota lain';
  end if;

  -- Baris: harga dari server. Online = harga sekarang; offline = harga yang berlaku pada client_at.
  if jsonb_typeof(p->'lines') is distinct from 'array' or jsonb_array_length(p->'lines') = 0 then
    raise exception 'Keranjang kosong';
  end if;
  for e in select (x->>'variant_id')::bigint as vid, (x->>'qty')::int as qty, x->'options' as opts,
                  left(regexp_replace(trim(coalesce(x->>'note', '')), '\s+', ' ', 'g'), 60) as note
             from jsonb_array_elements(p->'lines') with ordinality as t(x, i) order by i loop
    if e.qty is null or e.qty <= 0 or e.qty > 999 then raise exception 'Jumlah item tidak valid'; end if;
    select x.name as vname, x.price, x.active and i.active as active, i.name as iname, i.has_options into v_var
      from pos_variants x join pos_items i on i.id = x.item_id where x.id = e.vid;
    if not found then raise exception 'Menu tidak ada, muat ulang menu'; end if;
    if v_offline then
      select h.price into v_price from pos_price_history h
       where h.variant_id = e.vid and h.valid_from <= v_client_at order by h.valid_from desc limit 1;
      v_price := coalesce(v_price, v_var.price);
    else
      if not v_var.active then raise exception 'Menu sudah tidak dijual, muat ulang menu'; end if;
      v_price := v_var.price;
    end if;
    -- Pilihan pesanan: id unik, ada (aktif, atau nota offline), menu memakai pilihan, satu per grup single.
    -- shortcut: nota offline memakai harga pilihan sekarang (tanpa riwayat harga pilihan); bila nanti harga pilihan sering berubah, tambah riwayat.
    v_opt_ids := '{}'; v_opt_label := ''; v_opt_price := 0;
    if e.opts is not null and jsonb_typeof(e.opts) <> 'null' then
      if jsonb_typeof(e.opts) <> 'array' or jsonb_array_length(e.opts) > 10 then raise exception 'Pilihan pesanan tidak valid'; end if;
      if exists (select 1 from jsonb_array_elements(e.opts) o where jsonb_typeof(o) <> 'number' or o::text !~ '^[0-9]{1,12}$') then
        raise exception 'Pilihan pesanan tidak valid';
      end if;
      select coalesce(array_agg(distinct o::text::bigint), '{}') into v_opt_ids from jsonb_array_elements(e.opts) o;
      if cardinality(v_opt_ids) <> jsonb_array_length(e.opts) then raise exception 'Pilihan pesanan tidak valid'; end if;
    end if;
    if cardinality(v_opt_ids) > 0 then
      if not v_var.has_options then raise exception 'Menu ini tanpa pilihan pesanan, muat ulang menu'; end if;
      if (select count(*) from pos_options where id = any(v_opt_ids) and (active or v_offline)) <> cardinality(v_opt_ids) then
        raise exception 'Pilihan pesanan sudah tidak ada, muat ulang menu';
      end if;
      if exists (select 1 from pos_options where id = any(v_opt_ids) and single group by grp having count(*) > 1) then
        raise exception 'Pilih satu saja per grup pilihan';
      end if;
      select coalesce(sum(price), 0), string_agg(name, ', ' order by sort, id), array_agg(id order by sort, id)
        into v_opt_price, v_opt_label, v_opt_ids from pos_options where id = any(v_opt_ids);
    end if;
    v_lines := v_lines || jsonb_build_object('variant_id', e.vid, 'item_name', v_var.iname,
      'variant_name', v_var.vname, 'qty', e.qty, 'price', v_price + v_opt_price, 'free', false,
      'options', coalesce(v_opt_label, ''), 'option_ids', to_jsonb(v_opt_ids), 'note', e.note);
  end loop;

  -- Voucher TK-: online saja; satu porsi dari baris pertama menjadi gratis.
  if v_voucher is not null then
    if v_offline then raise exception 'Voucher tidak bisa dipakai saat offline'; end if;
    -- dipakai (kk__use_voucher, jalur voucher satu-satunya) setelah nomor nota dibuat, di bawah;
    -- di sini hanya dicek supaya baris gratis tidak dihitung untuk voucher yang tidak ada
    if not exists (select 1 from kk_exchanges where code = v_voucher and kind in ('hadiah','bonus') and used_at is null) then
      raise exception 'Voucher tidak ada atau sudah dipakai';
    end if;
    v_first := v_lines->0;
    if (v_first->>'qty')::int = 1 then
      v_lines := v_lines - 0;
    else
      v_lines := jsonb_set(v_lines, '{0,qty}', to_jsonb((v_first->>'qty')::int - 1));
    end if;
    v_lines := v_lines || (v_first || jsonb_build_object('qty', 1, 'price', 0, 'free', true));
  end if;

  select coalesce(sum(l.qty * l.price), 0), count(*) filter (where not l.free) into v_sub, v_paid
    from jsonb_to_recordset(v_lines) as l(qty int, price int, free boolean);

  if p->>'discount_id' is not null then
    select * into v_disc from pos_discounts
     where id = (p->>'discount_id')::bigint and (active or v_offline);
    if not found then raise exception 'Diskon tidak ada'; end if;
    if not pos__disc_hour_ok(v_disc.hour_from, v_disc.hour_to, v_client_at) then
      raise exception 'Diskon % hanya berlaku jam %.00-%.00', v_disc.name, v_disc.hour_from, v_disc.hour_to;
    end if;
    v_disc_amt := case v_disc.kind when 'persen' then (v_sub::bigint * v_disc.value / 100)::int
                                   else least(v_disc.value, v_sub) end;
  end if;
  v_server := v_sub - v_disc_amt;

  if v_total is null or v_total < 0 then raise exception 'Total tidak valid'; end if;
  if v_total = 0 and v_paid > 0 then raise exception 'Total tidak boleh 0'; end if;
  if not v_offline and v_total <> v_server then raise exception 'Harga berubah, muat ulang menu'; end if;

  select * into v_method from pos_pay_methods where id = (p->>'method_id')::bigint and (active or v_offline);
  if not found then raise exception 'Metode bayar tidak ada'; end if;
  -- Bayar campur: sebagian tunai (tepat, tanpa kembalian) + sisanya metode non-tunai ini.
  if v_cash_part < 0 then raise exception 'Bagian tunai tidak valid'; end if;
  if v_cash_part > 0 then
    if v_method.kind = 'tunai' then raise exception 'Bayar campur: pilih QRIS atau transfer untuk sisanya'; end if;
    if v_cash_part >= v_total then raise exception 'Bagian tunai harus lebih kecil dari total'; end if;
  end if;
  -- Pesanan online (preorder_id, opsional; kasir lama/antrean lama tanpa kunci ini tetap jalan): sudah diterima kasir,
  -- dibayar pelanggan lewat QRIS -> metode harus QRIS penuh (tanpa bagian tunai).
  if nullif(p->>'preorder_id', '') is not null then
    if (p->>'preorder_id') !~ '^[0-9]{1,18}$' then raise exception 'Pesanan online tidak valid'; end if;
    select id into v_po_id from pos_preorders where id = (p->>'preorder_id')::bigint
       and taken_at is not null and rejected_at is null for update;
    if v_po_id is null then
      raise exception 'Pesanan online belum diterima kasir';
    end if;
    if v_method.kind is distinct from 'qris' or v_cash_part > 0 then
      raise exception 'Pesanan online sudah dibayar QRIS: pilih metode QRIS';
    end if;
  end if;
  if v_method.kind = 'tunai' then
    v_cash := (p->>'cash_received')::int;
    if v_cash is null or v_cash < v_total then raise exception 'Uang diterima kurang dari total'; end if;
    v_change := v_cash - v_total;
  end if;

  -- Nomor HP pelanggan -> 62...
  v_phone := regexp_replace(coalesce(p->>'customer_phone', ''), '\D', '', 'g');
  if v_phone = '' then
    v_phone := null;
  else
    if v_phone like '0%' then v_phone := '62' || substr(v_phone, 2);
    elsif v_phone like '8%' then v_phone := '62' || v_phone; end if;
    if v_phone !~ '^62[0-9]{8,13}$' then raise exception 'Nomor HP pelanggan tidak valid'; end if;
  end if;

  -- Total untuk Kolam Koi: tidak pernah melebihi hitungan server (nota offline boleh beda,
  -- tapi tarikan kartu tidak ikut membesar). Total tersimpan di nota tetap uang yang diterima.
  v_kk_total := case when v_test then 0 else least(v_total, v_server) end;  -- nota uji: tanpa kartu

  -- Kode klaim (dibuat HP): wajib bila ada total untuk Kolam Koi.
  if v_kk_total > 0 then
    v_code := upper(regexp_replace(coalesce(p->>'code', ''), '[\s-]', '', 'g'));
    if v_code !~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$' then raise exception 'Kode klaim tidak valid'; end if;
  end if;

  v_day := (v_now at time zone 'Asia/Makassar')::date;
  if v_test then
    -- nomor nota uji terpisah (U...), urutan nota asli K... tidak loncat
    v_no := 'U' || to_char(v_day, 'YYMMDD') || '-' || upper(substr(replace(v_id::text, '-', ''), 1, 6));
  else
    insert into pos_counters(day, seq) values (v_day, 1)
    on conflict (day) do update set seq = pos_counters.seq + 1
    returning seq into v_seq;
    v_no := 'K' || to_char(v_day, 'YYMMDD') || '-' || case when v_seq < 1000 then lpad(v_seq::text, 3, '0') else v_seq::text end;
  end if;

  insert into pos_notas(id, no, cashier, device, shift_id, client_at, received_at, offline, subtotal, discount_id,
    discount_amt, total, server_total, price_mismatch, method_id, cash_received, change, photo_path,
    customer_phone, voucher_code, held, discount_inactive, method_inactive, status, cash_part, customer_name)
  values (v_id, v_no, v_uid, v_device, v_shift, v_client_at, v_now, v_offline, v_sub, v_disc.id,
    v_disc_amt, v_total, v_server, v_total <> v_server, v_method.id, v_cash, v_change, v_photo,
    v_phone, v_voucher, v_held, coalesce(not v_disc.active, false), not v_method.active,
    case when v_test then 'uji' else 'lunas' end, v_cash_part,
    left(regexp_replace(trim(coalesce(p->>'customer_name', '')), '\s+', ' ', 'g'), 30));

  if v_po_id is not null then
    update pos_preorders set nota_id = coalesce(nota_id, v_id) where id = v_po_id;
  end if;

  insert into pos_nota_lines(nota_id, variant_id, item_name, variant_name, qty, price, free, options, option_ids, note)
  select v_id, (x->>'variant_id')::bigint, x->>'item_name', x->>'variant_name', (x->>'qty')::int,
         (x->>'price')::int, (x->>'free')::boolean, coalesce(x->>'options', ''),
         coalesce((select array_agg(y::text::bigint) from jsonb_array_elements(x->'option_ids') y), '{}'),
         coalesce(x->>'note', '')
    from jsonb_array_elements(v_lines) with ordinality as t(x, i)
   order by t.i;

  -- Stok keluar sesuai resep (termasuk porsi gratis voucher). Menu tanpa resep tidak mengubah stok.
  -- Bahan pilihan pesanan (mis. extra shot) ikut keluar per porsi.
  insert into pos_stock_moves(ingredient_id, kind, qty, nota_id, by_user, at)
  select b.ingredient_id, 'jual', -sum(b.qty), v_id, v_uid, v_now
    from (select r.ingredient_id, r.qty * l.qty as qty
            from pos_nota_lines l join pos_recipes r on r.variant_id = l.variant_id
           where l.nota_id = v_id
          union all
          select o.ingredient_id, o.ingredient_qty * l.qty
            from pos_nota_lines l join pos_options o on o.id = any(l.option_ids)
           where l.nota_id = v_id and o.ingredient_id is not null) b
   where not v_test
   group by b.ingredient_id;

  if v_disc.id is not null then
    perform pos__audit('pos_notas', v_id::text, 'diskon', null,
      jsonb_build_object('no', v_no, 'discount_id', v_disc.id, 'name', v_disc.name, 'amount', v_disc_amt));
  end if;
  if v_voucher is not null then
    -- pakai voucher = transaksi: tercatat dengan nomor nota Kasir Koi ini (laporan voucher pemilik)
    perform kk__use_voucher(v_voucher, v_uid, v_no);
    perform pos__audit('pos_notas', v_id::text, 'voucher', null, jsonb_build_object('no', v_no, 'code', v_voucher));
  end if;

  -- Semua gratis (total 0): tidak ada kode klaim.
  if v_kk_total > 0 then
    begin
      insert into kk_receipts(nota, total, created_by, code_hash, bound_phone, expires_at, pos_nota_id, held)
      values (v_no, v_kk_total, v_uid, encode(extensions.digest(v_code, 'sha256'), 'hex'), v_phone,
              v_now + case when v_phone is not null then interval '7 days' else interval '24 hours' end, v_id, v_held);
    exception when unique_violation then
      get stacked diagnostics v_constraint = constraint_name;
      if v_constraint like '%code_hash%' then raise exception 'Kode bentrok, coba lagi'; end if;
      raise exception 'Nomor nota % sudah terdaftar di Kolam Koi', v_no;
    end;
  end if;

  return pos__nota_out(v_id);
end $$;

-- Nota shift terbuka milik kasir yang login (terbaru dulu).
create or replace function public.pos_my_notas() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', n.id, 'no', n.no, 'client_at', n.client_at,
             'received_at', n.received_at, 'total', n.total, 'method', m.name, 'status', n.status,
             'offline', n.offline, 'held', n.held, 'photo_path', n.photo_path,
             'lines', coalesce((select jsonb_agg(jsonb_build_object('item', l.item_name, 'variant', l.variant_name,
                                                                    'qty', l.qty, 'price', l.price, 'free', l.free,
                                                                    'options', l.options, 'note', l.note) order by l.id)
                                  from pos_nota_lines l where l.nota_id = n.id), '[]'::jsonb),
             'has_void_request', exists (select 1 from pos_void_requests q
                                          where q.nota_id = n.id and q.decided_at is null))
           order by n.received_at desc, n.no desc)
      from pos_notas n
      join pos_shifts s on s.id = n.shift_id
      join pos_pay_methods m on m.id = n.method_id
     where n.cashier = auth.uid() and s.cashier = auth.uid() and s.closed_at is null), '[]'::jsonb);
end $$;

-- ---------- Void lewat persetujuan pemilik ----------
-- Kasir pembuat nota (atau pemilik) mengajukan; hanya pemilik (aal2) yang memutuskan.
create or replace function public.pos_void_request(p_nota uuid, p_reason text) returns bigint
language plpgsql security definer set search_path = public as $$
declare n pos_notas; v_reason text := trim(coalesce(p_reason, '')); v_id bigint;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if length(v_reason) < 5 then raise exception 'Alasan minimal 5 huruf'; end if;
  if length(v_reason) > 300 then raise exception 'Alasan terlalu panjang'; end if;
  -- kunci nota: pengajuan dan keputusan untuk nota yang sama berurutan
  select * into n from pos_notas where id = p_nota for update;
  if not found then raise exception 'Nota tidak ada'; end if;
  if n.cashier <> auth.uid() and not kk_is_owner() then raise exception 'Bukan nota kamu'; end if;
  if n.status = 'uji' then raise exception 'Nota uji tidak perlu dibatalkan'; end if;
  if n.status <> 'lunas' then raise exception 'Nota sudah batal'; end if;
  if exists (select 1 from pos_void_requests where nota_id = p_nota and decided_at is null) then
    raise exception 'Sudah ada pengajuan void untuk nota ini';
  end if;
  insert into pos_void_requests(nota_id, reason, requested_by) values (p_nota, v_reason, auth.uid())
    returning id into v_id;
  perform pos__audit('pos_void_requests', v_id::text, 'ajukan_void', null,
    jsonb_build_object('nota', n.no, 'reason', v_reason));
  return v_id;
end $$;

-- Pengajuan terbuka (terlama dulu) dengan rincian nota, nama kasir, alasan, status klaim.
create or replace function public.pos_void_pending() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', q.id, 'nota_id', n.id, 'no', n.no, 'total', n.total, 'method', m.name,
      'client_at', n.client_at, 'cashier', coalesce(st.name, ''), 'reason', q.reason, 'photo_path', n.photo_path,
      'requested_at', q.requested_at,
      'claimed', coalesce(r.claimed_by is not null, false),
      'pulls', (select count(*) from kk_pulls p where r.claimed_by is not null and p.nota = r.nota),
      'lines', coalesce((select jsonb_agg(jsonb_build_object('item', l.item_name, 'variant', l.variant_name,
                                                              'qty', l.qty, 'price', l.price, 'free', l.free) order by l.id)
                           from pos_nota_lines l where l.nota_id = n.id), '[]'::jsonb))
      order by q.requested_at, q.id)
    from pos_void_requests q
    join pos_notas n on n.id = q.nota_id
    join pos_pay_methods m on m.id = n.method_id
    left join kk_staff st on st.user_id = n.cashier
    left join kk_receipts r on r.pos_nota_id = n.id
    where q.decided_at is null), '[]'::jsonb);
end $$;

-- Putuskan pengajuan. Disetujui: nota batal, kode klaim mati, kartu yang sudah ditarik member dicabut.
create or replace function public.pos_void_decide(p_req bigint, p_approve boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  q pos_void_requests; n pos_notas; r kk_receipts; pl record; have int;
  missing text[] := '{}'; v_note text;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_approve is null then raise exception 'Pilih setujui atau tolak'; end if;
  select * into q from pos_void_requests where id = p_req;
  if not found then raise exception 'Pengajuan tidak ada'; end if;
  -- urutan kunci: nota, lalu pengajuan (sama seperti pos_void_request: nota lebih dulu)
  select * into n from pos_notas where id = q.nota_id for update;
  select * into q from pos_void_requests where id = p_req for update;
  if q.decided_at is not null then raise exception 'Pengajuan sudah diputuskan'; end if;

  if not p_approve then
    update pos_void_requests set decided_by = auth.uid(), decided_at = now(), approved = false where id = p_req;
    perform pos__audit('pos_void_requests', p_req::text, 'tolak_void', null,
      jsonb_build_object('nota', n.no, 'reason', q.reason));
    return jsonb_build_object('approved', false, 'cards_missing', '[]'::jsonb);
  end if;

  if n.status <> 'lunas' then raise exception 'Nota sudah batal'; end if;
  update pos_notas set status = 'batal', voided_at = now() where id = n.id;
  -- Stok bahan dikembalikan: kebalikan dari stok keluar nota ini.
  insert into pos_stock_moves(ingredient_id, kind, qty, nota_id, by_user, note)
  select ingredient_id, 'batal', -sum(qty), n.id, auth.uid(), 'Nota ' || n.no || ' dibatalkan'
    from pos_stock_moves where nota_id = n.id and kind = 'jual'
   group by ingredient_id;
  -- Bahan yang sudah dihitung SETELAH nota ini terjual: hitungan rak sudah tanpa porsi itu, jadi stok seharusnya
  -- tidak boleh naik lagi. Baris penyeimbang (kind 'hitung', nota_id nota ini) menahan stok sama dengan hitungan,
  -- supaya hitung berikutnya tidak menunjukkan kekurangan palsu. Laporan menghitungnya sebagai batal, bukan selisih.
  insert into pos_stock_moves(ingredient_id, kind, qty, nota_id, count_id, by_user, note)
  select j.ingredient_id, 'hitung', j.qty, n.id,
         (select h.count_id from pos_stock_moves h where h.ingredient_id = j.ingredient_id and h.kind = 'hitung'
             and h.nota_id is null order by h.at desc, h.id desc limit 1),
         auth.uid(), 'penyeimbang void nota ' || n.no
    from (select ingredient_id, sum(qty) as qty, max(at) as at from pos_stock_moves
           where nota_id = n.id and kind = 'jual' group by ingredient_id) j
   where exists (select 1 from pos_stock_moves h where h.ingredient_id = j.ingredient_id and h.kind = 'hitung'
                    and h.nota_id is null and h.at > j.at);
  -- Total 0 tidak punya baris kk_receipts.
  select * into r from kk_receipts where pos_nota_id = n.id for update;
  if found then
    update kk_receipts set voided_at = now() where nota = r.nota;
    if r.claimed_by is not null then
      -- hitungan member yang naik saat klaim ikut diturunkan (kk__draw selalu menaikkan trx/spent,
      -- juga untuk nota too_small; tak boleh di bawah 0)
      update kk_members set trx = greatest(trx - 1, 0), spent = greatest(spent - r.total, 0)
       where user_id = r.claimed_by;
      -- tarik kartu hasil klaim: satu kartu per baris tarikan, selama inventori member masih ada
      for pl in select id, member_id, card_id from kk_pulls where nota = r.nota order by id loop
        select qty into have from kk_inventory where member_id = pl.member_id and card_id = pl.card_id for update;
        if coalesce(have, 0) > 0 then
          update kk_inventory set qty = qty - 1 where member_id = pl.member_id and card_id = pl.card_id;
        else
          missing := missing || pl.card_id;
        end if;
      end loop;
    end if;
  end if;
  if cardinality(missing) > 0 then
    v_note := 'Kartu sudah tidak ada di inventori: ' || array_to_string(missing, ', ');
  end if;
  update pos_void_requests set decided_by = auth.uid(), decided_at = now(), approved = true, cards_note = v_note
   where id = p_req;
  perform pos__audit('pos_notas', n.id::text, 'void', jsonb_build_object('status', 'lunas'),
    jsonb_build_object('status', 'batal', 'nota', n.no, 'reason', q.reason, 'request', p_req,
                       'cards_missing', to_jsonb(missing)));
  return jsonb_build_object('approved', true, 'cards_missing', to_jsonb(missing));
end $$;

-- ---------- Nota ditahan (HP dicabut saat offline) ----------
-- Nota lunas yang ditahan, terlama dulu (layar Setujui pemilik).
create or replace function public.pos_held_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', n.id, 'no', n.no, 'total', n.total, 'method', m.name, 'client_at', n.client_at,
      'received_at', n.received_at, 'cashier', coalesce(st.name, ''), 'device', n.device,
      'device_label', coalesce(d.label, ''), 'photo_path', n.photo_path,
      'lines', coalesce((select jsonb_agg(jsonb_build_object('item', l.item_name, 'variant', l.variant_name,
                                                              'qty', l.qty, 'price', l.price, 'free', l.free) order by l.id)
                           from pos_nota_lines l where l.nota_id = n.id), '[]'::jsonb))
      order by n.received_at, n.no)
    from pos_notas n
    join pos_pay_methods m on m.id = n.method_id
    left join kk_staff st on st.user_id = n.cashier
    left join pos_devices d on d.id = n.device
    where n.held and n.status = 'lunas'), '[]'::jsonb);
end $$;

-- Lepas tahanan: kode klaim aktif, masa berlaku dihitung ulang dari sekarang.
create or replace function public.pos_hold_release(p_nota uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare n pos_notas; r kk_receipts;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  select * into n from pos_notas where id = p_nota for update;
  if not found then raise exception 'Nota tidak ada'; end if;
  if n.status <> 'lunas' then raise exception 'Nota sudah batal'; end if;
  if not n.held then raise exception 'Nota tidak ditahan'; end if;
  update pos_notas set held = false where id = n.id;
  select * into r from kk_receipts where pos_nota_id = n.id for update;
  if found then
    update kk_receipts set held = false,
           expires_at = now() + case when bound_phone is not null then interval '7 days' else interval '24 hours' end
     where nota = r.nota;
  end if;
  perform pos__audit('pos_notas', n.id::text, 'lepas_tahan', jsonb_build_object('held', true, 'expires_at', r.expires_at),
    jsonb_build_object('held', false, 'nota', n.no,
                       'expires_at', (select expires_at from kk_receipts where pos_nota_id = n.id)));
  return pos__nota_out(n.id);
end $$;

-- ---------- Laporan (pemilik) ----------
-- Angka penjualan untuk rentang [p_from, p_to) pada client_at: nota lunas saja (nota batal tidak dihitung).
-- Dipakai laporan harian dan bulanan. Internal (tidak di-grant).
create or replace function public.pos__sales(p_from timestamptz, p_to timestamptz) returns jsonb
language sql stable security definer set search_path = public as $$
  with n as (select * from pos_notas where status = 'lunas' and client_at >= p_from and client_at < p_to),
  t as (select coalesce(sum(total), 0)::bigint as omzet, count(*)::int as notas from n)
  select jsonb_build_object(
    'omzet', t.omzet,
    'notas', t.notas,
    'avg', case when t.notas = 0 then 0 else round(t.omzet::numeric / t.notas)::bigint end,
    'by_method', coalesce((
      select jsonb_agg(jsonb_build_object('name', x.name, 'total', x.total, 'count', x.cnt) order by x.total desc, x.name)
        from (select b.name, sum(b.amt) as total, count(*) as cnt
                from (select m.name, n.total - n.cash_part as amt from n join pos_pay_methods m on m.id = n.method_id
                      union all
                      select coalesce((select t.name from pos_pay_methods t where t.kind = 'tunai' order by t.sort, t.id limit 1),
                                      'Tunai'), n.cash_part
                        from n where n.cash_part > 0) b group by b.name) x), '[]'::jsonb),
    'by_cashier', coalesce((
      select jsonb_agg(jsonb_build_object('name', x.name, 'total', x.total, 'count', x.cnt) order by x.total desc, x.name)
        from (select coalesce(st.name, '') as name, sum(n.total) as total, count(*) as cnt
                from n left join kk_staff st on st.user_id = n.cashier group by coalesce(st.name, '')) x), '[]'::jsonb),
    'top_items', coalesce((
      select jsonb_agg(jsonb_build_object('item', x.item, 'variant', x.variant, 'qty', x.qty, 'total', x.total)
                       order by x.qty desc, x.total desc, x.item, x.variant)
        from (select l.item_name as item, l.variant_name as variant, sum(l.qty) as qty,
                     sum(case when l.free then 0 else l.qty * l.price end) as total
                from pos_nota_lines l join n on n.id = l.nota_id
               group by l.item_name, l.variant_name
               order by qty desc, total desc, item, variant limit 10) x), '[]'::jsonb),
    'discounts', (select jsonb_build_object('count', count(*), 'total', coalesce(sum(discount_amt), 0))
                    from n where discount_amt > 0),
    -- jam ramai: nota & omzet per jam WITA (jam yang ada penjualan saja)
    'by_hour', coalesce((select jsonb_agg(jsonb_build_object('hour', h.hr, 'count', h.cnt, 'total', h.total) order by h.hr)
        from (select extract(hour from n.client_at at time zone 'Asia/Makassar')::int as hr, count(*) as cnt, sum(n.total) as total
                from n group by 1) h), '[]'::jsonb))
  from t
$$;
revoke execute on function public.pos__sales(timestamptz, timestamptz) from public, anon, authenticated;

-- Laporan harian. Hari = tanggal WITA dari client_at nota (nota offline dihitung di hari ia dijual); shift di hari ia dibuka.
create or replace function public.pos_report(p_day date default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  d date := coalesce(p_day, (now() at time zone 'Asia/Makassar')::date);
  v_from timestamptz; v_to timestamptz;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  v_from := d::timestamp at time zone 'Asia/Makassar';
  v_to := (d + 1)::timestamp at time zone 'Asia/Makassar';
  return pos__sales(v_from, v_to) || jsonb_build_object(
    'day', d,
    'voids', coalesce((
      select jsonb_agg(jsonb_build_object('no', n.no, 'total', n.total, 'reason', q.reason,
                         'by', coalesce(rq.name, ''), 'approved_by', coalesce(ap.name, '')) order by n.no)
        from pos_notas n
        join pos_void_requests q on q.nota_id = n.id and q.approved
        left join kk_staff rq on rq.user_id = q.requested_by
        left join kk_staff ap on ap.user_id = q.decided_by
       where n.status = 'batal' and n.client_at >= v_from and n.client_at < v_to), '[]'::jsonb),
    'pending_voids', (select count(*) from pos_void_requests where decided_at is null),
    'last_backup_at', (select max(at) from pos_audit where tbl = 'backup'),
    'target', pos__target(d),
    'weekday_targets', (select to_jsonb(s)->'weekday_targets' from pos_settings s where id = 1),
    -- prediksi omzet besok = rata-rata hari yang sama (Senin, Selasa, ...) 4 minggu terakhir yang ada penjualan
    'forecast', (select round(avg(x.omzet))::bigint from (
        select (client_at at time zone 'Asia/Makassar')::date as dd, sum(total) as omzet from pos_notas
         where status = 'lunas' and client_at >= v_to - interval '29 days' and client_at < v_to
           and extract(isodow from (client_at at time zone 'Asia/Makassar')) = extract(isodow from d + 1)
         group by 1) x),
    'db_mb', round(pg_database_size(current_database())::numeric / 1048576, 1),
    -- daftar belanja: bahan aktif yang habis < 4 hari lagi (pemakaian rata-rata 14 hari) atau di bawah batas menipis;
    -- saran beli = kemasan untuk 7 hari pemakaian dikurangi sisa
    'shopping', coalesce((select jsonb_agg(jsonb_build_object('name', b.name, 'unit', b.unit, 'level', round(b.lvl, 1),
        'per_day', round(b.per_day, 1), 'days_left', case when b.per_day > 0 then round(b.lvl / b.per_day, 1) end,
        'buy_unit', b.buy_unit, 'supplier', b.sup->>'supplier_name', 'supplier_wa', b.sup->>'supplier_wa', 'buy', greatest(1, ceil(greatest(b.per_day * 7 - b.lvl, b.min_qty - b.lvl, 0) / greatest(b.buy_qty, 1)))::int)
        order by case when b.per_day > 0 then b.lvl / b.per_day end nulls last, b.name)
      from (select i.name, i.unit, i.buy_unit, i.buy_qty, i.min_qty, pos__stock_level(i.id) as lvl, to_jsonb(i) as sup,
                   coalesce((select -sum(m.qty) / 14 from pos_stock_moves m where m.ingredient_id = i.id and m.kind = 'jual'
                              and m.at >= now() - interval '14 days'), 0) as per_day
              from pos_ingredients i where i.active
               and exists (select 1 from pos_stock_moves m where m.ingredient_id = i.id)) b
     where (b.per_day > 0 and b.lvl / b.per_day < 4) or (b.min_qty > 0 and b.lvl <= b.min_qty)), '[]'::jsonb),
    'day_note', (select note from pos_day_notes where day = d),
    -- uang seharusnya di laci melewati batas: ingatkan setor
    'drawer_over', (select case when s.drawer_limit is not null and (t->>'open')::boolean and (t->>'expected')::int > s.drawer_limit
                         then (t->>'expected')::int end from pos_settings s, pos__cash_target() t where s.id = 1),
    -- 7 hari sampai hari laporan vs 7 hari sebelumnya (nota lunas)
    'week', (select jsonb_build_object(
        'omzet', coalesce(sum(total) filter (where client_at >= v_to - interval '7 days'), 0),
        'notas', count(*) filter (where client_at >= v_to - interval '7 days'),
        'omzet_prev', coalesce(sum(total) filter (where client_at < v_to - interval '7 days'), 0),
        'notas_prev', count(*) filter (where client_at < v_to - interval '7 days'))
      from pos_notas where status = 'lunas' and client_at >= v_to - interval '14 days' and client_at < v_to),
    -- kasir dengan selisih kas kurang (minus) di 3 shift atau lebih dalam 30 hari terakhir
    'selisih_berulang', coalesce((select jsonb_agg(jsonb_build_object('cashier', x.name, 'shifts', x.n, 'total', x.total) order by x.n desc)
      from (select coalesce(st.name, '') as name, count(*) as n, sum(y.sel) as total
              from (select s.cashier, case when s.practice then null else coalesce(s.cash_counted, case when s.forced_at is not null then s.received_count end) end
                           - pos_shift_expected(s.id) as sel
                      from pos_shifts s where s.closed_at >= v_to - interval '30 days' and s.closed_at < v_to) y
              left join kk_staff st on st.user_id = y.cashier
             where y.sel < 0 group by coalesce(st.name, '') having count(*) >= 3) x), '[]'::jsonb),
    -- bahan menipis sekarang (aktif, batas menipis diisi, sisa <= batas)
    'low_stock', coalesce((select jsonb_agg(jsonb_build_object('name', i.name, 'unit', i.unit, 'level', pos__stock_level(i.id),
                     'min', i.min_qty) order by i.name)
                   from pos_ingredients i where i.active and i.min_qty > 0 and pos__stock_level(i.id) <= i.min_qty), '[]'::jsonb),
    -- nota latihan mode uji hari ini (tidak masuk angka mana pun)
    'test_notas', (select jsonb_build_object('count', count(*), 'total', coalesce(sum(total), 0))
                     from pos_notas where status = 'uji' and client_at >= v_from and client_at < v_to),
    'offline', jsonb_build_object(
      'count', (select count(*) from pos_notas where status = 'lunas' and offline
                   and client_at >= v_from and client_at < v_to),
      'mismatch', coalesce((select jsonb_agg(jsonb_build_object('no', no, 'total', total, 'server_total', server_total) order by no)
                              from pos_notas where status = 'lunas' and price_mismatch
                               and client_at >= v_from and client_at < v_to), '[]'::jsonb),
      'held', (select count(*) from pos_notas where status = 'lunas' and held
                  and client_at >= v_from and client_at < v_to),
      'inactive', coalesce((select jsonb_agg(jsonb_build_object('no', n.no, 'total', n.total,
                             'discount', case when n.discount_inactive then d.name end,
                             'method', case when n.method_inactive then m.name end) order by n.no)
                              from pos_notas n join pos_pay_methods m on m.id = n.method_id
                              left join pos_discounts d on d.id = n.discount_id
                             where n.status = 'lunas' and (n.discount_inactive or n.method_inactive)
                               and n.client_at >= v_from and n.client_at < v_to), '[]'::jsonb)),
    'shifts', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', s.id, 'practice', s.practice,
               'cashier', coalesce(st.name, ''), 'opened_at', s.opened_at, 'closed_at', s.closed_at,
               'cash_start', s.cash_start, 'expected', pos_shift_expected(s.id), 'counted', s.cash_counted,
               'received_count', s.received_count,
               -- tutup paksa: tanpa hitungan penutup, selisih = hitungan kasir penerima − seharusnya
               'selisih', case when s.practice then null else coalesce(s.cash_counted, case when s.forced_at is not null then s.received_count end) end
                          - pos_shift_expected(s.id),
               'selisih_terima', s.received_count - s.cash_counted,
               'forced', s.forced_at is not null, 'forced_at', s.forced_at, 'forced_reason', s.forced_reason,
               'forced_by', (select name from kk_staff where user_id = s.forced_by),
               -- ambil/tambah kas pemilik selama shift (masuk hitungan seharusnya) dan setelah tutup toko
               'ambil', coalesce((select sum(amount) from pos_cash_moves c where c.shift_id = s.id and c.kind = 'ambil' and not c.after_close and c.status <> 'ditolak'), 0),
               'tambah', coalesce((select sum(amount) from pos_cash_moves c where c.shift_id = s.id and c.kind = 'tambah' and not c.after_close), 0),
               'ambil_setelah_tutup', coalesce((select sum(amount) from pos_cash_moves c where c.shift_id = s.id and c.kind = 'ambil' and c.after_close and c.status <> 'ditolak'), 0),
               'tambah_setelah_tutup', coalesce((select sum(amount) from pos_cash_moves c where c.shift_id = s.id and c.kind = 'tambah' and c.after_close), 0),
               'start_mismatch', s.received_from is null and exists (
                  select 1 from pos_shifts p where p.id = (
                    -- tutup toko sebelumnya oleh staf yang masih terdaftar (shift user uji yang sudah dihapus diabaikan)
                    select max(p2.id) from pos_shifts p2 where p2.id < s.id and p2.handover = false
                       and exists (select 1 from kk_staff k where k.user_id = p2.cashier))
                   -- modal yang diharapkan = hitungan tutup toko − ambil + tambah kas setelah tutup
                   and s.cash_start <> p.cash_counted + pos__cash_after(p.id))) order by s.opened_at, s.id)
        from pos_shifts s left join kk_staff st on st.user_id = s.cashier
       where s.opened_at >= v_from and s.opened_at < v_to), '[]'::jsonb),
    'cash', (select jsonb_build_object(
               'ambil_total', coalesce(sum(amount) filter (where kind = 'ambil' and status <> 'ditolak'), 0),
               'pengeluaran_kasir', coalesce(sum(amount) filter (where by_cashier and status <> 'ditolak'), 0),
               'pengeluaran_ditolak', count(*) filter (where status = 'ditolak'),
               'tambah_total', coalesce(sum(amount) filter (where kind = 'tambah'), 0),
               'count', count(*), 'moves', pos__cash_moves(v_from, v_to, 1000))
               from pos_cash_moves where at >= v_from and at < v_to),
    'codes', (select jsonb_build_object(
                'issued', count(*),
                'claimed', count(*) filter (where r.claimed_by is not null),
                'expired_unclaimed', count(*) filter (where r.claimed_by is null and r.expires_at < now()))
                from kk_receipts r join pos_notas n on n.id = r.pos_nota_id
               where n.status = 'lunas' and n.client_at >= v_from and n.client_at < v_to),
    -- Klaim dicurigai: member yang dalam 7 hari sudah mengklaim >= 3 nota dari kasir yang sama
    -- (berapa pun cepatnya). Klaim cepat saja (QR dipindai di kasir) wajar, tidak ditandai sendiri;
    -- alasan menyebut jumlahnya dan berapa yang diklaim kurang dari 60 detik setelah nota.
    'suspicious', coalesce((
      select jsonb_agg(jsonb_build_object('no', x.nota, 'reason',
               'Member ini sudah mengklaim ' || x.n || ' nota dari kasir yang sama dalam 7 hari'
               || case when x.cepat > 0 then ' (' || x.cepat || ' di antaranya kurang dari 60 detik setelah nota)'
                       else ' (tidak ada yang kurang dari 60 detik setelah nota)' end)
             order by x.nota)
        from (select r.nota, c.n, c.cepat
                from kk_receipts r join pos_notas n on n.id = r.pos_nota_id
                cross join lateral (
                  select count(*) as n,
                         count(*) filter (where r2.claimed_at - coalesce(n2.received_at, r2.created_at) < interval '60 seconds') as cepat
                    from kk_receipts r2 left join pos_notas n2 on n2.id = r2.pos_nota_id
                   where r2.claimed_by = r.claimed_by and r2.created_by = r.created_by
                     and r2.claimed_at <= r.claimed_at and r2.claimed_at > r.claimed_at - interval '7 days') c
               where n.status = 'lunas' and n.client_at >= v_from and n.client_at < v_to
                 and r.claimed_by is not null and c.n >= 3) x), '[]'::jsonb),
    'storage_mb', (select round(sum((metadata->>'size')::numeric) / 1048576, 2)
                     from storage.objects where bucket_id = 'bukti'),
    -- hitung stok hari ini: jumlah hitungan, nilai rupiah selisih, 5 selisih terbesar
    'stock', pos__stock_summary(v_from, v_to)
  );
end $$;

-- ---------- Laporan rentang tanggal (pemilik) ----------
-- Rentang = tanggal WITA p_from s.d. p_to (keduanya ikut), paling panjang 366 hari. Nota batal tidak dihitung penjualan.
-- days: tiap hari dalam rentang sampai hari ini (hari tanpa penjualan = 0). series: untuk grafik, ember per hari
-- (rentang <= 62 hari), per minggu mulai Senin (<= 200 hari), atau per bulan; ember kosong ikut, dipotong ke rentang.
-- Daftar nota per rentang tanggal WITA (maks 366 hari) untuk diunduh sebagai CSV/Excel. Nota uji tidak ikut.
create or replace function public.pos_export_notas(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_from timestamptz; v_to timestamptz;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_from is null or p_to is null then raise exception 'Pilih tanggal awal dan akhir'; end if;
  if p_to < p_from then raise exception 'Tanggal akhir tidak boleh sebelum tanggal awal'; end if;
  if p_to - p_from + 1 > 366 then raise exception 'Rentang paling panjang 366 hari'; end if;
  v_from := p_from::timestamp at time zone 'Asia/Makassar';
  v_to := (p_to + 1)::timestamp at time zone 'Asia/Makassar';
  return coalesce((select jsonb_agg(jsonb_build_object(
      'no', n.no, 'waktu', to_char(n.client_at at time zone 'Asia/Makassar', 'YYYY-MM-DD HH24:MI'),
      'kasir', coalesce(st.name, ''), 'metode', m.name, 'status', n.status, 'subtotal', n.subtotal,
      'diskon', n.discount_amt, 'total', n.total, 'tunai_campur', n.cash_part, 'offline', n.offline,
      'item', coalesce((select string_agg(l.qty || 'x ' || l.item_name || ' ' || l.variant_name
                                          || case when l.options <> '' then ' (' || l.options || ')' else '' end
                                          || case when l.free then ' (gratis)' else '' end, ', ' order by l.id)
                          from pos_nota_lines l where l.nota_id = n.id), ''))
      order by n.client_at, n.no)
    from pos_notas n join pos_pay_methods m on m.id = n.method_id left join kk_staff st on st.user_id = n.cashier
   where n.status <> 'uji' and n.client_at >= v_from and n.client_at < v_to), '[]'::jsonb);
end $$;

create or replace function public.pos_report_range(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_today date := (now() at time zone 'Asia/Makassar')::date;
  v_from timestamptz; v_to timestamptz; v_n int; v_elapsed int; v_bucket text; v_sales jsonb;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_from is null or p_to is null then raise exception 'Pilih tanggal awal dan akhir'; end if;
  if p_to < p_from then raise exception 'Tanggal akhir tidak boleh sebelum tanggal awal'; end if;
  v_n := p_to - p_from + 1;
  if v_n > 366 then raise exception 'Rentang paling panjang 366 hari'; end if;
  v_from := p_from::timestamp at time zone 'Asia/Makassar';
  v_to := (p_to + 1)::timestamp at time zone 'Asia/Makassar';
  v_elapsed := greatest(least(p_to, v_today) - p_from + 1, 0);
  v_bucket := case when v_n <= 62 then 'day' when v_n <= 200 then 'week' else 'month' end;
  v_sales := pos__sales(v_from, v_to);
  return v_sales || jsonb_build_object(
    'from', p_from, 'to', p_to, 'days_count', v_n, 'days_elapsed', v_elapsed, 'bucket', v_bucket,
    -- PPh final UMKM 0,5% dari omzet (perkiraan; cek aturan & batas omzet bebas pajak terbaru)
    'pajak_umkm', round((v_sales->>'omzet')::numeric * 0.005)::bigint,
    -- laba kasar perkiraan = omzet − HPP bahan (resep × harga bahan sekarang) − pengeluaran kasir yang diakui
    'hpp_total', coalesce((select round(sum(l.qty * h.hpp)) from pos_nota_lines l join pos_notas n on n.id = l.nota_id
        join (select r.variant_id, sum(r.qty * g.cost_per_unit) as hpp from pos_recipes r join pos_ingredients g on g.id = r.ingredient_id
               group by r.variant_id) h on h.variant_id = l.variant_id
       where n.status = 'lunas' and n.client_at >= v_from and n.client_at < v_to), 0)::bigint,
    'pengeluaran', coalesce((select sum(amount) from pos_cash_moves where by_cashier and status <> 'ditolak'
       and at >= v_from and at < v_to), 0)::bigint,
    'notes', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'note', note) order by day) from pos_day_notes
       where day between p_from and p_to), '[]'::jsonb),
    'avg_per_day', case when v_elapsed = 0 then 0 else round((v_sales->>'omzet')::numeric / v_elapsed)::bigint end,
    'days', coalesce((
      select jsonb_agg(jsonb_build_object('day', g.d, 'omzet', coalesce(x.omzet, 0), 'notas', coalesce(x.notas, 0)) order by g.d)
        from (select t::date as d from generate_series(p_from, least(p_to, v_today), interval '1 day') as t) g
        left join (select (client_at at time zone 'Asia/Makassar')::date as d, sum(total)::bigint as omzet, count(*)::int as notas
                     from pos_notas where status = 'lunas' and client_at >= v_from and client_at < v_to group by 1) x
          on x.d = g.d), '[]'::jsonb),
    'best_day', (
      select jsonb_build_object('day', x.d, 'omzet', x.omzet)
        from (select (client_at at time zone 'Asia/Makassar')::date as d, sum(total)::bigint as omzet
                from pos_notas where status = 'lunas' and client_at >= v_from and client_at < v_to
               group by 1 order by 2 desc, 1 limit 1) x),
    'series', (
      select jsonb_agg(jsonb_build_object('label_start', b.s, 'label_end', b.e,
               'omzet', coalesce(x.omzet, 0), 'notas', coalesce(x.notas, 0)) order by b.s)
        from (select greatest(k::date, p_from) as s,
                     least((k + case v_bucket when 'day' then interval '1 day' when 'week' then interval '7 days'
                                     else interval '1 month' end)::date - 1, p_to) as e
                from generate_series(date_trunc(v_bucket, p_from::timestamp),
                                     p_to::timestamp,
                                     case v_bucket when 'day' then interval '1 day' when 'week' then interval '7 days'
                                          else interval '1 month' end) as k) b
        left join lateral (
          select sum(total)::bigint as omzet, count(*)::int as notas from pos_notas
           where status = 'lunas' and client_at >= b.s::timestamp at time zone 'Asia/Makassar'
             and client_at < (b.e + 1)::timestamp at time zone 'Asia/Makassar') x on true),
    'voids', (select jsonb_build_object('count', count(*), 'total', coalesce(sum(total), 0))
                from pos_notas where status = 'batal' and client_at >= v_from and client_at < v_to),
    'pending_voids', (select count(*) from pos_void_requests where decided_at is null),
    'cash', (select jsonb_build_object('shifts', count(*),
                      'total_selisih', coalesce(sum(x.selisih), 0),
                      'shifts_with_selisih', count(*) filter (where x.selisih <> 0))
               from (select case when s.practice then null else coalesce(s.cash_counted, case when s.forced_at is not null then s.received_count end) end
                            - pos_shift_expected(s.id) as selisih from pos_shifts s
                      where s.opened_at >= v_from and s.opened_at < v_to) x)
            || (select jsonb_build_object(
                  'ambil_total', coalesce(sum(amount) filter (where kind = 'ambil' and status <> 'ditolak'), 0),
                  'pengeluaran_kasir', coalesce(sum(amount) filter (where by_cashier and status <> 'ditolak'), 0),
                  'tambah_total', coalesce(sum(amount) filter (where kind = 'tambah'), 0),
                  'moves_count', count(*), 'moves', pos__cash_moves(v_from, v_to, 50))
                  from pos_cash_moves where at >= v_from and at < v_to),
    'offline', (select jsonb_build_object('count', count(*) filter (where offline),
                         'mismatch', count(*) filter (where price_mismatch), 'held', count(*) filter (where held))
                  from pos_notas where status = 'lunas' and client_at >= v_from and client_at < v_to),
    'codes', (select jsonb_build_object('issued', count(*), 'claimed', count(*) filter (where r.claimed_by is not null))
                from kk_receipts r join pos_notas n on n.id = r.pos_nota_id
               where n.status = 'lunas' and n.client_at >= v_from and n.client_at < v_to),
    'stock', pos__stock_summary(v_from, v_to));
end $$;

-- ---------- Stok bahan (pemilik / Claude) ----------
-- Semua fungsi pemilik: kk_owner_mfa() ATAU kunci service (Claude, source 'claude', by_user kosong). Diaudit.

-- Rincian stok per bahan untuk rentang [p_from, p_to). Internal (dipakai laporan stok dan laporan harian/rentang).
-- selisih = jumlah koreksi hasil hitung ('hitung') di rentang; cups = setara berapa cup 14 oz resep versi C.
-- Baris 'hitung' ber-nota_id = penyeimbang void (batal disetujui sesudah hitung stok): ikut kolom batal, bukan selisih.
create or replace function public.pos__stock_rows(p_from timestamptz, p_to timestamptz) returns jsonb
language sql stable security definer set search_path = public as $$
  with c14 as (select name, max(qty) as qty from pos__resep_c() where size = '14' group by name),
  x as (
    select i.id, i.name, i.unit, i.cost_per_unit, i.active, c14.qty as qty14,
           coalesce(sum(m.qty) filter (where m.at < p_from), 0) as start,
           coalesce(sum(m.qty) filter (where m.at >= p_from and m.kind = 'masuk'), 0) as masuk,
           coalesce(sum(m.qty) filter (where m.at >= p_from and m.kind = 'jual'), 0) as jual,
           coalesce(sum(m.qty) filter (where m.at >= p_from and m.kind in ('produksi_masuk', 'produksi_keluar')), 0) as produksi,
           coalesce(sum(m.qty) filter (where m.at >= p_from and (m.kind = 'batal' or (m.kind = 'hitung' and m.nota_id is not null))), 0) as batal,
           coalesce(sum(m.qty) filter (where m.at >= p_from and m.kind = 'koreksi'), 0) as koreksi,
           coalesce(sum(m.qty) filter (where m.at >= p_from and m.kind = 'hitung' and m.nota_id is null), 0) as selisih,
           count(*) filter (where m.at >= p_from and m.kind = 'hitung' and m.nota_id is null) as hitung_n,
           count(*) filter (where m.at >= p_from) as gerak_n
      from pos_ingredients i
      left join pos_stock_moves m on m.ingredient_id = i.id and m.at < p_to
      left join c14 on c14.name = i.name
     group by i.id, i.name, i.unit, i.cost_per_unit, i.active, c14.qty)
  select coalesce(jsonb_agg(jsonb_build_object(
           'ingredient_id', x.id, 'name', x.name, 'unit', x.unit, 'cost_per_unit', x.cost_per_unit,
           'start', x.start, 'masuk', x.masuk, 'jual', x.jual, 'produksi', x.produksi, 'batal', x.batal,
           'koreksi', x.koreksi,
           'expected_end', x.start + x.masuk + x.jual + x.produksi + x.batal + x.koreksi,
           'end', x.start + x.masuk + x.jual + x.produksi + x.batal + x.koreksi + x.selisih,
           'counts', x.hitung_n,
           'last_counted', l.counted, 'last_count_at', l.at,
           'selisih', x.selisih,
           'value', round(x.selisih * x.cost_per_unit)::bigint,
           'cups', case when x.qty14 is null or x.hitung_n = 0 then null else round(x.selisih / x.qty14, 1) end)
         order by x.id), '[]'::jsonb)
    from x
    left join lateral (select m.counted, m.at from pos_stock_moves m
                        where m.ingredient_id = x.id and m.kind = 'hitung' and m.nota_id is null and m.at >= p_from and m.at < p_to
                        order by m.at desc, m.id desc limit 1) l on true
   where x.active or x.gerak_n > 0
$$;
revoke execute on function public.pos__stock_rows(timestamptz, timestamptz) from public, anon, authenticated;

-- Ringkasan stok untuk laporan harian/rentang: jumlah hitung, nilai rupiah selisih, 5 selisih terbesar. Internal.
create or replace function public.pos__stock_summary(p_from timestamptz, p_to timestamptz) returns jsonb
language sql stable security definer set search_path = public as $$
  with r as (select e from jsonb_array_elements(pos__stock_rows(p_from, p_to)) e)
  select jsonb_build_object(
    'counts', (select count(*) from pos_stock_counts where at >= p_from and at < p_to),
    'selisih_value', coalesce((select sum((e->>'value')::bigint) from r), 0),
    -- kekurangan saja (nilai minus), supaya kelebihan satu bahan tidak menutupi kekurangan bahan lain
    'selisih_minus', coalesce((select sum((e->>'value')::bigint) from r where (e->>'value')::bigint < 0), 0),
    'worst', coalesce((select jsonb_agg(w.e order by abs((w.e->>'value')::numeric) desc, abs((w.e->>'selisih')::numeric) desc)
                         from (select jsonb_build_object('name', e->>'name', 'unit', e->>'unit',
                                        'selisih', (e->>'selisih')::numeric, 'value', (e->>'value')::bigint,
                                        'cups', e->'cups') as e
                                 from r where (e->>'selisih')::numeric <> 0
                                order by abs((e->>'value')::numeric) desc, abs((e->>'selisih')::numeric) desc limit 5) w),
                      '[]'::jsonb))
$$;
revoke execute on function public.pos__stock_summary(timestamptz, timestamptz) from public, anon, authenticated;

-- Simpan resep satu ukuran menu (mengganti seluruh resep lama). Internal; pemanggil sudah memeriksa hak.
create or replace function public.pos__recipe_replace(p_variant bigint, p_items jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_old jsonb; v_new jsonb; e record;
begin
  if not exists (select 1 from pos_variants where id = p_variant) then raise exception 'Ukuran menu tidak ada'; end if;
  if jsonb_typeof(coalesce(p_items, '[]'::jsonb)) <> 'array' then raise exception 'Daftar bahan tidak valid'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('ingredient_id', ingredient_id, 'qty', qty) order by ingredient_id), '[]'::jsonb)
    into v_old from pos_recipes where variant_id = p_variant;
  delete from pos_recipes where variant_id = p_variant;
  for e in select (x->>'ingredient_id')::bigint as ing, x->>'qty' as qty from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) x loop
    if e.ing is null or not exists (select 1 from pos_ingredients where id = e.ing) then raise exception 'Bahan tidak ada'; end if;
    if e.qty is null or e.qty !~ '^[0-9]+(\.[0-9]+)?$' or e.qty::numeric <= 0 or e.qty::numeric > 100000 then
      raise exception 'Jumlah bahan resep tidak valid';
    end if;
    if exists (select 1 from pos_recipes where variant_id = p_variant and ingredient_id = e.ing) then
      raise exception 'Bahan yang sama ditulis dua kali';
    end if;
    insert into pos_recipes(variant_id, ingredient_id, qty) values (p_variant, e.ing, e.qty::numeric);
  end loop;
  select coalesce(jsonb_agg(jsonb_build_object('ingredient_id', ingredient_id, 'qty', qty) order by ingredient_id), '[]'::jsonb)
    into v_new from pos_recipes where variant_id = p_variant;
  perform pos__audit('pos_recipes', p_variant::text, 'resep', v_old, v_new);
  return v_new;
end $$;
revoke execute on function public.pos__recipe_replace(bigint, jsonb) from public, anon, authenticated;

-- Hitung stok (kasir atau pemilik): baris 'hitung' dengan selisih = hitungan − stok seharusnya. Internal.
-- p_items: [{ingredient_id, counted}]. Mengembalikan rincian (hanya untuk pemilik; kasir tidak menerimanya).
create or replace function public.pos__stock_count_apply(p_count bigint, p_items jsonb, p_allowed bigint[],
                                                         p_actor text, p_note text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare e record; v_lvl numeric; v_out jsonb := '[]'::jsonb; v_seen bigint[] := '{}';
begin
  for e in select (x->>'ingredient_id')::bigint as ing, x->>'counted' as c from jsonb_array_elements(p_items) x loop
    if e.ing is null or not (e.ing = any (p_allowed)) then raise exception 'Bahan tidak ada di daftar hitung'; end if;
    if e.ing = any (v_seen) then raise exception 'Bahan yang sama ditulis dua kali'; end if;
    if e.c is null or e.c !~ '^[0-9]+(\.[0-9]+)?$' or e.c::numeric > 1000000000 then
      raise exception 'Hitungan stok tidak valid';
    end if;
    v_seen := v_seen || e.ing;
    v_lvl := pos__stock_level(e.ing);
    insert into pos_stock_moves(ingredient_id, kind, qty, counted, count_id, by_user, source, note)
    values (e.ing, 'hitung', e.c::numeric - v_lvl, e.c::numeric, p_count, auth.uid(), p_actor, p_note);
    v_out := v_out || jsonb_build_object('ingredient_id', e.ing, 'expected', v_lvl, 'counted', e.c::numeric,
                                         'selisih', e.c::numeric - v_lvl);
  end loop;
  return v_out;
end $$;
revoke execute on function public.pos__stock_count_apply(bigint, jsonb, bigint[], text, text) from public, anon, authenticated;

-- Sisa stok semua bahan + resep yang sudah diatur (layar Stok pemilik).
create or replace function public.pos_stock_status() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform pos__stock_actor();
  return jsonb_build_object(
    'ingredients', coalesce((select jsonb_agg(jsonb_build_object(
        'id', i.id, 'name', i.name, 'unit', i.unit, 'buy_unit', i.buy_unit, 'buy_qty', i.buy_qty,
        'cost_per_unit', i.cost_per_unit, 'min_qty', i.min_qty, 'active', i.active, 'processed', i.processed,
        'level', pos__stock_level(i.id),
        'low', i.active and i.min_qty > 0 and pos__stock_level(i.id) <= i.min_qty,
        'in_recipe', exists (select 1 from pos_recipes r where r.ingredient_id = i.id),
        'last_count_at', (select max(m.at) from pos_stock_moves m where m.ingredient_id = i.id and m.kind = 'hitung'
                            and m.nota_id is null))
        order by i.active desc, i.id) from pos_ingredients i), '[]'::jsonb),
    'recipes', coalesce((select jsonb_agg(jsonb_build_object('variant_id', r.variant_id, 'items', r.items) order by r.variant_id)
        from (select variant_id, jsonb_agg(jsonb_build_object('ingredient_id', ingredient_id, 'qty', qty) order by ingredient_id) as items
                from pos_recipes group by variant_id) r), '[]'::jsonb),
    'last_counts', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'at', c.at, 'kind', c.kind, 'source', c.source,
                               'by', coalesce(st.name, case when c.source = 'claude' then 'Claude' else '' end)) order by c.at desc)
        from (select * from pos_stock_counts order by at desc, id desc limit 5) c
        left join kk_staff st on st.user_id = c.by_user), '[]'::jsonb),
    'required', pos__stock_required());
end $$;

-- Tambah / ubah bahan. p.id null = baru (name + unit wajib). Kolom yang tak disebut tidak diubah.
create or replace function public.pos_ingredient_save(p jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint; v_old jsonb; v_new jsonb;
begin
  perform pos__stock_actor();
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'Isian bahan tidak valid'; end if;
  if p->>'id' is not null and p->>'id' !~ '^[0-9]+$' then raise exception 'Bahan tidak ada'; end if;
  if p->>'buy_qty' is not null and p->>'buy_qty' !~ '^[0-9]+(\.[0-9]+)?$' then raise exception 'Isi kemasan harus angka'; end if;
  if p->>'cost_per_unit' is not null and p->>'cost_per_unit' !~ '^[0-9]+(\.[0-9]+)?$' then
    raise exception 'Harga per satuan harus angka 0 atau lebih';
  end if;
  if p->>'min_qty' is not null and p->>'min_qty' !~ '^[0-9]+(\.[0-9]+)?$' then
    raise exception 'Batas menipis harus angka 0 atau lebih';
  end if;
  if p->>'active' is not null and p->>'active' not in ('true', 'false') then raise exception 'Pilihan aktif tidak valid'; end if;
  if p->>'processed' is not null and p->>'processed' not in ('true', 'false') then raise exception 'Pilihan olahan tidak valid'; end if;
  if length(coalesce(p->>'name', '')) > 80 or length(coalesce(p->>'buy_unit', '')) > 40 then
    raise exception 'Nama terlalu panjang';
  end if;
  if p->>'unit' is not null and p->>'unit' not in ('g', 'ml', 'pcs', 'porsi') then
    raise exception 'Satuan harus g, ml, pcs, atau porsi';
  end if;
  v_id := nullif(p->>'id', '')::bigint;
  begin
    if v_id is null then
      if coalesce(trim(p->>'name'), '') = '' then raise exception 'Nama bahan wajib diisi'; end if;
      if p->>'unit' is null then raise exception 'Satuan wajib diisi'; end if;
      insert into pos_ingredients(name, unit, buy_unit, buy_qty, cost_per_unit, min_qty, active, processed)
      values (trim(p->>'name'), p->>'unit', coalesce(trim(p->>'buy_unit'), ''), coalesce((p->>'buy_qty')::numeric, 1),
              coalesce((p->>'cost_per_unit')::numeric, 0), coalesce((p->>'min_qty')::numeric, 0),
              coalesce((p->>'active')::boolean, true), coalesce((p->>'processed')::boolean, false))
      returning id into v_id;
    else
      select to_jsonb(i) into v_old from pos_ingredients i where i.id = v_id;
      if v_old is null then raise exception 'Bahan tidak ada'; end if;
      if p->>'unit' is not null and p->>'unit' <> v_old->>'unit'
         and exists (select 1 from pos_stock_moves where ingredient_id = v_id) then
        raise exception 'Satuan tidak bisa diubah setelah ada pergerakan stok';
      end if;
      update pos_ingredients set name = coalesce(nullif(trim(p->>'name'), ''), name), unit = coalesce(p->>'unit', unit),
        buy_unit = coalesce(trim(p->>'buy_unit'), buy_unit), buy_qty = coalesce((p->>'buy_qty')::numeric, buy_qty),
        cost_per_unit = coalesce((p->>'cost_per_unit')::numeric, cost_per_unit),
        min_qty = coalesce((p->>'min_qty')::numeric, min_qty), active = coalesce((p->>'active')::boolean, active),
        processed = coalesce((p->>'processed')::boolean, processed)
       where id = v_id;
    end if;
  exception
    when unique_violation then raise exception 'Nama bahan sudah ada';
    when check_violation then raise exception 'Isian bahan tidak valid (isi kemasan > 0, harga dan batas menipis >= 0)';
  end;
  select to_jsonb(i) into v_new from pos_ingredients i where i.id = v_id;
  perform pos__audit('pos_ingredients', v_id::text, case when v_old is null then 'tambah' else 'ubah' end, v_old, v_new);
  return v_id;
end $$;

-- Ganti resep satu ukuran menu. p_items: [{ingredient_id, qty}] (satuan dasar per porsi); [] = hapus resep.
create or replace function public.pos_recipe_set(p_variant bigint, p_items jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform pos__stock_actor();
  return pos__recipe_replace(p_variant, p_items);
end $$;

-- Isi resep versi C untuk satu ukuran menu. p_size '14' | '22'; p_powder null | 'milo' | 'matcha' | 'houjicha'.
-- Bahan dicari menurut nama; bila ada yang belum ada, ditolak (tambahkan bahannya dulu).
create or replace function public.pos_recipe_template_c(p_variant bigint, p_size text, p_powder text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_powder text := nullif(lower(trim(coalesce(p_powder, ''))), ''); v_missing text; v_items jsonb;
begin
  perform pos__stock_actor();
  if p_size is null or p_size not in ('14', '22') then raise exception 'Ukuran resep harus 14 atau 22'; end if;
  if v_powder is not null and v_powder not in ('milo', 'matcha', 'houjicha') then
    raise exception 'Rasa harus milo, matcha, houjicha, atau kosong';
  end if;
  select string_agg(c.name, ', ' order by c.name) into v_missing
    from pos__resep_c() c where c.size = p_size and (c.powder is null or c.powder = v_powder)
     and not exists (select 1 from pos_ingredients i where i.name = c.name);
  if v_missing is not null then raise exception 'Bahan belum ada: %', v_missing; end if;
  select jsonb_agg(jsonb_build_object('ingredient_id', i.id, 'qty', c.qty) order by i.id) into v_items
    from pos__resep_c() c join pos_ingredients i on i.name = c.name
   where c.size = p_size and (c.powder is null or c.powder = v_powder);
  return pos__recipe_replace(p_variant, v_items);
end $$;

-- Belanja masuk (hanya pemilik/Claude). p_qty dalam SATUAN DASAR bahan (g/ml/pcs/porsi), mis. 2 kaleng SKM = 980.
-- p_cost = uang yang dibayar (rupiah, boleh kosong). Foto nota belanja boleh kosong; satu nota boleh untuk banyak bahan.
create or replace function public.pos_stock_in(p_ingredient bigint, p_qty numeric, p_cost int, p_note text,
                                               p_photo_path text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_actor text := pos__stock_actor(); v_photo text := nullif(trim(coalesce(p_photo_path, '')), '');
  v_id bigint; v_new jsonb;
begin
  if not exists (select 1 from pos_ingredients where id = p_ingredient) then raise exception 'Bahan tidak ada'; end if;
  if p_qty is null or p_qty <= 0 or p_qty > 1000000000 then raise exception 'Jumlah belanja tidak valid'; end if;
  if p_cost is not null and p_cost < 0 then raise exception 'Harga belanja tidak valid'; end if;
  if length(coalesce(p_note, '')) > 200 then raise exception 'Catatan terlalu panjang (maksimal 200 huruf)'; end if;
  if v_photo is not null then
    if not pos__stock_photo_ok(v_photo, v_actor) then raise exception 'Foto bukti tidak ditemukan'; end if;
    if pos__photo_used(v_photo, true) then raise exception 'Foto bukti sudah dipakai'; end if;
  end if;
  insert into pos_stock_moves(ingredient_id, kind, qty, cost, note, photo_path, by_user, source)
  values (p_ingredient, 'masuk', p_qty, p_cost, nullif(trim(coalesce(p_note, '')), ''), v_photo, auth.uid(), v_actor)
  returning id, to_jsonb(pos_stock_moves.*) into v_id, v_new;
  perform pos__audit('pos_stock_moves', v_id::text, 'masuk', null, v_new);
  return jsonb_build_object('id', v_id, 'level', pos__stock_level(p_ingredient));
end $$;

-- Produksi bahan olahan: mis. teh daun + air -> konsentrat.
-- p_inputs: [{ingredient_id, qty}] (qty positif, satuan dasar). Biaya hasil = jumlah harga bahan mentah.
create or replace function public.pos_stock_produce(p_output bigint, p_output_qty numeric, p_inputs jsonb, p_note text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_actor text := pos__stock_actor(); e record; v_cost numeric := 0; v_seen bigint[] := '{}'; v_id bigint;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  if not exists (select 1 from pos_ingredients where id = p_output) then raise exception 'Bahan hasil tidak ada'; end if;
  if p_output_qty is null or p_output_qty <= 0 or p_output_qty > 1000000000 then raise exception 'Jumlah hasil tidak valid'; end if;
  if jsonb_typeof(p_inputs) is distinct from 'array' or jsonb_array_length(p_inputs) = 0 then
    raise exception 'Isi bahan mentah yang dipakai';
  end if;
  if length(coalesce(v_note, '')) > 200 then raise exception 'Catatan terlalu panjang (maksimal 200 huruf)'; end if;
  for e in select (x->>'ingredient_id')::bigint as ing, x->>'qty' as qty from jsonb_array_elements(p_inputs) x loop
    if e.ing is null or not exists (select 1 from pos_ingredients where id = e.ing) then raise exception 'Bahan tidak ada'; end if;
    if e.ing = p_output then raise exception 'Bahan hasil tidak boleh jadi bahan mentahnya sendiri'; end if;
    if e.ing = any (v_seen) then raise exception 'Bahan yang sama ditulis dua kali'; end if;
    if e.qty is null or e.qty !~ '^[0-9]+(\.[0-9]+)?$' or e.qty::numeric <= 0 or e.qty::numeric > 1000000000 then
      raise exception 'Jumlah bahan mentah tidak valid';
    end if;
    v_seen := v_seen || e.ing;
    v_cost := v_cost + e.qty::numeric * (select cost_per_unit from pos_ingredients where id = e.ing);
    insert into pos_stock_moves(ingredient_id, kind, qty, note, by_user, source)
    values (e.ing, 'produksi_keluar', -e.qty::numeric, v_note, auth.uid(), v_actor);
  end loop;
  insert into pos_stock_moves(ingredient_id, kind, qty, cost, note, by_user, source)
  values (p_output, 'produksi_masuk', p_output_qty, round(v_cost), v_note, auth.uid(), v_actor) returning id into v_id;
  -- harga per satuan bahan olahan = harga bahan mentah / hasil (bila bahan mentah berharga)
  if v_cost > 0 then
    update pos_ingredients set cost_per_unit = round(v_cost / p_output_qty, 4) where id = p_output;
  end if;
  perform pos__audit('pos_stock_moves', v_id::text, 'produksi', null,
    jsonb_build_object('output', p_output, 'qty', p_output_qty, 'inputs', p_inputs, 'cost', round(v_cost),
                       'cost_per_unit', (select cost_per_unit from pos_ingredients where id = p_output)));
  return jsonb_build_object('id', v_id, 'level', pos__stock_level(p_output), 'cost', round(v_cost)::bigint);
end $$;

-- Koreksi manual (mis. tumpah, rusak, salah catat). p_delta bertanda (negatif = berkurang). Alasan wajib.
create or replace function public.pos_stock_adjust(p_ingredient bigint, p_delta numeric, p_note text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_actor text := pos__stock_actor(); v_note text := trim(coalesce(p_note, '')); v_id bigint; v_new jsonb;
begin
  if not exists (select 1 from pos_ingredients where id = p_ingredient) then raise exception 'Bahan tidak ada'; end if;
  if p_delta is null or p_delta = 0 or abs(p_delta) > 1000000000 then raise exception 'Jumlah koreksi tidak valid'; end if;
  if length(v_note) < 3 then raise exception 'Tulis alasan (minimal 3 huruf)'; end if;
  if length(v_note) > 200 then raise exception 'Alasan terlalu panjang (maksimal 200 huruf)'; end if;
  insert into pos_stock_moves(ingredient_id, kind, qty, note, by_user, source)
  values (p_ingredient, 'koreksi', p_delta, v_note, auth.uid(), v_actor)
  returning id, to_jsonb(pos_stock_moves.*) into v_id, v_new;
  perform pos__audit('pos_stock_moves', v_id::text, 'koreksi', null, v_new);
  return jsonb_build_object('id', v_id, 'level', pos__stock_level(p_ingredient));
end $$;

-- Hitung stok oleh pemilik/Claude (bahan aktif mana pun, tidak harus semua). Foto rak boleh kosong.
-- Mengembalikan stok seharusnya, hitungan, dan selisih per bahan.
create or replace function public.pos_stock_count_owner(p_items jsonb, p_photo_path text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_actor text := pos__stock_actor(); v_photo text := nullif(trim(coalesce(p_photo_path, '')), '');
  v_count bigint; v_rows jsonb;
begin
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Isi hitungan minimal satu bahan';
  end if;
  if v_photo is not null then
    if not pos__stock_photo_ok(v_photo, v_actor) then raise exception 'Foto bukti tidak ditemukan'; end if;
    if pos__photo_used(v_photo, false) then raise exception 'Foto bukti sudah dipakai'; end if;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_stock', 0));
  insert into pos_stock_counts(shift_id, by_user, photo_path, kind, source)
  values ((select id from pos_shifts where closed_at is null order by id desc limit 1), auth.uid(), v_photo, 'pemilik', v_actor)
  returning id into v_count;
  v_rows := pos__stock_count_apply(v_count, p_items,
    (select coalesce(array_agg(id), '{}') from pos_ingredients where active), v_actor, null);
  perform pos__audit('pos_stock_counts', v_count::text, 'hitung', null, jsonb_build_object('kind', 'pemilik', 'items', v_rows));
  return jsonb_build_object('count_id', v_count, 'items', v_rows);
end $$;

-- Laporan stok rentang tanggal WITA p_from s.d. p_to (keduanya ikut, paling panjang 366 hari).
create or replace function public.pos_stock_report(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_from timestamptz; v_to timestamptz; v_rows jsonb;
begin
  perform pos__stock_actor();
  if p_from is null or p_to is null then raise exception 'Pilih tanggal awal dan akhir'; end if;
  if p_to < p_from then raise exception 'Tanggal akhir tidak boleh sebelum tanggal awal'; end if;
  if p_to - p_from + 1 > 366 then raise exception 'Rentang paling panjang 366 hari'; end if;
  v_from := p_from::timestamp at time zone 'Asia/Makassar';
  v_to := (p_to + 1)::timestamp at time zone 'Asia/Makassar';
  v_rows := pos__stock_rows(v_from, v_to);
  return jsonb_build_object('from', p_from, 'to', p_to, 'rows', v_rows,
    'counts', (select count(*) from pos_stock_counts where at >= v_from and at < v_to),
    'selisih_value', coalesce((select sum((e->>'value')::bigint) from jsonb_array_elements(v_rows) e), 0),
    'selisih_minus', coalesce((select sum((e->>'value')::bigint) from jsonb_array_elements(v_rows) e
                                 where (e->>'value')::bigint < 0), 0));
end $$;

-- ---------- Hitung stok kasir (buta) ----------
-- Daftar bahan yang dihitung saat tutup toko: bahan aktif yang dipakai resep. TANPA angka stok.
create or replace function public.pos_stock_count_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'unit', i.unit) order by i.id)
                     from pos_ingredients i
                    where i.active and exists (select 1 from pos_recipes r where r.ingredient_id = i.id)), '[]'::jsonb);
end $$;

-- Kirim hitung stok tutup toko: shift terbuka kasir, HP disetujui, foto rak wajib, semua bahan di daftar diisi.
-- Selisih dihitung server dan TIDAK dikembalikan ke kasir.
create or replace function public.pos_stock_count_submit(p_items jsonb, p_photo_path text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_photo text := nullif(trim(coalesce(p_photo_path, '')), ''); v_shift pos_shifts; v_count bigint;
  v_list bigint[]; v_rows jsonb;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  select * into v_shift from pos_shifts where cashier = auth.uid() and closed_at is null
   order by opened_at desc, id desc limit 1;
  if v_shift.id is null then raise exception 'Tidak ada shift terbuka'; end if;
  if not pos_device_ok(v_shift.device) then raise exception 'Perangkat belum disetujui pemilik'; end if;
  if v_photo is null then raise exception 'Foto rak wajib'; end if;
  if not pos__photo_ok(v_photo) then raise exception 'Foto bukti tidak ditemukan'; end if;
  if pos__photo_used(v_photo, false) then raise exception 'Foto bukti sudah dipakai'; end if;
  select coalesce(array_agg(i.id), '{}') into v_list from pos_ingredients i
   where i.active and exists (select 1 from pos_recipes r where r.ingredient_id = i.id);
  if cardinality(v_list) = 0 then raise exception 'Belum ada bahan untuk dihitung'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'Isi hitungan semua bahan'; end if;
  if (select count(distinct (x->>'ingredient_id')) from jsonb_array_elements(p_items) x
       where (x->>'ingredient_id')::bigint = any (v_list)) < cardinality(v_list) then
    raise exception 'Isi hitungan semua bahan';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_stock', 0));
  insert into pos_stock_counts(shift_id, by_user, photo_path, kind) values (v_shift.id, auth.uid(), v_photo, 'tutup')
  returning id into v_count;
  v_rows := pos__stock_count_apply(v_count, p_items, v_list, 'app', null);
  perform pos__audit('pos_stock_counts', v_count::text, 'hitung', null,
    jsonb_build_object('kind', 'tutup', 'shift_id', v_shift.id, 'items', v_rows));
  return jsonb_build_object('ok', true, 'count_id', v_count);
end $$;

-- ---------- Hak akses fungsi ----------
-- kolam/setup.sql sudah mencabut + memberi hak fungsi kk_*; di sini hanya fungsi pos_*
-- yang dicabut ulang (supaya hak kk_* tidak ikut terhapus), lalu diberi satu per satu.
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p
           where p.pronamespace = 'public'::regnamespace and p.proname like 'pos\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;
-- Internal, sengaja tidak di-grant (juga dicabut tepat setelah dibuat): pos__audit, pos__device_status, pos_device_ok,
-- pos__photo_ok, pos__nota_out, pos__nota_lock, pos__nota_lines_lock, pos__shift_out, pos_shift_expected, pos__sales,
-- pos__cash_after, pos__cash_target, pos__cash_moves, pos__photo_used, pos__stock_actor, pos__stock_photo_ok,
-- pos__stock_level, pos__stock_required, pos__stock_count_ok, pos__resep_c, pos__stock_rows, pos__stock_summary,
-- pos__recipe_replace, pos__stock_count_apply.
grant execute on function public.pos_device_request(text, text), public.pos_devices_list(),
  public.pos_device_decide(text, boolean), public.pos_catalog(), public.pos_catalog_all(), public.pos_item_save(jsonb),
  public.pos_variant_save(jsonb), public.pos_option_save(jsonb), public.pos_method_save(jsonb), public.pos_discount_save(jsonb),
  public.pos_me(text), public.pos_checkout(jsonb), public.pos_my_notas(),
  public.pos_shift_open(text, int), public.pos_shift_close(int, text, boolean), public.pos_shift_receive(text, int),
  public.pos_shift_force_close(bigint, text), public.pos_shift_forced_ack(bigint), public.pos_test_mode(text, int),
  public.pos_settings_save(jsonb), public.pos_day_note_save(date, text), public.pos_login_log(),
  public.pos_void_request(uuid, text), public.pos_void_pending(), public.pos_void_decide(bigint, boolean),
  public.pos_report(date), public.pos_report_range(date, date), public.pos_export_notas(date, date), public.pos_held_list(), public.pos_hold_release(uuid),
  public.pos_cash_move(text, int, text, text), public.pos_cash_status(),
  public.pos_cash_expense(int, text, text), public.pos_cash_expense_pending(), public.pos_cash_expense_decide(bigint, boolean),
  public.pos_stock_count_list(), public.pos_stock_count_submit(jsonb, text)
  to authenticated;
-- ---------- HPP & untung per menu ----------
-- Per ukuran aktif: HPP = jumlah (resep × harga bahan per satuan); untung = (harga jual − HPP) × porsi terjual
-- (nota lunas, bukan porsi gratis) dalam p_days hari terakhir; saran harga = HPP / 35% (margin 65%), dibulatkan ke
-- atas per Rp1.000. Harga pilihan pesanan tidak dihitung. Pemilik (aal2) atau kunci service.
create or replace function public.pos_menu_margin(p_days int default 30) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_from timestamptz;
begin
  perform pos__stock_actor();
  if p_days is null or p_days < 1 or p_days > 366 then raise exception 'Hari 1 sampai 366'; end if;
  v_from := now() - make_interval(days => p_days);
  return coalesce((select jsonb_agg(x order by (x->>'untung')::numeric desc nulls last, x->>'item', x->>'variant') from (
    select jsonb_build_object('variant_id', v.id, 'item', i.name, 'variant', v.name, 'price', v.price,
      'has_recipe', h.hpp is not null, 'hpp', round(coalesce(h.hpp, 0)),
      'margin_pct', case when v.price > 0 and h.hpp is not null then round((v.price - h.hpp) * 100 / v.price, 1) end,
      'sold', coalesce(j.qty, 0), 'omzet', coalesce(j.omzet, 0),
      'untung', case when h.hpp is not null then round(coalesce(j.omzet, 0) - coalesce(j.qty, 0) * h.hpp) end,
      'saran_harga', case when h.hpp is not null then (ceil(h.hpp / 0.35 / 1000) * 1000)::int end) as x
      from pos_variants v join pos_items i on i.id = v.item_id
      left join (select r.variant_id, sum(r.qty * g.cost_per_unit) as hpp from pos_recipes r
                   join pos_ingredients g on g.id = r.ingredient_id group by r.variant_id) h on h.variant_id = v.id
      left join (select l.variant_id, sum(l.qty) as qty, sum(l.qty * l.price) as omzet
                   from pos_nota_lines l join pos_notas n on n.id = l.nota_id
                  where n.status = 'lunas' and not l.free and n.client_at >= v_from group by l.variant_id) j on j.variant_id = v.id
     where v.active and i.active) t), '[]'::jsonb);
end $$;

-- Foto bukti lebih dari 90 hari (untuk dihapus pemilik supaya ruang Supabase gratis cukup). Maks 1000 per panggilan.
create or replace function public.pos_old_photos() returns jsonb
language plpgsql stable security definer set search_path = public, storage as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return (select jsonb_build_object('count', count(*),
      'mb', round(coalesce(sum((o.metadata->>'size')::numeric), 0) / 1048576, 1),
      'paths', coalesce((select jsonb_agg(x.name) from (select name from storage.objects
                          where bucket_id = 'bukti' and created_at < now() - interval '90 days'
                          order by created_at limit 1000) x), '[]'::jsonb))
    from storage.objects o where o.bucket_id = 'bukti' and o.created_at < now() - interval '90 days');
end $$;
-- di-grant di sini karena dibuat setelah daftar grant utama
revoke execute on function public.pos_old_photos() from public, anon;  -- keamanan: dibuat sesudah revoke massal pos_%
grant execute on function public.pos_old_photos() to authenticated;

-- ---------- Backup ----------
-- Semua baris semua tabel public: kasir, Kolam Koi, keuangan, booth, Cek Barang, game (tanpa file foto, hanya jalurnya) sebagai satu JSON. Pemilik (aal2) lewat aplikasi,
-- atau kunci service (backup mingguan GitHub Actions). Tercatat di pos_audit (tbl 'backup') untuk pengingat.
create or replace function public.pos_backup() returns jsonb
language plpgsql security definer set search_path = public as $$
declare t record; v jsonb := '{}'::jsonb; r jsonb; n int := 0;
begin
  perform pos__stock_actor();  -- pemilik aal2 atau service_role, selain itu 'Khusus pemilik'
  for t in select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' order by c.relname loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x', t.relname) into r;
    v := v || jsonb_build_object(t.relname, r);
    n := n + jsonb_array_length(r);
  end loop;
  perform pos__audit('backup', null, 'backup', null, jsonb_build_object('tables', (select count(*) from jsonb_object_keys(v)), 'rows', n));
  return jsonb_build_object('app', 'Kasir Tjap Dua Koi', 'at', now(), 'rows', n, 'tables', v);
end $$;

-- Menu publik (/menu/): tanpa login. Di-grant setelah pencabutan massal hak fungsi pos_*.
grant execute on function public.pos_public_menu() to anon, authenticated;
-- Fungsi stok pemilik: pemilik (aal2) lewat aplikasi, dan Claude lewat kunci service (service_role).
revoke execute on function public.pos_backup() from public, anon;  -- keamanan: dibuat sesudah revoke massal pos_%
grant execute on function public.pos_backup(), public.pos_menu_margin(int), public.pos_stock_status(), public.pos_ingredient_save(jsonb),
  public.pos_recipe_set(bigint, jsonb), public.pos_recipe_template_c(bigint, text, text),
  public.pos_stock_in(bigint, numeric, int, text, text), public.pos_stock_produce(bigint, numeric, jsonb, text),
  public.pos_stock_adjust(bigint, numeric, text), public.pos_stock_count_owner(jsonb, text),
  public.pos_stock_report(date, date)
  to authenticated, service_role;

-- =====================================================================
-- ---------- Karyawan: absensi, jadwal, gaji per jam, kasbon (Tahap 6) ----------
-- Bagian ini di akhir file: tabel dikunci (RLS, tanpa hak klien) dan fungsi di-grant di sini.
-- =====================================================================
create table if not exists public.pos_attendance(
  id bigserial primary key,
  user_id uuid not null,
  kind text not null check (kind in ('masuk','pulang')),
  at timestamptz not null default now(),
  photo_path text not null unique,
  lat numeric, lng numeric,
  device text
);
create index if not exists pos_attendance_user on public.pos_attendance(user_id, at);
-- Upah per jam per staf (Rp). Tanpa baris = belum diatur.
create table if not exists public.pos_pay_rates(
  user_id uuid primary key,
  hourly int not null check (hourly >= 0),
  updated_at timestamptz not null default now()
);
create table if not exists public.pos_kasbon(
  id bigserial primary key,
  user_id uuid not null,
  amount int not null check (amount > 0),
  reason text not null check (length(trim(reason)) >= 3),
  at timestamptz not null default now(),
  by_user uuid,
  settled_at timestamptz
);
create table if not exists public.pos_schedule(
  id bigserial primary key,
  day date not null,
  user_id uuid not null,
  start_time time not null,
  end_time time not null,
  note text not null default ''
);
create index if not exists pos_schedule_day on public.pos_schedule(day);
-- tabel & sequence baru di bagian ini dikunci sama seperti di atas (RLS, tanpa hak klien)
do $$ declare t text; begin
  foreach t in array array['pos_attendance','pos_pay_rates','pos_kasbon','pos_schedule'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to service_role', t);
  end loop;
  foreach t in array array['pos_attendance_id_seq','pos_kasbon_id_seq','pos_schedule_id_seq'] loop
    execute format('revoke all on sequence public.%I from public, anon, authenticated', t);
    execute format('grant usage, select on sequence public.%I to service_role', t);
  end loop;
end $$;

-- Absen masuk/pulang dengan selfie (wajib) dan lokasi (opsional, dari HP). Masuk dua kali tanpa pulang ditolak.
create or replace function public.pos_attend(p_kind text, p_photo_path text, p_lat numeric, p_lng numeric, p_device text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_photo text := nullif(trim(coalesce(p_photo_path, '')), ''); v_last text; v_id bigint;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if p_kind is null or p_kind not in ('masuk', 'pulang') then raise exception 'Pilih masuk atau pulang'; end if;
  if v_photo is null then raise exception 'Foto selfie wajib'; end if;
  if not pos__photo_ok(v_photo) then raise exception 'Foto bukti tidak ditemukan'; end if;
  if pos__photo_used(v_photo, false) or exists (select 1 from pos_attendance where photo_path = v_photo) then
    raise exception 'Foto bukti sudah dipakai';
  end if;
  if (p_lat is not null and (p_lat < -90 or p_lat > 90)) or (p_lng is not null and (p_lng < -180 or p_lng > 180)) then
    raise exception 'Lokasi tidak valid';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_attend:' || auth.uid()::text, 0));
  select kind into v_last from pos_attendance where user_id = auth.uid() order by at desc, id desc limit 1;
  if p_kind = 'masuk' and v_last = 'masuk' then raise exception 'Sudah absen masuk, absen pulang dulu'; end if;
  if p_kind = 'pulang' and coalesce(v_last, 'pulang') = 'pulang' then raise exception 'Belum absen masuk'; end if;
  insert into pos_attendance(user_id, kind, photo_path, lat, lng, device)
  values (auth.uid(), p_kind, v_photo, p_lat, p_lng, left(p_device, 80)) returning id into v_id;
  return jsonb_build_object('id', v_id, 'kind', p_kind, 'at', now());
end $$;

-- Jam kerja per staf dalam rentang [p_from, p_to): pasangan masuk -> pulang berikutnya (maks 16 jam). Internal.
create or replace function public.pos__work_hours(p_user uuid, p_from timestamptz, p_to timestamptz) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(round(sum(extract(epoch from (p.at - m.at)) / 3600)::numeric, 2), 0)
    from pos_attendance m
    join lateral (select x.at from pos_attendance x where x.user_id = m.user_id and x.at > m.at
                   order by x.at limit 1) p on true
   where m.user_id = p_user and m.kind = 'masuk' and m.at >= p_from and m.at < p_to
     and exists (select 1 from pos_attendance y where y.user_id = m.user_id and y.at = p.at and y.kind = 'pulang')
     and p.at - m.at <= interval '16 hours'
$$;
revoke execute on function public.pos__work_hours(uuid, timestamptz, timestamptz) from public, anon, authenticated;

-- Untuk kasir: status absen, jadwal 7 hari ke depan, jam kerja & kasbon belum lunas sendiri.
create or replace function public.pos_my_work() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_today date := (now() at time zone 'Asia/Makassar')::date;
  v_bulan timestamptz := date_trunc('month', now() at time zone 'Asia/Makassar')::timestamp at time zone 'Asia/Makassar';
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  return jsonb_build_object(
    'last', (select jsonb_build_object('kind', kind, 'at', at) from pos_attendance where user_id = auth.uid() order by at desc, id desc limit 1),
    'schedule', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'start', to_char(start_time, 'HH24:MI'),
        'end', to_char(end_time, 'HH24:MI'), 'note', note) order by day, start_time)
      from pos_schedule where user_id = auth.uid() and day between v_today and v_today + 6), '[]'::jsonb),
    'hours_month', pos__work_hours(auth.uid(), v_bulan, now()),
    'kasbon', coalesce((select sum(amount) from pos_kasbon where user_id = auth.uid() and settled_at is null), 0));
end $$;

-- Pemilik: upah per jam.
create or replace function public.pos_pay_rate_save(p_user uuid, p_hourly int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if not exists (select 1 from kk_staff where user_id = p_user) then raise exception 'Staf tidak ada'; end if;
  if p_hourly is null or p_hourly < 0 or p_hourly > 1000000 then raise exception 'Upah per jam tidak valid'; end if;
  insert into pos_pay_rates(user_id, hourly) values (p_user, p_hourly)
  on conflict (user_id) do update set hourly = excluded.hourly, updated_at = now();
  perform pos__audit('pos_pay_rates', p_user::text, 'upah', null, jsonb_build_object('hourly', p_hourly));
end $$;

-- Pemilik: kasbon baru / tandai lunas (dipotong gaji).
create or replace function public.pos_kasbon_add(p_user uuid, p_amount int, p_reason text) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if not exists (select 1 from kk_staff where user_id = p_user) then raise exception 'Staf tidak ada'; end if;
  if p_amount is null or p_amount <= 0 or p_amount > 100000000 then raise exception 'Jumlah kasbon tidak valid'; end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'Tulis alasan (minimal 3 huruf)'; end if;
  insert into pos_kasbon(user_id, amount, reason, by_user) values (p_user, p_amount, left(trim(p_reason), 200), auth.uid())
  returning id into v_id;
  perform pos__audit('pos_kasbon', v_id::text, 'kasbon', null, jsonb_build_object('user', p_user, 'amount', p_amount));
  return v_id;
end $$;

create or replace function public.pos_kasbon_settle(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  update pos_kasbon set settled_at = now() where id = p_id and settled_at is null;
  if not found then raise exception 'Kasbon tidak ada atau sudah lunas'; end if;
  perform pos__audit('pos_kasbon', p_id::text, 'lunas', null, null);
end $$;

-- Pemilik: jadwal. p_start null = hapus jadwal staf itu di hari itu.
create or replace function public.pos_schedule_save(p_day date, p_user uuid, p_start time, p_end time, p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_day is null or p_user is null then raise exception 'Pilih hari dan staf'; end if;
  if not exists (select 1 from kk_staff where user_id = p_user) then raise exception 'Staf tidak ada'; end if;
  delete from pos_schedule where day = p_day and user_id = p_user;
  if p_start is not null then
    if p_end is null then raise exception 'Isi jam selesai'; end if;
    insert into pos_schedule(day, user_id, start_time, end_time, note) values (p_day, p_user, p_start, p_end, left(coalesce(p_note, ''), 100));
  end if;
  perform pos__audit('pos_schedule', p_day::text, 'jadwal', null,
    jsonb_build_object('user', p_user, 'start', p_start, 'end', p_end));
end $$;

-- Pemilik: rekap karyawan untuk rentang tanggal WITA (maks 62 hari): jam kerja, upah, kasbon belum lunas, gaji bersih,
-- absen terakhir, jadwal 7 hari, dan daftar kasbon belum lunas.
create or replace function public.pos_payroll(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_from timestamptz; v_to timestamptz; v_today date := (now() at time zone 'Asia/Makassar')::date;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_from is null or p_to is null or p_to < p_from then raise exception 'Rentang tanggal tidak valid'; end if;
  if p_to - p_from + 1 > 62 then raise exception 'Rentang paling panjang 62 hari'; end if;
  v_from := p_from::timestamp at time zone 'Asia/Makassar';
  v_to := (p_to + 1)::timestamp at time zone 'Asia/Makassar';
  return jsonb_build_object('from', p_from, 'to', p_to, 'staff', coalesce((select jsonb_agg(x order by x->>'name') from (
    select jsonb_build_object('user_id', st.user_id, 'name', coalesce(st.name, ''), 'role', st.role,
      'hourly', r.hourly, 'hours', h.hours, 'gross', round(h.hours * coalesce(r.hourly, 0)),
      -- kasbon tidak lagi memotong gaji (fitur kasbon disembunyikan atas permintaan pemilik; data lama tetap ada)
      'kasbon', k.total, 'net', round(h.hours * coalesce(r.hourly, 0)),
      'last', (select jsonb_build_object('kind', a.kind, 'at', a.at) from pos_attendance a where a.user_id = st.user_id
                order by a.at desc, a.id desc limit 1),
      'schedule', coalesce((select jsonb_agg(jsonb_build_object('day', s.day, 'start', to_char(s.start_time, 'HH24:MI'),
          'end', to_char(s.end_time, 'HH24:MI')) order by s.day) from pos_schedule s
          where s.user_id = st.user_id and s.day between v_today and v_today + 6), '[]'::jsonb),
      'kasbon_list', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'amount', b.amount, 'reason', b.reason, 'at', b.at) order by b.at)
          from pos_kasbon b where b.user_id = st.user_id and b.settled_at is null), '[]'::jsonb)) as x
      from kk_staff st
      left join pos_pay_rates r on r.user_id = st.user_id
      cross join lateral (select pos__work_hours(st.user_id, v_from, v_to) as hours) h
      cross join lateral (select coalesce(sum(amount), 0)::bigint as total from pos_kasbon b
                           where b.user_id = st.user_id and b.settled_at is null) k) t), '[]'::jsonb));
end $$;

do $$ declare f text; begin
  foreach f in array array['public.pos_attend(text, text, numeric, numeric, text)', 'public.pos_my_work()',
    'public.pos_pay_rate_save(uuid, int)', 'public.pos_kasbon_add(uuid, int, text)', 'public.pos_kasbon_settle(bigint)',
    'public.pos_schedule_save(date, uuid, time, time, text)', 'public.pos_payroll(date, date)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- =====================================================================
-- ---------- Antrean pesanan (Tahap 7): layar pembuat minuman di HP karyawan ----------
-- =====================================================================
-- Nama di gelas (opsional, maks 30 huruf), diisi kasir saat bayar.
alter table public.pos_notas add column if not exists customer_name text not null default '';
-- Keadaan pesanan di antrean: tanpa baris = sedang dibuat; 'siap' = tinggal dipanggil; 'diambil' = selesai.
create table if not exists public.pos_order_states(
  nota_id uuid primary key references public.pos_notas(id),
  state text not null check (state in ('siap','diambil')),
  at timestamptz not null default now(),
  by_user uuid
);
alter table public.pos_order_states enable row level security;
revoke all on table public.pos_order_states from public, anon, authenticated;
grant select, insert, update, delete on table public.pos_order_states to service_role;

-- Antrean: nota lunas/uji 4 jam terakhir yang belum diambil, terlama dulu. Untuk semua staf (tanpa perlu shift).
create or replace function public.pos_queue() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'no', n.no, 'name', n.customer_name, 'at', n.client_at,
      'test', n.status = 'uji', 'state', coalesce(o.state, 'antre'), 'state_at', o.at,
      'lines', (select jsonb_agg(jsonb_build_object('qty', l.qty, 'item', l.item_name, 'variant', l.variant_name,
                  'options', l.options, 'note', l.note,
                  -- takaran resep per porsi (standar; mencegah takaran dikurangi diam-diam)
                  'recipe', (select jsonb_agg(jsonb_build_object('name', g.name, 'qty', round(r.qty, 1), 'unit', g.unit) order by g.name)
                               from pos_recipes r join pos_ingredients g on g.id = r.ingredient_id
                              where r.variant_id = l.variant_id and g.unit <> 'pcs' and g.unit <> 'porsi'))
                  order by l.id) from pos_nota_lines l where l.nota_id = n.id))
      order by n.client_at, n.no)
    from pos_notas n left join pos_order_states o on o.nota_id = n.id
   where n.status in ('lunas', 'uji') and n.client_at >= now() - interval '4 hours'
     and coalesce(o.state, 'antre') <> 'diambil'), '[]'::jsonb);
end $$;

-- Ubah keadaan pesanan: 'antre' (kembalikan), 'siap', 'diambil'.
create or replace function public.pos_queue_mark(p_nota uuid, p_state text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if p_state is null or p_state not in ('antre', 'siap', 'diambil') then raise exception 'Keadaan pesanan tidak valid'; end if;
  if not exists (select 1 from pos_notas where id = p_nota and status in ('lunas', 'uji')) then raise exception 'Pesanan tidak ada'; end if;
  if p_state = 'antre' then delete from pos_order_states where nota_id = p_nota;
  else insert into pos_order_states(nota_id, state, by_user) values (p_nota, p_state, auth.uid())
       on conflict (nota_id) do update set state = excluded.state, at = now(), by_user = excluded.by_user;
  end if;
end $$;

do $$ declare f text; begin
  foreach f in array array['public.pos_queue()', 'public.pos_queue_mark(uuid, text)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- =====================================================================
-- ---------- Hitung stok mendadak (Tahap 7): pemilik minta, kasir hitung buta + foto dalam batas waktu ----------
-- Hasil hanya dicatat (tidak mengoreksi stok), supaya pemilik melihat selisih saat itu juga.
-- =====================================================================
create table if not exists public.pos_spot_checks(
  id bigserial primary key,
  requested_at timestamptz not null default now(),
  requested_by uuid,
  ingredient_ids bigint[] not null,
  due_at timestamptz not null,
  done_at timestamptz,
  done_by uuid,
  photo_path text unique,
  results jsonb
);
alter table public.pos_spot_checks enable row level security;
revoke all on table public.pos_spot_checks from public, anon, authenticated;
grant select, insert, update, delete on table public.pos_spot_checks to service_role;
revoke all on sequence public.pos_spot_checks_id_seq from public, anon, authenticated;
grant usage, select on sequence public.pos_spot_checks_id_seq to service_role;

-- Pemilik: minta hitung. p_ingredients null/kosong = 3 bahan acak yang dipakai resep. Batas 1-30 menit.
create or replace function public.pos_spot_request(p_ingredients bigint[], p_minutes int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_ids bigint[]; v_id bigint; v_min int := coalesce(p_minutes, 5);
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if v_min < 1 or v_min > 30 then raise exception 'Batas waktu 1 sampai 30 menit'; end if;
  if exists (select 1 from pos_spot_checks where done_at is null and due_at > now() - interval '1 hour') then
    raise exception 'Masih ada permintaan hitung yang belum dijawab';
  end if;
  if coalesce(cardinality(p_ingredients), 0) = 0 then
    select array_agg(id) into v_ids from (select i.id from pos_ingredients i where i.active
      and exists (select 1 from pos_recipes r where r.ingredient_id = i.id) order by random() limit 3) x;
  else
    if cardinality(p_ingredients) > 10 then raise exception 'Maksimal 10 bahan'; end if;
    select array_agg(id) into v_ids from pos_ingredients where id = any(p_ingredients) and active;
  end if;
  if coalesce(cardinality(v_ids), 0) = 0 then raise exception 'Belum ada bahan untuk dihitung (isi resep dulu)'; end if;
  insert into pos_spot_checks(requested_by, ingredient_ids, due_at)
  values (auth.uid(), v_ids, now() + make_interval(mins => v_min)) returning id into v_id;
  perform pos__audit('pos_spot_checks', v_id::text, 'minta', null, jsonb_build_object('ingredients', v_ids, 'minutes', v_min));
  return jsonb_build_object('id', v_id, 'due_at', now() + make_interval(mins => v_min),
    'names', (select jsonb_agg(name order by name) from pos_ingredients where id = any(v_ids)));
end $$;

-- Permintaan yang sedang menunggu (untuk HP kasir yang memegang shift terbuka). Tanpa angka stok (hitungan buta).
create or replace function public.pos_spot_pending() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  return (select jsonb_build_object('id', c.id, 'due_at', c.due_at, 'requested_at', c.requested_at,
      'items', (select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'unit', i.unit) order by i.name)
                  from pos_ingredients i where i.id = any(c.ingredient_ids)))
    from pos_spot_checks c where c.done_at is null and c.requested_at > now() - interval '1 hour'
   order by c.id desc limit 1);
end $$;

-- Kasir: kirim hitungan + foto rak. Selisih dihitung server (tidak dikembalikan ke kasir).
create or replace function public.pos_spot_submit(p_id bigint, p_items jsonb, p_photo_path text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c pos_spot_checks; v_photo text := nullif(trim(coalesce(p_photo_path, '')), ''); v_res jsonb;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  select * into c from pos_spot_checks where id = p_id for update;
  if c.id is null then raise exception 'Permintaan hitung tidak ada'; end if;
  if c.done_at is not null then raise exception 'Sudah dihitung'; end if;
  if v_photo is null then raise exception 'Foto rak wajib'; end if;
  if not pos__photo_ok(v_photo) then raise exception 'Foto bukti tidak ditemukan'; end if;
  if pos__photo_used(v_photo, false) or exists (select 1 from pos_spot_checks where photo_path = v_photo) then
    raise exception 'Foto bukti sudah dipakai';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'Isian hitung tidak valid'; end if;
  if exists (select 1 from unnest(c.ingredient_ids) g(id) where not exists (
       select 1 from jsonb_array_elements(p_items) x where (x->>'ingredient_id') = g.id::text
          and coalesce(x->>'counted', '') ~ '^[0-9]+(\.[0-9]+)?$')) then
    raise exception 'Isi hitungan semua bahan (angka 0 atau lebih)';
  end if;
  select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'unit', i.unit, 'counted', (x->>'counted')::numeric,
      'expected', round(pos__stock_level(i.id), 2), 'selisih', round((x->>'counted')::numeric - pos__stock_level(i.id), 2),
      'value', round(((x->>'counted')::numeric - pos__stock_level(i.id)) * i.cost_per_unit)) order by i.name)
    into v_res
    from pos_ingredients i join jsonb_array_elements(p_items) x on (x->>'ingredient_id') = i.id::text
   where i.id = any(c.ingredient_ids);
  update pos_spot_checks set done_at = now(), done_by = auth.uid(), photo_path = v_photo, results = v_res where id = p_id;
  perform pos__audit('pos_spot_checks', p_id::text, 'hitung', null, jsonb_build_object('late', now() > c.due_at));
  return jsonb_build_object('ok', true, 'late', now() > c.due_at);
end $$;

-- Pemilik: permintaan hitung 7 hari terakhir dengan hasil, siapa, terlambat atau tidak.
create or replace function public.pos_spot_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'requested_at', c.requested_at, 'due_at', c.due_at,
      'done_at', c.done_at, 'by', coalesce(st.name, ''), 'late', coalesce(c.done_at, now()) > c.due_at,
      'photo_path', c.photo_path, 'results', c.results,
      'names', (select jsonb_agg(name order by name) from pos_ingredients where id = any(c.ingredient_ids))) order by c.id desc)
    from pos_spot_checks c left join kk_staff st on st.user_id = c.done_by
   where c.requested_at > now() - interval '7 days'), '[]'::jsonb);
end $$;

do $$ declare f text; begin
  foreach f in array array['public.pos_spot_request(bigint[], int)', 'public.pos_spot_pending()',
    'public.pos_spot_submit(bigint, jsonb, text)', 'public.pos_spot_list()'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- =====================================================================
-- ---------- Tahap 8: jejak keranjang, waktu buat, jeda tanpa nota, jam buka ----------
-- =====================================================================
-- Item dihapus / dikurangi / keranjang dikosongkan sebelum Lunas (tanda pesanan dibuat tapi tidak dibayar).
create table if not exists public.pos_cart_events(
  id bigserial primary key,
  user_id uuid not null,
  device text,
  kind text not null check (kind in ('hapus','kurang','kosong')),
  item text not null default '',
  qty int not null default 1 check (qty > 0),
  amount int not null default 0 check (amount >= 0),
  at timestamptz not null default now()
);
create index if not exists pos_cart_events_at on public.pos_cart_events(at);
alter table public.pos_cart_events enable row level security;
revoke all on table public.pos_cart_events from public, anon, authenticated;
grant select, insert, update, delete on table public.pos_cart_events to service_role;
revoke all on sequence public.pos_cart_events_id_seq from public, anon, authenticated;
grant usage, select on sequence public.pos_cart_events_id_seq to service_role;
-- Jam buka toko (WITA). null = tidak diperiksa. Nota di luar jam ini ditandai di laporan.
alter table public.pos_settings add column if not exists open_from int check (open_from between 0 and 23);
alter table public.pos_settings add column if not exists open_to int check (open_to between 0 and 23);

create or replace function public.pos_cart_event(p_kind text, p_item text, p_qty int, p_amount int, p_device text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if p_kind is null or p_kind not in ('hapus', 'kurang', 'kosong') then raise exception 'Jenis tidak valid'; end if;
  -- batas wajar supaya tabel tidak dibanjiri
  if (select count(*) from pos_cart_events where user_id = auth.uid() and at > now() - interval '1 minute') >= 60 then return; end if;
  insert into pos_cart_events(user_id, device, kind, item, qty, amount)
  values (auth.uid(), left(p_device, 80), p_kind, left(coalesce(p_item, ''), 80), greatest(coalesce(p_qty, 1), 1),
          least(greatest(coalesce(p_amount, 0), 0), 100000000));
end $$;

-- Ringkasan Tahap 8 untuk laporan harian (hari WITA p_day). Internal, dipanggil pos_report_extra.
create or replace function public.pos_report_extra(p_day date default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d date := coalesce(p_day, (now() at time zone 'Asia/Makassar')::date);
  v_from timestamptz := d::timestamp at time zone 'Asia/Makassar'; v_to timestamptz := (d + 1)::timestamp at time zone 'Asia/Makassar';
  s pos_settings;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  select * into s from pos_settings where id = 1;
  return jsonb_build_object(
    -- keranjang: per kasir, jumlah kejadian & nilai rupiah item yang dihapus/dikurangi/dikosongkan
    'cart', coalesce((select jsonb_agg(jsonb_build_object('cashier', x.name, 'count', x.n, 'amount', x.amt) order by x.amt desc)
      from (select coalesce(st.name, '') as name, count(*) as n, sum(e.amount) as amt from pos_cart_events e
              left join kk_staff st on st.user_id = e.user_id where e.at >= v_from and e.at < v_to
             group by coalesce(st.name, '')) x), '[]'::jsonb),
    -- rata-rata menit dari Lunas sampai SIAP (pesanan yang ditandai di tab Antrean)
    'prep_avg_min', (select round(avg(extract(epoch from (o.at - n.client_at)) / 60)::numeric, 1)
      from pos_order_states o join pos_notas n on n.id = o.nota_id
     where n.client_at >= v_from and n.client_at < v_to and o.at > n.client_at and o.at - n.client_at < interval '2 hours'),
    -- jeda > 60 menit tanpa nota di antara dua nota pada shift yang sama
    'gaps', coalesce((select jsonb_agg(jsonb_build_object('from', g.prev_at, 'to', g.at, 'min', round(extract(epoch from (g.at - g.prev_at)) / 60))
                       order by g.at)
      from (select n.client_at as at, lag(n.client_at) over (partition by n.shift_id order by n.client_at) as prev_at
              from pos_notas n where n.status = 'lunas' and n.client_at >= v_from and n.client_at < v_to) g
     where g.prev_at is not null and g.at - g.prev_at > interval '60 minutes'), '[]'::jsonb),
    -- nota di luar jam buka (bila jam buka diatur)
    'outside_hours', case when s.open_from is null or s.open_to is null then null else (select count(*) from pos_notas n
       where n.status = 'lunas' and n.client_at >= v_from and n.client_at < v_to
         and not pos__disc_hour_ok(s.open_from, s.open_to, n.client_at)) end,
    'open_from', s.open_from, 'open_to', s.open_to,
    -- satu akun masuk dari lebih dari satu HP di hari itu (sandi dipinjamkan?)
    'multi_device', coalesce((select jsonb_agg(jsonb_build_object('name', x.name, 'devices', x.n)) from (
        select coalesce(st.name, '') as name, count(distinct a.row_id) as n from pos_audit a left join kk_staff st on st.user_id = a.by_user
         where a.tbl = 'masuk' and a.at >= v_from and a.at < v_to group by coalesce(st.name, '') having count(distinct a.row_id) > 1) x), '[]'::jsonb),
    -- diskon & voucher per kasir hari itu
    'disc_by_cashier', coalesce((select jsonb_agg(jsonb_build_object('cashier', x.name, 'count', x.n, 'amount', x.amt) order by x.amt desc) from (
        select coalesce(st.name, '') as name, count(*) as n, sum(n.discount_amt + coalesce((select sum(l.price) from pos_nota_lines l
                 where l.nota_id = n.id and l.free), 0)) as amt
          from pos_notas n left join kk_staff st on st.user_id = n.cashier
         where n.status = 'lunas' and n.client_at >= v_from and n.client_at < v_to and (n.discount_amt > 0 or n.voucher_code is not null)
         group by coalesce(st.name, '')) x), '[]'::jsonb));
end $$;

do $$ declare f text; begin
  foreach f in array array['public.pos_cart_event(text, text, int, int, text)', 'public.pos_report_extra(date)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- =====================================================================
-- ---------- Tahap 10: foto mendadak, mode libur, kedaluwarsa bahan ----------
-- =====================================================================
-- Mode libur: toko tidak bisa dibuka (buka shift ditolak) sampai tanggal ini (WITA). null = buka normal.
alter table public.pos_settings add column if not exists closed_until date;
-- Tanggal kedaluwarsa stok bahan yang sedang dipakai (diisi pemilik/Claude saat belanja).
alter table public.pos_ingredients add column if not exists expires_on date;

-- Pemilik: minta foto laci & caravan sekarang (tanpa hitung bahan). Memakai antrean permintaan hitung mendadak.
create or replace function public.pos_photo_request(p_minutes int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id bigint; v_min int := coalesce(p_minutes, 3);
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if v_min < 1 or v_min > 30 then raise exception 'Batas waktu 1 sampai 30 menit'; end if;
  if exists (select 1 from pos_spot_checks where done_at is null and due_at > now() - interval '1 hour') then
    raise exception 'Masih ada permintaan yang belum dijawab';
  end if;
  insert into pos_spot_checks(requested_by, ingredient_ids, due_at)
  values (auth.uid(), '{}', now() + make_interval(mins => v_min)) returning id into v_id;
  perform pos__audit('pos_spot_checks', v_id::text, 'minta_foto', null, jsonb_build_object('minutes', v_min));
  return jsonb_build_object('id', v_id, 'due_at', now() + make_interval(mins => v_min));
end $$;

-- Pemilik/Claude: tanggal kedaluwarsa stok bahan (null = hapus).
create or replace function public.pos_expiry_set(p_ingredient bigint, p_date date) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform pos__stock_actor();
  update pos_ingredients set expires_on = p_date where id = p_ingredient;
  if not found then raise exception 'Bahan tidak ada'; end if;
  perform pos__audit('pos_ingredients', p_ingredient::text, 'kedaluwarsa', null, jsonb_build_object('expires_on', p_date));
end $$;

-- Laporan pemilik: bahan kedaluwarsa <= 3 hari lagi (masih ada stok) + daftar bahan aktif untuk diisi tanggalnya.
create or replace function public.pos_expiry_status() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_today date := (now() at time zone 'Asia/Makassar')::date;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return jsonb_build_object(
    'soon', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'expires_on', i.expires_on,
        'days', i.expires_on - v_today, 'level', round(pos__stock_level(i.id), 1), 'unit', i.unit) order by i.expires_on)
      from pos_ingredients i where i.active and i.expires_on is not null and i.expires_on <= v_today + 3
       and pos__stock_level(i.id) > 0), '[]'::jsonb),
    'ingredients', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'expires_on', i.expires_on,
        'supplier', to_jsonb(i)->>'supplier_name', 'supplier_wa', to_jsonb(i)->>'supplier_wa') order by i.name)
      from pos_ingredients i where i.active), '[]'::jsonb),
    'closed_until', (select closed_until from pos_settings where id = 1));
end $$;

-- Pemilik: mode libur sampai tanggal (null = buka lagi).
create or replace function public.pos_holiday_set(p_until date) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  update pos_settings set closed_until = p_until where id = 1;
  perform pos__audit('pos_settings', '1', 'libur', null, jsonb_build_object('closed_until', p_until));
end $$;

do $$ declare f text; begin
  foreach f in array array['public.pos_photo_request(int)', 'public.pos_expiry_status()', 'public.pos_holiday_set(date)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  execute 'revoke execute on function public.pos_expiry_set(bigint, date) from public, anon';
  execute 'grant execute on function public.pos_expiry_set(bigint, date) to authenticated, service_role';
end $$;

-- =====================================================================
-- ---------- Tahap 11: pesan dari meja (QR), lokasi caravan untuk absen, rapor mingguan ----------
-- =====================================================================
-- Pesanan online: pelanggan (tanpa login) memilih menu di /menu/, kasir memuat ke keranjang & menerima bayaran.
-- Bukan nota: harga & stok tetap dihitung saat kasir menekan Lunas. Kedaluwarsa 2 jam.
create table if not exists public.pos_preorders(
  id bigserial primary key,
  code text not null,
  name text not null default '',
  table_no text not null default '',
  lines jsonb not null,
  created_at timestamptz not null default now(),
  taken_at timestamptz,
  taken_by uuid
);
create index if not exists pos_preorders_at on public.pos_preorders(created_at);
alter table public.pos_preorders enable row level security;
revoke all on table public.pos_preorders from public, anon, authenticated;
grant select, insert, update, delete on table public.pos_preorders to service_role;
revoke all on sequence public.pos_preorders_id_seq from public, anon, authenticated;
grant usage, select on sequence public.pos_preorders_id_seq to service_role;
-- Lokasi caravan (diisi pemilik di caravan) & radius absen (meter).
alter table public.pos_settings add column if not exists site_lat numeric;
alter table public.pos_settings add column if not exists site_lng numeric;
alter table public.pos_settings add column if not exists site_radius int not null default 200;
-- Absen jauh dari caravan: ditandai (tidak ditolak, supaya HP tanpa GPS tetap bisa absen).
alter table public.pos_attendance add column if not exists far boolean;

-- Pesanan online (Tahap 17): atas NAMA (table_no tidak dipakai lagi), WAJIB bayar QRIS statis toko dulu.
-- Alur: dibuat (menunggu bayar, 15 menit) -> pelanggan ketuk "Saya sudah bayar" (menunggu dicek, 2 jam)
-- -> kasir cocokkan uang masuk lalu Terima (dimuat ke keranjang, metode QRIS, foto bukti) atau Tolak (alasan).
-- Batas per HP (token acak localStorage) & per IP (hash sha256, bukan IP mentah), idempoten per kirim (client_id).
alter table public.pos_preorders add column if not exists device text;
alter table public.pos_preorders add column if not exists client_id uuid;
alter table public.pos_preorders add column if not exists rejected_at timestamptz;
alter table public.pos_preorders add column if not exists rejected_by uuid;
alter table public.pos_preorders add column if not exists reject_reason text;
alter table public.pos_preorders add column if not exists est_total int;
alter table public.pos_preorders add column if not exists paid_claimed_at timestamptz;
alter table public.pos_preorders add column if not exists ip_hash text;
-- nota (pos_notas.id) pertama yang melunasi pesanan ini (diisi pos_checkout bila payload membawa preorder_id)
alter table public.pos_preorders add column if not exists nota_id uuid;
-- sisa versi awal cabang ini (pilihan bayar kasir/qris), tidak dipakai lagi
alter table public.pos_preorders drop column if exists pay_pref;
create unique index if not exists pos_preorders_client on public.pos_preorders(client_id) where client_id is not null;
create index if not exists pos_preorders_device on public.pos_preorders(device, created_at);
create index if not exists pos_preorders_ip on public.pos_preorders(ip_hash, created_at);
create index if not exists pos_preorders_code on public.pos_preorders(code, id);

-- Pesanan masih "hidup": belum diterima/ditolak, dan (belum ditandai bayar < 15 menit sejak dibuat
-- atau sudah ditandai bayar < 2 jam sejak ditandai). Internal.
create or replace function public.pos__po_hidup(p public.pos_preorders) returns boolean
language sql stable set search_path = public as $$
  select p.taken_at is null and p.rejected_at is null
     and case when p.paid_claimed_at is null then p.created_at > now() - interval '15 minutes'
              else p.paid_claimed_at > now() - interval '2 hours' end
$$;
revoke execute on function public.pos__po_hidup(public.pos_preorders) from public, anon, authenticated;

-- Menu publik versi pesan: ukuran dengan id, tanda habis (aturan sama dengan kasir), pilihan (bila menu memakainya).
create or replace function public.pos_public_order_menu() returns jsonb
language sql stable security definer set search_path = public as $$
  with so as (select pos__sold_out() as ids),
       op as (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'grp', o.grp, 'name', o.name, 'price', o.price,
                'single', o.single) order by o.sort, o.id), '[]'::jsonb) as j from pos_options o where o.active)
  select coalesce(jsonb_agg(jsonb_build_object('name', i.name, 'category', i.category,
      'options', case when i.has_options then op.j else '[]'::jsonb end,
      'variants', (select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'price', x.price,
                     'sold_out', x.id = any(so.ids)) order by x.price, x.id)
                     from pos_variants x where x.item_id = i.id and x.active)) order by i.sort, i.id), '[]'::jsonb)
    from pos_items i cross join so cross join op
   where i.active and exists (select 1 from pos_variants x where x.item_id = i.id and x.active)
$$;

-- Pelanggan membuat pesanan online (tanpa login). Nama 2-30 huruf wajib. Maks 10 baris, 1-20 per baris, total 20.
-- Catatan dari pelanggan diabaikan (catatan hanya dari kasir). p_table diabaikan.
-- Batas: per HP 3 hidup & 6/jam; per IP (header cf-connecting-ip) 5 belum bayar & 6 gagal/jam;
-- seluruh toko 60 / 10 menit (tidak termasuk yang ditolak). p_client_id sama (kirim ulang) = kode yang sama.
drop function if exists public.pos_preorder_create(jsonb, text, text);
create or replace function public.pos_preorder_create(p_lines jsonb, p_name text, p_table text default null,
    p_device text default null, p_client_id text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_alfa constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_dev text := coalesce(p_device, ''); v_cid uuid; v_code text; v_name text; v_lines jsonb := '[]';
  e jsonb; v_vid bigint; v_qty int; v_total int := 0; v_ids bigint[]; v_has boolean; v_label text;
  v_price int; v_rp int := 0; v_sold bigint[]; b bytea; k int; n int; v_h json; v_ip text; v_iph text;
begin
  if v_dev !~ '^[A-Za-z0-9_-]{16,64}$'
     or coalesce(p_client_id, '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'Halaman perlu dimuat ulang';
  end if;
  v_cid := p_client_id::uuid;
  select code, est_total into v_code, v_price from pos_preorders where client_id = v_cid;
  if found then return jsonb_build_object('code', v_code, 'total', v_price); end if;

  -- Validasi dulu (tanpa kunci). Nama: buang karakter format/bidi/lebar-nol, kontrol jadi spasi, rapikan spasi.
  v_name := regexp_replace(coalesce(p_name, ''),
    '[­؀-؅؜۝܏᠎​-‏‪-‮⁠-⁤⁦-⁯﻿￹-￻\U000E0001-\U000E007F]', '', 'g');
  v_name := regexp_replace(trim(regexp_replace(v_name, '[[:cntrl:]]', ' ', 'g')), '\s+', ' ', 'g');
  if char_length(v_name) < 2 or char_length(v_name) > 30 then raise exception 'Isi nama 2 sampai 30 huruf'; end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) = 0 or jsonb_array_length(p_lines) > 10 then
    raise exception 'Pilih 1 sampai 10 menu';
  end if;
  v_sold := pos__sold_out();
  for e in select x from jsonb_array_elements(p_lines) x loop
    if jsonb_typeof(e) <> 'object' or coalesce(e->>'variant_id', '') !~ '^[0-9]{1,12}$'
       or coalesce(e->>'qty', '') !~ '^[0-9]{1,2}$' then
      raise exception 'Menu tidak valid, muat ulang halaman';
    end if;
    v_vid := (e->>'variant_id')::bigint; v_qty := (e->>'qty')::int;
    if v_qty < 1 or v_qty > 20 then raise exception 'Menu tidak valid, muat ulang halaman'; end if;
    select i.has_options, i.name || ' ' || x.name, x.price into v_has, v_label, v_price
      from pos_variants x join pos_items i on i.id = x.item_id where x.id = v_vid and x.active and i.active;
    if not found then raise exception 'Menu tidak valid, muat ulang halaman'; end if;
    if v_vid = any(v_sold) then raise exception '% sedang habis, pilih menu lain', v_label; end if;
    -- pilihan: id unik, aktif, milik menu yang memakai pilihan, satu per grup single (sama dengan pos_checkout)
    v_ids := '{}';
    if jsonb_typeof(e->'options') is not null and jsonb_typeof(e->'options') <> 'null' then
      if jsonb_typeof(e->'options') <> 'array' or jsonb_array_length(e->'options') > 10
         or exists (select 1 from jsonb_array_elements(e->'options') o where jsonb_typeof(o) <> 'number' or o::text !~ '^[0-9]{1,12}$') then
        raise exception 'Pilihan tidak valid, muat ulang halaman';
      end if;
      select coalesce(array_agg(distinct o::text::bigint), '{}') into v_ids from jsonb_array_elements(e->'options') o;
      if cardinality(v_ids) <> jsonb_array_length(e->'options') then raise exception 'Pilihan tidak valid, muat ulang halaman'; end if;
    end if;
    if cardinality(v_ids) > 0 then
      if not v_has or (select count(*) from pos_options where id = any(v_ids) and active) <> cardinality(v_ids) then
        raise exception 'Pilihan tidak valid, muat ulang halaman';
      end if;
      if exists (select 1 from pos_options where id = any(v_ids) and single group by grp having count(*) > 1) then
        raise exception 'Pilih satu saja per grup pilihan';
      end if;
      select array_agg(id order by sort, id) into v_ids from pos_options where id = any(v_ids);
    end if;
    v_total := v_total + v_qty;
    v_rp := v_rp + v_qty * (v_price + (select coalesce(sum(price), 0) from pos_options where id = any(v_ids)));
    v_lines := v_lines || jsonb_build_array(jsonb_build_object('variant_id', v_vid, 'qty', v_qty)
      || case when cardinality(v_ids) > 0 then jsonb_build_object('options', to_jsonb(v_ids)) else '{}'::jsonb end);
  end loop;
  if v_total > 20 then raise exception 'Maksimal 20 item per pesanan'; end if;

  -- IP pemanggil (dari PostgREST), disimpan hanya sebagai hash.
  begin
    v_h := nullif(current_setting('request.headers', true), '')::json;
  exception when others then v_h := null;
  end;
  -- hanya cf-connecting-ip (diisi Cloudflare di depan Supabase, tidak bisa dipalsukan klien); tanpa header = lewati batas IP
  v_ip := trim(coalesce(v_h->>'cf-connecting-ip', ''));
  if v_ip <> '' then v_iph := encode(digest(v_ip, 'sha256'), 'hex'); end if;

  -- satu per satu: batas & keunikan kode tepat walau banyak HP mengirim bersamaan
  perform pg_advisory_xact_lock(hashtext('pos_preorder_create'));
  select code, est_total into v_code, v_price from pos_preorders where client_id = v_cid;
  if found then return jsonb_build_object('code', v_code, 'total', v_price); end if;
  -- bersih-bersih murah: paling banyak 20 baris > 3 hari per pesanan baru
  delete from pos_preorders where id in (select id from pos_preorders where created_at < now() - interval '3 days'
                                          order by created_at limit 20);
  if (select count(*) from pos_preorders where created_at > now() - interval '10 minutes' and rejected_at is null) >= 60 then
    raise exception 'Sedang ramai, pesan langsung ke kasir ya';
  end if;
  if (select count(*) from pos_preorders p where p.device = v_dev and pos__po_hidup(p)) >= 3 then
    raise exception 'Masih ada 3 pesanan menunggu dari HP ini. Selesaikan dulu ya';
  end if;
  if (select count(*) from pos_preorders where device = v_dev and created_at > now() - interval '1 hour') >= 6 then
    raise exception 'Terlalu banyak pesanan dari HP ini. Pesan langsung ke kasir ya';
  end if;
  -- per IP (Wi-Fi/NAT bisa dipakai banyak pelanggan asli): 5 belum bayar sekaligus; per jam hanya yang gagal
  -- (ditolak atau kedaluwarsa tanpa bayar) yang dihitung, maks 6
  if v_iph is not null then
    if (select count(*) from pos_preorders p where p.ip_hash = v_iph and p.paid_claimed_at is null and pos__po_hidup(p)) >= 5 then
      raise exception 'Masih ada 5 pesanan belum dibayar dari jaringan ini. Selesaikan dulu ya';
    end if;
    if (select count(*) from pos_preorders p where p.ip_hash = v_iph and p.created_at > now() - interval '1 hour'
          and (p.rejected_at is not null
               or (p.taken_at is null and p.paid_claimed_at is null and p.created_at <= now() - interval '15 minutes'))) >= 6 then
      raise exception 'Terlalu banyak pesanan batal dari jaringan ini. Pesan langsung ke kasir ya';
    end if;
  end if;

  -- kode 4 huruf acak seragam (tanpa I/L/O/0/1), unik di antara semua pesanan 24 jam terakhir
  loop
    v_code := '';
    while char_length(v_code) < 4 loop
      b := gen_random_bytes(8);
      for k in 0..7 loop
        n := get_byte(b, k);
        if n < 248 and char_length(v_code) < 4 then v_code := v_code || substr(v_alfa, n % 31 + 1, 1); end if;
      end loop;
    end loop;
    exit when not exists (select 1 from pos_preorders where code = v_code and created_at > now() - interval '24 hours');
  end loop;
  insert into pos_preorders(code, name, table_no, lines, device, client_id, est_total, ip_hash)
  values (v_code, v_name, '', v_lines, v_dev, v_cid, v_rp, v_iph);
  return jsonb_build_object('code', v_code, 'total', v_rp);
end $$;

-- Pelanggan: "Saya sudah bayar" (kode + token HP yang sama), sekali. Boleh sampai 20 menit sejak dipesan
-- (tampilan & daftar kasir tetap 15 menit; 5 menit kelonggaran untuk yang bayar di detik terakhir).
drop function if exists public.pos_preorder_pay(text, text, text);
create or replace function public.pos_preorder_paid(p_code text, p_device text) returns void
language plpgsql security definer set search_path = public as $$
declare v pos_preorders;
begin
  if coalesce(p_device, '') !~ '^[A-Za-z0-9_-]{16,64}$' then raise exception 'Halaman perlu dimuat ulang'; end if;
  select * into v from pos_preorders where code = upper(trim(coalesce(p_code, ''))) and device = p_device
     and created_at > now() - interval '1 day' order by id desc limit 1 for update;
  if v.id is null or v.taken_at is not null or v.rejected_at is not null
     or (v.paid_claimed_at is null and v.created_at <= now() - interval '20 minutes')
     or (v.paid_claimed_at is not null and not pos__po_hidup(v)) then
    raise exception 'Pesanan sudah kedaluwarsa atau diproses kasir';
  end if;
  if v.paid_claimed_at is not null then return; end if;
  update pos_preorders set paid_claimed_at = now() where id = v.id;
end $$;

-- Pelanggan: status pesanan dari kodenya (menunggu_bayar / menunggu_cek / diterima / ditolak + alasan / kedaluwarsa).
do $$ begin  -- versi awal mengembalikan text; ganti sekali saja (drop berulang akan mengembalikan hak bawaan)
  if exists (select 1 from pg_proc where oid = to_regprocedure('public.pos_preorder_status(text)') and prorettype = 'text'::regtype) then
    drop function public.pos_preorder_status(text);
  end if;
end $$;
create or replace function public.pos_preorder_status(p_code text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('status',
             case when p.rejected_at is not null then 'ditolak' when p.taken_at is not null then 'diterima'
                  when pos__po_hidup(p) then case when p.paid_claimed_at is null then 'menunggu_bayar' else 'menunggu_cek' end
                  else 'kedaluwarsa' end,
             'reason', case when p.rejected_at is not null then p.reject_reason end)
      from pos_preorders p where p.code = upper(trim(coalesce(p_code, ''))) and p.created_at > now() - interval '1 day'
     order by p.id desc limit 1), jsonb_build_object('status', 'kedaluwarsa', 'reason', null))
$$;

-- Kasir: pesanan online yang masih hidup; yang sudah ditandai bayar di atas (terlama dulu), lalu yang menunggu bayar;
-- ditambah yang sudah diterima <= 2 jam tetapi belum ada notanya ('taken_at' terisi, untuk "Muat lagi").
-- p_ver = versi layar kasir; versi lama (tanpa p_ver) diminta memuat ulang aplikasi.
create or replace function public.pos_preorder_list(p_ver int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if coalesce(p_ver, 0) < 2 then raise exception 'Muat ulang aplikasi kasir'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'code', p.code, 'name', p.name, 'at', p.created_at,
      'paid_at', p.paid_claimed_at, 'taken_at', p.taken_at, 'lines', p.lines)
      order by p.taken_at is not null, p.paid_claimed_at is null, coalesce(p.paid_claimed_at, p.created_at), p.id)
    from pos_preorders p where p.created_at > now() - interval '1 day'
      and (pos__po_hidup(p) or (p.taken_at > now() - interval '2 hours' and p.nota_id is null and p.rejected_at is null))),
    '[]'::jsonb);
end $$;
-- Layar kasir lama (kasir-v42, tanpa p_ver): satu kartu pengingat bila ada pesanan yang sudah dibayar.
create or replace function public.pos_preorder_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if exists (select 1 from pos_preorders p where pos__po_hidup(p) and p.paid_claimed_at is not null
               and p.created_at > now() - interval '1 day') then
    return jsonb_build_array(jsonb_build_object('id', 0, 'code', 'BARU', 'name', 'Muat ulang aplikasi kasir', 'table', '',
      'at', now(), 'lines', '[]'::jsonb));
  end if;
  return '[]'::jsonb;
end $$;

-- Kasir: Terima = tandai dimuat ke keranjang (sekali), hanya pesanan yang sudah ditandai bayar.
create or replace function public.pos_preorder_take(p_id bigint, p_ver int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v pos_preorders;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if coalesce(p_ver, 0) < 2 then raise exception 'Muat ulang aplikasi kasir'; end if;
  select * into v from pos_preorders where id = p_id for update;
  if v.id is null or v.taken_at is not null or v.rejected_at is not null then
    raise exception 'Pesanan sudah diterima atau ditolak kasir lain';
  end if;
  if not pos__po_hidup(v) then raise exception 'Pesanan sudah kedaluwarsa'; end if;
  if v.paid_claimed_at is null then raise exception 'Pelanggan belum menandai sudah bayar'; end if;
  update pos_preorders set taken_at = now(), taken_by = auth.uid() where id = v.id;
  perform pos__audit('pos_preorders', v.id::text, 'terima', null,
    jsonb_build_object('code', v.code, 'name', v.name, 'paid_at', v.paid_claimed_at));
  return jsonb_build_object('id', v.id, 'name', v.name, 'lines', v.lines, 'code', v.code);
end $$;
-- Kasir: "Muat lagi" pesanan yang sudah diterima (<= 2 jam) tetapi belum lunas (mis. jawaban Terima tidak sampai ke HP).
create or replace function public.pos_preorder_reload(p_id bigint, p_ver int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v pos_preorders;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if coalesce(p_ver, 0) < 2 then raise exception 'Muat ulang aplikasi kasir'; end if;
  select * into v from pos_preorders where id = p_id;
  if v.id is null or v.taken_at is null or v.rejected_at is not null or v.taken_at <= now() - interval '2 hours' then
    raise exception 'Pesanan tidak bisa dimuat lagi';
  end if;
  if v.nota_id is not null then raise exception 'Pesanan ini sudah lunas'; end if;
  perform pos__audit('pos_preorders', v.id::text, 'muat_lagi', null, jsonb_build_object('code', v.code, 'name', v.name));
  return jsonb_build_object('id', v.id, 'name', v.name, 'lines', v.lines, 'code', v.code);
end $$;
create or replace function public.pos_preorder_take(p_id bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  raise exception 'Muat ulang aplikasi kasir';
end $$;

-- Kasir: tolak pesanan online. Alasan: iseng / habis / lainnya / tidak_dibayar (pembayaran tidak ditemukan) /
-- habis_refund (menu habis, uang dikembalikan). Tercatat di pos_audit; pelanggan melihat "ditolak" + alasan.
create or replace function public.pos_preorder_reject(p_id bigint, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare v pos_preorders;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if coalesce(p_reason, '') not in ('iseng', 'habis', 'lainnya', 'tidak_dibayar', 'habis_refund') then
    raise exception 'Pilih alasan menolak';
  end if;
  update pos_preorders set rejected_at = now(), rejected_by = auth.uid(), reject_reason = p_reason
   where id = p_id and taken_at is null and rejected_at is null returning * into v;
  if v.id is null then raise exception 'Pesanan sudah diterima atau ditolak kasir lain'; end if;
  perform pos__audit('pos_preorders', v.id::text, 'tolak',
    jsonb_build_object('code', v.code, 'name', v.name, 'lines', v.lines, 'at', v.created_at, 'paid_at', v.paid_claimed_at),
    jsonb_build_object('reason', p_reason));
end $$;

-- Pemilik: simpan lokasi caravan (dari GPS HP pemilik saat di caravan) & radius.
create or replace function public.pos_site_set(p_lat numeric, p_lng numeric, p_radius int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_lat is null or p_lng is null or p_lat < -90 or p_lat > 90 or p_lng < -180 or p_lng > 180 then raise exception 'Lokasi tidak valid'; end if;
  if coalesce(p_radius, 200) < 50 or coalesce(p_radius, 200) > 5000 then raise exception 'Radius 50 sampai 5000 meter'; end if;
  update pos_settings set site_lat = p_lat, site_lng = p_lng, site_radius = coalesce(p_radius, 200) where id = 1;
  perform pos__audit('pos_settings', '1', 'lokasi', null, jsonb_build_object('lat', p_lat, 'lng', p_lng, 'radius', p_radius));
end $$;

-- Tandai absen jauh dari caravan (jarak bola bumi; tanpa lokasi = tidak diketahui). Pemicu, tidak menolak absen.
create or replace function public.pos__attend_far() returns trigger
language plpgsql security definer set search_path = public as $$
declare s pos_settings;
begin
  select * into s from pos_settings where id = 1;
  if s.site_lat is not null and new.lat is not null and new.lng is not null then
    new.far := 6371000 * 2 * asin(sqrt(power(sin(radians(new.lat - s.site_lat) / 2), 2)
               + cos(radians(s.site_lat)) * cos(radians(new.lat)) * power(sin(radians(new.lng - s.site_lng) / 2), 2))) > s.site_radius;
  end if;
  return new;
end $$;
revoke execute on function public.pos__attend_far() from public, anon, authenticated;
drop trigger if exists pos_attend_far on public.pos_attendance;
create trigger pos_attend_far before insert on public.pos_attendance for each row execute function public.pos__attend_far();

-- Pemilik: rapor 7 hari per staf: jam kerja, nota & omzet, selisih kas kurang, hitung mendadak terlambat/selisih, item dihapus, absen jauh.
create or replace function public.pos_weekly_report() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_from timestamptz := now() - interval '7 days';
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return coalesce((select jsonb_agg(x order by (x->>'omzet')::bigint desc) from (
    select jsonb_build_object('name', coalesce(st.name, ''),
      'hours', pos__work_hours(st.user_id, v_from, now()),
      'notas', (select count(*) from pos_notas n where n.cashier = st.user_id and n.status = 'lunas' and n.client_at >= v_from),
      'omzet', (select coalesce(sum(total), 0) from pos_notas n where n.cashier = st.user_id and n.status = 'lunas' and n.client_at >= v_from),
      'kas_kurang', (select coalesce(sum(least(y.sel, 0)), 0) from (select case when s.practice then null else coalesce(s.cash_counted, case when s.forced_at is not null then s.received_count end) end
          - pos_shift_expected(s.id) as sel from pos_shifts s where s.cashier = st.user_id and s.closed_at >= v_from) y),
      'spot_late', (select count(*) from pos_spot_checks c where c.done_by = st.user_id and c.requested_at >= v_from and c.done_at > c.due_at),
      'spot_minus', (select coalesce(sum((r->>'value')::numeric), 0) from pos_spot_checks c, jsonb_array_elements(coalesce(c.results, '[]')) r
          where c.done_by = st.user_id and c.requested_at >= v_from and (r->>'value')::numeric < 0),
      'cart_removed', (select coalesce(sum(amount), 0) from pos_cart_events e where e.user_id = st.user_id and e.at >= v_from),
      'far', (select count(*) from pos_attendance a where a.user_id = st.user_id and a.at >= v_from and a.far)) as x
      from kk_staff st) t), '[]'::jsonb);
end $$;

do $$ declare f text; begin
  foreach f in array array['public.pos_preorder_list()', 'public.pos_preorder_take(bigint)', 'public.pos_preorder_reject(bigint, text)',
    'public.pos_preorder_list(int)', 'public.pos_preorder_take(bigint, int)', 'public.pos_preorder_reload(bigint, int)',
    'public.pos_site_set(numeric, numeric, int)', 'public.pos_weekly_report()'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  -- tanpa login (halaman /menu/)
  foreach f in array array['public.pos_public_order_menu()', 'public.pos_preorder_create(jsonb, text, text, text, text)',
                           'public.pos_preorder_status(text)', 'public.pos_preorder_paid(text, text)'] loop
    execute format('revoke execute on function %s from public', f);
    execute format('grant execute on function %s to anon, authenticated', f);
  end loop;
end $$;

-- =====================================================================
-- ---------- Tahap 12: target per hari dalam seminggu, pemasok bahan ----------
-- =====================================================================
-- Target omzet per hari (indeks 1 = Senin ... 7 = Minggu, ISO). Kosong/null = pakai daily_target.
alter table public.pos_settings add column if not exists weekday_targets int[];
alter table public.pos_ingredients add column if not exists supplier_name text;
alter table public.pos_ingredients add column if not exists supplier_wa text;

-- Target omzet untuk tanggal WITA p_day. Internal.
create or replace function public.pos__target(p_day date) returns int
language plpgsql stable security definer set search_path = public as $$
declare s pos_settings; v int;
begin
  select * into s from pos_settings where id = 1;
  if s.weekday_targets is not null and cardinality(s.weekday_targets) >= 7 then
    v := s.weekday_targets[extract(isodow from p_day)::int];
  end if;
  return coalesce(nullif(v, 0), s.daily_target);
end $$;
revoke execute on function public.pos__target(date) from public, anon, authenticated;

-- Pemilik: target per hari (7 angka Senin..Minggu, 0/null = pakai target harian umum). null = hapus semua.
create or replace function public.pos_weekday_targets_set(p_targets int[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_targets is not null and (cardinality(p_targets) <> 7
       or exists (select 1 from unnest(p_targets) t where t is not null and (t < 0 or t > 1000000000))) then
    raise exception 'Isi 7 target (Senin sampai Minggu), angka 0 atau lebih';
  end if;
  update pos_settings set weekday_targets = p_targets where id = 1;
  perform pos__audit('pos_settings', '1', 'target_hari', null, jsonb_build_object('targets', p_targets));
end $$;

-- Pemilik/Claude: pemasok bahan (nama + nomor WA, format 62...). Nama kosong = hapus.
create or replace function public.pos_supplier_set(p_ingredient bigint, p_name text, p_wa text) returns void
language plpgsql security definer set search_path = public as $$
declare v_wa text := regexp_replace(coalesce(p_wa, ''), '\D', '', 'g');
begin
  perform pos__stock_actor();
  if v_wa like '0%' then v_wa := '62' || substr(v_wa, 2); elsif v_wa like '8%' then v_wa := '62' || v_wa; end if;
  if v_wa <> '' and v_wa !~ '^62[0-9]{8,13}$' then raise exception 'Nomor WA pemasok tidak valid'; end if;
  update pos_ingredients set supplier_name = nullif(left(trim(coalesce(p_name, '')), 40), ''), supplier_wa = nullif(v_wa, '')
   where id = p_ingredient;
  if not found then raise exception 'Bahan tidak ada'; end if;
  perform pos__audit('pos_ingredients', p_ingredient::text, 'pemasok', null, jsonb_build_object('name', p_name, 'wa', v_wa));
end $$;

do $$ begin
  execute 'revoke execute on function public.pos_weekday_targets_set(int[]) from public, anon';
  execute 'grant execute on function public.pos_weekday_targets_set(int[]) to authenticated';
  execute 'revoke execute on function public.pos_supplier_set(bigint, text, text) from public, anon';
  execute 'grant execute on function public.pos_supplier_set(bigint, text, text) to authenticated, service_role';
end $$;

-- =====================================================================
-- ---------- Tahap 13: tandai shift latihan ----------
-- =====================================================================
-- Pemilik: tandai (atau batalkan) shift sebagai latihan: selisih kasnya diabaikan.
-- Saat ditandai, nota lunas shift itu dibatalkan seperti void beralasan 'Shift latihan' (stok kembali, kode klaim mati,
-- kartu ditarik). Satu arah: membatalkan tanda latihan tidak menghidupkan nota lagi (status nota hanya lunas -> batal).
create or replace function public.pos_shift_practice(p_shift bigint, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare v_closed timestamptz; n record; v_req bigint;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  select closed_at into v_closed from pos_shifts where id = p_shift for update;
  if not found then raise exception 'Shift tidak ada'; end if;
  if v_closed is null then raise exception 'Shift masih berjalan, tutup dulu'; end if;
  update pos_shifts set practice = coalesce(p_on, false) where id = p_shift;
  if coalesce(p_on, false) then
    for n in select id from pos_notas where shift_id = p_shift and status = 'lunas' order by id loop
      select id into v_req from pos_void_requests where nota_id = n.id and decided_at is null;
      if v_req is null then
        insert into pos_void_requests(nota_id, reason, requested_by) values (n.id, 'Shift latihan', auth.uid())
        returning id into v_req;
      end if;
      perform pos_void_decide(v_req, true);
      v_req := null;
    end loop;
  end if;
  perform pos__audit('pos_shifts', p_shift::text, 'latihan', null, jsonb_build_object('practice', coalesce(p_on, false)));
end $$;

do $$ begin
  execute 'revoke execute on function public.pos_shift_practice(bigint, boolean) from public, anon';
  execute 'grant execute on function public.pos_shift_practice(bigint, boolean) to authenticated';
end $$;

-- ===== Tahap 14 (1 Des 2026): karyawan baru lewat kode undangan, keluarkan karyawan, status keamanan =====
-- Tambahan saja: tidak mengubah fungsi lama dan tidak menaikkan 'schema'. Aplikasi menyembunyikan layarnya bila
-- fungsi ini belum ada. Batalkan: jalankan kasir/batal-tahap14.sql (data staf tidak tersentuh).
create table if not exists public.pos_staff_invites(
  id bigserial primary key,
  code_hash text not null,           -- sha256 kode 8 angka; kodenya sendiri tidak disimpan
  name text not null default '',
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_by uuid,
  used_at timestamptz
);
create table if not exists public.pos_staff_join_tries(
  user_id uuid not null,
  at timestamptz not null default now()
);
create index if not exists pos_staff_join_tries_user_at on public.pos_staff_join_tries(user_id, at);
alter table public.pos_staff_invites enable row level security;
alter table public.pos_staff_join_tries enable row level security;
revoke all on public.pos_staff_invites, public.pos_staff_join_tries from public, anon, authenticated;
revoke all on sequence public.pos_staff_invites_id_seq from public, anon, authenticated;
grant select, insert, update, delete on table public.pos_staff_invites, public.pos_staff_join_tries to service_role;
grant usage, select on sequence public.pos_staff_invites_id_seq to service_role;

-- Pemilik (2 langkah): buat kode undangan 8 angka untuk satu karyawan baru, berlaku 24 jam, sekali pakai.
create or replace function public.pos_staff_invite_create(p_name text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_code text; v_name text := left(trim(coalesce(p_name, '')), 60); v_exp timestamptz := now() + interval '24 hours';
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  v_code := lpad(((('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 7))::bit(28)::int) % 100000000)::text, 8, '0');
  insert into pos_staff_invites(code_hash, name, expires_at)
  values (encode(sha256(convert_to(v_code, 'UTF8')), 'hex'), v_name, v_exp);
  perform pos__audit('kk_staff', 'undangan', 'undang', null, jsonb_build_object('name', v_name, 'expires_at', v_exp));
  return jsonb_build_object('code', v_code, 'name', v_name, 'expires_at', v_exp);
end $$;

-- Karyawan baru (sudah daftar akun, belum staf): pakai kode undangan, jadi kasir. Maks 5 percobaan per jam.
-- Kode salah mengembalikan teks (bukan error) supaya percobaannya tetap tercatat.
-- Nomor HP wajib: dipakai Kolam Koi supaya kasir tidak bisa mengklaim kartu dari nota buatannya sendiri.
drop function if exists public.pos_staff_join(text, text);
create or replace function public.pos_staff_join(p_code text, p_name text, p_phone text) returns text
language plpgsql security definer set search_path = public as $$
declare v_inv pos_staff_invites; v_name text := left(nullif(trim(coalesce(p_name, '')), ''), 60);
        v_phone text := regexp_replace(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), '^0', '62');
begin
  if auth.uid() is null then raise exception 'Belum masuk'; end if;
  if exists (select 1 from kk_staff where user_id = auth.uid()) then return 'sudah'; end if;
  if v_phone !~ '^62[0-9]{8,13}$' then return 'hp'; end if;
  -- KEAMANAN: satu antrean (permintaan paralel tidak lolos batas) + batas total semua akun, karena akun baru gratis dibuat.
  perform pg_advisory_xact_lock(hashtext('pos_staff_join'));
  if (select count(*) from pos_staff_join_tries where at > now() - interval '1 hour') >= 200 then return 'tunggu'; end if;
  if (select count(*) from pos_staff_join_tries where user_id = auth.uid() and at > now() - interval '1 hour') >= 5 then
    return 'tunggu';
  end if;
  insert into pos_staff_join_tries(user_id) values (auth.uid());
  select * into v_inv from pos_staff_invites
   where code_hash = encode(sha256(convert_to(regexp_replace(coalesce(p_code, ''), '\D', '', 'g'), 'UTF8')), 'hex')
     and used_at is null and expires_at > now()
   order by id desc limit 1 for update;
  if v_inv.id is null then return 'salah'; end if;
  insert into kk_staff(user_id, role, name, phone) values (auth.uid(), 'kasir', coalesce(v_name, nullif(v_inv.name, ''), 'Kasir'), v_phone);
  update pos_staff_invites set used_by = auth.uid(), used_at = now() where id = v_inv.id;
  perform pos__audit('kk_staff', auth.uid()::text, 'gabung', null,
    jsonb_build_object('invite', v_inv.id, 'name', coalesce(v_name, nullif(v_inv.name, ''), 'Kasir')));
  return 'ok';
end $$;

-- Pemilik (2 langkah): keluarkan kasir. Aksesnya langsung mati, shift terbukanya ditutup paksa (laci dihitung kasir
-- berikutnya), dan bila diminta HP yang dia daftarkan diblokir (kecuali sedang dipakai shift kasir lain).
create or replace function public.pos_staff_remove(p_user uuid, p_reason text, p_block_devices boolean default true) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_old kk_staff; v_shift pos_shifts; v_n int := 0; v_dev int := 0;
        v_reason text := left(coalesce(nullif(trim(coalesce(p_reason, '')), ''), 'tanpa alasan'), 150);
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_user = auth.uid() then raise exception 'Tidak bisa mengeluarkan diri sendiri'; end if;
  select * into v_old from kk_staff where user_id = p_user;
  if v_old.user_id is null then raise exception 'Staf tidak ada'; end if;
  if v_old.role = 'pemilik' then raise exception 'Pemilik lain dihapus lewat Admin Kolam Koi'; end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_shift', 0));
  for v_shift in select * from pos_shifts where cashier = p_user and closed_at is null for update loop
    update pos_shifts set closed_at = now(), handover = true, cash_counted = null, close_photo = null,
           forced_by = auth.uid(), forced_at = now(), forced_reason = 'Karyawan dikeluarkan: ' || v_reason
     where id = v_shift.id;
    perform pos__audit('pos_shifts', v_shift.id::text, 'tutup_paksa', to_jsonb(v_shift),
      (select to_jsonb(s) from pos_shifts s where s.id = v_shift.id));
    v_n := v_n + 1;
  end loop;
  if coalesce(p_block_devices, true) then
    update pos_devices d set revoked_at = now()
     where d.requested_by = p_user and d.revoked_at is null
       and not exists (select 1 from pos_shifts s where s.device = d.id and s.closed_at is null and s.cashier <> p_user);
    get diagnostics v_dev = row_count;
  end if;
  delete from kk_staff where user_id = p_user;
  perform pos__audit('kk_staff', p_user::text, 'keluarkan', to_jsonb(v_old),
    jsonb_build_object('reason', v_reason, 'shifts', v_n, 'devices', v_dev));
  return jsonb_build_object('name', v_old.name, 'shifts', v_n, 'devices', v_dev);
end $$;

-- Pemilik: ringkasan keamanan untuk layar Atur -> Staf (daftar staf + hal yang perlu dibereskan).
create or replace function public.pos_security_status() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_is_owner() then raise exception 'Khusus pemilik'; end if;
  return jsonb_build_object(
    'staff', coalesce((select jsonb_agg(jsonb_build_object('user_id', s.user_id, 'name', s.name, 'role', s.role,
        'me', s.user_id = auth.uid(), 'phone', s.phone,
        'last_seen', (select max(a.at) from pos_audit a where a.tbl = 'masuk' and a.by_user = s.user_id),
        'open_shift', exists (select 1 from pos_shifts x where x.cashier = s.user_id and x.closed_at is null),
        'mfa', exists (select 1 from auth.mfa_factors f where f.user_id = s.user_id and f.status = 'verified'))
        order by (s.role = 'pemilik') desc, s.name) from kk_staff s), '[]'::jsonb),
    'kasir_count', (select count(*) from kk_staff where role = 'kasir'),
    'owner_open_shift', exists (select 1 from pos_shifts x join kk_staff s on s.user_id = x.cashier
                                 where x.closed_at is null and s.role = 'pemilik'),
    'owner_notas_7d', (select count(*) from pos_notas n join kk_staff s on s.user_id = n.cashier
                        where s.role = 'pemilik' and n.status = 'lunas' and n.client_at > now() - interval '7 days'),
    'old_open_shift', exists (select 1 from pos_shifts x where x.closed_at is null and x.opened_at < now() - interval '18 hours'),
    'devices', (select count(*) from pos_devices where approved_at is not null and revoked_at is null),
    'invites', coalesce((select jsonb_agg(jsonb_build_object('name', i.name, 'expires_at', i.expires_at) order by i.id)
                 from pos_staff_invites i where i.used_at is null and i.expires_at > now()), '[]'::jsonb),
    'missing', (select to_jsonb(array_remove(array[
        case when s.open_from is null or s.open_to is null then 'jam_buka' end,
        case when s.site_lat is null then 'lokasi' end,
        case when s.drawer_limit is null then 'batas_laci' end,
        case when s.daily_target is null and s.weekday_targets is null then 'target' end], null))
      from pos_settings s where s.id = 1));
end $$;

do $$ begin
  execute 'revoke execute on function public.pos_staff_invite_create(text), public.pos_staff_join(text, text, text), public.pos_staff_remove(uuid, text, boolean), public.pos_security_status() from public, anon';
  execute 'grant execute on function public.pos_staff_invite_create(text), public.pos_staff_join(text, text, text), public.pos_staff_remove(uuid, text, boolean), public.pos_security_status() to authenticated';
end $$;

-- ===== Tahap 15 (1 Des 2026): database lebih cepat, isi sama =====
-- Index untuk foreign key (saran Performance Advisor). Hanya untuk tabel yang ada (booth/mahjong boleh belum dipasang).
do $$ declare x text[]; begin
  foreach x slice 1 in array array[['booth_sessions','theme_id'],['booth_sessions','ticket_id'],['kk_collection','card_id'],['kk_exchanges','member_id'],['kk_exchanges','used_by'],['kk_inventory','card_id'],['kk_posts','staff_id'],['kk_pulls','card_id'],['kk_receipts','claimed_by'],['kk_receipts','created_by'],['mh_results','room_id'],['mh_rooms','host'],['mj_audit','by_user'],['mj_blocks','by_user'],['mj_codes','created_by'],['mj_codes','game'],['mj_gates','updated_by'],['mj_passes','decided_by'],['mj_passes','game'],['mj_settings','updated_by'],['pos_nota_lines','variant_id'],['pos_notas','discount_id'],['pos_notas','method_id'],['pos_options','ingredient_id'],['pos_price_history','variant_id'],['pos_recipes','ingredient_id'],['pos_stock_moves','count_id'],['pos_variants','item_id']] loop
    if to_regclass('public.' || x[1]) is not null then
      execute format('create index if not exists %I on public.%I(%I)', x[1] || '_' || x[2] || '_fk', x[1], x[2]);
    end if;
  end loop;
end $$;

-- Policy baca kk_*: auth.uid() dihitung sekali per query, bukan per baris. kk_members & kk_exchanges kembali khusus
-- pemilik seperti desain kolam/setup.sql (database live sempat membolehkan semua staf membaca nomor HP member).
do $$ declare x text[]; begin
  foreach x slice 1 in array array[['kk_collection','member_id','kk_is_staff'],['kk_exchanges','member_id','kk_is_owner'],['kk_inventory','member_id','kk_is_staff'],['kk_members','user_id','kk_is_owner'],['kk_posts','member_id','kk_is_staff'],['kk_pulls','member_id','kk_is_staff'],['kk_staff','user_id','kk_is_owner']] loop
    if exists (select 1 from pg_policies where schemaname = 'public' and tablename = x[1] and policyname = 'baca') then
      execute format('alter policy baca on public.%I using (%I = (select auth.uid()) or public.%I())', x[1], x[2], x[3]);
    end if;
  end loop;
end $$;

-- ===== Tahap 16 (1 Des 2026): hadiah ulang tahun member Kolam Koi =====
-- Mati sampai pemilik mengisi kk_program 'ultah_tarikan' > 0 (Supabase Table Editor > kk_program). Hadiah = tarikan kartu bonus.
-- Anti curang: tanggal lahir hanya bisa diisi sekali (ubah lewat pemilik), akun minimal 30 hari, sudah pernah belanja,
-- sekali per tahun, hanya dalam 7 hari sejak hari ulang tahun (WITA).
alter table public.kk_members add column if not exists birthday date;
alter table public.kk_members add column if not exists ultah_year integer;
insert into public.kk_program(key, value, note) values
  ('ultah_tarikan', 0, 'Tarikan kartu bonus saat ulang tahun member (0 = mati)')
on conflict (key) do nothing;

create or replace function public.kk__ultah_mulai(p_birthday date, p_today date) returns date
language sql immutable set search_path = public as $$
  -- hari ulang tahun tahun ini; 29 Feb di tahun biasa = 28 Feb
  select make_date(extract(year from p_today)::int, extract(month from p_birthday)::int,
    least(extract(day from p_birthday)::int,
          extract(day from (make_date(extract(year from p_today)::int, extract(month from p_birthday)::int, 1)
                            + interval '1 month - 1 day'))::int))
$$;
revoke execute on function public.kk__ultah_mulai(date, date) from public, anon, authenticated;

create or replace function public.kk_ultah() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m kk_members; v_today date := (now() at time zone 'Asia/Makassar')::date; v_mulai date; v_bonus int := kk__prog('ultah_tarikan', 0);
begin
  select * into m from kk_members where user_id = auth.uid();
  if not found then raise exception 'Bukan member'; end if;
  if m.birthday is not null then v_mulai := kk__ultah_mulai(m.birthday, v_today); end if;
  return jsonb_build_object('birthday', m.birthday, 'bonus', v_bonus,
    'can_claim', v_bonus > 0 and m.birthday is not null and v_today between v_mulai and v_mulai + 6
                 and coalesce(m.ultah_year, 0) <> extract(year from v_today) and m.trx > 0
                 and m.created_at < now() - interval '30 days',
    'claimed_this_year', coalesce(m.ultah_year, 0) = extract(year from v_today));
end $$;

create or replace function public.kk_ultah_set(p_birthday date) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_birthday is null or p_birthday < date '1930-01-01' or p_birthday > (now() - interval '5 years')::date then
    raise exception 'Tanggal lahir tidak valid';
  end if;
  update kk_members set birthday = p_birthday where user_id = auth.uid() and birthday is null;
  if not found then raise exception 'Tanggal lahir sudah diisi. Minta ubah lewat WhatsApp toko.'; end if;
end $$;

create or replace function public.kk_ultah_claim() returns integer
language plpgsql security definer set search_path = public as $$
declare m kk_members; v_today date := (now() at time zone 'Asia/Makassar')::date; v_mulai date; v_bonus int := kk__prog('ultah_tarikan', 0);
begin
  select * into m from kk_members where user_id = auth.uid() for update;
  if not found then raise exception 'Bukan member'; end if;
  if v_bonus <= 0 then raise exception 'Hadiah ulang tahun belum aktif'; end if;
  if m.birthday is null then raise exception 'Isi tanggal lahir dulu'; end if;
  v_mulai := kk__ultah_mulai(m.birthday, v_today);
  if v_today not between v_mulai and v_mulai + 6 then raise exception 'Hadiah bisa diambil 7 hari sejak hari ulang tahunmu'; end if;
  if coalesce(m.ultah_year, 0) = extract(year from v_today) then raise exception 'Hadiah tahun ini sudah diambil'; end if;
  if m.trx < 1 or m.created_at > now() - interval '30 days' then
    raise exception 'Hadiah untuk member yang sudah belanja dan terdaftar minimal 30 hari';
  end if;
  update kk_members set bonus_pulls = bonus_pulls + v_bonus, ultah_year = extract(year from v_today)
   where user_id = m.user_id;
  return v_bonus;
end $$;

-- Pemilik: hapus tanggal lahir member yang salah isi (member lalu mengisi ulang).
create or replace function public.kk_ultah_reset(p_phone text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  update kk_members set birthday = null where phone = regexp_replace(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), '^0', '62');
  if not found then raise exception 'Member tidak ada'; end if;
end $$;

do $$ begin
  execute 'revoke execute on function public.kk_ultah(), public.kk_ultah_set(date), public.kk_ultah_claim(), public.kk_ultah_reset(text) from public, anon';
  execute 'grant execute on function public.kk_ultah(), public.kk_ultah_set(date), public.kk_ultah_claim(), public.kk_ultah_reset(text) to authenticated';
end $$;

-- ===== Tahap 17 (4 Des 2026): deskripsi kecil di bawah nama menu =====
-- Muncul di menu online (/menu/) di bawah nama; diubah pemilik di Kasir > Atur > Menu. Kosong = tidak tampil. Maks 120 huruf.
-- Teks awal jujur: teh dikocok dengan frother, jadi tidak ada klaim "ditarik". Isi awal hanya untuk menu yang deskripsinya masih kosong.
-- Batalkan: jalankan kasir/batal-tahap17.sql (kolom deskripsi dihapus, fungsi kembali seperti Tahap 16).
alter table public.pos_items add column if not exists description text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'pos_items_description_len') then
    alter table public.pos_items add constraint pos_items_description_len check (char_length(description) <= 120);
  end if;
end $$;
update public.pos_items i set description = v.d
  from (values ('TEH TARIK TJAP DUA KOI', 'Teh susu / milk tea kental ala kopitiam, dikocok berbusa'),
               ('MILO TEH TARIK', 'Teh tarik dengan bubuk Milo'),
               ('MATCHA TEH TARIK', 'Teh tarik dengan matcha ceremonial'),
               ('HOUJICHA TEH TARIK', 'Teh tarik dengan houjicha murni')) as v(n, d)
 where upper(trim(i.name)) = v.n and i.description is null;

create or replace function public.pos_public_menu() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'items', coalesce((select jsonb_agg(jsonb_build_object('name', i.name, 'category', i.category, 'description', i.description,
        'variants', (select jsonb_agg(jsonb_build_object('name', x.name, 'price', x.price) order by x.price, x.id)
                       from pos_variants x where x.item_id = i.id and x.active)) order by i.sort, i.id)
      from pos_items i where i.active and exists (select 1 from pos_variants x where x.item_id = i.id and x.active)), '[]'::jsonb),
    'options', coalesce((select jsonb_agg(jsonb_build_object('grp', o.grp, 'name', o.name, 'price', o.price) order by o.sort, o.id)
      from pos_options o where o.active), '[]'::jsonb))
$$;

create or replace function public.pos_public_order_menu() returns jsonb
language sql stable security definer set search_path = public as $$
  with so as (select pos__sold_out() as ids),
       op as (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'grp', o.grp, 'name', o.name, 'price', o.price,
                'single', o.single) order by o.sort, o.id), '[]'::jsonb) as j from pos_options o where o.active)
  select coalesce(jsonb_agg(jsonb_build_object('name', i.name, 'category', i.category, 'description', i.description,
      'options', case when i.has_options then op.j else '[]'::jsonb end,
      'variants', (select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'price', x.price,
                     'sold_out', x.id = any(so.ids)) order by x.price, x.id)
                     from pos_variants x where x.item_id = i.id and x.active)) order by i.sort, i.id), '[]'::jsonb)
    from pos_items i cross join so cross join op
   where i.active and exists (select 1 from pos_variants x where x.item_id = i.id and x.active)
$$;

create or replace function public.pos_catalog_all() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return jsonb_build_object(
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'category', i.category,
        'sort', i.sort, 'active', i.active, 'has_options', i.has_options, 'description', i.description,
        'variants', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'price', x.price,
                                    'active', x.active) order by x.id)
                               from pos_variants x where x.item_id = i.id), '[]'::jsonb))
        order by i.sort, i.id) from pos_items i), '[]'::jsonb),
    'methods', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'kind', m.kind,
        'active', m.active, 'sort', m.sort) order by m.sort, m.id) from pos_pay_methods m), '[]'::jsonb),
    'discounts', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'kind', d.kind,
        'value', d.value, 'active', d.active, 'hour_from', d.hour_from, 'hour_to', d.hour_to) order by d.id) from pos_discounts d), '[]'::jsonb),
    'options', coalesce((select jsonb_agg(to_jsonb(o) || jsonb_build_object('ingredient',
        (select name from pos_ingredients g where g.id = o.ingredient_id)) order by o.sort, o.id) from pos_options o), '[]'::jsonb));
end $$;

create or replace function public.pos_item_save(p jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint := nullif(p->>'id', '')::bigint; v_old jsonb; v_new jsonb;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if char_length(trim(coalesce(p->>'description', ''))) > 120 then raise exception 'Deskripsi maksimal 120 huruf'; end if;
  if v_id is null then
    if coalesce(trim(p->>'name'), '') = '' then raise exception 'Nama menu wajib diisi'; end if;
    insert into pos_items(name, category, sort, active, description)
    values (trim(p->>'name'), coalesce(p->>'category', ''), coalesce((p->>'sort')::int, 0),
            coalesce((p->>'active')::boolean, true), nullif(trim(p->>'description'), ''))
    returning id into v_id;
  else
    select to_jsonb(i) into v_old from pos_items i where i.id = v_id;
    if v_old is null then raise exception 'Menu tidak ada'; end if;
    update pos_items set name = coalesce(nullif(trim(p->>'name'), ''), name),
      category = coalesce(p->>'category', category), sort = coalesce((p->>'sort')::int, sort),
      active = coalesce((p->>'active')::boolean, active),
      has_options = coalesce((p->>'has_options')::boolean, has_options),
      description = case when p ? 'description' then nullif(trim(p->>'description'), '') else description end where id = v_id;
  end if;
  select to_jsonb(i) into v_new from pos_items i where i.id = v_id;
  perform pos__audit('pos_items', v_id::text, case when v_old is null then 'tambah' else 'ubah' end, v_old, v_new);
  return v_id;
end $$;

-- ---------- Nota online (/nota/?kode=) ----------
-- Pemegang kode klaim nota (QR di layar Lunas / nota cetak / pesan WA) melihat rincian nota ITU SAJA.
-- Kode 10 huruf acak (31^10), di server hanya hash-nya. Tidak memuat nama/HP pelanggan, catatan, foto, atau data kasir.
-- Nota uji dan nota tanpa kode (total Rp0) tidak punya halaman online.
create or replace function public.pos_nota_publik(p_kode text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_code text := upper(regexp_replace(coalesce(p_kode, ''), '[^A-Za-z0-9]', '', 'g')); r kk_receipts; n pos_notas;
begin
  if v_code !~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$' then return null; end if;
  select * into r from kk_receipts where code_hash = encode(extensions.digest(v_code, 'sha256'), 'hex');
  if not found or r.pos_nota_id is null then return null; end if;
  select * into n from pos_notas where id = r.pos_nota_id;
  if not found then return null; end if;
  return jsonb_build_object('no', n.no, 'at', n.client_at, 'subtotal', n.subtotal, 'diskon', n.discount_amt, 'total', n.total,
    'metode', (select name from pos_pay_methods where id = n.method_id), 'tunai', n.cash_received, 'kembali', n.change,
    'status', n.status,
    'klaim', case when r.voided_at is not null or n.status <> 'lunas' then 'batal' when r.held then 'ditahan'
                  when r.claimed_by is not null then 'dipakai' when r.expires_at is not null and r.expires_at < now() then 'kedaluwarsa'
                  else 'siap' end,
    'lines', coalesce((select jsonb_agg(jsonb_build_object('item', l.item_name, 'variant', l.variant_name, 'qty', l.qty,
               'price', l.price, 'free', l.free, 'options', l.options) order by l.id)
               from pos_nota_lines l where l.nota_id = n.id), '[]'::jsonb));
end $$;
revoke execute on function public.pos_nota_publik(text) from public;
grant execute on function public.pos_nota_publik(text) to anon, authenticated;

-- ===== Tahap 18 (10 Des 2026): waste tercatat + batas selisih tak terjelaskan =====
-- Keputusan pemilik 10 Des: "Pakai 3/5 + catat waste".
--  * Kasir/pemilik mencatat bahan yang dibuang (tumpah, basi/kedaluwarsa, tester, gelas gagal, lainnya) dengan foto wajib.
--    Stok seharusnya ikut berkurang (pergerakan 'waste'), jadi waste tercatat TIDAK masuk selisih hitung.
--  * Selisih tak terjelaskan = hitungan − stok seharusnya (sudah dikurangi jual dan waste tercatat).
--    Persen = kekurangan ÷ pemakaian seharusnya (terjual setelah batal + dipakai produksi), hanya bahan yang dihitung.
--    Bawaan: sampai 3% wajar (hijau), 3–5% perhatikan (kuning), di atas 5% periksa (merah). Diubah pemilik.
-- Batalkan: jalankan kasir/batal-tahap18.sql (catatan waste diubah jadi 'koreksi' supaya stok tetap sama).
alter table public.pos_stock_moves drop constraint if exists pos_stock_moves_kind_check;
alter table public.pos_stock_moves add constraint pos_stock_moves_kind_check
  check (kind in ('masuk','jual','produksi_masuk','produksi_keluar','hitung','koreksi','batal','waste'));
alter table public.pos_stock_moves add column if not exists reason text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'pos_stock_moves_reason_ok') then
    alter table public.pos_stock_moves add constraint pos_stock_moves_reason_ok
      check (reason is null or reason in ('tumpah','basi','tester','gagal','lainnya'));
  end if;
end $$;
create index if not exists pos_stock_moves_waste on public.pos_stock_moves(at) where kind = 'waste';
alter table public.pos_settings add column if not exists selisih_warn numeric not null default 3;
alter table public.pos_settings add column if not exists selisih_max numeric not null default 5;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'pos_settings_selisih_ok') then
    alter table public.pos_settings add constraint pos_settings_selisih_ok
      check (selisih_warn > 0 and selisih_warn < selisih_max and selisih_max <= 50);
  end if;
end $$;

create or replace function public.pos__stock_rows(p_from timestamptz, p_to timestamptz) returns jsonb
language sql stable security definer set search_path = public as $$
  with c14 as (select name, max(qty) as qty from pos__resep_c() where size = '14' group by name),
  x as (
    select i.id, i.name, i.unit, i.cost_per_unit, i.active, c14.qty as qty14,
           coalesce(sum(m.qty) filter (where m.at < p_from), 0) as start,
           coalesce(sum(m.qty) filter (where m.at >= p_from and m.kind = 'masuk'), 0) as masuk,
           coalesce(sum(m.qty) filter (where m.at >= p_from and m.kind = 'jual'), 0) as jual,
           coalesce(sum(m.qty) filter (where m.at >= p_from and m.kind in ('produksi_masuk', 'produksi_keluar')), 0) as produksi,
           coalesce(sum(m.qty) filter (where m.at >= p_from and (m.kind = 'batal' or (m.kind = 'hitung' and m.nota_id is not null))), 0) as batal,
           coalesce(sum(m.qty) filter (where m.at >= p_from and m.kind = 'koreksi'), 0) as koreksi,
           coalesce(sum(m.qty) filter (where m.at >= p_from and m.kind = 'waste'), 0) as waste,
           coalesce(sum(m.qty) filter (where m.at >= p_from and m.kind = 'hitung' and m.nota_id is null), 0) as selisih,
           count(*) filter (where m.at >= p_from and m.kind = 'hitung' and m.nota_id is null) as hitung_n,
           count(*) filter (where m.at >= p_from) as gerak_n
      from pos_ingredients i
      left join pos_stock_moves m on m.ingredient_id = i.id and m.at < p_to
      left join c14 on c14.name = i.name
     group by i.id, i.name, i.unit, i.cost_per_unit, i.active, c14.qty)
  select coalesce(jsonb_agg(jsonb_build_object(
           'ingredient_id', x.id, 'name', x.name, 'unit', x.unit, 'cost_per_unit', x.cost_per_unit,
           'start', x.start, 'masuk', x.masuk, 'jual', x.jual, 'produksi', x.produksi, 'batal', x.batal,
           'koreksi', x.koreksi, 'waste', x.waste,
           'expected_end', x.start + x.masuk + x.jual + x.produksi + x.batal + x.koreksi + x.waste,
           'end', x.start + x.masuk + x.jual + x.produksi + x.batal + x.koreksi + x.waste + x.selisih,
           'counts', x.hitung_n,
           'last_counted', l.counted, 'last_count_at', l.at,
           'selisih', x.selisih,
           'value', round(x.selisih * x.cost_per_unit)::bigint,
           'cups', case when x.qty14 is null or x.hitung_n = 0 then null else round(x.selisih / x.qty14, 1) end)
         order by x.id), '[]'::jsonb)
    from x
    left join lateral (select m.counted, m.at from pos_stock_moves m
                        where m.ingredient_id = x.id and m.kind = 'hitung' and m.nota_id is null and m.at >= p_from and m.at < p_to
                        order by m.at desc, m.id desc limit 1) l on true
   where x.active or x.gerak_n > 0
$$;
revoke execute on function public.pos__stock_rows(timestamptz, timestamptz) from public, anon, authenticated;

-- Pemakaian seharusnya satu baris bahan (jumlah satuan): terjual setelah batal + dipakai produksi. Internal.
create or replace function public.pos__pakai(e jsonb) returns numeric
language sql immutable set search_path = public as $$
  select greatest(0, -((e->>'jual')::numeric + (e->>'batal')::numeric)) + greatest(0, -(e->>'produksi')::numeric)
$$;
revoke execute on function public.pos__pakai(jsonb) from public, anon, authenticated;

-- Ringkasan waste & selisih dari baris pos__stock_rows (rupiah). Internal.
--  pakai_value: pemakaian seharusnya semua bahan (dasar persen waste tercatat)
--  pakai_hitung_value: pemakaian bahan yang dihitung saja (dasar persen selisih tak terjelaskan)
create or replace function public.pos__waste_info(p_rows jsonb) returns jsonb
language sql stable security definer set search_path = public as $$
  with r as (select e, coalesce((e->>'cost_per_unit')::numeric, 0) as c
               from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) e)
  select jsonb_build_object(
    'selisih_warn', (select selisih_warn from pos_settings where id = 1),
    'selisih_max', (select selisih_max from pos_settings where id = 1),
    'pakai_value', coalesce((select round(sum(pos__pakai(e) * c))::bigint from r), 0),
    'pakai_hitung_value', coalesce((select round(sum(pos__pakai(e) * c))::bigint from r where (e->>'counts')::int > 0), 0),
    'waste_value', coalesce((select round(sum(-(e->>'waste')::numeric * c))::bigint from r), 0))
$$;
revoke execute on function public.pos__waste_info(jsonb) from public, anon, authenticated;

-- Rincian waste tercatat dalam rentang: per alasan, per kasir, per hari, dan 30 catatan terakhir. Internal.
create or replace function public.pos__waste_detail(p_from timestamptz, p_to timestamptz) returns jsonb
language sql stable security definer set search_path = public as $$
  with w as (select m.*, round(-m.qty * coalesce(i.cost_per_unit, 0))::bigint as value, i.name as bahan, i.unit,
                    coalesce(st.name, '') as kasir, (m.at at time zone 'Asia/Makassar')::date as day
               from pos_stock_moves m join pos_ingredients i on i.id = m.ingredient_id
               left join kk_staff st on st.user_id = m.by_user
              where m.kind = 'waste' and m.at >= p_from and m.at < p_to),
  -- satu catatan = satu kali tekan Simpan (bahan-bahan satu menu punya waktu, orang, dan foto yang sama)
  c as (select at, by_user, kasir, reason, note, photo_path, day, sum(value) as value,
               jsonb_agg(jsonb_build_object('name', bahan, 'unit', unit, 'qty', -qty) order by ingredient_id) as items
          from w group by at, by_user, kasir, reason, note, photo_path, day)
  select jsonb_build_object(
    'waste_by_reason', coalesce((select jsonb_agg(x order by (x->>'value')::bigint desc) from (select jsonb_build_object('reason', reason,
        'n', count(*), 'value', sum(value)) as x from c group by reason) y), '[]'::jsonb),
    'waste_by_cashier', coalesce((select jsonb_agg(x order by (x->>'value')::bigint desc) from (select jsonb_build_object('cashier', kasir,
        'n', count(*), 'value', sum(value),
        'top_reason', (select c2.reason from c c2 where c2.kasir = c.kasir group by c2.reason order by count(*) desc, c2.reason limit 1)) as x
        from c group by kasir) y), '[]'::jsonb),
    'waste_by_day', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'n', n, 'value', v) order by day)
        from (select day, count(*) as n, sum(value) as v from c group by day) d), '[]'::jsonb),
    'waste_list', coalesce((select jsonb_agg(jsonb_build_object('at', at, 'cashier', kasir, 'reason', reason, 'note', note,
        'value', value, 'items', items) order by at desc)
        from (select * from c order by at desc limit 30) l), '[]'::jsonb))
$$;
revoke execute on function public.pos__waste_detail(timestamptz, timestamptz) from public, anon, authenticated;

create or replace function public.pos_stock_report(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_from timestamptz; v_to timestamptz; v_rows jsonb;
begin
  perform pos__stock_actor();
  if p_from is null or p_to is null then raise exception 'Pilih tanggal awal dan akhir'; end if;
  if p_to < p_from then raise exception 'Tanggal akhir tidak boleh sebelum tanggal awal'; end if;
  if p_to - p_from + 1 > 366 then raise exception 'Rentang paling panjang 366 hari'; end if;
  v_from := p_from::timestamp at time zone 'Asia/Makassar';
  v_to := (p_to + 1)::timestamp at time zone 'Asia/Makassar';
  v_rows := pos__stock_rows(v_from, v_to);
  return jsonb_build_object('from', p_from, 'to', p_to, 'rows', v_rows,
    'counts', (select count(*) from pos_stock_counts where at >= v_from and at < v_to),
    'selisih_value', coalesce((select sum((e->>'value')::bigint) from jsonb_array_elements(v_rows) e), 0),
    'selisih_minus', coalesce((select sum((e->>'value')::bigint) from jsonb_array_elements(v_rows) e
                                 where (e->>'value')::bigint < 0), 0))
    || pos__waste_info(v_rows) || pos__waste_detail(v_from, v_to);
end $$;

create or replace function public.pos__stock_summary(p_from timestamptz, p_to timestamptz) returns jsonb
language sql stable security definer set search_path = public as $$
  with rows as (select pos__stock_rows(p_from, p_to) as j), r as (select e from rows, jsonb_array_elements(rows.j) e)
  select jsonb_build_object(
    'counts', (select count(*) from pos_stock_counts where at >= p_from and at < p_to),
    'selisih_value', coalesce((select sum((e->>'value')::bigint) from r), 0),
    'selisih_minus', coalesce((select sum((e->>'value')::bigint) from r where (e->>'value')::bigint < 0), 0),
    'worst', coalesce((select jsonb_agg(w.e order by abs((w.e->>'value')::numeric) desc, abs((w.e->>'selisih')::numeric) desc)
                         from (select jsonb_build_object('name', e->>'name', 'unit', e->>'unit',
                                        'selisih', (e->>'selisih')::numeric, 'value', (e->>'value')::bigint,
                                        'cups', e->'cups') as e
                                 from r where (e->>'selisih')::numeric <> 0
                                order by abs((e->>'value')::numeric) desc, abs((e->>'selisih')::numeric) desc limit 5) w),
                      '[]'::jsonb),
    'waste_by_reason', pos__waste_detail(p_from, p_to)->'waste_by_reason') || pos__waste_info((select j from rows))
$$;
revoke execute on function public.pos__stock_summary(timestamptz, timestamptz) from public, anon, authenticated;

-- Catat waste. Kasir: shift terbuka miliknya. Pemilik (2 langkah): kapan saja. Foto wajib untuk semua.
-- Pilih SATU: p_variant (menu; bahan dihitung dari resep × jumlah gelas) atau p_ingredient (bahan; jumlah dalam satuannya).
create or replace function public.pos_waste_record(p_variant bigint, p_ingredient bigint, p_qty numeric,
  p_reason text, p_note text, p_photo_path text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_owner boolean := kk_owner_mfa(); v_photo text := nullif(trim(coalesce(p_photo_path, '')), '');
  v_note text := nullif(left(trim(coalesce(p_note, '')), 200), ''); v_shift bigint; v_at timestamptz := clock_timestamp();
  v_items jsonb; v_value bigint;
begin
  if not v_owner and not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if (p_variant is null) = (p_ingredient is null) then raise exception 'Pilih satu: menu atau bahan'; end if;
  if coalesce(p_reason, '') not in ('tumpah','basi','tester','gagal','lainnya') then raise exception 'Pilih alasan waste'; end if;
  if p_reason = 'lainnya' and length(coalesce(v_note, '')) < 3 then raise exception 'Tulis alasannya (minimal 3 huruf)'; end if;
  if p_qty is null or p_qty <= 0 then raise exception 'Jumlah tidak valid'; end if;
  if p_variant is not null and (p_qty > 50 or p_qty <> trunc(p_qty)) then raise exception 'Jumlah gelas 1 sampai 50'; end if;
  if p_ingredient is not null and p_qty > 100000 then raise exception 'Jumlah bahan terlalu besar'; end if;
  if v_photo is null then raise exception 'Foto wajib'; end if;
  if not pos__photo_ok(v_photo) then raise exception 'Foto bukti tidak ditemukan'; end if;
  if pos__photo_used(v_photo, false) then raise exception 'Foto bukti sudah dipakai'; end if;
  select id into v_shift from pos_shifts where cashier = auth.uid() and closed_at is null order by opened_at desc, id desc limit 1;
  if v_shift is null and not v_owner then raise exception 'Buka shift dulu'; end if;
  if p_variant is not null then
    if not exists (select 1 from pos_variants where id = p_variant) then raise exception 'Menu tidak ada'; end if;
    select jsonb_agg(jsonb_build_object('ing', ingredient_id, 'qty', qty * p_qty)) into v_items from pos_recipes where variant_id = p_variant;
    if v_items is null then raise exception 'Menu ini belum punya resep. Pilih bahannya satu per satu.'; end if;
    v_note := left(concat_ws(' · ', (select i.name || ' ' || v.name || ' × ' || p_qty::int from pos_variants v
                                       join pos_items i on i.id = v.item_id where v.id = p_variant), v_note), 200);
  else
    if not exists (select 1 from pos_ingredients where id = p_ingredient and active) then raise exception 'Bahan tidak ada'; end if;
    v_items := jsonb_build_array(jsonb_build_object('ing', p_ingredient, 'qty', p_qty));
  end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_stock', 0));
  insert into pos_stock_moves(ingredient_id, kind, qty, note, reason, photo_path, by_user, source, at)
  select (x->>'ing')::bigint, 'waste', -(x->>'qty')::numeric, v_note, p_reason, v_photo, auth.uid(), 'app', v_at
    from jsonb_array_elements(v_items) x;
  select coalesce(round(sum((x->>'qty')::numeric * coalesce(i.cost_per_unit, 0))), 0)::bigint into v_value
    from jsonb_array_elements(v_items) x join pos_ingredients i on i.id = (x->>'ing')::bigint;
  perform pos__audit('pos_stock_moves', null, 'waste', null,
    jsonb_build_object('shift_id', v_shift, 'variant', p_variant, 'ingredient', p_ingredient, 'qty', p_qty,
                       'reason', p_reason, 'note', v_note, 'items', v_items, 'value', v_value));
  return jsonb_build_object('ok', true, 'value', v_value, 'n', jsonb_array_length(v_items));
end $$;
revoke execute on function public.pos_waste_record(bigint, bigint, numeric, text, text, text) from public, anon;
grant execute on function public.pos_waste_record(bigint, bigint, numeric, text, text, text) to authenticated;

-- Pemilik: ubah batas selisih tak terjelaskan (persen). Kuning harus di bawah merah; merah paling tinggi 50%.
create or replace function public.pos_selisih_batas_set(p_warn numeric, p_max numeric) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_old jsonb;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_warn is null or p_max is null or p_warn <= 0 or p_warn >= p_max or p_max > 50 then
    raise exception 'Batas kuning harus di atas 0 dan di bawah batas merah; merah paling tinggi 50%%';
  end if;
  select jsonb_build_object('warn', selisih_warn, 'max', selisih_max) into v_old from pos_settings where id = 1;
  update pos_settings set selisih_warn = round(p_warn, 1), selisih_max = round(p_max, 1) where id = 1;
  perform pos__audit('pos_settings', '1', 'batas_selisih', v_old, jsonb_build_object('warn', round(p_warn, 1), 'max', round(p_max, 1)));
  return jsonb_build_object('selisih_warn', round(p_warn, 1), 'selisih_max', round(p_max, 1));
end $$;
revoke execute on function public.pos_selisih_batas_set(numeric, numeric) from public, anon;
grant execute on function public.pos_selisih_batas_set(numeric, numeric) to authenticated;

-- SOP kasir (keputusan pemilik 10 Des): tiap nota kasir menunjukkan QR + satu kalimat. Laporan pemilik melihat
-- persen nota berkode yang diklaim member, per kasir per hari dan untuk rentang. Tanpa bonus. Nota batal tidak dihitung.
create or replace function public.pos_klaim_kasir(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_from timestamptz; v_to timestamptz;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_from is null or p_to is null or p_to < p_from then raise exception 'Pilih tanggal awal dan akhir'; end if;
  if p_to - p_from + 1 > 366 then raise exception 'Rentang paling panjang 366 hari'; end if;
  v_from := p_from::timestamp at time zone 'Asia/Makassar';
  v_to := (p_to + 1)::timestamp at time zone 'Asia/Makassar';
  return (with k as (select coalesce(st.name, '') as kasir, (n.client_at at time zone 'Asia/Makassar')::date as day,
                            r.claimed_by is not null as klaim
                       from kk_receipts r join pos_notas n on n.id = r.pos_nota_id
                       left join kk_staff st on st.user_id = n.cashier
                      where n.status = 'lunas' and n.client_at >= v_from and n.client_at < v_to)
    select jsonb_build_object(
      'per_kasir', coalesce((select jsonb_agg(jsonb_build_object('cashier', kasir, 'issued', i, 'claimed', c) order by i desc, kasir)
                               from (select kasir, count(*) as i, count(*) filter (where klaim) as c from k group by kasir) a), '[]'::jsonb),
      'per_hari', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'cashier', kasir, 'issued', i, 'claimed', c) order by day, kasir)
                              from (select day, kasir, count(*) as i, count(*) filter (where klaim) as c from k group by day, kasir) b), '[]'::jsonb)));
end $$;
revoke execute on function public.pos_klaim_kasir(date, date) from public, anon;
grant execute on function public.pos_klaim_kasir(date, date) to authenticated;

-- ===== Tahap 19 (10 Des 2026): paket SDM: pola jadwal, libur, lembur, bonus omzet, ringkasan kru =====
-- Keputusan pemilik 10 Des (lewat PUSAT):
--  * Tanpa kasbon. Jam kerja dihitung dari JADWAL: yang dibayar = menit absen yang jatuh di dalam jadwal.
--  * Menit di luar jadwal (datang lebih cepat, closing molor) = lembur MENUNGGU persetujuan pemilik; tanpa setuju tidak dibayar.
--    Lembur disetujui: sampai batas jam normal/hari (bawaan 8 jam) dibayar upah biasa, di atasnya tarif lembur (bawaan Rp5.000/jam).
--  * Bonus omzet harian: omzet kotor >= Rp1,6 jt 2%, >= Rp2 jt 5% (skema "lompat"); pilihan "kelebihan" (persen hanya dari
--    kelebihan di atas batas) ada tapi tidak aktif sampai pemilik memilih. Dibagi menurut menit dibayar hari itu. Gugur bila
--    ada kas kurang di shift hari itu atau selisih stok tak terjelaskan merah.
--  * Libur: H-3 hari biasa, H-7 Sabtu/Minggu & hari khusus; maks 1 kru libur per hari (lebih = "bentrok"); terlambat tetap
--    bisa dikirim (ditandai); sakit/darurat boleh mendadak dengan foto atau keterangan. Semua diputuskan pemilik.
--  Semua angka bisa diubah pemilik (pos_sdm_set). Batalkan: kasir/batal-tahap19.sql.
alter table public.pos_settings add column if not exists lembur_rate int not null default 5000 check (lembur_rate between 0 and 1000000);
alter table public.pos_settings add column if not exists lembur_jam_normal numeric not null default 8 check (lembur_jam_normal between 1 and 16);
alter table public.pos_settings add column if not exists telat_menit int not null default 5 check (telat_menit between 0 and 120);
alter table public.pos_settings add column if not exists bonus_on boolean not null default true;
alter table public.pos_settings add column if not exists bonus_mode text not null default 'lompat' check (bonus_mode in ('lompat','kelebihan'));
alter table public.pos_settings add column if not exists bonus_t1 int not null default 1600000 check (bonus_t1 > 0);
alter table public.pos_settings add column if not exists bonus_p1 numeric not null default 2 check (bonus_p1 between 0 and 50);
alter table public.pos_settings add column if not exists bonus_t2 int not null default 2000000 check (bonus_t2 > 0);
alter table public.pos_settings add column if not exists bonus_p2 numeric not null default 5 check (bonus_p2 between 0 and 50);
alter table public.pos_settings add column if not exists libur_h_biasa int not null default 3 check (libur_h_biasa between 0 and 60);
alter table public.pos_settings add column if not exists libur_h_ramai int not null default 7 check (libur_h_ramai between 0 and 60);
alter table public.pos_settings add column if not exists libur_maks int not null default 1 check (libur_maks between 1 and 20);
alter table public.pos_settings add column if not exists min_kru int not null default 1 check (min_kru between 1 and 20);
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'pos_settings_bonus_urut') then
    alter table public.pos_settings add constraint pos_settings_bonus_urut check (bonus_t1 < bonus_t2);
  end if;
end $$;

-- Jadwal: satu baris per kru per hari. 'auto' = dibuat dari pola mingguan; 'off' = libur (pengecualian / libur disetujui).
alter table public.pos_schedule add column if not exists off boolean not null default false;
alter table public.pos_schedule add column if not exists auto boolean not null default false;
delete from public.pos_schedule a using public.pos_schedule b where a.day = b.day and a.user_id = b.user_id and a.id < b.id;
create unique index if not exists pos_schedule_satu on public.pos_schedule(day, user_id);
create table if not exists public.pos_schedule_pattern(
  user_id uuid not null,
  dow int not null check (dow between 1 and 7),          -- 1 = Senin ... 7 = Minggu (ISO)
  start_time time not null,
  end_time time not null,
  primary key (user_id, dow)
);
-- Hari khusus (ramai/event/tanggal merah): libur di hari ini harus diajukan lebih awal.
create table if not exists public.pos_special_days(
  day date primary key,
  note text not null default ''
);
create table if not exists public.pos_leave(
  id bigserial primary key,
  user_id uuid not null,
  day date not null,
  kind text not null check (kind in ('libur','sakit')),
  reason text not null default '',
  photo_path text,
  status text not null default 'menunggu' check (status in ('menunggu','ok','ditolak')),
  late boolean not null default false,
  clash boolean not null default false,
  created_at timestamptz not null default now(),
  decided_by uuid,
  decided_at timestamptz
);
create index if not exists pos_leave_day on public.pos_leave(day);
create table if not exists public.pos_overtime(
  user_id uuid not null,
  day date not null,
  minutes int not null check (minutes >= 0),
  status text not null check (status in ('ok','ditolak')),
  decided_by uuid,
  decided_at timestamptz not null default now(),
  primary key (user_id, day)
);
do $$ declare t text; begin
  foreach t in array array['pos_schedule_pattern','pos_special_days','pos_leave','pos_overtime'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to service_role', t);
  end loop;
  execute 'revoke all on sequence public.pos_leave_id_seq from public, anon, authenticated';
  execute 'grant usage, select on sequence public.pos_leave_id_seq to service_role';
end $$;

-- Isi jadwal dari pola untuk p_days hari mulai p_from; hari yang sudah punya baris (pengecualian/libur) tidak disentuh. Internal.
create or replace function public.pos__schedule_fill(p_from date, p_days int) returns void
language sql security definer set search_path = public as $$
  insert into pos_schedule(day, user_id, start_time, end_time, auto)
  select d::date, p.user_id, p.start_time, p.end_time, true
    from generate_series(p_from, p_from + p_days - 1, interval '1 day') d
    join pos_schedule_pattern p on p.dow = extract(isodow from d)::int
    join kk_staff st on st.user_id = p.user_id
  on conflict (day, user_id) do nothing
$$;
revoke execute on function public.pos__schedule_fill(date, int) from public, anon, authenticated;

-- Hari ramai: Sabtu/Minggu atau hari khusus. Internal.
create or replace function public.pos__hari_ramai(p_day date) returns boolean
language sql stable security definer set search_path = public as $$
  select extract(isodow from p_day) in (6, 7) or exists (select 1 from pos_special_days where day = p_day)
$$;
revoke execute on function public.pos__hari_ramai(date) from public, anon, authenticated;

-- Kerja per kru per hari WITA [p_from, p_to]: menit terjadwal, menit kerja (absen masuk -> pulang; masuk di hari itu),
-- menit di dalam jadwal, terlambat. Jadwal yang selesai lewat tengah malam ikut hari mulainya. Internal.
create or replace function public.pos__workdays(p_user uuid, p_from date, p_to date)
returns table(day date, sched_min int, worked_min int, in_min int, late boolean)
language sql stable security definer set search_path = public as $$
  with d as (select g::date as day from generate_series(p_from, p_to, interval '1 day') g),
  s as (select sc.day, sc.off,
               (sc.day + sc.start_time)::timestamp at time zone 'Asia/Makassar' as s0,
               (sc.day + sc.end_time + case when sc.end_time <= sc.start_time then interval '1 day' else interval '0' end)::timestamp
                 at time zone 'Asia/Makassar' as s1
          from pos_schedule sc where sc.user_id = p_user and sc.day between p_from and p_to),
  w as (select (m.at at time zone 'Asia/Makassar')::date as day, m.at as a0, p.at as a1
          from pos_attendance m
          join lateral (select x.at, x.kind from pos_attendance x where x.user_id = m.user_id and x.at > m.at order by x.at, x.id limit 1) p on true
         where m.user_id = p_user and m.kind = 'masuk' and p.kind = 'pulang' and p.at - m.at <= interval '16 hours'
           and m.at >= (p_from::timestamp at time zone 'Asia/Makassar') and m.at < ((p_to + 1)::timestamp at time zone 'Asia/Makassar'))
  select d.day,
    coalesce((select round(extract(epoch from s.s1 - s.s0) / 60)::int from s where s.day = d.day and not s.off), 0),
    coalesce((select round(sum(extract(epoch from w.a1 - w.a0)) / 60)::int from w where w.day = d.day), 0),
    coalesce((select round(sum(greatest(0, extract(epoch from least(w.a1, s.s1) - greatest(w.a0, s.s0)))) / 60)::int
                from w join s on s.day = w.day and not s.off where w.day = d.day), 0),
    coalesce((select min(w.a0) > min(s.s0) + make_interval(mins => (select telat_menit from pos_settings where id = 1))
                from w join s on s.day = w.day and not s.off where w.day = d.day), false)
    from d
$$;
revoke execute on function public.pos__workdays(uuid, date, date) from public, anon, authenticated;

-- Menit dibayar satu kru satu hari = di dalam jadwal + lembur disetujui (dasar pembagian bonus). Internal.
create or replace function public.pos__paid_min(p_user uuid, p_day date) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select in_min from pos__workdays(p_user, p_day, p_day)), 0)
       + coalesce((select minutes from pos_overtime where user_id = p_user and day = p_day and status = 'ok'), 0)
$$;
revoke execute on function public.pos__paid_min(uuid, date) from public, anon, authenticated;

-- Bonus omzet satu hari: omzet kotor (nota lunas), pool, alasan gugur, yang dibayar. Internal.
create or replace function public.pos__bonus_day(p_day date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare st pos_settings; v_from timestamptz := p_day::timestamp at time zone 'Asia/Makassar';
  v_to timestamptz := (p_day + 1)::timestamp at time zone 'Asia/Makassar'; v_omzet bigint; v_pool numeric := 0;
  v_rows jsonb; v_minus numeric; v_pakai numeric; v_alasan text;
begin
  select * into st from pos_settings where id = 1;
  select coalesce(sum(total), 0) into v_omzet from pos_notas where status = 'lunas' and client_at >= v_from and client_at < v_to;
  if st.bonus_on and v_omzet >= st.bonus_t1 then
    v_pool := case when st.bonus_mode = 'lompat'
                   then v_omzet * (case when v_omzet >= st.bonus_t2 then st.bonus_p2 else st.bonus_p1 end) / 100
                   else (least(v_omzet, st.bonus_t2) - st.bonus_t1) * st.bonus_p1 / 100
                        + greatest(0, v_omzet - st.bonus_t2) * st.bonus_p2 / 100 end;
  end if;
  if v_pool > 0 then
    if exists (select 1 from pos_shifts s where not s.practice and s.opened_at >= v_from and s.opened_at < v_to and s.closed_at is not null
                  and coalesce(s.cash_counted, case when s.forced_at is not null then s.received_count end) - pos_shift_expected(s.id) < 0) then
      v_alasan := 'kas kurang';
    else
      v_rows := pos__stock_rows(v_from, v_to);
      select coalesce(sum((e->>'value')::numeric) filter (where (e->>'value')::numeric < 0), 0) into v_minus from jsonb_array_elements(v_rows) e;
      v_pakai := (pos__waste_info(v_rows)->>'pakai_hitung_value')::numeric;
      if v_minus < 0 and (v_pakai <= 0 or -v_minus * 100 / v_pakai > st.selisih_max) then v_alasan := 'selisih stok merah'; end if;
    end if;
  end if;
  return jsonb_build_object('day', p_day, 'omzet', v_omzet, 'pool', round(v_pool)::bigint,
    'gugur', v_alasan, 'paid', case when v_alasan is null then round(v_pool)::bigint else 0 end);
end $$;
revoke execute on function public.pos__bonus_day(date) from public, anon, authenticated;

create or replace function public.pos__sdm_settings() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('lembur_rate', lembur_rate, 'lembur_jam_normal', lembur_jam_normal, 'telat_menit', telat_menit,
    'bonus_on', bonus_on, 'bonus_mode', bonus_mode, 'bonus_t1', bonus_t1, 'bonus_p1', bonus_p1, 'bonus_t2', bonus_t2, 'bonus_p2', bonus_p2,
    'libur_h_biasa', libur_h_biasa, 'libur_h_ramai', libur_h_ramai, 'libur_maks', libur_maks, 'min_kru', min_kru,
    'open_from', to_jsonb(s)->'open_from', 'open_to', to_jsonb(s)->'open_to')
    from pos_settings s where id = 1
$$;
revoke execute on function public.pos__sdm_settings() from public, anon, authenticated;

-- ---------- Pemilik: setelan SDM ----------
create or replace function public.pos_sdm_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_old jsonb; k text; v_new jsonb;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'Isian tidak valid'; end if;
  for k in select jsonb_object_keys(p) loop
    if k not in ('lembur_rate','lembur_jam_normal','telat_menit','bonus_on','bonus_mode','bonus_t1','bonus_p1','bonus_t2','bonus_p2',
                 'libur_h_biasa','libur_h_ramai','libur_maks','min_kru') then raise exception 'Setelan % tidak dikenal', k; end if;
    if jsonb_typeof(p->k) = 'null' then raise exception 'Setelan % tidak boleh kosong', k; end if;
  end loop;
  select to_jsonb(s) into v_old from pos_settings s where id = 1;
  begin
    update pos_settings set
      lembur_rate = coalesce((p->>'lembur_rate')::int, lembur_rate),
      lembur_jam_normal = coalesce((p->>'lembur_jam_normal')::numeric, lembur_jam_normal),
      telat_menit = coalesce((p->>'telat_menit')::int, telat_menit),
      bonus_on = coalesce((p->>'bonus_on')::boolean, bonus_on),
      bonus_mode = coalesce(p->>'bonus_mode', bonus_mode),
      bonus_t1 = coalesce((p->>'bonus_t1')::int, bonus_t1), bonus_p1 = coalesce((p->>'bonus_p1')::numeric, bonus_p1),
      bonus_t2 = coalesce((p->>'bonus_t2')::int, bonus_t2), bonus_p2 = coalesce((p->>'bonus_p2')::numeric, bonus_p2),
      libur_h_biasa = coalesce((p->>'libur_h_biasa')::int, libur_h_biasa), libur_h_ramai = coalesce((p->>'libur_h_ramai')::int, libur_h_ramai),
      libur_maks = coalesce((p->>'libur_maks')::int, libur_maks), min_kru = coalesce((p->>'min_kru')::int, min_kru)
     where id = 1;
  exception when check_violation or invalid_text_representation or numeric_value_out_of_range or invalid_parameter_value then
    raise exception 'Angka setelan tidak masuk akal (batas bonus 1 harus di bawah batas 2)';
  end;
  select to_jsonb(s) into v_new from pos_settings s where id = 1;
  perform pos__audit('pos_settings', '1', 'sdm', v_old, v_new);
  return pos__sdm_settings();
end $$;

-- ---------- Pemilik: pola mingguan, jadwal, hari khusus ----------
-- p_days: [{dow 1-7, start 'HH:MI', end 'HH:MI'}]; hari yang tidak disebut = libur rutin. Jadwal otomatis mulai hari ini diganti.
create or replace function public.pos_pattern_save(p_user uuid, p_days jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare v_today date := (now() at time zone 'Asia/Makassar')::date; e jsonb;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if not exists (select 1 from kk_staff where user_id = p_user) then raise exception 'Staf tidak ada'; end if;
  if jsonb_typeof(coalesce(p_days, '[]')) <> 'array' then raise exception 'Pola tidak valid'; end if;
  delete from pos_schedule_pattern where user_id = p_user;
  for e in select * from jsonb_array_elements(coalesce(p_days, '[]')) loop
    if coalesce(e->>'dow', '') !~ '^[1-7]$' or coalesce(e->>'start', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       or coalesce(e->>'end', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or e->>'start' = e->>'end' then
      raise exception 'Isi hari dan jam pola dengan benar';
    end if;
    insert into pos_schedule_pattern(user_id, dow, start_time, end_time) values (p_user, (e->>'dow')::int, (e->>'start')::time, (e->>'end')::time)
    on conflict (user_id, dow) do update set start_time = excluded.start_time, end_time = excluded.end_time;
  end loop;
  delete from pos_schedule where user_id = p_user and auto and day >= v_today;
  perform pos__schedule_fill(v_today, 28);
  perform pos__audit('pos_schedule_pattern', p_user::text, 'pola', null, p_days);
end $$;

-- Jadwal satu hari: p_start null = libur hari itu (pengecualian; pola tidak mengisi ulang).
create or replace function public.pos_schedule_save(p_day date, p_user uuid, p_start time, p_end time, p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_day is null or p_user is null then raise exception 'Pilih hari dan staf'; end if;
  if not exists (select 1 from kk_staff where user_id = p_user) then raise exception 'Staf tidak ada'; end if;
  if p_start is not null and (p_end is null or p_end = p_start) then raise exception 'Isi jam selesai'; end if;
  insert into pos_schedule(day, user_id, start_time, end_time, note, off, auto)
  values (p_day, p_user, coalesce(p_start, '00:00'), coalesce(p_end, '00:00'), left(coalesce(p_note, ''), 100), p_start is null, false)
  on conflict (day, user_id) do update set start_time = excluded.start_time, end_time = excluded.end_time,
    note = excluded.note, off = excluded.off, auto = false;
  perform pos__audit('pos_schedule', p_day::text, 'jadwal', null, jsonb_build_object('user', p_user, 'start', p_start, 'end', p_end));
end $$;

create or replace function public.pos_special_day_set(p_day date, p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_day is null then raise exception 'Pilih tanggal'; end if;
  if p_note is null then delete from pos_special_days where day = p_day;
  else insert into pos_special_days(day, note) values (p_day, left(trim(p_note), 60)) on conflict (day) do update set note = excluded.note;
  end if;
  perform pos__audit('pos_special_days', p_day::text, 'hari_khusus', null, jsonb_build_object('note', p_note));
end $$;

-- Kalender 7 hari mulai p_from: semua kru, libur, pengajuan, hari khusus, pola, setelan.
create or replace function public.pos_schedule_week(p_from date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_today date := (now() at time zone 'Asia/Makassar')::date;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_from is null then raise exception 'Pilih tanggal'; end if;
  perform pos__schedule_fill(v_today, greatest(28, p_from + 7 - v_today));
  return jsonb_build_object('from', p_from, 'settings', pos__sdm_settings(),
    'staff', coalesce((select jsonb_agg(jsonb_build_object('user_id', st.user_id, 'name', coalesce(st.name, ''),
        'pattern', coalesce((select jsonb_agg(jsonb_build_object('dow', p.dow, 'start', to_char(p.start_time, 'HH24:MI'), 'end', to_char(p.end_time, 'HH24:MI')) order by p.dow)
                               from pos_schedule_pattern p where p.user_id = st.user_id), '[]'::jsonb)) order by st.name)
      from kk_staff st), '[]'::jsonb),
    'days', (select jsonb_agg(jsonb_build_object('day', g::date, 'ramai', pos__hari_ramai(g::date),
        'special', (select note from pos_special_days where day = g::date),
        'rows', coalesce((select jsonb_agg(jsonb_build_object('user_id', sc.user_id, 'start', to_char(sc.start_time, 'HH24:MI'),
                 'end', to_char(sc.end_time, 'HH24:MI'), 'off', sc.off, 'auto', sc.auto, 'note', sc.note) order by sc.start_time)
               from pos_schedule sc where sc.day = g::date), '[]'::jsonb),
        'leave', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'user_id', l.user_id, 'kind', l.kind, 'status', l.status))
               from pos_leave l where l.day = g::date and l.status <> 'ditolak'), '[]'::jsonb)) order by g)
      from generate_series(p_from, p_from + 6, interval '1 day') g));
end $$;

-- ---------- Libur ----------
-- Kru: ajukan libur/sakit. Terlambat dari batas & bentrok tetap terkirim, ditandai untuk pemilik.
create or replace function public.pos_leave_request(p_day date, p_kind text, p_reason text, p_photo_path text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare st pos_settings; v_today date := (now() at time zone 'Asia/Makassar')::date; v_reason text := left(trim(coalesce(p_reason, '')), 200);
  v_photo text := nullif(trim(coalesce(p_photo_path, '')), ''); v_late boolean; v_clash boolean; v_id bigint; v_butuh int;
begin
  if not kk_is_staff() then raise exception 'Khusus kru'; end if;
  if coalesce(p_kind, '') not in ('libur','sakit') then raise exception 'Pilih libur atau sakit'; end if;
  if p_day is null or p_day < v_today then raise exception 'Pilih tanggal hari ini atau setelahnya'; end if;
  if p_day > v_today + 90 then raise exception 'Paling jauh 90 hari ke depan'; end if;
  if p_kind = 'sakit' then
    if p_day > v_today + 1 then raise exception 'Sakit/darurat hanya untuk hari ini atau besok'; end if;
    if v_photo is null and length(v_reason) < 10 then raise exception 'Sakit/darurat: lampirkan foto atau tulis keterangan (minimal 10 huruf)'; end if;
  end if;
  if v_photo is not null and (not pos__photo_ok(v_photo) or pos__photo_used(v_photo, false)
                              or exists (select 1 from pos_leave where photo_path = v_photo)) then
    raise exception 'Foto bukti tidak valid';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_leave', 0));
  if exists (select 1 from pos_leave where user_id = auth.uid() and day = p_day and status <> 'ditolak') then
    raise exception 'Kamu sudah mengajukan libur untuk tanggal itu';
  end if;
  select * into st from pos_settings where id = 1;
  v_butuh := case when pos__hari_ramai(p_day) then st.libur_h_ramai else st.libur_h_biasa end;
  v_late := p_kind = 'libur' and p_day - v_today < v_butuh;
  v_clash := (select count(*) from pos_leave where day = p_day and status <> 'ditolak') >= st.libur_maks;
  insert into pos_leave(user_id, day, kind, reason, photo_path, late, clash) values (auth.uid(), p_day, p_kind, v_reason, v_photo, v_late, v_clash)
  returning id into v_id;
  perform pos__audit('pos_leave', v_id::text, 'ajukan', null, jsonb_build_object('day', p_day, 'kind', p_kind, 'late', v_late, 'clash', v_clash));
  return jsonb_build_object('id', v_id, 'late', v_late, 'clash', v_clash, 'butuh_hari', v_butuh);
end $$;

-- Pemilik: pengajuan menunggu + 30 hari terakhir.
create or replace function public.pos_leave_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'name', coalesce(st.name, ''), 'day', l.day, 'kind', l.kind,
      'reason', l.reason, 'photo_path', l.photo_path, 'status', l.status, 'late', l.late, 'clash', l.clash, 'created_at', l.created_at,
      'ramai', pos__hari_ramai(l.day),
      'others', (select count(*) from pos_leave o where o.day = l.day and o.id <> l.id and o.status <> 'ditolak'))
      order by l.status <> 'menunggu', l.day, l.id)
    from pos_leave l left join kk_staff st on st.user_id = l.user_id
   where l.status = 'menunggu' or l.created_at > now() - interval '30 days'), '[]'::jsonb);
end $$;

create or replace function public.pos_leave_decide(p_id bigint, p_ok boolean) returns void
language plpgsql security definer set search_path = public as $$
declare l pos_leave;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_ok is null then raise exception 'Pilih setujui atau tolak'; end if;
  update pos_leave set status = case when p_ok then 'ok' else 'ditolak' end, decided_by = auth.uid(), decided_at = now()
   where id = p_id and status = 'menunggu' returning * into l;
  if l.id is null then raise exception 'Pengajuan tidak ada atau sudah diputuskan'; end if;
  if p_ok then
    insert into pos_schedule(day, user_id, start_time, end_time, note, off, auto) values (l.day, l.user_id, '00:00', '00:00', l.kind, true, false)
    on conflict (day, user_id) do update set off = true, auto = false, note = excluded.note;
  end if;
  perform pos__audit('pos_leave', p_id::text, case when p_ok then 'setujui' else 'tolak' end, null, to_jsonb(l));
end $$;

-- ---------- Lembur ----------
-- Pemilik: menit kerja di luar jadwal (>= 15 menit), 35 hari terakhir sampai kemarin, yang belum diputuskan.
create or replace function public.pos_overtime_pending() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_today date := (now() at time zone 'Asia/Makassar')::date;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('user_id', st.user_id, 'name', coalesce(st.name, ''), 'day', w.day,
      'sched_min', w.sched_min, 'worked_min', w.worked_min, 'out_min', w.worked_min - w.in_min) order by w.day, st.name)
    from kk_staff st cross join lateral pos__workdays(st.user_id, v_today - 35, v_today - 1) w
   where w.worked_min - w.in_min >= 15
     and not exists (select 1 from pos_overtime o where o.user_id = st.user_id and o.day = w.day)), '[]'::jsonb);
end $$;

create or replace function public.pos_overtime_decide(p_user uuid, p_day date, p_ok boolean) returns void
language plpgsql security definer set search_path = public as $$
declare v_out int;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_ok is null then raise exception 'Pilih setujui atau tolak'; end if;
  select w.worked_min - w.in_min into v_out from pos__workdays(p_user, p_day, p_day) w;
  if coalesce(v_out, 0) < 15 then raise exception 'Tidak ada jam di luar jadwal hari itu'; end if;
  insert into pos_overtime(user_id, day, minutes, status, decided_by) values (p_user, p_day, v_out, case when p_ok then 'ok' else 'ditolak' end, auth.uid())
  on conflict (user_id, day) do update set minutes = excluded.minutes, status = excluded.status, decided_by = excluded.decided_by, decided_at = now();
  perform pos__audit('pos_overtime', p_user::text || ' ' || p_day::text, case when p_ok then 'setujui' else 'tolak' end, null,
    jsonb_build_object('minutes', v_out));
end $$;

-- ---------- Gaji & ringkasan kru ----------
-- Per kru: jam di dalam jadwal (upah per jam), lembur disetujui (sampai jam normal/hari = upah biasa, di atasnya = tarif lembur),
-- bonus omzet (dibagi menurut menit dibayar hari itu), terlambat, QR diklaim, kas kurang, waste tercatat. Plus bonus per hari.
create or replace function public.pos_payroll(p_from date, p_to date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_from timestamptz; v_to timestamptz; v_today date := (now() at time zone 'Asia/Makassar')::date; st pos_settings;
  v_bonus jsonb; v_share jsonb;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_from is null or p_to is null or p_to < p_from then raise exception 'Rentang tanggal tidak valid'; end if;
  if p_to - p_from + 1 > 62 then raise exception 'Rentang paling panjang 62 hari'; end if;
  perform pos__schedule_fill(v_today, 28);
  select * into st from pos_settings where id = 1;
  v_from := p_from::timestamp at time zone 'Asia/Makassar';
  v_to := (p_to + 1)::timestamp at time zone 'Asia/Makassar';
  select coalesce(jsonb_agg(pos__bonus_day(g::date) order by g), '[]'::jsonb) into v_bonus
    from generate_series(p_from, least(p_to, v_today), interval '1 day') g;
  -- bagian bonus tiap kru: pool hari itu × menit dibayar kru ÷ menit dibayar semua kru hari itu
  select coalesce(jsonb_object_agg(u, b), '{}'::jsonb) into v_share from (
    select m.user_id::text as u, sum((bd->>'paid')::numeric * m.mins / nullif(tot.mins, 0)) as b
      from jsonb_array_elements(v_bonus) bd
      cross join lateral (select s.user_id, pos__paid_min(s.user_id, (bd->>'day')::date) as mins from kk_staff s) m
      cross join lateral (select sum(pos__paid_min(s.user_id, (bd->>'day')::date)) as mins from kk_staff s) tot
     where (bd->>'paid')::numeric > 0
     group by m.user_id) x;
  return jsonb_build_object('from', p_from, 'to', p_to, 'settings', pos__sdm_settings(), 'bonus_days', v_bonus,
    'staff', coalesce((select jsonb_agg(x order by x->>'name') from (
    select jsonb_build_object('user_id', s.user_id, 'name', coalesce(s.name, ''), 'role', s.role, 'hourly', r.hourly,
      'hours', round(pay.in_min / 60.0, 2), 'worked_hours', round(pay.worked_min / 60.0, 2),
      'ot_hours', round(pay.ot_min / 60.0, 2), 'ot_pay', round(pay.ot_lembur * st.lembur_rate / 60.0),
      'ot_pending', pay.ot_pending, 'late', pay.late,
      'base', round((pay.in_min + pay.ot_norm) * coalesce(r.hourly, 0) / 60.0),
      'bonus', round(coalesce((v_share->>s.user_id::text)::numeric, 0)),
      'gross', round((pay.in_min + pay.ot_norm) * coalesce(r.hourly, 0) / 60.0) + round(pay.ot_lembur * st.lembur_rate / 60.0)
               + round(coalesce((v_share->>s.user_id::text)::numeric, 0)),
      'claims', (select jsonb_build_object('issued', count(*), 'claimed', count(*) filter (where kr.claimed_by is not null))
                   from kk_receipts kr join pos_notas n on n.id = kr.pos_nota_id
                  where n.cashier = s.user_id and n.status = 'lunas' and n.client_at >= v_from and n.client_at < v_to),
      'kas_kurang', (select coalesce(sum(least(y.sel, 0)), 0) from (select coalesce(sh.cash_counted, case when sh.forced_at is not null then sh.received_count end)
                      - pos_shift_expected(sh.id) as sel from pos_shifts sh
                     where sh.cashier = s.user_id and not sh.practice and sh.closed_at is not null and sh.opened_at >= v_from and sh.opened_at < v_to) y),
      'waste', (select coalesce(round(sum(-m.qty * coalesce(i.cost_per_unit, 0))), 0) from pos_stock_moves m join pos_ingredients i on i.id = m.ingredient_id
                 where m.kind = 'waste' and m.by_user = s.user_id and m.at >= v_from and m.at < v_to),
      'last', (select jsonb_build_object('kind', a.kind, 'at', a.at) from pos_attendance a where a.user_id = s.user_id order by a.at desc, a.id desc limit 1),
      'schedule', coalesce((select jsonb_agg(jsonb_build_object('day', sc.day, 'start', to_char(sc.start_time, 'HH24:MI'),
          'end', to_char(sc.end_time, 'HH24:MI'), 'off', sc.off) order by sc.day) from pos_schedule sc
          where sc.user_id = s.user_id and sc.day between v_today and v_today + 6), '[]'::jsonb)) as x
      from kk_staff s
      left join pos_pay_rates r on r.user_id = s.user_id
      cross join lateral (
        select coalesce(sum(w.in_min), 0) as in_min, coalesce(sum(w.worked_min), 0) as worked_min,
               coalesce(sum(o.minutes) filter (where o.status = 'ok'), 0) as ot_min,
               coalesce(sum(least(o.minutes, greatest(0, st.lembur_jam_normal * 60 - w.in_min))) filter (where o.status = 'ok'), 0) as ot_norm,
               coalesce(sum(o.minutes - least(o.minutes, greatest(0, st.lembur_jam_normal * 60 - w.in_min))) filter (where o.status = 'ok'), 0) as ot_lembur,
               count(*) filter (where o.status is null and w.worked_min - w.in_min >= 15 and w.day < v_today) as ot_pending,
               count(*) filter (where w.late) as late
          from pos__workdays(s.user_id, p_from, p_to) w
          left join pos_overtime o on o.user_id = s.user_id and o.day = w.day) pay) t), '[]'::jsonb));
end $$;

-- Kru: status absen, jadwal 14 hari (termasuk libur), jam kerja bulan ini, pengajuan libur, aturan libur, hari khusus.
create or replace function public.pos_my_work() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_today date := (now() at time zone 'Asia/Makassar')::date;
  v_bulan timestamptz := date_trunc('month', now() at time zone 'Asia/Makassar')::timestamp at time zone 'Asia/Makassar';
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  perform pos__schedule_fill(v_today, 28);
  return jsonb_build_object(
    'last', (select jsonb_build_object('kind', kind, 'at', at) from pos_attendance where user_id = auth.uid() order by at desc, id desc limit 1),
    'schedule', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'start', to_char(start_time, 'HH24:MI'),
        'end', to_char(end_time, 'HH24:MI'), 'note', note, 'off', off) order by day, start_time)
      from pos_schedule where user_id = auth.uid() and day between v_today and v_today + 13), '[]'::jsonb),
    'hours_month', pos__work_hours(auth.uid(), v_bulan, now()),
    'leave', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'day', day, 'kind', kind, 'status', status, 'late', late, 'clash', clash) order by day)
      from pos_leave where user_id = auth.uid() and day >= v_today - 7), '[]'::jsonb),
    'rules', (select jsonb_build_object('h_biasa', libur_h_biasa, 'h_ramai', libur_h_ramai, 'maks', libur_maks) from pos_settings where id = 1),
    'special', coalesce((select jsonb_agg(day order by day) from pos_special_days where day between v_today and v_today + 90), '[]'::jsonb));
end $$;

do $$ declare f text; begin
  foreach f in array array['public.pos_sdm_set(jsonb)', 'public.pos_pattern_save(uuid, jsonb)', 'public.pos_special_day_set(date, text)',
    'public.pos_schedule_week(date)', 'public.pos_leave_request(date, text, text, text)', 'public.pos_leave_list()',
    'public.pos_leave_decide(bigint, boolean)', 'public.pos_overtime_pending()', 'public.pos_overtime_decide(uuid, date, boolean)',
    'public.pos_payroll(date, date)', 'public.pos_my_work()', 'public.pos_schedule_save(date, uuid, time, time, text)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- ===== Tahap 20 (10 Des 2026): biaya promo (semua yang gratis dihitung) =====
-- Aturan pemilik 10 Des: "Semua yang gratis kita kasih orang itu harus diperhitungkan biar kita tidak rugi."
-- Biaya promo dihitung dari catatan yang sudah ada (tidak mengubah peluang/jumlah hadiah yang live):
--  * baris gratis di nota (voucher TK- ditukar di Kasir) = HPP resep menu itu; sumbernya dari kk_exchanges
--    (tukar poin / kartu cap / ajak teman / bonus posting / ulang tahun);
--  * waste alasan "tester" (Tahap 18) = nilai bahannya;
--  * tiket booth gratis (voucher pemilik / tukar poin) yang dipakai × biaya per struk (setelan, bawaan 0 = belum diisi).
-- Terpisah dari penjualan dan dari waste biasa. Anggaran promo per bulan = persen omzet (bawaan 4%, usulan 3–5%).
-- HPP dibaca dari resep & harga bahan di database (tidak ada angka HPP di repo). Batalkan: kasir/batal-tahap20.sql.
alter table public.pos_settings add column if not exists promo_budget_pct numeric not null default 4 check (promo_budget_pct between 0 and 50);
alter table public.pos_settings add column if not exists promo_struk_hpp int not null default 0 check (promo_struk_hpp between 0 and 1000000);

-- HPP satu porsi menu dari resep × harga bahan sekarang. Internal.
create or replace function public.pos__hpp_variant(p_variant bigint) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(r.qty * coalesce(i.cost_per_unit, 0)), 0) from pos_recipes r join pos_ingredients i on i.id = r.ingredient_id
   where r.variant_id = p_variant
$$;
revoke execute on function public.pos__hpp_variant(bigint) from public, anon, authenticated;

-- Sumber voucher dari jenis & nama hadiah (nama dibuat kk__give_bonus: "... · kartu cap" dst.). Internal.
create or replace function public.pos__promo_sumber(p_kind text, p_item text) returns text
language sql immutable set search_path = public as $$
  select case when p_kind = 'hadiah' then 'tukar_poin'
              when p_item like '%· kartu cap' then 'cap'
              when p_item like '%· ajak %' then 'ajak'
              when p_item like '%· bonus posting' then 'posting'
              when p_item like '%· ulang tahun' then 'ultah'
              when p_item like '%· Mahjong%' then 'mahjong'
              else 'lain' end
$$;
revoke execute on function public.pos__promo_sumber(text, text) from public, anon, authenticated;

-- Biaya promo dalam rentang [p_from, p_to): per sumber, total, omzet, anggaran, status. Internal.
create or replace function public.pos__promo(p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare st pos_settings; v_rows jsonb; v_booth jsonb := '[]'; v_total bigint; v_omzet bigint; v_budget numeric; v_hari numeric;
begin
  select * into st from pos_settings where id = 1;
  with x as (
    select pos__promo_sumber(e.kind, e.item) as sumber, l.qty as n, l.qty * pos__hpp_variant(l.variant_id) as v
      from pos_notas n join pos_nota_lines l on l.nota_id = n.id and l.free
      left join kk_exchanges e on e.used_nota = n.no
     where n.status = 'lunas' and n.client_at >= p_from and n.client_at < p_to
    union all
    select 'tester', 1, -m.qty * coalesce(i.cost_per_unit, 0) from pos_stock_moves m join pos_ingredients i on i.id = m.ingredient_id
     where m.kind = 'waste' and m.reason = 'tester' and m.at >= p_from and m.at < p_to)
  select coalesce(jsonb_agg(jsonb_build_object('sumber', sumber, 'n', n, 'value', v)), '[]') into v_rows
    from (select sumber, sum(n)::int as n, round(sum(v))::bigint as v from x group by sumber) g;
  if to_regclass('public.booth_tickets') is not null then
    execute $q$select coalesce(jsonb_agg(jsonb_build_object('sumber', s, 'n', c, 'value', c * $3)), '[]')
                 from (select case when method = 'voucher' then 'booth_voucher' else 'booth_poin' end as s, count(*)::int as c
                         from booth_tickets where method in ('voucher', 'poin') and status = 'dipakai'
                          and used_at >= $1 and used_at < $2 group by 1) b$q$
      into v_booth using p_from, p_to, st.promo_struk_hpp;
  end if;
  v_rows := v_rows || v_booth;
  select coalesce(sum((e->>'value')::bigint), 0) into v_total from jsonb_array_elements(v_rows) e;
  select coalesce(sum(total), 0) into v_omzet from pos_notas where status = 'lunas' and client_at >= p_from and client_at < p_to;
  v_budget := round(v_omzet * st.promo_budget_pct / 100);
  return jsonb_build_object('total', v_total, 'omzet', v_omzet, 'budget_pct', st.promo_budget_pct, 'budget', v_budget,
    'struk_hpp', st.promo_struk_hpp,
    'pct_omzet', case when v_omzet > 0 then round(v_total * 100.0 / v_omzet, 1) end,
    'status', case when v_total = 0 then 'ok' when v_budget <= 0 then 'merah'
                   when v_total > v_budget then 'merah' when v_total >= v_budget * 0.8 then 'kuning' else 'ok' end,
    'sumber', (select coalesce(jsonb_agg(e order by (e->>'value')::bigint desc, e->>'sumber'), '[]') from jsonb_array_elements(v_rows) e));
end $$;
revoke execute on function public.pos__promo(timestamptz, timestamptz) from public, anon, authenticated;

-- Pemilik: biaya promo rentang tanggal WITA (maks 366 hari).
create or replace function public.pos_promo_report(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_from is null or p_to is null or p_to < p_from then raise exception 'Pilih tanggal awal dan akhir'; end if;
  if p_to - p_from + 1 > 366 then raise exception 'Rentang paling panjang 366 hari'; end if;
  return jsonb_build_object('from', p_from, 'to', p_to)
    || pos__promo(p_from::timestamp at time zone 'Asia/Makassar', (p_to + 1)::timestamp at time zone 'Asia/Makassar');
end $$;

-- Pemilik: anggaran promo (persen omzet) dan biaya per struk booth.
create or replace function public.pos_promo_set(p_pct numeric, p_struk int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_pct is null or p_pct < 0 or p_pct > 50 then raise exception 'Anggaran promo 0 sampai 50 persen'; end if;
  if p_struk is null or p_struk < 0 or p_struk > 1000000 then raise exception 'Biaya per struk tidak valid'; end if;
  update pos_settings set promo_budget_pct = p_pct, promo_struk_hpp = p_struk where id = 1;
  perform pos__audit('pos_settings', '1', 'promo', null, jsonb_build_object('pct', p_pct, 'struk', p_struk));
end $$;

do $$ declare f text; begin
  foreach f in array array['public.pos_promo_report(date, date)', 'public.pos_promo_set(numeric, int)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- ===== Tahap 21 (10 Des 2026): lubang biaya promo ditutup (keputusan pemilik "Oke gas aja" lewat PUSAT) =====
--  1. Menu tersembunyi "Es teh (hadiah)" (kategori Hadiah): untuk voucher es teh (ajak teman, bonus posting, Mahjong) supaya
--     stok & HPP terpotong. Tidak tampil di menu online; di nota hanya boleh sebagai baris gratis voucher. Resep PERKIRAAN,
--     ubah di Stok → Resep.
--  2. Tester: kasir maksimal 5 per shift (setelan tester_max_shift); berikutnya menunggu persetujuan pemilik di tab Setujui.
--  3. Biaya struk booth bawaan Rp250 (perkiraan sampai pemilik mengirim harga & panjang gulungan kertas).
--  (Kuota bonus posting 30/bulan ada di kolam/setup.sql.) Batalkan: kasir/batal-tahap21.sql.
alter table public.pos_settings add column if not exists tester_max_shift int not null default 5 check (tester_max_shift between 0 and 100);
alter table public.pos_settings add column if not exists promo_struk_perkiraan boolean not null default true;
update public.pos_settings set promo_struk_hpp = 250 where id = 1 and promo_struk_hpp = 0 and promo_struk_perkiraan;

-- Menu hadiah: buat sekali bila belum ada (nama unik). Harga Rp5.000 hanya penanda; di nota selalu Rp0 (baris voucher).
do $$ declare v_item bigint; v_var bigint; begin
  select id into v_item from public.pos_items where name = 'Es teh (hadiah)';
  if v_item is null then
    insert into public.pos_items(name, category, sort, active, description)
    values ('Es teh (hadiah)', 'Hadiah', 999, true, 'Khusus voucher hadiah · resep perkiraan') returning id into v_item;
  end if;
  select id into v_var from public.pos_variants where item_id = v_item order by id limit 1;
  if v_var is null then
    insert into public.pos_variants(item_id, name, price, active) values (v_item, 'SIZE M', 5000, true) returning id into v_var;
  end if;
  if not exists (select 1 from public.pos_recipes where variant_id = v_var) then
    insert into public.pos_recipes(variant_id, ingredient_id, qty)
    select v_var, g.id, x.qty from (values ('Konsentrat teh', 100), ('Gula cair', 10), ('Es batu 14 oz', 1), ('Cup 14 oz sablon', 1),
                                           ('Cup 14 oz set', 1), ('Seal cup (press)', 1), ('Sedotan', 1)) x(nama, qty)
      join public.pos_ingredients g on g.name = x.nama
     -- hanya bahan yang sudah dipakai menu lain: tidak menambah daftar hitung stok tutup toko
     where exists (select 1 from public.pos_recipes r2 where r2.ingredient_id = g.id);
  end if;
end $$;

-- Baris menu kategori Hadiah hanya boleh sebagai baris gratis (voucher). Berlaku juga untuk nota offline.
create or replace function public.pos__hadiah_line_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not new.free and exists (select 1 from pos_variants v join pos_items i on i.id = v.item_id where v.id = new.variant_id and i.category = 'Hadiah') then
    raise exception 'Es teh (hadiah) hanya untuk voucher. Masukkan kode voucher TK- dan taruh menu hadiah di baris pertama.';
  end if;
  return new;
end $$;
revoke execute on function public.pos__hadiah_line_guard() from public, anon, authenticated;
drop trigger if exists pos_hadiah_line_guard on public.pos_nota_lines;
create trigger pos_hadiah_line_guard before insert on public.pos_nota_lines for each row execute function public.pos__hadiah_line_guard();

-- Menu online tanpa kategori Hadiah.
create or replace function public.pos_public_menu() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'items', coalesce((select jsonb_agg(jsonb_build_object('name', i.name, 'category', i.category, 'description', i.description,
        'variants', (select jsonb_agg(jsonb_build_object('name', x.name, 'price', x.price) order by x.price, x.id)
                       from pos_variants x where x.item_id = i.id and x.active)) order by i.sort, i.id)
      from pos_items i where i.active and i.category is distinct from 'Hadiah'
        and exists (select 1 from pos_variants x where x.item_id = i.id and x.active)), '[]'::jsonb),
    'options', coalesce((select jsonb_agg(jsonb_build_object('grp', o.grp, 'name', o.name, 'price', o.price) order by o.sort, o.id)
      from pos_options o where o.active), '[]'::jsonb))
$$;
create or replace function public.pos_public_order_menu() returns jsonb
language sql stable security definer set search_path = public as $$
  with so as (select pos__sold_out() as ids),
       op as (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'grp', o.grp, 'name', o.name, 'price', o.price,
                'single', o.single) order by o.sort, o.id), '[]'::jsonb) as j from pos_options o where o.active)
  select coalesce(jsonb_agg(jsonb_build_object('name', i.name, 'category', i.category, 'description', i.description,
      'options', case when i.has_options then op.j else '[]'::jsonb end,
      'variants', (select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'price', x.price,
                     'sold_out', x.id = any(so.ids)) order by x.price, x.id)
                     from pos_variants x where x.item_id = i.id and x.active)) order by i.sort, i.id), '[]'::jsonb)
    from pos_items i cross join so cross join op
   where i.active and i.category is distinct from 'Hadiah' and exists (select 1 from pos_variants x where x.item_id = i.id and x.active)
$$;

-- Tester di atas batas: menunggu pemilik. Disetujui = stok dipotong (waste tester); ditolak = tidak dicatat (jadi selisih).
create table if not exists public.pos_waste_requests(
  id bigserial primary key,
  shift_id bigint references public.pos_shifts(id),
  user_id uuid not null,
  items jsonb not null,
  note text,
  photo_path text not null,
  value bigint not null default 0,
  status text not null default 'menunggu' check (status in ('menunggu','ok','ditolak')),
  created_at timestamptz not null default now(),
  decided_by uuid,
  decided_at timestamptz
);
alter table public.pos_waste_requests enable row level security;
revoke all on table public.pos_waste_requests from public, anon, authenticated;
grant select, insert, update, delete on table public.pos_waste_requests to service_role;
revoke all on sequence public.pos_waste_requests_id_seq from public, anon, authenticated;
grant usage, select on sequence public.pos_waste_requests_id_seq to service_role;

create or replace function public.pos_waste_record(p_variant bigint, p_ingredient bigint, p_qty numeric,
  p_reason text, p_note text, p_photo_path text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_owner boolean := kk_owner_mfa(); v_photo text := nullif(trim(coalesce(p_photo_path, '')), '');
  v_note text := nullif(left(trim(coalesce(p_note, '')), 200), ''); v_shift bigint; v_at timestamptz := clock_timestamp();
  v_items jsonb; v_value bigint; v_n int; v_req bigint;
begin
  if not v_owner and not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if (p_variant is null) = (p_ingredient is null) then raise exception 'Pilih satu: menu atau bahan'; end if;
  if coalesce(p_reason, '') not in ('tumpah','basi','tester','gagal','lainnya') then raise exception 'Pilih alasan waste'; end if;
  if p_reason = 'lainnya' and length(coalesce(v_note, '')) < 3 then raise exception 'Tulis alasannya (minimal 3 huruf)'; end if;
  if p_qty is null or p_qty <= 0 then raise exception 'Jumlah tidak valid'; end if;
  if p_variant is not null and (p_qty > 50 or p_qty <> trunc(p_qty)) then raise exception 'Jumlah gelas 1 sampai 50'; end if;
  if p_ingredient is not null and p_qty > 100000 then raise exception 'Jumlah bahan terlalu besar'; end if;
  if v_photo is null then raise exception 'Foto wajib'; end if;
  if not pos__photo_ok(v_photo) then raise exception 'Foto bukti tidak ditemukan'; end if;
  if pos__photo_used(v_photo, false) or exists (select 1 from pos_waste_requests where photo_path = v_photo) then
    raise exception 'Foto bukti sudah dipakai';
  end if;
  select id into v_shift from pos_shifts where cashier = auth.uid() and closed_at is null order by opened_at desc, id desc limit 1;
  if v_shift is null and not v_owner then raise exception 'Buka shift dulu'; end if;
  if p_variant is not null then
    if not exists (select 1 from pos_variants where id = p_variant) then raise exception 'Menu tidak ada'; end if;
    select jsonb_agg(jsonb_build_object('ing', ingredient_id, 'qty', qty * p_qty)) into v_items from pos_recipes where variant_id = p_variant;
    if v_items is null then raise exception 'Menu ini belum punya resep. Pilih bahannya satu per satu.'; end if;
    v_note := left(concat_ws(' · ', (select i.name || ' ' || v.name || ' × ' || p_qty::int from pos_variants v
                                       join pos_items i on i.id = v.item_id where v.id = p_variant), v_note), 200);
  else
    if not exists (select 1 from pos_ingredients where id = p_ingredient and active) then raise exception 'Bahan tidak ada'; end if;
    v_items := jsonb_build_array(jsonb_build_object('ing', p_ingredient, 'qty', p_qty));
  end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_stock', 0));
  select coalesce(round(sum((x->>'qty')::numeric * coalesce(i.cost_per_unit, 0))), 0)::bigint into v_value
    from jsonb_array_elements(v_items) x join pos_ingredients i on i.id = (x->>'ing')::bigint;
  -- Tester (pemilik 10 Des): kasir maksimal N per shift (bawaan 5); berikutnya menunggu persetujuan pemilik, stok belum dipotong.
  if p_reason = 'tester' and not v_owner then
    select count(distinct m.at) + (select count(*) from pos_waste_requests q where q.shift_id = v_shift and q.status = 'menunggu') into v_n
      from pos_stock_moves m where m.kind = 'waste' and m.reason = 'tester'
       and m.at >= (select opened_at from pos_shifts where id = v_shift);
    if v_n >= (select tester_max_shift from pos_settings where id = 1) then
      insert into pos_waste_requests(shift_id, user_id, items, note, photo_path, value) values (v_shift, auth.uid(), v_items, v_note, v_photo, v_value)
      returning id into v_req;
      perform pos__audit('pos_waste_requests', v_req::text, 'ajukan', null, jsonb_build_object('items', v_items, 'value', v_value));
      -- nilai rupiah hanya untuk pemilik (privasi keuangan, 16 Des 2026)
      return jsonb_build_object('ok', true, 'pending', true, 'n', jsonb_array_length(v_items))
             || case when v_owner then jsonb_build_object('value', v_value) else '{}'::jsonb end;
    end if;
  end if;
  insert into pos_stock_moves(ingredient_id, kind, qty, note, reason, photo_path, by_user, source, at)
  select (x->>'ing')::bigint, 'waste', -(x->>'qty')::numeric, v_note, p_reason, v_photo, auth.uid(), 'app', v_at
    from jsonb_array_elements(v_items) x;
  perform pos__audit('pos_stock_moves', null, 'waste', null,
    jsonb_build_object('shift_id', v_shift, 'variant', p_variant, 'ingredient', p_ingredient, 'qty', p_qty,
                       'reason', p_reason, 'note', v_note, 'items', v_items, 'value', v_value));
  return jsonb_build_object('ok', true, 'n', jsonb_array_length(v_items))
         || case when v_owner then jsonb_build_object('value', v_value) else '{}'::jsonb end;
end $$;

create or replace function public.pos_waste_request_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'name', coalesce(st.name, ''), 'note', q.note, 'value', q.value,
      'photo_path', q.photo_path, 'created_at', q.created_at,
      'items', (select jsonb_agg(jsonb_build_object('name', g.name, 'unit', g.unit, 'qty', (x->>'qty')::numeric))
                  from jsonb_array_elements(q.items) x join pos_ingredients g on g.id = (x->>'ing')::bigint)) order by q.created_at)
    from pos_waste_requests q left join kk_staff st on st.user_id = q.user_id where q.status = 'menunggu'), '[]'::jsonb);
end $$;

create or replace function public.pos_waste_request_decide(p_id bigint, p_ok boolean) returns void
language plpgsql security definer set search_path = public as $$
declare q pos_waste_requests;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_ok is null then raise exception 'Pilih setujui atau tolak'; end if;
  update pos_waste_requests set status = case when p_ok then 'ok' else 'ditolak' end, decided_by = auth.uid(), decided_at = now()
   where id = p_id and status = 'menunggu' returning * into q;
  if q.id is null then raise exception 'Pengajuan tidak ada atau sudah diputuskan'; end if;
  if p_ok then
    perform pg_advisory_xact_lock(hashtextextended('pos_stock', 0));
    insert into pos_stock_moves(ingredient_id, kind, qty, note, reason, photo_path, by_user, source, at)
    select (x->>'ing')::bigint, 'waste', -(x->>'qty')::numeric, left(concat_ws(' · ', q.note, 'tester disetujui pemilik'), 200), 'tester',
           q.photo_path, q.user_id, 'app', clock_timestamp()
      from jsonb_array_elements(q.items) x;
  end if;
  perform pos__audit('pos_waste_requests', p_id::text, case when p_ok then 'setujui' else 'tolak' end, null, to_jsonb(q));
end $$;

-- Pemilik: batas tester per shift.
create or replace function public.pos_tester_max_set(p_max int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_max is null or p_max < 0 or p_max > 100 then raise exception 'Batas tester 0 sampai 100'; end if;
  update pos_settings set tester_max_shift = p_max where id = 1;
  perform pos__audit('pos_settings', '1', 'tester_max', null, jsonb_build_object('max', p_max));
end $$;

-- pos_promo_set: biaya struk yang diisi pemilik bukan perkiraan lagi.
create or replace function public.pos_promo_set(p_pct numeric, p_struk int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_pct is null or p_pct < 0 or p_pct > 50 then raise exception 'Anggaran promo 0 sampai 50 persen'; end if;
  if p_struk is null or p_struk < 0 or p_struk > 1000000 then raise exception 'Biaya per struk tidak valid'; end if;
  update pos_settings set promo_budget_pct = p_pct,
         promo_struk_perkiraan = promo_struk_perkiraan and p_struk = promo_struk_hpp, promo_struk_hpp = p_struk where id = 1;
  perform pos__audit('pos_settings', '1', 'promo', null, jsonb_build_object('pct', p_pct, 'struk', p_struk));
end $$;

do $$ declare f text; begin
  foreach f in array array['public.pos_waste_request_list()', 'public.pos_waste_request_decide(bigint, boolean)', 'public.pos_tester_max_set(int)',
    'public.pos_waste_record(bigint, bigint, numeric, text, text, text)', 'public.pos_promo_set(numeric, int)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

create or replace function public.pos_promo_report(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_from is null or p_to is null or p_to < p_from then raise exception 'Pilih tanggal awal dan akhir'; end if;
  if p_to - p_from + 1 > 366 then raise exception 'Rentang paling panjang 366 hari'; end if;
  return jsonb_build_object('from', p_from, 'to', p_to,
      'struk_perkiraan', (select promo_struk_perkiraan from pos_settings where id = 1),
      'tester_max_shift', (select tester_max_shift from pos_settings where id = 1))
    || pos__promo(p_from::timestamp at time zone 'Asia/Makassar', (p_to + 1)::timestamp at time zone 'Asia/Makassar');
end $$;

-- ===== Tahap 22 (15 Des 2026): batas libur per kru per bulan + rekap libur =====
-- Pemilik 15 Des (lewat PUSAT): "aku nih kan nge batasin mereka libur 4 kali dalam 1 bulan masing masing".
-- Dihitung per bulan kalender dari tanggal liburnya; yang ditolak tidak dihitung; yang menunggu ikut dihitung
-- (supaya tidak bisa mengajukan 6 sekaligus). Sakit/darurat ikut dihitung hanya bila libur_bulan_sakit = true.
alter table public.pos_settings add column if not exists libur_bulan int not null default 4 check (libur_bulan between 0 and 31);
alter table public.pos_settings add column if not exists libur_bulan_sakit boolean not null default false;
alter table public.pos_settings add column if not exists libur_bawa_sisa boolean not null default false;
-- Potongan gaji per hari libur di atas jatah (Rp). 0 = libur lebih ditolak (tidak bisa diajukan).
alter table public.pos_settings add column if not exists libur_potong int not null default 0 check (libur_potong between 0 and 1000000);
-- Jatah khusus per kru (kosong = pakai jatah umum pos_settings.libur_bulan). 0 = tanpa batas.
create table if not exists public.pos_libur_jatah(
  user_id uuid primary key references auth.users(id) on delete cascade,
  jatah int not null check (jatah between 0 and 31),
  updated_by uuid, updated_at timestamptz not null default now());
alter table public.pos_libur_jatah enable row level security;
revoke all on public.pos_libur_jatah from public, anon, authenticated;

create or replace function public.pos__libur_terpakai(p_user uuid, p_day date) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from pos_leave l cross join pos_settings s
   where s.id = 1 and l.user_id = p_user and l.status <> 'ditolak'
     and date_trunc('month', l.day) = date_trunc('month', p_day) and (l.kind = 'libur' or s.libur_bulan_sakit)
$$;
revoke execute on function public.pos__libur_terpakai(uuid, date) from public, anon, authenticated;

-- Jatah libur kru untuk bulan tanggal itu (0 = tanpa batas). Bila libur_bawa_sisa: + sisa bulan sebelumnya (hanya 1 bulan).
create or replace function public.pos__libur_jatah(p_user uuid, p_day date) returns int
language sql stable security definer set search_path = public as $$
  select case when d.dasar = 0 then 0
              when s.libur_bawa_sisa then d.dasar + greatest(d.dasar - pos__libur_terpakai(p_user, (date_trunc('month', p_day) - interval '1 day')::date), 0)
              else d.dasar end
    from pos_settings s cross join lateral (select coalesce((select jatah from pos_libur_jatah where user_id = p_user), s.libur_bulan) as dasar) d
   where s.id = 1
$$;
revoke execute on function public.pos__libur_jatah(uuid, date) from public, anon, authenticated;

-- Hari libur disetujui yang melewati jatah bulan itu (urut tanggal), dalam rentang p_from..p_to.
-- Dihitung ulang tiap kali, jadi libur lain yang ditolak belakangan ikut membuat hari ini tidak lagi "lebih".
create or replace function public.pos__libur_lebih(p_user uuid, p_from date, p_to date) returns setof date
language sql stable security definer set search_path = public as $$
  select x.day from (
    select l.day, row_number() over (partition by date_trunc('month', l.day) order by l.day, l.id) as n, pos__libur_jatah(p_user, l.day) as jatah
      from pos_leave l cross join pos_settings s
     where s.id = 1 and l.user_id = p_user and l.status = 'ok' and (l.kind = 'libur' or s.libur_bulan_sakit)
       and l.day >= date_trunc('month', p_from)::date and l.day <= p_to) x
   where x.jatah > 0 and x.n > x.jatah and x.day >= p_from
$$;
revoke execute on function public.pos__libur_lebih(uuid, date, date) from public, anon, authenticated;

-- Pemilik: jatah khusus satu kru (null = kembali ke jatah umum).
create or replace function public.pos_libur_jatah_set(p_user uuid, p_jatah int) returns void
language plpgsql security definer set search_path = public as $$
declare v_old int;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if not exists (select 1 from kk_staff where user_id = p_user) then raise exception 'Staf tidak ada'; end if;
  if p_jatah is not null and (p_jatah < 0 or p_jatah > 31) then raise exception 'Jatah libur 0 sampai 31 hari'; end if;
  select jatah into v_old from pos_libur_jatah where user_id = p_user;
  if p_jatah is null then delete from pos_libur_jatah where user_id = p_user;
  else insert into pos_libur_jatah(user_id, jatah, updated_by) values (p_user, p_jatah, auth.uid())
       on conflict (user_id) do update set jatah = excluded.jatah, updated_by = excluded.updated_by, updated_at = now();
  end if;
  perform pos__audit('pos_libur_jatah', p_user::text, 'ubah', jsonb_build_object('jatah', v_old), jsonb_build_object('jatah', p_jatah));
end $$;
revoke execute on function public.pos_libur_jatah_set(uuid, int) from public, anon;
grant execute on function public.pos_libur_jatah_set(uuid, int) to authenticated;

create or replace function public.pos__sdm_settings() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('lembur_rate', lembur_rate, 'lembur_jam_normal', lembur_jam_normal, 'telat_menit', telat_menit,
    'bonus_on', bonus_on, 'bonus_mode', bonus_mode, 'bonus_t1', bonus_t1, 'bonus_p1', bonus_p1, 'bonus_t2', bonus_t2, 'bonus_p2', bonus_p2,
    'libur_h_biasa', libur_h_biasa, 'libur_h_ramai', libur_h_ramai, 'libur_maks', libur_maks, 'libur_bulan', libur_bulan, 'libur_bulan_sakit', libur_bulan_sakit, 'libur_bawa_sisa', libur_bawa_sisa, 'libur_potong', libur_potong, 'min_kru', min_kru,
    'open_from', to_jsonb(s)->'open_from', 'open_to', to_jsonb(s)->'open_to')
    from pos_settings s where id = 1
$$;
revoke execute on function public.pos__sdm_settings() from public, anon, authenticated;

create or replace function public.pos_sdm_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_old jsonb; k text; v_new jsonb;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'Isian tidak valid'; end if;
  for k in select jsonb_object_keys(p) loop
    if k not in ('lembur_rate','lembur_jam_normal','telat_menit','bonus_on','bonus_mode','bonus_t1','bonus_p1','bonus_t2','bonus_p2',
                 'libur_h_biasa','libur_h_ramai','libur_maks','min_kru','libur_bulan','libur_bulan_sakit','libur_bawa_sisa','libur_potong') then raise exception 'Setelan % tidak dikenal', k; end if;
    if jsonb_typeof(p->k) = 'null' then raise exception 'Setelan % tidak boleh kosong', k; end if;
  end loop;
  select to_jsonb(s) into v_old from pos_settings s where id = 1;
  begin
    update pos_settings set
      lembur_rate = coalesce((p->>'lembur_rate')::int, lembur_rate),
      lembur_jam_normal = coalesce((p->>'lembur_jam_normal')::numeric, lembur_jam_normal),
      telat_menit = coalesce((p->>'telat_menit')::int, telat_menit),
      bonus_on = coalesce((p->>'bonus_on')::boolean, bonus_on),
      bonus_mode = coalesce(p->>'bonus_mode', bonus_mode),
      bonus_t1 = coalesce((p->>'bonus_t1')::int, bonus_t1), bonus_p1 = coalesce((p->>'bonus_p1')::numeric, bonus_p1),
      bonus_t2 = coalesce((p->>'bonus_t2')::int, bonus_t2), bonus_p2 = coalesce((p->>'bonus_p2')::numeric, bonus_p2),
      libur_h_biasa = coalesce((p->>'libur_h_biasa')::int, libur_h_biasa), libur_h_ramai = coalesce((p->>'libur_h_ramai')::int, libur_h_ramai),
      libur_maks = coalesce((p->>'libur_maks')::int, libur_maks), min_kru = coalesce((p->>'min_kru')::int, min_kru),
      libur_bulan = coalesce((p->>'libur_bulan')::int, libur_bulan),
      libur_bulan_sakit = coalesce((p->>'libur_bulan_sakit')::boolean, libur_bulan_sakit),
      libur_bawa_sisa = coalesce((p->>'libur_bawa_sisa')::boolean, libur_bawa_sisa),
      libur_potong = coalesce((p->>'libur_potong')::int, libur_potong)
     where id = 1;
  exception when check_violation or invalid_text_representation or numeric_value_out_of_range or invalid_parameter_value then
    raise exception 'Angka setelan tidak masuk akal (batas bonus 1 harus di bawah batas 2)';
  end;
  select to_jsonb(s) into v_new from pos_settings s where id = 1;
  perform pos__audit('pos_settings', '1', 'sdm', v_old, v_new);
  return pos__sdm_settings();
end $$;

create or replace function public.pos_leave_request(p_day date, p_kind text, p_reason text, p_photo_path text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare st pos_settings; v_today date := (now() at time zone 'Asia/Makassar')::date; v_reason text := left(trim(coalesce(p_reason, '')), 200);
  v_photo text := nullif(trim(coalesce(p_photo_path, '')), ''); v_late boolean; v_clash boolean; v_id bigint; v_butuh int; v_pakai int; v_jatah int; v_lebih boolean;
begin
  if not kk_is_staff() then raise exception 'Khusus kru'; end if;
  if coalesce(p_kind, '') not in ('libur','sakit') then raise exception 'Pilih libur atau sakit'; end if;
  if p_day is null or p_day < v_today then raise exception 'Pilih tanggal hari ini atau setelahnya'; end if;
  if p_day > v_today + 90 then raise exception 'Paling jauh 90 hari ke depan'; end if;
  if p_kind = 'sakit' then
    if p_day > v_today + 1 then raise exception 'Sakit/darurat hanya untuk hari ini atau besok'; end if;
    if v_photo is null and length(v_reason) < 10 then raise exception 'Sakit/darurat: lampirkan foto atau tulis keterangan (minimal 10 huruf)'; end if;
  end if;
  if v_photo is not null and (not pos__photo_ok(v_photo) or pos__photo_used(v_photo, false)
                              or exists (select 1 from pos_leave where photo_path = v_photo)) then
    raise exception 'Foto bukti tidak valid';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_leave', 0));
  if exists (select 1 from pos_leave where user_id = auth.uid() and day = p_day and status <> 'ditolak') then
    raise exception 'Kamu sudah mengajukan libur untuk tanggal itu';
  end if;
  select * into st from pos_settings where id = 1;
  v_pakai := pos__libur_terpakai(auth.uid(), p_day);
  v_jatah := pos__libur_jatah(auth.uid(), p_day);
  v_lebih := v_jatah > 0 and (p_kind = 'libur' or st.libur_bulan_sakit) and v_pakai >= v_jatah;
  if v_lebih and st.libur_potong = 0 then
    raise exception 'Libur bulan % sudah % dari %. Pilih tanggal di bulan lain, atau bicarakan dengan pemilik.', to_char(p_day, 'MM/YYYY'), v_pakai, v_jatah;
  end if;
  v_butuh := case when pos__hari_ramai(p_day) then st.libur_h_ramai else st.libur_h_biasa end;
  v_late := p_kind = 'libur' and p_day - v_today < v_butuh;
  v_clash := (select count(*) from pos_leave where day = p_day and status <> 'ditolak') >= st.libur_maks;
  insert into pos_leave(user_id, day, kind, reason, photo_path, late, clash) values (auth.uid(), p_day, p_kind, v_reason, v_photo, v_late, v_clash)
  returning id into v_id;
  perform pos__audit('pos_leave', v_id::text, 'ajukan', null, jsonb_build_object('day', p_day, 'kind', p_kind, 'late', v_late, 'clash', v_clash));
  return jsonb_build_object('id', v_id, 'late', v_late, 'clash', v_clash, 'butuh_hari', v_butuh, 'lebih', v_lebih, 'potong', case when v_lebih then st.libur_potong else 0 end);
end $$;

create or replace function public.pos_leave_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'name', coalesce(st.name, ''), 'day', l.day, 'kind', l.kind,
      'reason', l.reason, 'photo_path', l.photo_path, 'status', l.status, 'late', l.late, 'clash', l.clash, 'created_at', l.created_at,
      'ramai', pos__hari_ramai(l.day), 'terpakai', pos__libur_terpakai(l.user_id, l.day), 'jatah', pos__libur_jatah(l.user_id, l.day), 'potong', (select libur_potong from pos_settings where id = 1),
      'others', (select count(*) from pos_leave o where o.day = l.day and o.id <> l.id and o.status <> 'ditolak'))
      order by l.status <> 'menunggu', l.day, l.id)
    from pos_leave l left join kk_staff st on st.user_id = l.user_id
   where l.status = 'menunggu' or l.created_at > now() - interval '30 days'), '[]'::jsonb);
end $$;

create or replace function public.pos_my_work() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_today date := (now() at time zone 'Asia/Makassar')::date;
  v_bulan timestamptz := date_trunc('month', now() at time zone 'Asia/Makassar')::timestamp at time zone 'Asia/Makassar';
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  perform pos__schedule_fill(v_today, 28);
  return jsonb_build_object(
    'last', (select jsonb_build_object('kind', kind, 'at', at) from pos_attendance where user_id = auth.uid() order by at desc, id desc limit 1),
    'schedule', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'start', to_char(start_time, 'HH24:MI'),
        'end', to_char(end_time, 'HH24:MI'), 'note', note, 'off', off) order by day, start_time)
      from pos_schedule where user_id = auth.uid() and day between v_today and v_today + 13), '[]'::jsonb),
    'hours_month', pos__work_hours(auth.uid(), v_bulan, now()),
    'leave', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'day', day, 'kind', kind, 'status', status, 'late', late, 'clash', clash) order by day)
      from pos_leave where user_id = auth.uid() and day >= v_today - 7), '[]'::jsonb),
    'rules', (select jsonb_build_object('h_biasa', libur_h_biasa, 'h_ramai', libur_h_ramai, 'maks', libur_maks) from pos_settings where id = 1),
    'kuota', (select jsonb_build_object('sakit', libur_bulan_sakit, 'potong', libur_potong, 'bulan',
        (select jsonb_object_agg(to_char(b, 'YYYY-MM'), jsonb_build_object('pakai', pos__libur_terpakai(auth.uid(), b::date), 'maks', pos__libur_jatah(auth.uid(), b::date)))
           from generate_series(date_trunc('month', v_today), date_trunc('month', v_today + 90), interval '1 month') b))
      from pos_settings where id = 1),
    'special', coalesce((select jsonb_agg(day order by day) from pos_special_days where day between v_today and v_today + 90), '[]'::jsonb));
end $$;

-- Gaji: hari libur lebih dari jatah dipotong libur_potong per hari (baris tersendiri di slip).
create or replace function public.pos_payroll(p_from date, p_to date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_from timestamptz; v_to timestamptz; v_today date := (now() at time zone 'Asia/Makassar')::date; st pos_settings;
  v_bonus jsonb; v_share jsonb;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_from is null or p_to is null or p_to < p_from then raise exception 'Rentang tanggal tidak valid'; end if;
  if p_to - p_from + 1 > 62 then raise exception 'Rentang paling panjang 62 hari'; end if;
  perform pos__schedule_fill(v_today, 28);
  select * into st from pos_settings where id = 1;
  v_from := p_from::timestamp at time zone 'Asia/Makassar';
  v_to := (p_to + 1)::timestamp at time zone 'Asia/Makassar';
  select coalesce(jsonb_agg(pos__bonus_day(g::date) order by g), '[]'::jsonb) into v_bonus
    from generate_series(p_from, least(p_to, v_today), interval '1 day') g;
  -- bagian bonus tiap kru: pool hari itu × menit dibayar kru ÷ menit dibayar semua kru hari itu
  select coalesce(jsonb_object_agg(u, b), '{}'::jsonb) into v_share from (
    select m.user_id::text as u, sum((bd->>'paid')::numeric * m.mins / nullif(tot.mins, 0)) as b
      from jsonb_array_elements(v_bonus) bd
      cross join lateral (select s.user_id, pos__paid_min(s.user_id, (bd->>'day')::date) as mins from kk_staff s) m
      cross join lateral (select sum(pos__paid_min(s.user_id, (bd->>'day')::date)) as mins from kk_staff s) tot
     where (bd->>'paid')::numeric > 0
     group by m.user_id) x;
  return jsonb_build_object('from', p_from, 'to', p_to, 'settings', pos__sdm_settings(), 'bonus_days', v_bonus,
    'staff', coalesce((select jsonb_agg(x order by x->>'name') from (
    select jsonb_build_object('user_id', s.user_id, 'name', coalesce(s.name, ''), 'role', s.role, 'hourly', r.hourly,
      'hours', round(pay.in_min / 60.0, 2), 'worked_hours', round(pay.worked_min / 60.0, 2),
      'ot_hours', round(pay.ot_min / 60.0, 2), 'ot_pay', round(pay.ot_lembur * st.lembur_rate / 60.0),
      'ot_pending', pay.ot_pending, 'late', pay.late,
      'base', round((pay.in_min + pay.ot_norm) * coalesce(r.hourly, 0) / 60.0),
      'bonus', round(coalesce((v_share->>s.user_id::text)::numeric, 0)),
      'libur_lebih', lb.hari, 'potong_libur', lb.n * st.libur_potong, 'hadir', pay.hadir,
      'libur', (select count(*) from pos_leave l where l.user_id = s.user_id and l.status = 'ok' and l.kind = 'libur' and l.day between p_from and p_to),
      'sakit', (select count(*) from pos_leave l where l.user_id = s.user_id and l.status = 'ok' and l.kind = 'sakit' and l.day between p_from and p_to),
      'gross', round((pay.in_min + pay.ot_norm) * coalesce(r.hourly, 0) / 60.0) + round(pay.ot_lembur * st.lembur_rate / 60.0)
               + round(coalesce((v_share->>s.user_id::text)::numeric, 0)) - lb.n * st.libur_potong,
      'claims', (select jsonb_build_object('issued', count(*), 'claimed', count(*) filter (where kr.claimed_by is not null))
                   from kk_receipts kr join pos_notas n on n.id = kr.pos_nota_id
                  where n.cashier = s.user_id and n.status = 'lunas' and n.client_at >= v_from and n.client_at < v_to),
      'kas_kurang', (select coalesce(sum(least(y.sel, 0)), 0) from (select coalesce(sh.cash_counted, case when sh.forced_at is not null then sh.received_count end)
                      - pos_shift_expected(sh.id) as sel from pos_shifts sh
                     where sh.cashier = s.user_id and not sh.practice and sh.closed_at is not null and sh.opened_at >= v_from and sh.opened_at < v_to) y),
      'waste', (select coalesce(round(sum(-m.qty * coalesce(i.cost_per_unit, 0))), 0) from pos_stock_moves m join pos_ingredients i on i.id = m.ingredient_id
                 where m.kind = 'waste' and m.by_user = s.user_id and m.at >= v_from and m.at < v_to),
      'last', (select jsonb_build_object('kind', a.kind, 'at', a.at) from pos_attendance a where a.user_id = s.user_id order by a.at desc, a.id desc limit 1),
      'schedule', coalesce((select jsonb_agg(jsonb_build_object('day', sc.day, 'start', to_char(sc.start_time, 'HH24:MI'),
          'end', to_char(sc.end_time, 'HH24:MI'), 'off', sc.off) order by sc.day) from pos_schedule sc
          where sc.user_id = s.user_id and sc.day between v_today and v_today + 6), '[]'::jsonb)) as x
      from kk_staff s
      left join pos_pay_rates r on r.user_id = s.user_id
      cross join lateral (
        select coalesce(sum(w.in_min), 0) as in_min, coalesce(sum(w.worked_min), 0) as worked_min,
               coalesce(sum(o.minutes) filter (where o.status = 'ok'), 0) as ot_min,
               coalesce(sum(least(o.minutes, greatest(0, st.lembur_jam_normal * 60 - w.in_min))) filter (where o.status = 'ok'), 0) as ot_norm,
               coalesce(sum(o.minutes - least(o.minutes, greatest(0, st.lembur_jam_normal * 60 - w.in_min))) filter (where o.status = 'ok'), 0) as ot_lembur,
               count(*) filter (where o.status is null and w.worked_min - w.in_min >= 15 and w.day < v_today) as ot_pending,
               count(*) filter (where w.late) as late, count(*) filter (where w.worked_min > 0) as hadir
          from pos__workdays(s.user_id, p_from, p_to) w
          left join pos_overtime o on o.user_id = s.user_id and o.day = w.day) pay
      cross join lateral (select count(*)::int as n, coalesce(jsonb_agg(d order by d), '[]'::jsonb) as hari
                            from pos__libur_lebih(s.user_id, p_from, p_to) d) lb) t), '[]'::jsonb));
end $$;

-- Pemilik: rekap libur per kru untuk satu bulan (tanggal mana saja di bulan itu).
create or replace function public.pos_leave_rekap(p_bulan date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare st pos_settings; v_awal date := date_trunc('month', coalesce(p_bulan, (now() at time zone 'Asia/Makassar')::date))::date;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  select * into st from pos_settings where id = 1;
  return jsonb_build_object('bulan', to_char(v_awal, 'YYYY-MM'), 'maks', st.libur_bulan, 'sakit_dihitung', st.libur_bulan_sakit, 'bawa_sisa', st.libur_bawa_sisa, 'potong', st.libur_potong,
    'staff', coalesce((select jsonb_agg(jsonb_build_object('user_id', k.user_id, 'name', k.name, 'terpakai', x.pakai, 'ok', x.ok, 'menunggu', x.tunggu,
        'sakit', x.sakit, 'jatah', pos__libur_jatah(k.user_id, v_awal), 'jatah_khusus', (select jatah from pos_libur_jatah where user_id = k.user_id),
        'sisa', case when pos__libur_jatah(k.user_id, v_awal) > 0 then greatest(pos__libur_jatah(k.user_id, v_awal) - x.pakai, 0) end, 'hari', x.hari,
        'lebih', (select count(*) from pos__libur_lebih(k.user_id, v_awal, (v_awal + interval '1 month' - interval '1 day')::date))) order by k.name)
      from kk_staff k cross join lateral (
        select count(*) filter (where l.kind = 'libur' or st.libur_bulan_sakit)::int as pakai,
               count(*) filter (where l.status = 'ok')::int as ok, count(*) filter (where l.status = 'menunggu')::int as tunggu,
               count(*) filter (where l.kind = 'sakit')::int as sakit,
               coalesce(jsonb_agg(jsonb_build_object('day', l.day, 'kind', l.kind, 'status', l.status) order by l.day) filter (where l.id is not null), '[]'::jsonb) as hari
          from pos_leave l where l.user_id = k.user_id and l.status <> 'ditolak'
           and l.day >= v_awal and l.day < (v_awal + interval '1 month')::date) x), '[]'::jsonb));
end $$;
revoke execute on function public.pos_leave_rekap(date) from public, anon;
grant execute on function public.pos_leave_rekap(date) to authenticated;

-- ===== Tahap 23 (15 Des 2026): voucher cocok dengan barangnya + Roti (hadiah) =====
-- Perbaikan bug (pemilik: "Boleh perbaikin"): sebelumnya voucher apa pun menggratiskan baris pertama, jadi voucher roti /
-- Struk Kenangan bisa menggratiskan teh, dan voucher Upgrade menggratiskan seluruh minuman. Jenis voucher dibaca dari
-- namanya; voucher lain (paket, merchandise, Koi Emas) tetap seperti dulu. Batalkan: kasir/batal-tahap23.sql.
create or replace function public.pos__voucher_jenis(p_item text) returns text
language sql immutable set search_path = public as $$
  select case
    when p_item ~* 'struk kenangan|photo receipt' then 'booth'
    when p_item ~* '\mroti\M' then 'roti'
    when p_item ~* '^upgrade' then 'upgrade'
    when p_item ~* 'gratis' and p_item ~* 'es teh|size m|teh tarik|minuman' and p_item !~* 'size l' then 'minuman'
    else 'bebas' end
$$;
revoke execute on function public.pos__voucher_jenis(text) from public, anon, authenticated;

-- Pesan penjaga menu hadiah memakai nama menunya (dulu selalu "Es teh (hadiah)").
create or replace function public.pos__hadiah_line_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_nama text;
begin
  if not new.free then
    select i.name into v_nama from pos_variants v join pos_items i on i.id = v.item_id where v.id = new.variant_id and i.category = 'Hadiah';
    if v_nama is not null then
      raise exception '% hanya untuk voucher. Masukkan kode voucher TK- dan taruh menu hadiah di baris pertama.', v_nama;
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.pos__hadiah_line_guard() from public, anon, authenticated;

-- Menu hadiah roti: buat sekali bila belum ada. Harga hanya penanda; di nota selalu Rp0 (baris voucher).
do $$ declare v_item bigint; begin
  select id into v_item from public.pos_items where name = 'Roti (hadiah)';
  if v_item is null then
    insert into public.pos_items(name, category, sort, active, description)
    values ('Roti (hadiah)', 'Hadiah', 998, true, 'Khusus voucher hadiah kartu pertama') returning id into v_item;
    insert into public.pos_variants(item_id, name, price, active) values (v_item, 'Beef', 15000, true), (v_item, 'Ayam', 15000, true);
  end if;
end $$;

create or replace function public.pos_checkout(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_now timestamptz := now();
  v_id uuid;
  v_device text := p->>'device';
  v_offline boolean;
  v_client_at timestamptz;
  v_photo text := nullif(trim(p->>'photo_path'), '');
  v_voucher text := nullif(upper(trim(p->>'voucher_code')), '');
  v_total int;
  v_cashier uuid;
  v_dev pos_devices;
  v_held boolean := false;
  v_shift bigint;
  e record;
  v_var record;
  v_price int;
  v_lines jsonb := '[]'::jsonb;
  v_first jsonb; v_vjenis text; v_vitem text; v_diff int;
  v_sub int;
  v_paid int;
  v_disc pos_discounts;
  v_disc_amt int := 0;
  v_server int;
  v_method pos_pay_methods;
  v_po_id bigint; -- pesanan online (pos_preorders dibuat lebih bawah di berkas ini, jadi bukan tipe baris)
  v_cash int;
  v_change int;
  v_phone text;
  v_code text;
  v_day date;
  v_seq int;
  v_no text;
  v_constraint text;
  v_kk_total int;
  v_test boolean := coalesce((p->>'test')::boolean, false);
  v_opt_ids bigint[];
  v_opt_label text;
  v_opt_price int;
  v_cash_part int := coalesce(nullif(p->>'cash_part', '')::int, 0);
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if coalesce(p->>'id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'ID nota tidak valid';
  end if;
  v_id := (p->>'id')::uuid;
  v_offline := coalesce((p->>'offline')::boolean, false);
  v_client_at := (p->>'client_at')::timestamptz;
  v_total := (p->>'total')::int;

  -- Idempoten: kiriman ulang (id sama, kasir sama) mengembalikan hasil yang sama tanpa perubahan.
  perform pg_advisory_xact_lock(hashtextextended('pos_checkout:' || v_id::text, 0));
  select cashier into v_cashier from pos_notas where id = v_id;
  if found then
    if v_cashier is distinct from v_uid then raise exception 'ID nota sudah dipakai'; end if;
    return pos__nota_out(v_id);
  end if;

  if v_client_at is null then raise exception 'Waktu nota kosong'; end if;
  if v_client_at > v_now + interval '5 minutes' then raise exception 'Jam HP tidak sesuai, periksa jam HP'; end if;
  -- Nota online dibuat saat ini juga: jam HP harus dalam 5 menit dari jam server.
  if not v_offline and v_client_at < v_now - interval '5 minutes' then
    raise exception 'Jam HP tidak sesuai, periksa jam HP';
  end if;
  if v_client_at < v_now - interval '3 days' then
    raise exception 'Nota lebih dari 3 hari, laporkan ke pemilik';
  end if;

  -- Perangkat: harus disetujui. Nota offline yang dibuat sebelum HP dicabut tetap diterima tapi ditahan.
  if pos__device_status(v_device) <> 'approved' then
    select * into v_dev from pos_devices where id = v_device;
    if v_offline and v_dev.approved_at is not null and v_dev.revoked_at is not null
       and v_client_at < v_dev.revoked_at then
      v_held := true;
    else
      raise exception 'Perangkat belum disetujui pemilik';
    end if;
  end if;

  -- Nota uji: HP ini sedang mode uji pada jam nota dibuat (offline pun dicek dengan jam nota).
  if v_test then
    if not exists (select 1 from pos_devices where id = v_device and v_client_at >= test_from and v_client_at < test_until) then
      raise exception 'Mode uji sudah berakhir';
    end if;
    if v_held then raise exception 'Perangkat belum disetujui pemilik'; end if;
    if nullif(upper(trim(p->>'voucher_code')), '') is not null then raise exception 'Voucher tidak bisa dipakai di mode uji'; end if;
  end if;

  -- Online: shift terbuka kasir. Offline: shift kasir yang berlaku pada client_at (boleh sudah tertutup).
  -- Baris shift dikunci key share supaya penutupan bersamaan tidak menyelinap.
  if v_offline then
    select id into v_shift from pos_shifts
     where cashier = v_uid and opened_at <= v_client_at and (closed_at is null or closed_at >= v_client_at)
     order by opened_at desc, id desc limit 1 for key share;
    if v_shift is null then raise exception 'Tidak ada shift saat nota dibuat'; end if;
  else
    select id into v_shift from pos_shifts where cashier = v_uid and closed_at is null
     order by opened_at desc, id desc limit 1 for key share;
    if v_shift is null then raise exception 'Buka shift dulu'; end if;
  end if;

  -- Foto bukti: wajib, di folder kasir sendiri, sudah terunggah, belum dipakai nota lain.
  if v_photo is null then raise exception 'Foto bukti wajib'; end if;
  if not pos__photo_ok(v_photo) then
    raise exception 'Foto bukti tidak ditemukan';
  end if;
  if pos__photo_used(v_photo, false) then
    raise exception 'Foto bukti sudah dipakai nota lain';
  end if;

  -- Baris: harga dari server. Online = harga sekarang; offline = harga yang berlaku pada client_at.
  if jsonb_typeof(p->'lines') is distinct from 'array' or jsonb_array_length(p->'lines') = 0 then
    raise exception 'Keranjang kosong';
  end if;
  for e in select (x->>'variant_id')::bigint as vid, (x->>'qty')::int as qty, x->'options' as opts,
                  left(regexp_replace(trim(coalesce(x->>'note', '')), '\s+', ' ', 'g'), 60) as note
             from jsonb_array_elements(p->'lines') with ordinality as t(x, i) order by i loop
    if e.qty is null or e.qty <= 0 or e.qty > 999 then raise exception 'Jumlah item tidak valid'; end if;
    select x.name as vname, x.price, x.active and i.active as active, i.name as iname, i.has_options into v_var
      from pos_variants x join pos_items i on i.id = x.item_id where x.id = e.vid;
    if not found then raise exception 'Menu tidak ada, muat ulang menu'; end if;
    if v_offline then
      select h.price into v_price from pos_price_history h
       where h.variant_id = e.vid and h.valid_from <= v_client_at order by h.valid_from desc limit 1;
      v_price := coalesce(v_price, v_var.price);
    else
      if not v_var.active then raise exception 'Menu sudah tidak dijual, muat ulang menu'; end if;
      v_price := v_var.price;
    end if;
    -- Pilihan pesanan: id unik, ada (aktif, atau nota offline), menu memakai pilihan, satu per grup single.
    -- shortcut: nota offline memakai harga pilihan sekarang (tanpa riwayat harga pilihan); bila nanti harga pilihan sering berubah, tambah riwayat.
    v_opt_ids := '{}'; v_opt_label := ''; v_opt_price := 0;
    if e.opts is not null and jsonb_typeof(e.opts) <> 'null' then
      if jsonb_typeof(e.opts) <> 'array' or jsonb_array_length(e.opts) > 10 then raise exception 'Pilihan pesanan tidak valid'; end if;
      if exists (select 1 from jsonb_array_elements(e.opts) o where jsonb_typeof(o) <> 'number' or o::text !~ '^[0-9]{1,12}$') then
        raise exception 'Pilihan pesanan tidak valid';
      end if;
      select coalesce(array_agg(distinct o::text::bigint), '{}') into v_opt_ids from jsonb_array_elements(e.opts) o;
      if cardinality(v_opt_ids) <> jsonb_array_length(e.opts) then raise exception 'Pilihan pesanan tidak valid'; end if;
    end if;
    if cardinality(v_opt_ids) > 0 then
      if not v_var.has_options then raise exception 'Menu ini tanpa pilihan pesanan, muat ulang menu'; end if;
      if (select count(*) from pos_options where id = any(v_opt_ids) and (active or v_offline)) <> cardinality(v_opt_ids) then
        raise exception 'Pilihan pesanan sudah tidak ada, muat ulang menu';
      end if;
      if exists (select 1 from pos_options where id = any(v_opt_ids) and single group by grp having count(*) > 1) then
        raise exception 'Pilih satu saja per grup pilihan';
      end if;
      select coalesce(sum(price), 0), string_agg(name, ', ' order by sort, id), array_agg(id order by sort, id)
        into v_opt_price, v_opt_label, v_opt_ids from pos_options where id = any(v_opt_ids);
    end if;
    v_lines := v_lines || jsonb_build_object('variant_id', e.vid, 'item_name', v_var.iname,
      'variant_name', v_var.vname, 'qty', e.qty, 'price', v_price + v_opt_price, 'free', false,
      'options', coalesce(v_opt_label, ''), 'option_ids', to_jsonb(v_opt_ids), 'note', e.note);
  end loop;

  -- Voucher TK-: online saja; satu porsi dari baris pertama menjadi gratis.
  if v_voucher is not null then
    if v_offline then raise exception 'Voucher tidak bisa dipakai saat offline'; end if;
    -- dipakai (kk__use_voucher, jalur voucher satu-satunya) setelah nomor nota dibuat, di bawah;
    -- di sini hanya dicek supaya baris gratis tidak dihitung untuk voucher yang tidak ada
    if not exists (select 1 from kk_exchanges where code = v_voucher and kind in ('hadiah','bonus') and used_at is null) then
      raise exception 'Voucher tidak ada atau sudah dipakai';
    end if;
    v_first := v_lines->0;
    -- Tahap 23: voucher harus cocok dengan barang di baris pertama (voucher roti tidak boleh menggratiskan teh).
    select item into v_vitem from kk_exchanges where code = v_voucher;
    v_vjenis := pos__voucher_jenis(v_vitem);
    if v_vjenis = 'booth' and coalesce(v_first->>'variant_name', '') !~* 'struk kenangan' then
      raise exception 'Voucher ini untuk Struk Kenangan: ketuk iPadBooth · Struk Kenangan paling dulu';
    elsif v_vjenis = 'roti' and v_first->>'item_name' <> 'Roti (hadiah)' then
      raise exception 'Voucher ini untuk roti: ketuk Roti (hadiah) paling dulu';
    elsif v_vjenis = 'minuman' and (coalesce(v_first->>'variant_name', '') ~* '^size l|struk kenangan' or v_first->>'item_name' = 'Roti (hadiah)'
                                    or v_first->>'item_name' ~* 'ipadbooth') then
      raise exception 'Voucher ini untuk 1 minuman SIZE M: ketuk minuman SIZE M (atau Es teh (hadiah)) paling dulu';
    elsif v_vjenis = 'upgrade' then
      if coalesce(v_first->>'variant_name', '') !~* '^size l' then
        raise exception 'Voucher Upgrade: ketuk minuman SIZE L paling dulu';
      end if;
      select vl.price - vm.price into v_diff from pos_variants vl
        join pos_variants vm on vm.item_id = vl.item_id and vm.name ~* '^size m' and vm.active
       where vl.id = (v_first->>'variant_id')::bigint order by vm.id limit 1;
      if v_diff is null or v_diff <= 0 then raise exception 'Voucher Upgrade: menu ini tidak punya SIZE M untuk dibandingkan'; end if;
    end if;
    if (v_first->>'qty')::int = 1 then
      v_lines := v_lines - 0;
    else
      v_lines := jsonb_set(v_lines, '{0,qty}', to_jsonb((v_first->>'qty')::int - 1));
    end if;
    if v_vjenis = 'upgrade' then -- hanya selisih SIZE L - SIZE M yang gratis; pembeli membayar harga SIZE M
      v_lines := v_lines || (v_first || jsonb_build_object('qty', 1, 'price', greatest((v_first->>'price')::int - v_diff, 0),
        'variant_name', (v_first->>'variant_name') || ' (upgrade voucher)'));
    else
      v_lines := v_lines || (v_first || jsonb_build_object('qty', 1, 'price', 0, 'free', true));
    end if;
  end if;

  select coalesce(sum(l.qty * l.price), 0), count(*) filter (where not l.free) into v_sub, v_paid
    from jsonb_to_recordset(v_lines) as l(qty int, price int, free boolean);

  if p->>'discount_id' is not null then
    select * into v_disc from pos_discounts
     where id = (p->>'discount_id')::bigint and (active or v_offline);
    if not found then raise exception 'Diskon tidak ada'; end if;
    if not pos__disc_hour_ok(v_disc.hour_from, v_disc.hour_to, v_client_at) then
      raise exception 'Diskon % hanya berlaku jam %.00-%.00', v_disc.name, v_disc.hour_from, v_disc.hour_to;
    end if;
    v_disc_amt := case v_disc.kind when 'persen' then (v_sub::bigint * v_disc.value / 100)::int
                                   else least(v_disc.value, v_sub) end;
  end if;
  v_server := v_sub - v_disc_amt;

  if v_total is null or v_total < 0 then raise exception 'Total tidak valid'; end if;
  if v_total = 0 and v_paid > 0 then raise exception 'Total tidak boleh 0'; end if;
  if not v_offline and v_total <> v_server then raise exception 'Harga berubah, muat ulang menu'; end if;

  select * into v_method from pos_pay_methods where id = (p->>'method_id')::bigint and (active or v_offline);
  if not found then raise exception 'Metode bayar tidak ada'; end if;
  -- Bayar campur: sebagian tunai (tepat, tanpa kembalian) + sisanya metode non-tunai ini.
  if v_cash_part < 0 then raise exception 'Bagian tunai tidak valid'; end if;
  if v_cash_part > 0 then
    if v_method.kind = 'tunai' then raise exception 'Bayar campur: pilih QRIS atau transfer untuk sisanya'; end if;
    if v_cash_part >= v_total then raise exception 'Bagian tunai harus lebih kecil dari total'; end if;
  end if;
  -- Pesanan online (preorder_id, opsional; kasir lama/antrean lama tanpa kunci ini tetap jalan): sudah diterima kasir,
  -- dibayar pelanggan lewat QRIS -> metode harus QRIS penuh (tanpa bagian tunai).
  if nullif(p->>'preorder_id', '') is not null then
    if (p->>'preorder_id') !~ '^[0-9]{1,18}$' then raise exception 'Pesanan online tidak valid'; end if;
    select id into v_po_id from pos_preorders where id = (p->>'preorder_id')::bigint
       and taken_at is not null and rejected_at is null for update;
    if v_po_id is null then
      raise exception 'Pesanan online belum diterima kasir';
    end if;
    if v_method.kind is distinct from 'qris' or v_cash_part > 0 then
      raise exception 'Pesanan online sudah dibayar QRIS: pilih metode QRIS';
    end if;
  end if;
  if v_method.kind = 'tunai' then
    v_cash := (p->>'cash_received')::int;
    if v_cash is null or v_cash < v_total then raise exception 'Uang diterima kurang dari total'; end if;
    v_change := v_cash - v_total;
  end if;

  -- Nomor HP pelanggan -> 62...
  v_phone := regexp_replace(coalesce(p->>'customer_phone', ''), '\D', '', 'g');
  if v_phone = '' then
    v_phone := null;
  else
    if v_phone like '0%' then v_phone := '62' || substr(v_phone, 2);
    elsif v_phone like '8%' then v_phone := '62' || v_phone; end if;
    if v_phone !~ '^62[0-9]{8,13}$' then raise exception 'Nomor HP pelanggan tidak valid'; end if;
  end if;

  -- Total untuk Kolam Koi: tidak pernah melebihi hitungan server (nota offline boleh beda,
  -- tapi tarikan kartu tidak ikut membesar). Total tersimpan di nota tetap uang yang diterima.
  v_kk_total := case when v_test then 0 else least(v_total, v_server) end;  -- nota uji: tanpa kartu

  -- Kode klaim (dibuat HP): wajib bila ada total untuk Kolam Koi.
  if v_kk_total > 0 then
    v_code := upper(regexp_replace(coalesce(p->>'code', ''), '[\s-]', '', 'g'));
    if v_code !~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$' then raise exception 'Kode klaim tidak valid'; end if;
  end if;

  v_day := (v_now at time zone 'Asia/Makassar')::date;
  if v_test then
    -- nomor nota uji terpisah (U...), urutan nota asli K... tidak loncat
    v_no := 'U' || to_char(v_day, 'YYMMDD') || '-' || upper(substr(replace(v_id::text, '-', ''), 1, 6));
  else
    insert into pos_counters(day, seq) values (v_day, 1)
    on conflict (day) do update set seq = pos_counters.seq + 1
    returning seq into v_seq;
    v_no := 'K' || to_char(v_day, 'YYMMDD') || '-' || case when v_seq < 1000 then lpad(v_seq::text, 3, '0') else v_seq::text end;
  end if;

  insert into pos_notas(id, no, cashier, device, shift_id, client_at, received_at, offline, subtotal, discount_id,
    discount_amt, total, server_total, price_mismatch, method_id, cash_received, change, photo_path,
    customer_phone, voucher_code, held, discount_inactive, method_inactive, status, cash_part, customer_name)
  values (v_id, v_no, v_uid, v_device, v_shift, v_client_at, v_now, v_offline, v_sub, v_disc.id,
    v_disc_amt, v_total, v_server, v_total <> v_server, v_method.id, v_cash, v_change, v_photo,
    v_phone, v_voucher, v_held, coalesce(not v_disc.active, false), not v_method.active,
    case when v_test then 'uji' else 'lunas' end, v_cash_part,
    left(regexp_replace(trim(coalesce(p->>'customer_name', '')), '\s+', ' ', 'g'), 30));

  if v_po_id is not null then
    update pos_preorders set nota_id = coalesce(nota_id, v_id) where id = v_po_id;
  end if;

  insert into pos_nota_lines(nota_id, variant_id, item_name, variant_name, qty, price, free, options, option_ids, note)
  select v_id, (x->>'variant_id')::bigint, x->>'item_name', x->>'variant_name', (x->>'qty')::int,
         (x->>'price')::int, (x->>'free')::boolean, coalesce(x->>'options', ''),
         coalesce((select array_agg(y::text::bigint) from jsonb_array_elements(x->'option_ids') y), '{}'),
         coalesce(x->>'note', '')
    from jsonb_array_elements(v_lines) with ordinality as t(x, i)
   order by t.i;

  -- Stok keluar sesuai resep (termasuk porsi gratis voucher). Menu tanpa resep tidak mengubah stok.
  -- Bahan pilihan pesanan (mis. extra shot) ikut keluar per porsi.
  insert into pos_stock_moves(ingredient_id, kind, qty, nota_id, by_user, at)
  select b.ingredient_id, 'jual', -sum(b.qty), v_id, v_uid, v_now
    from (select r.ingredient_id, r.qty * l.qty as qty
            from pos_nota_lines l join pos_recipes r on r.variant_id = l.variant_id
           where l.nota_id = v_id
          union all
          select o.ingredient_id, o.ingredient_qty * l.qty
            from pos_nota_lines l join pos_options o on o.id = any(l.option_ids)
           where l.nota_id = v_id and o.ingredient_id is not null) b
   where not v_test
   group by b.ingredient_id;

  if v_disc.id is not null then
    perform pos__audit('pos_notas', v_id::text, 'diskon', null,
      jsonb_build_object('no', v_no, 'discount_id', v_disc.id, 'name', v_disc.name, 'amount', v_disc_amt));
  end if;
  if v_voucher is not null then
    -- pakai voucher = transaksi: tercatat dengan nomor nota Kasir Koi ini (laporan voucher pemilik)
    perform kk__use_voucher(v_voucher, v_uid, v_no);
    perform pos__audit('pos_notas', v_id::text, 'voucher', null, jsonb_build_object('no', v_no, 'code', v_voucher));
  end if;

  -- Semua gratis (total 0): tidak ada kode klaim.
  if v_kk_total > 0 then
    begin
      insert into kk_receipts(nota, total, created_by, code_hash, bound_phone, expires_at, pos_nota_id, held)
      values (v_no, v_kk_total, v_uid, encode(extensions.digest(v_code, 'sha256'), 'hex'), v_phone,
              v_now + case when v_phone is not null then interval '7 days' else interval '24 hours' end, v_id, v_held);
    exception when unique_violation then
      get stacked diagnostics v_constraint = constraint_name;
      if v_constraint like '%code_hash%' then raise exception 'Kode bentrok, coba lagi'; end if;
      raise exception 'Nomor nota % sudah terdaftar di Kolam Koi', v_no;
    end;
  end if;

  return pos__nota_out(v_id);
end $$;

-- ===== Tahap 24 (16 Des 2026): gaji bulanan per kru =====
-- Pemilik: "Per bulan aja". Kru dengan gaji per bulan dibayar penuh untuk sebulan penuh (rentang sebagian = dibagi rata per hari
-- kalender); lembur disetujui dibayar tarif lembur. Libur lebih dari jatah dipotong gaji ÷ (hari bulan itu − jatah), dibulatkan Rp1.000.
-- Kru tanpa gaji bulanan tetap per jam seperti dulu. "mangkir" = hari berjadwal yang sudah lewat tanpa absen dan tanpa libur disetujui
-- (hanya ditampilkan, tidak memotong). Batalkan: kasir/batal-tahap24.sql.
alter table public.pos_pay_rates add column if not exists monthly int check (monthly between 1 and 100000000);
alter table public.pos_pay_rates alter column hourly set default 0;

-- Potongan per hari libur lebih untuk kru itu di bulan tanggal itu.
create or replace function public.pos__libur_potong(p_user uuid, p_day date) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select (round(r.monthly::numeric / greatest(extract(day from date_trunc('month', p_day::timestamp) + interval '1 month - 1 day')::int
                                                 - pos__libur_jatah(p_user, p_day), 1) / 1000) * 1000)::int
       from pos_pay_rates r where r.user_id = p_user and r.monthly > 0),
    (select libur_potong from pos_settings where id = 1))
$$;
revoke execute on function public.pos__libur_potong(uuid, date) from public, anon, authenticated;

-- Pemilik: gaji per bulan satu kru (null/0 = kembali dibayar per jam).
create or replace function public.pos_pay_monthly_save(p_user uuid, p_monthly int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if not exists (select 1 from kk_staff where user_id = p_user) then raise exception 'Staf tidak ada'; end if;
  if p_monthly is not null and (p_monthly < 0 or p_monthly > 100000000) then raise exception 'Gaji per bulan tidak valid'; end if;
  insert into pos_pay_rates(user_id, hourly, monthly) values (p_user, 0, nullif(p_monthly, 0))
  on conflict (user_id) do update set monthly = excluded.monthly, updated_at = now();
  perform pos__audit('pos_pay_rates', p_user::text, 'gaji_bulan', null, jsonb_build_object('monthly', nullif(p_monthly, 0)));
end $$;
revoke execute on function public.pos_pay_monthly_save(uuid, int) from public, anon;
grant execute on function public.pos_pay_monthly_save(uuid, int) to authenticated;

create or replace function public.pos_leave_request(p_day date, p_kind text, p_reason text, p_photo_path text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare st pos_settings; v_today date := (now() at time zone 'Asia/Makassar')::date; v_reason text := left(trim(coalesce(p_reason, '')), 200);
  v_photo text := nullif(trim(coalesce(p_photo_path, '')), ''); v_late boolean; v_clash boolean; v_id bigint; v_butuh int; v_pakai int; v_jatah int; v_lebih boolean; v_potong int;
begin
  if not kk_is_staff() then raise exception 'Khusus kru'; end if;
  if coalesce(p_kind, '') not in ('libur','sakit') then raise exception 'Pilih libur atau sakit'; end if;
  if p_day is null or p_day < v_today then raise exception 'Pilih tanggal hari ini atau setelahnya'; end if;
  if p_day > v_today + 90 then raise exception 'Paling jauh 90 hari ke depan'; end if;
  if p_kind = 'sakit' then
    if p_day > v_today + 1 then raise exception 'Sakit/darurat hanya untuk hari ini atau besok'; end if;
    if v_photo is null and length(v_reason) < 10 then raise exception 'Sakit/darurat: lampirkan foto atau tulis keterangan (minimal 10 huruf)'; end if;
  end if;
  if v_photo is not null and (not pos__photo_ok(v_photo) or pos__photo_used(v_photo, false)
                              or exists (select 1 from pos_leave where photo_path = v_photo)) then
    raise exception 'Foto bukti tidak valid';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_leave', 0));
  if exists (select 1 from pos_leave where user_id = auth.uid() and day = p_day and status <> 'ditolak') then
    raise exception 'Kamu sudah mengajukan libur untuk tanggal itu';
  end if;
  select * into st from pos_settings where id = 1;
  v_pakai := pos__libur_terpakai(auth.uid(), p_day);
  v_jatah := pos__libur_jatah(auth.uid(), p_day);
  v_lebih := v_jatah > 0 and (p_kind = 'libur' or st.libur_bulan_sakit) and v_pakai >= v_jatah;
  v_potong := pos__libur_potong(auth.uid(), p_day);
  if v_lebih and v_potong = 0 then
    raise exception 'Libur bulan % sudah % dari %. Pilih tanggal di bulan lain, atau bicarakan dengan pemilik.', to_char(p_day, 'MM/YYYY'), v_pakai, v_jatah;
  end if;
  v_butuh := case when pos__hari_ramai(p_day) then st.libur_h_ramai else st.libur_h_biasa end;
  v_late := p_kind = 'libur' and p_day - v_today < v_butuh;
  v_clash := (select count(*) from pos_leave where day = p_day and status <> 'ditolak') >= st.libur_maks;
  insert into pos_leave(user_id, day, kind, reason, photo_path, late, clash) values (auth.uid(), p_day, p_kind, v_reason, v_photo, v_late, v_clash)
  returning id into v_id;
  perform pos__audit('pos_leave', v_id::text, 'ajukan', null, jsonb_build_object('day', p_day, 'kind', p_kind, 'late', v_late, 'clash', v_clash));
  return jsonb_build_object('id', v_id, 'late', v_late, 'clash', v_clash, 'butuh_hari', v_butuh, 'lebih', v_lebih, 'potong', case when v_lebih then v_potong else 0 end);
end $$;

create or replace function public.pos_leave_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'name', coalesce(st.name, ''), 'day', l.day, 'kind', l.kind,
      'reason', l.reason, 'photo_path', l.photo_path, 'status', l.status, 'late', l.late, 'clash', l.clash, 'created_at', l.created_at,
      'ramai', pos__hari_ramai(l.day), 'terpakai', pos__libur_terpakai(l.user_id, l.day), 'jatah', pos__libur_jatah(l.user_id, l.day), 'potong', pos__libur_potong(l.user_id, l.day),
      'others', (select count(*) from pos_leave o where o.day = l.day and o.id <> l.id and o.status <> 'ditolak'))
      order by l.status <> 'menunggu', l.day, l.id)
    from pos_leave l left join kk_staff st on st.user_id = l.user_id
   where l.status = 'menunggu' or l.created_at > now() - interval '30 days'), '[]'::jsonb);
end $$;

create or replace function public.pos_my_work() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_today date := (now() at time zone 'Asia/Makassar')::date;
  v_bulan timestamptz := date_trunc('month', now() at time zone 'Asia/Makassar')::timestamp at time zone 'Asia/Makassar';
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  perform pos__schedule_fill(v_today, 28);
  return jsonb_build_object(
    'last', (select jsonb_build_object('kind', kind, 'at', at) from pos_attendance where user_id = auth.uid() order by at desc, id desc limit 1),
    'schedule', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'start', to_char(start_time, 'HH24:MI'),
        'end', to_char(end_time, 'HH24:MI'), 'note', note, 'off', off) order by day, start_time)
      from pos_schedule where user_id = auth.uid() and day between v_today and v_today + 13), '[]'::jsonb),
    'hours_month', pos__work_hours(auth.uid(), v_bulan, now()),
    'leave', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'day', day, 'kind', kind, 'status', status, 'late', late, 'clash', clash) order by day)
      from pos_leave where user_id = auth.uid() and day >= v_today - 7), '[]'::jsonb),
    'rules', (select jsonb_build_object('h_biasa', libur_h_biasa, 'h_ramai', libur_h_ramai, 'maks', libur_maks) from pos_settings where id = 1),
    'kuota', (select jsonb_build_object('sakit', libur_bulan_sakit, 'potong', pos__libur_potong(auth.uid(), v_today), 'bulan',
        (select jsonb_object_agg(to_char(b, 'YYYY-MM'), jsonb_build_object('pakai', pos__libur_terpakai(auth.uid(), b::date), 'maks', pos__libur_jatah(auth.uid(), b::date), 'potong', pos__libur_potong(auth.uid(), b::date)))
           from generate_series(date_trunc('month', v_today), date_trunc('month', v_today + 90), interval '1 month') b))
      from pos_settings where id = 1),
    'special', coalesce((select jsonb_agg(day order by day) from pos_special_days where day between v_today and v_today + 90), '[]'::jsonb));
end $$;

create or replace function public.pos_payroll(p_from date, p_to date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_from timestamptz; v_to timestamptz; v_today date := (now() at time zone 'Asia/Makassar')::date; st pos_settings;
  v_bonus jsonb; v_share jsonb;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_from is null or p_to is null or p_to < p_from then raise exception 'Rentang tanggal tidak valid'; end if;
  if p_to - p_from + 1 > 62 then raise exception 'Rentang paling panjang 62 hari'; end if;
  perform pos__schedule_fill(v_today, 28);
  select * into st from pos_settings where id = 1;
  v_from := p_from::timestamp at time zone 'Asia/Makassar';
  v_to := (p_to + 1)::timestamp at time zone 'Asia/Makassar';
  select coalesce(jsonb_agg(pos__bonus_day(g::date) order by g), '[]'::jsonb) into v_bonus
    from generate_series(p_from, least(p_to, v_today), interval '1 day') g;
  -- bagian bonus tiap kru: pool hari itu × menit dibayar kru ÷ menit dibayar semua kru hari itu
  select coalesce(jsonb_object_agg(u, b), '{}'::jsonb) into v_share from (
    select m.user_id::text as u, sum((bd->>'paid')::numeric * m.mins / nullif(tot.mins, 0)) as b
      from jsonb_array_elements(v_bonus) bd
      cross join lateral (select s.user_id, pos__paid_min(s.user_id, (bd->>'day')::date) as mins from kk_staff s) m
      cross join lateral (select sum(pos__paid_min(s.user_id, (bd->>'day')::date)) as mins from kk_staff s) tot
     where (bd->>'paid')::numeric > 0
     group by m.user_id) x;
  return jsonb_build_object('from', p_from, 'to', p_to, 'settings', pos__sdm_settings(), 'bonus_days', v_bonus,
    'staff', coalesce((select jsonb_agg(x order by x->>'name') from (
    select jsonb_build_object('user_id', s.user_id, 'name', coalesce(s.name, ''), 'role', s.role, 'hourly', r.hourly, 'monthly', nullif(r.monthly, 0),
      'hours', round(pay.in_min / 60.0, 2), 'worked_hours', round(pay.worked_min / 60.0, 2),
      'ot_hours', round(pay.ot_min / 60.0, 2), 'ot_pay', round((pay.ot_lembur + case when bl.bulanan then pay.ot_norm else 0 end) * st.lembur_rate / 60.0),
      'ot_pending', pay.ot_pending, 'late', pay.late,
      'base', bl.base,
      'bonus', round(coalesce((v_share->>s.user_id::text)::numeric, 0)),
      'libur_lebih', lb.hari, 'potong_libur', lb.potong, 'mangkir', pay.mangkir, 'hadir', pay.hadir,
      'libur', (select count(*) from pos_leave l where l.user_id = s.user_id and l.status = 'ok' and l.kind = 'libur' and l.day between p_from and p_to),
      'sakit', (select count(*) from pos_leave l where l.user_id = s.user_id and l.status = 'ok' and l.kind = 'sakit' and l.day between p_from and p_to),
      'gross', bl.base + round((pay.ot_lembur + case when bl.bulanan then pay.ot_norm else 0 end) * st.lembur_rate / 60.0)
               + round(coalesce((v_share->>s.user_id::text)::numeric, 0)) - lb.potong,
      'claims', (select jsonb_build_object('issued', count(*), 'claimed', count(*) filter (where kr.claimed_by is not null))
                   from kk_receipts kr join pos_notas n on n.id = kr.pos_nota_id
                  where n.cashier = s.user_id and n.status = 'lunas' and n.client_at >= v_from and n.client_at < v_to),
      'kas_kurang', (select coalesce(sum(least(y.sel, 0)), 0) from (select coalesce(sh.cash_counted, case when sh.forced_at is not null then sh.received_count end)
                      - pos_shift_expected(sh.id) as sel from pos_shifts sh
                     where sh.cashier = s.user_id and not sh.practice and sh.closed_at is not null and sh.opened_at >= v_from and sh.opened_at < v_to) y),
      'waste', (select coalesce(round(sum(-m.qty * coalesce(i.cost_per_unit, 0))), 0) from pos_stock_moves m join pos_ingredients i on i.id = m.ingredient_id
                 where m.kind = 'waste' and m.by_user = s.user_id and m.at >= v_from and m.at < v_to),
      'last', (select jsonb_build_object('kind', a.kind, 'at', a.at) from pos_attendance a where a.user_id = s.user_id order by a.at desc, a.id desc limit 1),
      'schedule', coalesce((select jsonb_agg(jsonb_build_object('day', sc.day, 'start', to_char(sc.start_time, 'HH24:MI'),
          'end', to_char(sc.end_time, 'HH24:MI'), 'off', sc.off) order by sc.day) from pos_schedule sc
          where sc.user_id = s.user_id and sc.day between v_today and v_today + 6), '[]'::jsonb)) as x
      from kk_staff s
      left join pos_pay_rates r on r.user_id = s.user_id
      cross join lateral (
        select coalesce(sum(w.in_min), 0) as in_min, coalesce(sum(w.worked_min), 0) as worked_min,
               coalesce(sum(o.minutes) filter (where o.status = 'ok'), 0) as ot_min,
               coalesce(sum(least(o.minutes, greatest(0, st.lembur_jam_normal * 60 - w.in_min))) filter (where o.status = 'ok'), 0) as ot_norm,
               coalesce(sum(o.minutes - least(o.minutes, greatest(0, st.lembur_jam_normal * 60 - w.in_min))) filter (where o.status = 'ok'), 0) as ot_lembur,
               count(*) filter (where o.status is null and w.worked_min - w.in_min >= 15 and w.day < v_today) as ot_pending,
               count(*) filter (where w.late) as late, count(*) filter (where w.worked_min > 0) as hadir,
               count(*) filter (where w.sched_min > 0 and w.worked_min = 0 and w.day < v_today and not exists (
                 select 1 from pos_leave l where l.user_id = s.user_id and l.day = w.day and l.status = 'ok')) as mangkir
          from pos__workdays(s.user_id, p_from, p_to) w
          left join pos_overtime o on o.user_id = s.user_id and o.day = w.day) pay
      cross join lateral (select coalesce(r.monthly, 0) > 0 as bulanan,
          case when coalesce(r.monthly, 0) > 0 then (select round(sum(r.monthly::numeric
                 * ((least(p_to, (g.m + interval '1 month - 1 day')::date) - greatest(p_from, g.m::date)) + 1)
                 / extract(day from g.m + interval '1 month - 1 day')))
                 from generate_series(date_trunc('month', p_from::timestamp), date_trunc('month', p_to::timestamp), interval '1 month') g(m))
               else round((pay.in_min + pay.ot_norm) * coalesce(r.hourly, 0) / 60.0) end as base) bl
      cross join lateral (select count(*)::int as n, coalesce(sum(pos__libur_potong(s.user_id, d)), 0)::int as potong, coalesce(jsonb_agg(d order by d), '[]'::jsonb) as hari
                            from pos__libur_lebih(s.user_id, p_from, p_to) d) lb) t), '[]'::jsonb));
end $$;

-- Tahap 24 bagian 2 (16 Des 2026, pemilik: "gas semua yang kamu rekomendasiin"): perangkat kasir tidak lagi menerima
-- persen target omzet, dan kasir penerima laci hanya tahu cocok/tidak (angka selisih tetap tersimpan untuk pemilik).
create or replace function public.pos_me(p_device text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_shift pos_shifts; v_wait pos_shifts; v_forced pos_shifts;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  perform pos__auto_close();
  -- log masuk: sekali per akun per HP per hari WITA
  if p_device is not null and not exists (select 1 from pos_audit where tbl = 'masuk' and by_user = auth.uid() and row_id = p_device
       and at >= (now() at time zone 'Asia/Makassar')::date::timestamp at time zone 'Asia/Makassar') then
    perform pos__audit('masuk', left(p_device, 80), 'masuk', null, null);
  end if;
  select * into v_shift from pos_shifts where cashier = auth.uid() and closed_at is null
   order by opened_at desc, id desc limit 1;
  select * into v_wait from pos_shifts where closed_at is not null and coalesce(handover, false)
     and received_at is null order by id desc limit 1;
  -- shift saya yang ditutup paksa pemilik dan HP-nya belum keluar
  select * into v_forced from pos_shifts where cashier = auth.uid() and forced_at is not null and forced_ack_at is null
   order by id desc limit 1;
  return jsonb_build_object(
    -- naikkan setiap kali setup.sql berubah dan aplikasi memakai fungsi/kolom barunya (cocokkan SKEMA di kasir.js)
    'schema', 13,
    'forced_close', case when v_forced.id is null then null else jsonb_build_object(
      'shift_id', v_forced.id, 'at', v_forced.forced_at, 'reason', v_forced.forced_reason) end,
    'role', (select role from kk_staff where user_id = auth.uid()),
    'name', (select name from kk_staff where user_id = auth.uid()),
    'mfa', coalesce(auth.jwt()->>'aal', '') = 'aal2',
    'device', pos__device_status(p_device),
    -- target omzet harian: persen tercapai saja (kasir tidak perlu angka rupiah)
    'target_pct', null::int, -- 16 Des: persen target omzet tidak dikirim ke perangkat kasir (pemilik: karyawan tak boleh tahu keuangan)
    'test_until', (select test_until from pos_devices where id = p_device and test_until > now()),
    -- kasir hanya tahu ADA ambil/tambah kas hari ini (tanpa jumlah); hitungan laci tetap buta
    'my_expenses', case when v_shift.id is null then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object(
        'id', c.id, 'amount', c.amount, 'reason', c.reason, 'status', c.status, 'at', c.at) order by c.id)
        from pos_cash_moves c where c.shift_id = v_shift.id and c.by_cashier), '[]'::jsonb) end,
    'cash_moves_today', exists (select 1 from pos_cash_moves
                                 where at >= (now() at time zone 'Asia/Makassar')::date::timestamp at time zone 'Asia/Makassar'),
    'shift', case when v_shift.id is null then null else jsonb_build_object(
      'id', v_shift.id, 'opened_at', v_shift.opened_at, 'cash_start', v_shift.cash_start,
      -- hitung stok saat tutup toko: wajib bila ada resep; done = sudah dihitung setelah nota terakhir (tanpa angka)
      'stock_count', jsonb_build_object('required', pos__stock_required(), 'done', pos__stock_count_ok(v_shift.id))) end,
    'handover_waiting', case when v_wait.id is null then null else jsonb_build_object(
      'shift_id', v_wait.id, 'is_mine', v_wait.cashier = auth.uid(), 'forced', v_wait.forced_at is not null,
      'cashier_name', (select name from kk_staff where user_id = v_wait.cashier))
      -- hitungan penutup hanya terlihat pemilik; kasir penerima menghitung buta
      || case when kk_is_owner() then jsonb_build_object('cash_counted', v_wait.cash_counted)
              else '{}'::jsonb end
      end);
end $$;

create or replace function public.pos_shift_receive(p_device text, p_count int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_old pos_shifts; v_id bigint;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if not pos_device_ok(p_device) then raise exception 'Perangkat belum disetujui pemilik'; end if;
  if p_count is null or p_count < 0 then raise exception 'Hitungan uang tidak valid'; end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_shift', 0));
  select * into v_old from pos_shifts where closed_at is not null and coalesce(handover, false)
     and received_at is null order by id desc limit 1 for update;
  if v_old.id is null then raise exception 'Tidak ada serah terima yang menunggu'; end if;
  -- Laci tutup paksa belum dihitung siapa pun, jadi kasir yang sama boleh menghitungnya.
  if v_old.cashier = auth.uid() and v_old.forced_at is null then
    raise exception 'Serah terima harus diterima kasir lain';
  end if;
  update pos_shifts set received_count = p_count, received_by = auth.uid(), received_at = now()
   where id = v_old.id;
  insert into pos_shifts(cashier, device, cash_start, received_from)
  values (auth.uid(), p_device, p_count, v_old.id) returning id into v_id;
  -- tutup paksa: dibanding uang yang seharusnya ada (tanpa hitungan penutup)
  return jsonb_build_object('shift', pos__shift_out(v_id), 'forced', v_old.forced_at is not null,
    'cocok', p_count = coalesce(v_old.cash_counted, pos_shift_expected(v_old.id))); -- angka selisih hanya di laporan pemilik
end $$;

-- ===== Tahap 25 (16 Des 2026): kode klaim kartu koi tampil di HP pemesan online =====
-- Keputusan pemilik di PUSAT: kode klaim boleh muncul di HP pemesan setelah pesanan diterima. Kode hanya dikirim bila
-- pesanan diterima (bukan ditolak) DAN token HP pemanggil sama dengan HP pembuat pesanan; selain itu jawaban sama persis
-- dengan sebelumnya (tanpa kunci claim_code), jadi orang yang hanya tahu nomor pesanan tidak bisa membedakan apa pun.
-- Batalkan: kasir/batal-tahap25.sql.
alter table public.pos_preorders add column if not exists claim_code text;

create or replace function public.pos_checkout(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_now timestamptz := now();
  v_id uuid;
  v_device text := p->>'device';
  v_offline boolean;
  v_client_at timestamptz;
  v_photo text := nullif(trim(p->>'photo_path'), '');
  v_voucher text := nullif(upper(trim(p->>'voucher_code')), '');
  v_total int;
  v_cashier uuid;
  v_dev pos_devices;
  v_held boolean := false;
  v_shift bigint;
  e record;
  v_var record;
  v_price int;
  v_lines jsonb := '[]'::jsonb;
  v_first jsonb; v_vjenis text; v_vitem text; v_diff int;
  v_sub int;
  v_paid int;
  v_disc pos_discounts;
  v_disc_amt int := 0;
  v_server int;
  v_method pos_pay_methods;
  v_po_id bigint; -- pesanan online (pos_preorders dibuat lebih bawah di berkas ini, jadi bukan tipe baris)
  v_cash int;
  v_change int;
  v_phone text;
  v_code text;
  v_day date;
  v_seq int;
  v_no text;
  v_constraint text;
  v_kk_total int;
  v_test boolean := coalesce((p->>'test')::boolean, false);
  v_opt_ids bigint[];
  v_opt_label text;
  v_opt_price int;
  v_cash_part int := coalesce(nullif(p->>'cash_part', '')::int, 0);
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if coalesce(p->>'id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'ID nota tidak valid';
  end if;
  v_id := (p->>'id')::uuid;
  v_offline := coalesce((p->>'offline')::boolean, false);
  v_client_at := (p->>'client_at')::timestamptz;
  v_total := (p->>'total')::int;

  -- Idempoten: kiriman ulang (id sama, kasir sama) mengembalikan hasil yang sama tanpa perubahan.
  perform pg_advisory_xact_lock(hashtextextended('pos_checkout:' || v_id::text, 0));
  select cashier into v_cashier from pos_notas where id = v_id;
  if found then
    if v_cashier is distinct from v_uid then raise exception 'ID nota sudah dipakai'; end if;
    return pos__nota_out(v_id);
  end if;

  if v_client_at is null then raise exception 'Waktu nota kosong'; end if;
  if v_client_at > v_now + interval '5 minutes' then raise exception 'Jam HP tidak sesuai, periksa jam HP'; end if;
  -- Nota online dibuat saat ini juga: jam HP harus dalam 5 menit dari jam server.
  if not v_offline and v_client_at < v_now - interval '5 minutes' then
    raise exception 'Jam HP tidak sesuai, periksa jam HP';
  end if;
  if v_client_at < v_now - interval '3 days' then
    raise exception 'Nota lebih dari 3 hari, laporkan ke pemilik';
  end if;

  -- Perangkat: harus disetujui. Nota offline yang dibuat sebelum HP dicabut tetap diterima tapi ditahan.
  if pos__device_status(v_device) <> 'approved' then
    select * into v_dev from pos_devices where id = v_device;
    if v_offline and v_dev.approved_at is not null and v_dev.revoked_at is not null
       and v_client_at < v_dev.revoked_at then
      v_held := true;
    else
      raise exception 'Perangkat belum disetujui pemilik';
    end if;
  end if;

  -- Nota uji: HP ini sedang mode uji pada jam nota dibuat (offline pun dicek dengan jam nota).
  if v_test then
    if not exists (select 1 from pos_devices where id = v_device and v_client_at >= test_from and v_client_at < test_until) then
      raise exception 'Mode uji sudah berakhir';
    end if;
    if v_held then raise exception 'Perangkat belum disetujui pemilik'; end if;
    if nullif(upper(trim(p->>'voucher_code')), '') is not null then raise exception 'Voucher tidak bisa dipakai di mode uji'; end if;
  end if;

  -- Online: shift terbuka kasir. Offline: shift kasir yang berlaku pada client_at (boleh sudah tertutup).
  -- Baris shift dikunci key share supaya penutupan bersamaan tidak menyelinap.
  if v_offline then
    select id into v_shift from pos_shifts
     where cashier = v_uid and opened_at <= v_client_at and (closed_at is null or closed_at >= v_client_at)
     order by opened_at desc, id desc limit 1 for key share;
    if v_shift is null then raise exception 'Tidak ada shift saat nota dibuat'; end if;
  else
    select id into v_shift from pos_shifts where cashier = v_uid and closed_at is null
     order by opened_at desc, id desc limit 1 for key share;
    if v_shift is null then raise exception 'Buka shift dulu'; end if;
  end if;

  -- Foto bukti: wajib, di folder kasir sendiri, sudah terunggah, belum dipakai nota lain.
  if v_photo is null then raise exception 'Foto bukti wajib'; end if;
  if not pos__photo_ok(v_photo) then
    raise exception 'Foto bukti tidak ditemukan';
  end if;
  if pos__photo_used(v_photo, false) then
    raise exception 'Foto bukti sudah dipakai nota lain';
  end if;

  -- Baris: harga dari server. Online = harga sekarang; offline = harga yang berlaku pada client_at.
  if jsonb_typeof(p->'lines') is distinct from 'array' or jsonb_array_length(p->'lines') = 0 then
    raise exception 'Keranjang kosong';
  end if;
  for e in select (x->>'variant_id')::bigint as vid, (x->>'qty')::int as qty, x->'options' as opts,
                  left(regexp_replace(trim(coalesce(x->>'note', '')), '\s+', ' ', 'g'), 60) as note
             from jsonb_array_elements(p->'lines') with ordinality as t(x, i) order by i loop
    if e.qty is null or e.qty <= 0 or e.qty > 999 then raise exception 'Jumlah item tidak valid'; end if;
    select x.name as vname, x.price, x.active and i.active as active, i.name as iname, i.has_options into v_var
      from pos_variants x join pos_items i on i.id = x.item_id where x.id = e.vid;
    if not found then raise exception 'Menu tidak ada, muat ulang menu'; end if;
    if v_offline then
      select h.price into v_price from pos_price_history h
       where h.variant_id = e.vid and h.valid_from <= v_client_at order by h.valid_from desc limit 1;
      v_price := coalesce(v_price, v_var.price);
    else
      if not v_var.active then raise exception 'Menu sudah tidak dijual, muat ulang menu'; end if;
      v_price := v_var.price;
    end if;
    -- Pilihan pesanan: id unik, ada (aktif, atau nota offline), menu memakai pilihan, satu per grup single.
    -- shortcut: nota offline memakai harga pilihan sekarang (tanpa riwayat harga pilihan); bila nanti harga pilihan sering berubah, tambah riwayat.
    v_opt_ids := '{}'; v_opt_label := ''; v_opt_price := 0;
    if e.opts is not null and jsonb_typeof(e.opts) <> 'null' then
      if jsonb_typeof(e.opts) <> 'array' or jsonb_array_length(e.opts) > 10 then raise exception 'Pilihan pesanan tidak valid'; end if;
      if exists (select 1 from jsonb_array_elements(e.opts) o where jsonb_typeof(o) <> 'number' or o::text !~ '^[0-9]{1,12}$') then
        raise exception 'Pilihan pesanan tidak valid';
      end if;
      select coalesce(array_agg(distinct o::text::bigint), '{}') into v_opt_ids from jsonb_array_elements(e.opts) o;
      if cardinality(v_opt_ids) <> jsonb_array_length(e.opts) then raise exception 'Pilihan pesanan tidak valid'; end if;
    end if;
    if cardinality(v_opt_ids) > 0 then
      if not v_var.has_options then raise exception 'Menu ini tanpa pilihan pesanan, muat ulang menu'; end if;
      if (select count(*) from pos_options where id = any(v_opt_ids) and (active or v_offline)) <> cardinality(v_opt_ids) then
        raise exception 'Pilihan pesanan sudah tidak ada, muat ulang menu';
      end if;
      if exists (select 1 from pos_options where id = any(v_opt_ids) and single group by grp having count(*) > 1) then
        raise exception 'Pilih satu saja per grup pilihan';
      end if;
      select coalesce(sum(price), 0), string_agg(name, ', ' order by sort, id), array_agg(id order by sort, id)
        into v_opt_price, v_opt_label, v_opt_ids from pos_options where id = any(v_opt_ids);
    end if;
    v_lines := v_lines || jsonb_build_object('variant_id', e.vid, 'item_name', v_var.iname,
      'variant_name', v_var.vname, 'qty', e.qty, 'price', v_price + v_opt_price, 'free', false,
      'options', coalesce(v_opt_label, ''), 'option_ids', to_jsonb(v_opt_ids), 'note', e.note);
  end loop;

  -- Voucher TK-: online saja; satu porsi dari baris pertama menjadi gratis.
  if v_voucher is not null then
    if v_offline then raise exception 'Voucher tidak bisa dipakai saat offline'; end if;
    -- dipakai (kk__use_voucher, jalur voucher satu-satunya) setelah nomor nota dibuat, di bawah;
    -- di sini hanya dicek supaya baris gratis tidak dihitung untuk voucher yang tidak ada
    if not exists (select 1 from kk_exchanges where code = v_voucher and kind in ('hadiah','bonus') and used_at is null) then
      raise exception 'Voucher tidak ada atau sudah dipakai';
    end if;
    v_first := v_lines->0;
    -- Tahap 23: voucher harus cocok dengan barang di baris pertama (voucher roti tidak boleh menggratiskan teh).
    select item into v_vitem from kk_exchanges where code = v_voucher;
    v_vjenis := pos__voucher_jenis(v_vitem);
    if v_vjenis = 'booth' and coalesce(v_first->>'variant_name', '') !~* 'struk kenangan' then
      raise exception 'Voucher ini untuk Struk Kenangan: ketuk iPadBooth · Struk Kenangan paling dulu';
    elsif v_vjenis = 'roti' and v_first->>'item_name' <> 'Roti (hadiah)' then
      raise exception 'Voucher ini untuk roti: ketuk Roti (hadiah) paling dulu';
    elsif v_vjenis = 'minuman' and (coalesce(v_first->>'variant_name', '') ~* '^size l|struk kenangan' or v_first->>'item_name' = 'Roti (hadiah)'
                                    or v_first->>'item_name' ~* 'ipadbooth') then
      raise exception 'Voucher ini untuk 1 minuman SIZE M: ketuk minuman SIZE M (atau Es teh (hadiah)) paling dulu';
    elsif v_vjenis = 'upgrade' then
      if coalesce(v_first->>'variant_name', '') !~* '^size l' then
        raise exception 'Voucher Upgrade: ketuk minuman SIZE L paling dulu';
      end if;
      select vl.price - vm.price into v_diff from pos_variants vl
        join pos_variants vm on vm.item_id = vl.item_id and vm.name ~* '^size m' and vm.active
       where vl.id = (v_first->>'variant_id')::bigint order by vm.id limit 1;
      if v_diff is null or v_diff <= 0 then raise exception 'Voucher Upgrade: menu ini tidak punya SIZE M untuk dibandingkan'; end if;
    end if;
    if (v_first->>'qty')::int = 1 then
      v_lines := v_lines - 0;
    else
      v_lines := jsonb_set(v_lines, '{0,qty}', to_jsonb((v_first->>'qty')::int - 1));
    end if;
    if v_vjenis = 'upgrade' then -- hanya selisih SIZE L - SIZE M yang gratis; pembeli membayar harga SIZE M
      v_lines := v_lines || (v_first || jsonb_build_object('qty', 1, 'price', greatest((v_first->>'price')::int - v_diff, 0),
        'variant_name', (v_first->>'variant_name') || ' (upgrade voucher)'));
    else
      v_lines := v_lines || (v_first || jsonb_build_object('qty', 1, 'price', 0, 'free', true));
    end if;
  end if;

  select coalesce(sum(l.qty * l.price), 0), count(*) filter (where not l.free) into v_sub, v_paid
    from jsonb_to_recordset(v_lines) as l(qty int, price int, free boolean);

  if p->>'discount_id' is not null then
    select * into v_disc from pos_discounts
     where id = (p->>'discount_id')::bigint and (active or v_offline);
    if not found then raise exception 'Diskon tidak ada'; end if;
    if not pos__disc_hour_ok(v_disc.hour_from, v_disc.hour_to, v_client_at) then
      raise exception 'Diskon % hanya berlaku jam %.00-%.00', v_disc.name, v_disc.hour_from, v_disc.hour_to;
    end if;
    v_disc_amt := case v_disc.kind when 'persen' then (v_sub::bigint * v_disc.value / 100)::int
                                   else least(v_disc.value, v_sub) end;
  end if;
  v_server := v_sub - v_disc_amt;

  if v_total is null or v_total < 0 then raise exception 'Total tidak valid'; end if;
  if v_total = 0 and v_paid > 0 then raise exception 'Total tidak boleh 0'; end if;
  if not v_offline and v_total <> v_server then raise exception 'Harga berubah, muat ulang menu'; end if;

  select * into v_method from pos_pay_methods where id = (p->>'method_id')::bigint and (active or v_offline);
  if not found then raise exception 'Metode bayar tidak ada'; end if;
  -- Bayar campur: sebagian tunai (tepat, tanpa kembalian) + sisanya metode non-tunai ini.
  if v_cash_part < 0 then raise exception 'Bagian tunai tidak valid'; end if;
  if v_cash_part > 0 then
    if v_method.kind = 'tunai' then raise exception 'Bayar campur: pilih QRIS atau transfer untuk sisanya'; end if;
    if v_cash_part >= v_total then raise exception 'Bagian tunai harus lebih kecil dari total'; end if;
  end if;
  -- Pesanan online (preorder_id, opsional; kasir lama/antrean lama tanpa kunci ini tetap jalan): sudah diterima kasir,
  -- dibayar pelanggan lewat QRIS -> metode harus QRIS penuh (tanpa bagian tunai).
  if nullif(p->>'preorder_id', '') is not null then
    if (p->>'preorder_id') !~ '^[0-9]{1,18}$' then raise exception 'Pesanan online tidak valid'; end if;
    select id into v_po_id from pos_preorders where id = (p->>'preorder_id')::bigint
       and taken_at is not null and rejected_at is null for update;
    if v_po_id is null then
      raise exception 'Pesanan online belum diterima kasir';
    end if;
    if v_method.kind is distinct from 'qris' or v_cash_part > 0 then
      raise exception 'Pesanan online sudah dibayar QRIS: pilih metode QRIS';
    end if;
  end if;
  if v_method.kind = 'tunai' then
    v_cash := (p->>'cash_received')::int;
    if v_cash is null or v_cash < v_total then raise exception 'Uang diterima kurang dari total'; end if;
    v_change := v_cash - v_total;
  end if;

  -- Nomor HP pelanggan -> 62...
  v_phone := regexp_replace(coalesce(p->>'customer_phone', ''), '\D', '', 'g');
  if v_phone = '' then
    v_phone := null;
  else
    if v_phone like '0%' then v_phone := '62' || substr(v_phone, 2);
    elsif v_phone like '8%' then v_phone := '62' || v_phone; end if;
    if v_phone !~ '^62[0-9]{8,13}$' then raise exception 'Nomor HP pelanggan tidak valid'; end if;
  end if;

  -- Total untuk Kolam Koi: tidak pernah melebihi hitungan server (nota offline boleh beda,
  -- tapi tarikan kartu tidak ikut membesar). Total tersimpan di nota tetap uang yang diterima.
  v_kk_total := case when v_test then 0 else least(v_total, v_server) end;  -- nota uji: tanpa kartu

  -- Kode klaim (dibuat HP): wajib bila ada total untuk Kolam Koi.
  if v_kk_total > 0 then
    v_code := upper(regexp_replace(coalesce(p->>'code', ''), '[\s-]', '', 'g'));
    if v_code !~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$' then raise exception 'Kode klaim tidak valid'; end if;
  end if;

  v_day := (v_now at time zone 'Asia/Makassar')::date;
  if v_test then
    -- nomor nota uji terpisah (U...), urutan nota asli K... tidak loncat
    v_no := 'U' || to_char(v_day, 'YYMMDD') || '-' || upper(substr(replace(v_id::text, '-', ''), 1, 6));
  else
    insert into pos_counters(day, seq) values (v_day, 1)
    on conflict (day) do update set seq = pos_counters.seq + 1
    returning seq into v_seq;
    v_no := 'K' || to_char(v_day, 'YYMMDD') || '-' || case when v_seq < 1000 then lpad(v_seq::text, 3, '0') else v_seq::text end;
  end if;

  insert into pos_notas(id, no, cashier, device, shift_id, client_at, received_at, offline, subtotal, discount_id,
    discount_amt, total, server_total, price_mismatch, method_id, cash_received, change, photo_path,
    customer_phone, voucher_code, held, discount_inactive, method_inactive, status, cash_part, customer_name)
  values (v_id, v_no, v_uid, v_device, v_shift, v_client_at, v_now, v_offline, v_sub, v_disc.id,
    v_disc_amt, v_total, v_server, v_total <> v_server, v_method.id, v_cash, v_change, v_photo,
    v_phone, v_voucher, v_held, coalesce(not v_disc.active, false), not v_method.active,
    case when v_test then 'uji' else 'lunas' end, v_cash_part,
    left(regexp_replace(trim(coalesce(p->>'customer_name', '')), '\s+', ' ', 'g'), 30));

  if v_po_id is not null then
    -- kode klaim kartu koi (sama dengan QR struk) disimpan supaya HP pemesan bisa melihatnya (Tahap 25)
    update pos_preorders set nota_id = coalesce(nota_id, v_id), claim_code = coalesce(claim_code, v_code) where id = v_po_id;
  end if;

  insert into pos_nota_lines(nota_id, variant_id, item_name, variant_name, qty, price, free, options, option_ids, note)
  select v_id, (x->>'variant_id')::bigint, x->>'item_name', x->>'variant_name', (x->>'qty')::int,
         (x->>'price')::int, (x->>'free')::boolean, coalesce(x->>'options', ''),
         coalesce((select array_agg(y::text::bigint) from jsonb_array_elements(x->'option_ids') y), '{}'),
         coalesce(x->>'note', '')
    from jsonb_array_elements(v_lines) with ordinality as t(x, i)
   order by t.i;

  -- Stok keluar sesuai resep (termasuk porsi gratis voucher). Menu tanpa resep tidak mengubah stok.
  -- Bahan pilihan pesanan (mis. extra shot) ikut keluar per porsi.
  insert into pos_stock_moves(ingredient_id, kind, qty, nota_id, by_user, at)
  select b.ingredient_id, 'jual', -sum(b.qty), v_id, v_uid, v_now
    from (select r.ingredient_id, r.qty * l.qty as qty
            from pos_nota_lines l join pos_recipes r on r.variant_id = l.variant_id
           where l.nota_id = v_id
          union all
          select o.ingredient_id, o.ingredient_qty * l.qty
            from pos_nota_lines l join pos_options o on o.id = any(l.option_ids)
           where l.nota_id = v_id and o.ingredient_id is not null) b
   where not v_test
   group by b.ingredient_id;

  if v_disc.id is not null then
    perform pos__audit('pos_notas', v_id::text, 'diskon', null,
      jsonb_build_object('no', v_no, 'discount_id', v_disc.id, 'name', v_disc.name, 'amount', v_disc_amt));
  end if;
  if v_voucher is not null then
    -- pakai voucher = transaksi: tercatat dengan nomor nota Kasir Koi ini (laporan voucher pemilik)
    perform kk__use_voucher(v_voucher, v_uid, v_no);
    perform pos__audit('pos_notas', v_id::text, 'voucher', null, jsonb_build_object('no', v_no, 'code', v_voucher));
  end if;

  -- Semua gratis (total 0): tidak ada kode klaim.
  if v_kk_total > 0 then
    begin
      insert into kk_receipts(nota, total, created_by, code_hash, bound_phone, expires_at, pos_nota_id, held)
      values (v_no, v_kk_total, v_uid, encode(extensions.digest(v_code, 'sha256'), 'hex'), v_phone,
              v_now + case when v_phone is not null then interval '7 days' else interval '24 hours' end, v_id, v_held);
    exception when unique_violation then
      get stacked diagnostics v_constraint = constraint_name;
      if v_constraint like '%code_hash%' then raise exception 'Kode bentrok, coba lagi'; end if;
      raise exception 'Nomor nota % sudah terdaftar di Kolam Koi', v_no;
    end;
  end if;

  return pos__nota_out(v_id);
end $$;

drop function if exists public.pos_preorder_status(text);
create or replace function public.pos_preorder_status(p_code text, p_device text default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('status',
             case when p.rejected_at is not null then 'ditolak' when p.taken_at is not null then 'diterima'
                  when pos__po_hidup(p) then case when p.paid_claimed_at is null then 'menunggu_bayar' else 'menunggu_cek' end
                  else 'kedaluwarsa' end,
             'reason', case when p.rejected_at is not null then p.reject_reason end)
           || case when p.taken_at is not null and p.rejected_at is null and p.claim_code is not null
                        and p_device is not null and p.device is not null and p.device = p_device
                   then jsonb_build_object('claim_code', p.claim_code) else '{}'::jsonb end
      from pos_preorders p where p.code = upper(trim(coalesce(p_code, ''))) and p.created_at > now() - interval '1 day'
     order by p.id desc limit 1), jsonb_build_object('status', 'kedaluwarsa', 'reason', null))
$$;
revoke execute on function public.pos_preorder_status(text, text) from public;
grant execute on function public.pos_preorder_status(text, text) to anon, authenticated;

-- ===== Tahap 26 (16 Des 2026): aturan absen & tutup shift =====
-- Pemilik (lewat PUSAT, "Setuju pas aja semuanya"): telat = lewat 15 menit dari jadwal (tidak diblokir); lembur hanya yang
-- disetujui (sudah ada); jadwal shift sudah termasuk waktu tutup; tutup/serah terima dalam jendela 30 menit sebelum s/d 30 menit
-- sesudah akhir jadwal, di luar itu ditandai untuk pemilik; pesanan online ditutup N menit sebelum toko tutup.
-- Batalkan: kasir/batal-tahap26.sql.
do $$ begin  -- toleransi telat 15 menit: sekali saja, saat kolom Tahap 26 belum ada (setelan pemilik sesudahnya tidak ditimpa)
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'pos_settings' and column_name = 'tutup_menit') then
    update public.pos_settings set telat_menit = 15 where id = 1;
  end if;
end $$;
alter table public.pos_settings add column if not exists tutup_menit int not null default 30 check (tutup_menit between 0 and 120);
alter table public.pos_settings add column if not exists pesan_terakhir_menit int not null default 15 check (pesan_terakhir_menit between 0 and 120);
alter table public.pos_shifts add column if not exists close_sched_end timestamptz;
alter table public.pos_shifts add column if not exists close_flag text check (close_flag in ('awal', 'lewat'));

-- Jam tutup toko yang sedang berjalan / berikutnya (dari open_from/open_to WITA); null bila jam buka belum diatur.
create or replace function public.pos__jam_tutup() returns timestamptz
language sql stable security definer set search_path = public as $$
  select case when s.open_to is null then null else
    ((date_trunc('day', w) + make_interval(hours => s.open_to))
      + case when s.open_from is not null and s.open_to <= s.open_from and extract(hour from w) >= s.open_from
             then interval '1 day' else interval '0' end) at time zone 'Asia/Makassar' end
    from pos_settings s cross join lateral (select now() at time zone 'Asia/Makassar' as w) x where s.id = 1
$$;
revoke execute on function public.pos__jam_tutup() from public, anon, authenticated;

-- Pesanan terakhir: pesanan online baru ditolak N menit sebelum jam tutup (0 = mati).
create or replace function public.pos__pesan_terakhir_cek() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_t timestamptz := pos__jam_tutup(); v_n int := (select pesan_terakhir_menit from pos_settings where id = 1);
begin
  if v_t is not null and v_n > 0 and now() >= v_t - make_interval(mins => v_n) and now() < v_t then
    raise exception 'Pesanan online sudah ditutup (pesanan terakhir % menit sebelum toko tutup). Silakan pesan langsung di kasir.', v_n;
  end if;
  return new;
end $$;
revoke execute on function public.pos__pesan_terakhir_cek() from public, anon, authenticated;
drop trigger if exists pos_preorders_pesan_terakhir on public.pos_preorders;
create trigger pos_preorders_pesan_terakhir before insert on public.pos_preorders
  for each row execute function public.pos__pesan_terakhir_cek();

-- Kasir & pemilik: aturan tutup (dibaca semua staf; diubah hanya pemilik 2 langkah).
create or replace function public.pos_aturan_tutup(p jsonb default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k text;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if p is not null then
    if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
    for k in select jsonb_object_keys(p) loop
      if k not in ('tutup_menit', 'pesan_terakhir_menit') then raise exception 'Setelan % tidak dikenal', k; end if;
      if coalesce(p->>k, '') !~ '^[0-9]{1,3}$' or (p->>k)::int > 120 then raise exception 'Isi menit 0 sampai 120'; end if;
    end loop;
    update pos_settings set tutup_menit = coalesce((p->>'tutup_menit')::int, tutup_menit),
           pesan_terakhir_menit = coalesce((p->>'pesan_terakhir_menit')::int, pesan_terakhir_menit) where id = 1;
    perform pos__audit('pos_settings', '1', 'aturan_tutup', null, p);
  end if;
  return (select jsonb_build_object('tutup_menit', tutup_menit, 'pesan_terakhir_menit', pesan_terakhir_menit,
            'telat_menit', telat_menit, 'jam_tutup', pos__jam_tutup()) from pos_settings where id = 1);
end $$;
revoke execute on function public.pos_aturan_tutup(jsonb) from public, anon;
grant execute on function public.pos_aturan_tutup(jsonb) to authenticated;

-- Pemilik: shift yang ditutup di luar jendela pada hari WITA itu (untuk "Perlu perhatian").
create or replace function public.pos_tutup_janggal(p_day date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('shift_id', sh.id, 'name', coalesce(k.name, ''), 'flag', sh.close_flag,
      'closed_at', sh.closed_at, 'sched_end', sh.close_sched_end,
      'menit', round(abs(extract(epoch from sh.closed_at - sh.close_sched_end)) / 60)) order by sh.closed_at)
    from pos_shifts sh left join kk_staff k on k.user_id = sh.cashier
   where sh.close_flag is not null and not sh.practice
     and (sh.closed_at at time zone 'Asia/Makassar')::date = coalesce(p_day, (now() at time zone 'Asia/Makassar')::date)), '[]'::jsonb);
end $$;
revoke execute on function public.pos_tutup_janggal(date) from public, anon;
grant execute on function public.pos_tutup_janggal(date) to authenticated;

create or replace function public.pos_shift_close(p_cash_counted int, p_photo_path text, p_handover boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_photo text := nullif(trim(p_photo_path), ''); v_id bigint; v_end timestamptz; v_flag text;
  v_m int := (select tutup_menit from pos_settings where id = 1);
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if p_cash_counted is null or p_cash_counted < 0 then raise exception 'Hitungan uang tidak valid'; end if;
  if p_handover is null then raise exception 'Pilih serah terima atau tutup toko'; end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_shift', 0));
  -- FOR UPDATE: bentrok dengan FOR KEY SHARE di pos_checkout, jadi tutup shift dan checkout berurutan.
  select id into v_id from pos_shifts where cashier = auth.uid() and closed_at is null
   order by opened_at desc, id desc limit 1 for update;
  if v_id is null then raise exception 'Tidak ada shift terbuka'; end if;
  -- SOP: tutup toko (bukan serah terima) wajib hitung stok dulu, bila resep sudah diatur.
  if not p_handover and pos__stock_required() and not pos__stock_count_ok(v_id) then
    if exists (select 1 from pos_stock_counts where shift_id = v_id and kind = 'tutup') then
      raise exception 'Ada penjualan setelah hitung stok. Hitung stok lagi sebelum tutup toko';
    end if;
    raise exception 'Hitung stok dulu sebelum tutup toko';
  end if;
  if v_photo is null then raise exception 'Foto bukti wajib'; end if;
  if not pos__photo_ok(v_photo) then raise exception 'Foto bukti tidak ditemukan'; end if;
  if pos__photo_used(v_photo, false) then
    raise exception 'Foto bukti sudah dipakai';
  end if;
  update pos_shifts set closed_at = now(), cash_counted = p_cash_counted, close_photo = v_photo,
         handover = p_handover where id = v_id;
  -- Jendela tutup/serah terima (pemilik 16 Des): mulai tutup_menit sebelum akhir jadwal, paling lambat tutup_menit sesudahnya.
  -- Di luar jendela tidak diblokir, hanya ditandai untuk pemilik (bukan lembur).
  select x.akhir into v_end from (
    select (sc.day + sc.end_time + case when sc.end_time <= sc.start_time then interval '1 day' else interval '0' end)::timestamp
             at time zone 'Asia/Makassar' as akhir
      from pos_schedule sc where sc.user_id = auth.uid() and not sc.off
       and sc.day between (now() at time zone 'Asia/Makassar')::date - 1 and (now() at time zone 'Asia/Makassar')::date) x
   order by abs(extract(epoch from now() - x.akhir)) limit 1;
  v_flag := case when v_end is null then null when now() > v_end + make_interval(mins => v_m) then 'lewat'
                 when now() < v_end - make_interval(mins => v_m) then 'awal' end;
  update pos_shifts set close_sched_end = v_end, close_flag = v_flag where id = v_id;
  return jsonb_build_object('shift_id', v_id, 'handover', p_handover, 'flag', v_flag);
end $$;

-- ===== Tahap 27 (16 Des 2026): promo otomatis Kolam + member (opsional) di layar bayar, semua MATI bawaan =====
-- Sakelar pemilik member_di_kasir (bawaan mati). Mesin promo Kolam (kolam/promo.sql) punya sakelar sendiri promo_aktif.
-- Tanpa kolam/promo.sql terpasang: semua bagian promo dilewati.
alter table public.pos_settings add column if not exists member_di_kasir boolean not null default false;
alter table public.pos_notas add column if not exists promo jsonb;
alter table public.pos_notas add column if not exists promo_diskon int not null default 0;

-- Dari daftar kk_promo_berlaku: satu diskon uang terbesar + hadiah non-uang (tarikan/poin hanya bila ada member).
create or replace function public.pos__promo_pilih(p jsonb, p_member boolean) returns jsonb
language sql immutable set search_path = public as $$
  select jsonb_build_object(
    'uang', (select x from jsonb_array_elements(coalesce(p, '[]'::jsonb)) x
              where x->>'jenis' in ('persen', 'rupiah') and (x->>'diskon')::int > 0
              order by (x->>'diskon')::int desc, (x->>'id')::bigint limit 1),
    'hadiah', coalesce((select jsonb_agg(x order by (x->>'id')::bigint) from jsonb_array_elements(coalesce(p, '[]'::jsonb)) x
              where x->>'jenis' not in ('persen', 'rupiah') and (p_member or x->>'jenis' not in ('tarikan', 'poin'))), '[]'::jsonb))
$$;
revoke execute on function public.pos__promo_pilih(jsonb, boolean) from public, anon, authenticated;

-- Kru: cek member (nama panggilan, sahabat, catatan barista, 3 favorit; tanpa nomor/riwayat) + promo yang berlaku.
-- Null bila sakelar member_di_kasir mati.
create or replace function public.pos_promo_cek(p_phone text, p_kode text, p_total int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_phone text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_kode text := nullif(upper(regexp_replace(coalesce(p_kode, ''), '\s', '', 'g')), '');
  v_member uuid; v_fav jsonb;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if not coalesce((select member_di_kasir from pos_settings where id = 1), false) then return null; end if;
  if v_phone like '0%' then v_phone := '62' || substr(v_phone, 2); elsif v_phone like '8%' then v_phone := '62' || v_phone; end if;
  if v_phone !~ '^62[0-9]{8,13}$' then v_phone := null; end if;
  if v_kode is not null and v_kode !~ '^[A-Z0-9]{4,16}$' then v_kode := null; end if;
  if v_phone is not null then
    select user_id into v_member from kk_members where phone = v_phone;
    if v_member is not null and to_regprocedure('public.kk_favorit_member(text)') is not null then
      v_fav := kk_favorit_member(v_phone) - 'kunjungan';
    end if;
  end if;
  return jsonb_build_object('member', v_fav, 'terdaftar', v_member is not null,
    'promo', case when coalesce(p_total, 0) > 0 and to_regprocedure('public.kk_promo_berlaku(uuid,integer,timestamp with time zone,text)') is not null
                  then pos__promo_pilih(kk_promo_berlaku(v_member, p_total, now(), v_kode), v_member is not null) end);
end $$;
revoke execute on function public.pos_promo_cek(text, text, int) from public, anon;
grant execute on function public.pos_promo_cek(text, text, int) to authenticated;

create or replace function public.pos_aturan_tutup(p jsonb default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k text;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if p is not null then
    if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
    for k in select jsonb_object_keys(p) loop
      if k = 'member_di_kasir' then
        if jsonb_typeof(p->k) <> 'boolean' then raise exception 'Isi ya atau tidak'; end if;
      elsif k not in ('tutup_menit', 'pesan_terakhir_menit') then raise exception 'Setelan % tidak dikenal', k;
      elsif coalesce(p->>k, '') !~ '^[0-9]{1,3}$' or (p->>k)::int > 120 then raise exception 'Isi menit 0 sampai 120'; end if;
    end loop;
    update pos_settings set tutup_menit = coalesce((p->>'tutup_menit')::int, tutup_menit),
           pesan_terakhir_menit = coalesce((p->>'pesan_terakhir_menit')::int, pesan_terakhir_menit),
           member_di_kasir = coalesce((p->>'member_di_kasir')::boolean, member_di_kasir) where id = 1;
    perform pos__audit('pos_settings', '1', 'aturan_tutup', null, p);
  end if;
  return (select jsonb_build_object('tutup_menit', tutup_menit, 'pesan_terakhir_menit', pesan_terakhir_menit,
            'telat_menit', telat_menit, 'jam_tutup', pos__jam_tutup(), 'member_di_kasir', member_di_kasir) from pos_settings where id = 1);
end $$;
revoke execute on function public.pos_aturan_tutup(jsonb) from public, anon;
grant execute on function public.pos_aturan_tutup(jsonb) to authenticated;

create or replace function public.pos_checkout(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_now timestamptz := now();
  v_id uuid;
  v_device text := p->>'device';
  v_offline boolean;
  v_client_at timestamptz;
  v_photo text := nullif(trim(p->>'photo_path'), '');
  v_voucher text := nullif(upper(trim(p->>'voucher_code')), '');
  v_total int;
  v_cashier uuid;
  v_dev pos_devices;
  v_held boolean := false;
  v_shift bigint;
  e record;
  v_var record;
  v_price int;
  v_lines jsonb := '[]'::jsonb;
  v_first jsonb; v_vjenis text; v_vitem text; v_diff int;
  v_sub int;
  v_paid int;
  v_disc pos_discounts;
  v_disc_amt int := 0;
  v_server int;
  v_method pos_pay_methods;
  v_po_id bigint; -- pesanan online (pos_preorders dibuat lebih bawah di berkas ini, jadi bukan tipe baris)
  v_cash int;
  v_change int;
  v_phone text;
  v_code text;
  v_day date;
  v_seq int;
  v_no text;
  v_constraint text;
  v_kk_total int;
  v_test boolean := coalesce((p->>'test')::boolean, false);
  v_opt_ids bigint[];
  v_opt_label text;
  v_opt_price int;
  v_cash_part int := coalesce(nullif(p->>'cash_part', '')::int, 0);
  v_member uuid;
  v_pkode text;
  v_pr jsonb;
  v_pamt int := 0;
  v_px jsonb;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if coalesce(p->>'id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'ID nota tidak valid';
  end if;
  v_id := (p->>'id')::uuid;
  v_offline := coalesce((p->>'offline')::boolean, false);
  v_client_at := (p->>'client_at')::timestamptz;
  v_total := (p->>'total')::int;

  -- Idempoten: kiriman ulang (id sama, kasir sama) mengembalikan hasil yang sama tanpa perubahan.
  perform pg_advisory_xact_lock(hashtextextended('pos_checkout:' || v_id::text, 0));
  select cashier into v_cashier from pos_notas where id = v_id;
  if found then
    if v_cashier is distinct from v_uid then raise exception 'ID nota sudah dipakai'; end if;
    return pos__nota_out(v_id);
  end if;

  if v_client_at is null then raise exception 'Waktu nota kosong'; end if;
  if v_client_at > v_now + interval '5 minutes' then raise exception 'Jam HP tidak sesuai, periksa jam HP'; end if;
  -- Nota online dibuat saat ini juga: jam HP harus dalam 5 menit dari jam server.
  if not v_offline and v_client_at < v_now - interval '5 minutes' then
    raise exception 'Jam HP tidak sesuai, periksa jam HP';
  end if;
  if v_client_at < v_now - interval '3 days' then
    raise exception 'Nota lebih dari 3 hari, laporkan ke pemilik';
  end if;

  -- Perangkat: harus disetujui. Nota offline yang dibuat sebelum HP dicabut tetap diterima tapi ditahan.
  if pos__device_status(v_device) <> 'approved' then
    select * into v_dev from pos_devices where id = v_device;
    if v_offline and v_dev.approved_at is not null and v_dev.revoked_at is not null
       and v_client_at < v_dev.revoked_at then
      v_held := true;
    else
      raise exception 'Perangkat belum disetujui pemilik';
    end if;
  end if;

  -- Nota uji: HP ini sedang mode uji pada jam nota dibuat (offline pun dicek dengan jam nota).
  if v_test then
    if not exists (select 1 from pos_devices where id = v_device and v_client_at >= test_from and v_client_at < test_until) then
      raise exception 'Mode uji sudah berakhir';
    end if;
    if v_held then raise exception 'Perangkat belum disetujui pemilik'; end if;
    if nullif(upper(trim(p->>'voucher_code')), '') is not null then raise exception 'Voucher tidak bisa dipakai di mode uji'; end if;
  end if;

  -- Online: shift terbuka kasir. Offline: shift kasir yang berlaku pada client_at (boleh sudah tertutup).
  -- Baris shift dikunci key share supaya penutupan bersamaan tidak menyelinap.
  if v_offline then
    select id into v_shift from pos_shifts
     where cashier = v_uid and opened_at <= v_client_at and (closed_at is null or closed_at >= v_client_at)
     order by opened_at desc, id desc limit 1 for key share;
    if v_shift is null then raise exception 'Tidak ada shift saat nota dibuat'; end if;
  else
    select id into v_shift from pos_shifts where cashier = v_uid and closed_at is null
     order by opened_at desc, id desc limit 1 for key share;
    if v_shift is null then raise exception 'Buka shift dulu'; end if;
  end if;

  -- Foto bukti: wajib, di folder kasir sendiri, sudah terunggah, belum dipakai nota lain.
  if v_photo is null then raise exception 'Foto bukti wajib'; end if;
  if not pos__photo_ok(v_photo) then
    raise exception 'Foto bukti tidak ditemukan';
  end if;
  if pos__photo_used(v_photo, false) then
    raise exception 'Foto bukti sudah dipakai nota lain';
  end if;

  -- Baris: harga dari server. Online = harga sekarang; offline = harga yang berlaku pada client_at.
  if jsonb_typeof(p->'lines') is distinct from 'array' or jsonb_array_length(p->'lines') = 0 then
    raise exception 'Keranjang kosong';
  end if;
  for e in select (x->>'variant_id')::bigint as vid, (x->>'qty')::int as qty, x->'options' as opts,
                  left(regexp_replace(trim(coalesce(x->>'note', '')), '\s+', ' ', 'g'), 60) as note
             from jsonb_array_elements(p->'lines') with ordinality as t(x, i) order by i loop
    if e.qty is null or e.qty <= 0 or e.qty > 999 then raise exception 'Jumlah item tidak valid'; end if;
    select x.name as vname, x.price, x.active and i.active as active, i.name as iname, i.has_options into v_var
      from pos_variants x join pos_items i on i.id = x.item_id where x.id = e.vid;
    if not found then raise exception 'Menu tidak ada, muat ulang menu'; end if;
    if v_offline then
      select h.price into v_price from pos_price_history h
       where h.variant_id = e.vid and h.valid_from <= v_client_at order by h.valid_from desc limit 1;
      v_price := coalesce(v_price, v_var.price);
    else
      if not v_var.active then raise exception 'Menu sudah tidak dijual, muat ulang menu'; end if;
      v_price := v_var.price;
    end if;
    -- Pilihan pesanan: id unik, ada (aktif, atau nota offline), menu memakai pilihan, satu per grup single.
    -- shortcut: nota offline memakai harga pilihan sekarang (tanpa riwayat harga pilihan); bila nanti harga pilihan sering berubah, tambah riwayat.
    v_opt_ids := '{}'; v_opt_label := ''; v_opt_price := 0;
    if e.opts is not null and jsonb_typeof(e.opts) <> 'null' then
      if jsonb_typeof(e.opts) <> 'array' or jsonb_array_length(e.opts) > 10 then raise exception 'Pilihan pesanan tidak valid'; end if;
      if exists (select 1 from jsonb_array_elements(e.opts) o where jsonb_typeof(o) <> 'number' or o::text !~ '^[0-9]{1,12}$') then
        raise exception 'Pilihan pesanan tidak valid';
      end if;
      select coalesce(array_agg(distinct o::text::bigint), '{}') into v_opt_ids from jsonb_array_elements(e.opts) o;
      if cardinality(v_opt_ids) <> jsonb_array_length(e.opts) then raise exception 'Pilihan pesanan tidak valid'; end if;
    end if;
    if cardinality(v_opt_ids) > 0 then
      if not v_var.has_options then raise exception 'Menu ini tanpa pilihan pesanan, muat ulang menu'; end if;
      if (select count(*) from pos_options where id = any(v_opt_ids) and (active or v_offline)) <> cardinality(v_opt_ids) then
        raise exception 'Pilihan pesanan sudah tidak ada, muat ulang menu';
      end if;
      if exists (select 1 from pos_options where id = any(v_opt_ids) and single group by grp having count(*) > 1) then
        raise exception 'Pilih satu saja per grup pilihan';
      end if;
      select coalesce(sum(price), 0), string_agg(name, ', ' order by sort, id), array_agg(id order by sort, id)
        into v_opt_price, v_opt_label, v_opt_ids from pos_options where id = any(v_opt_ids);
    end if;
    v_lines := v_lines || jsonb_build_object('variant_id', e.vid, 'item_name', v_var.iname,
      'variant_name', v_var.vname, 'qty', e.qty, 'price', v_price + v_opt_price, 'free', false,
      'options', coalesce(v_opt_label, ''), 'option_ids', to_jsonb(v_opt_ids), 'note', e.note);
  end loop;

  -- Voucher TK-: online saja; satu porsi dari baris pertama menjadi gratis.
  if v_voucher is not null then
    if v_offline then raise exception 'Voucher tidak bisa dipakai saat offline'; end if;
    -- dipakai (kk__use_voucher, jalur voucher satu-satunya) setelah nomor nota dibuat, di bawah;
    -- di sini hanya dicek supaya baris gratis tidak dihitung untuk voucher yang tidak ada
    if not exists (select 1 from kk_exchanges where code = v_voucher and kind in ('hadiah','bonus') and used_at is null) then
      raise exception 'Voucher tidak ada atau sudah dipakai';
    end if;
    v_first := v_lines->0;
    -- Tahap 23: voucher harus cocok dengan barang di baris pertama (voucher roti tidak boleh menggratiskan teh).
    select item into v_vitem from kk_exchanges where code = v_voucher;
    v_vjenis := pos__voucher_jenis(v_vitem);
    if v_vjenis = 'booth' and coalesce(v_first->>'variant_name', '') !~* 'struk kenangan' then
      raise exception 'Voucher ini untuk Struk Kenangan: ketuk iPadBooth · Struk Kenangan paling dulu';
    elsif v_vjenis = 'roti' and v_first->>'item_name' <> 'Roti (hadiah)' then
      raise exception 'Voucher ini untuk roti: ketuk Roti (hadiah) paling dulu';
    elsif v_vjenis = 'minuman' and (coalesce(v_first->>'variant_name', '') ~* '^size l|struk kenangan' or v_first->>'item_name' = 'Roti (hadiah)'
                                    or v_first->>'item_name' ~* 'ipadbooth') then
      raise exception 'Voucher ini untuk 1 minuman SIZE M: ketuk minuman SIZE M (atau Es teh (hadiah)) paling dulu';
    elsif v_vjenis = 'upgrade' then
      if coalesce(v_first->>'variant_name', '') !~* '^size l' then
        raise exception 'Voucher Upgrade: ketuk minuman SIZE L paling dulu';
      end if;
      select vl.price - vm.price into v_diff from pos_variants vl
        join pos_variants vm on vm.item_id = vl.item_id and vm.name ~* '^size m' and vm.active
       where vl.id = (v_first->>'variant_id')::bigint order by vm.id limit 1;
      if v_diff is null or v_diff <= 0 then raise exception 'Voucher Upgrade: menu ini tidak punya SIZE M untuk dibandingkan'; end if;
    end if;
    if (v_first->>'qty')::int = 1 then
      v_lines := v_lines - 0;
    else
      v_lines := jsonb_set(v_lines, '{0,qty}', to_jsonb((v_first->>'qty')::int - 1));
    end if;
    if v_vjenis = 'upgrade' then -- hanya selisih SIZE L - SIZE M yang gratis; pembeli membayar harga SIZE M
      v_lines := v_lines || (v_first || jsonb_build_object('qty', 1, 'price', greatest((v_first->>'price')::int - v_diff, 0),
        'variant_name', (v_first->>'variant_name') || ' (upgrade voucher)'));
    else
      v_lines := v_lines || (v_first || jsonb_build_object('qty', 1, 'price', 0, 'free', true));
    end if;
  end if;

  select coalesce(sum(l.qty * l.price), 0), count(*) filter (where not l.free) into v_sub, v_paid
    from jsonb_to_recordset(v_lines) as l(qty int, price int, free boolean);

  -- Nomor HP pelanggan -> 62...
  v_phone := regexp_replace(coalesce(p->>'customer_phone', ''), '\D', '', 'g');
  if v_phone = '' then
    v_phone := null;
  else
    if v_phone like '0%' then v_phone := '62' || substr(v_phone, 2);
    elsif v_phone like '8%' then v_phone := '62' || v_phone; end if;
    if v_phone !~ '^62[0-9]{8,13}$' then raise exception 'Nomor HP pelanggan tidak valid'; end if;
  end if;

  if p->>'discount_id' is not null then
    select * into v_disc from pos_discounts
     where id = (p->>'discount_id')::bigint and (active or v_offline);
    if not found then raise exception 'Diskon tidak ada'; end if;
    if not pos__disc_hour_ok(v_disc.hour_from, v_disc.hour_to, v_client_at) then
      raise exception 'Diskon % hanya berlaku jam %.00-%.00', v_disc.name, v_disc.hour_from, v_disc.hour_to;
    end if;
    v_disc_amt := case v_disc.kind when 'persen' then (v_sub::bigint * v_disc.value / 100)::int
                                   else least(v_disc.value, v_sub) end;
  end if;
  -- Tahap 27: promo otomatis Kolam (mesin kk_promo). Hanya bila HP kasir memintanya (kunci 'promo'), sakelar
  -- member_di_kasir nyala, mesin promo terpasang, dan bukan nota uji. Satu diskon uang terbesar dibanding diskon manual:
  -- yang lebih besar menang, tidak digabung. Hadiah non-uang ikut semua. Nota offline dihitung pada jam nota.
  if p ? 'promo' and not v_test and v_sub > 0 and coalesce((select member_di_kasir from pos_settings where id = 1), false)
     and to_regprocedure('public.kk_promo_berlaku(uuid,integer,timestamp with time zone,text)') is not null then
    v_pkode := nullif(upper(regexp_replace(coalesce(p->>'promo_kode', ''), '\s', '', 'g')), '');
    if v_pkode is not null and v_pkode !~ '^[A-Z0-9]{4,16}$' then raise exception 'Kode promo tidak valid'; end if;
    if v_phone is not null then select user_id into v_member from kk_members where phone = v_phone; end if;
    v_pr := pos__promo_pilih(kk_promo_berlaku(v_member, v_sub, v_client_at, v_pkode), v_member is not null);
    if coalesce((v_pr->'uang'->>'diskon')::int, 0) > v_disc_amt then
      v_pamt := (v_pr->'uang'->>'diskon')::int;
      v_disc := null; v_disc_amt := 0;  -- promo menang: diskon manual tidak dipakai
    else
      v_pr := v_pr || jsonb_build_object('uang', null);
    end if;
    if v_pr->'uang' = 'null'::jsonb and jsonb_array_length(v_pr->'hadiah') = 0 then v_pr := null; end if;
  end if;
  v_server := v_sub - v_disc_amt - v_pamt;

  if v_total is null or v_total < 0 then raise exception 'Total tidak valid'; end if;
  if v_total = 0 and v_paid > 0 then raise exception 'Total tidak boleh 0'; end if;
  if not v_offline and v_total <> v_server then raise exception 'Harga berubah, muat ulang menu'; end if;

  select * into v_method from pos_pay_methods where id = (p->>'method_id')::bigint and (active or v_offline);
  if not found then raise exception 'Metode bayar tidak ada'; end if;
  -- Bayar campur: sebagian tunai (tepat, tanpa kembalian) + sisanya metode non-tunai ini.
  if v_cash_part < 0 then raise exception 'Bagian tunai tidak valid'; end if;
  if v_cash_part > 0 then
    if v_method.kind = 'tunai' then raise exception 'Bayar campur: pilih QRIS atau transfer untuk sisanya'; end if;
    if v_cash_part >= v_total then raise exception 'Bagian tunai harus lebih kecil dari total'; end if;
  end if;
  -- Pesanan online (preorder_id, opsional; kasir lama/antrean lama tanpa kunci ini tetap jalan): sudah diterima kasir,
  -- dibayar pelanggan lewat QRIS -> metode harus QRIS penuh (tanpa bagian tunai).
  if nullif(p->>'preorder_id', '') is not null then
    if (p->>'preorder_id') !~ '^[0-9]{1,18}$' then raise exception 'Pesanan online tidak valid'; end if;
    select id into v_po_id from pos_preorders where id = (p->>'preorder_id')::bigint
       and taken_at is not null and rejected_at is null for update;
    if v_po_id is null then
      raise exception 'Pesanan online belum diterima kasir';
    end if;
    if v_method.kind is distinct from 'qris' or v_cash_part > 0 then
      raise exception 'Pesanan online sudah dibayar QRIS: pilih metode QRIS';
    end if;
  end if;
  if v_method.kind = 'tunai' then
    v_cash := (p->>'cash_received')::int;
    if v_cash is null or v_cash < v_total then raise exception 'Uang diterima kurang dari total'; end if;
    v_change := v_cash - v_total;
  end if;


  -- Total untuk Kolam Koi: tidak pernah melebihi hitungan server (nota offline boleh beda,
  -- tapi tarikan kartu tidak ikut membesar). Total tersimpan di nota tetap uang yang diterima.
  v_kk_total := case when v_test then 0 else least(v_total, v_server) end;  -- nota uji: tanpa kartu

  -- Kode klaim (dibuat HP): wajib bila ada total untuk Kolam Koi.
  if v_kk_total > 0 then
    v_code := upper(regexp_replace(coalesce(p->>'code', ''), '[\s-]', '', 'g'));
    if v_code !~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$' then raise exception 'Kode klaim tidak valid'; end if;
  end if;

  v_day := (v_now at time zone 'Asia/Makassar')::date;
  if v_test then
    -- nomor nota uji terpisah (U...), urutan nota asli K... tidak loncat
    v_no := 'U' || to_char(v_day, 'YYMMDD') || '-' || upper(substr(replace(v_id::text, '-', ''), 1, 6));
  else
    insert into pos_counters(day, seq) values (v_day, 1)
    on conflict (day) do update set seq = pos_counters.seq + 1
    returning seq into v_seq;
    v_no := 'K' || to_char(v_day, 'YYMMDD') || '-' || case when v_seq < 1000 then lpad(v_seq::text, 3, '0') else v_seq::text end;
  end if;

  insert into pos_notas(id, no, cashier, device, shift_id, client_at, received_at, offline, subtotal, discount_id,
    discount_amt, total, server_total, price_mismatch, method_id, cash_received, change, photo_path,
    customer_phone, voucher_code, held, discount_inactive, method_inactive, status, cash_part, customer_name, promo, promo_diskon)
  values (v_id, v_no, v_uid, v_device, v_shift, v_client_at, v_now, v_offline, v_sub, v_disc.id,
    v_disc_amt, v_total, v_server, v_total <> v_server, v_method.id, v_cash, v_change, v_photo,
    v_phone, v_voucher, v_held, coalesce(not v_disc.active, false), not v_method.active,
    case when v_test then 'uji' else 'lunas' end, v_cash_part,
    left(regexp_replace(trim(coalesce(p->>'customer_name', '')), '\s+', ' ', 'g'), 30), v_pr, v_pamt);

  if v_po_id is not null then
    -- kode klaim kartu koi (sama dengan QR struk) disimpan supaya HP pemesan bisa melihatnya (Tahap 25)
    update pos_preorders set nota_id = coalesce(nota_id, v_id), claim_code = coalesce(claim_code, v_code) where id = v_po_id;
  end if;

  insert into pos_nota_lines(nota_id, variant_id, item_name, variant_name, qty, price, free, options, option_ids, note)
  select v_id, (x->>'variant_id')::bigint, x->>'item_name', x->>'variant_name', (x->>'qty')::int,
         (x->>'price')::int, (x->>'free')::boolean, coalesce(x->>'options', ''),
         coalesce((select array_agg(y::text::bigint) from jsonb_array_elements(x->'option_ids') y), '{}'),
         coalesce(x->>'note', '')
    from jsonb_array_elements(v_lines) with ordinality as t(x, i)
   order by t.i;

  -- Stok keluar sesuai resep (termasuk porsi gratis voucher). Menu tanpa resep tidak mengubah stok.
  -- Bahan pilihan pesanan (mis. extra shot) ikut keluar per porsi.
  insert into pos_stock_moves(ingredient_id, kind, qty, nota_id, by_user, at)
  select b.ingredient_id, 'jual', -sum(b.qty), v_id, v_uid, v_now
    from (select r.ingredient_id, r.qty * l.qty as qty
            from pos_nota_lines l join pos_recipes r on r.variant_id = l.variant_id
           where l.nota_id = v_id
          union all
          select o.ingredient_id, o.ingredient_qty * l.qty
            from pos_nota_lines l join pos_options o on o.id = any(l.option_ids)
           where l.nota_id = v_id and o.ingredient_id is not null) b
   where not v_test
   group by b.ingredient_id;

  if v_disc.id is not null then
    perform pos__audit('pos_notas', v_id::text, 'diskon', null,
      jsonb_build_object('no', v_no, 'discount_id', v_disc.id, 'name', v_disc.name, 'amount', v_disc_amt));
  end if;
  if v_voucher is not null then
    -- pakai voucher = transaksi: tercatat dengan nomor nota Kasir Koi ini (laporan voucher pemilik)
    perform kk__use_voucher(v_voucher, v_uid, v_no);
    perform pos__audit('pos_notas', v_id::text, 'voucher', null, jsonb_build_object('no', v_no, 'code', v_voucher));
  end if;

  -- Semua gratis (total 0): tidak ada kode klaim.
  if v_kk_total > 0 then
    begin
      insert into kk_receipts(nota, total, created_by, code_hash, bound_phone, expires_at, pos_nota_id, held)
      values (v_no, v_kk_total, v_uid, encode(extensions.digest(v_code, 'sha256'), 'hex'), v_phone,
              v_now + case when v_phone is not null then interval '7 days' else interval '24 hours' end, v_id, v_held);
    exception when unique_violation then
      get stacked diagnostics v_constraint = constraint_name;
      if v_constraint like '%code_hash%' then raise exception 'Kode bentrok, coba lagi'; end if;
      raise exception 'Nomor nota % sudah terdaftar di Kolam Koi', v_no;
    end;
  end if;

  -- Tahap 27: catat promo terpakai (kuota dicek ulang). Null = kuota habis di antara hitung dan lunas: nota tetap sah.
  if v_pr is not null then
    for v_px in select x from jsonb_array_elements(v_pr->'hadiah') x
                union all select v_pr->'uang' where v_pr->'uang' <> 'null'::jsonb loop
      if kk_promo_pakai((v_px->>'id')::bigint, v_member, v_no, v_sub, v_pkode) is null then
        perform pos__audit('pos_notas', v_id::text, 'promo_lewat_kuota', null, jsonb_build_object('no', v_no, 'promo', v_px->>'nama'));
      end if;
    end loop;
  end if;

  return pos__nota_out(v_id);
end $$;

-- ===== Tahap 28 (16 Des 2026): SDM gelombang 1 sisa: pulang cepat, koreksi absen, tanggal tidak boleh libur, absen dari HP terdaftar =====
-- Pemilik: "Iya lanjut" (sisa SDM gelombang 1). Absen dari HP terdaftar MATI bawaan (sakelar di Atur). Pulang cepat memakai toleransi
-- yang sama dengan telat (telat_menit). Batalkan: kasir/batal-tahap28.sql.
alter table public.pos_settings add column if not exists absen_hp_terdaftar boolean not null default false;
alter table public.pos_special_days add column if not exists larang boolean not null default false;

create table if not exists public.pos_attend_fix(
  id bigserial primary key,
  user_id uuid not null,
  kind text not null check (kind in ('masuk','pulang')),
  at timestamptz not null,
  reason text not null check (length(trim(reason)) >= 5),
  status text not null default 'menunggu' check (status in ('menunggu','ok','ditolak')),
  created_at timestamptz not null default now(),
  decided_by uuid,
  decided_at timestamptz,
  attendance_id bigint
);
create index if not exists pos_attend_fix_user on public.pos_attend_fix(user_id, created_at);
alter table public.pos_attend_fix enable row level security;
revoke all on table public.pos_attend_fix from public, anon, authenticated;
grant select, insert, update, delete on table public.pos_attend_fix to service_role;
revoke all on sequence public.pos_attend_fix_id_seq from public, anon, authenticated;
grant usage, select on sequence public.pos_attend_fix_id_seq to service_role;

-- 42: absen hanya dari HP kasir yang disetujui pemilik (bila sakelar nyala). Koreksi yang disetujui pemilik tidak dicek.
create or replace function public.pos__absen_hp_cek() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.photo_path not like 'koreksi:%' and coalesce((select absen_hp_terdaftar from pos_settings where id = 1), false)
     and pos__device_status(new.device) <> 'approved' then
    raise exception 'Absen hanya dari HP kasir yang terdaftar. Pakai HP kasir toko.';
  end if;
  return new;
end $$;
revoke execute on function public.pos__absen_hp_cek() from public, anon, authenticated;
drop trigger if exists pos_attendance_hp_cek on public.pos_attendance;
create trigger pos_attendance_hp_cek before insert on public.pos_attendance
  for each row execute function public.pos__absen_hp_cek();

-- 7: tanggal yang ditandai pemilik "tidak boleh libur" menolak pengajuan libur (sakit/darurat tetap boleh).
create or replace function public.pos__libur_larang_cek() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_note text;
begin
  if new.kind = 'libur' then
    select note into v_note from pos_special_days where day = new.day and larang;
    if found then
      raise exception 'Tanggal % tidak boleh libur (%). Bicarakan dengan pemilik.', to_char(new.day, 'DD/MM'), coalesce(nullif(v_note, ''), 'hari khusus');
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.pos__libur_larang_cek() from public, anon, authenticated;
drop trigger if exists pos_leave_larang_cek on public.pos_leave;
create trigger pos_leave_larang_cek before insert on public.pos_leave
  for each row execute function public.pos__libur_larang_cek();

-- Pemilik: hari khusus + tanda tidak boleh libur. Versi 2 argumen lama tetap ada (larang tidak diubah).
create or replace function public.pos_special_day_set(p_day date, p_note text, p_larang boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_day is null then raise exception 'Pilih tanggal'; end if;
  if p_note is null then delete from pos_special_days where day = p_day;
  else insert into pos_special_days(day, note, larang) values (p_day, left(trim(p_note), 60), coalesce(p_larang, false))
       on conflict (day) do update set note = excluded.note, larang = excluded.larang;
  end if;
  perform pos__audit('pos_special_days', p_day::text, 'hari_khusus', null, jsonb_build_object('note', p_note, 'larang', p_larang));
end $$;
revoke execute on function public.pos_special_day_set(date, text, boolean) from public, anon;
grant execute on function public.pos_special_day_set(date, text, boolean) to authenticated;

-- Kru & pemilik: tanggal tidak boleh libur, hari ini s/d 90 hari ke depan.
create or replace function public.pos_libur_larang() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_today date := (now() at time zone 'Asia/Makassar')::date;
begin
  if not kk_is_staff() then raise exception 'Khusus kru'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('day', day, 'note', note) order by day)
    from pos_special_days where larang and day between v_today and v_today + 90), '[]'::jsonb);
end $$;
revoke execute on function public.pos_libur_larang() from public, anon;
grant execute on function public.pos_libur_larang() to authenticated;

-- 2: pemilik: hari kru pulang lebih cepat dari akhir jadwal (lebih dari telat_menit), rentang maks 62 hari.
create or replace function public.pos_absen_pulang_cepat(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_tol int := (select telat_menit from pos_settings where id = 1);
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 62 then raise exception 'Rentang tanggal maksimal 62 hari'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('user_id', x.user_id, 'name', coalesce(k.name, ''), 'day', x.day,
      'menit', round(extract(epoch from x.s1 - x.a1) / 60)::int) order by x.day, k.name)
    from (select sc.user_id, sc.day,
                 (sc.day + sc.end_time + case when sc.end_time <= sc.start_time then interval '1 day' else interval '0' end)::timestamp
                   at time zone 'Asia/Makassar' as s1,
                 (select max(p.at) from pos_attendance m
                    join lateral (select y.at, y.kind from pos_attendance y where y.user_id = m.user_id and y.at > m.at order by y.at, y.id limit 1) p on true
                   where m.user_id = sc.user_id and m.kind = 'masuk' and p.kind = 'pulang' and p.at - m.at <= interval '16 hours'
                     and (m.at at time zone 'Asia/Makassar')::date = sc.day) as a1
            from pos_schedule sc where not sc.off and sc.day between p_from and p_to) x
    left join kk_staff k on k.user_id = x.user_id
   where x.a1 is not null and x.a1 < x.s1 - make_interval(mins => v_tol)), '[]'::jsonb);
end $$;
revoke execute on function public.pos_absen_pulang_cepat(date, date) from public, anon;
grant execute on function public.pos_absen_pulang_cepat(date, date) to authenticated;

-- 3: kru minta koreksi absen (lupa absen masuk/pulang), maks 7 hari ke belakang, maks 3 menunggu.
create or replace function public.pos_absen_koreksi_minta(p_kind text, p_at timestamptz, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_reason text := left(regexp_replace(trim(coalesce(p_reason, '')), '\s+', ' ', 'g'), 200); v_id bigint;
begin
  if not kk_is_staff() then raise exception 'Khusus kru'; end if;
  if coalesce(p_kind, '') not in ('masuk', 'pulang') then raise exception 'Pilih masuk atau pulang'; end if;
  if p_at is null or p_at > now() then raise exception 'Jam tidak boleh di masa depan'; end if;
  if p_at < now() - interval '7 days' then raise exception 'Koreksi paling lama 7 hari ke belakang'; end if;
  if length(v_reason) < 5 then raise exception 'Tulis alasannya (minimal 5 huruf)'; end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_attend:' || auth.uid()::text, 0));
  if (select count(*) from pos_attend_fix where user_id = auth.uid() and status = 'menunggu') >= 3 then
    raise exception 'Masih ada 3 koreksi menunggu pemilik';
  end if;
  if exists (select 1 from pos_attendance where user_id = auth.uid() and kind = p_kind and at between p_at - interval '30 minutes' and p_at + interval '30 minutes') then
    raise exception 'Sudah ada absen % di sekitar jam itu', p_kind;
  end if;
  insert into pos_attend_fix(user_id, kind, at, reason) values (auth.uid(), p_kind, p_at, v_reason) returning id into v_id;
  perform pos__audit('pos_attend_fix', v_id::text, 'minta', null, jsonb_build_object('kind', p_kind, 'at', p_at));
  return jsonb_build_object('id', v_id);
end $$;
revoke execute on function public.pos_absen_koreksi_minta(text, timestamptz, text) from public, anon;
grant execute on function public.pos_absen_koreksi_minta(text, timestamptz, text) to authenticated;

-- Kru: koreksi sendiri 30 hari terakhir. Pemilik: juga semua yang menunggu.
create or replace function public.pos_absen_koreksi_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus kru'; end if;
  return jsonb_build_object(
    'saya', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'at', at, 'reason', reason, 'status', status) order by created_at desc)
      from pos_attend_fix where user_id = auth.uid() and created_at > now() - interval '30 days'), '[]'::jsonb),
    'menunggu', case when kk_owner_mfa() then coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'user_id', f.user_id, 'name', coalesce(k.name, ''),
        'kind', f.kind, 'at', f.at, 'reason', f.reason, 'created_at', f.created_at) order by f.created_at)
      from pos_attend_fix f left join kk_staff k on k.user_id = f.user_id where f.status = 'menunggu'), '[]'::jsonb) end);
end $$;
revoke execute on function public.pos_absen_koreksi_list() from public, anon;
grant execute on function public.pos_absen_koreksi_list() to authenticated;

-- Pemilik: setujui = absen ditambahkan pada jam yang diminta (tanpa selfie, ditandai koreksi); tolak = tidak berubah.
create or replace function public.pos_absen_koreksi_putus(p_id bigint, p_ok boolean) returns void
language plpgsql security definer set search_path = public as $$
declare f pos_attend_fix; v_att bigint;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_ok is null then raise exception 'Pilih setujui atau tolak'; end if;
  update pos_attend_fix set status = case when p_ok then 'ok' else 'ditolak' end, decided_by = auth.uid(), decided_at = now()
   where id = p_id and status = 'menunggu' returning * into f;
  if f.id is null then raise exception 'Koreksi tidak ada atau sudah diputuskan'; end if;
  if p_ok then
    insert into pos_attendance(user_id, kind, at, photo_path, device) values (f.user_id, f.kind, f.at, 'koreksi:' || f.id, 'koreksi')
    returning id into v_att;
    update pos_attend_fix set attendance_id = v_att where id = f.id;
  end if;
  perform pos__audit('pos_attend_fix', p_id::text, case when p_ok then 'setujui' else 'tolak' end, null, to_jsonb(f));
end $$;
revoke execute on function public.pos_absen_koreksi_putus(bigint, boolean) from public, anon;
grant execute on function public.pos_absen_koreksi_putus(bigint, boolean) to authenticated;

-- Aturan tutup + sakelar absen dari HP terdaftar (pemilik 2 langkah).
create or replace function public.pos_aturan_tutup(p jsonb default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k text;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if p is not null then
    if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
    for k in select jsonb_object_keys(p) loop
      if k in ('member_di_kasir', 'absen_hp_terdaftar') then
        if jsonb_typeof(p->k) <> 'boolean' then raise exception 'Isi ya atau tidak'; end if;
      elsif k not in ('tutup_menit', 'pesan_terakhir_menit') then raise exception 'Setelan % tidak dikenal', k;
      elsif coalesce(p->>k, '') !~ '^[0-9]{1,3}$' or (p->>k)::int > 120 then raise exception 'Isi menit 0 sampai 120'; end if;
    end loop;
    update pos_settings set tutup_menit = coalesce((p->>'tutup_menit')::int, tutup_menit),
           pesan_terakhir_menit = coalesce((p->>'pesan_terakhir_menit')::int, pesan_terakhir_menit),
           member_di_kasir = coalesce((p->>'member_di_kasir')::boolean, member_di_kasir),
           absen_hp_terdaftar = coalesce((p->>'absen_hp_terdaftar')::boolean, absen_hp_terdaftar) where id = 1;
    perform pos__audit('pos_settings', '1', 'aturan_tutup', null, p);
  end if;
  return (select jsonb_build_object('tutup_menit', tutup_menit, 'pesan_terakhir_menit', pesan_terakhir_menit,
            'telat_menit', telat_menit, 'jam_tutup', pos__jam_tutup(), 'member_di_kasir', member_di_kasir,
            'absen_hp_terdaftar', absen_hp_terdaftar) from pos_settings where id = 1);
end $$;
revoke execute on function public.pos_aturan_tutup(jsonb) from public, anon;
grant execute on function public.pos_aturan_tutup(jsonb) to authenticated;

-- ===== Tahap 30 (18 Des 2026): hapus nota uji (pemilik) =====
-- Nota latihan mode uji (status 'uji') bisa dihapus pemilik dalam dua langkah: pos_uji_hitung lalu pos_uji_hapus dengan
-- jumlah yang sama (beda = tidak ada yang terhapus). Nota lunas/batal tidak pernah tersentuh. Batalkan: kasir/batal-tahap30.sql.
-- Khusus pemilik (kk_owner_mfa); peran manajer bisa ditambahkan di sini nanti.
-- Kunci nota tetap: hapus hanya boleh untuk nota 'uji' dan hanya selama penanda transaksi pos.hapus_uji dipasang pos_uji_hapus.
create or replace function public.pos__nota_lock() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if old.status = 'uji' and current_setting('pos.hapus_uji', true) = '1' then return old; end if;
    raise exception 'Nota terkunci: tidak bisa dihapus';
  end if;
  if (to_jsonb(new) - '{status,voided_at,held}'::text[]) is distinct from (to_jsonb(old) - '{status,voided_at,held}'::text[]) then
    raise exception 'Nota terkunci: hanya status yang boleh berubah';
  end if;
  -- status hanya lunas -> batal (sekali); voided_at hanya diisi sekali
  if new.status is distinct from old.status and not (old.status = 'lunas' and new.status = 'batal') then
    raise exception 'Nota terkunci: status hanya bisa lunas -> batal';
  end if;
  if new.voided_at is distinct from old.voided_at and old.voided_at is not null then
    raise exception 'Nota terkunci: waktu batal tidak bisa diubah';
  end if;
  return new;
end $$;
revoke execute on function public.pos__nota_lock() from public, anon, authenticated;

create or replace function public.pos__nota_lines_lock() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' and current_setting('pos.hapus_uji', true) = '1'
     and exists (select 1 from pos_notas where id = old.nota_id and status = 'uji') then return old; end if;
  raise exception 'Nota terkunci: baris item tidak bisa diubah';
end $$;
revoke execute on function public.pos__nota_lines_lock() from public, anon, authenticated;

-- Langkah 1: jumlah nota uji (opsional per rentang tanggal WITA; kosong = semua). shift_latihan hanya info:
-- shift latihan TIDAK dihapus (riwayat laci), cukup ditandai practice sehingga tidak dihitung.
create or replace function public.pos_uji_hitung(p_from date default null, p_to date default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_a timestamptz := p_from::timestamp at time zone 'Asia/Makassar'; v_b timestamptz := (p_to + 1)::timestamp at time zone 'Asia/Makassar';
begin
  if not public.kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_to < p_from then raise exception 'Tanggal akhir tidak boleh sebelum tanggal awal'; end if;
  return jsonb_build_object(
    'notas', (select count(*) from public.pos_notas n where n.status = 'uji'
               and (v_a is null or n.client_at >= v_a) and (v_b is null or n.client_at < v_b)),
    'shift_latihan', (select count(*) from public.pos_shifts s where s.practice
               and (v_a is null or s.opened_at >= v_a) and (v_b is null or s.opened_at < v_b)));
end $$;
revoke execute on function public.pos_uji_hitung(date, date) from public, anon;
grant execute on function public.pos_uji_hitung(date, date) to authenticated;

-- Langkah 2: hapus nota uji beserta baris item & status antrean. Jumlah harus sama dengan langkah 1.
-- Gerak stok / pengajuan batal tidak pernah ada untuk nota uji; kalau ada, FK menolak dan tidak ada yang terhapus.
-- Pesanan online (pos_preorders.nota_id, tanpa FK) sengaja dibiarkan: pesanan itu tetap dianggap sudah dibayar.
-- Tiket booth (FK on delete set null) otomatis dilepas.
create or replace function public.pos_uji_hapus(p_expected int, p_from date default null, p_to date default null) returns int
language plpgsql security definer set search_path = '' as $$
declare v_ids uuid[]; v_n int;
begin
  if not public.kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_expected is null or p_expected < 1 then raise exception 'Hitung nota uji dulu'; end if;
  if p_to < p_from then raise exception 'Tanggal akhir tidak boleh sebelum tanggal awal'; end if;
  select coalesce(array_agg(s.id), '{}') into v_ids from (
    select n.id from public.pos_notas n where n.status = 'uji'
       and (p_from is null or n.client_at >= p_from::timestamp at time zone 'Asia/Makassar')
       and (p_to is null or n.client_at < (p_to + 1)::timestamp at time zone 'Asia/Makassar')
       for update) s;
  v_n := cardinality(v_ids);
  if v_n <> p_expected then raise exception 'Jumlah nota uji sekarang %, bukan %. Hitung ulang.', v_n, p_expected; end if;
  if exists (select 1 from public.kk_receipts r where r.pos_nota_id = any(v_ids)) then
    raise exception 'Ada nota uji yang punya kode Kolam Koi, tidak dihapus';
  end if;
  perform set_config('pos.hapus_uji', '1', true);
  delete from public.pos_order_states where nota_id = any(v_ids);
  delete from public.pos_nota_lines where nota_id = any(v_ids);
  delete from public.pos_notas where id = any(v_ids) and status = 'uji';
  get diagnostics v_n = row_count;
  perform set_config('pos.hapus_uji', '', true);
  perform public.pos__audit('pos_notas', 'uji', 'hapus_uji', null,
    jsonb_build_object('count', v_n, 'from', p_from, 'to', p_to));
  return v_n;
end $$;
revoke execute on function public.pos_uji_hapus(int, date, date) from public, anon;
grant execute on function public.pos_uji_hapus(int, date, date) to authenticated;

-- Bagian 2 (pemilik 18 Des): "Buka toko" di HP yang sedang mode uji otomatis jadi shift latihan (practice), begitu juga absen
-- dari HP itu. Shift latihan dilewati saat modal awal dibandingkan dengan tutup toko sebelumnya; absen latihan tidak masuk
-- jam kerja/gaji, telat, atau pulang cepat. Baris shift & absen tetap disimpan (riwayat), hanya ditandai.
alter table public.pos_attendance add column if not exists practice boolean not null default false;

create or replace function public.pos__hp_uji(p_device text, p_at timestamptz) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from pos_devices d where d.id = p_device and p_at >= d.test_from and p_at < d.test_until)
$$;
revoke execute on function public.pos__hp_uji(text, timestamptz) from public, anon, authenticated;

create or replace function public.pos__shift_uji() returns trigger
language plpgsql set search_path = public as $$
begin
  if pos__hp_uji(new.device, coalesce(new.opened_at, now())) then new.practice := true; end if;
  return new;
end $$;
revoke execute on function public.pos__shift_uji() from public, anon, authenticated;
drop trigger if exists pos_shifts_uji on public.pos_shifts;
create trigger pos_shifts_uji before insert on public.pos_shifts for each row execute function public.pos__shift_uji();

create or replace function public.pos__absen_uji() returns trigger
language plpgsql set search_path = public as $$
begin
  if pos__hp_uji(new.device, coalesce(new.at, now())) then new.practice := true; end if;
  return new;
end $$;
revoke execute on function public.pos__absen_uji() from public, anon, authenticated;
drop trigger if exists pos_attendance_uji on public.pos_attendance;
create trigger pos_attendance_uji before insert on public.pos_attendance for each row execute function public.pos__absen_uji();

-- Fungsi lama yang sama persis, hanya ditambah "not practice" (shift/absen latihan dilewati).
create or replace function public.pos__cash_target() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select jsonb_build_object('shift_id', s.id, 'open', true, 'cashier', coalesce(st.name, ''),
                               'expected', pos_shift_expected(s.id))
       from pos_shifts s left join kk_staff st on st.user_id = s.cashier
      where s.closed_at is null order by s.id desc limit 1),
    (select jsonb_build_object('shift_id', s.id, 'open', false, 'cashier', coalesce(st.name, ''),
                               'expected', s.cash_counted + pos__cash_after(s.id), 'closed_at', s.closed_at)
       from pos_shifts s left join kk_staff st on st.user_id = s.cashier
      where s.id = (select max(p.id) from pos_shifts p where not p.practice and exists (select 1 from kk_staff k where k.user_id = p.cashier))
        and s.closed_at is not null and s.handover = false))
$$;
revoke execute on function public.pos__cash_target() from public, anon, authenticated;

create or replace function public.pos_report(p_day date default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  d date := coalesce(p_day, (now() at time zone 'Asia/Makassar')::date);
  v_from timestamptz; v_to timestamptz;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  v_from := d::timestamp at time zone 'Asia/Makassar';
  v_to := (d + 1)::timestamp at time zone 'Asia/Makassar';
  return pos__sales(v_from, v_to) || jsonb_build_object(
    'day', d,
    'voids', coalesce((
      select jsonb_agg(jsonb_build_object('no', n.no, 'total', n.total, 'reason', q.reason,
                         'by', coalesce(rq.name, ''), 'approved_by', coalesce(ap.name, '')) order by n.no)
        from pos_notas n
        join pos_void_requests q on q.nota_id = n.id and q.approved
        left join kk_staff rq on rq.user_id = q.requested_by
        left join kk_staff ap on ap.user_id = q.decided_by
       where n.status = 'batal' and n.client_at >= v_from and n.client_at < v_to), '[]'::jsonb),
    'pending_voids', (select count(*) from pos_void_requests where decided_at is null),
    'last_backup_at', (select max(at) from pos_audit where tbl = 'backup'),
    'target', pos__target(d),
    'weekday_targets', (select to_jsonb(s)->'weekday_targets' from pos_settings s where id = 1),
    -- prediksi omzet besok = rata-rata hari yang sama (Senin, Selasa, ...) 4 minggu terakhir yang ada penjualan
    'forecast', (select round(avg(x.omzet))::bigint from (
        select (client_at at time zone 'Asia/Makassar')::date as dd, sum(total) as omzet from pos_notas
         where status = 'lunas' and client_at >= v_to - interval '29 days' and client_at < v_to
           and extract(isodow from (client_at at time zone 'Asia/Makassar')) = extract(isodow from d + 1)
         group by 1) x),
    'db_mb', round(pg_database_size(current_database())::numeric / 1048576, 1),
    -- daftar belanja: bahan aktif yang habis < 4 hari lagi (pemakaian rata-rata 14 hari) atau di bawah batas menipis;
    -- saran beli = kemasan untuk 7 hari pemakaian dikurangi sisa
    'shopping', coalesce((select jsonb_agg(jsonb_build_object('name', b.name, 'unit', b.unit, 'level', round(b.lvl, 1),
        'per_day', round(b.per_day, 1), 'days_left', case when b.per_day > 0 then round(b.lvl / b.per_day, 1) end,
        'buy_unit', b.buy_unit, 'supplier', b.sup->>'supplier_name', 'supplier_wa', b.sup->>'supplier_wa', 'buy', greatest(1, ceil(greatest(b.per_day * 7 - b.lvl, b.min_qty - b.lvl, 0) / greatest(b.buy_qty, 1)))::int)
        order by case when b.per_day > 0 then b.lvl / b.per_day end nulls last, b.name)
      from (select i.name, i.unit, i.buy_unit, i.buy_qty, i.min_qty, pos__stock_level(i.id) as lvl, to_jsonb(i) as sup,
                   coalesce((select -sum(m.qty) / 14 from pos_stock_moves m where m.ingredient_id = i.id and m.kind = 'jual'
                              and m.at >= now() - interval '14 days'), 0) as per_day
              from pos_ingredients i where i.active
               and exists (select 1 from pos_stock_moves m where m.ingredient_id = i.id)) b
     where (b.per_day > 0 and b.lvl / b.per_day < 4) or (b.min_qty > 0 and b.lvl <= b.min_qty)), '[]'::jsonb),
    'day_note', (select note from pos_day_notes where day = d),
    -- uang seharusnya di laci melewati batas: ingatkan setor
    'drawer_over', (select case when s.drawer_limit is not null and (t->>'open')::boolean and (t->>'expected')::int > s.drawer_limit
                         then (t->>'expected')::int end from pos_settings s, pos__cash_target() t where s.id = 1),
    -- 7 hari sampai hari laporan vs 7 hari sebelumnya (nota lunas)
    'week', (select jsonb_build_object(
        'omzet', coalesce(sum(total) filter (where client_at >= v_to - interval '7 days'), 0),
        'notas', count(*) filter (where client_at >= v_to - interval '7 days'),
        'omzet_prev', coalesce(sum(total) filter (where client_at < v_to - interval '7 days'), 0),
        'notas_prev', count(*) filter (where client_at < v_to - interval '7 days'))
      from pos_notas where status = 'lunas' and client_at >= v_to - interval '14 days' and client_at < v_to),
    -- kasir dengan selisih kas kurang (minus) di 3 shift atau lebih dalam 30 hari terakhir
    'selisih_berulang', coalesce((select jsonb_agg(jsonb_build_object('cashier', x.name, 'shifts', x.n, 'total', x.total) order by x.n desc)
      from (select coalesce(st.name, '') as name, count(*) as n, sum(y.sel) as total
              from (select s.cashier, case when s.practice then null else coalesce(s.cash_counted, case when s.forced_at is not null then s.received_count end) end
                           - pos_shift_expected(s.id) as sel
                      from pos_shifts s where s.closed_at >= v_to - interval '30 days' and s.closed_at < v_to) y
              left join kk_staff st on st.user_id = y.cashier
             where y.sel < 0 group by coalesce(st.name, '') having count(*) >= 3) x), '[]'::jsonb),
    -- bahan menipis sekarang (aktif, batas menipis diisi, sisa <= batas)
    'low_stock', coalesce((select jsonb_agg(jsonb_build_object('name', i.name, 'unit', i.unit, 'level', pos__stock_level(i.id),
                     'min', i.min_qty) order by i.name)
                   from pos_ingredients i where i.active and i.min_qty > 0 and pos__stock_level(i.id) <= i.min_qty), '[]'::jsonb),
    -- nota latihan mode uji hari ini (tidak masuk angka mana pun)
    'test_notas', (select jsonb_build_object('count', count(*), 'total', coalesce(sum(total), 0))
                     from pos_notas where status = 'uji' and client_at >= v_from and client_at < v_to),
    'offline', jsonb_build_object(
      'count', (select count(*) from pos_notas where status = 'lunas' and offline
                   and client_at >= v_from and client_at < v_to),
      'mismatch', coalesce((select jsonb_agg(jsonb_build_object('no', no, 'total', total, 'server_total', server_total) order by no)
                              from pos_notas where status = 'lunas' and price_mismatch
                               and client_at >= v_from and client_at < v_to), '[]'::jsonb),
      'held', (select count(*) from pos_notas where status = 'lunas' and held
                  and client_at >= v_from and client_at < v_to),
      'inactive', coalesce((select jsonb_agg(jsonb_build_object('no', n.no, 'total', n.total,
                             'discount', case when n.discount_inactive then d.name end,
                             'method', case when n.method_inactive then m.name end) order by n.no)
                              from pos_notas n join pos_pay_methods m on m.id = n.method_id
                              left join pos_discounts d on d.id = n.discount_id
                             where n.status = 'lunas' and (n.discount_inactive or n.method_inactive)
                               and n.client_at >= v_from and n.client_at < v_to), '[]'::jsonb)),
    'shifts', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', s.id, 'practice', s.practice,
               'cashier', coalesce(st.name, ''), 'opened_at', s.opened_at, 'closed_at', s.closed_at,
               'cash_start', s.cash_start, 'expected', pos_shift_expected(s.id), 'counted', s.cash_counted,
               'received_count', s.received_count,
               -- tutup paksa: tanpa hitungan penutup, selisih = hitungan kasir penerima − seharusnya
               'selisih', case when s.practice then null else coalesce(s.cash_counted, case when s.forced_at is not null then s.received_count end) end
                          - pos_shift_expected(s.id),
               'selisih_terima', s.received_count - s.cash_counted,
               'forced', s.forced_at is not null, 'forced_at', s.forced_at, 'forced_reason', s.forced_reason,
               'forced_by', (select name from kk_staff where user_id = s.forced_by),
               -- ambil/tambah kas pemilik selama shift (masuk hitungan seharusnya) dan setelah tutup toko
               'ambil', coalesce((select sum(amount) from pos_cash_moves c where c.shift_id = s.id and c.kind = 'ambil' and not c.after_close and c.status <> 'ditolak'), 0),
               'tambah', coalesce((select sum(amount) from pos_cash_moves c where c.shift_id = s.id and c.kind = 'tambah' and not c.after_close), 0),
               'ambil_setelah_tutup', coalesce((select sum(amount) from pos_cash_moves c where c.shift_id = s.id and c.kind = 'ambil' and c.after_close and c.status <> 'ditolak'), 0),
               'tambah_setelah_tutup', coalesce((select sum(amount) from pos_cash_moves c where c.shift_id = s.id and c.kind = 'tambah' and c.after_close), 0),
               'start_mismatch', s.received_from is null and not s.practice and exists (
                  select 1 from pos_shifts p where p.id = (
                    -- tutup toko sebelumnya oleh staf yang masih terdaftar (shift user uji yang sudah dihapus diabaikan)
                    select max(p2.id) from pos_shifts p2 where p2.id < s.id and p2.handover = false and not p2.practice
                       and exists (select 1 from kk_staff k where k.user_id = p2.cashier))
                   -- modal yang diharapkan = hitungan tutup toko − ambil + tambah kas setelah tutup
                   and s.cash_start <> p.cash_counted + pos__cash_after(p.id))) order by s.opened_at, s.id)
        from pos_shifts s left join kk_staff st on st.user_id = s.cashier
       where s.opened_at >= v_from and s.opened_at < v_to), '[]'::jsonb),
    'cash', (select jsonb_build_object(
               'ambil_total', coalesce(sum(amount) filter (where kind = 'ambil' and status <> 'ditolak'), 0),
               'pengeluaran_kasir', coalesce(sum(amount) filter (where by_cashier and status <> 'ditolak'), 0),
               'pengeluaran_ditolak', count(*) filter (where status = 'ditolak'),
               'tambah_total', coalesce(sum(amount) filter (where kind = 'tambah'), 0),
               'count', count(*), 'moves', pos__cash_moves(v_from, v_to, 1000))
               from pos_cash_moves where at >= v_from and at < v_to),
    'codes', (select jsonb_build_object(
                'issued', count(*),
                'claimed', count(*) filter (where r.claimed_by is not null),
                'expired_unclaimed', count(*) filter (where r.claimed_by is null and r.expires_at < now()))
                from kk_receipts r join pos_notas n on n.id = r.pos_nota_id
               where n.status = 'lunas' and n.client_at >= v_from and n.client_at < v_to),
    -- Klaim dicurigai: member yang dalam 7 hari sudah mengklaim >= 3 nota dari kasir yang sama
    -- (berapa pun cepatnya). Klaim cepat saja (QR dipindai di kasir) wajar, tidak ditandai sendiri;
    -- alasan menyebut jumlahnya dan berapa yang diklaim kurang dari 60 detik setelah nota.
    'suspicious', coalesce((
      select jsonb_agg(jsonb_build_object('no', x.nota, 'reason',
               'Member ini sudah mengklaim ' || x.n || ' nota dari kasir yang sama dalam 7 hari'
               || case when x.cepat > 0 then ' (' || x.cepat || ' di antaranya kurang dari 60 detik setelah nota)'
                       else ' (tidak ada yang kurang dari 60 detik setelah nota)' end)
             order by x.nota)
        from (select r.nota, c.n, c.cepat
                from kk_receipts r join pos_notas n on n.id = r.pos_nota_id
                cross join lateral (
                  select count(*) as n,
                         count(*) filter (where r2.claimed_at - coalesce(n2.received_at, r2.created_at) < interval '60 seconds') as cepat
                    from kk_receipts r2 left join pos_notas n2 on n2.id = r2.pos_nota_id
                   where r2.claimed_by = r.claimed_by and r2.created_by = r.created_by
                     and r2.claimed_at <= r.claimed_at and r2.claimed_at > r.claimed_at - interval '7 days') c
               where n.status = 'lunas' and n.client_at >= v_from and n.client_at < v_to
                 and r.claimed_by is not null and c.n >= 3) x), '[]'::jsonb),
    'storage_mb', (select round(sum((metadata->>'size')::numeric) / 1048576, 2)
                     from storage.objects where bucket_id = 'bukti'),
    -- hitung stok hari ini: jumlah hitungan, nilai rupiah selisih, 5 selisih terbesar
    'stock', pos__stock_summary(v_from, v_to)
  );
end $$;

create or replace function public.pos__work_hours(p_user uuid, p_from timestamptz, p_to timestamptz) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(round(sum(extract(epoch from (p.at - m.at)) / 3600)::numeric, 2), 0)
    from pos_attendance m
    join lateral (select x.at from pos_attendance x where x.user_id = m.user_id and x.at > m.at
                   order by x.at limit 1) p on true
   where m.user_id = p_user and m.kind = 'masuk' and not m.practice and m.at >= p_from and m.at < p_to
     and exists (select 1 from pos_attendance y where y.user_id = m.user_id and y.at = p.at and y.kind = 'pulang')
     and p.at - m.at <= interval '16 hours'
$$;
revoke execute on function public.pos__work_hours(uuid, timestamptz, timestamptz) from public, anon, authenticated;

create or replace function public.pos__workdays(p_user uuid, p_from date, p_to date)
returns table(day date, sched_min int, worked_min int, in_min int, late boolean)
language sql stable security definer set search_path = public as $$
  with d as (select g::date as day from generate_series(p_from, p_to, interval '1 day') g),
  s as (select sc.day, sc.off,
               (sc.day + sc.start_time)::timestamp at time zone 'Asia/Makassar' as s0,
               (sc.day + sc.end_time + case when sc.end_time <= sc.start_time then interval '1 day' else interval '0' end)::timestamp
                 at time zone 'Asia/Makassar' as s1
          from pos_schedule sc where sc.user_id = p_user and sc.day between p_from and p_to),
  w as (select (m.at at time zone 'Asia/Makassar')::date as day, m.at as a0, p.at as a1
          from pos_attendance m
          join lateral (select x.at, x.kind from pos_attendance x where x.user_id = m.user_id and x.at > m.at order by x.at, x.id limit 1) p on true
         where m.user_id = p_user and m.kind = 'masuk' and not m.practice and p.kind = 'pulang' and p.at - m.at <= interval '16 hours'
           and m.at >= (p_from::timestamp at time zone 'Asia/Makassar') and m.at < ((p_to + 1)::timestamp at time zone 'Asia/Makassar'))
  select d.day,
    coalesce((select round(extract(epoch from s.s1 - s.s0) / 60)::int from s where s.day = d.day and not s.off), 0),
    coalesce((select round(sum(extract(epoch from w.a1 - w.a0)) / 60)::int from w where w.day = d.day), 0),
    coalesce((select round(sum(greatest(0, extract(epoch from least(w.a1, s.s1) - greatest(w.a0, s.s0)))) / 60)::int
                from w join s on s.day = w.day and not s.off where w.day = d.day), 0),
    coalesce((select min(w.a0) > min(s.s0) + make_interval(mins => (select telat_menit from pos_settings where id = 1))
                from w join s on s.day = w.day and not s.off where w.day = d.day), false)
    from d
$$;
revoke execute on function public.pos__workdays(uuid, date, date) from public, anon, authenticated;

create or replace function public.pos_absen_pulang_cepat(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_tol int := (select telat_menit from pos_settings where id = 1);
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 62 then raise exception 'Rentang tanggal maksimal 62 hari'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('user_id', x.user_id, 'name', coalesce(k.name, ''), 'day', x.day,
      'menit', round(extract(epoch from x.s1 - x.a1) / 60)::int) order by x.day, k.name)
    from (select sc.user_id, sc.day,
                 (sc.day + sc.end_time + case when sc.end_time <= sc.start_time then interval '1 day' else interval '0' end)::timestamp
                   at time zone 'Asia/Makassar' as s1,
                 (select max(p.at) from pos_attendance m
                    join lateral (select y.at, y.kind from pos_attendance y where y.user_id = m.user_id and y.at > m.at order by y.at, y.id limit 1) p on true
                   where m.user_id = sc.user_id and m.kind = 'masuk' and not m.practice and p.kind = 'pulang' and p.at - m.at <= interval '16 hours'
                     and (m.at at time zone 'Asia/Makassar')::date = sc.day) as a1
            from pos_schedule sc where not sc.off and sc.day between p_from and p_to) x
    left join kk_staff k on k.user_id = x.user_id
   where x.a1 is not null and x.a1 < x.s1 - make_interval(mins => v_tol)), '[]'::jsonb);
end $$;
revoke execute on function public.pos_absen_pulang_cepat(date, date) from public, anon;
grant execute on function public.pos_absen_pulang_cepat(date, date) to authenticated;

-- ===== Tahap 31 (18 Des 2026): nomor WA pesanan online -> kolom "No. WhatsApp pelanggan" di kasir =====
-- Pelanggan /menu/ boleh mengisi nomor WA (p_phone, hanya 628xxxxxxxxx) dan centang setuju promo (p_promo_ok).
-- Nomor TIDAK pernah dikembalikan fungsi tanpa login; kasir mengambilnya lewat pos_preorder_phone (khusus staf,
-- hanya pesanan yang baru dilunasi). Nomor tanpa setuju promo dikosongkan setelah 30 hari (bersih-bersih di
-- pos_preorder_create, pola yang sama dengan hapus pesanan > 3 hari). Status pesanan: 'uji': true bila notanya nota latihan.
-- Batalkan: kasir/batal-tahap31.sql.
alter table public.pos_preorders add column if not exists phone text;
alter table public.pos_preorders add column if not exists promo_ok boolean not null default false;

-- satu versi saja di PostgREST (tanpa dua overload); urutan argumen lama tetap
drop function if exists public.pos_preorder_create(jsonb, text, text, text, text);
create or replace function public.pos_preorder_create(p_lines jsonb, p_name text, p_table text default null,
    p_device text default null, p_client_id text default null,
    p_phone text default null, p_promo_ok boolean default false) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_alfa constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_dev text := coalesce(p_device, ''); v_cid uuid; v_code text; v_name text; v_lines jsonb := '[]';
  e jsonb; v_vid bigint; v_qty int; v_total int := 0; v_ids bigint[]; v_has boolean; v_label text;
  v_price int; v_rp int := 0; v_sold bigint[]; b bytea; k int; n int; v_h json; v_ip text; v_iph text;
  -- WA hanya 628xxxxxxxxx (digit saja); selain itu dibuang. Setuju promo hanya berarti bila nomornya ada.
  v_phone text := case when p_phone ~ '^628[0-9]{7,12}$' then p_phone end;
begin
  if v_dev !~ '^[A-Za-z0-9_-]{16,64}$'
     or coalesce(p_client_id, '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'Halaman perlu dimuat ulang';
  end if;
  v_cid := p_client_id::uuid;
  select code, est_total into v_code, v_price from pos_preorders where client_id = v_cid;
  if found then return jsonb_build_object('code', v_code, 'total', v_price); end if;

  -- Validasi dulu (tanpa kunci). Nama: buang karakter format/bidi/lebar-nol, kontrol jadi spasi, rapikan spasi.
  v_name := regexp_replace(coalesce(p_name, ''),
    '[­؀-؅؜۝܏᠎​-‏‪-‮⁠-⁤⁦-⁯﻿￹-￻\U000E0001-\U000E007F]', '', 'g');
  v_name := regexp_replace(trim(regexp_replace(v_name, '[[:cntrl:]]', ' ', 'g')), '\s+', ' ', 'g');
  if char_length(v_name) < 2 or char_length(v_name) > 30 then raise exception 'Isi nama 2 sampai 30 huruf'; end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) = 0 or jsonb_array_length(p_lines) > 10 then
    raise exception 'Pilih 1 sampai 10 menu';
  end if;
  v_sold := pos__sold_out();
  for e in select x from jsonb_array_elements(p_lines) x loop
    if jsonb_typeof(e) <> 'object' or coalesce(e->>'variant_id', '') !~ '^[0-9]{1,12}$'
       or coalesce(e->>'qty', '') !~ '^[0-9]{1,2}$' then
      raise exception 'Menu tidak valid, muat ulang halaman';
    end if;
    v_vid := (e->>'variant_id')::bigint; v_qty := (e->>'qty')::int;
    if v_qty < 1 or v_qty > 20 then raise exception 'Menu tidak valid, muat ulang halaman'; end if;
    select i.has_options, i.name || ' ' || x.name, x.price into v_has, v_label, v_price
      from pos_variants x join pos_items i on i.id = x.item_id where x.id = v_vid and x.active and i.active;
    if not found then raise exception 'Menu tidak valid, muat ulang halaman'; end if;
    if v_vid = any(v_sold) then raise exception '% sedang habis, pilih menu lain', v_label; end if;
    -- pilihan: id unik, aktif, milik menu yang memakai pilihan, satu per grup single (sama dengan pos_checkout)
    v_ids := '{}';
    if jsonb_typeof(e->'options') is not null and jsonb_typeof(e->'options') <> 'null' then
      if jsonb_typeof(e->'options') <> 'array' or jsonb_array_length(e->'options') > 10
         or exists (select 1 from jsonb_array_elements(e->'options') o where jsonb_typeof(o) <> 'number' or o::text !~ '^[0-9]{1,12}$') then
        raise exception 'Pilihan tidak valid, muat ulang halaman';
      end if;
      select coalesce(array_agg(distinct o::text::bigint), '{}') into v_ids from jsonb_array_elements(e->'options') o;
      if cardinality(v_ids) <> jsonb_array_length(e->'options') then raise exception 'Pilihan tidak valid, muat ulang halaman'; end if;
    end if;
    if cardinality(v_ids) > 0 then
      if not v_has or (select count(*) from pos_options where id = any(v_ids) and active) <> cardinality(v_ids) then
        raise exception 'Pilihan tidak valid, muat ulang halaman';
      end if;
      if exists (select 1 from pos_options where id = any(v_ids) and single group by grp having count(*) > 1) then
        raise exception 'Pilih satu saja per grup pilihan';
      end if;
      select array_agg(id order by sort, id) into v_ids from pos_options where id = any(v_ids);
    end if;
    v_total := v_total + v_qty;
    v_rp := v_rp + v_qty * (v_price + (select coalesce(sum(price), 0) from pos_options where id = any(v_ids)));
    v_lines := v_lines || jsonb_build_array(jsonb_build_object('variant_id', v_vid, 'qty', v_qty)
      || case when cardinality(v_ids) > 0 then jsonb_build_object('options', to_jsonb(v_ids)) else '{}'::jsonb end);
  end loop;
  if v_total > 20 then raise exception 'Maksimal 20 item per pesanan'; end if;

  -- IP pemanggil (dari PostgREST), disimpan hanya sebagai hash.
  begin
    v_h := nullif(current_setting('request.headers', true), '')::json;
  exception when others then v_h := null;
  end;
  -- hanya cf-connecting-ip (diisi Cloudflare di depan Supabase, tidak bisa dipalsukan klien); tanpa header = lewati batas IP
  v_ip := trim(coalesce(v_h->>'cf-connecting-ip', ''));
  if v_ip <> '' then v_iph := encode(digest(v_ip, 'sha256'), 'hex'); end if;

  -- satu per satu: batas & keunikan kode tepat walau banyak HP mengirim bersamaan
  perform pg_advisory_xact_lock(hashtext('pos_preorder_create'));
  select code, est_total into v_code, v_price from pos_preorders where client_id = v_cid;
  if found then return jsonb_build_object('code', v_code, 'total', v_price); end if;
  -- bersih-bersih murah: paling banyak 20 baris > 3 hari per pesanan baru
  delete from pos_preorders where id in (select id from pos_preorders where created_at < now() - interval '3 days'
                                          order by created_at limit 20);
  -- privasi: nomor WA tanpa setuju promo tidak disimpan lebih dari 30 hari
  update pos_preorders set phone = null where phone is not null and not promo_ok and created_at < now() - interval '30 days';
  if (select count(*) from pos_preorders where created_at > now() - interval '10 minutes' and rejected_at is null) >= 60 then
    raise exception 'Sedang ramai, pesan langsung ke kasir ya';
  end if;
  if (select count(*) from pos_preorders p where p.device = v_dev and pos__po_hidup(p)) >= 3 then
    raise exception 'Masih ada 3 pesanan menunggu dari HP ini. Selesaikan dulu ya';
  end if;
  if (select count(*) from pos_preorders where device = v_dev and created_at > now() - interval '1 hour') >= 6 then
    raise exception 'Terlalu banyak pesanan dari HP ini. Pesan langsung ke kasir ya';
  end if;
  -- per IP (Wi-Fi/NAT bisa dipakai banyak pelanggan asli): 5 belum bayar sekaligus; per jam hanya yang gagal
  -- (ditolak atau kedaluwarsa tanpa bayar) yang dihitung, maks 6
  if v_iph is not null then
    if (select count(*) from pos_preorders p where p.ip_hash = v_iph and p.paid_claimed_at is null and pos__po_hidup(p)) >= 5 then
      raise exception 'Masih ada 5 pesanan belum dibayar dari jaringan ini. Selesaikan dulu ya';
    end if;
    if (select count(*) from pos_preorders p where p.ip_hash = v_iph and p.created_at > now() - interval '1 hour'
          and (p.rejected_at is not null
               or (p.taken_at is null and p.paid_claimed_at is null and p.created_at <= now() - interval '15 minutes'))) >= 6 then
      raise exception 'Terlalu banyak pesanan batal dari jaringan ini. Pesan langsung ke kasir ya';
    end if;
  end if;

  -- kode 4 huruf acak seragam (tanpa I/L/O/0/1), unik di antara semua pesanan 24 jam terakhir
  loop
    v_code := '';
    while char_length(v_code) < 4 loop
      b := gen_random_bytes(8);
      for k in 0..7 loop
        n := get_byte(b, k);
        if n < 248 and char_length(v_code) < 4 then v_code := v_code || substr(v_alfa, n % 31 + 1, 1); end if;
      end loop;
    end loop;
    exit when not exists (select 1 from pos_preorders where code = v_code and created_at > now() - interval '24 hours');
  end loop;
  insert into pos_preorders(code, name, table_no, lines, device, client_id, est_total, ip_hash, phone, promo_ok)
  values (v_code, v_name, '', v_lines, v_dev, v_cid, v_rp, v_iph, v_phone, coalesce(p_promo_ok, false) and v_phone is not null);
  return jsonb_build_object('code', v_code, 'total', v_rp);
end $$;
revoke execute on function public.pos_preorder_create(jsonb, text, text, text, text, text, boolean) from public;
grant execute on function public.pos_preorder_create(jsonb, text, text, text, text, text, boolean) to anon, authenticated;

create or replace function public.pos_preorder_status(p_code text, p_device text default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('status',
             case when p.rejected_at is not null then 'ditolak' when p.taken_at is not null then 'diterima'
                  when pos__po_hidup(p) then case when p.paid_claimed_at is null then 'menunggu_bayar' else 'menunggu_cek' end
                  else 'kedaluwarsa' end,
             'reason', case when p.rejected_at is not null then p.reject_reason end)
           || case when p.taken_at is not null and p.rejected_at is null
                        and p_device is not null and p.device is not null and p.device = p_device
                   then case when p.claim_code is not null then jsonb_build_object('claim_code', p.claim_code) else '{}'::jsonb end
                     -- nota latihan (mode uji): HP pemesan diberi tahu supaya tidak menawarkan kartu koi.
                     -- nota yang sudah dihapus pos_uji_hapus (nota_id tanpa FK) = tidak ada, tanpa galat
                     || case when exists (select 1 from pos_notas n where n.id = p.nota_id and n.status = 'uji')
                             then jsonb_build_object('uji', true) else '{}'::jsonb end
                   else '{}'::jsonb end
      from pos_preorders p where p.code = upper(trim(coalesce(p_code, ''))) and p.created_at > now() - interval '1 day'
     order by p.id desc limit 1), jsonb_build_object('status', 'kedaluwarsa', 'reason', null))
$$;
revoke execute on function public.pos_preorder_status(text, text) from public;
grant execute on function public.pos_preorder_status(text, text) to anon, authenticated;

-- Kasir: nomor WA pemesan online untuk "Kirim nota ke WA": hanya kasir yang melunasi notanya, <= 3 jam sejak diterima
-- (id pesanan berurutan; staf lain tidak bisa menelusuri nomor pelanggan).
create or replace function public.pos_preorder_phone(p_id bigint) returns text
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  return (select p.phone from pos_preorders p join pos_notas n on n.id = p.nota_id
           where p.id = p_id and n.cashier = auth.uid() and p.rejected_at is null and p.taken_at > now() - interval '3 hours');
end $$;
revoke execute on function public.pos_preorder_phone(bigint) from public, anon;
grant execute on function public.pos_preorder_phone(bigint) to authenticated;

-- ===== Tahap 32 (18 Des 2026): nota otomatis ke WA pelanggan (WhatsApp Cloud API resmi Meta) =====
-- Pemilik 18 Des: "C boleh". Lunas + nomor WA pelanggan -> baris antrean pos_wa_queue -> Edge Function kirim-nota-wa
-- mengirim template "nota" dari nomor toko. Sakelar pemilik MATI bawaan; batas harian & batas biaya bulanan.
-- Nomor masuk antrean dari: (1) pesanan online yang nomornya diisi pelanggan sendiri (pemicu di pos_preorders, saat Lunas),
-- (2) kasir menekan "Kirim otomatis" di layar Lunas (pos_wa_nota_kirim). Nota uji, nota batal, nota tanpa kode: tidak dikirim.
-- Antrean gagal tidak pernah menggagalkan/menahan Lunas. Nomor & kode hanya dibaca service_role (Edge Function); dibuang
-- setelah terkirim/gagal (tersisa 4 digit terakhir). Batalkan: kasir/batal-tahap32.sql.
alter table public.pos_settings add column if not exists wa_auto boolean not null default false;
alter table public.pos_settings add column if not exists wa_daily_limit int not null default 50;
alter table public.pos_settings add column if not exists wa_monthly_cap int not null default 300000;  -- Rupiah
alter table public.pos_settings add column if not exists wa_cost int not null default 357;           -- Rp per pesan (perkiraan rate card utility ID)
alter table public.pos_settings drop constraint if exists pos_settings_wa_check;
alter table public.pos_settings add constraint pos_settings_wa_check
  check (wa_daily_limit between 1 and 1000 and wa_monthly_cap between 0 and 10000000 and wa_cost between 1 and 10000);

create table if not exists public.pos_wa_queue(
  id bigserial primary key,
  nota_id uuid not null unique references public.pos_notas(id) on delete cascade,  -- satu WA per nota
  phone text check (phone ~ '^628[0-9]{7,12}$'),
  phone4 text not null,
  kode text check (kode ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$'),
  sumber text not null check (sumber in ('online','kasir')),
  status text not null default 'antre' check (status in ('antre','terkirim','gagal')),
  attempts int not null default 0,
  next_at timestamptz not null default now(),
  taken_at timestamptz,          -- sedang dikirim Edge Function (10 menit), supaya dua panggilan tidak mengirim dobel
  last_error text,
  cost_est int not null default 0,
  wamid text unique,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  delivered_at timestamptz
);
create index if not exists pos_wa_queue_antre on public.pos_wa_queue(status, next_at);
create index if not exists pos_wa_queue_sent on public.pos_wa_queue(sent_at);
alter table public.pos_wa_queue enable row level security;
revoke all on table public.pos_wa_queue from public, anon, authenticated;
grant select, insert, update, delete on table public.pos_wa_queue to service_role;
revoke all on sequence public.pos_wa_queue_id_seq from public, anon, authenticated;
grant usage, select on sequence public.pos_wa_queue_id_seq to service_role;

-- 08..., +62..., 62..., 8... -> 628xxxxxxxxx; selain itu null.
create or replace function public.pos__wa_hp(p text) returns text
language sql immutable set search_path = public as $$
  select case when d ~ '^628[0-9]{7,12}$' then d end
    from (select case when x like '0%' then '62' || substr(x, 2) when x like '8%' then '62' || x else x end d
            from (select regexp_replace(coalesce(p, ''), '\D', '', 'g') x) a) b
$$;

-- Masukkan ke antrean (dipanggil fungsi lain saja). Jawaban: antre | sudah | mati | nomor | tanpa_kode | bukan_lunas.
create or replace function public.pos__wa_antre(p_nota uuid, p_phone text, p_kode text, p_sumber text) returns text
language plpgsql security definer set search_path = public as $$
declare v_hp text := pos__wa_hp(p_phone); v_kode text := upper(regexp_replace(coalesce(p_kode, ''), '[\s-]', '', 'g')); n int;
begin
  if not coalesce((select wa_auto from pos_settings where id = 1), false) then return 'mati'; end if;
  if v_hp is null then return 'nomor'; end if;
  if v_kode !~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$' then return 'tanpa_kode'; end if;
  if not exists (select 1 from pos_notas where id = p_nota and status = 'lunas') then return 'bukan_lunas'; end if;
  insert into pos_wa_queue(nota_id, phone, phone4, kode, sumber) values (p_nota, v_hp, right(v_hp, 4), v_kode, p_sumber)
    on conflict (nota_id) do nothing;
  get diagnostics n = row_count;
  return case when n = 1 then 'antre' else 'sudah' end;
end $$;
revoke execute on function public.pos__wa_hp(text), public.pos__wa_antre(uuid, text, text, text) from public, anon, authenticated;

-- Pesanan online: saat pos_checkout menautkan nota (nota_id + claim_code), nomor yang diisi pelanggan masuk antrean.
create or replace function public.pos__wa_dari_pesanan() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.nota_id is not null and old.nota_id is null and new.phone is not null then
    begin
      perform pos__wa_antre(new.nota_id, new.phone, new.claim_code, 'online');
    exception when others then null;  -- WA tidak boleh pernah menggagalkan Lunas
    end;
  end if;
  return null;
end $$;
revoke execute on function public.pos__wa_dari_pesanan() from public, anon, authenticated;
drop trigger if exists pos_preorders_wa_nota on public.pos_preorders;
create trigger pos_preorders_wa_nota after update of nota_id on public.pos_preorders
  for each row execute function public.pos__wa_dari_pesanan();

-- Kasir: sakelar menyala? (tombol "Kirim otomatis" hanya tampil bila ya)
create or replace function public.pos_wa_aktif() returns boolean
language sql stable security definer set search_path = public as $$
  select kk_is_staff() and coalesce((select wa_auto from pos_settings where id = 1), false)
$$;

-- Kasir: kirim nota yang baru dia lunasi (<= 3 jam) ke nomor yang diketik. Kode klaim harus cocok dengan nota itu
-- (dicek lewat hash di kk_receipts), jadi tidak bisa mengirim nota/kode orang lain. Nomor tidak pernah dikembalikan.
create or replace function public.pos_wa_nota_kirim(p_nota uuid, p_phone text, p_kode text) returns text
language plpgsql security definer set search_path = public as $$
declare v_kode text := upper(regexp_replace(coalesce(p_kode, ''), '[\s-]', '', 'g'));
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if not exists (select 1 from pos_notas n where n.id = p_nota and n.cashier = auth.uid()
                  and n.received_at > now() - interval '3 hours') then
    raise exception 'Nota tidak ditemukan';
  end if;
  if not exists (select 1 from kk_receipts r where r.pos_nota_id = p_nota
                  and r.code_hash = encode(extensions.digest(v_kode, 'sha256'), 'hex')) then
    raise exception 'Kode nota tidak cocok';
  end if;
  return pos__wa_antre(p_nota, p_phone, v_kode, 'kasir');
end $$;
revoke execute on function public.pos_wa_aktif(), public.pos_wa_nota_kirim(uuid, text, text) from public, anon;
grant execute on function public.pos_wa_aktif(), public.pos_wa_nota_kirim(uuid, text, text) to authenticated;

-- Pemilik: setelan + angka bulan ini (WITA). Tanpa nomor pelanggan.
create or replace function public.pos_wa_laporan() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s pos_settings; v_bulan timestamptz := date_trunc('month', now() at time zone 'Asia/Makassar') at time zone 'Asia/Makassar';
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  select * into s from pos_settings where id = 1;
  return jsonb_build_object('aktif', s.wa_auto, 'batas_harian', s.wa_daily_limit, 'batas_bulan', s.wa_monthly_cap,
    'biaya_per_pesan', s.wa_cost,
    'terkirim', (select count(*) from pos_wa_queue where sent_at >= v_bulan and status = 'terkirim'),
    'sampai', (select count(*) from pos_wa_queue where sent_at >= v_bulan and delivered_at is not null),
    'gagal', (select count(*) from pos_wa_queue where created_at >= v_bulan and status = 'gagal'),
    'antre', (select count(*) from pos_wa_queue where status = 'antre'),
    'biaya', (select coalesce(sum(cost_est), 0) from pos_wa_queue where sent_at >= v_bulan),
    'gagal_terakhir', (select left(last_error, 120) from pos_wa_queue where status = 'gagal' order by id desc limit 1));
end $$;

-- Pemilik (2 langkah): sakelar & batas. Kunci yang tidak dikenal ditolak.
create or replace function public.pos_wa_atur(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k text; v_old jsonb;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  for k in select jsonb_object_keys(coalesce(p, '{}')) loop
    if k not in ('wa_auto', 'wa_daily_limit', 'wa_monthly_cap') then raise exception 'Setelan % tidak dikenal', k; end if;
  end loop;
  select jsonb_build_object('wa_auto', wa_auto, 'wa_daily_limit', wa_daily_limit, 'wa_monthly_cap', wa_monthly_cap)
    into v_old from pos_settings where id = 1;
  update pos_settings set
    wa_auto = case when p ? 'wa_auto' then (p->>'wa_auto')::boolean else wa_auto end,
    wa_daily_limit = case when p ? 'wa_daily_limit' then (p->>'wa_daily_limit')::int else wa_daily_limit end,
    wa_monthly_cap = case when p ? 'wa_monthly_cap' then (p->>'wa_monthly_cap')::int else wa_monthly_cap end
   where id = 1;
  perform pos__audit('pos_settings', '1', 'wa_nota', v_old, p);
  return pos_wa_laporan();
end $$;
revoke execute on function public.pos_wa_laporan(), public.pos_wa_atur(jsonb) from public, anon;
grant execute on function public.pos_wa_laporan(), public.pos_wa_atur(jsonb) to authenticated;

-- Edge Function (service_role saja): ambil baris yang siap dikirim, sesuai sisa batas harian & biaya bulanan.
create or replace function public.pos_wa_ambil(p_max int default 20) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s pos_settings; v_hari int; v_biaya int; v_sisa int; v_rows jsonb;
  v_awal_hari timestamptz := date_trunc('day', now() at time zone 'Asia/Makassar') at time zone 'Asia/Makassar';
  v_awal_bulan timestamptz := date_trunc('month', now() at time zone 'Asia/Makassar') at time zone 'Asia/Makassar';
begin
  perform pg_advisory_xact_lock(hashtext('pos_wa_ambil'));
  -- bersih-bersih: nota yang sudah batal, dan antrean > 2 hari (mis. sakelar dimatikan), tidak dikirim; nomor dibuang
  update pos_wa_queue q set status = 'gagal', last_error = 'nota batal', phone = null, kode = null
    from pos_notas n where n.id = q.nota_id and q.status = 'antre' and n.status <> 'lunas';
  update pos_wa_queue set status = 'gagal', last_error = 'kedaluwarsa', phone = null, kode = null
   where status = 'antre' and created_at < now() - interval '2 days';
  select * into s from pos_settings where id = 1;
  if not s.wa_auto then return jsonb_build_object('rows', '[]'::jsonb, 'alasan', 'mati'); end if;
  -- yang sedang dikirim (taken_at < 10 menit) ikut dihitung supaya batas tidak terlewati
  select count(*) filter (where sent_at >= v_awal_hari or (status = 'antre' and taken_at > now() - interval '10 minutes')),
         coalesce(sum(cost_est) filter (where sent_at >= v_awal_bulan), 0)
           + s.wa_cost * count(*) filter (where status = 'antre' and taken_at > now() - interval '10 minutes')
    into v_hari, v_biaya from pos_wa_queue where sent_at >= v_awal_bulan or status = 'antre';
  v_sisa := least(greatest(coalesce(p_max, 20), 0), 50, s.wa_daily_limit - v_hari, (s.wa_monthly_cap - v_biaya) / s.wa_cost);
  if v_sisa <= 0 then
    return jsonb_build_object('rows', '[]'::jsonb,
      'alasan', case when s.wa_daily_limit - v_hari <= 0 then 'batas_harian' when coalesce(p_max, 20) <= 0 then null else 'batas_bulan' end);
  end if;
  with x as (select q.id from pos_wa_queue q where q.status = 'antre' and q.next_at <= now()
               and (q.taken_at is null or q.taken_at <= now() - interval '10 minutes')
             order by q.id limit v_sisa for update skip locked),
       u as (update pos_wa_queue q set taken_at = now() from x where q.id = x.id returning q.*)
  select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'phone', u.phone, 'kode', u.kode, 'no', n.no, 'total', n.total,
                                               'attempts', u.attempts) order by u.id), '[]'::jsonb)
    into v_rows from u join pos_notas n on n.id = u.nota_id;
  return jsonb_build_object('rows', v_rows, 'alasan', null);
end $$;

-- Edge Function: hasil satu kiriman. Gagal sementara (5xx/429/jaringan) diulang 2, 4, 8, 16 menit lagi (maks 5 kali).
create or replace function public.pos_wa_hasil(p_id bigint, p_ok boolean, p_wamid text default null,
    p_error text default null, p_ulang boolean default false) returns text
language plpgsql security definer set search_path = public as $$
declare v text;
begin
  update pos_wa_queue set attempts = attempts + 1, taken_at = null,
    status = case when p_ok then 'terkirim' when p_ulang and attempts + 1 < 5 then 'antre' else 'gagal' end,
    sent_at = case when p_ok then now() else sent_at end,
    wamid = case when p_ok then nullif(p_wamid, '') else wamid end,
    cost_est = case when p_ok then (select wa_cost from pos_settings where id = 1) else cost_est end,
    last_error = case when p_ok then null else left(p_error, 300) end,
    next_at = case when p_ok then next_at else now() + make_interval(mins => (2 ^ (attempts + 1))::int) end
   where id = p_id and status = 'antre'
  returning status into v;
  update pos_wa_queue set phone = null, kode = null where id = p_id and status <> 'antre';
  return v;
end $$;

-- Edge Function (webhook Meta): status pesan. delivered/read -> sampai; failed -> gagal, biaya 0.
create or replace function public.pos_wa_status(p_wamid text, p_status text, p_error text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_status in ('delivered', 'read') then
    update pos_wa_queue set delivered_at = coalesce(delivered_at, now()) where wamid = p_wamid;
  elsif p_status = 'failed' then
    update pos_wa_queue set status = 'gagal', last_error = left(coalesce(p_error, 'gagal'), 300), cost_est = 0,
           phone = null, kode = null
     where wamid = p_wamid;
  end if;
end $$;
revoke execute on function public.pos_wa_ambil(int), public.pos_wa_hasil(bigint, boolean, text, text, boolean),
  public.pos_wa_status(text, text, text) from public, anon, authenticated;
grant execute on function public.pos_wa_ambil(int), public.pos_wa_hasil(bigint, boolean, text, text, boolean),
  public.pos_wa_status(text, text, text) to service_role;

-- ===== Tahap 33 (19 Des 2026): penjadwal kirim-nota-wa tiap menit, rahasia cron dibuat di database =====
-- Rahasia header x-cron-secret dibuat acak di Vault (tidak pernah dilihat manusia), pg_cron + pg_net memanggil
-- Edge Function kirim-nota-wa tiap menit dengan rahasia itu, dan fungsi mencocokkannya lewat pos_wa_cron_cek (service_role).
-- Di database tanpa Vault/pg_cron (uji lokal) bagian itu dilewati. Batalkan: kasir/batal-tahap33.sql.
do $$
begin
  -- dua if terpisah: tanpa Vault, tabel vault.secrets tidak ada dan tidak boleh disebut
  if exists (select 1 from pg_extension where extname = 'supabase_vault') then
    execute $v$ select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'wa_cron_secret',
                 'Kasir Tahap 33: header x-cron-secret Edge Function kirim-nota-wa')
              where not exists (select 1 from vault.secrets where name = 'wa_cron_secret') $v$;
  end if;
end $$;

create or replace function public.pos_wa_cron_cek(p_secret text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare v text;
begin
  if p_secret is null or p_secret !~ '^[0-9a-f]{64}$'
     or not exists (select 1 from pg_catalog.pg_extension where extname = 'supabase_vault') then return false; end if;
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1' into v using 'wa_cron_secret';
  return v is not null and v = p_secret;
end $$;
revoke execute on function public.pos_wa_cron_cek(text) from public, anon, authenticated;
grant execute on function public.pos_wa_cron_cek(text) to service_role;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') and exists (select 1 from pg_extension where extname = 'pg_net')
     and exists (select 1 from pg_extension where extname = 'supabase_vault') then
    execute $s$ select cron.schedule('kirim-nota-wa', '* * * * *', $c$
      select net.http_post(
        url := 'https://trqjrhgtvvfviwcdhccp.supabase.co/functions/v1/kirim-nota-wa',
        headers := jsonb_build_object('content-type', 'application/json',
                     'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'wa_cron_secret')),
        body := '{}'::jsonb, timeout_milliseconds := 60000)
    $c$) $s$;
  end if;
end $$;

-- ===== Tahap 34 (19 Des 2026): nota ke EMAIL pelanggan (utama), WA cadangan, tanpa keduanya hanya dengan alasan =====
-- Pemilik 19 Des: "Sementara email aja utama kan ? Wa cadangan" (menggantikan "WA wajib" pagi itu).
-- Kasir memanggil pos_checkout_kirim = pos_checkout + langkah kirim nota dalam SATU transaksi (juga nota offline):
--   email benar -> antrean pos_email_queue (Edge Function kirim-nota-email, SMTP Gmail khusus nota, pemilik 19 Des:
--   "Gmail aja"; Resend cadangan bila Gmail gagal dan kuncinya ada); kuota harian penuh -> 'penuh', kasir kirim lewat WA;
--   tanpa email, nomor WA benar -> antrean WA Tahap 32;  tanpa keduanya -> alasan, tercatat di pos_nota_lewat.
-- Pesanan online tanpa isian kasir: nomor dari pesanan (pemicu Tahap 32), bukan lewat. Nota uji: tidak dikirim.
-- Langkah kirim tidak pernah menggagalkan Lunas. Email hanya untuk nota: dibuang setelah terkirim/gagal/2 hari
-- (tersisa bentuk samar a***@gmail.com). HP lama yang memanggil pos_checkout tetap jalan. Batalkan: kasir/batal-tahap34.sql.
alter table public.pos_settings add column if not exists email_auto boolean not null default false;
alter table public.pos_settings add column if not exists email_daily_limit int not null default 400;  -- Gmail biasa ±500/hari, sisakan ruang
alter table public.pos_settings drop constraint if exists pos_settings_email_check;
alter table public.pos_settings add constraint pos_settings_email_check check (email_daily_limit between 1 and 550);  -- Gmail ±450 aman + Resend gratis 100 (cadangan)

create table if not exists public.pos_email_queue(
  id bigserial primary key,
  nota_id uuid not null unique references public.pos_notas(id) on delete cascade,  -- satu email per nota
  email text check (email ~ '^[a-z0-9._%+-]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,24}$' and length(email) <= 254),
  email_samar text not null,
  kode text check (kode ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$'),
  status text not null default 'antre' check (status in ('antre','terkirim','gagal')),
  attempts int not null default 0,
  next_at timestamptz not null default now(),
  taken_at timestamptz,
  last_error text,
  msg_id text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index if not exists pos_email_queue_antre on public.pos_email_queue(status, next_at);
create index if not exists pos_email_queue_sent on public.pos_email_queue(sent_at);
alter table public.pos_email_queue enable row level security;
revoke all on table public.pos_email_queue from public, anon, authenticated;
grant select, insert, update, delete on table public.pos_email_queue to service_role;
revoke all on sequence public.pos_email_queue_id_seq from public, anon, authenticated;
grant usage, select on sequence public.pos_email_queue_id_seq to service_role;

create table if not exists public.pos_nota_lewat(
  nota_id uuid primary key references public.pos_notas(id) on delete cascade,
  cashier uuid not null,
  alasan text not null check (alasan in ('menolak','tidak_punya','lainnya','kosong')),
  catatan text not null default '' check (length(catatan) <= 80),
  at timestamptz not null default now()
);
create index if not exists pos_nota_lewat_at on public.pos_nota_lewat(at);
alter table public.pos_nota_lewat enable row level security;
revoke all on table public.pos_nota_lewat from public, anon, authenticated;
grant select, insert, update, delete on table public.pos_nota_lewat to service_role;

-- huruf kecil + format email sederhana (tanpa spasi/baris baru, jadi tidak bisa menyisipkan header); selain itu null.
create or replace function public.pos__email(p text) returns text
language sql immutable set search_path = public as $$
  select case when e ~ '^[a-z0-9._%+-]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,24}$' and length(e) <= 254 then e end
    from (select lower(trim(coalesce(p, ''))) e) a
$$;

create or replace function public.pos__email_antre(p_nota uuid, p_email text, p_kode text) returns text
language plpgsql security definer set search_path = public as $$
declare v_e text := pos__email(p_email); v_kode text := upper(regexp_replace(coalesce(p_kode, ''), '[\s-]', '', 'g')); n int;
begin
  if not coalesce((select email_auto from pos_settings where id = 1), false) then return 'mati'; end if;
  if v_e is null then return 'email'; end if;
  if v_kode !~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$' then return 'tanpa_kode'; end if;
  if not exists (select 1 from pos_notas where id = p_nota and status = 'lunas') then return 'bukan_lunas'; end if;
  if exists (select 1 from pos_email_queue where nota_id = p_nota) then return 'sudah'; end if;
  -- kuota Gmail per hari (WITA): penuh = tidak diantrekan, kasir memakai WA
  if (select count(*) from pos_email_queue where created_at >= date_trunc('day', now() at time zone 'Asia/Makassar') at time zone 'Asia/Makassar')
     >= (select email_daily_limit from pos_settings where id = 1) then return 'penuh'; end if;
  insert into pos_email_queue(nota_id, email, email_samar, kode)
  values (p_nota, v_e, left(v_e, 1) || '***' || substr(v_e, position('@' in v_e)), v_kode)
  on conflict (nota_id) do nothing;
  get diagnostics n = row_count;
  return case when n = 1 then 'antre' else 'sudah' end;
end $$;
revoke execute on function public.pos__email(text), public.pos__email_antre(uuid, text, text) from public, anon, authenticated;

-- Jawaban: hasil pos_checkout + 'kirim' = email:<status> | wa:<status> | lewat | online | uji | tanpa_kode | gagal.
create or replace function public.pos_checkout_kirim(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb; v_id uuid; v_e text; v_wa text; v_kode text; v_alasan text := coalesce(nullif(p->>'kirim_lewat', ''), 'kosong');
begin
  r := pos_checkout(p);  -- semua pemeriksaan kasir/nota di sana; galat = Lunas ditolak seperti biasa
  v_id := (r->>'id')::uuid;
  if not exists (select 1 from pos_notas where id = v_id and status = 'lunas' and cashier = auth.uid()) then
    return r || '{"kirim":"uji"}';
  end if;
  begin
    v_e := pos__email(p->>'email');
    v_wa := pos__wa_hp(p->>'wa_phone');
    if v_e is not null or v_wa is not null then
      v_kode := upper(regexp_replace(coalesce(p->>'code', ''), '[\s-]', '', 'g'));
      if not exists (select 1 from kk_receipts where pos_nota_id = v_id
                       and code_hash = encode(extensions.digest(v_kode, 'sha256'), 'hex')) then
        return r || '{"kirim":"tanpa_kode"}';
      end if;
      if v_e is not null then return r || jsonb_build_object('kirim', 'email:' || pos__email_antre(v_id, v_e, v_kode)); end if;
      return r || jsonb_build_object('kirim', 'wa:' || pos__wa_antre(v_id, v_wa, v_kode, 'kasir'));
    end if;
    if exists (select 1 from pos_preorders where nota_id = v_id) then return r || '{"kirim":"online"}'; end if;
    if v_alasan not in ('menolak', 'tidak_punya', 'lainnya') then v_alasan := 'kosong'; end if;
    insert into pos_nota_lewat(nota_id, cashier, alasan, catatan)
    values (v_id, auth.uid(), v_alasan, left(regexp_replace(trim(coalesce(p->>'kirim_catatan', '')), '\s+', ' ', 'g'), 80))
    on conflict (nota_id) do nothing;
    return r || '{"kirim":"lewat"}';
  exception when others then
    return r || '{"kirim":"gagal"}';  -- kirim nota tidak boleh pernah menggagalkan Lunas
  end;
end $$;
revoke execute on function public.pos_checkout_kirim(jsonb) from public, anon;
grant execute on function public.pos_checkout_kirim(jsonb) to authenticated;

-- Edge Function kirim-nota-email (service_role): ambil sesuai sisa batas harian, beserta rincian nota.
create or replace function public.pos_email_ambil(p_max int default 20) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s pos_settings; v_hari int; v_sisa int; v_rows jsonb;
  v_awal_hari timestamptz := date_trunc('day', now() at time zone 'Asia/Makassar') at time zone 'Asia/Makassar';
begin
  perform pg_advisory_xact_lock(hashtext('pos_email_ambil'));
  update pos_email_queue q set status = 'gagal', last_error = 'nota batal', email = null, kode = null
    from pos_notas n where n.id = q.nota_id and q.status = 'antre' and n.status <> 'lunas';
  update pos_email_queue set status = 'gagal', last_error = 'kedaluwarsa', email = null, kode = null
   where status = 'antre' and created_at < now() - interval '2 days';
  select * into s from pos_settings where id = 1;
  if not s.email_auto then return jsonb_build_object('rows', '[]'::jsonb, 'alasan', 'mati'); end if;
  select count(*) into v_hari from pos_email_queue
   where sent_at >= v_awal_hari or (status = 'antre' and taken_at > now() - interval '10 minutes');
  v_sisa := least(greatest(coalesce(p_max, 20), 0), 50, s.email_daily_limit - v_hari);
  if v_sisa <= 0 then return jsonb_build_object('rows', '[]'::jsonb, 'alasan', case when coalesce(p_max, 20) > 0 then 'batas_harian' end); end if;
  with x as (select q.id from pos_email_queue q where q.status = 'antre' and q.next_at <= now()
               and (q.taken_at is null or q.taken_at <= now() - interval '10 minutes')
             order by q.id limit v_sisa for update skip locked),
       u as (update pos_email_queue q set taken_at = now() from x where q.id = x.id returning q.*)
  select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'email', u.email, 'kode', u.kode, 'no', n.no, 'total', n.total,
           'at', n.received_at, 'nama', n.customer_name,
           'baris', (select coalesce(jsonb_agg(jsonb_build_object('qty', l.qty, 'item', l.item_name, 'varian', l.variant_name,
                       'opsi', l.options, 'harga', l.price, 'gratis', l.free) order by l.id), '[]'::jsonb)
                       from pos_nota_lines l where l.nota_id = n.id)) order by u.id), '[]'::jsonb)
    into v_rows from u join pos_notas n on n.id = u.nota_id;
  return jsonb_build_object('rows', v_rows, 'alasan', null);
end $$;

-- hasil satu kiriman; gagal sementara diulang 2, 4, 8, 16 menit (maks 5 kali). Alamat dibuang setelah selesai.
create or replace function public.pos_email_hasil(p_id bigint, p_ok boolean, p_msg text default null,
    p_error text default null, p_ulang boolean default false) returns text
language plpgsql security definer set search_path = public as $$
declare v text;
begin
  update pos_email_queue set attempts = attempts + 1, taken_at = null,
    status = case when p_ok then 'terkirim' when p_ulang and attempts + 1 < 5 then 'antre' else 'gagal' end,
    sent_at = case when p_ok then now() else sent_at end,
    msg_id = case when p_ok then left(nullif(p_msg, ''), 200) else msg_id end,
    last_error = case when p_ok then null else left(p_error, 300) end,
    next_at = case when p_ok then next_at else now() + make_interval(mins => (2 ^ (attempts + 1))::int) end
   where id = p_id and status = 'antre'
  returning status into v;
  update pos_email_queue set email = null, kode = null where id = p_id and status <> 'antre';
  return v;
end $$;
revoke execute on function public.pos_email_ambil(int), public.pos_email_hasil(bigint, boolean, text, text, boolean)
  from public, anon, authenticated;
grant execute on function public.pos_email_ambil(int), public.pos_email_hasil(bigint, boolean, text, text, boolean) to service_role;

-- Laporan pemilik: WA + email + nota tanpa kirim (siapa, kapan, alasan). Tanpa nomor/email pelanggan.
create or replace function public.pos_wa_laporan() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s pos_settings; v_bulan timestamptz := date_trunc('month', now() at time zone 'Asia/Makassar') at time zone 'Asia/Makassar';
  v_hari timestamptz := date_trunc('day', now() at time zone 'Asia/Makassar') at time zone 'Asia/Makassar';
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  select * into s from pos_settings where id = 1;
  return jsonb_build_object('aktif', s.wa_auto, 'batas_harian', s.wa_daily_limit, 'batas_bulan', s.wa_monthly_cap,
    'biaya_per_pesan', s.wa_cost,
    'terkirim', (select count(*) from pos_wa_queue where sent_at >= v_bulan and status = 'terkirim'),
    'sampai', (select count(*) from pos_wa_queue where sent_at >= v_bulan and delivered_at is not null),
    'gagal', (select count(*) from pos_wa_queue where created_at >= v_bulan and status = 'gagal'),
    'antre', (select count(*) from pos_wa_queue where status = 'antre'),
    'biaya', (select coalesce(sum(cost_est), 0) from pos_wa_queue where sent_at >= v_bulan),
    'gagal_terakhir', (select left(last_error, 120) from pos_wa_queue where status = 'gagal' order by id desc limit 1),
    'email', jsonb_build_object('aktif', s.email_auto, 'batas_harian', s.email_daily_limit,
      'hari_ini', (select count(*) from pos_email_queue where sent_at >= v_hari),
      'terkirim', (select count(*) from pos_email_queue where sent_at >= v_bulan and status = 'terkirim'),
      'gagal', (select count(*) from pos_email_queue where created_at >= v_bulan and status = 'gagal'),
      'antre', (select count(*) from pos_email_queue where status = 'antre'),
      'gagal_terakhir', (select left(last_error, 120) from pos_email_queue where status = 'gagal' order by id desc limit 1),
      'lewat_resend', (select count(*) from pos_email_queue where sent_at >= v_bulan and msg_id like 'resend:%')),
    'lewat', (select count(*) from pos_nota_lewat l join pos_notas n on n.id = l.nota_id where l.at >= v_bulan and n.status = 'lunas'),
    'lewat_kasir', coalesce((select jsonb_agg(jsonb_build_object('name', x.name, 'n', x.n) order by x.n desc)
       from (select coalesce(st.name, '') name, count(*) n from pos_nota_lewat l join pos_notas n on n.id = l.nota_id
               left join kk_staff st on st.user_id = l.cashier
              where l.at >= v_bulan and n.status = 'lunas' group by 1) x), '[]'::jsonb),
    'lewat_terakhir', coalesce((select jsonb_agg(y.x order by y.x->>'at' desc) from (
       select jsonb_build_object('no', n.no, 'name', coalesce(st.name, ''), 'alasan', l.alasan, 'catatan', l.catatan, 'at', l.at) x
         from pos_nota_lewat l join pos_notas n on n.id = l.nota_id left join kk_staff st on st.user_id = l.cashier
        where n.status = 'lunas' order by l.at desc limit 10) y), '[]'::jsonb));
end $$;

-- Pemilik (2 langkah): sakelar & batas WA + email. Kunci yang tidak dikenal ditolak.
create or replace function public.pos_wa_atur(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k text; v_old jsonb;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  for k in select jsonb_object_keys(coalesce(p, '{}')) loop
    if k not in ('wa_auto', 'wa_daily_limit', 'wa_monthly_cap', 'email_auto', 'email_daily_limit') then
      raise exception 'Setelan % tidak dikenal', k;
    end if;
  end loop;
  select jsonb_build_object('wa_auto', wa_auto, 'wa_daily_limit', wa_daily_limit, 'wa_monthly_cap', wa_monthly_cap,
                            'email_auto', email_auto, 'email_daily_limit', email_daily_limit)
    into v_old from pos_settings where id = 1;
  update pos_settings set
    wa_auto = case when p ? 'wa_auto' then (p->>'wa_auto')::boolean else wa_auto end,
    wa_daily_limit = case when p ? 'wa_daily_limit' then (p->>'wa_daily_limit')::int else wa_daily_limit end,
    wa_monthly_cap = case when p ? 'wa_monthly_cap' then (p->>'wa_monthly_cap')::int else wa_monthly_cap end,
    email_auto = case when p ? 'email_auto' then (p->>'email_auto')::boolean else email_auto end,
    email_daily_limit = case when p ? 'email_daily_limit' then (p->>'email_daily_limit')::int else email_daily_limit end
   where id = 1;
  perform pos__audit('pos_settings', '1', 'wa_nota', v_old, p);
  return pos_wa_laporan();
end $$;
revoke execute on function public.pos_wa_laporan(), public.pos_wa_atur(jsonb) from public, anon;
grant execute on function public.pos_wa_laporan(), public.pos_wa_atur(jsonb) to authenticated;

-- Penjadwal: kirim-nota-email tiap menit, memakai rahasia cron yang sama (Tahap 33, dicek lewat pos_wa_cron_cek).
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') and exists (select 1 from pg_extension where extname = 'pg_net')
     and exists (select 1 from pg_extension where extname = 'supabase_vault') then
    execute $s$ select cron.schedule('kirim-nota-email', '* * * * *', $c$
      select net.http_post(
        url := 'https://trqjrhgtvvfviwcdhccp.supabase.co/functions/v1/kirim-nota-email',
        headers := jsonb_build_object('content-type', 'application/json',
                     'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'wa_cron_secret')),
        body := '{}'::jsonb, timeout_milliseconds := 60000)
    $c$) $s$;
  end if;
end $$;

-- ===== Tahap 35 (20 Des 2026): email nota versi baru: jumlah tarikan kartu, batas waktu kode, hadiah, cap kunjungan =====
-- Hanya pos_email_ambil yang berubah (menambah kolom jawaban). kirim-nota-email lama tetap jalan. Batalkan: kasir/batal-tahap35.sql.
create or replace function public.pos_email_ambil(p_max int default 20) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s pos_settings; v_hari int; v_sisa int; v_rows jsonb;
  v_hadiah jsonb; v_cap_min numeric;
  v_awal_hari timestamptz := date_trunc('day', now() at time zone 'Asia/Makassar') at time zone 'Asia/Makassar';
begin
  perform pg_advisory_xact_lock(hashtext('pos_email_ambil'));
  update pos_email_queue q set status = 'gagal', last_error = 'nota batal', email = null, kode = null
    from pos_notas n where n.id = q.nota_id and q.status = 'antre' and n.status <> 'lunas';
  update pos_email_queue set status = 'gagal', last_error = 'kedaluwarsa', email = null, kode = null
   where status = 'antre' and created_at < now() - interval '2 days';
  select * into s from pos_settings where id = 1;
  if not s.email_auto then return jsonb_build_object('rows', '[]'::jsonb, 'alasan', 'mati'); end if;
  select count(*) into v_hari from pos_email_queue
   where sent_at >= v_awal_hari or (status = 'antre' and taken_at > now() - interval '10 minutes');
  v_sisa := least(greatest(coalesce(p_max, 20), 0), 50, s.email_daily_limit - v_hari);
  if v_sisa <= 0 then return jsonb_build_object('rows', '[]'::jsonb, 'alasan', case when coalesce(p_max, 20) > 0 then 'batas_harian' end); end if;
  -- hadiah minuman termurah & syarat cap dibaca dari setelan Kolam, jadi kalimat di email ikut berubah bila pemilik mengubahnya
  select jsonb_build_object('poin', points, 'nama', name) into v_hadiah from kk_rewards
   where name ilike '1 minuman%gratis%' order by points limit 1;
  select value into v_cap_min from kk_program where key = 'cap_min'
     and exists (select 1 from kk_program where key = 'cap_aktif' and value = 1);
  with x as (select q.id from pos_email_queue q where q.status = 'antre' and q.next_at <= now()
               and (q.taken_at is null or q.taken_at <= now() - interval '10 minutes')
             order by q.id limit v_sisa for update skip locked),
       u as (update pos_email_queue q set taken_at = now() from x where q.id = x.id returning q.*)
  select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'email', u.email, 'kode', u.kode, 'no', n.no, 'total', n.total,
           'at', n.received_at, 'nama', n.customer_name,
           'tarikan', case when pos__nota_out(n.id)->>'code_status' = 'aktif' then (pos__nota_out(n.id)->>'pulls')::int else 0 end,
           'sampai', pos__nota_out(n.id)->>'expires_at', 'hadiah', v_hadiah, 'cap', coalesce((select r.total from kk_receipts r where r.pos_nota_id = n.id) >= v_cap_min, false),
           'baris', (select coalesce(jsonb_agg(jsonb_build_object('qty', l.qty, 'item', l.item_name, 'varian', l.variant_name,
                       'opsi', l.options, 'harga', l.price, 'gratis', l.free) order by l.id), '[]'::jsonb)
                       from pos_nota_lines l where l.nota_id = n.id)) order by u.id), '[]'::jsonb)
    into v_rows from u join pos_notas n on n.id = u.nota_id;
  return jsonb_build_object('rows', v_rows, 'alasan', null);
end $$;
revoke execute on function public.pos_email_ambil(int) from public, anon, authenticated;
grant execute on function public.pos_email_ambil(int) to service_role;

-- ===== Tahap 36 (22 Des 2026): member Kolam Koi pakai EMAIL (utama), nomor HP + PIN tetap jalan kedua =====
-- Pemilik 22 Des: "utamain email ... kalau enda ada email okedah pakai nomor"; nama lengkap supaya nama kembar jarang.
-- Jalur email (tanpa sandi): Edge Function kode-email (service role) mencatat permintaan lewat kk_kode_email_catat
--   (batas laju), menyiapkan akun auth dengan raw_app_meta_data.daftar='email' + daftar_at, lalu mengirim kode 6 angka
--   (admin.generateLink magiclink -> email_otp) lewat Gmail nota. Klien verifyOtp -> sesi amr 'otp'.
-- Member email dibuat kk_daftar_email HANYA bila akun disiapkan Edge (daftar=email, hanya service role yang bisa
--   menulis app_metadata) DAN sesi dibuat lewat kode sesudah kode diminta (amr otp >= daftar_at). Sesi sandi lama
--   (mis. orang lain signUp pakai email korban) ditolak. Email diambil dari auth.users, tidak pernah dari klien.
-- Temuan keamanan 22 Des: kk_claim_code memakai "is distinct from" (member tanpa nomor tidak lolos kode terikat nomor),
--   staff_own juga mencocokkan akun yang sama, email login staf, dan nomor WA member.
-- Nota: email di Bayar yang sama dengan email member -> kode terikat email itu (7 hari), masuk kartu SAAT DIKLAIM.
-- Kasir hanya melihat nama member (pos_member_email), tidak pernah email/nomor lengkapnya.
-- Ikut berubah di file lain (jalankan juga): kolam/nota-hidup.sql (kk_pesanan_saya, kk_push_tujuan: cocok email),
--   kolam/kabar.sql (kk__kabar_calon: nomor WA member email). Batalkan: kasir/batal-tahap36.sql.
alter table public.kk_members alter column phone drop not null;
alter table public.kk_members add column if not exists email text unique
  check (email ~ '^[a-z0-9._%+-]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,24}$' and length(email) <= 254);  -- sama dengan pos__email
alter table public.kk_members add column if not exists nama_lengkap text
  check (nama_lengkap is null or char_length(nama_lengkap) between 1 and 60);
alter table public.kk_members add column if not exists wa text check (wa ~ '^62[0-9]{8,13}$');
alter table public.kk_members drop constraint if exists kk_members_kontak;
alter table public.kk_members add constraint kk_members_kontak check (phone is not null or email is not null);
alter table public.kk_receipts add column if not exists bound_email text;  -- tidak di-grant ke klien

-- ••••6571 atau r•••@gmail.com (nomor diutamakan); kosong bila tidak ada.
create or replace function public.kk__kontak(p_phone text, p_email text) returns text
language sql immutable set search_path = public as $$
  select case when p_phone is not null then '••••' || right(p_phone, 4)
              when p_email is not null then left(p_email, 1) || '•••' || substr(p_email, position('@' in p_email))
              else '' end
$$;
revoke execute on function public.kk__kontak(text, text) from public, anon, authenticated;

create table if not exists public.kk_kode_email_log(
  id bigserial primary key,
  email_hash text not null,
  ip_hash text not null,
  at timestamptz not null default now()
);
create index if not exists kk_kode_email_log_e on public.kk_kode_email_log(email_hash, at);
create index if not exists kk_kode_email_log_i on public.kk_kode_email_log(ip_hash, at);
alter table public.kk_kode_email_log enable row level security;
revoke all on table public.kk_kode_email_log from public, anon, authenticated;
grant select, insert, delete on table public.kk_kode_email_log to service_role;
revoke all on sequence public.kk_kode_email_log_id_seq from public, anon, authenticated;
grant usage on sequence public.kk_kode_email_log_id_seq to service_role;

-- Edge kode-email: catat permintaan (3/15 menit per email, 10/15 menit per IP: wifi toko dipakai banyak pelanggan)
-- dan kabarkan keadaan akun. Hanya hash yang disimpan, dibuang setelah 1 hari.
create or replace function public.kk_kode_email_catat(p_email text, p_ip text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_e text := pos__email(p_email); v_eh text; v_ih text; u auth.users;
begin
  if v_e is null then return jsonb_build_object('boleh', false, 'uid', null, 'member', false, 'staf', false); end if;
  v_eh := encode(digest('e:' || v_e, 'sha256'), 'hex');
  v_ih := encode(digest('i:' || coalesce(p_ip, ''), 'sha256'), 'hex');
  perform pg_advisory_xact_lock(hashtext('kk_kode_email:' || v_eh));
  delete from kk_kode_email_log where at < now() - interval '1 day';
  if (select count(*) from kk_kode_email_log where email_hash = v_eh and at > now() - interval '15 minutes') >= 3
     or (select count(*) from kk_kode_email_log where ip_hash = v_ih and at > now() - interval '15 minutes') >= 10 then
    return jsonb_build_object('boleh', false, 'uid', null, 'member', false, 'staf', false);
  end if;
  insert into kk_kode_email_log(email_hash, ip_hash) values (v_eh, v_ih);
  select * into u from auth.users where lower(email) = v_e;
  return jsonb_build_object('boleh', true, 'uid', u.id,
    'member', u.id is not null and exists (select 1 from kk_members where user_id = u.id),
    'staf', u.id is not null and exists (select 1 from kk_staff where user_id = u.id),
    'dari_kode', coalesce(u.raw_app_meta_data->>'daftar', '') = 'email');  -- hanya akun buatan alur kode boleh dihapus Edge
end $$;
revoke execute on function public.kk_kode_email_catat(text, text) from public, anon, authenticated;
grant execute on function public.kk_kode_email_catat(text, text) to service_role;

-- Daftar member lewat email (sesudah kode diverifikasi). p: nama_lengkap (wajib), panggilan, wa, ref.
create or replace function public.kk_daftar_email(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u auth.users; v_e text; v_nama text; v_nick text; v_wa text; v_ref text; v_by uuid; v_at bigint;
begin
  if auth.uid() is null then raise exception 'Masuk dulu'; end if;
  select * into u from auth.users where id = auth.uid();
  v_at := nullif(u.raw_app_meta_data->>'daftar_at', '')::bigint;
  if coalesce(u.raw_app_meta_data->>'daftar', '') <> 'email' or v_at is null
     or not exists (select 1 from jsonb_array_elements(coalesce(auth.jwt()->'amr', '[]'::jsonb)) a
                     where a->>'method' in ('otp', 'magiclink') and (a->>'timestamp')::bigint >= v_at) then
    raise exception 'Minta kode ke email dulu, lalu ketik kodenya';
  end if;
  -- staf boleh jadi member (pemilik 22 Des); nota buatannya sendiri tetap ditolak kk_claim_code (staff_own)
  if exists (select 1 from kk_members where user_id = u.id) then raise exception 'Akun ini sudah terdaftar'; end if;
  v_e := pos__email(u.email);
  if v_e is null then raise exception 'Email akun tidak valid'; end if;
  v_nama := left(regexp_replace(trim(coalesce(p->>'nama_lengkap', '')), '\s+', ' ', 'g'), 60);
  if v_nama = '' then raise exception 'Nama lengkap belum diisi'; end if;
  v_nick := left(coalesce(nullif(regexp_replace(trim(coalesce(p->>'panggilan', '')), '\s+', ' ', 'g'), ''), split_part(v_nama, ' ', 1)), 24);
  v_wa := nullif(regexp_replace(coalesce(p->>'wa', ''), '\D', '', 'g'), '');
  if v_wa is not null then
    v_wa := regexp_replace(v_wa, '^0', '62');
    if v_wa !~ '^62[0-9]{8,13}$' then raise exception 'Nomor WhatsApp belum benar. Contoh: 0812 3456 7890'; end if;
  end if;
  v_ref := upper(trim(coalesce(p->>'ref', '')));
  if v_ref <> '' then select user_id into v_by from kk_members where ref_code = v_ref; end if;
  insert into kk_members(user_id, phone, email, nama_lengkap, nickname, wa, ref_code, referred_by)
  values (u.id, null, v_e, v_nama, v_nick, v_wa, kk__new_ref_code(v_nick), v_by);
  return jsonb_build_object('ok', true, 'nickname', v_nick);
exception when unique_violation then
  raise exception 'Email ini sudah terdaftar sebagai member';
end $$;
revoke execute on function public.kk_daftar_email(jsonb) from public, anon;
grant execute on function public.kk_daftar_email(jsonb) to authenticated;

-- Kontak akun sendiri (tab Akun Kolam).
create or replace function public.kk_kontak_saya() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('email', email, 'phone', phone, 'wa', wa, 'nama_lengkap', nama_lengkap)
    from kk_members where user_id = auth.uid()
$$;
revoke execute on function public.kk_kontak_saya() from public, anon;
grant execute on function public.kk_kontak_saya() to authenticated;

-- Klaim kode: perbaikan temuan keamanan 1 & 2 (lihat atas). Isi lain sama dengan versi kolam/setup.sql.
create or replace function public.kk_claim_code(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  m kk_members; r kk_receipts; v_code text := regexp_replace(upper(coalesce(p_code, '')), '[^A-Z0-9]', '', 'g');
begin
  select * into m from kk_members where user_id = auth.uid() for update;
  if not found then raise exception 'Masuk sebagai member dulu'; end if;
  if m.fail_day is distinct from current_date then m.fails := 0; end if;
  if m.fails >= 10 then
    return jsonb_build_object('status', 'blocked');
  end if;

  -- kode salah format (termasuk huruf O/I/L atau angka 0/1) tidak akan pernah cocok: salah biasa
  select * into r from kk_receipts
   where code_hash = encode(extensions.digest(v_code, 'sha256'), 'hex')
     and v_code ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$'
   for update;
  if not found then
    update kk_members set fails = m.fails + 1, fail_day = current_date where user_id = m.user_id;
    return jsonb_build_object('status', 'not_found', 'left', 9 - m.fails);
  end if;
  if r.voided_at is not null then return jsonb_build_object('status', 'void'); end if;
  if r.held then return jsonb_build_object('status', 'pending'); end if;
  if r.claimed_by is not null then
    return jsonb_build_object('status', 'used', 'mine', r.claimed_by = m.user_id);
  end if;
  if r.expires_at is not null and r.expires_at < now() then return jsonb_build_object('status', 'expired'); end if;
  if (r.bound_phone is not null and r.bound_phone is distinct from m.phone)
     or (r.bound_email is not null and r.bound_email is distinct from m.email) then
    update kk_members set fails = m.fails + 1, fail_day = current_date where user_id = m.user_id;
    return jsonb_build_object('status', 'wrong_phone', 'left', 9 - m.fails);
  end if;
  if r.created_by = m.user_id
     or exists (select 1 from kk_staff s where s.user_id = r.created_by and s.phone is not null
                  and (s.phone = m.phone or s.phone = m.wa))
     or (m.email is not null and exists (select 1 from auth.users u where u.id = r.created_by and lower(u.email) = m.email)) then
    return jsonb_build_object('status', 'staff_own');
  end if;
  return kk__draw(m.user_id, r.nota);
end $$;

-- Kasir: email di Bayar milik member? Hanya nama (tidak ada email/nomor). Staf saja, 60 cek per jam per staf.
create table if not exists public.pos_member_cek_log(
  by_user uuid not null,
  at timestamptz not null default now()
);
create index if not exists pos_member_cek_log_u on public.pos_member_cek_log(by_user, at);
alter table public.pos_member_cek_log enable row level security;
revoke all on table public.pos_member_cek_log from public, anon, authenticated;
grant select, insert, delete on table public.pos_member_cek_log to service_role;

create or replace function public.pos_member_email(p_email text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_e text := pos__email(p_email); v_nama text;
begin
  if not exists (select 1 from kk_staff where user_id = auth.uid()) then raise exception 'Khusus staf'; end if;
  if v_e is null then return null; end if;
  delete from pos_member_cek_log where at < now() - interval '1 day';
  if (select count(*) from pos_member_cek_log where by_user = auth.uid() and at > now() - interval '1 hour') >= 60 then
    raise exception 'Terlalu banyak cek member. Coba lagi nanti.';
  end if;
  insert into pos_member_cek_log(by_user) values (auth.uid());
  select coalesce(nama_lengkap, nickname) into v_nama from kk_members where email = v_e;
  return case when v_nama is not null then jsonb_build_object('nama', v_nama) end;
end $$;
revoke execute on function public.pos_member_email(text) from public, anon;
grant execute on function public.pos_member_email(text) to authenticated;

-- pos_checkout_kirim versi Tahap 36: sama dengan Tahap 34 + email milik member -> kode terikat email itu (7 hari)
-- dan jawaban memuat 'member' (nama). Pengikatan gagal tidak pernah menggagalkan Lunas.
create or replace function public.pos_checkout_kirim(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb; v_id uuid; v_e text; v_wa text; v_kode text; v_alasan text := coalesce(nullif(p->>'kirim_lewat', ''), 'kosong');
  v_nama text; v_m jsonb := '{}'::jsonb;
begin
  r := pos_checkout(p);  -- semua pemeriksaan kasir/nota di sana; galat = Lunas ditolak seperti biasa
  v_id := (r->>'id')::uuid;
  if not exists (select 1 from pos_notas where id = v_id and status = 'lunas' and cashier = auth.uid()) then
    return r || '{"kirim":"uji"}';
  end if;
  begin
    v_e := pos__email(p->>'email');
    v_wa := pos__wa_hp(p->>'wa_phone');
    if v_e is not null then
      select coalesce(nama_lengkap, nickname) into v_nama from kk_members where email = v_e;
      if v_nama is not null then
        update kk_receipts set bound_email = v_e, expires_at = greatest(expires_at, now() + interval '7 days')
         where pos_nota_id = v_id and bound_phone is null and claimed_by is null and voided_at is null;
        if found then v_m := jsonb_build_object('member', v_nama); end if;
      end if;
    end if;
    if v_e is not null or v_wa is not null then
      v_kode := upper(regexp_replace(coalesce(p->>'code', ''), '[\s-]', '', 'g'));
      if not exists (select 1 from kk_receipts where pos_nota_id = v_id
                       and code_hash = encode(extensions.digest(v_kode, 'sha256'), 'hex')) then
        return r || v_m || '{"kirim":"tanpa_kode"}';
      end if;
      if v_e is not null then return r || v_m || jsonb_build_object('kirim', 'email:' || pos__email_antre(v_id, v_e, v_kode)); end if;
      return r || jsonb_build_object('kirim', 'wa:' || pos__wa_antre(v_id, v_wa, v_kode, 'kasir'));
    end if;
    if exists (select 1 from pos_preorders where nota_id = v_id) then return r || '{"kirim":"online"}'; end if;
    if v_alasan not in ('menolak', 'tidak_punya', 'lainnya') then v_alasan := 'kosong'; end if;
    insert into pos_nota_lewat(nota_id, cashier, alasan, catatan)
    values (v_id, auth.uid(), v_alasan, left(regexp_replace(trim(coalesce(p->>'kirim_catatan', '')), '\s+', ' ', 'g'), 80))
    on conflict (nota_id) do nothing;
    return r || '{"kirim":"lewat"}';
  exception when others then
    return r || '{"kirim":"gagal"}';  -- kirim nota tidak boleh pernah menggagalkan Lunas
  end;
end $$;
revoke execute on function public.pos_checkout_kirim(jsonb) from public, anon;
grant execute on function public.pos_checkout_kirim(jsonb) to authenticated;

-- ===== Tahap 37 (dirancang 16 Des, nomor 29 lama; 22 Des tanpa alasan telat): SDM gelombang 1 (rencana RANCANGAN/koi/sdm): absen tanpa sinyal,
-- pemilik isi absen kru yang lupa, pengingat absen pulang saat tutup, pengumuman satu arah. SEMUA MATI bawaan
-- (sakelar di Atur → Laci kas, lewat pos_aturan_tutup). Batalkan: kasir/batal-tahap37.sql.
-- Pemilik 22 Des: tidak ada tombol alasan siap ketuk untuk kru ("bisa bikin mereka beralasan"). Menit telat tetap tercatat
-- otomatis untuk pemilik (pos_absen_catatan); izin sakit dengan foto/keterangan (fitur live) tidak diubah.
alter table public.pos_settings add column if not exists absen_offline boolean not null default false;
alter table public.pos_settings add column if not exists pengingat_pulang boolean not null default false;
alter table public.pos_settings add column if not exists pengumuman_on boolean not null default false;
-- offline_geser: detik selisih jam server - jam HP saat kirim (null = absen biasa).
alter table public.pos_attendance add column if not exists offline_geser int;
-- offline_diterima: kapan absen tanpa sinyal sampai di server (selisih besar = dikirim lama sesudahnya, pemilik cek).
alter table public.pos_attendance add column if not exists offline_diterima timestamptz;

-- 1: absen yang disimpan di HP saat tanpa sinyal, dikirim belakangan. Jam absen = jam HP saat absen + selisih jam
-- HP terhadap server (jam HP yang dimundurkan ikut terkoreksi). Selisih > 5 menit ditandai untuk pemilik.
create or replace function public.pos_attend_offline(p_kind text, p_photo_path text, p_lat numeric, p_lng numeric, p_device text,
  p_at_hp timestamptz, p_hp_now timestamptz) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_photo text := nullif(trim(coalesce(p_photo_path, '')), ''); v_geser interval; v_at timestamptz; v_last pos_attendance; v_id bigint;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if not coalesce((select absen_offline from pos_settings where id = 1), false) then raise exception 'Absen tanpa sinyal belum dinyalakan pemilik'; end if;
  if p_kind is null or p_kind not in ('masuk', 'pulang') then raise exception 'Pilih masuk atau pulang'; end if;
  if p_at_hp is null or p_hp_now is null or p_at_hp > p_hp_now then raise exception 'Jam absen dari HP tidak valid'; end if;
  if v_photo is null then raise exception 'Foto selfie wajib'; end if;
  if not pos__photo_ok(v_photo) then raise exception 'Foto bukti tidak ditemukan'; end if;
  if pos__photo_used(v_photo, false) or exists (select 1 from pos_attendance where photo_path = v_photo) then
    raise exception 'Foto bukti sudah dipakai';
  end if;
  if (p_lat is not null and (p_lat < -90 or p_lat > 90)) or (p_lng is not null and (p_lng < -180 or p_lng > 180)) then
    raise exception 'Lokasi tidak valid';
  end if;
  v_geser := now() - p_hp_now;
  v_at := least(p_at_hp + v_geser, now());
  -- vibesec: kru mengatur jam HP sendiri, jadi mundur maksimal 12 jam dan jeda kirim tampil di catatan pemilik.
  if v_at < now() - interval '12 hours' then raise exception 'Absen tanpa sinyal lebih dari 12 jam: minta koreksi absen ke pemilik'; end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_attend:' || auth.uid()::text, 0));
  select * into v_last from pos_attendance where user_id = auth.uid() order by at desc, id desc limit 1;
  if v_last.at is not null and v_last.at >= v_at then raise exception 'Sudah ada absen sesudah jam itu: minta koreksi absen ke pemilik'; end if;
  if p_kind = 'masuk' and v_last.kind = 'masuk' then raise exception 'Sudah absen masuk, absen pulang dulu'; end if;
  if p_kind = 'pulang' and coalesce(v_last.kind, 'pulang') = 'pulang' then raise exception 'Belum absen masuk'; end if;
  insert into pos_attendance(user_id, kind, at, photo_path, lat, lng, device, offline_geser, offline_diterima)
  values (auth.uid(), p_kind, v_at, v_photo, p_lat, p_lng, left(p_device, 80), round(extract(epoch from v_geser))::int, now()) returning id into v_id;
  return jsonb_build_object('id', v_id, 'kind', p_kind, 'at', v_at, 'jam_hp_beda', abs(extract(epoch from v_geser)) > 300);
end $$;
revoke execute on function public.pos_attend_offline(text, text, numeric, numeric, text, timestamptz, timestamptz) from public, anon;
grant execute on function public.pos_attend_offline(text, text, numeric, numeric, text, timestamptz, timestamptz) to authenticated;


-- 3: pemilik mengisi absen kru yang lupa (tanpa menunggu kru minta). Lewat jalur koreksi (Tahap 28) supaya
-- tercatat satu kali dan terlihat sebagai "diisi pemilik". Maks 7 hari ke belakang.
create or replace function public.pos_absen_isi(p_user uuid, p_kind text, p_at timestamptz, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_reason text := left(regexp_replace(trim(coalesce(p_reason, '')), '\s+', ' ', 'g'), 200); v_fix bigint; v_att bigint;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if not exists (select 1 from kk_staff where user_id = p_user) then raise exception 'Kru tidak ditemukan'; end if;
  if coalesce(p_kind, '') not in ('masuk', 'pulang') then raise exception 'Pilih masuk atau pulang'; end if;
  if p_at is null or p_at > now() then raise exception 'Jam tidak boleh di masa depan'; end if;
  if p_at < now() - interval '7 days' then raise exception 'Paling lama 7 hari ke belakang'; end if;
  if length(v_reason) < 3 then raise exception 'Tulis keterangannya (minimal 3 huruf)'; end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_attend:' || p_user::text, 0));
  if exists (select 1 from pos_attendance where user_id = p_user and kind = p_kind and at between p_at - interval '30 minutes' and p_at + interval '30 minutes') then
    raise exception 'Sudah ada absen % di sekitar jam itu', p_kind;
  end if;
  insert into pos_attend_fix(user_id, kind, at, reason, status, decided_by, decided_at)
  values (p_user, p_kind, p_at, 'Diisi pemilik: ' || v_reason, 'ok', auth.uid(), now()) returning id into v_fix;
  insert into pos_attendance(user_id, kind, at, photo_path, device) values (p_user, p_kind, p_at, 'koreksi:' || v_fix, 'pemilik')
  returning id into v_att;
  update pos_attend_fix set attendance_id = v_att where id = v_fix;
  perform pos__audit('pos_attend_fix', v_fix::text, 'isi_pemilik', null, jsonb_build_object('user', p_user, 'kind', p_kind, 'at', p_at));
  return jsonb_build_object('id', v_fix);
end $$;
revoke execute on function public.pos_absen_isi(uuid, text, timestamptz, text) from public, anon;
grant execute on function public.pos_absen_isi(uuid, text, timestamptz, text) to authenticated;

-- 4: kru: nama kru yang masih tercatat masuk (dalam 16 jam terakhir), untuk pengingat saat tutup. Tanpa jam/uang.
create or replace function public.pos_absen_masih_masuk() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus kru'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('user_id', x.user_id, 'name', coalesce(k.name, ''), 'saya', x.user_id = auth.uid()) order by k.name)
    from (select distinct on (user_id) user_id, kind, at from pos_attendance order by user_id, at desc, id desc) x
    join kk_staff k on k.user_id = x.user_id
   where x.kind = 'masuk' and x.at > now() - interval '16 hours'), '[]'::jsonb);
end $$;
revoke execute on function public.pos_absen_masih_masuk() from public, anon;
grant execute on function public.pos_absen_masih_masuk() to authenticated;

-- Pemilik: catatan absen rentang (maks 62 hari): telat (menit), absen tanpa sinyal (jam HP beda ditandai),
-- diisi pemilik, dan kru yang belum absen pulang (masuk lebih dari 16 jam tanpa pulang).
create or replace function public.pos_absen_catatan(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_tol int := (select telat_menit from pos_settings where id = 1);
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 62 then raise exception 'Rentang tanggal maksimal 62 hari'; end if;
  return jsonb_build_object(
    'telat', coalesce((select jsonb_agg(jsonb_build_object('name', coalesce(k.name, ''), 'at', a.at,
        'menit', round(extract(epoch from a.at - s.mulai) / 60)::int) order by a.at)
      from pos_attendance a
      join lateral (select min((sc.day + sc.start_time)::timestamp at time zone 'Asia/Makassar') mulai from pos_schedule sc
                     where sc.user_id = a.user_id and not sc.off and sc.day = (a.at at time zone 'Asia/Makassar')::date) s on true
      left join kk_staff k on k.user_id = a.user_id
     where a.kind = 'masuk' and not a.practice and (a.at at time zone 'Asia/Makassar')::date between p_from and p_to
       and s.mulai is not null and a.at > s.mulai + make_interval(mins => v_tol)), '[]'::jsonb),
    'offline', coalesce((select jsonb_agg(jsonb_build_object('name', coalesce(k.name, ''), 'kind', a.kind, 'at', a.at,
        'geser_menit', round(a.offline_geser / 60.0)::int, 'jam_hp_beda', abs(a.offline_geser) > 300,
        'tunda_menit', round(extract(epoch from coalesce(a.offline_diterima, a.at) - a.at) / 60)::int) order by a.at)
      from pos_attendance a left join kk_staff k on k.user_id = a.user_id
     where a.offline_geser is not null and (a.at at time zone 'Asia/Makassar')::date between p_from and p_to), '[]'::jsonb),
    'diisi_pemilik', coalesce((select jsonb_agg(jsonb_build_object('name', coalesce(k.name, ''), 'kind', a.kind, 'at', a.at) order by a.at)
      from pos_attendance a left join kk_staff k on k.user_id = a.user_id
     where a.device = 'pemilik' and (a.at at time zone 'Asia/Makassar')::date between p_from and p_to), '[]'::jsonb),
    'belum_pulang', coalesce((select jsonb_agg(jsonb_build_object('user_id', x.user_id, 'name', coalesce(k.name, ''), 'at', x.at) order by x.at)
      from (select distinct on (user_id) user_id, kind, at from pos_attendance order by user_id, at desc, id desc) x
      left join kk_staff k on k.user_id = x.user_id
     where x.kind = 'masuk' and x.at <= now() - interval '16 hours'), '[]'::jsonb));
end $$;
revoke execute on function public.pos_absen_catatan(date, date) from public, anon;
grant execute on function public.pos_absen_catatan(date, date) to authenticated;

-- 5: pengumuman satu arah dari pemilik (satu yang aktif); kru menandai sudah dibaca.
create table if not exists public.pos_pengumuman(
  id bigserial primary key,
  isi text not null check (length(trim(isi)) between 3 and 300),
  aktif boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid
);
create table if not exists public.pos_pengumuman_baca(
  pengumuman_id bigint not null references public.pos_pengumuman(id) on delete cascade,
  user_id uuid not null,
  at timestamptz not null default now(),
  primary key (pengumuman_id, user_id)
);
alter table public.pos_pengumuman enable row level security;
alter table public.pos_pengumuman_baca enable row level security;
revoke all on table public.pos_pengumuman, public.pos_pengumuman_baca from public, anon, authenticated;
grant select, insert, update, delete on table public.pos_pengumuman, public.pos_pengumuman_baca to service_role;
revoke all on sequence public.pos_pengumuman_id_seq from public, anon, authenticated;
grant usage, select on sequence public.pos_pengumuman_id_seq to service_role;

-- Pemilik: kirim pengumuman baru (yang lama otomatis tidak aktif); isi null = cabut pengumuman yang aktif.
create or replace function public.pos_pengumuman_set(p_isi text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_isi text := left(regexp_replace(trim(coalesce(p_isi, '')), '\s+', ' ', 'g'), 300); v_id bigint;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  update pos_pengumuman set aktif = false where aktif;
  if p_isi is null then return null; end if;
  if length(v_isi) < 3 then raise exception 'Tulis pengumumannya (minimal 3 huruf)'; end if;
  insert into pos_pengumuman(isi, created_by) values (v_isi, auth.uid()) returning id into v_id;
  perform pos__audit('pos_pengumuman', v_id::text, 'kirim', null, jsonb_build_object('isi', v_isi));
  return jsonb_build_object('id', v_id);
end $$;
revoke execute on function public.pos_pengumuman_set(text) from public, anon;
grant execute on function public.pos_pengumuman_set(text) to authenticated;

-- Kru: pengumuman aktif yang belum dibaca (null bila tidak ada atau sakelar mati). Pemilik: juga siapa yang sudah membaca.
create or replace function public.pos_pengumuman() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare p pos_pengumuman;
begin
  if not kk_is_staff() then raise exception 'Khusus kru'; end if;
  select * into p from pos_pengumuman where aktif order by id desc limit 1;
  if p.id is null then return null; end if;
  if kk_owner_mfa() then
    return jsonb_build_object('id', p.id, 'isi', p.isi, 'at', p.created_at,
      'baca', coalesce((select jsonb_agg(jsonb_build_object('name', coalesce(k.name, ''), 'at', b.at) order by b.at)
        from pos_pengumuman_baca b left join kk_staff k on k.user_id = b.user_id where b.pengumuman_id = p.id), '[]'::jsonb),
      'belum', coalesce((select jsonb_agg(coalesce(k.name, '') order by k.name) from kk_staff k
        where k.role = 'kasir' and not exists (select 1 from pos_pengumuman_baca b where b.pengumuman_id = p.id and b.user_id = k.user_id)), '[]'::jsonb));
  end if;
  if not coalesce((select pengumuman_on from pos_settings where id = 1), false)
     or exists (select 1 from pos_pengumuman_baca where pengumuman_id = p.id and user_id = auth.uid()) then return null; end if;
  return jsonb_build_object('id', p.id, 'isi', p.isi, 'at', p.created_at);
end $$;
revoke execute on function public.pos_pengumuman() from public, anon;
grant execute on function public.pos_pengumuman() to authenticated;

create or replace function public.pos_pengumuman_baca(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus kru'; end if;
  if not exists (select 1 from pos_pengumuman where id = p_id and aktif) then raise exception 'Pengumuman sudah tidak berlaku'; end if;
  insert into pos_pengumuman_baca(pengumuman_id, user_id) values (p_id, auth.uid()) on conflict do nothing;
end $$;
revoke execute on function public.pos_pengumuman_baca(bigint) from public, anon;
grant execute on function public.pos_pengumuman_baca(bigint) to authenticated;

-- Sakelar Tahap 37 ditambahkan ke pos_aturan_tutup (kru boleh membaca, pemilik 2 langkah mengubah).
create or replace function public.pos_aturan_tutup(p jsonb default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k text;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if p is not null then
    if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
    for k in select jsonb_object_keys(p) loop
      if k in ('member_di_kasir', 'absen_hp_terdaftar', 'absen_offline', 'pengingat_pulang', 'pengumuman_on') then
        if jsonb_typeof(p->k) <> 'boolean' then raise exception 'Isi ya atau tidak'; end if;
      elsif k not in ('tutup_menit', 'pesan_terakhir_menit') then raise exception 'Setelan % tidak dikenal', k;
      elsif coalesce(p->>k, '') !~ '^[0-9]{1,3}$' or (p->>k)::int > 120 then raise exception 'Isi menit 0 sampai 120'; end if;
    end loop;
    update pos_settings set tutup_menit = coalesce((p->>'tutup_menit')::int, tutup_menit),
           pesan_terakhir_menit = coalesce((p->>'pesan_terakhir_menit')::int, pesan_terakhir_menit),
           member_di_kasir = coalesce((p->>'member_di_kasir')::boolean, member_di_kasir),
           absen_hp_terdaftar = coalesce((p->>'absen_hp_terdaftar')::boolean, absen_hp_terdaftar),
           absen_offline = coalesce((p->>'absen_offline')::boolean, absen_offline),
           pengingat_pulang = coalesce((p->>'pengingat_pulang')::boolean, pengingat_pulang),
           pengumuman_on = coalesce((p->>'pengumuman_on')::boolean, pengumuman_on) where id = 1;
    perform pos__audit('pos_settings', '1', 'aturan_tutup', null, p);
  end if;
  return (select jsonb_build_object('tutup_menit', tutup_menit, 'pesan_terakhir_menit', pesan_terakhir_menit,
            'telat_menit', telat_menit, 'jam_tutup', pos__jam_tutup(), 'member_di_kasir', member_di_kasir,
            'absen_hp_terdaftar', absen_hp_terdaftar, 'absen_offline', absen_offline,
            'pengingat_pulang', pengingat_pulang, 'pengumuman_on', pengumuman_on) from pos_settings where id = 1);
end $$;
revoke execute on function public.pos_aturan_tutup(jsonb) from public, anon;
grant execute on function public.pos_aturan_tutup(jsonb) to authenticated;

-- ===== Tahap 36d (22 Des 2026): nota yang dibuat staf untuk dirinya sendiri =====
-- Pemilik 22 Des: "boleh asal bayarnya qris ... ataupun yah qris yang punya kita dari shopee dan transfer boleh tapi kek di
-- highlight gitu". Staf yang jadi member boleh mengklaim nota buatannya sendiri hanya bila lunas penuh lewat QRIS/transfer
-- (ada bukti foto uang masuk); kodenya ditandai klaim_staf dan muncul di laporan pemilik "QR diklaim per kasir".
-- Tunai / bayar campur tetap ditolak (staff_own). Batalkan: kasir/batal-tahap36.sql (bagian 36d).
alter table public.kk_receipts add column if not exists klaim_staf boolean not null default false;

create or replace function public.kk_claim_code(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  m kk_members; r kk_receipts; v_code text := regexp_replace(upper(coalesce(p_code, '')), '[^A-Z0-9]', '', 'g');
begin
  select * into m from kk_members where user_id = auth.uid() for update;
  if not found then raise exception 'Masuk sebagai member dulu'; end if;
  if m.fail_day is distinct from current_date then m.fails := 0; end if;
  if m.fails >= 10 then
    return jsonb_build_object('status', 'blocked');
  end if;

  -- kode salah format (termasuk huruf O/I/L atau angka 0/1) tidak akan pernah cocok: salah biasa
  select * into r from kk_receipts
   where code_hash = encode(extensions.digest(v_code, 'sha256'), 'hex')
     and v_code ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$'
   for update;
  if not found then
    update kk_members set fails = m.fails + 1, fail_day = current_date where user_id = m.user_id;
    return jsonb_build_object('status', 'not_found', 'left', 9 - m.fails);
  end if;
  if r.voided_at is not null then return jsonb_build_object('status', 'void'); end if;
  if r.held then return jsonb_build_object('status', 'pending'); end if;
  if r.claimed_by is not null then
    return jsonb_build_object('status', 'used', 'mine', r.claimed_by = m.user_id);
  end if;
  if r.expires_at is not null and r.expires_at < now() then return jsonb_build_object('status', 'expired'); end if;
  if (r.bound_phone is not null and r.bound_phone is distinct from m.phone)
     or (r.bound_email is not null and r.bound_email is distinct from m.email) then
    update kk_members set fails = m.fails + 1, fail_day = current_date where user_id = m.user_id;
    return jsonb_build_object('status', 'wrong_phone', 'left', 9 - m.fails);
  end if;
  if r.created_by = m.user_id
     or exists (select 1 from kk_staff s where s.user_id = r.created_by and s.phone is not null
                  and (s.phone = m.phone or s.phone = m.wa))
     or (m.email is not null and exists (select 1 from auth.users u where u.id = r.created_by and lower(u.email) = m.email)) then
    -- nota buatan staf untuk dirinya sendiri: boleh hanya bila lunas penuh lewat QRIS/transfer (ada bukti uang masuk),
    -- ditandai untuk pemilik. Tunai / campur / tanpa nota Kasir: ditolak.
    -- shortcut: Midtrans belum tersambung ke Kasir; nanti nota lunas lewat Midtrans boleh tanpa tanda.
    if not exists (select 1 from pos_notas n join pos_pay_methods pm on pm.id = n.method_id
                    where n.id = r.pos_nota_id and n.status = 'lunas' and pm.kind in ('qris', 'transfer') and n.cash_part = 0) then
      return jsonb_build_object('status', 'staff_own');
    end if;
    update kk_receipts set klaim_staf = true where nota = r.nota;
  end if;
  return kk__draw(m.user_id, r.nota);
end $$;

create or replace function public.pos_klaim_kasir(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_from timestamptz; v_to timestamptz;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_from is null or p_to is null or p_to < p_from then raise exception 'Pilih tanggal awal dan akhir'; end if;
  if p_to - p_from + 1 > 366 then raise exception 'Rentang paling panjang 366 hari'; end if;
  v_from := p_from::timestamp at time zone 'Asia/Makassar';
  v_to := (p_to + 1)::timestamp at time zone 'Asia/Makassar';
  return (with k as (select coalesce(st.name, '') as kasir, (n.client_at at time zone 'Asia/Makassar')::date as day,
                            r.claimed_by is not null as klaim
                       from kk_receipts r join pos_notas n on n.id = r.pos_nota_id
                       left join kk_staff st on st.user_id = n.cashier
                      where n.status = 'lunas' and n.client_at >= v_from and n.client_at < v_to)
    select jsonb_build_object(
      'per_kasir', coalesce((select jsonb_agg(jsonb_build_object('cashier', kasir, 'issued', i, 'claimed', c) order by i desc, kasir)
                               from (select kasir, count(*) as i, count(*) filter (where klaim) as c from k group by kasir) a), '[]'::jsonb),
      'per_hari', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'cashier', kasir, 'issued', i, 'claimed', c) order by day, kasir)
                              from (select day, kasir, count(*) as i, count(*) filter (where klaim) as c from k group by day, kasir) b), '[]'::jsonb),
      -- Tahap 36d: nota yang diklaim kasir pembuatnya sendiri (QRIS/transfer), untuk dicek buktinya oleh pemilik
      'staf_sendiri', coalesce((select jsonb_agg(jsonb_build_object('no', n.no, 'cashier', coalesce(st.name, ''), 'total', n.total,
                                  'metode', pm.name, 'at', r.claimed_at) order by r.claimed_at desc)
                                from kk_receipts r join pos_notas n on n.id = r.pos_nota_id
                                join pos_pay_methods pm on pm.id = n.method_id left join kk_staff st on st.user_id = n.cashier
                               where r.klaim_staf and n.client_at >= v_from and n.client_at < v_to), '[]'::jsonb)));
end $$;
revoke execute on function public.pos_klaim_kasir(date, date) from public, anon;
grant execute on function public.pos_klaim_kasir(date, date) to authenticated;

-- ===== Tahap 38 (25 Des 2026): email nota lewat kuota harian TIDAK hilang lagi =====
-- Pemilik: "nota dan email mau seberapapun" + pilihan A ("Apapun yang bagus"): semua nota antre, kirim ±kuota/hari, sisa besok.
-- Kuota kirim tetap dijaga pos_email_ambil karena akun Gmail dipakai bersama foto booth. Pembalik: kasir/batal-tahap38.sql.
create or replace function public.pos__email_antre(p_nota uuid, p_email text, p_kode text) returns text
language plpgsql security definer set search_path = public as $$
declare v_e text := pos__email(p_email); v_kode text := upper(regexp_replace(coalesce(p_kode, ''), '[\s-]', '', 'g')); n int; v_besok boolean;
begin
  if not coalesce((select email_auto from pos_settings where id = 1), false) then return 'mati'; end if;
  if v_e is null then return 'email'; end if;
  if v_kode !~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$' then return 'tanpa_kode'; end if;
  if not exists (select 1 from pos_notas where id = p_nota and status = 'lunas') then return 'bukan_lunas'; end if;
  if exists (select 1 from pos_email_queue where nota_id = p_nota) then return 'sudah'; end if;
  -- kuota Gmail per hari (WITA) habis: nota TETAP diantrekan dan terkirim besok (pos_email_ambil menjaga kuota kirim)
  v_besok := (select count(*) from pos_email_queue where created_at >= date_trunc('day', now() at time zone 'Asia/Makassar') at time zone 'Asia/Makassar')
             >= (select email_daily_limit from pos_settings where id = 1);
  insert into pos_email_queue(nota_id, email, email_samar, kode)
  values (p_nota, v_e, left(v_e, 1) || '***' || substr(v_e, position('@' in v_e)), v_kode)
  on conflict (nota_id) do nothing;
  get diagnostics n = row_count;
  return case when n = 0 then 'sudah' when v_besok then 'besok' else 'antre' end;
end $$;
revoke execute on function public.pos__email_antre(uuid, text, text) from public, anon, authenticated;

-- =====================================================================
-- Tahap 39 (24 Des 2026): anti-curang, hasil audit RANCANGAN/kasir/AUDIT-ANTI-CURANG-24DES.md
-- 1) Nota offline yang lebih murah dari hitungan server dihitung memakai harga server di uang seharusnya,
--    jadi kekurangan muncul sebagai selisih laci (dulu: laci tampak cocok).
-- 2) Akun pemilik wajib verifikasi 2 langkah untuk buka toko / menerima serah terima
--    (kru yang tahu sandi pemilik tidak bisa berjualan memakai akun itu).
-- 3) Cetak ulang nota dicatat; pemilik melihat jumlah per kasir.
-- Batal: kasir/batal-tahap39.sql
-- =====================================================================
create or replace function public.pos_shift_expected(p_shift bigint) returns integer
language sql stable security definer set search_path = public as $$
  select s.cash_start + coalesce((
    select sum(case when n.price_mismatch and n.server_total > n.total then n.server_total else n.total end)
      from pos_notas n join pos_pay_methods m on m.id = n.method_id
     where n.shift_id = s.id and n.status = 'lunas' and m.kind = 'tunai'), 0)::int
    + coalesce((select sum(n.cash_part) from pos_notas n
     where n.shift_id = s.id and n.status = 'lunas' and n.cash_part > 0), 0)::int
    + coalesce((select sum(case when c.kind = 'tambah' then c.amount else -c.amount end)
                  from pos_cash_moves c where c.shift_id = s.id and not c.after_close and c.status <> 'ditolak'), 0)::int
    from pos_shifts s where s.id = p_shift
$$;
revoke execute on function public.pos_shift_expected(bigint) from public, anon, authenticated;

create or replace function public.pos__pemilik_tanpa_mfa() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from kk_staff where user_id = auth.uid() and role = 'pemilik') and not kk_owner_mfa()
$$;
revoke execute on function public.pos__pemilik_tanpa_mfa() from public, anon, authenticated;

create or replace function public.pos_shift_open(p_device text, p_cash_start integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if pos__pemilik_tanpa_mfa() then raise exception 'Akun pemilik: verifikasi 2 langkah dulu untuk buka toko'; end if;
  if not pos_device_ok(p_device) then raise exception 'Perangkat belum disetujui pemilik'; end if;
  if p_cash_start is null or p_cash_start < 0 then raise exception 'Modal awal tidak valid'; end if;
  if (select (to_jsonb(s)->>'closed_until')::date from pos_settings s where id = 1) >= (now() at time zone 'Asia/Makassar')::date then
    raise exception 'Toko sedang libur (diatur pemilik), tidak bisa buka toko';
  end if;
  perform pos__auto_close();
  perform pg_advisory_xact_lock(hashtextextended('pos_shift', 0));
  if exists (select 1 from pos_shifts where closed_at is null) then
    raise exception 'Masih ada shift terbuka';
  end if;
  if exists (select 1 from pos_shifts where closed_at is not null and coalesce(handover, false) and received_at is null) then
    raise exception 'Ada serah terima kas yang menunggu, terima dulu';
  end if;
  insert into pos_shifts(cashier, device, cash_start) values (auth.uid(), p_device, p_cash_start)
  returning id into v_id;
  return pos__shift_out(v_id);
end $$;

create or replace function public.pos_shift_receive(p_device text, p_count integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_old pos_shifts; v_id bigint;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if pos__pemilik_tanpa_mfa() then raise exception 'Akun pemilik: verifikasi 2 langkah dulu untuk menerima serah terima'; end if;
  if not pos_device_ok(p_device) then raise exception 'Perangkat belum disetujui pemilik'; end if;
  if p_count is null or p_count < 0 then raise exception 'Hitungan uang tidak valid'; end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_shift', 0));
  select * into v_old from pos_shifts where closed_at is not null and coalesce(handover, false)
     and received_at is null order by id desc limit 1 for update;
  if v_old.id is null then raise exception 'Tidak ada serah terima yang menunggu'; end if;
  -- Laci tutup paksa belum dihitung siapa pun, jadi kasir yang sama boleh menghitungnya.
  if v_old.cashier = auth.uid() and v_old.forced_at is null then
    raise exception 'Serah terima harus diterima kasir lain';
  end if;
  update pos_shifts set received_count = p_count, received_by = auth.uid(), received_at = now()
   where id = v_old.id;
  insert into pos_shifts(cashier, device, cash_start, received_from)
  values (auth.uid(), p_device, p_count, v_old.id) returning id into v_id;
  return jsonb_build_object('shift', pos__shift_out(v_id), 'forced', v_old.forced_at is not null,
    'cocok', p_count = coalesce(v_old.cash_counted, pos_shift_expected(v_old.id))); -- angka selisih hanya di laporan pemilik
end $$;

create table if not exists public.pos_cetak_ulang (
  id bigserial primary key,
  nota_id uuid not null references public.pos_notas(id) on delete cascade,
  by_user uuid not null,
  device text check (device is null or length(device) <= 64),
  at timestamptz not null default now()
);
create index if not exists pos_cetak_ulang_at on public.pos_cetak_ulang(at);
alter table public.pos_cetak_ulang enable row level security;
revoke all on public.pos_cetak_ulang from public, anon, authenticated;
grant all on public.pos_cetak_ulang to service_role;
revoke all on sequence public.pos_cetak_ulang_id_seq from public, anon, authenticated;
grant usage, select on sequence public.pos_cetak_ulang_id_seq to service_role;

create or replace function public.pos_cetak_ulang_catat(p_nota uuid, p_device text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if p_device is not null and length(p_device) > 64 then raise exception 'Perangkat tidak valid'; end if;
  if not exists (select 1 from pos_notas where id = p_nota) then raise exception 'Nota tidak ada'; end if;
  insert into pos_cetak_ulang(nota_id, by_user, device) values (p_nota, auth.uid(), p_device);
end $$;
revoke execute on function public.pos_cetak_ulang_catat(uuid, text) from public, anon;
grant execute on function public.pos_cetak_ulang_catat(uuid, text) to authenticated;

create or replace function public.pos_cetak_ulang_laporan(p_day date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_day date := coalesce(p_day, (now() at time zone 'Asia/Makassar')::date);
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return (with c as (
      select c.at, n.no, coalesce(st.name, '') as kasir
        from pos_cetak_ulang c join pos_notas n on n.id = c.nota_id left join kk_staff st on st.user_id = c.by_user
       where (c.at at time zone 'Asia/Makassar')::date = v_day)
    select jsonb_build_object('day', v_day,
      'per_kasir', coalesce((select jsonb_agg(jsonb_build_object('kasir', kasir, 'jumlah', j) order by j desc, kasir)
                               from (select kasir, count(*) j from c group by kasir) g), '[]'::jsonb),
      'daftar', coalesce((select jsonb_agg(jsonb_build_object('no', no, 'kasir', kasir, 'at', at) order by at) from c), '[]'::jsonb)));
end $$;
revoke execute on function public.pos_cetak_ulang_laporan(date) from public, anon;
grant execute on function public.pos_cetak_ulang_laporan(date) to authenticated;

-- =====================================================================
-- Tahap 40 (25 Des 2026): masuk/daftar pelanggan lewat Google (kolam/masuk-google.js). Kasir & Admin tidak ikut.
--  * Email yang sama = akun yang sama (Supabase menyambungkan otomatis lewat email yang sudah terverifikasi Google).
--  * kk_daftar_email menerima sesi Google (amr oauth + identitas google terverifikasi untuk email akun itu).
--  * Member lama nomor HP + PIN menyambungkan Google dari tab Akun: identitas Google dipindah ke akun lamanya,
--    jadi poin, kartu, dan hadiah tetap di satu akun; nomor + PIN tetap bisa dipakai.
-- Batal: kasir/batal-tahap40.sql
-- =====================================================================
create or replace function public.kk__sesi_google() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from jsonb_array_elements(coalesce(auth.jwt()->'amr', '[]'::jsonb)) a where a->>'method' = 'oauth')
     and exists (select 1 from auth.identities i join auth.users u on u.id = i.user_id
                  where i.user_id = auth.uid() and i.provider = 'google' and lower(i.identity_data->>'email') = lower(u.email)
                    and coalesce(i.identity_data->>'email_verified', '') = 'true')
$$;
revoke execute on function public.kk__sesi_google() from public, anon, authenticated;

create or replace function public.kk_daftar_email(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u auth.users; v_e text; v_nama text; v_nick text; v_wa text; v_ref text; v_by uuid; v_at bigint; v_google boolean;
begin
  if auth.uid() is null then raise exception 'Masuk dulu'; end if;
  select * into u from auth.users where id = auth.uid();
  v_at := nullif(u.raw_app_meta_data->>'daftar_at', '')::bigint;
  v_google := kk__sesi_google();
  if not v_google and (coalesce(u.raw_app_meta_data->>'daftar', '') <> 'email' or v_at is null
     or not exists (select 1 from jsonb_array_elements(coalesce(auth.jwt()->'amr', '[]'::jsonb)) a
                     where a->>'method' in ('otp', 'magiclink') and (a->>'timestamp')::bigint >= v_at)) then
    raise exception 'Minta kode ke email dulu, lalu ketik kodenya';
  end if;
  -- staf boleh jadi member (pemilik 22 Des); nota buatannya sendiri tetap ditolak kk_claim_code (staff_own)
  if exists (select 1 from kk_members where user_id = u.id) then raise exception 'Akun ini sudah terdaftar'; end if;
  v_e := pos__email(u.email);
  if v_e is null then raise exception 'Email akun tidak valid'; end if;
  v_nama := left(regexp_replace(trim(coalesce(p->>'nama_lengkap', '')), '\s+', ' ', 'g'), 60);
  if v_nama = '' then raise exception 'Nama lengkap belum diisi'; end if;
  v_nick := left(coalesce(nullif(regexp_replace(trim(coalesce(p->>'panggilan', '')), '\s+', ' ', 'g'), ''), split_part(v_nama, ' ', 1)), 24);
  v_wa := nullif(regexp_replace(coalesce(p->>'wa', ''), '\D', '', 'g'), '');
  if v_wa is not null then
    v_wa := regexp_replace(v_wa, '^0', '62');
    if v_wa !~ '^62[0-9]{8,13}$' then raise exception 'Nomor WhatsApp belum benar. Contoh: 0812 3456 7890'; end if;
  end if;
  v_ref := upper(trim(coalesce(p->>'ref', '')));
  if v_ref <> '' then select user_id into v_by from kk_members where ref_code = v_ref; end if;
  insert into kk_members(user_id, phone, email, nama_lengkap, nickname, wa, ref_code, referred_by)
  values (u.id, null, v_e, v_nama, v_nick, v_wa, kk__new_ref_code(v_nick), v_by);
  -- Email itu bisa saja sudah didaftarkan orang lain dengan sandi buatannya sebelum pemilik email masuk lewat Google:
  -- buang sandi dan sesi lama, supaya hanya pemilik Google/email yang bisa masuk. Akun staf memakai sandi: jangan disentuh.
  if v_google and not exists (select 1 from kk_staff where user_id = u.id) then
    update auth.users set encrypted_password = null where id = u.id;
    delete from auth.sessions where user_id = u.id and id is distinct from nullif(auth.jwt()->>'session_id', '')::uuid;
  end if;
  return jsonb_build_object('ok', true, 'nickname', v_nick);
exception when unique_violation then
  raise exception 'Email ini sudah terdaftar sebagai member. Masuk pakai Google, atau pakai nomor HP + PIN kalau dulu daftar pakai nomor';
end $$;
revoke execute on function public.kk_daftar_email(jsonb) from public, anon;
grant execute on function public.kk_daftar_email(jsonb) to authenticated;

create table if not exists public.kk_sambung (
  user_id uuid primary key references public.kk_members(user_id) on delete cascade,
  token_hash text not null unique,
  dibuat timestamptz not null default now()
);
alter table public.kk_sambung enable row level security;
revoke all on public.kk_sambung from public, anon, authenticated;
grant all on public.kk_sambung to service_role;

-- Langkah 1, sebagai member lama: tiket sekali pakai, 5 menit. Hanya hash yang disimpan.
create or replace function public.kk_sambung_mulai() returns text
language plpgsql security definer set search_path = public as $$
declare v text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  if not exists (select 1 from kk_members where user_id = auth.uid()) then raise exception 'Masuk sebagai member dulu'; end if;
  if exists (select 1 from auth.identities where user_id = auth.uid() and provider = 'google') then raise exception 'Google sudah tersambung'; end if;
  insert into kk_sambung(user_id, token_hash) values (auth.uid(), encode(extensions.digest(v, 'sha256'), 'hex'))
  on conflict (user_id) do update set token_hash = excluded.token_hash, dibuat = now();
  return v;
end $$;
revoke execute on function public.kk_sambung_mulai() from public, anon;
grant execute on function public.kk_sambung_mulai() to authenticated;

-- Langkah 2, sebagai akun Google yang baru masuk: tiket membuktikan pemegang akun lama, sesi membuktikan pemegang Google.
create or replace function public.kk_sambung_selesai(p_tiket text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_lama uuid; g auth.users; v_e text;
begin
  if not kk__sesi_google() then raise exception 'Masuk dengan Google dulu'; end if;
  delete from kk_sambung where token_hash = encode(extensions.digest(coalesce(p_tiket, ''), 'sha256'), 'hex')
     and dibuat > now() - interval '5 minutes' returning user_id into v_lama;
  if v_lama is null then raise exception 'Waktunya habis. Ulangi dari tab Akun'; end if;
  select * into g from auth.users where id = auth.uid() for update;
  -- hanya akun kosong yang lahir dari Google: akun yang sudah punya isi, sandi, atau peran tidak pernah dilebur
  if g.id = v_lama or exists (select 1 from kk_members where user_id = g.id) or exists (select 1 from kk_staff where user_id = g.id)
     or g.encrypted_password <> '' or coalesce(g.raw_app_meta_data->>'provider', '') <> 'google' then
    raise exception 'Akun Google ini sudah dipakai akun lain di toko. Pakai akun Google yang lain';
  end if;
  v_e := pos__email(g.email);
  if v_e is null then raise exception 'Email akun tidak valid'; end if;
  update kk_members set email = v_e where user_id = v_lama;
  update auth.identities set user_id = v_lama where user_id = g.id and provider = 'google';
  delete from auth.users where id = g.id;
  return jsonb_build_object('ok', true, 'email', v_e);
exception when unique_violation then
  raise exception 'Email Google ini sudah terdaftar sebagai member lain';
end $$;
revoke execute on function public.kk_sambung_selesai(text) from public, anon;
grant execute on function public.kk_sambung_selesai(text) to authenticated;

-- ===================== REKAP GAJI (khusus pemilik) =====================
-- Kru boleh belum punya akun Kasir: diisi manual dulu, lalu disambungkan ke akunnya. Sesudah tersambung, absen/lembur/libur
-- dari Kasir ikut terhitung lewat pos_payroll; catatan manual di tanggal yang sudah ada di absen TIDAK dihitung (tidak dobel).
-- Menandai dibayar mengunci angka bulan itu. Tidak pernah menulis ke Dompet. Batalkan: kasir/batal-rekap-gaji.sql.
create table if not exists public.pos_gaji_orang(
  id uuid primary key default gen_random_uuid(),
  nama text not null check (length(trim(nama)) between 2 and 60),
  gaji int check (gaji between 1 and 100000000),
  jatah int check (jatah between 0 and 31),
  masuk date,
  user_id uuid unique,
  aktif boolean not null default true,
  dibuat timestamptz not null default now()
);
create table if not exists public.pos_gaji_catatan(
  id bigserial primary key,
  orang uuid not null references public.pos_gaji_orang(id),
  day date not null,
  jenis text not null check (jenis in ('lembur','tip','tambahan','ambil','libur','libur_raya')),
  jam numeric(4,2) check (jam > 0 and jam <= 16),
  jumlah int check (jumlah between 1 and 100000000),
  kali int, dari int,
  ket text not null default '',
  by_user uuid,
  dibuat timestamptz not null default now(),
  check ((jenis = 'lembur') = (jam is not null)),
  check ((jenis in ('tip','tambahan','ambil')) = (jumlah is not null)),
  check ((kali is null and dari is null) or (jenis = 'tambahan' and dari between 1 and 31 and kali between 0 and dari))
);
create index if not exists pos_gaji_catatan_hari on public.pos_gaji_catatan(orang, day);
create unique index if not exists pos_gaji_catatan_satu on public.pos_gaji_catatan(orang, day, (case when jenis = 'lembur' then 'lembur' else 'libur' end))
  where jenis in ('lembur','libur','libur_raya');
create table if not exists public.pos_gaji_bulan(
  orang uuid not null references public.pos_gaji_orang(id),
  bulan date not null check (bulan = date_trunc('month', bulan)::date),
  jatah int check (jatah between 0 and 31),
  dibayar_at timestamptz,
  rincian jsonb,
  by_user uuid,
  primary key (orang, bulan)
);
do $$ declare t text; begin
  foreach t in array array['pos_gaji_orang','pos_gaji_catatan','pos_gaji_bulan'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to service_role', t);
  end loop;
  revoke all on sequence public.pos_gaji_catatan_id_seq from public, anon, authenticated;
  grant usage, select on sequence public.pos_gaji_catatan_id_seq to service_role;
end $$;

-- Hitungan satu kru satu bulan. p_abs = baris kru itu dari pos_payroll (null bila belum tersambung). Internal.
create or replace function public.pos__gaji_hitung(p_orang uuid, p_bulan date, p_abs jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare o pos_gaji_orang; st pos_settings; v_akhir date := (p_bulan + interval '1 month - 1 day')::date;
  v_hari int := extract(day from (p_bulan + interval '1 month - 1 day'))::int;
  v_gaji int; v_pokok numeric; v_jatah int; v_potong1 int; v_libur date[]; v_lebih int; v_cat jsonb; v_jam numeric; v_tip bigint; v_tambah bigint; v_ambil bigint;
  v_ot numeric; v_bonus numeric; v_total numeric;
begin
  select * into o from pos_gaji_orang where id = p_orang;
  select * into st from pos_settings where id = 1;
  v_gaji := case when o.user_id is not null then (select nullif(monthly, 0) from pos_pay_rates where user_id = o.user_id) else o.gaji end;
  v_pokok := case when o.masuk > v_akhir then 0
    when v_gaji is not null then round(v_gaji::numeric * (v_akhir - greatest(p_bulan, coalesce(o.masuk, p_bulan)) + 1) / v_hari)
    else coalesce((p_abs->>'base')::numeric, 0) end;
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'day', c.day, 'jenis', c.jenis, 'jam', c.jam, 'jumlah', c.jumlah, 'kali', c.kali, 'dari', c.dari,
      'ket', c.ket, 'nilai', c.nilai, 'absen', c.absen) order by c.day, c.id), '[]'::jsonb),
    coalesce(sum(c.jam) filter (where not c.absen), 0),
    coalesce(sum(c.nilai) filter (where c.jenis = 'tip'), 0), coalesce(sum(c.nilai) filter (where c.jenis = 'tambahan'), 0),
    coalesce(sum(c.nilai) filter (where c.jenis = 'ambil'), 0)
    into v_cat, v_jam, v_tip, v_tambah, v_ambil
    from (select k.*, case k.jenis when 'lembur' then round(k.jam * st.lembur_rate)
                                   when 'tambahan' then round(k.jumlah::numeric * coalesce(k.kali, 1) / coalesce(k.dari, 1)) else k.jumlah end as nilai,
            case when o.user_id is null then false
                 when k.jenis = 'lembur' then exists (select 1 from pos_overtime x where x.user_id = o.user_id and x.day = k.day and x.status = 'ok')
                 when k.jenis = 'libur' then exists (select 1 from pos_leave l where l.user_id = o.user_id and l.day = k.day and l.status = 'ok')
                 else false end as absen
            from pos_gaji_catatan k where k.orang = p_orang and k.day between p_bulan and v_akhir) c;
  -- libur memotong jatah: catatan manual + pengajuan disetujui, satu tanggal dihitung sekali; libur hari raya di luar jatah
  select coalesce(array_agg(distinct d order by d), '{}') into v_libur from (
    select day as d from pos_gaji_catatan where orang = p_orang and jenis = 'libur' and day between p_bulan and v_akhir
    union select day from pos_leave where user_id = o.user_id and status = 'ok' and (kind = 'libur' or st.libur_bulan_sakit) and day between p_bulan and v_akhir) x
   where not exists (select 1 from pos_gaji_catatan r where r.orang = p_orang and r.jenis = 'libur_raya' and r.day = x.d);
  v_jatah := case when o.user_id is not null then pos__libur_jatah(o.user_id, p_bulan) else coalesce(o.jatah, st.libur_bulan) end;
  -- potongan per hari memakai jatah biasa kru itu, bukan jatah khusus satu bulan
  v_potong1 := case when o.user_id is not null then pos__libur_potong(o.user_id, p_bulan)
    when v_gaji is not null then round(v_gaji::numeric / greatest(v_hari - v_jatah, 1) / 1000) * 1000 else st.libur_potong end;
  v_jatah := coalesce((select jatah from pos_gaji_bulan where orang = p_orang and bulan = p_bulan), v_jatah);
  v_lebih := case when v_jatah > 0 then greatest(cardinality(v_libur) - v_jatah, 0) else 0 end;
  v_ot := coalesce((p_abs->>'ot_pay')::numeric, 0); v_bonus := coalesce((p_abs->>'bonus')::numeric, 0);
  v_total := v_pokok + v_ot + round(v_jam * st.lembur_rate) + v_bonus + v_tip + v_tambah - v_lebih * v_potong1;
  return jsonb_build_object('orang', o.id, 'nama', o.nama, 'gaji', v_gaji, 'masuk', o.masuk, 'jatah_orang', o.jatah, 'user_id', o.user_id, 'aktif', o.aktif,
    'hari_kerja', case when o.masuk > v_akhir then 0 else v_akhir - greatest(p_bulan, coalesce(o.masuk, p_bulan)) + 1 end, 'hari_bulan', v_hari,
    'pokok', v_pokok, 'lembur', v_ot + round(v_jam * st.lembur_rate), 'lembur_jam', v_jam + coalesce((p_abs->>'ot_hours')::numeric, 0), 'bonus', v_bonus,
    'tip', v_tip, 'tambahan', v_tambah, 'libur', to_jsonb(v_libur), 'jatah', v_jatah, 'libur_lebih', v_lebih, 'potong', v_lebih * v_potong1,
    'total', v_total, 'ambil', v_ambil, 'sisa', v_total - v_ambil, 'bayar', round((v_total - v_ambil) / 1000) * 1000, 'catatan', v_cat);
end $$;
revoke execute on function public.pos__gaji_hitung(uuid, date, jsonb) from public, anon, authenticated;

create or replace function public.pos_gaji_rekap(p_bulan date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_b date := date_trunc('month', p_bulan)::date; v_akhir date; v_abs jsonb := '[]'::jsonb; v_kru jsonb;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if v_b is null or v_b < date '2025-01-01' or v_b > current_date + 62 then raise exception 'Bulan tidak valid'; end if;
  v_akhir := (v_b + interval '1 month - 1 day')::date;
  if exists (select 1 from pos_gaji_orang where user_id is not null) then v_abs := pos_payroll(v_b, v_akhir)->'staff'; end if;
  select coalesce(jsonb_agg(x.r || jsonb_build_object('dibayar_at', x.dibayar_at, 'jatah_bulan', x.jatah_bulan) order by x.r->>'nama'), '[]'::jsonb) into v_kru from (
    select b.dibayar_at, b.jatah as jatah_bulan, case when b.dibayar_at is not null then b.rincian
        else pos__gaji_hitung(o.id, v_b, (select a from jsonb_array_elements(v_abs) a where a->>'user_id' = o.user_id::text)) end as r
      from pos_gaji_orang o left join pos_gaji_bulan b on b.orang = o.id and b.bulan = v_b
     where b.dibayar_at is not null or (o.aktif and coalesce(o.masuk, v_b) <= v_akhir)
        or exists (select 1 from pos_gaji_catatan c where c.orang = o.id and c.day between v_b and v_akhir)) x;
  return jsonb_build_object('bulan', to_char(v_b, 'YYYY-MM'), 'kru', v_kru,
    'tarif_lembur', (select lembur_rate from pos_settings where id = 1),
    'bonus_on', (select bonus_on from pos_settings where id = 1),
    'akun', coalesce((select jsonb_agg(jsonb_build_object('user_id', s.user_id, 'nama', coalesce(s.name, '')) order by s.name) from kk_staff s
      where s.role <> 'pemilik' and not exists (select 1 from pos_gaji_orang o where o.user_id = s.user_id)), '[]'::jsonb),
    'berhenti', coalesce((select jsonb_agg(jsonb_build_object('orang', id, 'nama', nama) order by nama) from pos_gaji_orang where not aktif), '[]'::jsonb));
end $$;

-- Tambah/ubah kru. Bila disambungkan ke akun Kasir, gaji & jatah disimpan di setelan akun itu (satu sumber).
create or replace function public.pos_gaji_orang_simpan(p_id uuid, p_nama text, p_gaji int, p_jatah int, p_masuk date, p_user uuid, p_aktif boolean) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid := p_id; v_lama pos_gaji_orang;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if length(trim(coalesce(p_nama, ''))) not between 2 and 60 then raise exception 'Isi nama kru (2 sampai 60 huruf)'; end if;
  if p_gaji is not null and p_gaji not between 1 and 100000000 then raise exception 'Gaji per bulan tidak valid'; end if;
  if p_jatah is not null and p_jatah not between 0 and 31 then raise exception 'Jatah libur 0 sampai 31'; end if;
  if p_user is not null and not exists (select 1 from kk_staff where user_id = p_user and role <> 'pemilik') then raise exception 'Akun kru tidak ada'; end if;
  if p_user is not null and exists (select 1 from pos_gaji_orang where user_id = p_user and id is distinct from p_id) then raise exception 'Akun itu sudah disambungkan ke kru lain'; end if;
  if v_id is null then
    insert into pos_gaji_orang(nama, gaji, jatah, masuk, user_id) values (trim(p_nama), p_gaji, p_jatah, p_masuk, p_user) returning id into v_id;
  else
    select * into v_lama from pos_gaji_orang where id = v_id for update;
    if not found then raise exception 'Kru tidak ada'; end if;
    update pos_gaji_orang set nama = trim(p_nama), gaji = p_gaji, jatah = p_jatah, masuk = p_masuk, user_id = p_user, aktif = coalesce(p_aktif, true) where id = v_id;
  end if;
  if p_user is not null then
    perform pos_pay_monthly_save(p_user, p_gaji);
    perform pos_libur_jatah_set(p_user, p_jatah);
  end if;
  perform pos__audit('pos_gaji_orang', v_id::text, 'simpan', case when p_id is null then null else to_jsonb(v_lama) end,
    jsonb_build_object('nama', trim(p_nama), 'gaji', p_gaji, 'jatah', p_jatah, 'masuk', p_masuk, 'user', p_user, 'aktif', p_aktif));
  return v_id;
end $$;

create or replace function public.pos__gaji_terbuka(p_orang uuid, p_day date) returns void
language plpgsql security definer set search_path = public as $$
begin
  -- kunci baris kru: mencatat dan menandai dibayar tidak bisa berselisipan
  perform 1 from pos_gaji_orang where id = p_orang for update;
  if not found then raise exception 'Kru tidak ada'; end if;
  if exists (select 1 from pos_gaji_bulan where orang = p_orang and bulan = date_trunc('month', p_day)::date and dibayar_at is not null) then
    raise exception 'Gaji % bulan itu sudah ditandai dibayar. Batalkan tandanya dulu', (select nama from pos_gaji_orang where id = p_orang);
  end if;
end $$;
revoke execute on function public.pos__gaji_terbuka(uuid, date) from public, anon, authenticated;

-- Jatah libur khusus satu bulan (null = kembali ke jatah biasa).
create or replace function public.pos_gaji_jatah_bulan(p_orang uuid, p_bulan date, p_jatah int) returns void
language plpgsql security definer set search_path = public as $$
declare v_b date := date_trunc('month', p_bulan)::date;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if v_b is null or (p_jatah is not null and p_jatah not between 0 and 31) then raise exception 'Jatah libur 0 sampai 31'; end if;
  perform pos__gaji_terbuka(p_orang, v_b);
  insert into pos_gaji_bulan(orang, bulan, jatah, by_user) values (p_orang, v_b, p_jatah, auth.uid())
  on conflict (orang, bulan) do update set jatah = excluded.jatah, by_user = excluded.by_user;
  perform pos__audit('pos_gaji_bulan', p_orang::text, 'jatah', null, jsonb_build_object('bulan', v_b, 'jatah', p_jatah));
end $$;

-- Catat satu hal untuk satu atau beberapa kru sekaligus (mis. lembur bertiga). p_id terisi = ubah catatan itu.
create or replace function public.pos_gaji_catat(p_id bigint, p_orang uuid[], p_day date, p_jenis text, p_jam numeric, p_jumlah int, p_kali int, p_dari int, p_ket text) returns int
language plpgsql security definer set search_path = public as $$
declare v_o uuid; v_n int := 0; v_l pos_gaji_catatan; v_ket text := left(trim(coalesce(p_ket, '')), 120);
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_jenis is null or p_jenis not in ('lembur','tip','tambahan','ambil','libur','libur_raya') then raise exception 'Pilih jenis catatan'; end if;
  if p_day is null or p_day < date '2025-01-01' or p_day > current_date + 62 then raise exception 'Tanggal tidak valid'; end if;
  if p_jenis = 'lembur' and (p_jam is null or p_jam <= 0 or p_jam > 16) then raise exception 'Isi jam lembur (paling banyak 16)'; end if;
  if p_jenis in ('tip','tambahan','ambil') and (p_jumlah is null or p_jumlah not between 1 and 100000000) then raise exception 'Isi jumlah rupiah'; end if;
  if p_jenis = 'tambahan' and (p_kali is null) <> (p_dari is null) then raise exception 'Isi dua-duanya: berapa kali dan dari berapa'; end if;
  if p_jenis = 'tambahan' and p_dari is not null and (p_dari not between 1 and 31 or p_kali not between 0 and p_dari) then raise exception 'Jumlah kali tidak boleh lebih dari targetnya'; end if;
  if coalesce(cardinality(p_orang), 0) = 0 then raise exception 'Pilih kru'; end if;
  if p_id is not null then
    select * into v_l from pos_gaji_catatan where id = p_id for update;
    if not found then raise exception 'Catatan tidak ada'; end if;
    if cardinality(p_orang) <> 1 then raise exception 'Mengubah catatan hanya untuk satu kru'; end if;
    perform pos__gaji_terbuka(v_l.orang, v_l.day);
    delete from pos_gaji_catatan where id = p_id;
  end if;
  for v_o in select distinct unnest(p_orang) order by 1 loop
    perform pos__gaji_terbuka(v_o, p_day);
    insert into pos_gaji_catatan(orang, day, jenis, jam, jumlah, kali, dari, ket, by_user)
    values (v_o, p_day, p_jenis, case when p_jenis = 'lembur' then p_jam end, case when p_jenis in ('tip','tambahan','ambil') then p_jumlah end,
      case when p_jenis = 'tambahan' then p_kali end, case when p_jenis = 'tambahan' then p_dari end, v_ket, auth.uid());
    v_n := v_n + 1;
  end loop;
  perform pos__audit('pos_gaji_catatan', coalesce(p_id::text, p_day::text), case when p_id is null then 'catat' else 'ubah' end, case when p_id is null then null else to_jsonb(v_l) end,
    jsonb_build_object('orang', to_jsonb(p_orang), 'day', p_day, 'jenis', p_jenis, 'jam', p_jam, 'jumlah', p_jumlah, 'kali', p_kali, 'dari', p_dari, 'ket', v_ket));
  return v_n;
exception when unique_violation then
  raise exception 'Tanggal itu sudah ada catatan % untuk salah satu kru. Ubah catatan yang sudah ada', case when p_jenis = 'lembur' then 'lembur' else 'libur' end;
end $$;

create or replace function public.pos_gaji_catat_hapus(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare v_l pos_gaji_catatan;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  select * into v_l from pos_gaji_catatan where id = p_id;
  if not found then raise exception 'Catatan tidak ada'; end if;
  perform pos__gaji_terbuka(v_l.orang, v_l.day);
  delete from pos_gaji_catatan where id = p_id;
  perform pos__audit('pos_gaji_catatan', p_id::text, 'hapus', to_jsonb(v_l), null);
end $$;

-- Tandai dibayar: angka yang dilihat pemilik (p_sisa) harus masih sama, lalu rincian bulan itu dikunci. p_ya false = batalkan tanda.
create or replace function public.pos_gaji_bayar(p_orang uuid, p_bulan date, p_ya boolean, p_sisa numeric) returns void
language plpgsql security definer set search_path = public as $$
declare v_b date := date_trunc('month', p_bulan)::date; v_r jsonb; v_u uuid;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if v_b is null or p_ya is null then raise exception 'Bulan tidak valid'; end if;
  if not p_ya then
    update pos_gaji_bulan set dibayar_at = null, rincian = null, by_user = auth.uid() where orang = p_orang and bulan = v_b and dibayar_at is not null;
    if not found then raise exception 'Bulan itu belum ditandai dibayar'; end if;
  else
    perform pos__gaji_terbuka(p_orang, v_b);
    select user_id into v_u from pos_gaji_orang where id = p_orang;
    v_r := pos__gaji_hitung(p_orang, v_b, case when v_u is not null then
      (select a from jsonb_array_elements(pos_payroll(v_b, (v_b + interval '1 month - 1 day')::date)->'staff') a where a->>'user_id' = v_u::text) end);
    if (v_r->>'sisa')::numeric is distinct from p_sisa then raise exception 'Angkanya baru saja berubah. Muat ulang lalu cek lagi'; end if;
    insert into pos_gaji_bulan(orang, bulan, dibayar_at, rincian, by_user) values (p_orang, v_b, now(), v_r, auth.uid())
    on conflict (orang, bulan) do update set dibayar_at = excluded.dibayar_at, rincian = excluded.rincian, by_user = excluded.by_user;
  end if;
  perform pos__audit('pos_gaji_bulan', p_orang::text, case when p_ya then 'dibayar' else 'batal_dibayar' end, null, jsonb_build_object('bulan', v_b, 'sisa', p_sisa));
end $$;
do $$ declare f text; begin
  foreach f in array array['public.pos_gaji_rekap(date)','public.pos_gaji_orang_simpan(uuid, text, int, int, date, uuid, boolean)','public.pos_gaji_jatah_bulan(uuid, date, int)',
    'public.pos_gaji_catat(bigint, uuid[], date, text, numeric, int, int, int, text)','public.pos_gaji_catat_hapus(bigint)','public.pos_gaji_bayar(uuid, date, boolean, numeric)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- Bonus omzet mengikuti hari toko 06.00 sampai 06.00: penjualan lewat tengah malam ikut malam itu, bukan tanggal berikutnya.
create or replace function public.pos__bonus_day(p_day date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare st pos_settings; v_from timestamptz := (p_day + time '06:00') at time zone 'Asia/Makassar';
  v_to timestamptz := (p_day + 1 + time '06:00') at time zone 'Asia/Makassar'; v_omzet bigint; v_pool numeric := 0;
  v_rows jsonb; v_minus numeric; v_pakai numeric; v_alasan text;
begin
  select * into st from pos_settings where id = 1;
  select coalesce(sum(total), 0) into v_omzet from pos_notas where status = 'lunas' and client_at >= v_from and client_at < v_to;
  if st.bonus_on and v_omzet >= st.bonus_t1 then
    v_pool := case when st.bonus_mode = 'lompat'
                   then v_omzet * (case when v_omzet >= st.bonus_t2 then st.bonus_p2 else st.bonus_p1 end) / 100
                   else (least(v_omzet, st.bonus_t2) - st.bonus_t1) * st.bonus_p1 / 100
                        + greatest(0, v_omzet - st.bonus_t2) * st.bonus_p2 / 100 end;
  end if;
  if v_pool > 0 then
    if exists (select 1 from pos_shifts s where not s.practice and s.opened_at >= v_from and s.opened_at < v_to and s.closed_at is not null
                  and coalesce(s.cash_counted, case when s.forced_at is not null then s.received_count end) - pos_shift_expected(s.id) < 0) then
      v_alasan := 'kas kurang';
    else
      v_rows := pos__stock_rows(v_from, v_to);
      select coalesce(sum((e->>'value')::numeric) filter (where (e->>'value')::numeric < 0), 0) into v_minus from jsonb_array_elements(v_rows) e;
      v_pakai := (pos__waste_info(v_rows)->>'pakai_hitung_value')::numeric;
      if v_minus < 0 and (v_pakai <= 0 or -v_minus * 100 / v_pakai > st.selisih_max) then v_alasan := 'selisih stok merah'; end if;
    end if;
  end if;
  return jsonb_build_object('day', p_day, 'omzet', v_omzet, 'pool', round(v_pool)::bigint,
    'gugur', v_alasan, 'paid', case when v_alasan is null then round(v_pool)::bigint else 0 end);
end $$;
revoke execute on function public.pos__bonus_day(date) from public, anon, authenticated;
