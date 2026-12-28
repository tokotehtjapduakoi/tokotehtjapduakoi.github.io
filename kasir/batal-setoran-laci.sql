-- Membatalkan kasir/setoran-laci.sql. Kolom setoran dibiarkan supaya catatan lama tidak hilang.
create or replace function public.pos_shift_close(p_cash_counted int, p_photo_path text, p_handover boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_photo text := nullif(trim(p_photo_path), ''); v_id bigint; v_end timestamptz; v_flag text;
  v_m int := (select tutup_menit from pos_settings where id = 1);
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if p_cash_counted is null or p_cash_counted < 0 then raise exception 'Hitungan uang tidak valid'; end if;
  if p_handover is null then raise exception 'Pilih serah terima atau tutup toko'; end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_shift', 0));
  -- FOR UPDATE: bentrok dengan FOR KEY SHARE di pos_checkout, jadi tutup shift dan checkout berurutan.
  select id into v_id from pos_shifts where cashier = auth.uid() and closed_at is null
   order by opened_at desc, id desc limit 1 for update;
  if v_id is null then raise exception 'Tidak ada shift terbuka'; end if;
  -- SOP: tutup toko (bukan serah terima) wajib hitung stok dulu, bila resep sudah diatur.
  if not p_handover and pos__stock_required() and not pos__stock_count_ok(v_id) then
    if exists (select 1 from pos_stock_counts where shift_id = v_id and kind = 'tutup') then
      raise exception 'Ada penjualan setelah hitung stok. Hitung stok lagi sebelum tutup toko';
    end if;
    raise exception 'Hitung stok dulu sebelum tutup toko';
  end if;
  if v_photo is null then raise exception 'Foto bukti wajib'; end if;
  if not pos__photo_ok(v_photo) then raise exception 'Foto bukti tidak ditemukan'; end if;
  if pos__photo_used(v_photo, false) then
    raise exception 'Foto bukti sudah dipakai';
  end if;
  update pos_shifts set closed_at = now(), cash_counted = p_cash_counted, close_photo = v_photo,
         handover = p_handover where id = v_id;
  -- Jendela tutup/serah terima (pemilik 16 Des): mulai tutup_menit sebelum akhir jadwal, paling lambat tutup_menit sesudahnya.
  -- Di luar jendela tidak diblokir, hanya ditandai untuk pemilik (bukan lembur).
  select x.akhir into v_end from (
    select (sc.day + sc.end_time + case when sc.end_time <= sc.start_time then interval '1 day' else interval '0' end)::timestamp
             at time zone 'Asia/Makassar' as akhir
      from pos_schedule sc where sc.user_id = auth.uid() and not sc.off
       and sc.day between (now() at time zone 'Asia/Makassar')::date - 1 and (now() at time zone 'Asia/Makassar')::date) x
   order by abs(extract(epoch from now() - x.akhir)) limit 1;
  v_flag := case when v_end is null then null when now() > v_end + make_interval(mins => v_m) then 'lewat'
                 when now() < v_end - make_interval(mins => v_m) then 'awal' end;
  update pos_shifts set close_sched_end = v_end, close_flag = v_flag where id = v_id;
  return jsonb_build_object('shift_id', v_id, 'handover', p_handover, 'flag', v_flag);
end $$;
drop function if exists public.pos_setoran_saya(), public.pos_setoran(), public.pos_setoran_atur(int),
  public.pos_setoran_terima(bigint, int), public.pos__setoran_sisa(public.pos_shifts);
