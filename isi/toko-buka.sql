-- Sakelar "Toko buka" di Admin > Isi Website (satu isian baru). Jalankan sesudah isi/setup.sql. Aman diulang.
-- Hak ubah tetap dari isi/setup.sql: hanya pemilik dengan langkah kedua. Belum dipasang = halaman depan memakai nilai config.js.
-- Batal: delete from public.isi_kolom where situs = 'koi' and bagian = 'toko' and kolom = 'segera';
insert into public.isi_kolom(situs, bagian, kolom, urut, nama, jenis, aturan) values
  ('koi','toko','segera',1,'Tulisan Segera buka','sakelar','{}')
on conflict (situs, bagian, kolom) do update set urut = excluded.urut, nama = excluded.nama, jenis = excluded.jenis, aturan = excluded.aturan;
