-- iPadBooth · Cetakan Hidup (22 Des 2026): video gerak (Motion Memory) disimpan lebih lama dari foto,
-- supaya QR di cetakan tetap bisa memutar videonya walau foto sudah dihapus (foto tetap 4 hari).
-- Hanya kenangan di Cloudflare R2 (photo_sig = 'r2'); kenangan lama di Supabase Storage tidak berubah.
-- Jalankan SETELAH setup.sql, hapus-otomatis.sql, r2.sql. Aman diulang. Batal: booth/cetakan-hidup-batal.sql.
begin;

alter table public.booth_settings add column if not exists motion_retention_days int not null default 90
  check (motion_retention_days between 1 and 365);
alter table public.booth_memories add column if not exists motion_expires_at timestamptz;

-- Diisi saat kenangan dibuat (tanpa mengubah booth_finish). Tidak pernah lebih pendek dari masa simpan foto.
create or replace function public.booth__isi_masa_video() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.motion_path is not null and new.photo_sig = 'r2' and new.motion_expires_at is null then
    new.motion_expires_at := greatest(new.expires_at,
      now() + make_interval(days => coalesce((select motion_retention_days from booth_settings where id = 1), 90)));
  end if;
  return new;
end $$;
drop trigger if exists booth_memories_masa_video on public.booth_memories;
create trigger booth_memories_masa_video before insert on public.booth_memories
  for each row execute function public.booth__isi_masa_video();

-- Berakhirnya kenangan = yang paling akhir dari foto dan video.
create or replace function public.booth__akhir(m public.booth_memories) returns timestamptz
language sql immutable as $$ select greatest(m.expires_at, coalesce(m.motion_expires_at, m.expires_at)) $$;

-- Halaman QR (sama dengan setup.sql, ditambah photo_expired dan motion_expires_at).
create or replace function public.booth_memory(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m booth_memories;
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{32}$' then return jsonb_build_object('status', 'not_found'); end if;
  select * into m from booth_memories where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if m.id is null then return jsonb_build_object('status', 'not_found'); end if;
  if m.revoked_at is not null or m.purged_at is not null then return jsonb_build_object('status', 'revoked'); end if;
  if booth__akhir(m) <= now() then return jsonb_build_object('status', 'expired'); end if;
  update booth_memories set views = least(views + 1, 2000000000), last_view_at = now() where id = m.id;
  -- Tidak ada data pribadi: hanya berkas, tema, layout, waktu.
  return jsonb_build_object('status', 'ok', 'photo_path', m.photo_path, 'photo_sig', m.photo_sig,
    'motion_path', m.motion_path, 'motion_sig', m.motion_sig, 'mirror', m.mirror, 'theme_name', m.theme_name, 'layout', m.layout,
    'created_at', m.created_at, 'expires_at', m.expires_at,
    'photo_expired', m.expires_at <= now(), 'motion_expires_at', m.motion_expires_at,
    -- verifikasi kartu asli (data undian server, tanpa data pribadi)
    'card', (select s.extra->'card' from booth_sessions s where s.id = m.session_id));
end $$;

-- r2-sign: masih menandatangani selama video hidup (foto yang sudah dihapus hanya memberi 404; halaman menyembunyikannya).
create or replace function public.booth__r2_kenangan(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('photo_path', m.photo_path, 'motion_path', m.motion_path)
    from booth_memories m
   where coalesce(p_token, '') ~ '^[0-9a-f]{32}$'
     and m.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
     and m.photo_sig = 'r2' and m.revoked_at is null and m.purged_at is null and booth__akhir(m) > now()
$$;

-- Berkas yang masih dipakai: foto sampai expires_at, video sampai motion_expires_at.
create or replace function public.booth__r2_hidup() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x.p), '[]'::jsonb) from (
    select m.photo_path p from booth_memories m
     where m.photo_sig = 'r2' and m.revoked_at is null and m.purged_at is null and m.expires_at > now()
    union all
    select m.motion_path from booth_memories m
     where m.photo_sig = 'r2' and m.motion_path is not null and m.revoked_at is null and m.purged_at is null
       and coalesce(m.motion_expires_at, m.expires_at) > now()) x
$$;

create or replace function public.booth__r2_tandai() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update booth_memories m set purged_at = now()
   where m.photo_sig = 'r2' and m.purged_at is null and (booth__akhir(m) <= now() or m.revoked_at is not null);
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.booth__isi_masa_video(), public.booth__akhir(public.booth_memories) from public, anon, authenticated;
revoke all on function public.booth__r2_kenangan(text), public.booth__r2_hidup(), public.booth__r2_tandai() from public, anon, authenticated;
grant execute on function public.booth__r2_kenangan(text), public.booth__r2_hidup(), public.booth__r2_tandai() to service_role;
grant execute on function public.booth_memory(text) to anon, authenticated;
commit;
