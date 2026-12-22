-- Keuangan pemilik · gelombang (g) · 16 Des 2026 · batalkan: kolam/batal-keuangan-g.sql
-- Dari REKAP-SARAN-KEUANGAN-TAMBAHAN.md: #52 + U15 kartu skor kesehatan (cadangan dalam "hari karavan bertahan"),
-- U24 samarkan angka di layar, U1 + #48 catat cepat satu baris ("es batu 20, gas 22") dengan tanda kemungkinan dobel,
-- #54 gudang dokumen penting + tanggal habis. SEMUA dipasang MATI (sakelar di Keuangan → Atur).
-- Butuh kolam/keuangan.sql, keuangan-c.sql, keuangan-f.sql. PRIVASI sama: semua fungsi khusus pemilik + 2 langkah;
-- tabel baru RLS nyala tanpa kebijakan, tanpa izin langsung. Fungsi Kasir hanya dibaca lewat keu__dasar.

alter table public.keu_settings add column if not exists skor_nyala boolean not null default false;     -- 52 + U15
alter table public.keu_settings add column if not exists samar_nyala boolean not null default false;    -- U24
alter table public.keu_settings add column if not exists cepat_nyala boolean not null default false;    -- U1 + 48
alter table public.keu_settings add column if not exists dokumen_nyala boolean not null default false;  -- 54

-- ---------- Gudang dokumen penting (54): yang dicatat hanya nama, tanggal habis, dan TEMPAT simpannya ----------
create table if not exists public.keu_dokumen(
  id bigserial primary key,
  nama text not null check (length(trim(nama)) between 2 and 80),
  jenis text not null default 'lain' check (jenis in ('sewa','izin','pajak','kontrak','asuransi','kendaraan','lain')),
  berlaku_sampai date,
  disimpan_di text not null default '' check (length(disimpan_di) <= 120),
  ket text not null default '' check (length(ket) <= 200),
  at timestamptz not null default now()
);
alter table public.keu_dokumen enable row level security;
revoke all on public.keu_dokumen from public, anon, authenticated;
revoke all on sequence public.keu_dokumen_id_seq from public, anon, authenticated;

-- ---------- Sakelar (menggantikan versi f; nama lama tetap) ----------
create or replace function public.keu_sakelar_set(p_nama text, p_nyala boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform keu__pemilik();
  if p_nama = 'neraca' then update keu_settings set neraca_nyala = coalesce(p_nyala, false) where id = 1;
  elsif p_nama = 'aset' then update keu_settings set aset_nyala = coalesce(p_nyala, false) where id = 1;
  elsif p_nama = 'api' then update keu_settings set api_nyala = coalesce(p_nyala, false) where id = 1;
  elsif p_nama = 'skor' then update keu_settings set skor_nyala = coalesce(p_nyala, false) where id = 1;
  elsif p_nama = 'samar' then update keu_settings set samar_nyala = coalesce(p_nyala, false) where id = 1;
  elsif p_nama = 'cepat' then update keu_settings set cepat_nyala = coalesce(p_nyala, false) where id = 1;
  elsif p_nama = 'dokumen' then update keu_settings set dokumen_nyala = coalesce(p_nyala, false) where id = 1;
  else raise exception 'Sakelar tidak dikenal'; end if;
  perform pos__audit('keu_settings', '1', 'sakelar', null, jsonb_build_object(p_nama, p_nyala));
  return keu_settings_get();
end $$;

-- ---------- Dokumen ----------
create or replace function public.keu_dokumen_daftar() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_hari date := (now() at time zone 'Asia/Makassar')::date;
begin
  perform keu__pemilik();
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'nama', nama, 'jenis', jenis, 'berlaku_sampai', berlaku_sampai,
      'sisa_hari', berlaku_sampai - v_hari, 'disimpan_di', disimpan_di, 'ket', ket)
      order by berlaku_sampai nulls last, nama) from keu_dokumen), '[]'::jsonb);
end $$;

create or replace function public.keu_dokumen_simpan(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id bigint := nullif(p->>'id', '')::bigint; v_tgl date := nullif(p->>'berlaku_sampai', '')::date;
  v_nama text := trim(coalesce(p->>'nama', '')); v_jenis text := coalesce(nullif(p->>'jenis', ''), 'lain');
begin
  perform keu__pemilik();
  if length(v_nama) not between 2 and 80 then raise exception 'Nama dokumen 2 sampai 80 huruf'; end if;
  if v_jenis not in ('sewa','izin','pajak','kontrak','asuransi','kendaraan','lain') then raise exception 'Jenis dokumen tidak dikenal'; end if;
  if v_tgl is not null and (v_tgl < date '2000-01-01' or v_tgl > date '2100-01-01') then raise exception 'Tanggal tidak wajar'; end if;
  if v_id is null then
    if (select count(*) from keu_dokumen) >= 200 then raise exception 'Dokumen sudah 200, hapus yang lama dulu'; end if;
    insert into keu_dokumen(nama, jenis, berlaku_sampai, disimpan_di, ket)
    values (v_nama, v_jenis, v_tgl, left(trim(coalesce(p->>'disimpan_di', '')), 120), left(trim(coalesce(p->>'ket', '')), 200));
  else
    update keu_dokumen set nama = v_nama, jenis = v_jenis, berlaku_sampai = v_tgl,
      disimpan_di = left(trim(coalesce(p->>'disimpan_di', '')), 120), ket = left(trim(coalesce(p->>'ket', '')), 200) where id = v_id;
    if not found then raise exception 'Dokumen tidak ditemukan'; end if;
  end if;
  return keu_dokumen_daftar();
end $$;

create or replace function public.keu_dokumen_hapus(p_id bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform keu__pemilik();
  delete from keu_dokumen where id = p_id;
  if not found then raise exception 'Dokumen tidak ditemukan'; end if;
  return keu_dokumen_daftar();
end $$;

-- ---------- Catat cepat satu baris (U1) + tanda kemungkinan dobel (48) ----------
-- "es batu 20, gas 22rb, parkir 2.000" → tiga belanja kecil. Angka < 1.000 tanpa satuan dibaca ribuan (20 = Rp20.000);
-- "rb"/"k" = ribu, "jt" = juta. p_simpan = false hanya memeriksa (pratinjau), true menyimpan semuanya sekaligus.
create or replace function public.keu__baca_cepat(p_teks text) returns jsonb
language plpgsql immutable set search_path = public as $$
declare o jsonb := '[]'; v_bag text; m text[]; v_ket text; v_n numeric;
begin
  foreach v_bag in array regexp_split_to_array(coalesce(p_teks, ''), '[,;\n]+') loop
    v_bag := trim(v_bag);
    continue when v_bag = '';
    m := regexp_match(lower(v_bag), '^(.*?)\s*(?:rp\.?\s*)?([0-9]+(?:[.,][0-9]+)*)\s*(rb|ribu|k|jt|juta)?$');
    if m is null or trim(m[1]) = '' then
      o := o || jsonb_build_object('teks', left(v_bag, 60), 'galat', 'Tulis nama lalu jumlah, misalnya: es batu 20');
      continue;
    end if;
    v_ket := initcap(trim(m[1]));
    if m[3] in ('jt','juta') then v_n := replace(m[2], ',', '.')::numeric * 1000000;
    elsif m[3] in ('rb','ribu','k') then v_n := replace(m[2], ',', '.')::numeric * 1000;
    elsif m[2] ~ '[.,][0-9]{3}$' then v_n := regexp_replace(m[2], '[.,]', '', 'g')::numeric;   -- 2.000 / 2,000
    else v_n := replace(m[2], ',', '.')::numeric; if v_n < 1000 then v_n := v_n * 1000; end if;
    end if;
    if v_n is null or v_n < 100 or v_n > 100000000 then
      o := o || jsonb_build_object('teks', left(v_bag, 60), 'galat', 'Jumlah tidak wajar');
    else
      o := o || jsonb_build_object('ket', left(v_ket, 120), 'jumlah', round(v_n)::bigint);
    end if;
  end loop;
  return o;
end $$;

create or replace function public.keu_kas_cepat(p_teks text, p_simpan boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_hari date := (now() at time zone 'Asia/Makassar')::date; v_baris jsonb; o jsonb := '[]'; x jsonb; v_galat int;
begin
  perform keu__pemilik();
  if not (select cepat_nyala from keu_settings where id = 1) then raise exception 'Catat cepat belum dinyalakan'; end if;
  if length(coalesce(p_teks, '')) > 600 then raise exception 'Terlalu panjang, pecah jadi beberapa kali'; end if;
  v_baris := keu__baca_cepat(p_teks);
  if jsonb_array_length(v_baris) = 0 then raise exception 'Belum ada yang ditulis'; end if;
  if jsonb_array_length(v_baris) > 20 then raise exception 'Paling banyak 20 belanja sekali catat'; end if;
  for x in select * from jsonb_array_elements(v_baris) loop
    if x ? 'galat' then o := o || x; continue; end if;
    -- kemungkinan dobel: jumlah sama + nama sama, dicatat hari ini atau kemarin (belanja kecil/usaha di kas di tangan)
    -- atau jumlah sama masih menunggu di titipan Claude (foto nota sudah dikirim, lalu diketik lagi)
    o := o || (x || jsonb_build_object('dobel', exists (select 1 from keu_kas k where k.jenis in ('belanja_kecil','belanja_usaha')
          and k.jumlah = (x->>'jumlah')::bigint and k.tanggal >= v_hari - 1
          and regexp_replace(lower(k.ket), '\s+', ' ', 'g') = regexp_replace(lower(x->>'ket'), '\s+', ' ', 'g'))
        or exists (select 1 from keu_draf d where d.status = 'menunggu' and d.jumlah = (x->>'jumlah')::bigint and d.tanggal >= v_hari - 2)));
  end loop;
  select count(*) into v_galat from jsonb_array_elements(o) e where e ? 'galat';
  if not p_simpan then
    return jsonb_build_object('baris', o, 'galat', v_galat, 'total', coalesce((select sum((e->>'jumlah')::bigint) from jsonb_array_elements(o) e where not e ? 'galat'), 0));
  end if;
  if v_galat > 0 then raise exception 'Ada baris yang belum terbaca, perbaiki dulu'; end if;
  perform keu__terbuka(v_hari);
  insert into keu_kas(jenis, jumlah, ket, tanggal)
  select 'belanja_kecil', (e->>'jumlah')::bigint, e->>'ket', v_hari from jsonb_array_elements(o) e;
  return keu_kas_status() || jsonb_build_object('dicatat', jsonb_array_length(o));
end $$;

-- ---------- Kartu skor kesehatan (52) + hari karavan bertahan (U15) ----------
-- warna: hijau / kuning / merah / abu (abu = datanya belum ada, beserta cara melengkapinya)
create or replace function public.keu_skor() returns jsonb
language plpgsql security definer set search_path = public as $$
declare s keu_settings; v_hari date := (now() at time zone 'Asia/Makassar')::date; r jsonb; k jsonb; d jsonb;
  v_cad bigint; v_tetap bigint; v_bertahan int; v_n int; v_m int; v_tot int; o jsonb := '[]'; v_ada_kasir boolean;
begin
  perform keu__pemilik();
  select * into s from keu_settings where id = 1;
  if not s.skor_nyala then raise exception 'Kartu skor belum dinyalakan'; end if;
  r := keu_rencana(); k := keu_kas_status(); d := keu__dasar();
  -- 1. Bertahan berapa hari tanpa penjualan: (saldo usaha + dana cadangan) ÷ (biaya tetap + bagian pemilik) per hari
  v_cad := (r->'cadangan'->>'saldo')::bigint; v_tetap := (r->>'biaya_tetap')::bigint + s.gaji_pemilik;
  if s.saldo_usaha is null or v_tetap <= 0 then
    o := o || jsonb_build_object('kunci', 'bertahan', 'judul', 'Karavan bertahan', 'warna', 'abu', 'nilai', null,
      'teks', 'Isi saldo rekening usaha dan tagihan rutin di Rencana.');
  else
    v_bertahan := floor((s.saldo_usaha + v_cad) * 30.0 / v_tetap);
    o := o || jsonb_build_object('kunci', 'bertahan', 'judul', 'Karavan bertahan', 'nilai', v_bertahan,
      'warna', case when v_bertahan >= 60 then 'hijau' when v_bertahan >= 30 then 'kuning' else 'merah' end,
      'teks', format('%s hari tanpa penjualan sama sekali: (saldo usaha %s + cadangan %s) ÷ biaya tetap %s per bulan.',
                     v_bertahan, keu__rp(s.saldo_usaha), keu__rp(v_cad), keu__rp(v_tetap)));
  end if;
  -- 2. Tagihan rutin
  select count(*) filter (where (t->>'sisa_hari')::int < 0), count(*) filter (where (t->>'sisa_hari')::int between 0 and 3)
    into v_n, v_m from jsonb_array_elements(r->'tagihan') t where (t->>'aktif')::boolean and not (t->>'dibayar')::boolean;
  o := o || jsonb_build_object('kunci', 'tagihan', 'judul', 'Tagihan', 'nilai', v_n,
    'warna', case when v_n > 0 then 'merah' when v_m > 0 then 'kuning' else 'hijau' end,
    'teks', case when v_n > 0 then format('%s lewat jatuh tempo.', v_n) when v_m > 0 then format('%s jatuh tempo ≤3 hari.', v_m) else 'Tidak ada yang telat.' end);
  -- 3. Utang usaha
  select count(*) filter (where jatuh_tempo < v_hari), count(*) filter (where jatuh_tempo between v_hari and v_hari + 7)
    into v_n, v_m from keu_utang where dibayar < jumlah;
  o := o || jsonb_build_object('kunci', 'utang', 'judul', 'Utang usaha', 'nilai', v_n,
    'warna', case when v_n > 0 then 'merah' when v_m > 0 then 'kuning' else 'hijau' end,
    'teks', case when v_n > 0 then format('%s cicilan lewat tempo.', v_n) when v_m > 0 then format('%s jatuh tempo minggu ini.', v_m) else 'Aman.' end);
  -- 4. Bahan terhadap patokan 35% (butuh data Kasir; penjualan karavan masih di ESB)
  v_ada_kasir := exists (select 1 from pos_notas where status = 'lunas' and client_at >= now() - interval '30 days');
  o := o || case when not v_ada_kasir then jsonb_build_object('kunci', 'bahan', 'judul', 'Bahan', 'warna', 'abu', 'nilai', null,
      'teks', 'Menunggu data Kasir Koi (penjualan masih di ESB).')
    else jsonb_build_object('kunci', 'bahan', 'judul', 'Bahan', 'nilai', d->'bahan_pct',
      'warna', case when (d->>'bahan_pct')::numeric <= 35 then 'hijau' when (d->>'bahan_pct')::numeric <= 38 then 'kuning' else 'merah' end,
      'teks', format('%s%% dari omzet (patokan 35%%).', d->>'bahan_pct')) end;
  -- 5. Kas di tangan terhadap batas
  o := o || jsonb_build_object('kunci', 'kas', 'judul', 'Kas di tangan', 'nilai', (k->>'saldo')::bigint,
    'warna', case when (k->>'lewat_batas')::boolean then 'merah' when (k->>'batas')::bigint > 0 and (k->>'saldo')::bigint >= 0.8 * (k->>'batas')::bigint then 'kuning' else 'hijau' end,
    'teks', case when (k->>'lewat_batas')::boolean then 'Lewat batas, setor sebagian.' else 'Di bawah batas.' end);
  -- 6. Dokumen penting (kalau gudang dokumen dinyalakan)
  if s.dokumen_nyala then
    select count(*) filter (where berlaku_sampai < v_hari + 7), count(*) filter (where berlaku_sampai between v_hari + 7 and v_hari + 30), count(*)
      into v_n, v_m, v_tot from keu_dokumen;
    o := o || jsonb_build_object('kunci', 'dokumen', 'judul', 'Dokumen', 'nilai', v_n,
      'warna', case when v_tot = 0 then 'abu' when v_n > 0 then 'merah' when v_m > 0 then 'kuning' else 'hijau' end,   -- merah: habis / ≤7 hari
      'teks', case when v_tot = 0 then 'Belum ada dokumen dicatat.' when v_n > 0 then format('%s habis atau tinggal ≤7 hari, segera urus.', v_n)
                   when v_m > 0 then format('%s habis dalam 30 hari.', v_m) else 'Semua masih berlaku.' end);
  end if;
  return jsonb_build_object('indikator', o,
    'merah', (select count(*) from jsonb_array_elements(o) e where e->>'warna' = 'merah'),
    'kuning', (select count(*) from jsonb_array_elements(o) e where e->>'warna' = 'kuning'));
end $$;

revoke execute on function public.keu__baca_cepat(text) from public, anon, authenticated;
revoke execute on function public.keu_sakelar_set(text, boolean), public.keu_dokumen_daftar(), public.keu_dokumen_simpan(jsonb),
  public.keu_dokumen_hapus(bigint), public.keu_kas_cepat(text, boolean), public.keu_skor() from public, anon;
grant execute on function public.keu_sakelar_set(text, boolean), public.keu_dokumen_daftar(), public.keu_dokumen_simpan(jsonb),
  public.keu_dokumen_hapus(bigint), public.keu_kas_cepat(text, boolean), public.keu_skor() to authenticated;
