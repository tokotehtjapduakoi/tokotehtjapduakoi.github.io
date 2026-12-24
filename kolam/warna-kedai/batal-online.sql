-- Pembatal kolam/warna-kedai/online.sql: menghapus semua tabel dan fungsi wk_. Boleh dijalankan ulang.
-- Ruang yang sedang main ikut hilang. Akun member, poin, nota, dan game lain tidak disentuh; main lawan komputer tetap jalan.
begin;
set local lock_timeout = '5s';
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'wk\_%' loop
    execute format('drop function if exists %s', f.sig);
  end loop;
end $$;
drop table if exists public.wk_hands, public.wk_seats, public.wk_rooms;
commit;
