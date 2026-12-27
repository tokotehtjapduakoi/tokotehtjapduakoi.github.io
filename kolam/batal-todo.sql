-- Batal kolam/todo.sql: mencabut fungsinya saja. Tabel kk_todo dan kk_todo_lihat (terkunci) dibiarkan supaya catatan tidak hilang.
-- Sengaja tidak kembali ke satu daftar bersama: itu membuka catatan pribadi tiap orang ke semua akun pemilik.
begin;
drop function if exists public.kk_todo_daftar(boolean, uuid);
drop function if exists public.kk_todo_orang();
drop function if exists public.kk_todo_simpan(bigint, text, text, date, time);
drop function if exists public.kk_todo_tandai(bigint, text);
drop function if exists public.kk_todo_urut(bigint[]);
drop function if exists public.kk__todo_titip(text, text, text, date, time);
drop function if exists public.kk__todo_tambah(uuid, text, text, text, date, time);
drop function if exists public.kk__todo_jaga();
commit;
