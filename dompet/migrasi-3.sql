-- Dompet Koi migrasi 3 (5 Des 2026): tab Laporan.
-- Jalankan sekali di Supabase project Dompet Koi: SQL Editor > New query > tempel semua > Run.
-- Aman dijalankan ulang. Semua atau tidak sama sekali (begin/commit). Data transaksi tidak tersentuh.
-- Batalkan: jalankan batal-migrasi-3.sql.
begin;

-- 1. Titik impas toko per hari: garis putus-putus di grafik omzet harian. Diisi pemilik di Atur.
alter table public.households add column if not exists shop_breakeven_daily bigint;
do $$ begin
  alter table public.households add constraint households_breakeven_ok check (shop_breakeven_daily is null or shop_breakeven_daily >= 0);
exception when duplicate_object then null; end $$;

-- 2. Catatan Claude: masukan per periode per buku, tampil di tab Laporan.
--    Aplikasi hanya membaca. Chat Claude menulis lewat SQL Editor/konektor (peran postgres, di luar RLS), contoh:
--    insert into public.insights(household_id, period_from, period_to, book, title, body)
--    values ('<id rumah tangga>', '2026-11-23', '2026-12-05', 'toko', 'Judul pendek', 'Isi catatan. Baris baru boleh.');
--    book: 'toko' | 'keluarga' | 'semua'. Catatan terbaru tampil paling atas; 20 terakhir dimuat.
create table if not exists public.insights(
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  period_from date not null,
  period_to date not null,
  book text not null default 'semua' check (book in ('toko','keluarga','semua')),
  title text not null check (length(btrim(title)) between 1 and 120),
  body text not null check (length(btrim(body)) between 1 and 4000),
  author text not null default 'Claude' check (length(btrim(author)) between 1 and 60),
  created_at timestamptz not null default now(),
  check (period_to >= period_from)
);
create index if not exists insights_hh_created on public.insights(household_id, created_at desc);
alter table public.insights enable row level security;
revoke all on table public.insights from anon, authenticated;
grant select on table public.insights to authenticated;
drop policy if exists insights_read on public.insights;
create policy insights_read on public.insights for select to authenticated using (public.is_member(household_id));

commit;
