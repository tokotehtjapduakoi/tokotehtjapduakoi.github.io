-- Membatalkan kolam/kontrol-uang.sql. Data penjualan tidak tersentuh; yang hilang hanya sakelar dan riwayat kirim laporan.
begin;
do $$ begin if exists (select 1 from pg_extension where extname = 'pg_cron') then
  execute $s$ select cron.unschedule(jobid) from cron.job where jobname = 'laporan-pemilik' $s$; end if; end $$;
drop function if exists public.keu_laporan_hasil(uuid, boolean), public.keu_laporan_ambil(int), public.keu__laporan_isi(text, date), public.keu_laporan_atur(jsonb),
  public.keu_laporan_atur_baca(), public.keu_kontrol(text), public.keu__kontrol_banding(date, date), public.keu__kontrol(date, date);
drop table if exists public.keu_laporan_antre, public.keu_laporan_email;
commit;
