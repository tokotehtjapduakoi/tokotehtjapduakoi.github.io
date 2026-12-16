-- Batal kolam/promo.sql. Aturan promo, catatan pemakaian, dan catatan pelanggan ikut terhapus.
begin;
drop function if exists public.kk_favorit_member(text), public.kk_catatan_set(text), public.kk_promo_saya(), public.kk_promo_kode_cek(text),
  public.kk_promo_daftar(), public.kk_promo_simpan(jsonb), public.kk_promo_set(text, int), public.kk_promo_pakai(bigint, uuid, text, int, text),
  public.kk_promo_berlaku(uuid, int, timestamptz, text), public.kk__promo_nilai(kk_promo, int), public.kk__promo_cocok(kk_promo, uuid, int, timestamptz, text),
  public.kk__biaya_bulan(), public.kk__awal_bulan();
drop table if exists public.kk_promo_pakai, public.kk_promo_coba, public.kk_promo;
alter table public.kk_members drop column if exists catatan;
delete from public.kk_program where key in ('promo_aktif','harga_kelompok_aktif');
commit;
