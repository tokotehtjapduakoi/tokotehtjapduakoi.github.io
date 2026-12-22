-- Batalkan booth/cetakan-hidup.sql: fungsi kembali persis seperti setup.sql dan r2.sql, pemicu dan kolom dibuang.
-- Video yang belum lewat 4 hari tetap aman; yang sudah lewat masa simpan foto ikut terhapus pada pembersihan berikutnya.
begin;
drop trigger if exists booth_memories_masa_video on public.booth_memories;
create or replace function public.booth_memory(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m booth_memories;
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{32}$' then return jsonb_build_object('status', 'not_found'); end if;
  select * into m from booth_memories where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if m.id is null then return jsonb_build_object('status', 'not_found'); end if;
  if m.revoked_at is not null or m.purged_at is not null then return jsonb_build_object('status', 'revoked'); end if;
  if m.expires_at <= now() then return jsonb_build_object('status', 'expired'); end if;
  update booth_memories set views = least(views + 1, 2000000000), last_view_at = now() where id = m.id;
  -- Tidak ada data pribadi: hanya berkas, tema, layout, waktu.
  return jsonb_build_object('status', 'ok', 'photo_path', m.photo_path, 'photo_sig', m.photo_sig,
    'motion_path', m.motion_path, 'motion_sig', m.motion_sig, 'mirror', m.mirror, 'theme_name', m.theme_name, 'layout', m.layout,
    'created_at', m.created_at, 'expires_at', m.expires_at,
    -- verifikasi kartu asli (data undian server, tanpa data pribadi)
    'card', (select s.extra->'card' from booth_sessions s where s.id = m.session_id));
end $$;

create or replace function public.booth__r2_kenangan(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('photo_path', m.photo_path, 'motion_path', m.motion_path)
    from booth_memories m
   where coalesce(p_token, '') ~ '^[0-9a-f]{32}$'
     and m.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
     and m.photo_sig = 'r2' and m.revoked_at is null and m.purged_at is null and m.expires_at > now()
$$;

create or replace function public.booth__r2_hidup() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x.p), '[]'::jsonb) from (
    select m.photo_path p from booth_memories m
     where m.photo_sig = 'r2' and m.revoked_at is null and m.purged_at is null and m.expires_at > now()
    union all
    select m.motion_path from booth_memories m
     where m.photo_sig = 'r2' and m.motion_path is not null and m.revoked_at is null and m.purged_at is null and m.expires_at > now()) x
$$;

create or replace function public.booth__r2_tandai() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update booth_memories set purged_at = now()
   where photo_sig = 'r2' and purged_at is null and (expires_at <= now() or revoked_at is not null);
  get diagnostics n = row_count;
  return n;
end $$;
drop function if exists public.booth__isi_masa_video();
drop function if exists public.booth__akhir(public.booth_memories);
alter table public.booth_memories drop column if exists motion_expires_at;
alter table public.booth_settings drop column if exists motion_retention_days;
revoke all on function public.booth__r2_kenangan(text), public.booth__r2_hidup(), public.booth__r2_tandai() from public, anon, authenticated;
grant execute on function public.booth__r2_kenangan(text), public.booth__r2_hidup(), public.booth__r2_tandai() to service_role;
grant execute on function public.booth_memory(text) to anon, authenticated;
commit;
