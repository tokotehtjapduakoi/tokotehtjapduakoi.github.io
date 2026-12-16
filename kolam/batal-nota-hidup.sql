-- Batal kolam/nota-hidup.sql. Langganan notif HP ikut terhapus (HP tidak lagi menerima notif).
begin;
drop function if exists public.kk_pesanan_saya(), public.kk_nota_status(text), public.kk_push_simpan(text, text, text),
  public.kk_push_hapus(text), public.kk_push_tujuan(uuid), public.kk__nota_state(uuid);
drop table if exists public.kk_push_langganan;
commit;
