-- iPadBooth toko: foto & video baru disimpan di Cloudflare R2 (folder koi-booth/ di bucket media bersama),
-- bukan di Supabase Storage (keputusan pemilik 9 Des 2026, dikerjakan 11 Des 2026).
-- Jalankan SETELAH booth/setup.sql, booth/cetak-foto.sql, booth/tv.sql, booth/hapus-otomatis.sql. Aman diulang.
--
-- Cara kerja:
-- * iPad minta URL unggah ke Edge Function r2-sign (mode koi). Fungsi itu bertanya ke booth__r2_unggah_ok
--   dengan token login kru, jadi aturannya sama dengan policy Storage lama (staf, folder sendiri, sesi terbuka < 2 jam).
-- * Kenangan R2 ditandai photo_sig = 'r2' (tidak ada tanda tangan Supabase). Kenangan lama tetap di Storage sampai habis.
-- * Halaman QR, TV, pemilik, dan kasir minta URL lihat sementara ke r2-sign; izinnya dari fungsi di bawah.
-- * booth-bersih (tiap jam) menghapus berkas R2 yang tidak lagi dipakai kenangan aktif, lalu menandai purged.
--
-- Membatalkan: iPad otomatis kembali ke Storage bila r2-sign menolak/gagal; fungsi di bawah boleh dibiarkan.

-- Selesai sesi: kenangan R2 tidak dicek di storage.objects (berkasnya di R2); ukuran dari iPad (dibatasi).
create or replace function public.booth_finish(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s booth_sessions; st booth_settings; v_photo text; v_motion text; v_token text; v_exp timestamptz;
        v_dasar text; v_theme text; v_bytes bigint; v_r2 boolean;
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  if p ? 'token' then
    if coalesce(p->>'token', '') !~ '^[0-9a-f]{32}$' then raise exception 'Token tidak sah'; end if;
    select m.expires_at into v_exp from booth_memories m join booth_sessions x on x.id = m.session_id
     where m.session_id = (p->>'session')::uuid and x.started_by = auth.uid() and x.status = 'done'
       and m.token_hash = encode(extensions.digest(p->>'token', 'sha256'), 'hex');
    if found then return jsonb_build_object('token', p->>'token', 'expires_at', v_exp); end if;
  end if;
  s := booth__my_open((p->>'session')::uuid);
  select * into st from booth_settings where id = 1;
  v_dasar := auth.uid()::text || '/' || s.id::text || '/';
  v_photo := p->>'photo_path';
  v_r2 := p->>'photo_sig' = 'r2';
  if v_photo is distinct from v_dasar || 'photo.jpg' then raise exception 'Path foto tidak sah'; end if;
  if not v_r2 then
    if not exists (select 1 from storage.objects where bucket_id = 'booth' and name = v_photo) then
      raise exception 'Foto belum terunggah'; end if;
    if coalesce(p->>'photo_sig', '') !~ '^[A-Za-z0-9._~-]+$' or length(p->>'photo_sig') not between 16 and 4000 then raise exception 'Tanda tangan foto tidak sah'; end if;
  end if;
  v_motion := nullif(p->>'motion_path', '');
  if v_motion is not null then
    if not st.motion_enabled then raise exception 'Motion Memory sedang dimatikan'; end if;
    if v_motion not in (v_dasar || 'motion.mp4', v_dasar || 'motion.webm') then raise exception 'Path video tidak sah'; end if;
    if v_r2 then
      if p->>'motion_sig' is distinct from 'r2' then raise exception 'Foto dan video harus di penyimpanan yang sama'; end if;
    else
      if not exists (select 1 from storage.objects where bucket_id = 'booth' and name = v_motion) then
        raise exception 'Video belum terunggah'; end if;
      if coalesce(p->>'motion_sig', '') !~ '^[A-Za-z0-9._~-]+$' or length(p->>'motion_sig') not between 16 and 4000 then raise exception 'Tanda tangan video tidak sah'; end if;
    end if;
  end if;
  if coalesce((p->>'shots')::int, 0) <> booth__layout_shots(s.layout) then raise exception 'Jumlah foto tidak sesuai layout'; end if;
  if s.layout = 'card' and not (s.extra ? 'card') then raise exception 'Kartu belum diundi'; end if;
  if v_r2 then
    v_bytes := least(greatest(coalesce((p->>'bytes')::bigint, 0), 0), 52428800);
  else
    select coalesce(sum((o.metadata->>'size')::bigint), 0) into v_bytes from storage.objects o
     where o.bucket_id = 'booth' and o.name in (v_photo, v_motion);
  end if;
  select name into v_theme from booth_themes where id = s.theme_id;
  v_token := coalesce(p->>'token', encode(extensions.gen_random_bytes(16), 'hex'));
  v_exp := now() + make_interval(days => st.retention_days);
  insert into booth_memories(session_id, token_hash, photo_path, photo_sig, motion_path, motion_sig, mirror, bytes,
                             theme_name, layout, expires_at)
  values (s.id, encode(extensions.digest(v_token, 'sha256'), 'hex'), v_photo, p->>'photo_sig', v_motion,
          case when v_motion is null then null else p->>'motion_sig' end, coalesce((p->>'mirror')::boolean, false),
          v_bytes, coalesce(v_theme, ''), s.layout, v_exp);
  update booth_sessions set status = 'done', finished_at = now(), shots = (p->>'shots')::int,
         motion = v_motion is not null where id = s.id;
  return jsonb_build_object('token', v_token, 'expires_at', v_exp);
end $$;

-- Unggah: sama dengan policy booth_unggah (staf + booth__upload_ok: folder sendiri, sesi terbuka < 2 jam).
create or replace function public.booth__r2_unggah_ok(p_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.kk_is_staff() and public.booth__upload_ok(p_path), false)
$$;

-- Lihat (pemilik, kasir cetak, kru pemotret < 2 jam): sama dengan policy booth_baca.
create or replace function public.booth__r2_lihat_ok(p_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.kk_owner_mfa()
    or public.booth__cetak_ok(p_path)
    or ((string_to_array(p_path, '/'))[1] = auth.uid()::text and exists (
          select 1 from booth_sessions s where s.id::text = (string_to_array(p_path, '/'))[2]
             and s.started_by = auth.uid() and s.created_at > now() - interval '2 hours')), false)
$$;

-- Halaman QR (dipanggil r2-sign dengan kunci server): sama dengan booth_memory, tanpa menambah hitungan dilihat.
create or replace function public.booth__r2_kenangan(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('photo_path', m.photo_path, 'motion_path', m.motion_path)
    from booth_memories m
   where coalesce(p_token, '') ~ '^[0-9a-f]{32}$'
     and m.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
     and m.photo_sig = 'r2' and m.revoked_at is null and m.purged_at is null and m.expires_at > now()
$$;

-- Berkas R2 yang masih dipakai kenangan aktif (booth-bersih menghapus sisanya).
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

revoke all on function public.booth__r2_unggah_ok(text), public.booth__r2_lihat_ok(text), public.booth__r2_kenangan(text),
  public.booth__r2_hidup(), public.booth__r2_tandai() from public, anon, authenticated;
grant execute on function public.booth__r2_unggah_ok(text), public.booth__r2_lihat_ok(text) to authenticated;
grant execute on function public.booth__r2_kenangan(text), public.booth__r2_hidup(), public.booth__r2_tandai() to service_role;
