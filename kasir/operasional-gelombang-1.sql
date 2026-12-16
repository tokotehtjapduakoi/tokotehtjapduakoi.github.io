-- Operasional & peralatan karavan · Gelombang 1 (16 Des 2026, chat Cek Barang/stok)
-- Rencana: RANCANGAN/koi/operasional/RENCANA-GELOMBANG.md. Jalankan SETELAH kolam/setup.sql dan kasir/cek-barang/setup.sql.
-- Isi: (1) tugas buka/tutup diatur pemilik, berulang tiap N hari (ganti checklist 5 butir yang hanya tersimpan di HP);
--      (2) tugas jenis angka (suhu kulkas) dengan batas -> merah di atas layar pemilik;
--      (3) daftar alat + status Normal/Rusak + riwayat; (4) lapor rusak (pilih alat, foto, 1 kalimat).
-- Dipasang MATI: op_setelan.aktif = false. Selama mati, fungsi kru membalas {aktif:false} dan tidak mencatat apa pun.
-- Kru hanya mengisi saat buka & tutup (lapor rusak = sukarela saat ada kejadian, bukan permintaan).
-- Kru tidak melihat rupiah apa pun: tabel ini memang tidak menyimpan harga.
-- Aman diulang. Batalkan: batal-operasional-gelombang-1.sql (data tetap ada).

-- ---------- Tabel ----------
create table if not exists public.op_setelan (
  id int primary key default 1 check (id = 1),
  aktif boolean not null default false
);
insert into public.op_setelan (id) values (1) on conflict (id) do nothing;

create table if not exists public.op_alat (
  id uuid primary key default gen_random_uuid(),
  nama text not null check (char_length(btrim(nama)) between 1 and 60),
  tempat text not null default '' check (char_length(tempat) <= 60),
  tgl_beli date,
  garansi_sampai date,
  kontak_servis text not null default '' check (char_length(kontak_servis) <= 120),
  catatan text not null default '' check (char_length(catatan) <= 300),
  urut int not null default 0,
  arsip boolean not null default false,
  dibuat timestamptz not null default now()
);

create table if not exists public.op_tugas (
  id uuid primary key default gen_random_uuid(),
  judul text not null check (char_length(btrim(judul)) between 1 and 80),
  momen text not null check (momen in ('buka','tutup')),
  jenis text not null default 'centang' check (jenis in ('centang','angka')),
  satuan text not null default '' check (char_length(satuan) <= 10),
  batas_min numeric, batas_max numeric,
  tiap_hari int not null default 1 check (tiap_hari between 1 and 365),   -- 1 = tiap hari, 7 = mingguan, 14 = servis 2 minggu
  mulai date not null default ((now() at time zone 'Asia/Makassar')::date),
  alat_id uuid references public.op_alat(id),
  urut int not null default 0,
  aktif boolean not null default true,
  check (jenis = 'angka' or (batas_min is null and batas_max is null)),
  check (batas_min is null or batas_max is null or batas_min <= batas_max)
);

-- Satu tabel catatan: tugas selesai, angka, lapor rusak, perbaikan (pemilik). id dibuat HP -> kirim ulang tidak dobel.
create table if not exists public.op_catat (
  id uuid primary key,
  jenis text not null check (jenis in ('tugas','rusak','baik')),
  tugas_id uuid references public.op_tugas(id),
  alat_id uuid references public.op_alat(id),
  tanggal date not null default ((now() at time zone 'Asia/Makassar')::date),  -- tanggal WITA, dari server
  nilai numeric,
  luar_batas boolean not null default false,
  teks text not null default '' check (char_length(teks) <= 300),
  foto text unique check (foto ~ '^alat/[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$'),
  oleh_user uuid not null,
  oleh_nama text not null,
  waktu timestamptz not null default now(),
  check (jenis <> 'tugas' or tugas_id is not null),
  check (jenis = 'tugas' or alat_id is not null)
);
create unique index if not exists op_catat_tugas_sehari on public.op_catat (tugas_id, tanggal) where jenis = 'tugas';
create index if not exists op_catat_alat on public.op_catat (alat_id, waktu desc);
create index if not exists op_catat_waktu on public.op_catat (waktu desc);

-- Draf tugas awal (pemilik mengoreksi di kasir/alat/pemilik.html). Hanya diisi kalau belum ada tugas sama sekali.
-- 10 butir pertama = checklist lama di Kasir; sisanya saran riset (suhu kulkas, utilitas, kebersihan mingguan).
insert into public.op_tugas (judul, momen, jenis, satuan, batas_min, batas_max, tiap_hari, urut)
select v.* from (values
  ('Gas & kompor aman','buka','centang','',null::numeric,null::numeric,1,1),
  ('Es batu cukup','buka','centang','',null,null,1,2),
  ('Konsentrat teh siap','buka','centang','',null,null,1,3),
  ('Meja & karavan bersih','buka','centang','',null,null,1,4),
  ('Uang kecil di laci','buka','centang','',null,null,1,5),
  ('Suhu kulkas (lihat termometer)','buka','angka','°C',0,5,1,6),
  ('Kompor & gas dimatikan','tutup','centang','',null,null,1,11),
  ('Alat dicuci','tutup','centang','',null,null,1,12),
  ('Bahan disimpan di kulkas','tutup','centang','',null,null,1,13),
  ('Sampah dibuang','tutup','centang','',null,null,1,14),
  ('Karavan dikunci','tutup','centang','',null,null,1,15),
  ('Cek sisa gas, kertas struk, token listrik (kurang? tulis di grup)','tutup','centang','',null,null,1,16),
  ('Bersihkan kulkas & buang bahan basi','tutup','centang','',null,null,7,17),
  ('Cuci saringan & dispenser sampai bersih','tutup','centang','',null,null,7,18)
) v(judul, momen, jenis, satuan, batas_min, batas_max, tiap_hari, urut)
where not exists (select 1 from public.op_tugas);

-- ---------- Hak akses ----------
alter table public.op_setelan enable row level security;
alter table public.op_alat enable row level security;
alter table public.op_tugas enable row level security;
alter table public.op_catat enable row level security;
revoke all on public.op_setelan, public.op_alat, public.op_tugas, public.op_catat from public, anon, authenticated;
-- Pemilik (login 2 langkah): atur alat & tugas & sakelar; catatan hanya dibaca (perbaikan lewat op_alat_baik). Tanpa hapus.
grant select, insert, update on public.op_alat, public.op_tugas to authenticated;
grant select, update on public.op_setelan to authenticated;
grant select on public.op_catat to authenticated;
do $$
declare t text;
begin
  foreach t in array array['op_setelan','op_alat','op_tugas','op_catat'] loop
    execute format('drop policy if exists op_pemilik on public.%I', t);
    execute format('create policy op_pemilik on public.%I for all to authenticated using (public.kk_owner_mfa()) with check (public.kk_owner_mfa())', t);
  end loop;
end $$;

-- Foto lapor rusak: bucket privat cek-barang yang sudah ada, folder alat/<id akun>/. Pemilik melihat lewat cb_lihat.
drop policy if exists op_unggah on storage.objects;
create policy op_unggah on storage.objects for insert to authenticated with check (bucket_id = 'cek-barang'
  and (storage.foldername(name))[1] = 'alat' and (storage.foldername(name))[2] = auth.uid()::text and public.kk_is_staff());

-- ---------- Internal ----------
create or replace function public.op__aktif() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select aktif from op_setelan where id = 1), false)
$$;
create or replace function public.op__hari() returns date
language sql stable as $$ select (now() at time zone 'Asia/Makassar')::date $$;
-- Tugas jatuh tempo: belum pernah dikerjakan dalam tiap_hari terakhir (yang terlewat tetap muncul sampai dikerjakan).
create or replace function public.op__jatuh_tempo(p_tugas public.op_tugas) returns boolean
language sql stable security definer set search_path = public as $$
  select p_tugas.aktif and p_tugas.mulai <= op__hari()
    and not exists (select 1 from op_catat c where c.jenis = 'tugas' and c.tugas_id = p_tugas.id
                    and c.tanggal > op__hari() - p_tugas.tiap_hari)
$$;
revoke all on function public.op__aktif(), public.op__hari(), public.op__jatuh_tempo(public.op_tugas) from public, anon, authenticated;

-- ---------- Untuk karyawan ----------
-- Daftar tugas momen ini (buka/tutup) + daftar alat untuk lapor rusak. Tanpa rupiah, tanpa riwayat orang lain.
create or replace function public.op_kru(p_momen text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus karyawan' using errcode = '28000'; end if;
  if not op__aktif() then return jsonb_build_object('aktif', false); end if;
  if p_momen not in ('buka','tutup') then raise exception 'Momen tidak dikenal'; end if;
  return jsonb_build_object('aktif', true, 'tanggal', op__hari(),
    'tugas', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'judul', t.judul, 'jenis', t.jenis, 'satuan', t.satuan,
                'batas_min', t.batas_min, 'batas_max', t.batas_max, 'alat', a.nama) order by t.urut, t.judul), '[]')
              from op_tugas t left join op_alat a on a.id = t.alat_id
              where t.momen = p_momen and op__jatuh_tempo(t)),
    'alat', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'nama', a.nama, 'tempat', a.tempat) order by a.urut, a.nama), '[]')
             from op_alat a where not a.arsip));
end $$;

-- Kirim tugas selesai. p = {baris:[{id (uuid dari HP), tugas_id, nilai?}]}. Tugas yang sudah tercatat hari ini dilewati (tidak dobel).
create or replace function public.op_kru_kirim(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b jsonb; t op_tugas; v numeric; n int := 0; nama text;
begin
  if not kk_is_staff() then raise exception 'Khusus karyawan' using errcode = '28000'; end if;
  if not op__aktif() then raise exception 'Fitur tugas belum dinyalakan pemilik'; end if;
  if jsonb_typeof(p->'baris') <> 'array' or jsonb_array_length(p->'baris') > 50 then raise exception 'Isian tidak valid'; end if;
  select name into nama from kk_staff where user_id = auth.uid();
  for b in select * from jsonb_array_elements(p->'baris') loop
    select * into t from op_tugas where id = (b->>'tugas_id')::uuid and aktif;
    if not found then continue; end if;   -- tugas dihapus/dimatikan pemilik setelah HP memuatnya
    v := null;
    if t.jenis = 'angka' then
      begin v := replace(b->>'nilai', ',', '.')::numeric; exception when others then v := null; end;
      if v is null or v < -50 or v > 150 then raise exception 'Isi angka untuk: %', t.judul; end if;
    end if;
    insert into op_catat (id, jenis, tugas_id, alat_id, nilai, luar_batas, oleh_user, oleh_nama)
    values ((b->>'id')::uuid, 'tugas', t.id, t.alat_id, v,
            coalesce(v < t.batas_min, false) or coalesce(v > t.batas_max, false), auth.uid(), coalesce(nama, 'Karyawan'))
    on conflict do nothing;
    if found then n := n + 1; end if;
  end loop;
  return jsonb_build_object('ok', true, 'tercatat', n);
end $$;

-- Lapor rusak. p = {id (uuid dari HP), alat_id, teks, foto ('alat/<uid>/<id>.jpg', wajib & sudah terunggah)}.
create or replace function public.op_lapor_rusak(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id uuid := (p->>'id')::uuid; v_foto text := p->>'foto'; nama text;
begin
  if not kk_is_staff() then raise exception 'Khusus karyawan' using errcode = '28000'; end if;
  if not op__aktif() then raise exception 'Fitur lapor rusak belum dinyalakan pemilik'; end if;
  if exists (select 1 from op_catat where id = v_id) then return jsonb_build_object('ok', true, 'ulang', true); end if;
  if not exists (select 1 from op_alat where id = (p->>'alat_id')::uuid and not arsip) then raise exception 'Alat tidak ditemukan'; end if;
  if char_length(btrim(coalesce(p->>'teks', ''))) not between 3 and 300 then raise exception 'Tulis satu kalimat: apa yang rusak'; end if;
  if v_foto is null or v_foto <> ('alat/' || auth.uid()::text || '/' || v_id::text || '.jpg')
     or not exists (select 1 from storage.objects o where o.bucket_id = 'cek-barang' and o.name = v_foto) then
    raise exception 'Foto belum terunggah';
  end if;
  select name into nama from kk_staff where user_id = auth.uid();
  insert into op_catat (id, jenis, alat_id, teks, foto, oleh_user, oleh_nama)
  values (v_id, 'rusak', (p->>'alat_id')::uuid, btrim(p->>'teks'), v_foto, auth.uid(), coalesce(nama, 'Karyawan'));
  return jsonb_build_object('ok', true);
end $$;

-- ---------- Untuk pemilik ----------
-- Tandai alat sudah baik lagi (diperbaiki/servis), dengan catatan singkat.
create or replace function public.op_alat_baik(p_alat uuid, p_teks text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik' using errcode = '28000'; end if;
  insert into op_catat (id, jenis, alat_id, teks, oleh_user, oleh_nama)
  values (gen_random_uuid(), 'baik', p_alat, left(btrim(coalesce(p_teks, '')), 300), auth.uid(), 'Pemilik');
  return jsonb_build_object('ok', true);
end $$;

-- Ringkasan pemilik: yang perlu ditindak paling atas (alat rusak, angka di luar batas 7 hari, tugas terlewat), lalu riwayat 30 hari.
create or replace function public.op_ringkas() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik' using errcode = '28000'; end if;
  return jsonb_build_object('aktif', op__aktif(), 'tanggal', op__hari(),
    'rusak', (select coalesce(jsonb_agg(x order by x->>'waktu' desc), '[]') from (
        select jsonb_build_object('alat_id', a.id, 'alat', a.nama, 'teks', c.teks, 'foto', c.foto, 'oleh', c.oleh_nama, 'waktu', c.waktu) x
        from op_alat a cross join lateral (select * from op_catat c where c.alat_id = a.id and c.jenis in ('rusak','baik') order by c.waktu desc limit 1) c
        where c.jenis = 'rusak' and not a.arsip) s),
    'luar_batas', (select coalesce(jsonb_agg(jsonb_build_object('judul', t.judul, 'nilai', c.nilai, 'satuan', t.satuan, 'batas_min', t.batas_min,
                     'batas_max', t.batas_max, 'oleh', c.oleh_nama, 'waktu', c.waktu) order by c.waktu desc), '[]')
                   from op_catat c join op_tugas t on t.id = c.tugas_id where c.luar_batas and c.tanggal > op__hari() - 7),
    'terlewat', (select coalesce(jsonb_agg(jsonb_build_object('judul', t.judul, 'momen', t.momen, 'tiap_hari', t.tiap_hari,
                   'terakhir', (select max(c.tanggal) from op_catat c where c.tugas_id = t.id and c.jenis = 'tugas')) order by t.momen, t.urut), '[]')
                 -- terlewat = sudah jatuh tempo sejak kemarin dan sampai sekarang belum dikerjakan
                 from op_tugas t where t.aktif and t.mulai <= op__hari() - 1
                   and not exists (select 1 from op_catat c where c.jenis = 'tugas' and c.tugas_id = t.id
                                   and c.tanggal >= op__hari() - t.tiap_hari)),
    'riwayat', (select coalesce(jsonb_agg(jsonb_build_object('jenis', c.jenis, 'judul', coalesce(t.judul, ''), 'alat', coalesce(a.nama, ''),
                  'nilai', c.nilai, 'luar_batas', c.luar_batas, 'teks', c.teks, 'foto', c.foto, 'oleh', c.oleh_nama, 'waktu', c.waktu) order by c.waktu desc), '[]')
                from (select * from op_catat where waktu > now() - interval '30 days' order by waktu desc limit 300) c
                left join op_tugas t on t.id = c.tugas_id left join op_alat a on a.id = c.alat_id));
end $$;

revoke all on function public.op_kru(text), public.op_kru_kirim(jsonb), public.op_lapor_rusak(jsonb),
  public.op_alat_baik(uuid, text), public.op_ringkas() from public, anon;
grant execute on function public.op_kru(text), public.op_kru_kirim(jsonb), public.op_lapor_rusak(jsonb),
  public.op_alat_baik(uuid, text), public.op_ringkas() to authenticated;
