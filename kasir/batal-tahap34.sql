-- Batalkan Kasir Tahap 34 (nomor WA wajib + catatan nota tanpa WA). Aplikasi kasir kembali memakai pos_checkout sendiri
-- (antrean.js jatuh ke pos_checkout bila pos_checkout_wa tidak ada). Catatan pos_wa_lewat ikut terhapus.
drop function if exists public.pos_checkout_wa(jsonb);
drop table if exists public.pos_wa_lewat;
-- pos_wa_laporan kembali ke versi Tahap 32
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
revoke execute on function public.pos_wa_laporan() from public, anon;
grant execute on function public.pos_wa_laporan() to authenticated;
