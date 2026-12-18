-- Batal Tahap 31: pos_preorder_create 5 argumen & pos_preorder_status versi Tahap 25 (sama persis), hapus pos_preorder_phone
-- dan kolom phone/promo_ok (nomor WA yang tersimpan ikut terhapus).
begin;
drop function if exists public.pos_preorder_phone(bigint);
drop function if exists public.pos_preorder_create(jsonb, text, text, text, text, text, boolean);
create or replace function public.pos_preorder_create(p_lines jsonb, p_name text, p_table text default null,
    p_device text default null, p_client_id text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_alfa constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_dev text := coalesce(p_device, ''); v_cid uuid; v_code text; v_name text; v_lines jsonb := '[]';
  e jsonb; v_vid bigint; v_qty int; v_total int := 0; v_ids bigint[]; v_has boolean; v_label text;
  v_price int; v_rp int := 0; v_sold bigint[]; b bytea; k int; n int; v_h json; v_ip text; v_iph text;
begin
  if v_dev !~ '^[A-Za-z0-9_-]{16,64}$'
     or coalesce(p_client_id, '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'Halaman perlu dimuat ulang';
  end if;
  v_cid := p_client_id::uuid;
  select code, est_total into v_code, v_price from pos_preorders where client_id = v_cid;
  if found then return jsonb_build_object('code', v_code, 'total', v_price); end if;

  -- Validasi dulu (tanpa kunci). Nama: buang karakter format/bidi/lebar-nol, kontrol jadi spasi, rapikan spasi.
  v_name := regexp_replace(coalesce(p_name, ''),
    '[­؀-؅؜۝܏᠎​-‏‪-‮⁠-⁤⁦-⁯﻿￹-￻\U000E0001-\U000E007F]', '', 'g');
  v_name := regexp_replace(trim(regexp_replace(v_name, '[[:cntrl:]]', ' ', 'g')), '\s+', ' ', 'g');
  if char_length(v_name) < 2 or char_length(v_name) > 30 then raise exception 'Isi nama 2 sampai 30 huruf'; end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) = 0 or jsonb_array_length(p_lines) > 10 then
    raise exception 'Pilih 1 sampai 10 menu';
  end if;
  v_sold := pos__sold_out();
  for e in select x from jsonb_array_elements(p_lines) x loop
    if jsonb_typeof(e) <> 'object' or coalesce(e->>'variant_id', '') !~ '^[0-9]{1,12}$'
       or coalesce(e->>'qty', '') !~ '^[0-9]{1,2}$' then
      raise exception 'Menu tidak valid, muat ulang halaman';
    end if;
    v_vid := (e->>'variant_id')::bigint; v_qty := (e->>'qty')::int;
    if v_qty < 1 or v_qty > 20 then raise exception 'Menu tidak valid, muat ulang halaman'; end if;
    select i.has_options, i.name || ' ' || x.name, x.price into v_has, v_label, v_price
      from pos_variants x join pos_items i on i.id = x.item_id where x.id = v_vid and x.active and i.active;
    if not found then raise exception 'Menu tidak valid, muat ulang halaman'; end if;
    if v_vid = any(v_sold) then raise exception '% sedang habis, pilih menu lain', v_label; end if;
    -- pilihan: id unik, aktif, milik menu yang memakai pilihan, satu per grup single (sama dengan pos_checkout)
    v_ids := '{}';
    if jsonb_typeof(e->'options') is not null and jsonb_typeof(e->'options') <> 'null' then
      if jsonb_typeof(e->'options') <> 'array' or jsonb_array_length(e->'options') > 10
         or exists (select 1 from jsonb_array_elements(e->'options') o where jsonb_typeof(o) <> 'number' or o::text !~ '^[0-9]{1,12}$') then
        raise exception 'Pilihan tidak valid, muat ulang halaman';
      end if;
      select coalesce(array_agg(distinct o::text::bigint), '{}') into v_ids from jsonb_array_elements(e->'options') o;
      if cardinality(v_ids) <> jsonb_array_length(e->'options') then raise exception 'Pilihan tidak valid, muat ulang halaman'; end if;
    end if;
    if cardinality(v_ids) > 0 then
      if not v_has or (select count(*) from pos_options where id = any(v_ids) and active) <> cardinality(v_ids) then
        raise exception 'Pilihan tidak valid, muat ulang halaman';
      end if;
      if exists (select 1 from pos_options where id = any(v_ids) and single group by grp having count(*) > 1) then
        raise exception 'Pilih satu saja per grup pilihan';
      end if;
      select array_agg(id order by sort, id) into v_ids from pos_options where id = any(v_ids);
    end if;
    v_total := v_total + v_qty;
    v_rp := v_rp + v_qty * (v_price + (select coalesce(sum(price), 0) from pos_options where id = any(v_ids)));
    v_lines := v_lines || jsonb_build_array(jsonb_build_object('variant_id', v_vid, 'qty', v_qty)
      || case when cardinality(v_ids) > 0 then jsonb_build_object('options', to_jsonb(v_ids)) else '{}'::jsonb end);
  end loop;
  if v_total > 20 then raise exception 'Maksimal 20 item per pesanan'; end if;

  -- IP pemanggil (dari PostgREST), disimpan hanya sebagai hash.
  begin
    v_h := nullif(current_setting('request.headers', true), '')::json;
  exception when others then v_h := null;
  end;
  -- hanya cf-connecting-ip (diisi Cloudflare di depan Supabase, tidak bisa dipalsukan klien); tanpa header = lewati batas IP
  v_ip := trim(coalesce(v_h->>'cf-connecting-ip', ''));
  if v_ip <> '' then v_iph := encode(digest(v_ip, 'sha256'), 'hex'); end if;

  -- satu per satu: batas & keunikan kode tepat walau banyak HP mengirim bersamaan
  perform pg_advisory_xact_lock(hashtext('pos_preorder_create'));
  select code, est_total into v_code, v_price from pos_preorders where client_id = v_cid;
  if found then return jsonb_build_object('code', v_code, 'total', v_price); end if;
  -- bersih-bersih murah: paling banyak 20 baris > 3 hari per pesanan baru
  delete from pos_preorders where id in (select id from pos_preorders where created_at < now() - interval '3 days'
                                          order by created_at limit 20);
  if (select count(*) from pos_preorders where created_at > now() - interval '10 minutes' and rejected_at is null) >= 60 then
    raise exception 'Sedang ramai, pesan langsung ke kasir ya';
  end if;
  if (select count(*) from pos_preorders p where p.device = v_dev and pos__po_hidup(p)) >= 3 then
    raise exception 'Masih ada 3 pesanan menunggu dari HP ini. Selesaikan dulu ya';
  end if;
  if (select count(*) from pos_preorders where device = v_dev and created_at > now() - interval '1 hour') >= 6 then
    raise exception 'Terlalu banyak pesanan dari HP ini. Pesan langsung ke kasir ya';
  end if;
  -- per IP (Wi-Fi/NAT bisa dipakai banyak pelanggan asli): 5 belum bayar sekaligus; per jam hanya yang gagal
  -- (ditolak atau kedaluwarsa tanpa bayar) yang dihitung, maks 6
  if v_iph is not null then
    if (select count(*) from pos_preorders p where p.ip_hash = v_iph and p.paid_claimed_at is null and pos__po_hidup(p)) >= 5 then
      raise exception 'Masih ada 5 pesanan belum dibayar dari jaringan ini. Selesaikan dulu ya';
    end if;
    if (select count(*) from pos_preorders p where p.ip_hash = v_iph and p.created_at > now() - interval '1 hour'
          and (p.rejected_at is not null
               or (p.taken_at is null and p.paid_claimed_at is null and p.created_at <= now() - interval '15 minutes'))) >= 6 then
      raise exception 'Terlalu banyak pesanan batal dari jaringan ini. Pesan langsung ke kasir ya';
    end if;
  end if;

  -- kode 4 huruf acak seragam (tanpa I/L/O/0/1), unik di antara semua pesanan 24 jam terakhir
  loop
    v_code := '';
    while char_length(v_code) < 4 loop
      b := gen_random_bytes(8);
      for k in 0..7 loop
        n := get_byte(b, k);
        if n < 248 and char_length(v_code) < 4 then v_code := v_code || substr(v_alfa, n % 31 + 1, 1); end if;
      end loop;
    end loop;
    exit when not exists (select 1 from pos_preorders where code = v_code and created_at > now() - interval '24 hours');
  end loop;
  insert into pos_preorders(code, name, table_no, lines, device, client_id, est_total, ip_hash)
  values (v_code, v_name, '', v_lines, v_dev, v_cid, v_rp, v_iph);
  return jsonb_build_object('code', v_code, 'total', v_rp);
end $$;
revoke execute on function public.pos_preorder_create(jsonb, text, text, text, text) from public;
grant execute on function public.pos_preorder_create(jsonb, text, text, text, text) to anon, authenticated;

create or replace function public.pos_preorder_status(p_code text, p_device text default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('status',
             case when p.rejected_at is not null then 'ditolak' when p.taken_at is not null then 'diterima'
                  when pos__po_hidup(p) then case when p.paid_claimed_at is null then 'menunggu_bayar' else 'menunggu_cek' end
                  else 'kedaluwarsa' end,
             'reason', case when p.rejected_at is not null then p.reject_reason end)
           || case when p.taken_at is not null and p.rejected_at is null and p.claim_code is not null
                        and p_device is not null and p.device is not null and p.device = p_device
                   then jsonb_build_object('claim_code', p.claim_code) else '{}'::jsonb end
      from pos_preorders p where p.code = upper(trim(coalesce(p_code, ''))) and p.created_at > now() - interval '1 day'
     order by p.id desc limit 1), jsonb_build_object('status', 'kedaluwarsa', 'reason', null))
$$;
revoke execute on function public.pos_preorder_status(text, text) from public;
grant execute on function public.pos_preorder_status(text, text) to anon, authenticated;

alter table public.pos_preorders drop column if exists phone;
alter table public.pos_preorders drop column if exists promo_ok;
commit;
