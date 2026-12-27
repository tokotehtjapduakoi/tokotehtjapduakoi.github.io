-- =====================================================================
-- Todo & Ide: catatan pribadi pemilik di Admin Kolam. Pratinjau 27 Des 2026.
-- Hanya akun berperan pemilik dengan sesi kuat (kode, atau Google yang tercatat). Kru, admin, dan pelanggan ditolak di server.
-- Daftar terpisah per akun: tiap orang hanya membaca dan mengubah miliknya. Satu akun (kk_todo_lihat) boleh membaca daftar orang lain, tidak mengubahnya.
-- Membuang = disembunyikan, bisa dikembalikan. Jalankan sesudah admin-google.sql. Aman diulang. Batal: kolam/batal-todo.sql
-- =====================================================================
create table if not exists public.kk_todo(
  id bigint generated always as identity primary key,
  akun uuid not null references auth.users(id),
  jenis text not null check (jenis in ('giliran','todo','ide')),
  teks text not null check (length(teks) between 1 and 500),
  asal text not null default '' check (length(asal) <= 120),
  urutan int not null default 0,
  tanggal date check (tanggal between '2020-01-01' and '2099-12-31'), -- untuk kalender, waktu Samarinda (WITA)
  jam time(0) check (jam < '24:00'),
  dibuat timestamptz not null default now(),
  selesai timestamptz,
  dibuang timestamptz,
  constraint kk_todo_jam_perlu_tanggal check (jam is null or tanggal is not null)
);
-- Dari bentuk lama (satu daftar bersama). Bila sudah ada catatan tanpa pemegang, pemasangan berhenti di sini: isi akun-nya dulu, jangan ditebak.
alter table public.kk_todo add column if not exists akun uuid references auth.users(id);
alter table public.kk_todo alter column akun set not null;
drop index if exists public.kk_todo_tidak_kembar;
-- ketukan dobel atau titipan yang diulang tidak membuat baris kembar
create unique index if not exists kk_todo_tidak_kembar_akun on public.kk_todo(akun, jenis, lower(teks)) where selesai is null and dibuang is null;
alter table public.kk_todo enable row level security;
revoke all on table public.kk_todo from public, anon, authenticated, service_role;

-- Akun yang boleh membaca semua daftar, sekaligus penerima titipan PUSAT. Paling banyak satu baris.
-- Diisi langsung di database saat memasang (repo publik: tanpa id di sini). Kosong = tidak ada yang bisa membaca daftar orang lain.
create table if not exists public.kk_todo_lihat(
  satu boolean primary key default true check (satu),
  user_id uuid not null references auth.users(id) on delete cascade
);
alter table public.kk_todo_lihat enable row level security;
revoke all on table public.kk_todo_lihat from public, anon, authenticated, service_role;

-- Sengaja tidak memakai kk_owner_mfa(): fungsi itu juga meloloskan admin untuk modul yang dicentang. kk__pemilik_mfa() hanya pemilik.
create or replace function public.kk__todo_jaga() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;
end $$;

-- Bentuk lama: dihapus supaya tidak ada dua versi fungsi.
drop function if exists public.kk_todo_daftar(boolean);
drop function if exists public.kk_todo_simpan(bigint, text, text);
drop function if exists public.kk__todo_titip(text, text, text);

-- Menambah satu baris untuk satu akun. Tidak bisa dipanggil dari website.
create or replace function public.kk__todo_tambah(p_akun uuid, p_jenis text, p_teks text, p_asal text, p_tanggal date, p_jam time) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint; v_teks text := regexp_replace(coalesce(p_teks, ''), '^\s+|\s+$', '', 'g');
begin
  if p_jenis is null or p_jenis not in ('giliran','todo','ide') then raise exception 'Pilih jenis catatan'; end if;
  if length(v_teks) not between 1 and 500 then raise exception 'Isi catatan 1 sampai 500 huruf'; end if;
  insert into kk_todo as k(akun, jenis, teks, asal, urutan, tanggal, jam)
  values (p_akun, p_jenis, v_teks, left(btrim(coalesce(p_asal, '')), 120), (select coalesce(max(urutan), 0) + 1 from kk_todo where akun = p_akun and jenis = p_jenis), p_tanggal, p_jam)
  -- catatan yang sama ditambah lagi: tanggal baru dipakai, tanpa tanggal = tanggal lama tetap
  on conflict (akun, jenis, lower(teks)) where selesai is null and dibuang is null do update set
    tanggal = coalesce(excluded.tanggal, k.tanggal), jam = case when excluded.tanggal is null then k.jam else excluded.jam end
  returning k.id into v_id;
  return v_id;
end $$;

-- Jalur titipan PUSAT lewat koneksi database: masuk ke daftar akun di kk_todo_lihat. Tidak bisa dipanggil dari website.
create or replace function public.kk__todo_titip(p_jenis text, p_teks text, p_asal text default '', p_tanggal date default null, p_jam time default null) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_akun uuid := (select user_id from kk_todo_lihat);
begin
  if v_akun is null then raise exception 'Akun penerima titipan belum diisi'; end if;
  return kk__todo_tambah(v_akun, p_jenis, p_teks, p_asal, p_tanggal, p_jam);
end $$;

-- p_dibuang true = isi tempat sampah sendiri. p_siapa = daftar orang lain, hanya untuk akun di kk_todo_lihat dan tanpa tempat sampahnya.
create or replace function public.kk_todo_daftar(p_dibuang boolean default false, p_siapa uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform kk__todo_jaga();
  if p_siapa <> auth.uid() and (coalesce(p_dibuang, false) or not exists (select 1 from kk_todo_lihat where user_id = auth.uid())) then
    raise exception 'Khusus pemilik';
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'jenis', jenis, 'teks', teks, 'asal', asal, 'tanggal', tanggal, 'jam', jam, 'dibuat', dibuat, 'selesai', selesai, 'dibuang', dibuang)
    order by dibuang desc nulls last, selesai desc nulls first, urutan, id), '[]'::jsonb)
    from kk_todo where akun = coalesce(p_siapa, auth.uid()) and (dibuang is not null) = coalesce(p_dibuang, false));
end $$;

-- Untuk akun yang boleh membaca semua: daftar orangnya. Untuk akun lain: nama orang yang bisa membaca daftarnya.
create or replace function public.kk_todo_orang() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_lihat uuid := (select l.user_id from kk_todo_lihat l join kk_staff s on s.user_id = l.user_id and s.role = 'pemilik');
begin
  perform kk__todo_jaga();
  if v_lihat is distinct from auth.uid() then
    return jsonb_build_object('orang', '[]'::jsonb, 'pelihat', (select coalesce(nullif(btrim(name), ''), 'Pemilik') from kk_staff where user_id = v_lihat));
  end if;
  return jsonb_build_object('pelihat', null, 'orang', (select jsonb_agg(jsonb_build_object('id', s.user_id, 'nama', coalesce(nullif(btrim(s.name), ''), 'Pemilik'), 'saya', s.user_id = v_lihat,
    'menunggu', (select count(*) from kk_todo t where t.akun = s.user_id and t.jenis = 'giliran' and t.selesai is null and t.dibuang is null)) order by s.user_id <> v_lihat, s.name, s.user_id)
    from kk_staff s where s.role = 'pemilik'));
end $$;

-- p_id kosong = catatan baru. Saat mengubah, tanggal dan jam yang dikirim menggantikan yang lama (null = dihapus).
create or replace function public.kk_todo_simpan(p_id bigint, p_jenis text, p_teks text, p_tanggal date default null, p_jam time default null) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_teks text := regexp_replace(coalesce(p_teks, ''), '^\s+|\s+$', '', 'g');
begin
  perform kk__todo_jaga();
  if p_jam is not null and p_tanggal is null then raise exception 'Pilih tanggal dulu, baru jam'; end if;
  if p_tanggal not between '2020-01-01' and '2099-12-31' or p_jam >= '24:00' then raise exception 'Tanggal atau jam tidak valid'; end if;
  if p_id is null then return kk__todo_tambah(auth.uid(), p_jenis, p_teks, '', p_tanggal, p_jam); end if;
  if p_jenis is null or p_jenis not in ('giliran','todo','ide') then raise exception 'Pilih jenis catatan'; end if;
  if length(v_teks) not between 1 and 500 then raise exception 'Isi catatan 1 sampai 500 huruf'; end if;
  update kk_todo set jenis = p_jenis, teks = v_teks, tanggal = p_tanggal, jam = p_jam where id = p_id and akun = auth.uid() and dibuang is null;
  if not found then raise exception 'Catatan tidak ada'; end if;
  return p_id;
exception when unique_violation then raise exception 'Catatan yang sama sudah ada';
end $$;

create or replace function public.kk_todo_tandai(p_id bigint, p_aksi text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform kk__todo_jaga();
  if p_aksi is null or p_aksi not in ('selesai','buka','buang','kembalikan') then raise exception 'Aksi tidak dikenal'; end if;
  update kk_todo set
    selesai = case p_aksi when 'selesai' then coalesce(selesai, now()) when 'buka' then null else selesai end,
    dibuang = case p_aksi when 'buang' then coalesce(dibuang, now()) when 'kembalikan' then null else dibuang end
   where id = p_id and akun = auth.uid();
  if not found then raise exception 'Catatan tidak ada'; end if;
exception when unique_violation then raise exception 'Catatan yang sama sudah ada';
end $$;

-- Urutan baru dari atas ke bawah; id yang tidak disebut tidak berubah.
create or replace function public.kk_todo_urut(p_id bigint[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform kk__todo_jaga();
  update kk_todo t set urutan = x.n from unnest(p_id) with ordinality x(id, n) where t.id = x.id and t.akun = auth.uid();
end $$;

revoke execute on function public.kk__todo_jaga(), public.kk__todo_tambah(uuid, text, text, text, date, time),
  public.kk__todo_titip(text, text, text, date, time) from public, anon, authenticated, service_role;
revoke execute on function public.kk_todo_orang(), public.kk_todo_daftar(boolean, uuid), public.kk_todo_simpan(bigint, text, text, date, time),
  public.kk_todo_tandai(bigint, text), public.kk_todo_urut(bigint[]) from public, anon, service_role;
grant execute on function public.kk_todo_orang(), public.kk_todo_daftar(boolean, uuid), public.kk_todo_simpan(bigint, text, text, date, time),
  public.kk_todo_tandai(bigint, text), public.kk_todo_urut(bigint[]) to authenticated;
