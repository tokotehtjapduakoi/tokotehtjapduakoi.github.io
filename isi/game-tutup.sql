-- =====================================================================
-- Sakelar darurat: menutup satu game yang rusak, game lain tetap jalan. Pratinjau 29 Des 2026, BELUM dipasang.
-- Terpisah dari Isi Website supaya draf lain tidak ikut tayang. Langsung berlaku; hanya pemilik dengan langkah kedua.
-- Yang menutup adalah halaman game (membaca game_tutup_baca). Kosong atau gagal dimuat = semua game terbuka.
-- Game baru = tambah satu baris di daftar bawah. Jalankan sesudah kolam/admin-google.sql. Aman diulang. Batal: isi/batal-game-tutup.sql
-- =====================================================================
create table if not exists public.game_tutup(
  id text primary key check (id ~ '^[a-z0-9-]{1,40}$'), nama text not null, -- id = nama folder di kolam/
  tutup boolean not null default false, pesan text not null default '' check (length(pesan) <= 80)
);
create table if not exists public.game_tutup_log(
  no bigint generated always as identity primary key, id text not null references public.game_tutup(id),
  sebelum jsonb not null, sesudah jsonb not null, oleh uuid, pada timestamptz not null default now()
);
alter table public.game_tutup enable row level security;
alter table public.game_tutup_log enable row level security;
revoke all on table public.game_tutup, public.game_tutup_log from public, anon, authenticated, service_role;
insert into public.game_tutup(id, nama) values
  ('balik-kartu','Balik Kartu Koi'), ('cangkulan','Cangkulan'), ('catur','Catur Kopitiam'), ('congklak','Congklak Koi'), ('dam','Dam Koi'),
  ('empat-sejajar','Empat Sejajar Teh'), ('gaple','Gaple'), ('jendral','Jendral'), ('juragan-mahakam','Juragan Mahakam'), ('lima-lampion','Lima Lampion'),
  ('ludo','Ludo Karavan'), ('mahjong','Mahjong Koi'), ('mahjong4','Mahjong 4 Pemain'), ('pasangan','Pasangan Koi'), ('penyusup','Penyusup di Kedai'),
  ('perang-kapal','Perang Kapal Mahakam'), ('petak-kolam','Petak Kolam'), ('solitaire','Solitaire Kopitiam'), ('sudoku','Sudoku Teh'),
  ('ular-tangga','Ular Tangga Lampion'), ('warna-kedai','Warna Kedai')
on conflict (id) do update set nama = excluded.nama;

create or replace function public.game_tutup_baca() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'pesan', pesan) order by id), '[]') from game_tutup where tutup
$$;

create or replace function public.game_tutup_atur(p_game text, p_tutup boolean, p_pesan text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare g game_tutup; v_pesan text := case when p_tutup then btrim(coalesce(p_pesan, '')) else '' end;
begin
  if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_tutup is null then raise exception 'Pilih buka atau tutup'; end if;
  if length(v_pesan) > 80 then raise exception 'Pesan paling banyak 80 huruf'; end if;
  if v_pesan ~ '[<>[:cntrl:]]' then raise exception 'Pesan: tanda < > dan baris baru tidak bisa dipakai'; end if;
  select * into g from game_tutup where id = p_game for update;
  if g.id is null then raise exception 'Game tidak dikenal'; end if;
  if g.tutup = p_tutup and g.pesan = v_pesan then return jsonb_build_object('baru', false); end if;
  update game_tutup set tutup = p_tutup, pesan = v_pesan where id = g.id;
  insert into game_tutup_log(id, sebelum, sesudah, oleh)
  values (g.id, jsonb_build_object('tutup', g.tutup, 'pesan', g.pesan), jsonb_build_object('tutup', p_tutup, 'pesan', v_pesan), auth.uid());
  return jsonb_build_object('baru', true);
end $$;

-- Bentuk baris sama dengan isi_riwayat. Mengembalikan = game_tutup_atur dengan isi "sebelum".
create or replace function public.game_tutup_riwayat() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', l.no, 'pada', l.pada, 'oleh', s.name, 'dikembalikan_dari', null,
      'perubahan', jsonb_build_array(jsonb_build_object('kunci', l.id, 'nama', g.nama, 'sebelum', l.sebelum, 'sesudah', l.sesudah,
        'sekarang', jsonb_build_object('tutup', g.tutup, 'pesan', g.pesan)))) order by l.no desc)
    from (select * from game_tutup_log order by no desc limit 200) l join game_tutup g on g.id = l.id left join kk_staff s on s.user_id = l.oleh), '[]');
end $$;

revoke all on function public.game_tutup_baca(), public.game_tutup_atur(text, boolean, text), public.game_tutup_riwayat() from public, anon, authenticated, service_role;
grant execute on function public.game_tutup_baca() to anon, authenticated;
grant execute on function public.game_tutup_atur(text, boolean, text), public.game_tutup_riwayat() to authenticated;
