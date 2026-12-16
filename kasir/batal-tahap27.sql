-- Batal Tahap 27: pos_checkout & pos_aturan_tutup versi Tahap 25/26, hapus cek promo dan sakelar member_di_kasir.
-- Kolom pos_notas.promo / promo_diskon dibiarkan (riwayat nota tetap utuh).
begin;

create or replace function public.pos_checkout(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_now timestamptz := now();
  v_id uuid;
  v_device text := p->>'device';
  v_offline boolean;
  v_client_at timestamptz;
  v_photo text := nullif(trim(p->>'photo_path'), '');
  v_voucher text := nullif(upper(trim(p->>'voucher_code')), '');
  v_total int;
  v_cashier uuid;
  v_dev pos_devices;
  v_held boolean := false;
  v_shift bigint;
  e record;
  v_var record;
  v_price int;
  v_lines jsonb := '[]'::jsonb;
  v_first jsonb; v_vjenis text; v_vitem text; v_diff int;
  v_sub int;
  v_paid int;
  v_disc pos_discounts;
  v_disc_amt int := 0;
  v_server int;
  v_method pos_pay_methods;
  v_po_id bigint; -- pesanan online (pos_preorders dibuat lebih bawah di berkas ini, jadi bukan tipe baris)
  v_cash int;
  v_change int;
  v_phone text;
  v_code text;
  v_day date;
  v_seq int;
  v_no text;
  v_constraint text;
  v_kk_total int;
  v_test boolean := coalesce((p->>'test')::boolean, false);
  v_opt_ids bigint[];
  v_opt_label text;
  v_opt_price int;
  v_cash_part int := coalesce(nullif(p->>'cash_part', '')::int, 0);
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if coalesce(p->>'id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'ID nota tidak valid';
  end if;
  v_id := (p->>'id')::uuid;
  v_offline := coalesce((p->>'offline')::boolean, false);
  v_client_at := (p->>'client_at')::timestamptz;
  v_total := (p->>'total')::int;

  -- Idempoten: kiriman ulang (id sama, kasir sama) mengembalikan hasil yang sama tanpa perubahan.
  perform pg_advisory_xact_lock(hashtextextended('pos_checkout:' || v_id::text, 0));
  select cashier into v_cashier from pos_notas where id = v_id;
  if found then
    if v_cashier is distinct from v_uid then raise exception 'ID nota sudah dipakai'; end if;
    return pos__nota_out(v_id);
  end if;

  if v_client_at is null then raise exception 'Waktu nota kosong'; end if;
  if v_client_at > v_now + interval '5 minutes' then raise exception 'Jam HP tidak sesuai, periksa jam HP'; end if;
  -- Nota online dibuat saat ini juga: jam HP harus dalam 5 menit dari jam server.
  if not v_offline and v_client_at < v_now - interval '5 minutes' then
    raise exception 'Jam HP tidak sesuai, periksa jam HP';
  end if;
  if v_client_at < v_now - interval '3 days' then
    raise exception 'Nota lebih dari 3 hari, laporkan ke pemilik';
  end if;

  -- Perangkat: harus disetujui. Nota offline yang dibuat sebelum HP dicabut tetap diterima tapi ditahan.
  if pos__device_status(v_device) <> 'approved' then
    select * into v_dev from pos_devices where id = v_device;
    if v_offline and v_dev.approved_at is not null and v_dev.revoked_at is not null
       and v_client_at < v_dev.revoked_at then
      v_held := true;
    else
      raise exception 'Perangkat belum disetujui pemilik';
    end if;
  end if;

  -- Nota uji: HP ini sedang mode uji pada jam nota dibuat (offline pun dicek dengan jam nota).
  if v_test then
    if not exists (select 1 from pos_devices where id = v_device and v_client_at >= test_from and v_client_at < test_until) then
      raise exception 'Mode uji sudah berakhir';
    end if;
    if v_held then raise exception 'Perangkat belum disetujui pemilik'; end if;
    if nullif(upper(trim(p->>'voucher_code')), '') is not null then raise exception 'Voucher tidak bisa dipakai di mode uji'; end if;
  end if;

  -- Online: shift terbuka kasir. Offline: shift kasir yang berlaku pada client_at (boleh sudah tertutup).
  -- Baris shift dikunci key share supaya penutupan bersamaan tidak menyelinap.
  if v_offline then
    select id into v_shift from pos_shifts
     where cashier = v_uid and opened_at <= v_client_at and (closed_at is null or closed_at >= v_client_at)
     order by opened_at desc, id desc limit 1 for key share;
    if v_shift is null then raise exception 'Tidak ada shift saat nota dibuat'; end if;
  else
    select id into v_shift from pos_shifts where cashier = v_uid and closed_at is null
     order by opened_at desc, id desc limit 1 for key share;
    if v_shift is null then raise exception 'Buka shift dulu'; end if;
  end if;

  -- Foto bukti: wajib, di folder kasir sendiri, sudah terunggah, belum dipakai nota lain.
  if v_photo is null then raise exception 'Foto bukti wajib'; end if;
  if not pos__photo_ok(v_photo) then
    raise exception 'Foto bukti tidak ditemukan';
  end if;
  if pos__photo_used(v_photo, false) then
    raise exception 'Foto bukti sudah dipakai nota lain';
  end if;

  -- Baris: harga dari server. Online = harga sekarang; offline = harga yang berlaku pada client_at.
  if jsonb_typeof(p->'lines') is distinct from 'array' or jsonb_array_length(p->'lines') = 0 then
    raise exception 'Keranjang kosong';
  end if;
  for e in select (x->>'variant_id')::bigint as vid, (x->>'qty')::int as qty, x->'options' as opts,
                  left(regexp_replace(trim(coalesce(x->>'note', '')), '\s+', ' ', 'g'), 60) as note
             from jsonb_array_elements(p->'lines') with ordinality as t(x, i) order by i loop
    if e.qty is null or e.qty <= 0 or e.qty > 999 then raise exception 'Jumlah item tidak valid'; end if;
    select x.name as vname, x.price, x.active and i.active as active, i.name as iname, i.has_options into v_var
      from pos_variants x join pos_items i on i.id = x.item_id where x.id = e.vid;
    if not found then raise exception 'Menu tidak ada, muat ulang menu'; end if;
    if v_offline then
      select h.price into v_price from pos_price_history h
       where h.variant_id = e.vid and h.valid_from <= v_client_at order by h.valid_from desc limit 1;
      v_price := coalesce(v_price, v_var.price);
    else
      if not v_var.active then raise exception 'Menu sudah tidak dijual, muat ulang menu'; end if;
      v_price := v_var.price;
    end if;
    -- Pilihan pesanan: id unik, ada (aktif, atau nota offline), menu memakai pilihan, satu per grup single.
    -- shortcut: nota offline memakai harga pilihan sekarang (tanpa riwayat harga pilihan); bila nanti harga pilihan sering berubah, tambah riwayat.
    v_opt_ids := '{}'; v_opt_label := ''; v_opt_price := 0;
    if e.opts is not null and jsonb_typeof(e.opts) <> 'null' then
      if jsonb_typeof(e.opts) <> 'array' or jsonb_array_length(e.opts) > 10 then raise exception 'Pilihan pesanan tidak valid'; end if;
      if exists (select 1 from jsonb_array_elements(e.opts) o where jsonb_typeof(o) <> 'number' or o::text !~ '^[0-9]{1,12}$') then
        raise exception 'Pilihan pesanan tidak valid';
      end if;
      select coalesce(array_agg(distinct o::text::bigint), '{}') into v_opt_ids from jsonb_array_elements(e.opts) o;
      if cardinality(v_opt_ids) <> jsonb_array_length(e.opts) then raise exception 'Pilihan pesanan tidak valid'; end if;
    end if;
    if cardinality(v_opt_ids) > 0 then
      if not v_var.has_options then raise exception 'Menu ini tanpa pilihan pesanan, muat ulang menu'; end if;
      if (select count(*) from pos_options where id = any(v_opt_ids) and (active or v_offline)) <> cardinality(v_opt_ids) then
        raise exception 'Pilihan pesanan sudah tidak ada, muat ulang menu';
      end if;
      if exists (select 1 from pos_options where id = any(v_opt_ids) and single group by grp having count(*) > 1) then
        raise exception 'Pilih satu saja per grup pilihan';
      end if;
      select coalesce(sum(price), 0), string_agg(name, ', ' order by sort, id), array_agg(id order by sort, id)
        into v_opt_price, v_opt_label, v_opt_ids from pos_options where id = any(v_opt_ids);
    end if;
    v_lines := v_lines || jsonb_build_object('variant_id', e.vid, 'item_name', v_var.iname,
      'variant_name', v_var.vname, 'qty', e.qty, 'price', v_price + v_opt_price, 'free', false,
      'options', coalesce(v_opt_label, ''), 'option_ids', to_jsonb(v_opt_ids), 'note', e.note);
  end loop;

  -- Voucher TK-: online saja; satu porsi dari baris pertama menjadi gratis.
  if v_voucher is not null then
    if v_offline then raise exception 'Voucher tidak bisa dipakai saat offline'; end if;
    -- dipakai (kk__use_voucher, jalur voucher satu-satunya) setelah nomor nota dibuat, di bawah;
    -- di sini hanya dicek supaya baris gratis tidak dihitung untuk voucher yang tidak ada
    if not exists (select 1 from kk_exchanges where code = v_voucher and kind in ('hadiah','bonus') and used_at is null) then
      raise exception 'Voucher tidak ada atau sudah dipakai';
    end if;
    v_first := v_lines->0;
    -- Tahap 23: voucher harus cocok dengan barang di baris pertama (voucher roti tidak boleh menggratiskan teh).
    select item into v_vitem from kk_exchanges where code = v_voucher;
    v_vjenis := pos__voucher_jenis(v_vitem);
    if v_vjenis = 'booth' and coalesce(v_first->>'variant_name', '') !~* 'struk kenangan' then
      raise exception 'Voucher ini untuk Struk Kenangan: ketuk iPadBooth · Struk Kenangan paling dulu';
    elsif v_vjenis = 'roti' and v_first->>'item_name' <> 'Roti (hadiah)' then
      raise exception 'Voucher ini untuk roti: ketuk Roti (hadiah) paling dulu';
    elsif v_vjenis = 'minuman' and (coalesce(v_first->>'variant_name', '') ~* '^size l|struk kenangan' or v_first->>'item_name' = 'Roti (hadiah)'
                                    or v_first->>'item_name' ~* 'ipadbooth') then
      raise exception 'Voucher ini untuk 1 minuman SIZE M: ketuk minuman SIZE M (atau Es teh (hadiah)) paling dulu';
    elsif v_vjenis = 'upgrade' then
      if coalesce(v_first->>'variant_name', '') !~* '^size l' then
        raise exception 'Voucher Upgrade: ketuk minuman SIZE L paling dulu';
      end if;
      select vl.price - vm.price into v_diff from pos_variants vl
        join pos_variants vm on vm.item_id = vl.item_id and vm.name ~* '^size m' and vm.active
       where vl.id = (v_first->>'variant_id')::bigint order by vm.id limit 1;
      if v_diff is null or v_diff <= 0 then raise exception 'Voucher Upgrade: menu ini tidak punya SIZE M untuk dibandingkan'; end if;
    end if;
    if (v_first->>'qty')::int = 1 then
      v_lines := v_lines - 0;
    else
      v_lines := jsonb_set(v_lines, '{0,qty}', to_jsonb((v_first->>'qty')::int - 1));
    end if;
    if v_vjenis = 'upgrade' then -- hanya selisih SIZE L - SIZE M yang gratis; pembeli membayar harga SIZE M
      v_lines := v_lines || (v_first || jsonb_build_object('qty', 1, 'price', greatest((v_first->>'price')::int - v_diff, 0),
        'variant_name', (v_first->>'variant_name') || ' (upgrade voucher)'));
    else
      v_lines := v_lines || (v_first || jsonb_build_object('qty', 1, 'price', 0, 'free', true));
    end if;
  end if;

  select coalesce(sum(l.qty * l.price), 0), count(*) filter (where not l.free) into v_sub, v_paid
    from jsonb_to_recordset(v_lines) as l(qty int, price int, free boolean);

  if p->>'discount_id' is not null then
    select * into v_disc from pos_discounts
     where id = (p->>'discount_id')::bigint and (active or v_offline);
    if not found then raise exception 'Diskon tidak ada'; end if;
    if not pos__disc_hour_ok(v_disc.hour_from, v_disc.hour_to, v_client_at) then
      raise exception 'Diskon % hanya berlaku jam %.00-%.00', v_disc.name, v_disc.hour_from, v_disc.hour_to;
    end if;
    v_disc_amt := case v_disc.kind when 'persen' then (v_sub::bigint * v_disc.value / 100)::int
                                   else least(v_disc.value, v_sub) end;
  end if;
  v_server := v_sub - v_disc_amt;

  if v_total is null or v_total < 0 then raise exception 'Total tidak valid'; end if;
  if v_total = 0 and v_paid > 0 then raise exception 'Total tidak boleh 0'; end if;
  if not v_offline and v_total <> v_server then raise exception 'Harga berubah, muat ulang menu'; end if;

  select * into v_method from pos_pay_methods where id = (p->>'method_id')::bigint and (active or v_offline);
  if not found then raise exception 'Metode bayar tidak ada'; end if;
  -- Bayar campur: sebagian tunai (tepat, tanpa kembalian) + sisanya metode non-tunai ini.
  if v_cash_part < 0 then raise exception 'Bagian tunai tidak valid'; end if;
  if v_cash_part > 0 then
    if v_method.kind = 'tunai' then raise exception 'Bayar campur: pilih QRIS atau transfer untuk sisanya'; end if;
    if v_cash_part >= v_total then raise exception 'Bagian tunai harus lebih kecil dari total'; end if;
  end if;
  -- Pesanan online (preorder_id, opsional; kasir lama/antrean lama tanpa kunci ini tetap jalan): sudah diterima kasir,
  -- dibayar pelanggan lewat QRIS -> metode harus QRIS penuh (tanpa bagian tunai).
  if nullif(p->>'preorder_id', '') is not null then
    if (p->>'preorder_id') !~ '^[0-9]{1,18}$' then raise exception 'Pesanan online tidak valid'; end if;
    select id into v_po_id from pos_preorders where id = (p->>'preorder_id')::bigint
       and taken_at is not null and rejected_at is null for update;
    if v_po_id is null then
      raise exception 'Pesanan online belum diterima kasir';
    end if;
    if v_method.kind is distinct from 'qris' or v_cash_part > 0 then
      raise exception 'Pesanan online sudah dibayar QRIS: pilih metode QRIS';
    end if;
  end if;
  if v_method.kind = 'tunai' then
    v_cash := (p->>'cash_received')::int;
    if v_cash is null or v_cash < v_total then raise exception 'Uang diterima kurang dari total'; end if;
    v_change := v_cash - v_total;
  end if;

  -- Nomor HP pelanggan -> 62...
  v_phone := regexp_replace(coalesce(p->>'customer_phone', ''), '\D', '', 'g');
  if v_phone = '' then
    v_phone := null;
  else
    if v_phone like '0%' then v_phone := '62' || substr(v_phone, 2);
    elsif v_phone like '8%' then v_phone := '62' || v_phone; end if;
    if v_phone !~ '^62[0-9]{8,13}$' then raise exception 'Nomor HP pelanggan tidak valid'; end if;
  end if;

  -- Total untuk Kolam Koi: tidak pernah melebihi hitungan server (nota offline boleh beda,
  -- tapi tarikan kartu tidak ikut membesar). Total tersimpan di nota tetap uang yang diterima.
  v_kk_total := case when v_test then 0 else least(v_total, v_server) end;  -- nota uji: tanpa kartu

  -- Kode klaim (dibuat HP): wajib bila ada total untuk Kolam Koi.
  if v_kk_total > 0 then
    v_code := upper(regexp_replace(coalesce(p->>'code', ''), '[\s-]', '', 'g'));
    if v_code !~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$' then raise exception 'Kode klaim tidak valid'; end if;
  end if;

  v_day := (v_now at time zone 'Asia/Makassar')::date;
  if v_test then
    -- nomor nota uji terpisah (U...), urutan nota asli K... tidak loncat
    v_no := 'U' || to_char(v_day, 'YYMMDD') || '-' || upper(substr(replace(v_id::text, '-', ''), 1, 6));
  else
    insert into pos_counters(day, seq) values (v_day, 1)
    on conflict (day) do update set seq = pos_counters.seq + 1
    returning seq into v_seq;
    v_no := 'K' || to_char(v_day, 'YYMMDD') || '-' || case when v_seq < 1000 then lpad(v_seq::text, 3, '0') else v_seq::text end;
  end if;

  insert into pos_notas(id, no, cashier, device, shift_id, client_at, received_at, offline, subtotal, discount_id,
    discount_amt, total, server_total, price_mismatch, method_id, cash_received, change, photo_path,
    customer_phone, voucher_code, held, discount_inactive, method_inactive, status, cash_part, customer_name)
  values (v_id, v_no, v_uid, v_device, v_shift, v_client_at, v_now, v_offline, v_sub, v_disc.id,
    v_disc_amt, v_total, v_server, v_total <> v_server, v_method.id, v_cash, v_change, v_photo,
    v_phone, v_voucher, v_held, coalesce(not v_disc.active, false), not v_method.active,
    case when v_test then 'uji' else 'lunas' end, v_cash_part,
    left(regexp_replace(trim(coalesce(p->>'customer_name', '')), '\s+', ' ', 'g'), 30));

  if v_po_id is not null then
    -- kode klaim kartu koi (sama dengan QR struk) disimpan supaya HP pemesan bisa melihatnya (Tahap 25)
    update pos_preorders set nota_id = coalesce(nota_id, v_id), claim_code = coalesce(claim_code, v_code) where id = v_po_id;
  end if;

  insert into pos_nota_lines(nota_id, variant_id, item_name, variant_name, qty, price, free, options, option_ids, note)
  select v_id, (x->>'variant_id')::bigint, x->>'item_name', x->>'variant_name', (x->>'qty')::int,
         (x->>'price')::int, (x->>'free')::boolean, coalesce(x->>'options', ''),
         coalesce((select array_agg(y::text::bigint) from jsonb_array_elements(x->'option_ids') y), '{}'),
         coalesce(x->>'note', '')
    from jsonb_array_elements(v_lines) with ordinality as t(x, i)
   order by t.i;

  -- Stok keluar sesuai resep (termasuk porsi gratis voucher). Menu tanpa resep tidak mengubah stok.
  -- Bahan pilihan pesanan (mis. extra shot) ikut keluar per porsi.
  insert into pos_stock_moves(ingredient_id, kind, qty, nota_id, by_user, at)
  select b.ingredient_id, 'jual', -sum(b.qty), v_id, v_uid, v_now
    from (select r.ingredient_id, r.qty * l.qty as qty
            from pos_nota_lines l join pos_recipes r on r.variant_id = l.variant_id
           where l.nota_id = v_id
          union all
          select o.ingredient_id, o.ingredient_qty * l.qty
            from pos_nota_lines l join pos_options o on o.id = any(l.option_ids)
           where l.nota_id = v_id and o.ingredient_id is not null) b
   where not v_test
   group by b.ingredient_id;

  if v_disc.id is not null then
    perform pos__audit('pos_notas', v_id::text, 'diskon', null,
      jsonb_build_object('no', v_no, 'discount_id', v_disc.id, 'name', v_disc.name, 'amount', v_disc_amt));
  end if;
  if v_voucher is not null then
    -- pakai voucher = transaksi: tercatat dengan nomor nota Kasir Koi ini (laporan voucher pemilik)
    perform kk__use_voucher(v_voucher, v_uid, v_no);
    perform pos__audit('pos_notas', v_id::text, 'voucher', null, jsonb_build_object('no', v_no, 'code', v_voucher));
  end if;

  -- Semua gratis (total 0): tidak ada kode klaim.
  if v_kk_total > 0 then
    begin
      insert into kk_receipts(nota, total, created_by, code_hash, bound_phone, expires_at, pos_nota_id, held)
      values (v_no, v_kk_total, v_uid, encode(extensions.digest(v_code, 'sha256'), 'hex'), v_phone,
              v_now + case when v_phone is not null then interval '7 days' else interval '24 hours' end, v_id, v_held);
    exception when unique_violation then
      get stacked diagnostics v_constraint = constraint_name;
      if v_constraint like '%code_hash%' then raise exception 'Kode bentrok, coba lagi'; end if;
      raise exception 'Nomor nota % sudah terdaftar di Kolam Koi', v_no;
    end;
  end if;

  return pos__nota_out(v_id);
end $$;

create or replace function public.pos_aturan_tutup(p jsonb default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k text;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if p is not null then
    if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
    for k in select jsonb_object_keys(p) loop
      if k not in ('tutup_menit', 'pesan_terakhir_menit') then raise exception 'Setelan % tidak dikenal', k; end if;
      if coalesce(p->>k, '') !~ '^[0-9]{1,3}$' or (p->>k)::int > 120 then raise exception 'Isi menit 0 sampai 120'; end if;
    end loop;
    update pos_settings set tutup_menit = coalesce((p->>'tutup_menit')::int, tutup_menit),
           pesan_terakhir_menit = coalesce((p->>'pesan_terakhir_menit')::int, pesan_terakhir_menit) where id = 1;
    perform pos__audit('pos_settings', '1', 'aturan_tutup', null, p);
  end if;
  return (select jsonb_build_object('tutup_menit', tutup_menit, 'pesan_terakhir_menit', pesan_terakhir_menit,
            'telat_menit', telat_menit, 'jam_tutup', pos__jam_tutup()) from pos_settings where id = 1);
end $$;
revoke execute on function public.pos_aturan_tutup(jsonb) from public, anon;
grant execute on function public.pos_aturan_tutup(jsonb) to authenticated;

drop function if exists public.pos_promo_cek(text, text, int);
drop function if exists public.pos__promo_pilih(jsonb, boolean);
alter table public.pos_settings drop column if exists member_di_kasir;

commit;
