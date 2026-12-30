-- Batal kasir/nota-lama.sql: kotak cari hilang dan layar HP tidur seperti biasa. Nota tidak tersentuh.
-- Yang ikut hilang: setelan dan catatan siapa mencari nota apa.
drop function if exists public.pos_nota_lama_data(), public.pos_nota_lama_cari(text), public.pos_nota_lama_atur(boolean, boolean, int), public.pos_nota_lama_kembalikan();
drop table if exists public.pos_nota_lama_setelan, public.pos_nota_lama_catatan;
