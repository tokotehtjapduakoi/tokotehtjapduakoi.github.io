-- Strip foto punya dua harga (pemilik 26 Des 2026: "harga yang strip itu khusus yang 1 strip", "masukkin aja 1 kolom harga lagi", "keep yang 2 strip").
-- "Strip Foto" (Rp25.000) = 1 strip. "Strip Foto Kembar" (Rp38.000) = 2 strip, ditandai isi 'kembar'. Harganya diubah pemilik di Pemilik > Atur.
-- Meja cetak diberi tahu jumlah stripnya. Pasang SETELAH booth.js dan meja.js versi ini naik. Aman diulang (harga pemilik tidak ditimpa). Batal: strip-kembar-batal.sql
begin;
do $$
declare v_item bigint := (select kasir_item_id from booth_settings where id = 1); v bigint; v_isi jsonb := '["strip2","strip3","strip4","kembar"]';
begin
  if v_item is null then raise exception 'Item kasir iPadBooth belum ada'; end if;
  select id into v from pos_variants where item_id = v_item and name = 'Strip Foto Kembar' order by id limit 1;
  if v is null then
    insert into pos_variants(item_id, name, price, active) values (v_item, 'Strip Foto Kembar', 38000, true) returning id into v;
    insert into pos_price_history(variant_id, price) values (v, 38000);
  else update pos_variants set active = true where id = v; end if;
  update booth_settings set kasir_variants = kasir_variants || jsonb_build_object(v::text, v_isi),
    variant_points = jsonb_build_object(v::text, 45) || variant_points where id = 1;
end $$;
create or replace function public.booth_antre_ambil(p_alat text, p_cabang int, p_mm int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_c int := booth__antre_cabang(p_cabang); t booth_antre; v_no int;
begin
  select no into v_no from booth_meja where cabang_id = v_c and mm = p_mm and alat = p_alat for update;
  if not found then raise exception 'Printer sedang dipegang alat lain'; end if;
  update booth_meja set dilihat = now() where cabang_id = v_c and mm = p_mm and no = v_no;
  -- masih 'diambil' padahal meja meminta tugas baru = percobaan sebelumnya terputus
  update booth_antre set status = 'cek' where cabang_id = v_c and mm = p_mm and status = 'diambil' and printer = v_no;
  update booth_antre set status = 'diambil', alat = p_alat, printer = v_no, diambil_pada = now()
   where id = (select id from booth_antre where cabang_id = v_c and mm = p_mm and status = 'menunggu' and (bit is not null or mm = 102) order by dibuat, id limit 1 for update skip locked)
  returning * into t;
  if t.id is null then return null; end if;
  if t.mm = 102 then return (select jsonb_build_object('id', t.id, 'nomor', t.huruf || '-' || t.urut, 'mm', 102, 'lembar', t.sisa, 'layout', m.layout, 'foto', m.photo_path, 'r2', m.photo_sig = 'r2',
      'strip', case when m.layout like 'strip%' then case when exists (select 1 from booth_sessions s join booth_tickets k on k.id = s.ticket_id where s.id = t.session_id and 'kembar' = any(k.layouts)) then 2 else 1 end end)
    from (select 1) x left join booth_memories m on m.session_id = t.session_id and m.revoked_at is null and m.purged_at is null); end if; -- foto dicabut tamu: 'foto' kosong
  return jsonb_build_object('id', t.id, 'nomor', t.huruf || '-' || t.urut, 'mm', t.mm, 'tinggi', t.tinggi, 'lembar', t.sisa,
    'bit', replace(encode(t.bit, 'base64'), E'\n', ''));
end $$;
commit;
