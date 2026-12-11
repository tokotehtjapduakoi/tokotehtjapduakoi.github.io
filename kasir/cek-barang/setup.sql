-- Cek Barang Rutin · Toko Teh Tjap Dua Koi
-- Karyawan mengecek isi tiap tas/kotak/tempat (Ada / Rusak / Hilang) saat buka & tutup karavan, lalu memotret isinya.
-- Pemilik membandingkan foto itu dengan foto patokan. Jalankan SETELAH kolam/setup.sql (kk_is_staff, kk_owner_mfa).
-- Supabase > SQL Editor > tempel > Run. Aman diulang. Tidak menghapus tabel atau data. Batalkan: batal.sql di folder ini.
-- Daftar barang awal diisi sebagai DRAF (lihat bagian Draf di bawah); pemilik mengoreksinya di kasir/cek-barang/pemilik.html.
-- Karyawan memakai akun Kasir yang sudah ada; nama diambil dari kk_staff di server, bukan dari HP.

-- ---------- Tabel ----------
create table if not exists public.cb_tas (
  id uuid primary key default gen_random_uuid(),
  nama text not null check (char_length(btrim(nama)) between 1 and 60),
  tempat text not null default '' check (char_length(tempat) <= 80),
  urut int not null default 0,
  foto_patokan text check (foto_patokan ~ '^patokan/[0-9a-f-]{36}-[0-9]{1,15}\.jpg$'),
  arsip boolean not null default false,
  dibuat timestamptz not null default now()
);
create table if not exists public.cb_barang (
  id uuid primary key default gen_random_uuid(),
  tas_id uuid not null references public.cb_tas(id),
  nama text not null check (char_length(btrim(nama)) between 1 and 80),
  jumlah int not null default 1 check (jumlah between 1 and 999),
  catatan text not null default '' check (char_length(catatan) <= 200),
  urut int not null default 0,
  arsip boolean not null default false,
  dibuat timestamptz not null default now()
);
create table if not exists public.cb_jadwal (
  id uuid primary key default gen_random_uuid(),
  nama text not null check (char_length(btrim(nama)) between 1 and 40),
  harian boolean not null default true,
  urut int not null default 0,
  aktif boolean not null default true
);
create table if not exists public.cb_cek (
  id uuid primary key,                                  -- dibuat HP: kirim ulang tidak membuat cek dobel
  tas_id uuid not null references public.cb_tas(id),
  jadwal_id uuid references public.cb_jadwal(id),
  jadwal_nama text not null default '',
  oleh_nama text not null,
  oleh_user uuid not null,
  foto text not null unique,
  catatan text not null default '' check (char_length(catatan) <= 300),
  waktu timestamptz not null default now(),             -- jam SERVER saat cek diterima
  waktu_hp timestamptz                                  -- jam di HP (keterangan saja)
);
create index if not exists cb_cek_waktu on public.cb_cek (waktu desc);
create index if not exists cb_cek_tas on public.cb_cek (tas_id, waktu desc);
create table if not exists public.cb_cek_baris (
  cek_id uuid not null references public.cb_cek(id),
  barang_id uuid not null references public.cb_barang(id),
  nama text not null,
  jumlah int not null,
  ada int not null,
  status text not null check (status in ('ada','rusak','hilang','belum')),
  catatan text not null default '' check (char_length(catatan) <= 200),
  foto text unique,
  primary key (cek_id, barang_id)
);
create index if not exists cb_cek_baris_barang on public.cb_cek_baris (barang_id);

-- Jadwal bawaan (keputusan pemilik): saat buka dan tutup karavan. Pemilik bisa mengubahnya.
insert into public.cb_jadwal (nama, harian, urut)
select v.nama, true, v.urut from (values ('Buka karavan', 1), ('Tutup karavan', 2)) v(nama, urut)
where not exists (select 1 from public.cb_jadwal);

-- ---------- Draf daftar barang awal (Toko Teh, dari Inventaris Aset Kursi (tanpa harga) dan alat karavan teh) ----------
-- Aturan pemilik (4 Des 2026, lewat chat PUSAT): Claude mengisi draf supaya pemilik tinggal mengoreksi di layar Atur.
-- Semua tas bertanda "(draf)" dan barangnya "draf, cek ulang". Hanya diisi kalau belum ada tas sama sekali.
-- Foto patokan sengaja kosong sampai ada foto asli. Yang salah: ubah atau Arsipkan di layar Atur.
do $$
declare t uuid;
begin
  if exists (select 1 from public.cb_tas) then return; end if;
    insert into public.cb_tas (nama, tempat, urut) values ('(draf) Kursi', 'Karavan', 0) returning id into t;
    insert into public.cb_barang (tas_id, nama, jumlah, catatan, urut) select t, v.n, v.j, v.c, row_number() over () from (values ('Kursi Tuff Chair hijau',10,'draf, cek ulang'),('Kursi anak kuning',15,'draf, cek ulang'),('Kursi lipat kain coklat (moon chair)',50,'draf, cek ulang; di data aset tercatat rusak semua'),('Kursi lipat TrailTop hitam',15,'draf, cek ulang; di data aset tercatat belum datang')) v(n, j, c);
    insert into public.cb_tas (nama, tempat, urut) values ('(draf) Kotak alat seduh', 'Karavan', 1) returning id into t;
    insert into public.cb_barang (tas_id, nama, jumlah, catatan, urut) select t, v.n, v.j, v.c, row_number() over () from (values ('Teko',1,'draf, cek ulang'),('Saringan teh',1,'draf, cek ulang'),('Gelas takar',1,'draf, cek ulang'),('Termos air panas',1,'draf, cek ulang'),('Sendok takar',1,'draf, cek ulang')) v(n, j, c);
    insert into public.cb_tas (nama, tempat, urut) values ('(draf) Meja kasir', 'Karavan', 2) returning id into t;
    insert into public.cb_barang (tas_id, nama, jumlah, catatan, urut) select t, v.n, v.j, v.c, row_number() over () from (values ('HP / tablet kasir',1,'draf, cek ulang'),('Printer struk',1,'draf, cek ulang'),('Papan QRIS',1,'draf, cek ulang'),('Kabel cas',1,'draf, cek ulang'),('Spidol permanen',2,'draf, cek ulang; untuk menulis nama, rasa, SIZE di cup')) v(n, j, c);
    insert into public.cb_tas (nama, tempat, urut) values ('(draf) Listrik & lampu', 'Karavan', 3) returning id into t;
    insert into public.cb_barang (tas_id, nama, jumlah, catatan, urut) select t, v.n, v.j, v.c, row_number() over () from (values ('Lampu',1,'draf, cek ulang'),('Kabel roll',1,'draf, cek ulang'),('Stop kontak',1,'draf, cek ulang')) v(n, j, c);
end $$;

-- Tambahan 10 Des 2026 (cup baru: kasir menulis nama, rasa, SIZE dengan spidol). Untuk daftar yang sudah ada:
-- masuk ke tas "Meja kasir" (nama boleh sudah diubah pemilik) kalau belum ada barang bernama spidol.
insert into public.cb_barang (tas_id, nama, jumlah, catatan, urut)
select t.id, 'Spidol permanen', 2, 'untuk menulis nama, rasa, SIZE di cup',
       coalesce((select max(b.urut) from public.cb_barang b where b.tas_id = t.id), 0) + 1
from (select id from public.cb_tas where nama ilike '%meja kasir%' and not arsip order by urut limit 1) t
where not exists (select 1 from public.cb_barang b where b.nama ilike '%spidol%');

-- ---------- Hak akses ----------
alter table public.cb_tas enable row level security;
alter table public.cb_barang enable row level security;
alter table public.cb_jadwal enable row level security;
alter table public.cb_cek enable row level security;
alter table public.cb_cek_baris enable row level security;
revoke all on public.cb_tas, public.cb_barang, public.cb_jadwal, public.cb_cek, public.cb_cek_baris from public, anon, authenticated;
-- Pemilik (login 2 langkah): atur tas, barang, jadwal; tanpa hak hapus (barang diarsipkan). Riwayat cek hanya dibaca.
-- Karyawan tidak menyentuh tabel: hanya cb_data dan cb_kirim.
grant select, insert, update on public.cb_tas, public.cb_barang, public.cb_jadwal to authenticated;
grant select on public.cb_cek, public.cb_cek_baris to authenticated;
do $$
declare t text;
begin
  foreach t in array array['cb_tas','cb_barang','cb_jadwal','cb_cek','cb_cek_baris'] loop
    execute format('drop policy if exists cb_pemilik on public.%I', t);
    execute format('create policy cb_pemilik on public.%I for all to authenticated using (public.kk_owner_mfa()) with check (public.kk_owner_mfa())', t);
  end loop;
end $$;

-- ---------- Internal ----------
-- Foto milik cek ini: cek/<id akun>/<id cek>-<n>.jpg, dan berkasnya benar-benar sudah terunggah.
create or replace function public.cb__foto_ok(p_path text, p_cek uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(p_path ~ ('^cek/' || auth.uid()::text || '/' || p_cek::text || '-[0-9]{1,3}\.jpg$'), false)
    and exists (select 1 from storage.objects o where o.bucket_id = 'cek-barang' and o.name = p_path)
$$;
revoke all on function public.cb__foto_ok(text, uuid) from public, anon, authenticated;

-- ---------- Untuk karyawan ----------
create or replace function public.cb_data() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus karyawan' using errcode = '28000'; end if;
  return jsonb_build_object(
    'nama', (select name from kk_staff where user_id = auth.uid()), 'sekarang', now(), 'pemilik', kk_is_owner(),
    'jadwal', (select coalesce(jsonb_agg(jsonb_build_object('id', j.id, 'nama', j.nama) order by j.urut, j.nama), '[]') from cb_jadwal j where j.aktif),
    'tas', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'nama', t.nama, 'tempat', t.tempat, 'patokan', t.foto_patokan,
              'terakhir', (select max(c.waktu) from cb_cek c where c.tas_id = t.id),
              'barang', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'nama', b.nama, 'jumlah', b.jumlah, 'catatan', b.catatan) order by b.urut, b.nama), '[]')
                           from cb_barang b where b.tas_id = t.id and not b.arsip)) order by t.urut, t.nama), '[]')
            from cb_tas t where not t.arsip),
    'acara', '[]'::jsonb);
end $$;

-- Folder unggah foto = id akun karyawan (sama dengan bucket bukti kasir).
create or replace function public.cb_mulai() returns text
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus karyawan' using errcode = '28000'; end if;
  return auth.uid()::text;
end $$;

-- Kirim satu cek. p_cek = {id, tas, jadwal, foto, catatan, waktu_hp, dimuat, barang:[{id, status, ada, catatan, foto}]}.
-- Semua diperiksa di sini. Kirim ulang id yang sama -> {status:'sudah'} tanpa cek kedua.
create or replace function public.cb_kirim(p_cek jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_nama text; v_id uuid; v_tas uuid; v_jad uuid; v_jnama text := ''; v_foto text; v_hp timestamptz; v_dimuat timestamptz;
  v_baris jsonb; b record; x jsonb; v_status text; v_ada int; v_cat text; v_fb text; v_waktu timestamptz;
begin
  if not kk_is_staff() then raise exception 'Khusus karyawan' using errcode = '28000'; end if;
  v_nama := coalesce(nullif((select name from kk_staff where user_id = auth.uid()), ''), 'Karyawan');
  if jsonb_typeof(p_cek) <> 'object' then raise exception 'Data cek tidak sah'; end if;
  v_id := (p_cek->>'id')::uuid;
  perform pg_advisory_xact_lock(hashtext('cb_kirim:' || v_id::text));
  select c.waktu into v_waktu from cb_cek c where c.id = v_id;
  if found then return jsonb_build_object('status', 'sudah', 'waktu', v_waktu); end if;

  select t.id into v_tas from cb_tas t where t.id = (p_cek->>'tas')::uuid and not t.arsip;
  if v_tas is null then raise exception 'Tas tidak ditemukan atau sudah diarsipkan'; end if;
  if nullif(p_cek->>'jadwal', '') is not null then
    select j.id, j.nama into v_jad, v_jnama from cb_jadwal j where j.id = (p_cek->>'jadwal')::uuid;
    if v_jad is null then raise exception 'Jadwal tidak ditemukan'; end if;
  end if;
  v_foto := p_cek->>'foto';
  if not public.cb__foto_ok(v_foto, v_id) then raise exception 'Foto isi tas belum terunggah'; end if;
  begin v_hp := (p_cek->>'waktu_hp')::timestamptz; exception when others then v_hp := null; end;
  if v_hp is not null and abs(extract(epoch from now() - v_hp)) > 30 * 86400 then v_hp := null; end if;
  begin v_dimuat := (p_cek->>'dimuat')::timestamptz; exception when others then v_dimuat := null; end;
  v_baris := coalesce(p_cek->'barang', '[]');
  if jsonb_typeof(v_baris) <> 'array' or jsonb_array_length(v_baris) > 300 then raise exception 'Daftar barang tidak sah'; end if;

  insert into cb_cek (id, tas_id, jadwal_id, jadwal_nama, oleh_nama, oleh_user, foto, catatan, waktu_hp)
  values (v_id, v_tas, v_jad, coalesce(v_jnama, ''), v_nama, auth.uid(), v_foto, left(btrim(coalesce(p_cek->>'catatan', '')), 300), v_hp)
  returning waktu into v_waktu;

  for b in select * from cb_barang where tas_id = v_tas and not arsip order by urut, nama loop
    x := (select e from jsonb_array_elements(v_baris) e where e->>'id' = b.id::text limit 1);
    if x is null then
      if v_dimuat is not null and b.dibuat > v_dimuat then  -- barang baru setelah daftar dibuka: "belum dicek"
        insert into cb_cek_baris (cek_id, barang_id, nama, jumlah, ada, status) values (v_id, b.id, b.nama, b.jumlah, 0, 'belum');
        continue;
      end if;
      raise exception 'Barang belum dicentang: %', b.nama;
    end if;
    v_status := x->>'status';
    if v_status is null or v_status not in ('ada', 'rusak', 'hilang') then raise exception 'Status barang tidak sah: %', b.nama; end if;
    if v_status = 'hilang' then v_ada := 0;
    else
      begin v_ada := coalesce((x->>'ada')::int, b.jumlah); exception when others then raise exception 'Jumlah tidak sah: %', b.nama; end;
      if v_ada < 0 or v_ada > b.jumlah then raise exception 'Jumlah % harus 0 sampai %', b.nama, b.jumlah; end if;
      if v_status = 'ada' and v_ada = 0 then v_status := 'hilang'; end if;
    end if;
    v_cat := left(btrim(coalesce(x->>'catatan', '')), 200);
    v_fb := null;
    if v_status = 'rusak' then
      if v_cat = '' then raise exception 'Tulis catatan untuk barang rusak: %', b.nama; end if;
      v_fb := x->>'foto';
      if not public.cb__foto_ok(v_fb, v_id) or v_fb = v_foto then raise exception 'Foto barang rusak belum ada: %', b.nama; end if;
    end if;
    insert into cb_cek_baris (cek_id, barang_id, nama, jumlah, ada, status, catatan, foto) values (v_id, b.id, b.nama, b.jumlah, v_ada, v_status, v_cat, v_fb);
  end loop;
  return jsonb_build_object('status', 'baru', 'waktu', v_waktu);
end $$;

-- ---------- Untuk pemilik ----------
create or replace function public.cb_ringkas(p_tanggal date default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_hari date := coalesce(p_tanggal, (now() at time zone 'Asia/Makassar')::date);
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return jsonb_build_object(
    'hari', v_hari,
    'cek', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'tas', t.nama, 'tas_id', t.id, 'jadwal', c.jadwal_nama, 'oleh', c.oleh_nama,
              'waktu', c.waktu, 'waktu_hp', c.waktu_hp, 'foto', c.foto, 'patokan', t.foto_patokan, 'catatan', c.catatan, 'acara', null,
              'masalah', (select coalesce(jsonb_agg(jsonb_build_object('nama', r.nama, 'status', r.status, 'ada', r.ada, 'jumlah', r.jumlah, 'catatan', r.catatan, 'foto', r.foto) order by r.nama), '[]')
                          from cb_cek_baris r where r.cek_id = c.id and (r.status <> 'ada' or r.ada < r.jumlah)),
              'jml', (select count(*) from cb_cek_baris r where r.cek_id = c.id)) order by c.waktu desc), '[]')
            from cb_cek c join cb_tas t on t.id = c.tas_id
            where (c.waktu at time zone 'Asia/Makassar')::date = v_hari),
    'belum', (select coalesce(jsonb_agg(jsonb_build_object('tas', t.nama, 'jadwal', j.nama) order by j.urut, t.urut, t.nama), '[]')
              from cb_jadwal j cross join cb_tas t
              where j.aktif and j.harian and not t.arsip
                and not exists (select 1 from cb_cek c where c.tas_id = t.id and c.jadwal_id = j.id and (c.waktu at time zone 'Asia/Makassar')::date = v_hari)),
    'masalah', (select coalesce(jsonb_agg(m order by m->>'waktu' desc), '[]') from (
                 select jsonb_build_object('barang', b.nama, 'tas', t.nama, 'status', r.status, 'ada', r.ada, 'jumlah', r.jumlah,
                          'catatan', r.catatan, 'foto', r.foto, 'oleh', c.oleh_nama, 'waktu', c.waktu) m
                 from cb_barang b join cb_tas t on t.id = b.tas_id
                 cross join lateral (select r2.* from cb_cek_baris r2 join cb_cek c2 on c2.id = r2.cek_id
                                     where r2.barang_id = b.id and r2.status <> 'belum' order by c2.waktu desc limit 1) r
                 join cb_cek c on c.id = r.cek_id
                 where not b.arsip and not t.arsip and (r.status <> 'ada' or r.ada < r.jumlah)) q));
end $$;

revoke all on function public.cb_data(), public.cb_mulai(), public.cb_kirim(jsonb), public.cb_ringkas(date) from public, anon, authenticated;
grant execute on function public.cb_data(), public.cb_mulai(), public.cb_kirim(jsonb), public.cb_ringkas(date) to authenticated;

-- ---------- Foto (Supabase Storage, bucket PRIVAT) ----------
-- cek/<id akun>/<id cek>-<n>.jpg = foto cek (karyawan). patokan/<id tas>-<waktu>.jpg = foto patokan (pemilik).
-- Pemilik melihat semua lewat link bertanda tangan; karyawan hanya foto patokan (contoh susunan isi tas).
-- Tidak ada yang bisa mengganti atau menghapus foto.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cek-barang', 'cek-barang', false, 409600, '{image/jpeg}')
on conflict (id) do update set public = false, file_size_limit = 409600, allowed_mime_types = '{image/jpeg}';
drop policy if exists cb_unggah on storage.objects;
create policy cb_unggah on storage.objects for insert to authenticated with check (bucket_id = 'cek-barang' and (
  ((storage.foldername(name))[1] = 'cek' and (storage.foldername(name))[2] = auth.uid()::text and public.kk_is_staff())
  or ((storage.foldername(name))[1] = 'patokan' and public.kk_owner_mfa())));
drop policy if exists cb_lihat on storage.objects;
create policy cb_lihat on storage.objects for select to authenticated using (bucket_id = 'cek-barang' and (
  public.kk_owner_mfa() or ((storage.foldername(name))[1] = 'patokan' and public.kk_is_staff())));
