-- Perbaikan keamanan booth 8 Des 2026 (audit): fungsi yang berubah di booth/setup.sql, untuk dijalankan tanpa mengulang seluruh setup.
-- Aman diulang. Hak akses tidak berubah (create or replace mempertahankan grant).

create or replace function public.booth__ticket_release(p_sessions uuid[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  update booth_tickets set status = 'siap', used_at = null, used_session = null, used_device = null
   where status = 'dipakai' and used_session = any(p_sessions)
     -- nota sudah dibatalkan (uang dikembalikan): tiket tidak boleh hidup lagi
     and not exists (select 1 from pos_notas n where n.id = booth_tickets.nota_id and n.status = 'batal');
end $$;

create or replace function public.booth_buy_points(p_cards jsonb, p_variant bigint default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m kk_members; st booth_settings; k text; q int; have int; v_tier text; pts int; t booth_tickets;
        pt jsonb := '{"R":1,"SR":5,"UR":25}'; v_harga int; v_gaya text[]; v_nama text := '';
begin
  select * into st from booth_settings where id = 1;
  if not (st.pay_enabled and st.pay_points) then raise exception 'Tukar poin untuk booth sedang ditutup'; end if;
  -- Harga poin per produk (Pemilik Booth -> Atur). Tanpa produk sama sekali = harga poin umum, semua gaya.
  if p_variant is null and jsonb_array_length(booth__produk(false)) > 0 then raise exception 'Muat ulang halaman, lalu pilih produk booth'; end if;
  v_harga := st.price_points;
  if p_variant is not null then
    select x->>'name', (x->>'points')::int into v_nama, v_harga from jsonb_array_elements(booth__produk(false)) x
     where (x->>'id')::bigint = p_variant;
    if v_harga is null then raise exception 'Produk booth ini tidak dijual'; end if;
    v_gaya := booth__gaya_varian(p_variant);
  end if;
  select * into m from kk_members where user_id = auth.uid() for update;
  if not found then raise exception 'Masuk sebagai member Kolam Koi dulu'; end if;
  if p_cards is not null and jsonb_typeof(p_cards) <> 'object' then raise exception 'Data kartu tidak sah'; end if;
  pts := m.bank;
  for k, q in select key, (value)::int from jsonb_each_text(coalesce(p_cards, '{}'::jsonb)) loop
    if q < 0 then raise exception 'Jumlah kartu tidak valid'; end if;
    if q = 0 then continue; end if;
    select tier into v_tier from kk_cards where id = k;
    if v_tier is null then raise exception 'Kartu tidak dikenal'; end if;
    select i.qty into have from kk_inventory i where i.member_id = m.user_id and i.card_id = k for update;
    if coalesce(have, 0) < q then raise exception 'Kartu % tidak cukup', k; end if;
    pts := pts + q * (pt->>v_tier)::int;
  end loop;
  if pts < v_harga then raise exception 'Poin belum cukup'; end if;
  for k, q in select key, (value)::int from jsonb_each_text(coalesce(p_cards, '{}'::jsonb)) loop
    if q > 0 then update kk_inventory set qty = qty - q where member_id = m.user_id and card_id = k; end if;
  end loop;
  update kk_members set bank = pts - v_harga where user_id = m.user_id;
  insert into booth_tickets(code, method, status, member_id, points, cards, created_by, layouts, note)
  values (booth__ticket_code(), 'poin', 'siap', m.user_id, v_harga, coalesce(p_cards, '{}'::jsonb), auth.uid(), v_gaya, v_nama)
  returning * into t;
  return booth__ticket_out(t) || jsonb_build_object('bank', pts - v_harga);
end $$;

create or replace function public.booth_buy_qris(p_proof text, p_variant bigint default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare st booth_settings; t booth_tickets; v_harga int; v_gaya text[]; v_nama text := '';
begin
  select * into st from booth_settings where id = 1;
  if not (st.pay_enabled and st.pay_qris) then raise exception 'Bayar QRIS untuk booth sedang ditutup'; end if;
  if not exists (select 1 from kk_members where user_id = auth.uid()) then raise exception 'Masuk sebagai member Kolam Koi dulu'; end if;
  if not booth__bukti_ok(p_proof) then raise exception 'Berkas bukti tidak sah'; end if;
  if not exists (select 1 from storage.objects where bucket_id = 'booth-bukti' and name = p_proof) then
    raise exception 'Foto bukti belum terunggah'; end if;
  if exists (select 1 from booth_tickets where proof_path = p_proof) then raise exception 'Bukti ini sudah dipakai'; end if;
  perform pg_advisory_xact_lock(hashtextextended('booth-qris:' || auth.uid()::text, 0));
  if (select count(*) from booth_tickets where member_id = auth.uid() and status = 'menunggu') >= 3 then
    raise exception 'Masih ada 3 bukti yang menunggu dicek kasir';
  end if;
  if p_variant is null and jsonb_array_length(booth__produk(false)) > 0 then raise exception 'Muat ulang halaman, lalu pilih produk booth'; end if;
  v_harga := st.price_rupiah;
  if p_variant is not null then
    select x->>'name', (x->>'price')::int into v_nama, v_harga from jsonb_array_elements(booth__produk(false)) x
     where (x->>'id')::bigint = p_variant;
    if v_harga is null then raise exception 'Produk booth ini tidak dijual'; end if;
    v_gaya := booth__gaya_varian(p_variant);
  end if;
  insert into booth_tickets(code, method, status, member_id, amount, proof_path, created_by, layouts, note, variant_id)
  values (booth__ticket_code(), 'qris', 'menunggu', auth.uid(), v_harga, p_proof, auth.uid(), v_gaya, v_nama, p_variant)
  returning * into t;
  return booth__ticket_out(t);
end $$;

create or replace function public.booth_qris_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  return coalesce((select jsonb_agg(x.j order by x.urut, x.w) from (
    select case when t.status = 'menunggu' then 0 else 1 end urut,
           case when t.status = 'menunggu' then extract(epoch from t.created_at) else -extract(epoch from t.decided_at) end w,
           jsonb_build_object('id', t.id, 'status', t.status, 'amount', t.amount, 'proof_path', t.proof_path,
             'note', t.note, 'created_at', t.created_at, 'decided_at', t.decided_at,
             'ipad', t.kiosk_device is not null, 'code', case when t.kiosk_device is not null then t.code end,
             'nota', t.kiosk_device is not null or t.variant_id is not null or jsonb_array_length(booth__produk(false)) > 0, 'produk', t.note,
             'nickname', m.nickname, 'phone4', right(m.phone, 4),
             'by_name', (select s.name from kk_staff s where s.user_id = t.decided_by)) j
      from booth_tickets t left join kk_members m on m.user_id = t.member_id
     where t.method = 'qris' and (t.status = 'menunggu' or t.decided_at > now() - interval '24 hours')
     order by 1, 2 limit 100) x), '[]'::jsonb);
end $$;

create or replace function public.booth_qris_decide(p_id uuid, p_ok boolean, p_note text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t booth_tickets; v_old jsonb; v_note text := trim(coalesce(p_note, ''));
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  select * into t from booth_tickets where id = p_id and method = 'qris' for update;
  if t.id is null then raise exception 'Bukti tidak ada'; end if;
  if t.status <> 'menunggu' then raise exception 'Bukti ini sudah diputuskan'; end if;
  if t.member_id = auth.uid() then raise exception 'Tidak boleh memeriksa bukti milik sendiri'; end if;
  -- QRIS dari iPad: akun kru yang membuatnya (login di iPad) tidak boleh menerima sendiri; kasir yang melihat uang masuk.
  if t.kiosk_device is not null and t.created_by = auth.uid() then raise exception 'Pembayaran dari iPad diterima akun kasir, bukan akun iPad'; end if;
  if p_ok is null then raise exception 'Pilih terima atau tolak'; end if;
  -- Terima QRIS = uang masuk toko: wajib foto bukti kasir + nota lunas (booth_qris_terima). Di sini hanya tolak.
  -- Selama ada produk booth aktif, tiket lama tanpa produk juga lewat booth_qris_terima (produk dicari dari namanya).
  -- Hanya mode tanpa produk sama sekali (harga umum) yang boleh diterima di sini.
  if p_ok and (t.kiosk_device is not null or t.variant_id is not null or jsonb_array_length(booth__produk(false)) > 0) then
    raise exception 'Terima QRIS booth harus dengan foto bukti kasir. Muat ulang aplikasi kasir.';
  end if;
  if not p_ok and length(v_note) not between 3 and 200 then raise exception 'Tulis alasan penolakan (3-200 huruf)'; end if;
  if length(v_note) > 200 then raise exception 'Catatan paling panjang 200 huruf'; end if;
  v_old := to_jsonb(t);
  update booth_tickets set status = case when p_ok then 'siap' else 'ditolak' end, note = v_note,
         decided_by = auth.uid(), decided_at = now()
   where id = p_id returning * into t;
  perform pos__audit('booth_tickets', p_id::text, case when p_ok then 'terima' else 'tolak' end, v_old, to_jsonb(t));
  return jsonb_build_object('id', t.id, 'status', t.status);
end $$;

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
