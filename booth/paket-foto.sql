-- Paket kertas foto booth (harga pemilik, 26 Des 2026): Strip Foto Rp25.000 (satu lembar isi 2 strip kembar), Foto 4R Rp38.000. Foto Hidup sudah termasuk.
-- Isi paket menentukan kertas di booth.js (kertasDari): strip2-4 = strip kembar, single = 4R utuh.
-- Pasang SETELAH booth.js versi berkertas foto naik. Aman diulang (harga yang sudah diubah pemilik tidak ditimpa). Batal: paket-foto-batal.sql
begin;
do $$
declare v_item bigint := (select kasir_item_id from booth_settings where id = 1); p record; v bigint;
begin
  if v_item is null then raise exception 'Item kasir iPadBooth belum ada'; end if;
  for p in select * from (values
      ('Strip Foto', 25000, '["strip2","strip3","strip4"]'::jsonb, 30),
      ('Foto 4R',    38000, '["single"]'::jsonb,                   45)
    ) as t(nama, harga, isi, poin) loop
    v := null;
    select id into v from pos_variants where item_id = v_item and name = p.nama order by id limit 1;
    if v is not null and (select kasir_variants -> v::text from booth_settings where id = 1) = p.isi then continue; end if;
    if v is null then insert into pos_variants(item_id, name, price, active) values (v_item, p.nama, p.harga, true) returning id into v;
    else update pos_variants set price = p.harga, active = true where id = v; end if; -- "Strip Foto" lama (Rp15.000, semua gaya)
    insert into pos_price_history(variant_id, price) values (v, p.harga);
    update booth_settings set kasir_variants = kasir_variants || jsonb_build_object(v::text, p.isi),
      variant_points = variant_points || jsonb_build_object(v::text, p.poin) where id = 1;
  end loop;
end $$;
commit;
