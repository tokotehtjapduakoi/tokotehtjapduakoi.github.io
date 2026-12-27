-- Batal kolam/todo.sql: mencabut fungsinya saja. Tabel kk_todo (terkunci) dibiarkan supaya catatan pemilik tidak hilang.
begin;
drop function if exists public.kk_todo_daftar(boolean);
drop function if exists public.kk_todo_simpan(bigint, text, text, date, time);
drop function if exists public.kk_todo_tandai(bigint, text);
drop function if exists public.kk_todo_urut(bigint[]);
drop function if exists public.kk__todo_titip(text, text, text, date, time);
drop function if exists public.kk__todo_jaga();
commit;
