-- Batal kasir/nota-isi.sql: halaman nota kembali seperti sebelum 30 Des. Tidak ada nota, kartu, atau catatan ulasan yang hilang.
begin;
drop function if exists public.pos_nota_hidup(text);
drop function if exists public.pos_nota_ulasan(text, boolean);
drop function if exists public.pos_nota_isi_set(text, boolean);
drop function if exists public.pos__nota_dari_kode(text);
drop function if exists public.pos__nota_booth_saja(uuid);
alter table public.kk_members drop column if exists ulasan_nota;
delete from public.kk_program where key in ('nota_antrean_aktif', 'nota_booth_aktif', 'nota_ulasan_aktif', 'nota_story_aktif', 'nota_lagi_aktif', 'nota_ramai_aktif', 'nota_salah_aktif');
commit;
