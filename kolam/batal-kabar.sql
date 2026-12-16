-- Batal kolam/kabar.sql. Catatan kabar dan jawaban izin member ikut terhapus.
begin;
drop function if exists public.kk_kabar_saya(), public.kk_kabar_set(boolean), public.kk_kabar_ringkas(), public.kk_kabar_kelompok(text),
  public.kk_kabar_catat(uuid, text), public.kk_kabar_cabut(uuid), public.kk_kabar_aktif_set(int), public.kk__kabar_calon(text);
drop table if exists public.kk_kabar_log;
alter table public.kk_members drop column if exists izin_kabar, drop column if exists izin_kabar_at;
delete from public.kk_program where key = 'kabar_aktif';
commit;
