-- =====================================================================
-- TV Karavan "Bintang Karavan" (konsep 1, dipilih 10 Des 2026)
-- Foto booth tampil di TV toko HANYA bila tamu memilih "Ya" di layar hasil (bawaan: tidak).
-- Izin IG terpisah: pemilik melihat tandanya untuk diunggah ke @tjapduakoi.
-- Aman dijalankan ulang. Butuh booth/setup.sql.
-- Batal: drop function public.booth_izin(uuid,boolean,boolean), public.booth_izin_tamu(text,boolean,boolean), public.booth_tv(timestamptz);
--        alter table public.booth_memories drop column tv_ok, drop column ig_ok, drop column izin_at;
-- =====================================================================

alter table public.booth_memories add column if not exists tv_ok boolean not null default false;
alter table public.booth_memories add column if not exists ig_ok boolean not null default false;
alter table public.booth_memories add column if not exists izin_at timestamptz;

-- Kiosk (staf yang memulai sesi itu), hanya 30 menit setelah foto selesai: tamu memilih di layar hasil.
create or replace function public.booth_izin(p_session uuid, p_tv boolean, p_ig boolean) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  update booth_memories m set tv_ok = coalesce(p_tv, false), ig_ok = coalesce(p_ig, false), izin_at = now()
    from booth_sessions s
   where m.session_id = p_session and s.id = m.session_id and s.started_by = auth.uid()
     and m.created_at > now() - interval '30 minutes' and m.revoked_at is null and m.purged_at is null;
  return found;
end $$;

-- Tamu dari halaman QR: boleh mengubah/mencabut izinnya kapan saja (UU PDP).
create or replace function public.booth_izin_tamu(p_token text, p_tv boolean, p_ig boolean) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{32}$' then return false; end if;
  update booth_memories set tv_ok = coalesce(p_tv, false), ig_ok = coalesce(p_ig, false), izin_at = now()
   where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') and revoked_at is null and purged_at is null;
  return found;
end $$;

-- TV toko (tanpa login): foto yang tamunya setuju tampil, 3 hari terakhir, maks 60, terbaru dulu.
-- "hidden" = foto yang izinnya dicabut/dihapus supaya TV membuangnya dari antrean.
create or replace function public.booth_tv(p_since timestamptz default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'now', now(),
    'items', coalesce((select jsonb_agg(x order by x.at) from (
        select m.id, m.photo_path, m.photo_sig, m.layout, m.created_at as at from booth_memories m
         where m.tv_ok and m.revoked_at is null and m.purged_at is null and m.expires_at > now()
           and m.created_at > now() - interval '3 days' and m.izin_at > coalesce(p_since, '-infinity')
         order by m.created_at desc limit 60) x), '[]'),
    'hidden', coalesce((select jsonb_agg(m.id) from booth_memories m
         where m.created_at > now() - interval '3 days'
           and (not m.tv_ok or m.revoked_at is not null or m.purged_at is not null)), '[]'));
$$;

revoke all on function public.booth_izin(uuid,boolean,boolean), public.booth_izin_tamu(text,boolean,boolean), public.booth_tv(timestamptz) from public, anon, authenticated;
grant execute on function public.booth_izin(uuid,boolean,boolean) to authenticated;
grant execute on function public.booth_izin_tamu(text,boolean,boolean), public.booth_tv(timestamptz) to anon, authenticated;
grant execute on function public.booth_tv(timestamptz) to service_role; -- r2-sign mencari alamat foto R2 untuk TV
