-- Terima laci: kru hanya melapor hitungan. Cocok atau tidaknya hanya ada di laporan pemilik (pemilik, 28 Des 2026).
-- Pasang SESUDAH kasir.js yang baru tayang. Batal: kasir/batal-laci-rahasia.sql
create or replace function public.pos_shift_receive(p_device text, p_count integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_old pos_shifts; v_id bigint; v_cab int;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if pos__pemilik_tanpa_mfa() then raise exception 'Akun pemilik: verifikasi 2 langkah dulu untuk menerima serah terima'; end if;
  if not pos_device_ok(p_device) then raise exception 'Perangkat belum disetujui pemilik'; end if;
  v_cab := pos__cabang_saya(p_device);
  if p_count is null or p_count < 0 then raise exception 'Hitungan uang tidak valid'; end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_shift', 0));
  select * into v_old from pos_shifts where closed_at is not null and coalesce(handover, false)
     and received_at is null and cabang_id = v_cab order by id desc limit 1 for update;
  if v_old.id is null then raise exception 'Tidak ada serah terima yang menunggu'; end if;
  -- Laci tutup paksa belum dihitung siapa pun, jadi kasir yang sama boleh menghitungnya.
  if v_old.cashier = auth.uid() and v_old.forced_at is null then
    raise exception 'Serah terima harus diterima kasir lain';
  end if;
  update pos_shifts set received_count = p_count, received_by = auth.uid(), received_at = now()
   where id = v_old.id;
  insert into pos_shifts(cashier, device, cash_start, received_from)
  values (auth.uid(), p_device, p_count, v_old.id) returning id into v_id;
  return jsonb_build_object('shift', pos__shift_out(v_id), 'forced', v_old.forced_at is not null);
end $$;
