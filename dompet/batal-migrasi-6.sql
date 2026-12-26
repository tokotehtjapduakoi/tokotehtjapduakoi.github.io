-- Batal migrasi 6: kata sandi membuka data lagi (kembali persis ke migrasi 4). Data tidak tersentuh.
-- Darurat akun Google hilang: jalankan ini, nyalakan lagi Authentication > Sign In / Providers > Email, lalu isi HANYA_GOOGLE: false di config.js.
begin;
set local lock_timeout = '5s';
create or replace function public.sudah_2_langkah() returns boolean
language sql security definer stable set search_path = '' as $$
  select coalesce(auth.jwt()->>'aal', '') = 'aal2'
    or not exists (select 1 from auth.mfa_factors where user_id = auth.uid() and status = 'verified');
$$;
grant execute on function public.create_household(text, text) to authenticated;
commit;
