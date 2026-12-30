-- =====================================================================
-- Panduan karyawan terkunci (pemilik, 30 Des 2026). Isinya TIDAK ada di repo ini: dimuat terpisah ke tabel pos_panduan.
-- Jalankan SETELAH kasir/setup.sql. Aman diulang. Batal: kasir/batal-panduan.sql
-- Terbuka untuk semua akun Kasir yang aktif (karyawan, manajer, admin, pemilik); HP tidak perlu disetujui.
-- Isi keluar satu langkah per panggilan dan dibatasi per jam, supaya tidak bisa disalin sekaligus. Resep tidak disimpan di sini.
-- Sakelar bawaan NYALA, diatur di Kasir > Atur > Panduan karyawan.
-- =====================================================================
create table if not exists public.pos_panduan(
  hal text not null, langkah int not null default 0 check (langkah between 0 and 20),  -- 0 = halamannya, 1.. = langkah
  isi text not null, sebelum_absen boolean not null default false,  -- hari pertama dan buka toko dibaca sebelum absen
  ubah jsonb, ubah_lama jsonb,                                      -- tulisan/gambar dari pemilik, dan versi sebelumnya
  primary key (hal, langkah));
create table if not exists public.pos_panduan_baca(
  id bigserial primary key, user_id uuid not null, hal text not null, langkah int not null, at timestamptz not null default now());
create index if not exists pos_panduan_baca_user_at on public.pos_panduan_baca(user_id, at);
create table if not exists public.pos_panduan_setelan(
  id int primary key default 1 check (id = 1), nyala boolean not null default true,
  saat_masuk boolean not null default false, batas_jam int not null default 40 check (batas_jam between 10 and 300),
  lama jsonb);                                                      -- setelan sebelum yang terakhir
insert into public.pos_panduan_setelan(id) values (1) on conflict do nothing;
alter table public.pos_panduan enable row level security;
alter table public.pos_panduan_baca enable row level security;
alter table public.pos_panduan_setelan enable row level security;
revoke all on public.pos_panduan, public.pos_panduan_baca, public.pos_panduan_setelan from public, anon, authenticated;
revoke all on sequence public.pos_panduan_baca_id_seq from public, anon, authenticated;
grant select, insert, update, delete on public.pos_panduan, public.pos_panduan_baca, public.pos_panduan_setelan to service_role;
grant usage, select on sequence public.pos_panduan_baca_id_seq to service_role;

create or replace function public.pos_panduan_buka(p_hal text, p_langkah int default 0) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); bos boolean := coalesce(kk_owner_mfa(), false); a pos_panduan_setelan; h pos_panduan; k text;
begin
  if u is null or not (bos or coalesce(kk_is_staff(), false)) then raise exception 'Khusus karyawan'; end if;
  select * into a from pos_panduan_setelan where id = 1;
  if not bos and not coalesce(a.nyala, false) then raise exception 'Panduan sedang ditutup'; end if;
  select * into h from pos_panduan where hal = p_hal and langkah = coalesce(p_langkah, 0);
  if not found then raise exception 'Halaman tidak ada'; end if;
  if not bos then
    if a.saat_masuk and not h.sebelum_absen then
      select t.kind into k from pos_attendance t where t.user_id = u and not t.practice and t.at between now() - interval '16 hours' and now()
       order by t.at desc, t.id desc limit 1;
      if k is distinct from 'masuk' then raise exception 'Absen masuk dulu'; end if;
    end if;
    if h.langkah > 0 then
      perform pg_advisory_xact_lock(hashtextextended('panduan' || u::text, 0));  -- ketukan serentak tidak melewati batas
      if not exists (select 1 from pos_panduan_baca where user_id = u and hal = h.hal and langkah = h.langkah and at > now() - interval '1 hour')
         and (select count(distinct (hal, langkah)) from pos_panduan_baca where user_id = u and at > now() - interval '1 hour') >= a.batas_jam then
        raise exception 'Terlalu banyak dibuka, coba sebentar lagi'; end if;
    end if;
  end if;
  if h.langkah > 0 then insert into pos_panduan_baca(user_id, hal, langkah) values (u, h.hal, h.langkah); end if;
  return jsonb_build_object('isi', h.isi, 'ubah', h.ubah, 'nama', coalesce((select nullif(trim(s.name), '') from kk_staff s where s.user_id = u), 'Karyawan'),
    'jam', to_char(now() at time zone 'Asia/Makassar', 'DD/MM HH24.MI'))
    || case when bos then jsonb_build_object('pemilik', true, 'ada_lama', h.ubah is not null or h.ubah_lama is not null) else '{}'::jsonb end;
end $$;

-- Pemilik (2 langkah): lihat dan atur. Kosong = tidak diubah.
create or replace function public.pos_panduan_atur(p_nyala boolean default null, p_saat_masuk boolean default null, p_batas_jam int default null) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(kk_owner_mfa(), false) then raise exception 'Khusus pemilik'; end if;
  update pos_panduan_setelan set nyala = coalesce(p_nyala, nyala), saat_masuk = coalesce(p_saat_masuk, saat_masuk), batas_jam = coalesce(p_batas_jam, batas_jam),
    lama = jsonb_build_object('nyala', nyala, 'saat_masuk', saat_masuk, 'batas_jam', batas_jam)
   where id = 1 and (coalesce(p_nyala, nyala), coalesce(p_saat_masuk, saat_masuk), coalesce(p_batas_jam, batas_jam)) is distinct from (nyala, saat_masuk, batas_jam);
  return (select to_jsonb(s) - 'id' from pos_panduan_setelan s where id = 1)
    || jsonb_build_object('ada_isi', exists (select 1 from pos_panduan), 'baca', coalesce((
    select jsonb_agg(x order by x.terakhir desc) from (
      select coalesce(s.name, 'Sudah keluar') as nama, count(distinct (b.hal, b.langkah)) as langkah, max(b.at) as terakhir
        from pos_panduan_baca b left join kk_staff s on s.user_id = b.user_id where b.at > now() - interval '7 days' group by b.user_id, s.name) x), '[]'::jsonb));
end $$;
create or replace function public.pos_panduan_kembalikan() returns jsonb
language plpgsql security definer set search_path = public as $$
declare l jsonb := (select lama from pos_panduan_setelan where id = 1);
begin
  if not coalesce(kk_owner_mfa(), false) then raise exception 'Khusus pemilik'; end if;
  return pos_panduan_atur((l->>'nyala')::boolean, (l->>'saat_masuk')::boolean, (l->>'batas_jam')::int);
end $$;

-- Pemilik mengganti tulisan atau gambar satu langkah. Disimpan sebagai teks biasa, bukan kode halaman. Kosong = pakai aslinya.
create or replace function public.pos_panduan_ubah(p_hal text, p_langkah int, p_judul text, p_teks text, p_gambar text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(kk_owner_mfa(), false) then raise exception 'Khusus pemilik'; end if;
  if length(p_judul) > 120 or length(p_teks) > 300 then raise exception 'Tulisannya terlalu panjang'; end if;
  if nullif(p_gambar, '') is not null and (length(p_gambar) > 700000 or p_gambar !~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$') then raise exception 'Gambarnya tidak bisa dipakai'; end if;
  update pos_panduan set ubah_lama = ubah, ubah = nullif(jsonb_strip_nulls(jsonb_build_object(
    'judul', nullif(trim(p_judul), ''), 'teks', nullif(trim(p_teks), ''), 'gambar', nullif(p_gambar, ''))), '{}'::jsonb)
   where hal = p_hal and langkah = p_langkah and langkah > 0;
  if not found then raise exception 'Halaman tidak ada'; end if;
end $$;
-- Tukar dengan versi sebelumnya; ditekan lagi = kembali ke yang baru.
create or replace function public.pos_panduan_balik(p_hal text, p_langkah int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(kk_owner_mfa(), false) then raise exception 'Khusus pemilik'; end if;
  update pos_panduan set ubah = ubah_lama, ubah_lama = ubah where hal = p_hal and langkah = p_langkah and langkah > 0;
end $$;
revoke execute on function public.pos_panduan_buka(text, int), public.pos_panduan_atur(boolean, boolean, int), public.pos_panduan_kembalikan(),
  public.pos_panduan_ubah(text, int, text, text, text), public.pos_panduan_balik(text, int) from public, anon;
grant execute on function public.pos_panduan_buka(text, int), public.pos_panduan_atur(boolean, boolean, int), public.pos_panduan_kembalikan(),
  public.pos_panduan_ubah(text, int, text, text, text), public.pos_panduan_balik(text, int) to authenticated;
