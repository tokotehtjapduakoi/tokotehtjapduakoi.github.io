-- Batal tambah-cetak.sql: fungsi kembali seperti setup.sql, varian tambah cetak dimatikan (tidak dihapus, nota lama tetap utuh).
-- Kolom booth_tickets.cetak dibiarkan: isinya catatan pembelian.
begin;
update pos_variants set active = false where item_id = (select kasir_item_id from booth_settings where id = 1) and name in ('Tambah cetak 58 mm', 'Tambah cetak 80 mm');
create or replace function public.booth__produk(p_semua boolean) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'price', v.price, 'active', v.active and i.active,
           'points', (s.variant_points ->> v.id::text)::int, 'layouts', s.kasir_variants -> v.id::text) order by v.price, v.id), '[]'::jsonb)
    from booth_settings s join pos_items i on i.id = s.kasir_item_id join pos_variants v on v.item_id = i.id
   where s.id = 1 and s.kasir_variants ? v.id::text and (p_semua or (i.active and v.active))
$$;

create or replace function public.booth__tiket_dari_nota() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_item bigint := (select kasir_item_id from booth_settings where id = 1); v_status text;
        v_link uuid := nullif(current_setting('booth.tiket_qris', true), '')::uuid;
begin
  if v_item is null or not exists (select 1 from pos_variants v where v.id = new.variant_id and v.item_id = v_item) then return new; end if;
  -- Nota untuk tiket QRIS yang diterima kasir (booth_qris_terima): tautkan tiket itu, jangan buat tiket baru.
  if v_link is not null then
    -- lapis kedua: hanya nota lunas (bukan uji/batal) yang boleh mengaktifkan tiket QRIS
    update booth_tickets set status = 'siap', nota_id = new.nota_id, decided_by = auth.uid(), decided_at = now()
     where id = v_link and status = 'menunggu'
       and exists (select 1 from pos_notas n where n.id = new.nota_id and n.status = 'lunas');
    perform set_config('booth.tiket_qris', '', true);
    return new;
  end if;
  select status into v_status from pos_notas where id = new.nota_id;
  if v_status is distinct from 'lunas' then return new; end if;
  for i in 1..least(new.qty, 20) loop
    insert into booth_tickets(code, method, status, amount, nota_id, note, created_by, layouts)
    values (booth__ticket_code(), 'kasir', 'siap', new.price, new.nota_id, left(new.variant_name, 200), auth.uid(),
            booth__gaya_varian(new.variant_id));
  end loop;
  return new;
end $$;

drop function if exists public.booth_kiosk_qris(text, bigint, int);
create or replace function public.booth_kiosk_qris(p_device text, p_variant bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare st booth_settings; t booth_tickets; v pos_variants;
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  if booth__device_status(p_device) <> 'approved' then raise exception 'Perangkat belum disetujui pemilik'; end if;
  select * into st from booth_settings where id = 1;
  if not (st.pay_enabled and st.pay_qris) then raise exception 'Bayar QRIS untuk booth sedang ditutup'; end if;
  select x.* into v from pos_variants x join pos_items i on i.id = x.item_id
   where x.id = p_variant and i.id = st.kasir_item_id and i.active and x.active;
  if v.id is null then raise exception 'Produk booth ini tidak dijual'; end if;
  perform pg_advisory_xact_lock(hashtextextended('booth-kiosk-qris:' || p_device, 0));
  update booth_tickets set status = 'ditolak', note = 'Ditinggal di iPad', decided_at = now()
   where kiosk_device = p_device and status = 'menunggu';
  insert into booth_tickets(code, method, status, amount, kiosk_device, note, created_by, layouts, variant_id)
  values (booth__ticket_code(), 'qris', 'menunggu', v.price, p_device, left(v.name, 200), auth.uid(), booth__gaya_varian(v.id), v.id)
  returning * into t;
  return jsonb_build_object('id', t.id, 'code', t.code, 'amount', t.amount, 'name', v.name);
end $$;
revoke all on function public.booth_kiosk_qris(text, bigint) from public, anon;
grant execute on function public.booth_kiosk_qris(text, bigint) to authenticated;

create or replace function public.booth_qris_terima(p_id uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t booth_tickets; v_old jsonb; v pos_variants; v_item bigint; v_method bigint; v_nota uuid; r jsonb;
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  if coalesce(p->>'id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'ID nota tidak valid'; end if;
  v_nota := (p->>'id')::uuid;
  -- nota uji tidak masuk omzet: tiket booth berbayar tidak boleh aktif dari nota uji
  if coalesce((p->>'test')::boolean, false) then raise exception 'Matikan mode uji dulu untuk menerima QRIS booth'; end if;
  select * into t from booth_tickets where id = p_id and method = 'qris' for update;
  if t.id is null then raise exception 'Bukti tidak ada'; end if;
  -- kiriman ulang setelah sukses (sinyal putus): kembalikan nota yang sama
  if t.status = 'siap' and t.nota_id = v_nota then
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
  if v.price <> t.amount then raise exception 'Harga produk berubah sejak pelanggan bayar. Tolak, lalu minta pelanggan bayar ulang.'; end if;
  select id into v_method from pos_pay_methods where kind = 'qris' and active order by sort, id limit 1;
  if v_method is null then raise exception 'Metode bayar QRIS belum aktif di Kasir'; end if;

  v_old := to_jsonb(t);
  perform set_config('booth.tiket_qris', t.id::text, true);
  r := pos_checkout(jsonb_build_object('id', v_nota, 'device', p->>'device', 'client_at', now(), 'offline', false,
         'lines', jsonb_build_array(jsonb_build_object('variant_id', v.id, 'qty', 1)), 'method_id', v_method,
         'total', v.price, 'photo_path', p->>'photo_path', 'code', p->>'code', 'test', coalesce((p->>'test')::boolean, false),
         'customer_name', case when t.kiosk_device is not null then 'iPad ' || t.code else 'Member booth' end));
  perform set_config('booth.tiket_qris', '', true);
  select * into t from booth_tickets where id = p_id;
  if t.nota_id is distinct from v_nota or t.status <> 'siap' then raise exception 'Tiket gagal ditautkan ke nota'; end if;
  perform pos__audit('booth_tickets', p_id::text, 'terima', v_old, to_jsonb(t));
  return r || jsonb_build_object('tiket', t.id, 'status', t.status);
end $$;
notify pgrst, 'reload schema';
commit;
