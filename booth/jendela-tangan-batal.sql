-- Membatalkan jendela-tangan.sql: add-on Jendela Tangan berhenti dijual. Paket, harga, dan tiket yang sudah dibeli tidak dihapus.
begin;
update pos_variants v set active = false from booth_settings s
 where s.id = 1 and v.item_id = s.kasir_item_id and s.kasir_variants -> v.id::text ? 'jendela';
commit;
