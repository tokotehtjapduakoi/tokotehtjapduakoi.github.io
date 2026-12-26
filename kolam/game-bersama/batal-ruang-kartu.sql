-- Pembatal kolam/game-bersama/ruang-kartu.sql: menghapus semua tabel dan fungsi mk_. Boleh dijalankan ulang.
-- Ruang Gaple dan Cangkulan yang sedang main ikut hilang. Akun member, poin, nota, dan game lain tidak disentuh; main lawan komputer tetap jalan.
begin;
set local lock_timeout = '5s';
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'mk\_%' loop
    execute format('drop function if exists %s', f.sig);
  end loop;
end $$;
drop table if exists public.mk_hands, public.mk_seats, public.mk_rooms;
commit;
