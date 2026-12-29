-- =====================================================================
-- Isi Website: teks dan sakelar halaman yang diubah pemilik sendiri dari HP. Pratinjau 29 Des 2026.
-- Satu dokumen per situs. Draf terpisah dari terbitan; terbitan hanya bertambah.
-- Riwayat mengikuti pola Kenari (staf.sql): tiap baris = satu perubahan (siapa, kapan, dari apa ke apa), dan "Kembalikan" membatalkan perubahan baris itu saja.
-- Hak ubah: hanya akun pemilik dengan langkah kedua (kk__pemilik_mfa). Pengunjung hanya membaca yang sudah terbit.
-- Jalankan sesudah kolam/admin-google.sql. Aman diulang. Batal: isi/batal.sql
-- =====================================================================

-- Daftar isian yang boleh ada. Dibaca layar edit dan pemeriksa, jadi batasnya satu sumber.
-- jenis: teks, sakelar, pilihan (satu), pilih_banyak, waktu, tautan. aturan: maks, pola, kosong, daftar, host.
create table if not exists public.isi_kolom(
  situs text not null, bagian text not null, kolom text not null, urut int not null default 0,
  nama text not null, -- sebutan di layar dan di pesan salah
  jenis text not null check (jenis in ('teks','sakelar','pilihan','pilih_banyak','waktu','tautan')),
  aturan jsonb not null default '{}',
  primary key (situs, bagian, kolom)
);
create table if not exists public.isi_situs(
  situs text primary key,
  draf jsonb not null default '{}', draf_no int not null default 0,
  versi_terbit int not null default 0, -- 0 = belum pernah terbit, halaman memakai bawaan di kode
  diubah_oleh uuid, diubah_pada timestamptz
);
create table if not exists public.isi_versi(
  situs text not null references public.isi_situs(situs), versi int not null check (versi > 0),
  isi jsonb not null, oleh uuid, pada timestamptz not null default now(),
  kunci_berubah text[] not null default '{}', dikembalikan_dari int, -- terisi bila hasil "Kembalikan"
  primary key (situs, versi)
);
alter table public.isi_kolom enable row level security;
alter table public.isi_situs enable row level security;
alter table public.isi_versi enable row level security;
revoke all on table public.isi_kolom, public.isi_situs, public.isi_versi from public, anon, authenticated, service_role;

insert into public.isi_situs(situs) values ('koi') on conflict do nothing;
insert into public.isi_kolom(situs, bagian, kolom, urut, nama, jenis, aturan) values
  ('koi','pengumuman','nyala',1,'Pengumuman','sakelar','{}'),
  ('koi','pengumuman','judul',2,'Judul pengumuman','teks','{"maks":40,"kosong":true}'),
  ('koi','pengumuman','isi',3,'Isi pengumuman','teks','{"maks":160,"kosong":true}'),
  ('koi','pengumuman','jenis',4,'Jenis pengumuman','pilihan','{"daftar":["kabar","libur","gangguan"]}'),
  ('koi','pengumuman','mulai',5,'Mulai tampil','waktu','{"kosong":true}'),
  ('koi','pengumuman','sampai',6,'Berhenti tampil','waktu','{"kosong":true}'),
  ('koi','pengumuman','tempat',7,'Tempat tampil','pilih_banyak','{"daftar":["beranda","menu","kolam"]}'),
  ('koi','kontak','wa',1,'Nomor WhatsApp','teks','{"maks":14,"pola":"^628[0-9]{8,11}$"}'),
  ('koi','kontak','wa_pesan_umum',2,'Pesan WA umum','teks','{"maks":120,"kosong":true}'),
  ('koi','kontak','wa_pesan_event',3,'Pesan WA acara','teks','{"maks":120,"kosong":true}'),
  ('koi','kontak','instagram',4,'Akun Instagram','teks','{"maks":30,"pola":"^[A-Za-z0-9._]{1,30}$"}'),
  ('koi','kontak','tiktok',5,'Akun TikTok','teks','{"maks":24,"pola":"^[A-Za-z0-9._]{2,24}$"}'),
  ('koi','kontak','gofood',6,'Tautan GoFood','tautan','{"maks":300,"kosong":true,"host":["gofood.link","*.gofood.co.id"]}'),
  ('koi','kontak','grabfood',7,'Tautan GrabFood','tautan','{"maks":300,"kosong":true,"host":["*.grab.com","grab.onelink.me"]}')
on conflict (situs, bagian, kolom) do update set urut = excluded.urut, nama = excluded.nama, jenis = excluded.jenis, aturan = excluded.aturan;

-- p_penuh false = draf: boleh belum lengkap, tetapi kolom asing, jenis salah, terlalu panjang, dan tanda < > tetap ditolak.
create or replace function public.isi__periksa(p_situs text, p_isi jsonb, p_penuh boolean) returns void
language plpgsql stable security definer set search_path = public as $$
declare b record; k record; c isi_kolom; t text; v text; h text; w timestamptz; p jsonb;
begin
  if p_isi is null or jsonb_typeof(p_isi) <> 'object' then raise exception 'Isi tidak terbaca'; end if;
  if length(p_isi::text) > 200000 then raise exception 'Isinya terlalu besar'; end if;
  for b in select * from jsonb_each(p_isi) loop
    if jsonb_typeof(b.value) <> 'object' then raise exception 'Bagian % tidak terbaca', left(b.key, 40); end if;
    for k in select * from jsonb_each(b.value) loop
      select * into c from isi_kolom where situs = p_situs and bagian = b.key and kolom = k.key;
      if not found then raise exception 'Isian tidak dikenal: %.%', left(b.key, 40), left(k.key, 40); end if;
      t := jsonb_typeof(k.value);
      if t is distinct from (case c.jenis when 'sakelar' then 'boolean' when 'pilih_banyak' then 'array' else 'string' end) then
        raise exception '%: jenis isian salah', c.nama; end if;
      if c.jenis = 'sakelar' then continue; end if;
      if c.jenis = 'pilih_banyak' then
        if exists (select 1 from jsonb_array_elements(k.value) x where jsonb_typeof(x) <> 'string' or not c.aturan->'daftar' @> x)
           or jsonb_array_length(k.value) <> (select count(distinct x) from jsonb_array_elements(k.value) x) then
          raise exception '%: pilihan tidak dikenal', c.nama; end if;
        continue;
      end if;
      v := k.value #>> '{}';
      if length(v) > coalesce((c.aturan->>'maks')::int, 40) then
        raise exception '% terlalu panjang, paling banyak % huruf', c.nama, coalesce((c.aturan->>'maks')::int, 40); end if;
      if v ~ '[<>[:cntrl:]]' then raise exception '%: tanda < > dan baris baru tidak bisa dipakai', c.nama; end if;
      if c.jenis = 'pilihan' and not c.aturan->'daftar' @> k.value then raise exception '%: pilihan tidak dikenal', c.nama; end if;
      if not p_penuh or c.jenis = 'pilihan' then continue; end if;
      if btrim(v) = '' then
        if coalesce((c.aturan->>'kosong')::boolean, false) then continue; end if;
        raise exception '% belum diisi', c.nama;
      end if;
      if c.aturan ? 'pola' and v !~ (c.aturan->>'pola') then raise exception '% belum benar', c.nama; end if;
      if c.jenis = 'tautan' then
        h := lower(substring(v from '^https://([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)(?:[/?#][^[:space:]\\]*)?$'));
        if h is null or not exists (select 1 from jsonb_array_elements_text(c.aturan->'host') x
             where h = x or (left(x, 2) = '*.' and right(h, length(x) - 1) = substr(x, 2))) then
          raise exception '%: salin tautan lengkap dari aplikasinya (diawali https://)', c.nama; end if;
      elsif c.jenis = 'waktu' then
        if v !~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}(:[0-9]{2}([.][0-9]{1,6})?)?(Z|[+-][0-9]{2}:[0-9]{2})$' then raise exception '%: tanggal belum benar', c.nama; end if;
        begin w := v::timestamptz; exception when others then raise exception '%: tanggal belum benar', c.nama; end;
      end if;
    end loop;
  end loop;
  -- Pengumuman yang menyala wajib punya judul, tempat, dan tanggal berhenti, supaya tidak lupa dimatikan.
  p := p_isi->'pengumuman';
  if p_penuh and coalesce((p->>'nyala')::boolean, false) then
    if btrim(coalesce(p->>'judul', '')) = '' then raise exception 'Judul pengumuman belum diisi'; end if;
    if jsonb_array_length(coalesce(p->'tempat', '[]')) = 0 then raise exception 'Pilih tempat pengumuman tampil'; end if;
    if btrim(coalesce(p->>'sampai', '')) = '' then raise exception 'Isi kapan pengumuman berhenti'; end if;
    w := (p->>'sampai')::timestamptz;
    if w <= now() then raise exception 'Tanggal berhenti pengumuman sudah lewat'; end if;
    if w > now() + interval '60 days' then raise exception 'Pengumuman paling lama 60 hari'; end if;
    if btrim(coalesce(p->>'mulai', '')) <> '' and (p->>'mulai')::timestamptz >= w then raise exception 'Pengumuman berhenti sebelum mulai tampil'; end if;
  end if;
end $$;

-- Pintu semua fungsi pemilik. Mengembalikan baris situs; p_kunci = sekaligus mengantre bila HP lain sedang menyimpan.
create or replace function public.isi__buka(p_situs text, p_kunci boolean) returns public.isi_situs
language plpgsql security definer set search_path = public as $$
declare s isi_situs;
begin
  if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_kunci then select * into s from isi_situs where situs = p_situs for update;
  else select * into s from isi_situs where situs = p_situs; end if;
  if s.situs is null then raise exception 'Situs tidak dikenal'; end if;
  return s;
end $$;

create or replace function public.isi__terbit(p_situs text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select v.isi from isi_situs s join isi_versi v on v.situs = s.situs and v.versi = s.versi_terbit where s.situs = p_situs), '{}')
$$;

-- Isian yang beda antara dua dokumen, mis. {kontak.wa}
create or replace function public.isi__beda(a jsonb, b jsonb) returns text[]
language sql immutable set search_path = public as $$
  with x as (select g.key || '.' || k.key as n, k.value as v from jsonb_each(a) g, jsonb_each(g.value) k),
       y as (select g.key || '.' || k.key as n, k.value as v from jsonb_each(b) g, jsonb_each(g.value) k)
  select coalesce(array_agg(coalesce(x.n, y.n) order by coalesce(x.n, y.n)), '{}') from x full join y on x.n = y.n where x.v is distinct from y.v
$$;

create or replace function public.isi__versi_baru(p_situs text, p_isi jsonb, p_dari int) returns int
language plpgsql security definer set search_path = public as $$
declare v_no int := (select coalesce(max(versi), 0) + 1 from isi_versi where situs = p_situs);
begin
  insert into isi_versi(situs, versi, isi, oleh, kunci_berubah, dikembalikan_dari)
  values (p_situs, v_no, p_isi, auth.uid(), isi__beda(isi__terbit(p_situs), p_isi), p_dari);
  update isi_situs set versi_terbit = v_no where situs = p_situs;
  return v_no;
end $$;

-- Pengunjung: hanya yang sudah terbit. versi 0 dan isi kosong = halaman memakai bawaan di kode.
create or replace function public.isi_baca(p_situs text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('versi', coalesce((select versi_terbit from isi_situs where situs = p_situs), 0), 'isi', isi__terbit(p_situs))
$$;

create or replace function public.isi_draf(p_situs text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s isi_situs := isi__buka(p_situs, false);
begin
  return jsonb_build_object('isi', s.draf, 'no', s.draf_no, 'versi_terbit', s.versi_terbit, 'terbit', isi__terbit(p_situs),
    'belum_terbit', isi__beda(isi__terbit(p_situs), s.draf),
    'oleh', (select name from kk_staff where user_id = s.diubah_oleh), 'pada', s.diubah_pada,
    'kolom', (select coalesce(jsonb_agg(jsonb_build_object('bagian', bagian, 'kolom', kolom, 'nama', nama, 'jenis', jenis, 'aturan', aturan)
                order by bagian, urut), '[]') from isi_kolom where situs = p_situs));
end $$;

-- p_dari = no draf yang terakhir dibaca HP ini. Kiriman ulang isi yang sama (sinyal putus) diterima, bukan dianggap HP lain.
create or replace function public.isi_draf_simpan(p_situs text, p_isi jsonb, p_dari int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s isi_situs := isi__buka(p_situs, true);
begin
  perform isi__periksa(p_situs, p_isi, false);
  if isi__beda(p_isi, s.draf) = '{}' then return jsonb_build_object('no', s.draf_no); end if;
  if p_dari is distinct from s.draf_no then
    raise exception 'Baru saja diubah di HP lain. Muat ulang dulu.' using errcode = 'PT409'; end if;
  update isi_situs set draf = p_isi, draf_no = draf_no + 1, diubah_oleh = auth.uid(), diubah_pada = now() where situs = p_situs;
  return jsonb_build_object('no', s.draf_no + 1);
end $$;

-- p_draf = no draf yang dilihat di pratinjau. Terbit dua kali tidak membuat versi dobel.
create or replace function public.isi_terbitkan(p_situs text, p_draf int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s isi_situs := isi__buka(p_situs, true); v_no int;
begin
  if p_draf is distinct from s.draf_no then
    raise exception 'Draf sudah berubah sejak kamu lihat. Muat ulang dulu.' using errcode = 'PT409'; end if;
  if isi__beda(s.draf, isi__terbit(p_situs)) = '{}' then return jsonb_build_object('versi', s.versi_terbit, 'baru', false); end if;
  perform isi__periksa(p_situs, s.draf, true);
  v_no := isi__versi_baru(p_situs, s.draf, null);
  return jsonb_build_object('versi', v_no, 'baru', true);
end $$;

-- Memasang nilai kunci-kunci tertentu dari dokumen lain; tidak ada di sana = dihapus (kembali ke bawaan).
create or replace function public.isi__pasang(p_isi jsonb, p_kunci text[], p_dari jsonb) returns jsonb
language plpgsql immutable set search_path = public as $$
declare k text; j text[]; v jsonb := p_isi;
begin
  foreach k in array p_kunci loop
    j := string_to_array(k, '.');
    if p_dari #> j is null then v := v #- j;
    else v := jsonb_set(case when v ? j[1] then v else v || jsonb_build_object(j[1], '{}'::jsonb) end, j, p_dari #> j); end if;
    if v->j[1] = '{}' then v := v - j[1]; end if;
  end loop;
  return v;
end $$;

-- sebelum/sesudah/sekarang null = bawaan di kode. sekarang = yang tayang saat ini, untuk "sekarang X, jadi Y".
create or replace function public.isi_riwayat(p_situs text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s isi_situs := isi__buka(p_situs, false); v_kini jsonb := isi__terbit(p_situs);
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id', v.versi, 'pada', v.pada, 'oleh', st.name, 'dikembalikan_dari', v.dikembalikan_dari,
      'perubahan', (select coalesce(jsonb_agg(jsonb_build_object('kunci', k, 'nama', coalesce(c.nama, k),
          'sebelum', l.isi #> string_to_array(k, '.'), 'sesudah', v.isi #> string_to_array(k, '.'), 'sekarang', v_kini #> string_to_array(k, '.')) order by c.bagian, c.urut), '[]')
        from unnest(v.kunci_berubah) k left join isi_kolom c on c.situs = v.situs and c.bagian || '.' || c.kolom = k)) order by v.versi desc)
    from (select * from isi_versi where situs = s.situs order by versi desc limit 200) v
    left join isi_versi l on l.situs = v.situs and l.versi = v.versi - 1
    left join kk_staff st on st.user_id = v.oleh), '[]');
end $$;

-- Membatalkan satu baris riwayat: isian yang berubah di baris itu kembali ke isi sebelumnya dan langsung tayang. Isian lain tidak tersentuh.
-- Ikut tercatat sebagai baris baru, jadi bisa dikembalikan lagi. Tidak memakai pemeriksaan penuh: di keadaan darurat harus selalu bisa.
create or replace function public.isi_kembalikan(p_situs text, p_id int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s isi_situs := isi__buka(p_situs, true); r isi_versi; v_lama jsonb; v_terbit jsonb := isi__terbit(p_situs); v_isi jsonb; v_draf jsonb; v_no int := s.versi_terbit;
begin
  select * into r from isi_versi where situs = s.situs and versi = p_id;
  if r.versi is null then raise exception 'Riwayat itu tidak ada'; end if;
  v_lama := coalesce((select isi from isi_versi where situs = s.situs and versi = p_id - 1), '{}');
  v_isi := isi__pasang(v_terbit, r.kunci_berubah, v_lama);
  if isi__beda(v_isi, v_terbit) = '{}' then return jsonb_build_object('versi', v_no, 'baru', false); end if;
  -- Draf ikut kembali, kecuali isian yang sedang ditulis pemilik dan belum terbit.
  v_draf := isi__pasang(s.draf, array(select unnest(r.kunci_berubah) except select unnest(isi__beda(s.draf, v_terbit))), v_lama);
  v_no := isi__versi_baru(p_situs, v_isi, p_id);
  if v_draf <> s.draf then
    update isi_situs set draf = v_draf, draf_no = draf_no + 1, diubah_oleh = auth.uid(), diubah_pada = now() where situs = p_situs;
  end if;
  return jsonb_build_object('versi', v_no, 'baru', true);
end $$;

revoke all on function public.isi__periksa(text, jsonb, boolean), public.isi__buka(text, boolean), public.isi__terbit(text), public.isi__beda(jsonb, jsonb),
  public.isi__versi_baru(text, jsonb, int), public.isi_baca(text), public.isi_draf(text), public.isi_draf_simpan(text, jsonb, int), public.isi_terbitkan(text, int),
  public.isi__pasang(jsonb, text[], jsonb), public.isi_riwayat(text), public.isi_kembalikan(text, int) from public, anon, authenticated, service_role;
grant execute on function public.isi_baca(text) to anon, authenticated;
grant execute on function public.isi_draf(text), public.isi_draf_simpan(text, jsonb, int), public.isi_terbitkan(text, int), public.isi_riwayat(text),
  public.isi_kembalikan(text, int) to authenticated;
