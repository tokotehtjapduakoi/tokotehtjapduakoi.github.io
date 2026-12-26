-- Dompet Koi migrasi 6: data hanya terbuka untuk sesi yang masuk lewat Google. Kata sandi, Lupa kata sandi, dan tautan email tidak lagi membuka data.
-- Jalankan PALING AKHIR, sesudah semua anggota terbukti bisa masuk lewat Google (dijaga di bawah: kalau belum, berhenti tanpa mengubah apa pun).
-- Perlu migrasi-4 dan migrasi-5. Aman dijalankan ulang. Data tidak tersentuh. Batalkan: batal-migrasi-6.sql.
begin;
set local lock_timeout = '5s';
do $$ begin
  if (select count(*) from public.members) < 2 then raise exception 'Pasangan belum gabung ke Dompet'; end if;
  if exists (select 1 from public.members m where not exists (
      select 1 from auth.sessions s join auth.mfa_amr_claims c on c.session_id = s.id
      where s.user_id = m.user_id and c.authentication_method = 'oauth'))
    then raise exception 'Masih ada anggota yang belum masuk lewat Google'; end if;
end $$;

-- Semua aturan baca/tulis Dompet melewati fungsi ini (is_member, my_role, mem_update_self).
-- amr = cara sesi ini dimulai, ditulis server Supabase: Google = oauth, sandi = password, tautan email = otp.
create or replace function public.sudah_2_langkah() returns boolean
language sql security definer stable set search_path = '' as $$
  select coalesce(auth.jwt()->'amr' @> '[{"method":"oauth"}]', false)
    and (coalesce(auth.jwt()->>'aal', '') = 'aal2'
      or not exists (select 1 from auth.mfa_factors where user_id = auth.uid() and status = 'verified'));
$$;
-- Dompet keluarga sudah ada: tidak ada lagi yang boleh membuat dompet kosong baru.
revoke execute on function public.create_household(text, text) from authenticated;
commit;
