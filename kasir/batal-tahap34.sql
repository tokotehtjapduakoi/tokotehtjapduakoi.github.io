-- Batalkan Kasir Tahap 34 (nota ke email + WA cadangan + catatan nota tanpa kirim). Aplikasi kasir kembali memakai
-- pos_checkout sendiri (antrean.js jatuh ke pos_checkout bila pos_checkout_kirim tidak ada). Antrean email & catatan ikut terhapus.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute $q$ select cron.unschedule(jobid) from cron.job where jobname = 'kirim-nota-email' $q$;
  end if;
end $$;
drop function if exists public.pos_checkout_kirim(jsonb);
drop function if exists public.pos_email_ambil(int);
drop function if exists public.pos_email_hasil(bigint, boolean, text, text, boolean);
drop function if exists public.pos__email_antre(uuid, text, text);
drop function if exists public.pos__email(text);
drop table if exists public.pos_email_queue;
drop table if exists public.pos_nota_lewat;
-- pos_wa_laporan & pos_wa_atur kembali ke versi Tahap 32 (sebelum kolom email dibuang)
-- Pemilik: setelan + angka bulan ini (WITA). Tanpa nomor pelanggan.
create or replace function public.pos_wa_laporan() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s pos_settings; v_bulan timestamptz := date_trunc('month', now() at time zone 'Asia/Makassar') at time zone 'Asia/Makassar';
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  select * into s from pos_settings where id = 1;
  return jsonb_build_object('aktif', s.wa_auto, 'batas_harian', s.wa_daily_limit, 'batas_bulan', s.wa_monthly_cap,
    'biaya_per_pesan', s.wa_cost,
    'terkirim', (select count(*) from pos_wa_queue where sent_at >= v_bulan and status = 'terkirim'),
    'sampai', (select count(*) from pos_wa_queue where sent_at >= v_bulan and delivered_at is not null),
    'gagal', (select count(*) from pos_wa_queue where created_at >= v_bulan and status = 'gagal'),
    'antre', (select count(*) from pos_wa_queue where status = 'antre'),
    'biaya', (select coalesce(sum(cost_est), 0) from pos_wa_queue where sent_at >= v_bulan),
    'gagal_terakhir', (select left(last_error, 120) from pos_wa_queue where status = 'gagal' order by id desc limit 1));
end $$;

-- Pemilik (2 langkah): sakelar & batas. Kunci yang tidak dikenal ditolak.
create or replace function public.pos_wa_atur(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k text; v_old jsonb;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  for k in select jsonb_object_keys(coalesce(p, '{}')) loop
    if k not in ('wa_auto', 'wa_daily_limit', 'wa_monthly_cap') then raise exception 'Setelan % tidak dikenal', k; end if;
  end loop;
  select jsonb_build_object('wa_auto', wa_auto, 'wa_daily_limit', wa_daily_limit, 'wa_monthly_cap', wa_monthly_cap)
    into v_old from pos_settings where id = 1;
  update pos_settings set
    wa_auto = case when p ? 'wa_auto' then (p->>'wa_auto')::boolean else wa_auto end,
    wa_daily_limit = case when p ? 'wa_daily_limit' then (p->>'wa_daily_limit')::int else wa_daily_limit end,
    wa_monthly_cap = case when p ? 'wa_monthly_cap' then (p->>'wa_monthly_cap')::int else wa_monthly_cap end
   where id = 1;
  perform pos__audit('pos_settings', '1', 'wa_nota', v_old, p);
  return pos_wa_laporan();
end $$;
revoke execute on function public.pos_wa_laporan(), public.pos_wa_atur(jsonb) from public, anon;
grant execute on function public.pos_wa_laporan(), public.pos_wa_atur(jsonb) to authenticated;
alter table public.pos_settings drop constraint if exists pos_settings_email_check;
alter table public.pos_settings drop column if exists email_auto, drop column if exists email_daily_limit;
