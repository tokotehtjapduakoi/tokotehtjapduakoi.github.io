-- Tambah cetak struk berbayar (pemilik 23 Des 2026): 58 mm Rp3.000, 80 mm Rp4.000 per lembar, 1-5 lembar, ditawarkan di layar hasil
-- setelah tamu melihat cetakan pertama, dibayar QRIS sendiri. Dijual sebagai varian item iPadBooth (penanda "cetak" di kasir_variants), jadi
-- nota dan omzet memakai aturan Kasir yang sama dan harganya diubah pemilik (Pemilik Booth -> Atur, atau Kasir -> Atur -> Menu).
-- Pasang SETELAH paket-struk.sql. Aman diulang; harga yang sudah diubah pemilik tidak ditimpa. Batal: tambah-cetak-batal.sql
begin;
alter table public.booth_tickets add column if not exists cetak int not null default 0 check (cetak between 0 and 5);

create or replace function public.booth__produk(p_semua boolean) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'price', v.price, 'active', v.active and i.active,
           'points', (s.variant_points ->> v.id::text)::int, 'layouts', s.kasir_variants -> v.id::text) order by v.price, v.id), '[]'::jsonb)
    from booth_settings s join pos_items i on i.id = s.kasir_item_id join pos_variants v on v.item_id = i.id
   where s.id = 1 and s.kasir_variants ? v.id::text and (p_semua or (i.active and v.active and not (s.kasir_variants -> v.id::text) ? 'cetak'))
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
  -- Tambah cetak yang dijual langsung di Kasir bukan tiket foto: kru mencetaknya dari tab Booth.
  if 'cetak' = any(coalesce(booth__gaya_varian(new.variant_id), '{}')) then return new; end if;
  select status into v_status from pos_notas where id = new.nota_id;
  if v_status is distinct from 'lunas' then return new; end if;
  for i in 1..least(new.qty, 20) loop
    insert into booth_tickets(code, method, status, amount, nota_id, note, created_by, layouts)
    values (booth__ticket_code(), 'kasir', 'siap', new.price, new.nota_id, left(new.variant_name, 200), auth.uid(),
            booth__gaya_varian(new.variant_id));
  end loop;
  return new;
end $$;

drop function if exists public.booth_kiosk_qris(text, bigint); -- satu fungsi saja; pemanggil lama (2 isian) tetap jalan
create or replace function public.booth_kiosk_qris(p_device text, p_variant bigint, p_cetak int default 0) returns jsonb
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
  -- p_cetak = jumlah lembar, hanya untuk varian tambah cetak
  if 'cetak' = any(coalesce(booth__gaya_varian(v.id), '{}')) then
    if coalesce(p_cetak, 0) not between 1 and 5 then raise exception 'Tambah cetak 1 sampai 5 lembar'; end if;
  elsif coalesce(p_cetak, 0) <> 0 then raise exception 'Jumlah lembar hanya untuk tambah cetak';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('booth-kiosk-qris:' || p_device, 0));
  update booth_tickets set status = 'ditolak', note = 'Ditinggal di iPad', decided_at = now()
   where kiosk_device = p_device and status = 'menunggu';
  insert into booth_tickets(code, method, status, amount, kiosk_device, note, created_by, layouts, variant_id, cetak)
  values (booth__ticket_code(), 'qris', 'menunggu', v.price * greatest(coalesce(p_cetak, 0), 1), p_device,
          left(v.name || case when p_cetak > 0 then ' x ' || p_cetak else '' end, 200), auth.uid(), booth__gaya_varian(v.id), v.id, coalesce(p_cetak, 0))
  returning * into t;
  return jsonb_build_object('id', t.id, 'code', t.code, 'amount', t.amount, 'name', t.note);
end $$;
revoke all on function public.booth_kiosk_qris(text, bigint, int) from public, anon;
grant execute on function public.booth_kiosk_qris(text, bigint, int) to authenticated;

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
  v_qty := greatest(t.cetak, 1);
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

do $$
declare v_item bigint := (select kasir_item_id from booth_settings where id = 1); p record; v bigint;
begin
  if v_item is null then raise exception 'Item kasir iPadBooth belum ada'; end if;
  for p in select * from (values ('Tambah cetak 58 mm', 3000, '["cetak","mm58"]'::jsonb), ('Tambah cetak 80 mm', 4000, '["cetak","mm80"]'::jsonb)) as t(nama, harga, isi) loop
    if exists (select 1 from pos_variants where item_id = v_item and name = p.nama) then continue; end if;
    insert into pos_variants(item_id, name, price, active) values (v_item, p.nama, p.harga, true) returning id into v;
    update booth_settings set kasir_variants = kasir_variants || jsonb_build_object(v::text, p.isi) where id = 1;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;
