-- Batal kasir/panduan.sql. Isi asli panduan tersimpan di luar database, jadi bisa dimuat lagi.
-- Yang ikut hilang: tulisan dan gambar yang diganti pemilik, setelan, dan catatan siapa membaca.
drop function if exists public.pos_panduan_buka(text, int), public.pos_panduan_atur(boolean, boolean, int), public.pos_panduan_kembalikan(),
  public.pos_panduan_ubah(text, int, text, text, text), public.pos_panduan_balik(text, int);
drop table if exists public.pos_panduan, public.pos_panduan_baca, public.pos_panduan_setelan;
