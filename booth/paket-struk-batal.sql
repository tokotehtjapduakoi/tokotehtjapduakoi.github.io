-- Batalkan paket-struk.sql: kembali ke Struk Kenangan Rp10.000 (aktif) dan Struk Hidup Rp15.000 (nonaktif), harga live sejak 23 Des 2026.
-- Varian baru hanya dimatikan, tidak dihapus, supaya nota lama tetap utuh.
begin;
do $$
declare v_item bigint := (select kasir_item_id from booth_settings where id = 1); p record; v bigint;
begin
  update pos_variants set active = false where item_id = v_item and name in ('Struk Kenangan 80 mm', 'Struk Hidup 58 mm');
  for p in select * from (values ('Struk Kenangan 58 mm', 'Struk Kenangan', 10000, true, '["receipt"]'::jsonb, 10),
      ('Struk Hidup 80 mm', 'Struk Hidup', 15000, false, '["receipt","hidup"]'::jsonb, 15)) as t(nama, lama, harga, aktif, isi, poin) loop
    v := null;
    update pos_variants set name = p.lama, price = p.harga, active = p.aktif where item_id = v_item and name = p.nama returning id into v;
    if v is not null then update booth_settings set kasir_variants = kasir_variants || jsonb_build_object(v::text, p.isi),
      variant_points = variant_points || jsonb_build_object(v::text, p.poin) where id = 1; end if;
  end loop;
end $$;
commit;
