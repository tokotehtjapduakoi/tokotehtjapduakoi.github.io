-- Paket Struk Hidup (pemilik, 5 Des 2026). Jalankan SEKALI di SQL Editor Supabase Kolam Koi; aman diulang.
-- Sama dengan bagian akhir booth/setup.sql. Membatalkan: nonaktifkan varian 'Struk Hidup' di Kasir -> Atur -> Menu.

-- ---------- Paket Struk Hidup ----------
-- Varian kasir "Struk Hidup" = struk cetak + video Story animasi (koi, lentera, hiasan setema). Tiketnya membawa
-- gaya ["receipt","hidup"]; "hidup" bukan layout, hanya penanda paket untuk iPad. Harga usulan Rp12.000 / 15 poin,
-- dibuat NONAKTIF: pemilik menyalakan di Kasir -> Atur -> Menu bila harga sudah pas. Aman dijalankan ulang.
do $$
declare v_item bigint := (select kasir_item_id from booth_settings where id = 1); v_var bigint;
begin
  if v_item is null then return; end if;
  select id into v_var from pos_variants where item_id = v_item and name = 'Struk Hidup' order by id limit 1;
  if v_var is null then
    insert into pos_variants(item_id, name, price, active) values (v_item, 'Struk Hidup', 12000, false) returning id into v_var;
  end if;
  update booth_settings set kasir_variants = kasir_variants || jsonb_build_object(v_var::text, jsonb_build_array('receipt', 'hidup')),
         variant_points = case when variant_points ? v_var::text then variant_points else variant_points || jsonb_build_object(v_var::text, 15) end
   where id = 1 and not (kasir_variants ? v_var::text);
end $$;
