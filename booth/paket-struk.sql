-- Paket struk booth per kertas (harga pemilik, 23 Des 2026): 58 mm Rp10.000, Struk Hidup 58 mm Rp13.000, Struk Hidup 80 mm Rp15.000.
-- 80 mm tanpa Struk Hidup belum diberi harga oleh pemilik: dibuat NONAKTIF dengan angka usulan Rp12.000.
-- Penanda di kasir_variants: "hidup" membuka video, "mm58"/"mm80" = kertas; iPad hanya menawarkan paket yang kertasnya terpasang.
-- Nama "Struk Kenangan" dipertahankan: voucher ajak teman mengenali barang dari nama itu.
-- Pasang SETELAH booth.js versi berpaket naik. Aman diulang (harga yang sudah diubah pemilik tidak ditimpa). Batal: paket-struk-batal.sql
begin;
do $$
declare v_item bigint := (select kasir_item_id from booth_settings where id = 1); p record; v bigint;
begin
  if v_item is null then raise exception 'Item kasir iPadBooth belum ada'; end if;
  for p in select * from (values
      ('Struk Kenangan 58 mm', 'Struk Kenangan', 10000, true,  '["receipt","mm58"]'::jsonb,         10),
      ('Struk Kenangan 80 mm', null,             12000, false, '["receipt","mm80"]'::jsonb,         15),
      ('Struk Hidup 58 mm',    null,             13000, true,  '["receipt","hidup","mm58"]'::jsonb, 15),
      ('Struk Hidup 80 mm',    'Struk Hidup',    15000, true,  '["receipt","hidup","mm80"]'::jsonb, 20)
    ) as t(nama, lama, harga, aktif, isi, poin) loop
    if exists (select 1 from pos_variants where item_id = v_item and name = p.nama) then continue; end if;
    v := null;
    select id into v from pos_variants where item_id = v_item and name = p.lama order by id limit 1;
    if v is null then insert into pos_variants(item_id, name, price, active) values (v_item, p.nama, p.harga, p.aktif) returning id into v;
    else update pos_variants set name = p.nama, price = p.harga, active = p.aktif where id = v; end if;
    update booth_settings set kasir_variants = kasir_variants || jsonb_build_object(v::text, p.isi),
      variant_points = variant_points || jsonb_build_object(v::text, p.poin) where id = 1;
  end loop;
end $$;
commit;
