-- Batal kolam/pelanggan.sql (gelombang A). Menghapus fungsi, tabel, kolom, dan angka program yang ditambahkannya.
-- PERHATIAN: kritik pelanggan, catatan misi, biaya promo, dan jawaban "tahu dari mana" ikut terhapus.
begin;
drop function if exists public.kk_tahu_dari_set(text, text), public.kk_pelanggan_saya(), public.kk_kritik_kirim(text, int, text),
  public.kk_ulasan_tutup(), public.kk_pelanggan_atur(), public.kk_pelanggan_set(text, int), public.kk_ulasan_url_set(text),
  public.kk_kritik_daftar(boolean), public.kk_kritik_selesai(bigint), public.kk_corong(int), public.kk_biaya_promo(),
  public.kk_biaya_promo_set(text, int), public.kk_anggaran_promo_set(int), public.kk__kunjungan(uuid, date), public.kk__hari_wita(timestamptz);
drop table if exists public.kk_kritik, public.kk_misi_log, public.kk_promo_biaya, public.kk_teks;
alter table public.kk_members drop column if exists tahu_dari, drop column if exists daftar_dari, drop column if exists ulasan_at,
  drop column if exists sahabat_sampai, drop column if exists sahabat_hadiah;
delete from public.kk_program where key in ('tahu_dari_aktif','kritik_aktif','ulasan_aktif','sahabat_aktif','sahabat_kunjungan',
  'sahabat_hari','sahabat_tenggang','sahabat_tarikan','misi_aktif','misi_dua_kali_tarikan','misi_menu_baru_tarikan','promo_anggaran_bulan');
commit;
