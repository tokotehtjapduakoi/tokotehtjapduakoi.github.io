-- Batal cetak-foto-lagi.sql: item dimatikan, tidak dihapus, supaya nota lama tetap utuh.
update public.pos_variants set active = false where item_id = (select kasir_item_id from public.booth_settings where id = 1) and name in ('Tambah cetak strip', 'Tambah cetak 4R');
