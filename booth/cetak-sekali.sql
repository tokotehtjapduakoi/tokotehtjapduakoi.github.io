-- Tambah cetak struk: SEKALI BAYAR, bebas pilih 1-8 lembar (pemilik 26 Des 2026: "kalau receipt maybe sekali aja bayar extra print terus bebas
-- ngeprint ... 8 maybe max"). Lembar foto 4R tetap dibayar per lembar. Harga dan nyala/matinya tetap dari Pemilik Booth -> Atur.
-- Pasang SETELAH tambah-cetak.sql, SEBELUM booth.js versi baru naik. Aman diulang. Batal: cetak-sekali-batal.sql
begin;
alter table public.booth_tickets drop constraint if exists booth_tickets_cetak_check;
alter table public.booth_tickets add constraint booth_tickets_cetak_check check (cetak between 0 and 8);

do $$ begin -- antrean cetak menyimpan jumlah lembar yang sama
  if to_regclass('public.booth_antre') is not null then
    alter table public.booth_antre drop constraint if exists booth_antre_lembar_check;
    alter table public.booth_antre add constraint booth_antre_lembar_check check (lembar between 1 and 8);
  end if;
end $$;

-- Berapa kali harga dibayar: tiket biasa dan struk (mm58/mm80) sekali, lembar foto sebanyak lembarnya.
create or replace function public.booth__kali_cetak(p_variant bigint, p_cetak int) returns int
language sql stable security definer set search_path = public as $$
  select case when coalesce(booth__gaya_varian(p_variant), '{}') && array['mm58', 'mm80'] then 1 else greatest(coalesce(p_cetak, 0), 1) end
$$;
revoke all on function public.booth__kali_cetak(bigint, int) from public, anon, authenticated;

create or replace function public.booth_kiosk_qris(p_device text, p_variant bigint, p_cetak int default 0) returns jsonb
language plpgsql security definer set search_path = public as $$
declare st booth_settings; t booth_tickets; v pos_variants; v_kali int;
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  if booth__device_status(p_device) <> 'approved' then raise exception 'Perangkat belum disetujui pemilik'; end if;
  select * into st from booth_settings where id = 1;
  if not (st.pay_enabled and st.pay_qris) then raise exception 'Bayar QRIS untuk booth sedang ditutup'; end if;
  select x.* into v from pos_variants x join pos_items i on i.id = x.item_id
   where x.id = p_variant and i.id = st.kasir_item_id and i.active and x.active;
  if v.id is null then raise exception 'Produk booth ini tidak dijual'; end if;
  -- p_cetak = jumlah lembar, hanya untuk varian tambah cetak
  if 'cetak' = any(coalesce(booth__gaya_varian(v.id), '{}')) then
    if coalesce(p_cetak, 0) not between 1 and 8 then raise exception 'Tambah cetak 1 sampai 8 lembar'; end if;
  elsif coalesce(p_cetak, 0) <> 0 then raise exception 'Jumlah lembar hanya untuk tambah cetak';
  end if;
  v_kali := booth__kali_cetak(v.id, p_cetak);
  perform pg_advisory_xact_lock(hashtextextended('booth-kiosk-qris:' || p_device, 0));
  update booth_tickets set status = 'ditolak', note = 'Ditinggal di iPad', decided_at = now()
   where kiosk_device = p_device and status = 'menunggu';
  insert into booth_tickets(code, method, status, amount, kiosk_device, note, created_by, layouts, variant_id, cetak)
  values (booth__ticket_code(), 'qris', 'menunggu', v.price * v_kali, p_device,
          left(v.name || case when p_cetak > 0 then ' x ' || p_cetak else '' end, 200), auth.uid(), booth__gaya_varian(v.id), v.id, coalesce(p_cetak, 0))
  returning * into t;
  return jsonb_build_object('id', t.id, 'code', t.code, 'amount', t.amount, 'name', t.note);
end $$;

create or replace function public.booth_qris_terima(p_id uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t booth_tickets; v_old jsonb; v pos_variants; v_qty int; v_item bigint; v_method bigint; v_nota uuid; r jsonb;
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  if coalesce(p->>'id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'ID nota tidak valid'; end if;
  v_nota := (p->>'id')::uuid;
  -- nota uji tidak masuk omzet: tiket booth berbayar tidak boleh aktif dari nota uji
  if coalesce((p->>'test')::boolean, false) then raise exception 'Matikan mode uji dulu untuk menerima QRIS booth'; end if;
  select * into t from booth_tickets where id = p_id and method = 'qris' for update;
  if t.id is null then raise exception 'Bukti tidak ada'; end if;
  -- kiriman ulang setelah sukses (sinyal putus): kembalikan nota yang sama
  if t.nota_id = v_nota and (t.status = 'siap' or (t.status = 'dipakai' and t.cetak > 0)) then
    return pos__nota_out(v_nota) || jsonb_build_object('tiket', t.id, 'status', t.status);
  end if;
  if t.status <> 'menunggu' then raise exception 'Bukti ini sudah diputuskan'; end if;
  if t.member_id = auth.uid() then raise exception 'Tidak boleh memeriksa bukti milik sendiri'; end if;
  if t.kiosk_device is not null and t.created_by = auth.uid() then raise exception 'Pembayaran dari iPad diterima akun kasir, bukan akun iPad'; end if;

  -- Produk tiket: varian item iPadBooth (tiket lama tanpa variant_id: dicari dari nama produk).
  select kasir_item_id into v_item from booth_settings where id = 1;
  select x.* into v from pos_variants x where x.item_id = v_item
     and (x.id = t.variant_id or (t.variant_id is null and x.name = t.note)) order by x.id limit 1;
  if v.id is null then raise exception 'Produk tiket ini tidak dikenal. Tolak, lalu minta pelanggan beli ulang.'; end if;
  v_qty := booth__kali_cetak(v.id, t.cetak);
  if v.price * v_qty <> t.amount then raise exception 'Harga produk berubah sejak pelanggan bayar. Tolak, lalu minta pelanggan bayar ulang.'; end if;
  select id into v_method from pos_pay_methods where kind = 'qris' and active order by sort, id limit 1;
  if v_method is null then raise exception 'Metode bayar QRIS belum aktif di Kasir'; end if;

  v_old := to_jsonb(t);
  perform set_config('booth.tiket_qris', t.id::text, true);
  r := pos_checkout(jsonb_build_object('id', v_nota, 'device', p->>'device', 'client_at', now(), 'offline', false,
         'lines', jsonb_build_array(jsonb_build_object('variant_id', v.id, 'qty', v_qty)), 'method_id', v_method,
         'total', v.price * v_qty, 'photo_path', p->>'photo_path', 'code', p->>'code', 'test', coalesce((p->>'test')::boolean, false),
         'customer_name', case when t.kiosk_device is not null then 'iPad ' || t.code else 'Member booth' end));
  perform set_config('booth.tiket_qris', '', true);
  select * into t from booth_tickets where id = p_id;
  if t.nota_id is distinct from v_nota or t.status <> 'siap' then raise exception 'Tiket gagal ditautkan ke nota'; end if;
  -- tambah cetak: iPad langsung mencetak begitu status berubah; kodenya tidak bisa dipakai untuk sesi foto
  if t.cetak > 0 then update booth_tickets set status = 'dipakai', used_at = now(), used_device = kiosk_device where id = p_id returning * into t; end if;
  perform pos__audit('booth_tickets', p_id::text, 'terima', v_old, to_jsonb(t));
  return r || jsonb_build_object('tiket', t.id, 'status', t.status);
end $$;
commit;
