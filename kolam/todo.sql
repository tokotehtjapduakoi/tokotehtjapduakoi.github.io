-- =====================================================================
-- Todo & Ide: catatan pribadi pemilik di Admin Kolam. Pratinjau 27 Des 2026.
-- Hanya akun berperan pemilik dengan sesi kuat (kode, atau Google yang tercatat). Kru, admin, dan pelanggan ditolak di server.
-- Membuang = disembunyikan, bisa dikembalikan. Jalankan sesudah admin-google.sql. Aman diulang. Batal: kolam/batal-todo.sql
-- =====================================================================
create table if not exists public.kk_todo(
  id bigint generated always as identity primary key,
  jenis text not null check (jenis in ('giliran','todo','ide')),
  teks text not null check (length(teks) between 1 and 500),
  asal text not null default '' check (length(asal) <= 120),
  urutan int not null default 0,
  dibuat timestamptz not null default now(),
  selesai timestamptz,
  dibuang timestamptz
);
-- ketukan dobel atau titipan yang diulang tidak membuat baris kembar
create unique index if not exists kk_todo_tidak_kembar on public.kk_todo(jenis, lower(teks)) where selesai is null and dibuang is null;
alter table public.kk_todo enable row level security;
revoke all on table public.kk_todo from public, anon, authenticated, service_role;

-- Sengaja tidak memakai kk_owner_mfa(): fungsi itu juga meloloskan admin untuk modul yang dicentang.
create or replace function public.kk__todo_jaga() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from kk_staff where user_id = auth.uid() and role = 'pemilik') or not kk__kuat() then
    raise exception 'Khusus pemilik';
  end if;
end $$;

-- Menambah satu baris. Tidak bisa dipanggil dari website; dipakai kk_todo_simpan dan jalur titipan lewat koneksi database.
create or replace function public.kk__todo_titip(p_jenis text, p_teks text, p_asal text default '') returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint; v_teks text := regexp_replace(coalesce(p_teks, ''), '^\s+|\s+$', '', 'g');
begin
  if p_jenis is null or p_jenis not in ('giliran','todo','ide') then raise exception 'Pilih jenis catatan'; end if;
  if length(v_teks) not between 1 and 500 then raise exception 'Isi catatan 1 sampai 500 huruf'; end if;
  insert into kk_todo(jenis, teks, asal, urutan)
  values (p_jenis, v_teks, left(btrim(coalesce(p_asal, '')), 120), (select coalesce(max(urutan), 0) + 1 from kk_todo where jenis = p_jenis))
  on conflict (jenis, lower(teks)) where selesai is null and dibuang is null do nothing returning id into v_id;
  return coalesce(v_id, (select id from kk_todo where jenis = p_jenis and lower(teks) = lower(v_teks) and selesai is null and dibuang is null));
end $$;

-- p_dibuang true = isi tempat sampah.
create or replace function public.kk_todo_daftar(p_dibuang boolean default false) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform kk__todo_jaga();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'jenis', jenis, 'teks', teks, 'asal', asal, 'dibuat', dibuat, 'selesai', selesai, 'dibuang', dibuang)
    order by dibuang desc nulls last, selesai desc nulls first, urutan, id), '[]'::jsonb)
    from kk_todo where (dibuang is not null) = coalesce(p_dibuang, false));
end $$;

-- p_id kosong = catatan baru.
create or replace function public.kk_todo_simpan(p_id bigint, p_jenis text, p_teks text) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_teks text := regexp_replace(coalesce(p_teks, ''), '^\s+|\s+$', '', 'g');
begin
  perform kk__todo_jaga();
  if p_id is null then return kk__todo_titip(p_jenis, p_teks); end if;
  if p_jenis is null or p_jenis not in ('giliran','todo','ide') then raise exception 'Pilih jenis catatan'; end if;
  if length(v_teks) not between 1 and 500 then raise exception 'Isi catatan 1 sampai 500 huruf'; end if;
  update kk_todo set jenis = p_jenis, teks = v_teks where id = p_id and dibuang is null;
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
   where id = p_id;
  if not found then raise exception 'Catatan tidak ada'; end if;
exception when unique_violation then raise exception 'Catatan yang sama sudah ada';
end $$;

-- Urutan baru dari atas ke bawah; id yang tidak disebut tidak berubah.
create or replace function public.kk_todo_urut(p_id bigint[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform kk__todo_jaga();
  update kk_todo t set urutan = x.n from unnest(p_id) with ordinality x(id, n) where t.id = x.id;
end $$;

revoke execute on function public.kk__todo_jaga(), public.kk__todo_titip(text, text, text) from public, anon, authenticated, service_role;
revoke execute on function public.kk_todo_daftar(boolean), public.kk_todo_simpan(bigint, text, text),
  public.kk_todo_tandai(bigint, text), public.kk_todo_urut(bigint[]) from public, anon, service_role;
grant execute on function public.kk_todo_daftar(boolean), public.kk_todo_simpan(bigint, text, text),
  public.kk_todo_tandai(bigint, text), public.kk_todo_urut(bigint[]) to authenticated;
