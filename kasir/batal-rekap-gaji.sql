-- Batalkan Rekap Gaji. Mencabut fungsinya saja; catatan gaji (3 tabel pos_gaji_*) dibiarkan supaya tidak ada data hilang.
drop function if exists public.pos_gaji_rekap(date);
drop function if exists public.pos_gaji_orang_simpan(uuid, text, int, int, date, uuid, boolean);
drop function if exists public.pos_gaji_jatah_bulan(uuid, date, int);
drop function if exists public.pos_gaji_catat(bigint, uuid[], date, text, numeric, int, int, int, text);
drop function if exists public.pos_gaji_catat_hapus(bigint);
drop function if exists public.pos_gaji_bayar(uuid, date, boolean, numeric);
drop function if exists public.pos__gaji_terbuka(uuid, date);
drop function if exists public.pos__gaji_hitung(uuid, date, jsonb);
