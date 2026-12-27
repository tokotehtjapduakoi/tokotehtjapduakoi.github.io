-- Batal kasir/pesan-online-jam.sql: pesanan online tidak lagi mengikuti shift. Data tidak berubah.
drop trigger if exists pos_preorders_jam on public.pos_preorders;
drop function if exists public.pos__pesan_jam_cek();
drop function if exists public.pos_pesan_online();
drop function if exists public.pos__shift_jalan();
