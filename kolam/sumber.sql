-- =====================================================================
-- KOLAM KOI: SUMBER KUNJUNGAN (?dari=cup / poster / meja ...)  (10 Des 2026, menunggu oke pemilik)
-- Jalankan SETELAH kolam/setup.sql. Aman diulang. Batal: kolam/batal-sumber.sql.
--
-- Tujuan: pemilik bisa menghitung scan dari cup, poster, meja, standing, struk, booth, IG, dll.
-- Tanpa data pribadi: yang disimpan hanya sumber, halaman, hari (WITA), dan sidik perangkat acak
-- yang di-hash di server (bukan nomor HP, nama, atau IP).
-- Aturan:
--  * 1 perangkat dihitung 1x per sumber per halaman per hari (buka ulang / refresh tidak menambah).
--  * Sumber di luar daftar dicatat sebagai 'lain' (tabel tidak bisa diisi nama sembarangan).
--  * Batas keseluruhan 20.000 catatan per hari (anti banjir). Data lebih dari 90 hari dihapus otomatis.
--  * Pengunjung hanya bisa MENCATAT lewat kk_catat_sumber(); membaca ringkasan khusus pemilik + login 2 langkah.
--  * Menambah sumber baru: Table Editor > kk_sumber_daftar > tambah baris (kode huruf kecil, mis. 'flyer').
-- =====================================================================

create table if not exists public.kk_sumber_daftar(
  kode text primary key check (kode ~ '^[a-z0-9_-]{1,24}$'),
  nama text not null,
  aktif boolean not null default true
);
insert into public.kk_sumber_daftar(kode, nama) values
  ('cup', 'Cup'), ('poster', 'Poster'), ('meja', 'QR meja'), ('standing', 'Standing QR'),
  ('struk', 'Struk / nota'), ('booth', 'Booth'), ('caravan', 'Badan caravan'),
  ('ig', 'Instagram'), ('tiktok', 'TikTok'), ('wa', 'WhatsApp'), ('lain', 'Lainnya')
on conflict (kode) do nothing;

create table if not exists public.kk_sumber_log(
  sumber text not null references public.kk_sumber_daftar(kode) on delete cascade,
  hari date not null,
  perangkat text not null,              -- sha256 dari id acak di HP (bukan data pribadi)
  halaman text not null default 'beranda',
  dibuat timestamptz not null default now(),
  primary key (sumber, hari, perangkat, halaman)
);
create index if not exists kk_sumber_log_hari on public.kk_sumber_log(hari);

alter table public.kk_sumber_daftar enable row level security;
alter table public.kk_sumber_log enable row level security;
revoke all on public.kk_sumber_daftar, public.kk_sumber_log from anon, authenticated;
-- tanpa policy: tidak ada yang bisa membaca/menulis tabel langsung; hanya lewat fungsi di bawah

create or replace function public.kk_catat_sumber(p_sumber text, p_perangkat text, p_halaman text default 'beranda')
returns void language plpgsql security definer set search_path = public as $$
declare
  v_hari date := (now() at time zone 'Asia/Makassar')::date;
  v_s text := lower(coalesce(p_sumber, ''));
  v_hal text := case when p_halaman in ('beranda', 'kolam', 'menu') then p_halaman else 'beranda' end;
begin
  -- id perangkat acak dari HP: hanya hex/strip 16-64 karakter; selain itu diabaikan diam-diam
  if p_perangkat is null or p_perangkat !~ '^[a-f0-9-]{16,64}$' then return; end if;
  if v_s !~ '^[a-z0-9_-]{1,24}$' or not exists (select 1 from kk_sumber_daftar where kode = v_s and aktif) then
    v_s := 'lain';
  end if;
  if (select count(*) from kk_sumber_log where hari = v_hari) >= 20000 then return; end if;   -- anti banjir
  insert into kk_sumber_log(sumber, hari, perangkat, halaman)
  values (v_s, v_hari, encode(extensions.digest(p_perangkat, 'sha256'), 'hex'), v_hal)
  on conflict do nothing;
  if random() < 0.01 then delete from kk_sumber_log where hari < v_hari - 90; end if;   -- simpan 90 hari
end $$;
revoke all on function public.kk_catat_sumber(text, text, text) from public;
grant execute on function public.kk_catat_sumber(text, text, text) to anon, authenticated;

-- Ringkasan untuk dasbor pemilik (Admin Kolam Koi): scan per sumber hari ini, 7 hari, 30 hari.
create or replace function public.kk_sumber_ringkas()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_hari date := (now() at time zone 'Asia/Makassar')::date;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('kode', x.kode, 'nama', x.nama, 'hari_ini', x.h1, 'h7', x.h7, 'h30', x.h30)
                     order by x.h30 desc, x.kode)
    from (
      select d.kode, d.nama,
        count(l.*) filter (where l.hari = v_hari) as h1,
        count(l.*) filter (where l.hari > v_hari - 7) as h7,
        count(l.*) filter (where l.hari > v_hari - 30) as h30
      from kk_sumber_daftar d
      left join kk_sumber_log l on l.sumber = d.kode and l.hari > v_hari - 30
      group by d.kode, d.nama
    ) x), '[]'::jsonb);
end $$;
revoke all on function public.kk_sumber_ringkas() from public, anon;
grant execute on function public.kk_sumber_ringkas() to authenticated;
