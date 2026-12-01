-- Batal Tahap 16: matikan & hapus hadiah ulang tahun. Kolom tanggal lahir ikut dihapus (data tanggal lahir hilang).
drop function if exists public.kk_ultah_reset(text);
drop function if exists public.kk_ultah_claim();
drop function if exists public.kk_ultah_set(date);
drop function if exists public.kk_ultah();
drop function if exists public.kk__ultah_mulai(date, date);
delete from public.kk_program where key = 'ultah_tarikan';
alter table public.kk_members drop column if exists ultah_year;
alter table public.kk_members drop column if exists birthday;
