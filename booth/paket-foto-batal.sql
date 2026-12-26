-- Batalkan paket-foto.sql: kedua paket hanya dimatikan, tidak dihapus, supaya nota lama tetap utuh.
begin;
update pos_variants set active = false where name in ('Strip Foto', 'Foto 4R') and item_id = (select kasir_item_id from booth_settings where id = 1);
commit;
