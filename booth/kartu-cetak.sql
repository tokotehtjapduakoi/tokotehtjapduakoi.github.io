-- Cetakan gagal (pemilik 29 Des 2026: "betul gas"): karyawan mencetak ulang GRATIS SEKALI per foto; printer mati = kartu, kode sekali pakai
-- untuk mencetak foto yang sama di lain hari. Masa berlaku (kartu_hari, bawaan 7) dan sakelar "kartu" diatur di Pemilik Booth, Sakelar.
-- Pasang SETELAH sakelar.sql, SEBELUM kasir.js versi barunya naik. Aman diulang. Batal: kartu-cetak-batal.sql
begin;
create table if not exists public.booth_cetak_ulang (
  memory_id uuid primary key references public.booth_memories(id) on delete cascade, at timestamptz default now(), by uuid, gagal int not null default 0); -- at kosong = belum berhasil; gagal = berapa kali printer gagal
create table if not exists public.booth_kartu_cetak (
  memory_id uuid primary key references public.booth_memories(id) on delete cascade, code text not null unique,
  created_at timestamptz not null default now(), created_by uuid, expires_at timestamptz not null, used_at timestamptz, used_by uuid, gagal int not null default 0);
alter table public.booth_cetak_ulang enable row level security; alter table public.booth_kartu_cetak enable row level security;
revoke all on public.booth_cetak_ulang, public.booth_kartu_cetak from public, anon, authenticated; -- hanya lewat fungsi di bawah

-- Foto yang boleh dibaca kru: 24 jam terakhir, atau foto yang kartunya baru saja dipakai.
create or replace function public.booth__cetak_ok(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.kk_is_staff() and exists (select 1 from booth_memories m where m.photo_path = p_name
    and m.revoked_at is null and m.purged_at is null and (m.created_at > now() - interval '24 hours'
      or exists (select 1 from booth_kartu_cetak k where k.memory_id = m.id and k.used_by = auth.uid() and k.used_at > now() - interval '15 minutes'))), false)
$$;

create or replace function public.booth__foto_kemarin(p_id uuid) returns booth_memories
language plpgsql stable security definer set search_path = public as $$
declare m booth_memories;
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  select * into m from booth_memories where id = p_id and created_at > now() - interval '24 hours' and revoked_at is null and purged_at is null;
  if m.id is null then raise exception 'Foto ini tidak ada di daftar 24 jam terakhir'; end if;
  return m;
end $$;

create or replace function public.booth_cetak_ulang_mulai(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform booth__foto_kemarin(p_id); perform 1 from booth_memories where id = p_id for update; -- cetak ulang dan kartu bersamaan: satu yang menang
  if exists (select 1 from booth_kartu_cetak where memory_id = p_id) then raise exception 'Foto ini sudah punya kartu cetak. Pakai kartunya.'; end if;
  if exists (select 1 from booth_cetak_ulang where memory_id = p_id and at is null and gagal >= 3) then raise exception 'Cetak ulang foto ini sudah gagal 3 kali. Cek printernya, lalu buatkan kartu.'; end if;
  insert into booth_cetak_ulang as u (memory_id, by) values (p_id, auth.uid()) on conflict (memory_id) do update set at = now(), by = auth.uid() where u.at is null;
  if not found then raise exception 'Foto ini sudah dicetak ulang gratis. Untuk cetak lagi, panggil pemilik.'; end if;
  perform pos__audit('booth_memories', p_id::text, 'cetak ulang', null, null);
end $$;

-- Printer gagal di tengah: jatahnya dikembalikan, hanya oleh yang memulai dan hanya sebentar.
create or replace function public.booth_cetak_ulang_batal(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  update booth_cetak_ulang set at = null, gagal = gagal + 1 where memory_id = p_id and by = auth.uid() and at > now() - interval '10 minutes';
  if found then perform pos__audit('booth_memories', p_id::text, 'cetak ulang gagal', null, null); end if;
end $$;

create or replace function public.booth_kartu_buat(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k booth_kartu_cetak; v_hari int := coalesce((select (saklar->>'kartu_hari')::int from booth_settings where id = 1), 7);
begin
  perform booth__foto_kemarin(p_id); perform 1 from booth_memories where id = p_id for update;
  if exists (select 1 from booth_cetak_ulang where memory_id = p_id and at is not null) then raise exception 'Foto ini sudah dicetak ulang gratis. Untuk cetak lagi, panggil pemilik.'; end if;
  if not booth__saklar('kartu') then raise exception 'Kartu cetak sedang dimatikan pemilik'; end if;
  insert into booth_kartu_cetak(memory_id, code, created_by, expires_at) values (p_id, booth__ticket_code(), auth.uid(), now() + make_interval(days => v_hari))
    on conflict (memory_id) do nothing returning * into k;
  if k.memory_id is not null then
    update booth_memories set expires_at = greatest(expires_at, k.expires_at) where id = p_id; -- fotonya harus masih ada saat kartunya dipakai
    perform pos__audit('booth_kartu_cetak', p_id::text, 'buat', null, to_jsonb(k));
  else select * into k from booth_kartu_cetak where memory_id = p_id; end if;
  if k.used_at is not null then raise exception 'Kartu untuk foto ini sudah dipakai'; end if;
  return jsonb_build_object('code', k.code, 'expires_at', k.expires_at);
end $$;

create or replace function public.booth_kartu_pakai(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k booth_kartu_cetak; m booth_memories;
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  select * into k from booth_kartu_cetak where code = upper(trim(coalesce(p_code, ''))) for update; -- dua kasir bersamaan: yang kedua menunggu, lalu ditolak
  if k.memory_id is null then raise exception 'Kode kartu tidak ada'; end if;
  if k.used_at is not null then raise exception 'Kartu ini sudah dipakai'; end if;
  if k.gagal >= 3 then raise exception 'Kartu ini sudah gagal dicetak 3 kali. Panggil pemilik, fotonya bisa dicetak dari Pemilik Booth.'; end if;
  if k.expires_at <= now() then raise exception 'Kartu ini sudah lewat masanya'; end if;
  select * into m from booth_memories where id = k.memory_id and revoked_at is null and purged_at is null;
  if m.id is null then raise exception 'Foto untuk kartu ini sudah dihapus'; end if;
  update booth_kartu_cetak set used_at = now(), used_by = auth.uid() where memory_id = k.memory_id;
  perform pos__audit('booth_kartu_cetak', m.id::text, 'pakai', null, null);
  return jsonb_build_object('id', m.id, 'layout', m.layout, 'photo_path', m.photo_path);
end $$;

create or replace function public.booth_kartu_batal(p_code text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  update booth_kartu_cetak set used_at = null, used_by = null, gagal = gagal + 1 where code = upper(trim(coalesce(p_code, ''))) and used_by = auth.uid() and used_at > now() - interval '10 minutes';
  if found then perform pos__audit('booth_kartu_cetak', p_code, 'batal pakai', null, null); end if;
end $$;

-- Jumlah cetak gratis 30 hari terakhir, untuk pemilik.
create or replace function public.booth_cetak_gratis() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return jsonb_build_object('ulang', (select count(*) from booth_cetak_ulang where at > now() - interval '30 days'),
    'gagal', (select coalesce(sum(u.gagal), 0) from booth_cetak_ulang u join booth_memories m on m.id = u.memory_id where m.created_at > now() - interval '30 days')
      + (select coalesce(sum(gagal), 0) from booth_kartu_cetak where created_at > now() - interval '30 days'),
    'kartu', (select count(*) from booth_kartu_cetak where created_at > now() - interval '30 days'), 'terpakai', (select count(*) from booth_kartu_cetak where used_at > now() - interval '30 days'));
end $$;

create or replace function public.booth_print_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'created_at', m.created_at, 'layout', m.layout,
      'theme_name', m.theme_name, 'photo_path', m.photo_path, 'ulang', u.at is not null, 'kartu', k.code, 'kartu_dipakai', k.used_at is not null) order by m.created_at desc)
    from (select * from booth_memories where created_at > now() - interval '24 hours' and revoked_at is null and purged_at is null
           order by created_at desc limit 30) m left join booth_cetak_ulang u on u.memory_id = m.id left join booth_kartu_cetak k on k.memory_id = m.id), '[]'::jsonb);
end $$;
revoke all on function public.booth__foto_kemarin(uuid), public.booth_cetak_ulang_mulai(uuid), public.booth_cetak_ulang_batal(uuid), public.booth_kartu_buat(uuid), public.booth_kartu_pakai(text), public.booth_kartu_batal(text), public.booth_cetak_gratis() from public, anon, authenticated;
grant execute on function public.booth_cetak_ulang_mulai(uuid), public.booth_cetak_ulang_batal(uuid), public.booth_kartu_buat(uuid), public.booth_kartu_pakai(text), public.booth_kartu_batal(text), public.booth_cetak_gratis() to authenticated;
notify pgrst, 'reload schema';
commit;
