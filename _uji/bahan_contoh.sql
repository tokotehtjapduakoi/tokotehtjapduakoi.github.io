-- Harga & takaran KARANGAN untuk uji (setup.sql sengaja tanpa angka). Jangan diisi angka asli: repo ini publik.
insert into public.pos_resep_dasar(name, powder, qty) values
  ('Konsentrat teh', null, 100), ('SKM Tiga Sapi', null, 30), ('Evaporasi Tiga Sapi', null, 20), ('Rich milk Diamond', null, 21),
  ('Gula cair', null, 15), ('Milo', 'milo', 10), ('Matcha', 'matcha', 5), ('Houjicha', 'houjicha', 4);
update public.pos_ingredients i set cost_per_unit = round(v.harga::numeric / i.buy_qty * 1.08, 4)
  from (values ('SKM Tiga Sapi', 14700), ('Evaporasi Tiga Sapi', 15000), ('Rich milk Diamond', 20000), ('Gula pasir', 20000), ('Milo', 99000),
    ('Matcha', 100000), ('Houjicha', 90000), ('Cup 14 oz set', 1000), ('Cup 22 oz set', 1500), ('Es batu 14 oz', 200), ('Es batu 22 oz', 400)) v(nama, harga)
 where i.name = v.nama;
