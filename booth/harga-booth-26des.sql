-- Harga booth baru (pemilik 26 Des 2026, "Oke naik"). Berhenti bila harga di database bukan harga lama yang dikenal. Aman diulang. Batal: harga-booth-26des-batal.sql
begin;
do $$
declare v_item bigint := (select kasir_item_id from booth_settings where id = 1); h record; v_lama jsonb; v_baru jsonb;
begin
  for h in select * from (values
    ('Struk Kenangan 58 mm', 10000, 8000),
    ('Struk Hidup 58 mm', 13000, 10000),
    ('Struk Kenangan 80 mm', 12000, 10000),
    ('Struk Hidup 80 mm', 15000, 12000),
    ('Strip Foto', 25000, 18000),
    ('Foto 4R', 38000, 28000)) as x(nama, lama, baru) loop
    select to_jsonb(p) into v_lama from pos_variants p where p.item_id = v_item and p.name = h.nama for update;
    if v_lama is null then raise exception 'Paket % belum ada', h.nama; end if;
    continue when (v_lama->>'price')::int = h.baru;
    if (v_lama->>'price')::int <> h.lama then raise exception 'Harga % sudah diubah pemilik: %', h.nama, v_lama->>'price'; end if;
    update pos_variants set price = h.baru where id = (v_lama->>'id')::bigint returning to_jsonb(pos_variants) into v_baru;
    insert into pos_price_history(variant_id, price) values ((v_lama->>'id')::bigint, h.baru);
    perform pos__audit('pos_variants', v_lama->>'id', 'ubah', v_lama, v_baru);
  end loop;
end $$;
commit;
