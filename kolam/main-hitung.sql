-- Hitungan main per game, supaya pemilik tahu game yang ramai dan yang sepi (pemilik 26 Des 2026).
-- 1 tabel + 3 fungsi baru, dan satu pemicu di tiap tabel ruang online yang sudah ada. Tidak mengubah fungsi lama.
-- Yang disimpan hanya jumlah per hari per game: tanpa akun, nama, nomor HP, atau alamat internet. Boleh dijalankan ulang, dan
-- jalankan lagi sesudah memasang ruang online baru (mk_rooms) supaya pemicunya ikut terpasang. Pembatal: kolam/batal-main-hitung.sql
-- shortcut: tamu tanpa akun ikut dihitung, jadi angkanya bisa digelembungkan orang iseng. Cukup untuk membandingkan game; jangan dipakai untuk hadiah.
begin;
set local lock_timeout = '5s';
create table if not exists public.kk_main_hitung(
  hari date not null, game text not null, online boolean not null default false,   -- online = lewat ruang di server (Jendral, Warna Kedai, Penyusup, Gaple, Cangkulan)
  n integer not null default 0, primary key (hari, game, online)
);
alter table public.kk_main_hitung enable row level security;   -- tanpa policy: hanya lewat fungsi di bawah
revoke all on public.kk_main_hitung from public, anon, authenticated;

create or replace function public.kk__main_tambah(p_game text, p_online boolean) returns void
language sql set search_path = public as $$
  insert into kk_main_hitung as h (hari, game, online, n) values ((now() at time zone 'Asia/Makassar')::date, p_game, p_online, 1)
    on conflict (hari, game, online) do update set n = h.n + 1 where h.n < 20000 $$;

-- Dipanggil HP tiap permainan baru dimulai. Nama game di luar daftar diabaikan, jadi tabelnya paling banyak 25 baris sehari.
create or replace function public.kk_main_catat(p_game text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_game = any('{congklak,pasangan,ular-tangga,lima-lampion,petak-kolam,empat-sejajar,dam,sudoku,balik-kartu,ludo,catur,solitaire,silang-bulat,geser-kolam,ranjau-kolam,mancala,labirin,cari-kata,tebak-huruf,perang-kapal,jendral,warna-kedai,juragan-mahakam,gaple,cangkulan}'::text[]) then
    perform kk__main_tambah(p_game, false);
  end if;
end $$;

-- Permainan online dihitung server saat kartunya dikocok. Gagal menghitung tidak boleh menggagalkan permainannya.
create or replace function public.kk__main_ruang() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform kk__main_tambah(coalesce(to_jsonb(new)->>'game', tg_argv[0]), true);
  return null;
exception when others then return null;
end $$;
do $$ declare t record; begin
  for t in select * from (values ('jr_rooms', 'jendral'), ('wk_rooms', 'warna-kedai'), ('py_rooms', 'penyusup'), ('mk_rooms', '')) v(tabel, game) where to_regclass('public.' || tabel) is not null loop
    execute format('drop trigger if exists kk_main_hitung on public.%I', t.tabel);
    execute format('create trigger kk_main_hitung after update of status on public.%I for each row when (new.status = ''main'' and old.status <> ''main'') execute function public.kk__main_ruang(%L)', t.tabel, t.game);
  end loop;
end $$;

-- Laporan 30 hari untuk pemilik dengan login 2 langkah.
create or replace function public.kk_main_laporan() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare h date := (now() at time zone 'Asia/Makassar')::date;
begin
  if not kk_owner_mfa() then raise exception 'tidak ditemukan' using errcode = 'P0002'; end if;
  return jsonb_build_object('sejak', (select min(hari) from kk_main_hitung), 'game', (select coalesce(jsonb_object_agg(game, x), '{}') from (
    select game, jsonb_build_object('hari_ini', coalesce(sum(n) filter (where hari = h), 0), 'minggu', coalesce(sum(n) filter (where hari > h - 7), 0), 'bulan', sum(n), 'online', coalesce(sum(n) filter (where online), 0)) x
      from kk_main_hitung where hari > h - 30 group by game) y));
end $$;

revoke execute on function public.kk__main_tambah(text, boolean), public.kk__main_ruang(), public.kk_main_catat(text), public.kk_main_laporan() from public, anon, authenticated;
grant execute on function public.kk_main_catat(text) to anon, authenticated;
grant execute on function public.kk_main_laporan() to authenticated;
commit;
