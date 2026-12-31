-- Hadiah Ajak Teman diatur sendiri oleh pemilik (Admin > Member), dan halaman daftar lewat tautan ajakan memakai nama hadiah yang sama.
-- Jalankan SESUDAH kolam/cap-putaran1.sql, kolam/admin-google.sql, dan kasir/setup.sql. Aman diulang. Batal: kolam/batal-ajak-hadiah.sql.
-- Hadiah, minimal belanja, dan batas per bulan yang berlaku TIDAK diubah oleh file ini.
-- Voucher yang sudah terbit menyimpan namanya sendiri (kk_exchanges.item), jadi mengganti nama tidak mengubah voucher lama.
begin;
alter table public.kk_settings add column if not exists ajak_hadiah_lama jsonb;

create or replace function public.kk__ajak_hadiah() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('teman', ajak_hadiah_teman, 'pengajak', ajak_hadiah_pengajak, 'lama', ajak_hadiah_lama,
    'jenis_teman', pos__voucher_jenis(ajak_hadiah_teman), 'jenis_pengajak', pos__voucher_jenis(ajak_hadiah_pengajak),
    'min', kk__prog('ajak_min_belanja', 20000), 'maks', kk__prog('ajak_maks_per_bulan', 15))
  from kk_settings where id = 1
$$;

create or replace function public.kk_ajak_hadiah_baca() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;
  return kk__ajak_hadiah();
end $$;

-- p_teman kosong = teman tidak dapat hadiah. Kasir mengenali isi voucher dari namanya (pos__voucher_jenis); nama yang tidak dikenal
-- menggratiskan barang pertama di nota, jadi baru disimpan kalau p_yakin.
create or replace function public.kk_ajak_hadiah_simpan(p_teman text, p_pengajak text, p_yakin boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s kk_settings; t text := btrim(coalesce(p_teman, '')); a text := btrim(coalesce(p_pengajak, '')); v_asing jsonb;
begin
  if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;
  if (t <> '' and char_length(t) not between 3 and 60) or char_length(a) not between 3 and 60 then raise exception 'Nama hadiah 3 sampai 60 huruf'; end if;
  if t || a ~ '[<>[:cntrl:]]' then raise exception 'Tanda < > dan baris baru tidak bisa dipakai'; end if;
  select * into s from kk_settings where id = 1 for update;
  if s.ajak_hadiah_teman = t and s.ajak_hadiah_pengajak = a then return kk__ajak_hadiah(); end if;
  select jsonb_agg(distinct x.baru) into v_asing from (values (t, s.ajak_hadiah_teman), (a, s.ajak_hadiah_pengajak)) x(baru, kini)
    where x.baru <> '' and x.baru <> x.kini and pos__voucher_jenis(x.baru) = 'bebas';
  if v_asing is not null and p_yakin is not true then return jsonb_build_object('tanya', v_asing); end if;
  update kk_settings set ajak_hadiah_teman = t, ajak_hadiah_pengajak = a,
    ajak_hadiah_lama = jsonb_build_object('teman', s.ajak_hadiah_teman, 'pengajak', s.ajak_hadiah_pengajak) where id = 1;
  return kk__ajak_hadiah();
end $$;

-- Untuk halaman daftar (belum masuk): hanya nama hadiah teman dan minimal belanja, tanpa data siapa pun.
create or replace function public.kk_ajak_publik() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('teman', btrim(ajak_hadiah_teman), 'min', kk__prog('ajak_min_belanja', 20000)) from kk_settings where id = 1
$$;

revoke all on function public.kk__ajak_hadiah(), public.kk_ajak_hadiah_baca(), public.kk_ajak_hadiah_simpan(text, text, boolean), public.kk_ajak_publik()
  from public, anon, authenticated;
grant execute on function public.kk_ajak_hadiah_baca(), public.kk_ajak_hadiah_simpan(text, text, boolean) to authenticated;
grant execute on function public.kk_ajak_publik() to anon, authenticated;
commit;
