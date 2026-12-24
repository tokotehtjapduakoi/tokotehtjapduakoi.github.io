-- Pembatal kolam/penyusup/online.sql: menghapus semua tabel dan fungsi py_. Boleh dijalankan ulang.
-- Ruang yang sedang main ikut hilang. Akun member, poin, nota, dan game lain tidak disentuh; mode latihan tetap jalan.
begin;
set local lock_timeout = '5s';
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'py\_%' loop
    execute format('drop function if exists %s', f.sig);
  end loop;
end $$;
drop table if exists public.py_games, public.py_seats, public.py_rooms;
commit;
