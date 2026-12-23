-- Tamu mengirim tautan fotonya sendiri ke email dari halaman QR di HP-nya (pemilik 24 Des 2026).
-- Tanpa login: yang memegang token foto memang sudah bisa membuka fotonya. Dipanggil Edge Function kirim-kenangan (hp:true).
-- Tanpa batas harian (pemilik 24 Des). 50 per foto bersama kiriman kru: tautan yang tersebar tidak bisa dipakai membanjiri email orang.
-- Perlu booth/email-kenangan.sql lebih dulu. Aman diulang. Batal: booth/email-tamu-batal.sql
begin;
create or replace function public.booth_email_tamu(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m booth_memories;
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{32}$' then raise exception 'Foto tidak ditemukan'; end if;
  select * into m from booth_memories where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') for update;
  if m.id is null or m.revoked_at is not null or m.purged_at is not null or m.expires_at <= now() then raise exception 'Foto tidak ditemukan'; end if;
  if m.email_kirim >= 50 then return jsonb_build_object('boleh', false); end if;
  update booth_memories set email_kirim = email_kirim + 1 where id = m.id;
  return jsonb_build_object('boleh', true, 'habis', m.expires_at);
end $$;
revoke all on function public.booth_email_tamu(text) from public;
grant execute on function public.booth_email_tamu(text) to anon, authenticated;
notify pgrst, 'reload schema';
commit;
