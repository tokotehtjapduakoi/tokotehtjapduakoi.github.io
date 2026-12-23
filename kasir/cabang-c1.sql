-- ===== Banyak cabang C1 (24 Des 2026): fondasi cabang, tanpa perubahan yang terlihat =====
-- Kontrak: RANCANGAN/koi/banyak-cabang/KONTRAK.md. Pembalik: kasir/batal-cabang-c1.sql.
-- Toko sekarang = cabang 1 (kode 'K', sama dengan awalan nota). HP terikat cabang; kru terdaftar per cabang.
-- Fungsi kru belum memakai cabang (mulai C2); selama cabang aktif hanya satu tidak ada yang berubah.
begin;

create table if not exists public.pos_cabang(
  id serial primary key,
  kode text not null unique check (kode ~ '^[A-Z0-9]{1,3}$'),
  nama text not null check (length(trim(nama)) between 1 and 60),
  nama_cetak text check (nama_cetak is null or length(nama_cetak) <= 80), -- tulisan tempat di cetakan booth/nota; kosong = nama
  alamat text check (alamat is null or length(alamat) <= 200),
  -- siap waralaba: pemilik/mitra cabang. Kosong = dikelola pusat (semua cabang sekarang). Belum ada yang mengisi (lapis mitra mati).
  mitra_id uuid references auth.users(id),
  lat numeric check (lat is null or lat between -90 and 90),
  lng numeric check (lng is null or lng between -180 and 180),
  radius_m int check (radius_m is null or radius_m between 10 and 5000),
  jam_buka int check (jam_buka is null or jam_buka between 0 and 23),
  jam_tutup int check (jam_tutup is null or jam_tutup between 0 and 23),
  libur boolean not null default false,
  aktif boolean not null default true,
  urut int not null default 0,
  dibuat timestamptz not null default now()
);
-- cabang 1 = toko sekarang; titik absen & jam buka disalin dari pengaturan toko
-- nama dari pemilik 25 Des: "Caravan Mahakam Lampion Garden"
insert into public.pos_cabang(id, kode, nama, nama_cetak, lat, lng, radius_m, jam_buka, jam_tutup)
select 1, 'K', 'Caravan', 'Caravan Mahakam Lampion Garden', s.site_lat, s.site_lng,
       case when s.site_radius between 10 and 5000 then s.site_radius end, s.open_from, s.open_to
  from (select 1) x left join public.pos_settings s on s.id = 1
on conflict (id) do nothing;
select setval(pg_get_serial_sequence('public.pos_cabang', 'id'), greatest((select max(id) from public.pos_cabang), 1));

alter table public.pos_devices add column if not exists cabang_id int not null default 1 references public.pos_cabang(id);
-- iPad booth tetap tabel sendiri (dipegang tamu, tidak boleh lolos sebagai HP kasir); fungsi booth_* ditulis chat iPadBooth.
alter table public.booth_devices add column if not exists cabang_id int not null default 1 references public.pos_cabang(id);

-- cabang_id kosong = semua cabang, sekarang dan nanti (kru keliling; pola Square dari riset 24 Des)
create table if not exists public.kk_staff_cabang(
  user_id uuid not null references public.kk_staff(user_id) on delete cascade,
  cabang_id int references public.pos_cabang(id)
);
create unique index if not exists kk_staff_cabang_unik on public.kk_staff_cabang(user_id, coalesce(cabang_id, 0));

alter table public.pos_cabang enable row level security;
alter table public.kk_staff_cabang enable row level security;
revoke all on table public.pos_cabang, public.kk_staff_cabang from public, anon, authenticated;
grant select, insert, update, delete on table public.pos_cabang, public.kk_staff_cabang to service_role;
revoke all on sequence public.pos_cabang_id_seq from public, anon, authenticated;
grant usage, select on sequence public.pos_cabang_id_seq to service_role;

-- Fungsi dalam: bolehkah akun ini bekerja di cabang itu? (tanpa perangkat; untuk policy berkas & r2-sign booth)
-- Pusat: semua cabang. Mitra cabang: cabangnya. Kru: cabang yang dicentang; tanpa centang hanya selama cabang aktif cuma satu.
create or replace function public.pos__cabang_boleh(p_user uuid, p_cabang int) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from kk_staff where user_id = p_user and role = 'pemilik')
      or exists(select 1 from pos_cabang where id = p_cabang and mitra_id = p_user)
      or (exists(select 1 from kk_staff where user_id = p_user)
          and (exists(select 1 from kk_staff_cabang where user_id = p_user and (cabang_id = p_cabang or cabang_id is null))
               or (not exists(select 1 from kk_staff_cabang where user_id = p_user)
                   and (select count(*) from pos_cabang where aktif) = 1)))
$$;
revoke execute on function public.pos__cabang_boleh(uuid, int) from public, anon, authenticated;

create or replace function public.pos_cabang_boleh(p_cabang int) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and public.pos__cabang_boleh(auth.uid(), p_cabang)
$$;
revoke execute on function public.pos_cabang_boleh(int) from public, anon;
grant execute on function public.pos_cabang_boleh(int) to authenticated;

-- Fungsi dalam: cabang HP ini untuk kru yang sedang masuk. Gagal = ditolak (fail closed).
-- Kru tanpa daftar cabang hanya boleh selama cabang aktif cuma satu.
create or replace function public.pos__cabang_saya(p_device text) returns int
language plpgsql stable security definer set search_path = public as $$
declare v_c int; v_aktif boolean;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  select d.cabang_id, c.aktif into v_c, v_aktif
    from pos_devices d join pos_cabang c on c.id = d.cabang_id
   where d.id = p_device and d.approved_at is not null and d.revoked_at is null;
  if v_c is null then raise exception 'Perangkat belum disetujui pemilik'; end if;
  if not v_aktif then raise exception 'Cabang HP ini sedang tutup'; end if;
  if pos__cabang_boleh(auth.uid(), v_c) then return v_c; end if;
  raise exception 'Kamu belum terdaftar di cabang ini. Minta pemilik mencentang cabangmu.';
end $$;
revoke execute on function public.pos__cabang_saya(text) from public, anon, authenticated;

create or replace function public.pos_cabang_saya(p_device text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_c int := pos__cabang_saya(p_device);
begin
  return (select jsonb_build_object('id', c.id, 'kode', c.kode, 'nama', c.nama,
            'banyak', (select count(*) from pos_cabang where aktif) > 1) from pos_cabang c where c.id = v_c);
end $$;
revoke execute on function public.pos_cabang_saya(text) from public, anon;
grant execute on function public.pos_cabang_saya(text) to authenticated;

-- Untuk beranda & Scan untuk Pesan: tanpa titik lokasi, perangkat, atau kru.
create or replace function public.pos_cabang_publik() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'kode', kode, 'nama', nama, 'nama_cetak', coalesce(nama_cetak, nama), 'alamat', alamat,
           'jam_buka', jam_buka, 'jam_tutup', jam_tutup, 'libur', libur) order by urut, id), '[]'::jsonb)
    from pos_cabang where aktif
$$;
revoke execute on function public.pos_cabang_publik() from public;
grant execute on function public.pos_cabang_publik() to anon, authenticated;

create or replace function public.pos_cabang_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return coalesce((select jsonb_agg(to_jsonb(c) || jsonb_build_object(
      'perangkat', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'label', d.label) order by d.label, d.id)
                               from pos_devices d where d.cabang_id = c.id and d.approved_at is not null and d.revoked_at is null), '[]'::jsonb),
      'staf', coalesce((select jsonb_agg(jsonb_build_object('user_id', s.user_id, 'name', st.name, 'semua', s.cabang_id is null) order by st.name)
                          from kk_staff_cabang s join kk_staff st on st.user_id = s.user_id
                         where s.cabang_id = c.id or s.cabang_id is null), '[]'::jsonb))
    order by c.urut, c.id) from pos_cabang c), '[]'::jsonb);
end $$;
revoke execute on function public.pos_cabang_list() from public, anon;
grant execute on function public.pos_cabang_list() to authenticated;

create or replace function public.pos_cabang_save(p jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare k text; v_id int; v_old pos_cabang; v_new pos_cabang;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'Isian kosong'; end if;
  for k in select jsonb_object_keys(p) loop
    if k not in ('id', 'nama', 'nama_cetak', 'kode', 'alamat', 'lat', 'lng', 'radius_m', 'jam_buka', 'jam_tutup', 'libur', 'aktif', 'urut') then
      raise exception 'Isian % tidak dikenal', k;
    end if;
  end loop;
  if p ? 'nama' and length(trim(coalesce(p->>'nama', ''))) not between 1 and 60 then raise exception 'Nama cabang wajib diisi (paling panjang 60 huruf)'; end if;
  if p ? 'kode' and coalesce(p->>'kode', '') !~ '^[A-Z0-9]{1,3}$' then raise exception 'Kode cabang 1 sampai 3 huruf besar atau angka'; end if;
  if p ? 'nama_cetak' and length(coalesce(p->>'nama_cetak', '')) > 80 then raise exception 'Nama cetak paling panjang 80 huruf'; end if;
  if p ? 'alamat' and length(coalesce(p->>'alamat', '')) > 200 then raise exception 'Alamat paling panjang 200 huruf'; end if;
  if p ? 'lat' and jsonb_typeof(p->'lat') not in ('number', 'null') or p ? 'lng' and jsonb_typeof(p->'lng') not in ('number', 'null')
     or coalesce((p->>'lat')::numeric, 0) not between -90 and 90 or coalesce((p->>'lng')::numeric, 0) not between -180 and 180 then
    raise exception 'Titik lokasi tidak valid';
  end if;
  if p ? 'radius_m' and jsonb_typeof(p->'radius_m') <> 'null'
     and (coalesce(p->>'radius_m', '') !~ '^[0-9]{1,4}$' or (p->>'radius_m')::int not between 10 and 5000) then
    raise exception 'Radius 10 sampai 5000 meter';
  end if;
  if (p ? 'jam_buka' and jsonb_typeof(p->'jam_buka') <> 'null' and coalesce(p->>'jam_buka', '') !~ '^([0-9]|1[0-9]|2[0-3])$')
     or (p ? 'jam_tutup' and jsonb_typeof(p->'jam_tutup') <> 'null' and coalesce(p->>'jam_tutup', '') !~ '^([0-9]|1[0-9]|2[0-3])$') then
    raise exception 'Jam 0 sampai 23';
  end if;
  if (p ? 'libur' and jsonb_typeof(p->'libur') <> 'boolean') or (p ? 'aktif' and jsonb_typeof(p->'aktif') <> 'boolean') then
    raise exception 'Isi ya atau tidak';
  end if;
  if p ? 'urut' and coalesce(p->>'urut', '') !~ '^[0-9]{1,4}$' then raise exception 'Urutan 0 sampai 9999'; end if;

  if p ? 'id' then
    select * into v_old from pos_cabang where id = (p->>'id')::int;
    if v_old.id is null then raise exception 'Cabang tidak ada'; end if;
    if p ? 'kode' and exists(select 1 from pos_cabang where kode = p->>'kode' and id <> v_old.id) then
      raise exception 'Kode % sudah dipakai cabang lain', p->>'kode';
    end if;
    if v_old.aktif and (p->>'aktif')::boolean is false and (select count(*) from pos_cabang where aktif) = 1 then
      raise exception 'Cabang aktif terakhir tidak bisa dimatikan';
    end if;
    update pos_cabang set
      nama = case when p ? 'nama' then trim(p->>'nama') else nama end,
      kode = case when p ? 'kode' then p->>'kode' else kode end,
      nama_cetak = case when p ? 'nama_cetak' then nullif(trim(p->>'nama_cetak'), '') else nama_cetak end,
      alamat = case when p ? 'alamat' then nullif(trim(p->>'alamat'), '') else alamat end,
      lat = case when p ? 'lat' then (p->>'lat')::numeric else lat end,
      lng = case when p ? 'lng' then (p->>'lng')::numeric else lng end,
      radius_m = case when p ? 'radius_m' then (p->>'radius_m')::int else radius_m end,
      jam_buka = case when p ? 'jam_buka' then (p->>'jam_buka')::int else jam_buka end,
      jam_tutup = case when p ? 'jam_tutup' then (p->>'jam_tutup')::int else jam_tutup end,
      libur = coalesce((p->>'libur')::boolean, libur),
      aktif = coalesce((p->>'aktif')::boolean, aktif),
      urut = coalesce((p->>'urut')::int, urut)
     where id = v_old.id returning * into v_new;
    v_id := v_old.id;
  else
    if not p ? 'nama' then raise exception 'Nama cabang wajib diisi (paling panjang 60 huruf)'; end if;
    if not p ? 'kode' then raise exception 'Kode cabang 1 sampai 3 huruf besar atau angka'; end if;
    if exists(select 1 from pos_cabang where kode = p->>'kode') then raise exception 'Kode % sudah dipakai cabang lain', p->>'kode'; end if;
    -- cabang baru bawaannya MATI: nyalakan setelah HP & kru siap (KONTRAK.md, cara menambah cabang)
    insert into pos_cabang(nama, nama_cetak, kode, alamat, lat, lng, radius_m, jam_buka, jam_tutup, libur, aktif, urut)
    values (trim(p->>'nama'), nullif(trim(p->>'nama_cetak'), ''), p->>'kode', nullif(trim(p->>'alamat'), ''), (p->>'lat')::numeric, (p->>'lng')::numeric,
            (p->>'radius_m')::int, (p->>'jam_buka')::int, (p->>'jam_tutup')::int, coalesce((p->>'libur')::boolean, false),
            coalesce((p->>'aktif')::boolean, false), coalesce((p->>'urut')::int, 0))
    returning * into v_new;
    v_id := v_new.id;
  end if;
  perform pos__audit('pos_cabang', v_id::text, 'simpan', to_jsonb(v_old), to_jsonb(v_new));
  return v_id;
end $$;
revoke execute on function public.pos_cabang_save(jsonb) from public, anon;
grant execute on function public.pos_cabang_save(jsonb) to authenticated;

create or replace function public.pos_device_cabang_set(p_device text, p_cabang int) returns void
language plpgsql security definer set search_path = public as $$
declare v_old int;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if not exists(select 1 from pos_cabang where id = p_cabang) then raise exception 'Cabang tidak ada'; end if;
  select cabang_id into v_old from pos_devices where id = p_device;
  if v_old is null then raise exception 'Perangkat tidak ada'; end if;
  update pos_devices set cabang_id = p_cabang where id = p_device;
  perform pos__audit('pos_devices', p_device, 'cabang', jsonb_build_object('cabang_id', v_old), jsonb_build_object('cabang_id', p_cabang));
end $$;
revoke execute on function public.pos_device_cabang_set(text, int) from public, anon;
grant execute on function public.pos_device_cabang_set(text, int) to authenticated;

create or replace function public.pos_staff_cabang_set(p_user uuid, p_cabang int[], p_semua boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare v_old jsonb;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if not exists(select 1 from kk_staff where user_id = p_user) then raise exception 'Akun ini bukan staf'; end if;
  if exists(select 1 from unnest(coalesce(p_cabang, '{}')) c where c is null or not exists(select 1 from pos_cabang where id = c)) then
    raise exception 'Cabang tidak ada';
  end if;
  select coalesce(jsonb_agg(cabang_id order by cabang_id), '[]'::jsonb) into v_old from kk_staff_cabang where user_id = p_user;
  delete from kk_staff_cabang where user_id = p_user;
  if coalesce(p_semua, false) then
    insert into kk_staff_cabang(user_id, cabang_id) values (p_user, null);
  else
    insert into kk_staff_cabang(user_id, cabang_id) select distinct p_user, c from unnest(coalesce(p_cabang, '{}')) c;
  end if;
  perform pos__audit('kk_staff_cabang', p_user::text, 'cabang', jsonb_build_object('cabang', v_old),
                     jsonb_build_object('cabang', to_jsonb(coalesce(p_cabang, '{}')), 'semua', coalesce(p_semua, false)));
end $$;
revoke execute on function public.pos_staff_cabang_set(uuid, int[], boolean) from public, anon;
grant execute on function public.pos_staff_cabang_set(uuid, int[], boolean) to authenticated;

commit;
