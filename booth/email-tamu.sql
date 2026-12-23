-- Tamu mengirim tautan fotonya sendiri ke email dari halaman QR di HP-nya (pemilik 24 Des 2026).
-- Tanpa login: yang memegang token foto memang sudah bisa membuka fotonya. Dipanggil Edge Function kirim-kenangan (hp:true).
-- Batas: 5 per foto (bersama kiriman kru), hanya 24 jam pertama, berhenti di 120 per 24 jam supaya kru masih punya jatah sampai 150.
-- Perlu booth/email-kenangan.sql lebih dulu. Aman diulang. Batal: booth/email-tamu-batal.sql
begin;
create or replace function public.booth_email_tamu(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m booth_memories; v_hari bigint;
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{32}$' then raise exception 'Foto tidak ditemukan'; end if;
  select * into m from booth_memories where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') for update;
  if m.id is null or m.revoked_at is not null or m.purged_at is not null or m.expires_at <= now() then raise exception 'Foto tidak ditemukan'; end if;
  -- shortcut: jumlah harian tidak dikunci, foto berbeda yang bersamaan bisa lewat beberapa; cukup karena 120 masih di bawah batas 150
  select coalesce(sum(email_kirim), 0) into v_hari from booth_memories where created_at > now() - interval '24 hours';
  if m.email_kirim >= 5 or v_hari >= 120 or m.created_at < now() - interval '24 hours' then return jsonb_build_object('boleh', false); end if;
  update booth_memories set email_kirim = email_kirim + 1 where id = m.id;
  return jsonb_build_object('boleh', true, 'habis', m.expires_at);
end $$;
revoke all on function public.booth_email_tamu(text) from public;
grant execute on function public.booth_email_tamu(text) to anon, authenticated;
notify pgrst, 'reload schema';
commit;
