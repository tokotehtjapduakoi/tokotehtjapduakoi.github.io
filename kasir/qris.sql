-- =====================================================================
-- QRIS toko dari satu sumber. Pratinjau 29 Des 2026, BELUM dipasang.
-- Yang disimpan isi kodenya (teks QRIS), bukan gambarnya: server sendiri yang membaca nama toko dan NMID, tiap layar menggambar QR dari teks yang sama.
-- Mengganti: hanya pemilik dengan kode Authenticator (kk__kode). NMID berbeda = wajib mengetik nama toko yang tampil.
-- Belum diisi atau gagal dimuat = layar menulis "Bayar di kasir", tidak pernah gambar bawaan.
-- Jalankan sesudah kolam/admin-google.sql. Aman diulang. Batal: kasir/batal-qris.sql
-- =====================================================================
create table if not exists public.pos_qris(
  versi int primary key check (versi > 0),
  isi text not null, nama text not null, nmid text not null, kota text not null default '',
  dari_versi int, oleh uuid, pada timestamptz not null default now()
);
alter table public.pos_qris enable row level security;
revoke all on table public.pos_qris from public, anon, authenticated, service_role;

-- Memecah isi QRIS (nomor 2 angka, panjang 2 angka, nilai). Rusak = null.
create or replace function public.pos__qris_pecah(p text) returns jsonb
language plpgsql immutable set search_path = public as $$
declare i int := 1; n int; k text; hasil jsonb := '{}';
begin
  while i <= length(p) loop
    if substr(p, i, 4) !~ '^[0-9]{4}$' then return null; end if;
    k := substr(p, i, 2); n := substr(p, i + 2, 2)::int;
    if n = 0 or i + 3 + n > length(p) or hasil ? k then return null; end if;
    hasil := hasil || jsonb_build_object(k, substr(p, i + 4, n));
    i := i + 4 + n;
  end loop;
  return hasil;
end $$;

-- Angka pemeriksa di ujung QRIS (CRC-16/CCITT-FALSE)
create or replace function public.pos__qris_crc(p text) returns text
language plpgsql immutable set search_path = public as $$
declare c int := 65535; b int;
begin
  for i in 1..length(p) loop
    c := c # (ascii(substr(p, i, 1)) << 8);
    for b in 1..8 loop
      c := (case when c & 32768 <> 0 then (c << 1) # 4129 else c << 1 end) & 65535;
    end loop;
  end loop;
  return upper(lpad(to_hex(c), 4, '0'));
end $$;

create or replace function public.pos__qris_baca(p_isi text) returns jsonb
language plpgsql immutable set search_path = public as $$
declare q jsonb; m jsonb; v text := btrim(coalesce(p_isi, ''), E' \r\n\t');
begin
  if length(v) not between 60 and 512 or v !~ '^[ -~]+$' then raise exception 'Gambar ini bukan QRIS'; end if;
  q := pos__qris_pecah(v);
  if q is null or q->>'00' is distinct from '01' or right(v, 8) !~ '^6304[0-9A-Fa-f]{4}$' then raise exception 'Gambar ini bukan QRIS'; end if;
  if upper(right(v, 4)) <> pos__qris_crc(left(v, -4)) then raise exception 'QRIS tidak terbaca utuh. Pakai gambar yang lebih jelas.'; end if;
  if q->>'01' is distinct from '11' or q ? '54' then raise exception 'Ini QRIS sekali pakai. Pakai QRIS toko yang tetap.'; end if;
  m := pos__qris_pecah(coalesce(q->>'51', ''));
  if m is null or upper(coalesce(m->>'00', '')) <> 'ID.CO.QRIS.WWW' or coalesce(m->>'02', '') !~ '^ID[0-9]{8,18}$'
     or btrim(coalesce(q->>'59', '')) = '' or q->>'53' is distinct from '360' then raise exception 'Gambar ini bukan QRIS toko Indonesia'; end if;
  return jsonb_build_object('isi', v, 'nama', btrim(q->>'59'), 'nmid', m->>'02', 'kota', btrim(coalesce(q->>'60', '')));
end $$;

-- Semua layar bayar. Null = belum diisi, layar menulis "Bayar di kasir".
create or replace function public.pos_qris_toko() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('versi', versi, 'isi', isi, 'nama', nama) from pos_qris order by versi desc limit 1
$$;

create or replace function public.pos_qris_riwayat() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('versi', q.versi, 'nama', q.nama, 'nmid', q.nmid, 'kota', q.kota, 'dari_versi', q.dari_versi,
    'oleh', s.name, 'pada', q.pada) order by q.versi desc) from pos_qris q left join kk_staff s on s.user_id = q.oleh), '[]');
end $$;

-- Lama dan baru berdampingan, sebelum apa pun berubah.
create or replace function public.pos_qris_periksa(p_isi text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare b jsonb; l pos_qris;
begin
  if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;
  b := pos__qris_baca(p_isi);
  select * into l from pos_qris order by versi desc limit 1;
  return jsonb_build_object('baru', b, 'versi', coalesce(l.versi, 0), 'sama', coalesce(l.isi = b->>'isi', false), 'nmid_beda', l.nmid is distinct from b->>'nmid',
    'lama', case when l.versi is not null then jsonb_build_object('nama', l.nama, 'nmid', l.nmid, 'kota', l.kota) end);
end $$;

create or replace function public.pos__qris_simpan(p_b jsonb, p_dari int, p_asal int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l pos_qris;
begin
  lock table pos_qris in share row exclusive mode; -- dua HP mengganti bersamaan: yang kedua antre lalu ditolak
  select * into l from pos_qris order by versi desc limit 1;
  if l.isi = p_b->>'isi' then return jsonb_build_object('versi', l.versi, 'baru', false); end if;
  if p_dari is distinct from coalesce(l.versi, 0) then raise exception 'QRIS baru saja diganti di HP lain. Muat ulang dulu.' using errcode = 'PT409'; end if;
  insert into pos_qris(versi, isi, nama, nmid, kota, dari_versi, oleh)
  values (coalesce(l.versi, 0) + 1, p_b->>'isi', p_b->>'nama', p_b->>'nmid', p_b->>'kota', p_asal, auth.uid());
  perform pos__audit('pos_qris', (coalesce(l.versi, 0) + 1)::text, 'update', jsonb_build_object('nama', l.nama, 'nmid', l.nmid), p_b - 'isi');
  return jsonb_build_object('versi', coalesce(l.versi, 0) + 1, 'baru', true);
end $$;

-- p_dari = versi yang dilihat di pos_qris_periksa. p_nama = nama toko yang diketik pemilik, wajib bila NMID berbeda.
create or replace function public.pos_qris_ganti(p_isi text, p_dari int, p_nama text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b jsonb;
begin
  if not kk__pemilik_mfa() or not kk__kode() then raise exception 'Khusus pemilik'; end if;
  b := pos__qris_baca(p_isi);
  if (select nmid from pos_qris order by versi desc limit 1) is distinct from b->>'nmid'
     and lower(regexp_replace(btrim(coalesce(p_nama, '')), '\s+', ' ', 'g')) <> lower(regexp_replace(b->>'nama', '\s+', ' ', 'g')) then
    raise exception 'Uang akan masuk ke toko lain. Ketik nama tokonya: %', b->>'nama'; end if;
  return pos__qris_simpan(b, p_dari, null);
end $$;

-- "Pakai QRIS sebelumnya": hanya yang pernah dipakai, jadi cukup satu ketukan (tetap dengan kode).
create or replace function public.pos_qris_kembali(p_versi int, p_dari int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_isi text;
begin
  if not kk__pemilik_mfa() or not kk__kode() then raise exception 'Khusus pemilik'; end if;
  select isi into v_isi from pos_qris where versi = p_versi;
  if v_isi is null then raise exception 'QRIS itu tidak ada di riwayat'; end if;
  return pos__qris_simpan(pos__qris_baca(v_isi), p_dari, p_versi);
end $$;

revoke all on function public.pos__qris_pecah(text), public.pos__qris_crc(text), public.pos__qris_baca(text), public.pos__qris_simpan(jsonb, int, int),
  public.pos_qris_toko(), public.pos_qris_riwayat(), public.pos_qris_periksa(text), public.pos_qris_ganti(text, int, text), public.pos_qris_kembali(int, int)
  from public, anon, authenticated, service_role;
grant execute on function public.pos_qris_toko() to anon, authenticated;
grant execute on function public.pos_qris_riwayat(), public.pos_qris_periksa(text), public.pos_qris_ganti(text, int, text), public.pos_qris_kembali(int, int) to authenticated;
