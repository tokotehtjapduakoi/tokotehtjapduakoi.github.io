-- Kunci VAPID untuk Edge Function kabar-siap, dibaca dari Supabase Vault (terenkripsi).
-- Nilai kunci TIDAK ada di repo: dimasukkan langsung ke Vault (nama kk_vapid_private, kk_vapid_public).
-- Hanya service_role (server Edge Function) yang boleh memanggil; anon/authenticated ditolak.
-- Tidak dimuat di _uji/db.py karena Postgres uji tidak punya skema vault.
create or replace function public.kk__vapid_kunci()
returns table(pub text, priv text)
language sql security definer set search_path = '' as $$
  select (select decrypted_secret from vault.decrypted_secrets where name = 'kk_vapid_public'),
         (select decrypted_secret from vault.decrypted_secrets where name = 'kk_vapid_private');
$$;
revoke all on function public.kk__vapid_kunci() from public, anon, authenticated;
grant execute on function public.kk__vapid_kunci() to service_role;
