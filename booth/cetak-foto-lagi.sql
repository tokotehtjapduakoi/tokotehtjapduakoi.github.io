-- Cetak tambahan strip dan 4R (pemilik 29 Des 2026: "Gas aja sih"): Rp10.000 sekali cetak, tamu mendapat cetakan yang sama dengan yang dibeli
-- (1 strip, 2 strip, atau 4R). Harga dan "Dijual" diatur di Pemilik Booth, Harga dan pengaturan. Sengaja belum dijual saat dipasang:
-- booth.js lama mengira item ini harga strip/4R, jadi nyalakan "Dijual" setelah iPad memakai versi baru. Aman diulang. Batal: cetak-foto-lagi-batal.sql
begin;
do $$
declare v_item bigint := (select kasir_item_id from booth_settings where id = 1); p record; v bigint;
begin
  if v_item is null then raise exception 'Item kasir iPadBooth belum ada'; end if;
  for p in select * from (values ('Tambah cetak strip', '["cetak","strip2","strip3","strip4"]'::jsonb), ('Tambah cetak 4R', '["cetak","single"]'::jsonb)) as t(nama, isi) loop
    if exists (select 1 from pos_variants where item_id = v_item and name = p.nama) then continue; end if;
    insert into pos_variants(item_id, name, price, active) values (v_item, p.nama, 10000, false) returning id into v;
    insert into pos_price_history(variant_id, price) values (v, 10000);
    update booth_settings set kasir_variants = kasir_variants || jsonb_build_object(v::text, p.isi) where id = 1;
  end loop;
end $$;
commit;
