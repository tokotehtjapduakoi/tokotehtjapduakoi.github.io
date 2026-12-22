-- Keuangan pemilik · gelombang (h) · 22 Des 2026 · batalkan: kolam/batal-keuangan-h.sql
-- 1. Kenari: pemasukan diambil dari Pesanan & Uang Kenari (keputusan pemilik 22 Des). keu_acara hanya BIAYA (honor kru, bahan,
--    transport). Kolom nilai/dp/lunas tetap ada (data lama aman) tapi tidak dihitung lagi. Omzet Kenari = satu angka per bulan
--    di keu_kenari_omzet, diisi pemilik/Claude saat tutup bulan dari laporan Kenari (DB Kenari terpisah, tidak ditarik otomatis).
--    Tanpa sakelar: ini perbaikan pencatatan ganda.
-- 2. T42 papan tagihan pemasok (di atas keu_utang) · sakelar papan_nyala
-- 3. T53 + U3 pisah belanja Koi / Kenari / rumah · sakelar pisah_nyala
-- 4. U4 janji uang masuk + teks WA siap salin (tidak dikirim otomatis) · sakelar janji_nyala
-- 5. U7 penjelas selisih kecil (≤ Rp20.000) saat "Sesekali hitung" · sakelar selisih_nyala
-- Butuh keuangan.sql, -c, -e, -f, -g. PRIVASI sama: semua fungsi keu__pemilik() dulu; tabel baru RLS nyala tanpa kebijakan.

alter table public.keu_settings add column if not exists papan_nyala boolean not null default false;    -- T42
alter table public.keu_settings add column if not exists pisah_nyala boolean not null default false;    -- T53 + U3
alter table public.keu_settings add column if not exists janji_nyala boolean not null default false;    -- U4
alter table public.keu_settings add column if not exists selisih_nyala boolean not null default false;  -- U7

-- Uang kas di tangan yang dipakai untuk usaha lain / rumah (bagian pisah belanja). Mengurangi kas di tangan,
-- TIDAK masuk biaya Koi (keu__hitung hanya menghitung belanja_usaha + belanja_kecil).
alter table public.keu_kas drop constraint if exists keu_kas_jenis_check;
alter table public.keu_kas add constraint keu_kas_jenis_check
  check (jenis in ('setor','belanja_usaha','belanja_kecil','balik_laci','ambil_pribadi','hitung','keluar_lain'));

-- ---------- 1. Kenari: omzet per bulan dari Pesanan & Uang Kenari ----------
alter table public.keu_acara alter column nilai set default 0;
create table if not exists public.keu_kenari_omzet(
  bulan date primary key check (bulan = date_trunc('month', bulan)::date),
  jumlah bigint not null check (jumlah >= 0 and jumlah <= 10000000000),
  sumber text not null default 'Pesanan & Uang Kenari' check (length(sumber) <= 60),
  at timestamptz not null default now()
);
alter table public.keu_kenari_omzet enable row level security;
revoke all on public.keu_kenari_omzet from public, anon, authenticated;

create or replace function public.keu_acara_daftar(p_tahun int default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_th int := coalesce(p_tahun, extract(year from now() at time zone 'Asia/Makassar')::int);
begin
  perform keu__pemilik();
  return jsonb_build_object('tahun', v_th, 'acara', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'nama', nama, 'tanggal', tanggal,
      'biaya', honor_kru + bahan + transport, 'honor_kru', honor_kru, 'bahan', bahan, 'transport', transport, 'ket', ket) order by tanggal desc)
    from keu_acara where extract(year from tanggal) = v_th), '[]'::jsonb),
    'omzet', coalesce((select jsonb_agg(jsonb_build_object('bulan', to_char(bulan, 'YYYY-MM'), 'jumlah', jumlah, 'sumber', sumber) order by bulan desc)
      from keu_kenari_omzet where extract(year from bulan) = v_th), '[]'::jsonb),
    'sumber_pemasukan', 'Pesanan & Uang Kenari');
end $$;

-- Simpan acara = biaya saja. nilai/dp/lunas data lama TIDAK diubah saat disunting.
create or replace function public.keu_acara_simpan(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id bigint := nullif(p->>'id', '')::bigint; v_tgl date;
begin
  perform keu__pemilik();
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'Isian tidak sah'; end if;
  v_tgl := (p->>'tanggal')::date;
  if v_tgl < date '2020-01-01' or v_tgl > date '2100-01-01' then raise exception 'Tanggal tidak wajar'; end if;
  if v_id is null then
    insert into keu_acara(nama, tanggal, honor_kru, bahan, transport, ket)
    values (trim(p->>'nama'), v_tgl, coalesce((p->>'honor_kru')::bigint, 0), coalesce((p->>'bahan')::bigint, 0),
            coalesce((p->>'transport')::bigint, 0), left(trim(coalesce(p->>'ket', '')), 200));
  else
    update keu_acara set nama = trim(p->>'nama'), tanggal = v_tgl, honor_kru = coalesce((p->>'honor_kru')::bigint, 0),
      bahan = coalesce((p->>'bahan')::bigint, 0), transport = coalesce((p->>'transport')::bigint, 0),
      ket = left(trim(coalesce(p->>'ket', '')), 200) where id = v_id;
    if not found then raise exception 'Acara tidak ada'; end if;
  end if;
  return keu_acara_daftar(extract(year from v_tgl)::int);
exception
  when check_violation then raise exception 'Cek isian: nama 2-80 huruf, biaya tidak minus';
  when not_null_violation or invalid_text_representation or invalid_datetime_format then raise exception 'Isi nama dan tanggal dengan benar';
end $$;

create or replace function public.keu_kenari_omzet_set(p_bulan date, p_jumlah bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_bulan date := date_trunc('month', p_bulan)::date;
begin
  perform keu__pemilik();
  if p_bulan is null or v_bulan < date '2020-01-01' or v_bulan > date_trunc('month', (now() at time zone 'Asia/Makassar')::date)::date
    then raise exception 'Bulan tidak wajar'; end if;
  if p_jumlah is null then delete from keu_kenari_omzet where bulan = v_bulan;   -- kosongkan = hapus angka bulan itu
  elsif p_jumlah < 0 or p_jumlah > 10000000000 then raise exception 'Jumlah tidak wajar';
  else insert into keu_kenari_omzet(bulan, jumlah) values (v_bulan, p_jumlah)
       on conflict (bulan) do update set jumlah = excluded.jumlah, at = now();
  end if;
  perform pos__audit('keu_kenari_omzet', to_char(v_bulan, 'YYYY-MM'), 'set', null, jsonb_build_object('jumlah', p_jumlah));
  return keu_acara_daftar(extract(year from v_bulan)::int);
end $$;

-- Gabungan: Kenari omzet = angka bulanan dari Pesanan & Uang Kenari; untung = omzet − biaya acara bulan itu.
-- Omzet belum diisi → 'omzet_kosong' true (kartu abu "isi omzet Kenari bulan ini"), dihitung 0.
create or replace function public.keu_gabungan(p_bulan date default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_bulan date := date_trunc('month', coalesce(p_bulan, (now() at time zone 'Asia/Makassar')::date))::date; k jsonb;
  v_omzet bigint; v_biaya bigint; v_n int;
begin
  perform keu__pemilik();
  k := keu_laba_rugi(v_bulan);
  select jumlah into v_omzet from keu_kenari_omzet where bulan = v_bulan;
  select coalesce(sum(honor_kru + bahan + transport), 0), count(*) into v_biaya, v_n
    from keu_acara where date_trunc('month', tanggal)::date = v_bulan;
  return jsonb_build_object('bulan', to_char(v_bulan, 'YYYY-MM'),
    'koi', jsonb_build_object('omzet', k->'omzet', 'untung_bersih', k->'untung_bersih'),
    'kenari', jsonb_build_object('omzet', coalesce(v_omzet, 0), 'omzet_kosong', v_omzet is null, 'biaya', v_biaya,
      'untung', coalesce(v_omzet, 0) - v_biaya, 'acara', v_n, 'sumber', 'Pesanan & Uang Kenari'),
    'printing', null,
    'total_omzet', (k->>'omzet')::bigint + coalesce(v_omzet, 0),
    'total_untung', (k->>'untung_bersih')::bigint + coalesce(v_omzet, 0) - v_biaya);
end $$;

-- ---------- 2. Papan tagihan pemasok ----------
create or replace function public.keu_papan() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_hari date := (now() at time zone 'Asia/Makassar')::date;
begin
  perform keu__pemilik();
  if not (select papan_nyala from keu_settings where id = 1) then raise exception 'Papan tagihan belum dinyalakan'; end if;
  return (select jsonb_build_object(
      'lewat',  coalesce(jsonb_agg(x order by x->>'jatuh_tempo') filter (where x->>'kelompok' = 'lewat'), '[]'::jsonb),
      'minggu', coalesce(jsonb_agg(x order by x->>'jatuh_tempo') filter (where x->>'kelompok' = 'minggu'), '[]'::jsonb),
      'nanti',  coalesce(jsonb_agg(x order by x->>'jatuh_tempo' nulls last) filter (where x->>'kelompok' = 'nanti'), '[]'::jsonb),
      'lunas',  coalesce(jsonb_agg(x order by x->>'at' desc) filter (where x->>'kelompok' = 'lunas'), '[]'::jsonb))
    from (select jsonb_build_object('id', id, 'pihak', pihak, 'usaha', usaha, 'jumlah', jumlah, 'dibayar', dibayar, 'sisa', jumlah - dibayar,
            'jatuh_tempo', jatuh_tempo, 'at', at,
            'kelompok', case when dibayar >= jumlah then 'lunas' when jatuh_tempo < v_hari then 'lewat'
                             when jatuh_tempo <= v_hari + 7 then 'minggu' else 'nanti' end) x
          from keu_utang where dibayar < jumlah or at >= now() - interval '60 days') t);   -- lunas: 60 hari terakhir saja
end $$;

create or replace function public.keu_utang_lunas(p_id bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform keu__pemilik();
  update keu_utang set dibayar = jumlah where id = p_id and dibayar < jumlah;
  if not found then raise exception 'Utang tidak ada atau sudah lunas'; end if;
  return keu_papan();
end $$;

-- Bayar sebagian lewat papan (keu_utang_bayar mengembalikan daftar modal; ini mengembalikan papan).
create or replace function public.keu_papan_bayar(p_id bigint, p_jumlah bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform keu_utang_bayar(p_id, p_jumlah);
  return keu_papan();
end $$;

-- ---------- 3. Pisah belanja satu nota ----------
-- p = {total, ket, baris:[{ke:'koi'|'kenari'|'rumah', jumlah}]}. Nota dibayar dari kas di tangan.
-- koi → keu_kas belanja_usaha · kenari → keu_kas keluar_lain + biaya acara (bahan) "Belanja: ket" · rumah → keu_kas keluar_lain
-- + pinjam usaha → pribadi (diselesaikan di Kas: kembali / jadi bagian pemilik).
create or replace function public.keu_pisah_simpan(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_hari date := (now() at time zone 'Asia/Makassar')::date; v_total bigint; v_ket text; x jsonb; v_n bigint; v_sum bigint := 0;
  v_koi bigint := 0; v_kenari bigint := 0; v_rumah bigint := 0;
begin
  perform keu__pemilik();
  if not (select pisah_nyala from keu_settings where id = 1) then raise exception 'Pisah belanja belum dinyalakan'; end if;
  if p is null or jsonb_typeof(p) <> 'object' or jsonb_typeof(p->'baris') <> 'array' then raise exception 'Isian tidak sah'; end if;
  v_total := (p->>'total')::bigint;
  v_ket := left(trim(coalesce(p->>'ket', '')), 80);
  if v_total is null or v_total <= 0 or v_total > 100000000 then raise exception 'Total nota tidak wajar'; end if;
  if length(v_ket) < 2 then raise exception 'Tulis belanja apa (minimal 2 huruf)'; end if;
  if jsonb_array_length(p->'baris') not between 2 and 3 then raise exception 'Pecah ke 2 atau 3 bagian'; end if;
  for x in select * from jsonb_array_elements(p->'baris') loop
    v_n := (x->>'jumlah')::bigint;
    if v_n is null or v_n <= 0 then raise exception 'Jumlah tiap bagian harus lebih dari 0'; end if;
    if x->>'ke' = 'koi' then v_koi := v_koi + v_n; elsif x->>'ke' = 'kenari' then v_kenari := v_kenari + v_n;
    elsif x->>'ke' = 'rumah' then v_rumah := v_rumah + v_n; else raise exception 'Bagian tidak dikenal'; end if;
    v_sum := v_sum + v_n;
  end loop;
  if v_sum <> v_total then raise exception 'Jumlah pecahan (%) harus sama dengan total nota (%)', keu__rp(v_sum), keu__rp(v_total); end if;
  perform keu__terbuka(v_hari);
  if v_koi > 0 then insert into keu_kas(jenis, jumlah, ket) values ('belanja_usaha', v_koi, v_ket || ' (bagian Koi)'); end if;
  if v_kenari > 0 then
    insert into keu_kas(jenis, jumlah, ket) values ('keluar_lain', v_kenari, v_ket || ' (bagian Kenari)');
    insert into keu_acara(nama, tanggal, bahan, ket) values (left('Belanja: ' || v_ket, 80), v_hari, v_kenari, 'dari pisah belanja');
  end if;
  if v_rumah > 0 then
    insert into keu_kas(jenis, jumlah, ket) values ('keluar_lain', v_rumah, v_ket || ' (bagian rumah)');
    insert into keu_pinjam(arah, jumlah, ket) values ('ke_pribadi', v_rumah, left(v_ket || ' (pisah belanja)', 120));
  end if;
  return keu_kas_status() || jsonb_build_object('pisah', jsonb_build_object('koi', v_koi, 'kenari', v_kenari, 'rumah', v_rumah));
exception when invalid_text_representation or numeric_value_out_of_range then raise exception 'Isi angka dengan benar';
end $$;

-- ---------- 4. Janji uang masuk ----------
-- Hanya nama + nominal + tanggal (+ catatan pendek). Jangan simpan nomor HP/rekening di sini.
create table if not exists public.keu_janji(
  id bigserial primary key,
  nama text not null check (length(trim(nama)) between 2 and 60),
  jumlah bigint not null check (jumlah > 0 and jumlah <= 10000000000),
  tanggal date not null,
  ket text not null default '' check (length(ket) <= 120),
  selesai_at timestamptz,
  at timestamptz not null default now()
);
alter table public.keu_janji enable row level security;
revoke all on public.keu_janji from public, anon, authenticated;
revoke all on sequence public.keu_janji_id_seq from public, anon, authenticated;

create or replace function public.keu_janji_daftar() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_hari date := (now() at time zone 'Asia/Makassar')::date;
begin
  perform keu__pemilik();
  if not (select janji_nyala from keu_settings where id = 1) then raise exception 'Janji uang masuk belum dinyalakan'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'nama', nama, 'jumlah', jumlah, 'tanggal', tanggal, 'ket', ket,
      'lewat', tanggal < v_hari,
      'wa', case when tanggal < v_hari then format('Halo %s, semoga sehat selalu. Mau mengingatkan pelan-pelan soal pembayaran %s yang rencananya %s. Kalau sudah ditransfer, abaikan saja pesan ini ya. Terima kasih banyak.',
              nama, keu__rp(jumlah), to_char(tanggal, 'DD-MM-YYYY')) end)
      order by tanggal) from keu_janji where selesai_at is null), '[]'::jsonb);
end $$;

create or replace function public.keu_janji_simpan(p_nama text, p_jumlah bigint, p_tanggal date, p_ket text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform keu__pemilik();
  if not (select janji_nyala from keu_settings where id = 1) then raise exception 'Janji uang masuk belum dinyalakan'; end if;
  if length(trim(coalesce(p_nama, ''))) not between 2 and 60 then raise exception 'Nama 2 sampai 60 huruf'; end if;
  if p_jumlah is null or p_jumlah <= 0 or p_jumlah > 10000000000 then raise exception 'Jumlah tidak wajar'; end if;
  if p_tanggal is null or p_tanggal < date '2020-01-01' or p_tanggal > date '2100-01-01' then raise exception 'Tanggal tidak wajar'; end if;
  if (select count(*) from keu_janji where selesai_at is null) >= 100 then raise exception 'Janji terbuka sudah 100, selesaikan yang lama dulu'; end if;
  insert into keu_janji(nama, jumlah, tanggal, ket) values (trim(p_nama), p_jumlah, p_tanggal, left(trim(coalesce(p_ket, '')), 120));
  return keu_janji_daftar();
end $$;

-- p_cara: 'masuk' (uangnya sudah diterima) atau 'batal' (tidak jadi). Keduanya hanya menutup janji; uang masuk dicatat di tempatnya.
create or replace function public.keu_janji_selesai(p_id bigint, p_cara text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform keu__pemilik();
  if p_cara not in ('masuk','batal') then raise exception 'Cara tidak dikenal'; end if;
  update keu_janji set selesai_at = now(), ket = left(ket || case when p_cara = 'batal' then ' [batal]' else ' [masuk]' end, 120)
    where id = p_id and selesai_at is null;
  if not found then raise exception 'Janji tidak ada atau sudah selesai'; end if;
  return keu_janji_daftar();
end $$;

-- ---------- 5. Penjelas selisih kecil ----------
create or replace function public.keu_kas_alasan(p_id bigint, p_alasan text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v keu_kas; v_label text;
begin
  perform keu__pemilik();
  if not (select selisih_nyala from keu_settings where id = 1) then raise exception 'Penjelas selisih belum dinyalakan'; end if;
  v_label := case p_alasan when 'kembalian' then 'salah kembalian' when 'lupa' then 'belanja kecil lupa dicatat'
    when 'salah_hitung' then 'salah hitung' when 'lain' then 'lainnya' end;
  if v_label is null then raise exception 'Alasan tidak dikenal'; end if;
  -- p_id kosong = hasil hitung terakhir (dipanggil tepat sesudah "Simpan hasil hitung")
  select * into v from keu_kas where jenis = 'hitung' and (id = p_id or (p_id is null and id = (select max(id) from keu_kas where jenis = 'hitung')))
    for update;
  if not found then raise exception 'Catatan hitung tidak ada'; end if;
  if abs(v.jumlah) > 20000 then raise exception 'Penjelas hanya untuk selisih sampai Rp20.000'; end if;
  perform keu__terbuka(v.tanggal);
  update keu_kas set ket = left(regexp_replace(ket, ' · alasan: .*$', '') || ' · alasan: ' || v_label, 120) where id = p_id;
  return keu_kas_status();
end $$;

-- ---------- Peringatan untuk Beranda Keuangan ----------
create or replace function public.keu_awas() returns jsonb
language plpgsql security definer set search_path = public as $$
declare s keu_settings; v_hari date := (now() at time zone 'Asia/Makassar')::date; o jsonb := '[]'; v_n int; v_rp bigint;
begin
  perform keu__pemilik();
  select * into s from keu_settings where id = 1;
  if s.janji_nyala then
    select count(*), coalesce(sum(jumlah), 0) into v_n, v_rp from keu_janji where selesai_at is null and tanggal < v_hari;
    if v_n > 0 then o := o || jsonb_build_object('kunci', 'janji', 'warna', 'kuning',
      'teks', format('%s janji uang masuk lewat tanggal (%s). Teks pengingat WA siap salin di Kas.', v_n, keu__rp(v_rp))); end if;
  end if;
  if s.papan_nyala then
    select count(*), coalesce(sum(jumlah - dibayar), 0) into v_n, v_rp from keu_utang where dibayar < jumlah and jatuh_tempo < v_hari;
    if v_n > 0 then o := o || jsonb_build_object('kunci', 'pemasok', 'warna', 'merah',
      'teks', format('%s tagihan pemasok lewat tempo (%s). Lihat papan di Usaha.', v_n, keu__rp(v_rp))); end if;
  end if;
  -- omzet Kenari bulan lalu belum diisi (bulan ini wajar belum)
  if not exists (select 1 from keu_kenari_omzet where bulan = (date_trunc('month', v_hari) - interval '1 month')::date)
     and exists (select 1 from keu_acara where date_trunc('month', tanggal) = date_trunc('month', v_hari) - interval '1 month') then
    o := o || jsonb_build_object('kunci', 'kenari', 'warna', 'abu',
      'teks', 'Omzet Kenari bulan lalu belum diisi. Ambil dari Pesanan & Uang Kenari, isi di Usaha.');
  end if;
  return o;
end $$;

-- ---------- Sakelar (menggantikan versi g; nama lama tetap) ----------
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
  elsif p_nama = 'papan' then update keu_settings set papan_nyala = coalesce(p_nyala, false) where id = 1;
  elsif p_nama = 'pisah' then update keu_settings set pisah_nyala = coalesce(p_nyala, false) where id = 1;
  elsif p_nama = 'janji' then update keu_settings set janji_nyala = coalesce(p_nyala, false) where id = 1;
  elsif p_nama = 'selisih' then update keu_settings set selisih_nyala = coalesce(p_nyala, false) where id = 1;
  else raise exception 'Sakelar tidak dikenal'; end if;
  perform pos__audit('keu_settings', '1', 'sakelar', null, jsonb_build_object(p_nama, p_nyala));
  return keu_settings_get();
end $$;

revoke execute on function public.keu_kenari_omzet_set(date, bigint), public.keu_papan(), public.keu_utang_lunas(bigint),
  public.keu_papan_bayar(bigint, bigint), public.keu_pisah_simpan(jsonb), public.keu_janji_daftar(),
  public.keu_janji_simpan(text, bigint, date, text), public.keu_janji_selesai(bigint, text), public.keu_kas_alasan(bigint, text),
  public.keu_awas() from public, anon;
grant execute on function public.keu_kenari_omzet_set(date, bigint), public.keu_papan(), public.keu_utang_lunas(bigint),
  public.keu_papan_bayar(bigint, bigint), public.keu_pisah_simpan(jsonb), public.keu_janji_daftar(),
  public.keu_janji_simpan(text, bigint, date, text), public.keu_janji_selesai(bigint, text), public.keu_kas_alasan(bigint, text),
  public.keu_awas() to authenticated;
