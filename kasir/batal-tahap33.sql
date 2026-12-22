-- Batalkan Kasir Tahap 33 (penjadwal kirim-nota-wa + rahasia cron di Vault). Jalankan SEBELUM batal-tahap32.sql.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute $q$ select cron.unschedule(jobid) from cron.job where jobname = 'kirim-nota-wa' $q$;
  end if;
  if exists (select 1 from pg_extension where extname = 'supabase_vault') then
    execute $q$ delete from vault.secrets where name = 'wa_cron_secret' $q$;
  end if;
end $$;
drop function if exists public.pos_wa_cron_cek(text);
