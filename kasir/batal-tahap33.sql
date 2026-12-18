-- Batalkan Kasir Tahap 33 (penjadwal kirim-nota-wa + rahasia cron di Vault). Tahap 32 tetap.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') and exists (select 1 from cron.job where jobname = 'kirim-nota-wa') then
    perform cron.unschedule('kirim-nota-wa');
  end if;
  if exists (select 1 from pg_extension where extname = 'supabase_vault') then
    delete from vault.secrets where name = 'wa_cron_secret';
  end if;
end $$;
drop function if exists public.pos_wa_cron_cek(text);
