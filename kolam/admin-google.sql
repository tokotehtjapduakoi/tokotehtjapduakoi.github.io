-- Admin Koi lewat Google: pemilik membuka pekerjaan harian tanpa kode Authenticator.
-- Jalankan sesudah semua berkas kolam/, kasir/, booth/. Aman diulang. Batalkan: batal-admin-google.sql.
-- Sandi + kode tetap berlaku persis seperti sebelumnya. Kru dan admin tidak berubah.
begin;
set local lock_timeout = '5s';

-- Akun Google yang dikunci untuk tiap pemilik. google_sub kosong = baru dikeluarkan, harus dikunci lagi dengan kode.
create table if not exists public.kk_pemilik_google(
  user_id uuid primary key references auth.users(id) on delete cascade,
  google_sub text);
-- Sesi Google yang dibuka khusus untuk Admin. Sesi Kolam (pelanggan) milik orang yang sama tidak ikut.
create table if not exists public.kk_sesi_pemilik(
  session_id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  dibuat timestamptz not null default now(),
  habis timestamptz not null default now() + interval '30 days');
alter table public.kk_pemilik_google enable row level security;
alter table public.kk_sesi_pemilik enable row level security;
revoke all on public.kk_pemilik_google, public.kk_sesi_pemilik from public, anon, authenticated;

insert into public.kk_pemilik_google(user_id, google_sub)
  select s.user_id, min(i.provider_id) from public.kk_staff s join auth.identities i on i.user_id = s.user_id and i.provider = 'google'
   where s.role = 'pemilik' group by s.user_id having count(*) = 1
  on conflict do nothing;

-- Sesi kuat: sandi + kode (aal2), atau sesi Google pemilik yang tercatat dan masih hidup.
create or replace function public.kk__kuat() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(auth.jwt()->>'aal', '') = 'aal2' or exists (
    select 1 from kk_sesi_pemilik p
      join auth.sessions a on a.id = p.session_id and a.user_id = p.user_id
      join kk_staff s on s.user_id = p.user_id and s.role = 'pemilik'
     where p.session_id::text = auth.jwt()->>'session_id' and p.user_id = auth.uid() and p.habis > now())
$$;

create or replace function public.kk_owner_mfa() returns boolean
language sql stable security definer set search_path = public as $$ select public.kk_is_owner() and public.kk__kuat() $$;

create or replace function public.kk__pemilik_mfa() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from kk_staff where user_id = auth.uid() and role = 'pemilik') and public.kk__kuat()
$$;

-- Tindakan yang membuka pintu baru (staf, hak keuangan, cadangan, tujuan pembayaran) atau menghapus permanen: sesi Google saja tidak cukup.
create or replace function public.kk__kode() returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then return false; end if;
  if coalesce(auth.jwt()->>'aal', '') <> 'aal2' then
    raise exception 'Butuh kode Authenticator. Buka Admin Koi, Beranda, bagian Keamanan akun.';
  end if;
  return true;
end $$;

-- Dipanggil Admin tepat sesudah kembali dari Google. ok | bukan (bukan pemilik) | ulang (bukan sesi Google baru / akun Google lain) | kode (kunci dulu dengan kode)
create or replace function public.kk_sesi_catat() returns text
language plpgsql security definer set search_path = public as $$
declare v_sub text; v_n int; v_kunci text; v_sesi uuid; t numeric := extract(epoch from now());
begin
  if not exists (select 1 from kk_staff where user_id = auth.uid() and role = 'pemilik') then return 'bukan'; end if;
  select id into v_sesi from auth.sessions where id::text = auth.jwt()->>'session_id' and user_id = auth.uid();
  if v_sesi is null or not exists (select 1 from jsonb_array_elements(coalesce(auth.jwt()->'amr', '[]'::jsonb)) a
       where a->>'method' = 'oauth' and (a->>'timestamp')::numeric between t - 300 and t + 60) then return 'ulang'; end if;
  select count(*), min(provider_id) into v_n, v_sub from auth.identities where user_id = auth.uid() and provider = 'google';
  if v_n <> 1 then return 'ulang'; end if;
  select google_sub into v_kunci from kk_pemilik_google where user_id = auth.uid();
  if v_kunci is null then
    if coalesce(auth.jwt()->>'aal', '') <> 'aal2' then return 'kode'; end if;
    insert into kk_pemilik_google(user_id, google_sub) values (auth.uid(), v_sub)
      on conflict (user_id) do update set google_sub = excluded.google_sub;
  elsif v_kunci <> v_sub then return 'ulang'; end if;
  delete from kk_sesi_pemilik p where p.habis < now() or not exists (select 1 from auth.sessions a where a.id = p.session_id);
  insert into kk_sesi_pemilik(session_id, user_id) values (v_sesi, auth.uid()) on conflict do nothing;
  return 'ok';
end $$;

create or replace function public.kk_keamanan_pemilik() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;
  return (select jsonb_agg(jsonb_build_object('user_id', s.user_id, 'nama', s.name, 'saya', s.user_id = auth.uid(),
      'google', g.google_sub is not null,
      'sesi', (select count(*) from auth.sessions a where a.user_id = s.user_id),
      'terakhir', (select max(a.created_at) from auth.sessions a where a.user_id = s.user_id)) order by s.user_id <> auth.uid(), s.name)
    from kk_staff s left join kk_pemilik_google g on g.user_id = s.user_id where s.role = 'pemilik');
end $$;

-- Darurat (HP hilang, Google dibobol): semua perangkat pemilik itu keluar dan Google-nya harus dikunci lagi dengan kode.
create or replace function public.kk_pemilik_keluarkan(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk__pemilik_mfa() or not kk__kode() then raise exception 'Khusus pemilik'; end if;
  if not exists (select 1 from kk_staff where user_id = p_user and role = 'pemilik') then raise exception 'Bukan pemilik'; end if;
  insert into kk_pemilik_google(user_id) values (p_user) on conflict (user_id) do update set google_sub = null;
  delete from kk_sesi_pemilik where user_id = p_user;
  delete from auth.sessions where user_id = p_user;
  perform pos__audit('kk_staff', p_user::text, 'keluarkan', null, null);
end $$;

revoke execute on function public.kk__kuat(), public.kk__kode(), public.kk__pemilik_mfa(), public.kk_sesi_catat(),
  public.kk_keamanan_pemilik(), public.kk_pemilik_keluarkan(uuid) from public, anon, authenticated;
grant execute on function public.kk_sesi_catat(), public.kk_keamanan_pemilik(), public.kk_pemilik_keluarkan(uuid) to authenticated;

-- Fungsi panjang ditambal di tempat (isi lainnya tidak disalin supaya tidak menimpa versi yang lebih baru). Pola harus ketemu tepat sekali.
do $$
declare r record; d text; n int; f regprocedure;
begin
  for r in select * from (values
    ('kk_admin_summary', $a$'mfa', coalesce(auth.jwt()->>'aal', '') = 'aal2'$a$, $a$'mfa', kk__kuat(), 'kode', coalesce(auth.jwt()->>'aal', '') = 'aal2'$a$),
    ('kk_peran_saya', $a$'mfa', coalesce(auth.jwt()->>'aal', '') = 'aal2'$a$, $a$'mfa', kk__kuat()$a$),
    ('pos_me', $a$'mfa', coalesce(auth.jwt()->>'aal', '') = 'aal2'$a$, $a$'mfa', kk__kuat()$a$),
    ('kk_peran_log', $a$coalesce(auth.jwt()->>'aal', '') = 'aal2'$a$, 'kk__kuat()'),
    ('kk_set_peran', $a$coalesce(auth.jwt()->>'aal', '') <> 'aal2'$a$, 'not kk__kode()'),
    ('kk_set_jabatan', $a$coalesce(auth.jwt()->>'aal', '') <> 'aal2'$a$, 'not kk__kode()'),
    ('kk_set_staff', 'kk_owner_mfa()', 'kk__kode()'),
    ('pos_staff_invite_create', 'kk_owner_mfa()', 'kk__kode()'),
    ('pos_staff_remove', 'kk_owner_mfa()', 'kk__kode()'),
    ('booth_settings_save', 'kk_owner_mfa()', 'kk__kode()'),
    ('pos_staff_cabang_set', 'kk_owner_mfa()', 'kk__kode()'),
    ('pos_uji_hapus', 'kk_owner_mfa()', 'kk__kode()'),
    ('keu_hak_set', 'perform keu__pemilik();', 'perform keu__pemilik(); perform kk__kode();'),
    ('pos_backup', 'perform pos__stock_actor();', $a$if pos__stock_actor() = 'app' and not kk__kode() then return null; end if;$a$)) v(nama, dari, ke)
  loop
    select p.oid::regprocedure into strict f from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.nama;
    d := pg_get_functiondef(f);
    n := (length(d) - length(replace(d, r.dari, ''))) / length(r.dari);
    if position(r.ke in d) > 0 then continue; end if;   -- sudah ditambal
    if n <> 1 then raise exception 'admin-google: % berbeda dari yang diuji (% kali), tidak ada yang diubah', r.nama, n; end if;
    execute replace(d, r.dari, r.ke);
  end loop;
end $$;
commit;
