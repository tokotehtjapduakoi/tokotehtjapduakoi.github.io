-- Batal Tahap 26: pos_shift_close lama, hapus aturan tutup & pesanan terakhir. telat_menit tidak dikembalikan (setelan pemilik).

create or replace function public.pos_shift_close(p_cash_counted int, p_photo_path text, p_handover boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_photo text := nullif(trim(p_photo_path), ''); v_id bigint;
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
  return jsonb_build_object('shift_id', v_id, 'handover', p_handover);
end $$;

drop trigger if exists pos_preorders_pesan_terakhir on public.pos_preorders;
drop function if exists public.pos__pesan_terakhir_cek();
drop function if exists public.pos_tutup_janggal(date);
drop function if exists public.pos_aturan_tutup(jsonb);
drop function if exists public.pos__jam_tutup();
alter table public.pos_shifts drop column if exists close_flag;
alter table public.pos_shifts drop column if exists close_sched_end;
alter table public.pos_settings drop column if exists pesan_terakhir_menit;
alter table public.pos_settings drop column if exists tutup_menit;
