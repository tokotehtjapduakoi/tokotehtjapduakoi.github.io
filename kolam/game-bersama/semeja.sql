-- Bonus Semeja: meja online (Jendral, Warna Kedai, Gaple, Cangkulan) memakai arena dan pesta khusus kalau SEMUA orang di meja sudah mengklaim nota dalam 24 jam terakhir.
-- Satu fungsi baca. Tidak membuat tabel, tidak menulis apa pun, tidak mengubah fungsi lain. Boleh dijalankan ulang.
-- Perlu lebih dulu: kolam/cap.sql (kk_cap_log). Ruang tiap game: kolam/jendral/online.sql (jr_) kolam/warna-kedai/online.sql (wk_), dan ruang-kartu.sql (mk_); yang belum
-- dipasang tidak menghalangi, karena tabelnya baru dibaca saat game itu ditanyakan. Pembatal: kolam/game-bersama/batal-semeja.sql
begin;
set local lock_timeout = '5s';

-- true  = minimal 2 orang di meja dan semuanya punya nota 24 jam terakhir (batas sama dengan bebas main dan kk_juara_catat).
-- false = selain itu, termasuk sebelum permainan mulai. Jawabannya sengaja tanpa alasan dan tanpa jumlah: tidak ada yang tahu siapa yang belum belanja.
-- Bukan pemain di ruang itu, ruang tidak ada, game tidak dikenal, belum masuk akun: satu kalimat galat yang sama, jadi kode ruang tidak bisa ditebak-tebak.
-- Kursi komputer dan akun yang sudah dihapus = member_id kosong, tidak dihitung.
-- Batasan yang tidak bisa dihindari: di meja berdua, orang yang sudah klaim bisa menyimpulkan sendiri dari jawaban false. Karena itu layar tidak pernah
-- menampilkan jawaban false, dan ruang yang masih menunggu (lobi) selalu false supaya orang tidak bisa diperiksa satu per satu dengan diajak masuk.
create or replace function public.kk_semeja(p_game text, p_kode text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); v_ruang uuid; v_status text; v_orang uuid[];
begin
  if p_game = 'jendral' then
    select r.id, r.status into v_ruang, v_status from jr_rooms r join jr_seats s on s.room_id = r.id
      where r.kode = p_kode and s.member_id = me and r.updated_at > now() - interval '2 hours';
    select array_agg(member_id) into v_orang from jr_seats where room_id = v_ruang and member_id is not null;
  elsif p_game = 'warna-kedai' then
    select r.id, r.status into v_ruang, v_status from wk_rooms r join wk_seats s on s.room_id = r.id
      where r.kode = p_kode and s.member_id = me and r.updated_at > now() - interval '2 hours';
    select array_agg(member_id) into v_orang from wk_seats where room_id = v_ruang and member_id is not null;
  elsif p_game in ('gaple', 'cangkulan') then
    select r.id, r.status into v_ruang, v_status from mk_rooms r join mk_seats s on s.room_id = r.id
      where r.kode = p_kode and r.game = p_game and s.member_id = me and r.updated_at > now() - interval '2 hours';
    select array_agg(member_id) into v_orang from mk_seats where room_id = v_ruang and member_id is not null;
  end if;
  if v_ruang is null then raise exception 'Ruang tidak ditemukan'; end if;
  if v_status = 'lobi' or cardinality(v_orang) < 2 then return false; end if;
  return not exists (select 1 from unnest(v_orang) o
    where not exists (select 1 from kk_cap_log c where c.member_id = o and c.at > now() - interval '24 hours'));
end $$;
revoke execute on function public.kk_semeja(text, text) from public, anon, authenticated;
grant execute on function public.kk_semeja(text, text) to authenticated;
commit;
