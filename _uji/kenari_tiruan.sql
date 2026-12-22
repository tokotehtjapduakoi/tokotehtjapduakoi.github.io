-- Tiruan minimal skema kenari (Pesanan & Uang Kenari, repo Dua Kenari) untuk uji Pantauan pemilik.
-- Hanya kolom yang dibaca kolam/pantauan-pemilik.sql. Nilai status sama dengan CHECK di database asli (dicek 22 Des 2026).
create schema if not exists kenari;
create table if not exists kenari.pemilik(user_id uuid primary key, created_at timestamptz not null default now());
create table if not exists kenari.pesanan(
  id uuid primary key default gen_random_uuid(), event_id uuid not null default gen_random_uuid(), token text not null default 't',
  klien_nama text not null, tanggal_acara date not null, total bigint not null,
  status text not null check (status in ('ditahan','terkunci','lunas','batal')), dibuat timestamptz not null default now());
create table if not exists kenari.tagihan(
  id uuid primary key default gen_random_uuid(), pesanan_id uuid not null references kenari.pesanan(id),
  jenis text not null check (jenis in ('dp','pelunasan','jaminan','lain')), judul text not null default 'x',
  jumlah bigint not null, jatuh_tempo date not null, nomor text not null default 'n', dibuat timestamptz not null default now());
create table if not exists kenari.pembayaran(
  id uuid primary key default gen_random_uuid(), tagihan_id uuid not null references kenari.tagihan(id), jumlah bigint not null,
  cara text not null default 'transfer', dari_klien boolean not null default true, catatan text not null default '',
  status text not null check (status in ('menunggu','cocok','ditolak')), diputus timestamptz, dibuat timestamptz not null default now());
alter table kenari.pesanan enable row level security;
alter table kenari.tagihan enable row level security;
alter table kenari.pembayaran enable row level security;
revoke all on all tables in schema kenari from public, anon, authenticated;
