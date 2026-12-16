-- Batalkan kabar-kunci.sql. Kunci di Vault dihapus terpisah:
-- delete from vault.secrets where name in ('kk_vapid_private','kk_vapid_public');
drop function if exists public.kk__vapid_kunci();
