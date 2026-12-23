-- Kirim tautan foto booth ke email tamu (pemilik 23 Des 2026: "kasihkan deh jaga jaga isi email").
-- Yang disimpan hanya JUMLAH kiriman per foto, bukan alamat emailnya. Dipanggil Edge Function kirim-kenangan dengan login iPad.
-- Tanpa batas harian (pemilik 24 Des: "nda usah dibatasin"). 50 per foto hanya penahan penyalahgunaan; jatah Gmail sendiri tetap berlaku. Aman diulang. Batal: booth/email-kenangan-batal.sql
begin;
alter table public.booth_memories add column if not exists email_kirim int not null default 0;
create or replace function public.booth_email_catat(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m booth_memories;
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  if coalesce(p_token, '') !~ '^[0-9a-f]{32}$' then raise exception 'Foto tidak ditemukan'; end if;
  select x.* into m from booth_memories x join booth_sessions s on s.id = x.session_id
   where x.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') and s.started_by = auth.uid() for update of x;
  if m.id is null or m.revoked_at is not null or m.purged_at is not null or m.expires_at <= now() then raise exception 'Foto tidak ditemukan'; end if;
  if m.email_kirim >= 50 then return jsonb_build_object('boleh', false); end if;
  update booth_memories set email_kirim = email_kirim + 1 where id = m.id;
  return jsonb_build_object('boleh', true, 'habis', m.expires_at);
end $$;
revoke all on function public.booth_email_catat(text) from public, anon;
grant execute on function public.booth_email_catat(text) to authenticated;
notify pgrst, 'reload schema';
commit;
