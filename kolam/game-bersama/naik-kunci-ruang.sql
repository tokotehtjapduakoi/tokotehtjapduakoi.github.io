-- Perbaikan ruang online Jendral, Warna Kedai, dan Penyusup yang sudah terpasang (pemilik 27 Des 2026): dua orang yang pindah atau keluar tepat bersamaan bisa saling menunggu.
-- Sebabnya "for update" pada baris member bertabrakan dengan pemeriksaan kunci tamu (foreign key) dari kursi dan tuan rumah. "for no key update" tetap mencegah satu orang duduk di dua ruang.
-- Hanya mengganti satu kunci di tiga fungsi; hak akses dan isi lainnya tetap. Boleh dijalankan ulang. Pasang penuh lewat online.sql tidak memerlukan berkas ini.
begin;
set local lock_timeout = '5s';
do $$ declare f record; begin
  for f in select oid from pg_proc where pronamespace = 'public'::regnamespace and proname in ('jr__pindah', 'wk__pindah', 'py__pindah') loop
    execute replace(pg_get_functiondef(f.oid), 'from kk_members where user_id = p_me for update;', 'from kk_members where user_id = p_me for no key update;');
  end loop;
end $$;
commit;
