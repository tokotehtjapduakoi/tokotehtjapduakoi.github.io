-- Sakelar "Masuk dengan Google" di layar kerja (Kasir, iPad booth, meja cetak, Booth pemilik). Jalankan sesudah isi/setup.sql. Aman diulang.
-- Hak ubah tetap dari isi/setup.sql: hanya pemilik dengan langkah kedua. Belum dipasang atau belum terbaca = tombol tampil.
-- Batal: delete from public.isi_kolom where situs = 'koi' and bagian = 'masuk' and kolom = 'google';
insert into public.isi_kolom(situs, bagian, kolom, urut, nama, jenis, aturan) values
  ('koi','masuk','google',1,'Tombol Google di layar kerja','sakelar','{}')
on conflict (situs, bagian, kolom) do update set urut = excluded.urut, nama = excluded.nama, jenis = excluded.jenis, aturan = excluded.aturan;
