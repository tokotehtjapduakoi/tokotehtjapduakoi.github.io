-- Keuangan pemilik · gelombang (f) + saran 44, 45, 46, 75 · 16 Des 2026 · batalkan: kolam/batal-keuangan-f.sql
-- Kenari per acara: nilai, DP, pelunasan, biaya, untung (11, 12) · buku per usaha + laporan gabungan DK & Co (13, 75)
-- Modal & balik modal (14) + aset & penyusutan (45, sakelar MATI) · utang usaha (15) · ringkasan pajak (8, angka saja)
-- Hak keuangan per orang untuk admin: tingkat 1-3, berbatas waktu (25, 36), log siapa membaca (35), hanya baca (37),
-- ekspor hanya pemilik (38) · neraca sederhana + bagan akun (44, sakelar MATI) · pintu API (46, sakelar MATI, belum ada kunci).
-- Butuh kolam/keuangan.sql, keuangan-c.sql, keuangan-d.sql, keuangan-e.sql, kolam/hub-admin.sql.
-- PRIVASI: tulis = pemilik + 2 langkah. Pemegang hak keuangan HANYA membaca laporan bulan yang sudah DITUTUP, sesuai tingkat;
-- buku pribadi, kas di tangan (tingkat < 2), modal/utang (tingkat < 3) tidak pernah keluar. Setiap baca dicatat.

alter table public.keu_settings add column if not exists neraca_nyala boolean not null default false;   -- 44
alter table public.keu_settings add column if not exists aset_nyala boolean not null default false;     -- 45
alter table public.keu_settings add column if not exists api_nyala boolean not null default false;      -- 46

-- ---------- Hak keuangan per orang (admin) ----------
alter table public.kk_staff add column if not exists keu_tingkat int check (keu_tingkat between 1 and 3);
alter table public.kk_staff add column if not exists keu_sampai timestamptz;

create table if not exists public.keu_log_baca(
  id bigserial primary key,
  user_id uuid not null,
  apa text not null,
  at timestamptz not null default now()
);

-- ---------- Kenari: acara ----------
create table if not exists public.keu_acara(
  id bigserial primary key,
  nama text not null check (length(trim(nama)) between 2 and 80),
  tanggal date not null,
  nilai bigint not null check (nilai >= 0 and nilai <= 10000000000),      -- harga paket yang disepakati
  dp bigint not null default 0 check (dp >= 0),
  lunas bigint not null default 0 check (lunas >= 0),                       -- pembayaran sesudah DP
  honor_kru bigint not null default 0 check (honor_kru >= 0),
  bahan bigint not null default 0 check (bahan >= 0),
  transport bigint not null default 0 check (transport >= 0),
  ket text not null default '',
  at timestamptz not null default now(),
  constraint keu_acara_bayar check (dp + lunas <= nilai)
);

-- ---------- Modal / aset & utang usaha ----------
create table if not exists public.keu_modal(
  id bigserial primary key,
  usaha text not null default 'koi' check (usaha in ('koi','kenari','printing','dk')),
  nama text not null check (length(trim(nama)) between 2 and 80),
  nilai bigint not null check (nilai > 0 and nilai <= 10000000000),
  tanggal date not null default (now() at time zone 'Asia/Makassar')::date,
  umur_bulan int check (umur_bulan between 1 and 240),                      -- untuk penyusutan (45); kosong = tidak disusutkan
  at timestamptz not null default now()
);
create table if not exists public.keu_utang(
  id bigserial primary key,
  usaha text not null default 'koi' check (usaha in ('koi','kenari','printing','dk')),
  pihak text not null check (length(trim(pihak)) between 2 and 80),
  jumlah bigint not null check (jumlah > 0 and jumlah <= 10000000000),
  dibayar bigint not null default 0 check (dibayar >= 0),
  jatuh_tempo date,
  at timestamptz not null default now(),
  constraint keu_utang_sisa check (dibayar <= jumlah)
);

alter table public.keu_log_baca enable row level security;
alter table public.keu_acara enable row level security;
alter table public.keu_modal enable row level security;
alter table public.keu_utang enable row level security;
revoke all on public.keu_log_baca, public.keu_acara, public.keu_modal, public.keu_utang from public, anon, authenticated;
revoke all on sequence public.keu_log_baca_id_seq, public.keu_acara_id_seq, public.keu_modal_id_seq, public.keu_utang_id_seq
  from public, anon, authenticated;

-- Tingkat hak keuangan pemanggil: 9 = pemilik + 2 langkah; 1-3 = admin dengan hak aktif + 2 langkah; 0 = tidak ada.
create or replace function public.keu__tingkat() returns int
language sql stable security definer set search_path = public as $$
  select case when kk__pemilik_mfa() then 9
              when coalesce(auth.jwt()->>'aal', '') <> 'aal2' then 0
              else coalesce((select s.keu_tingkat from kk_staff s where s.user_id = auth.uid() and s.role = 'admin'
                               and s.keu_tingkat is not null and s.keu_sampai > now()), 0) end
$$;
revoke execute on function public.keu__tingkat() from public, anon, authenticated;

-- ---------- Hak keuangan: pemilik memberi / mencabut, berbatas waktu ----------
create or replace function public.keu_hak_daftar() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform keu__pemilik();
  return jsonb_build_object(
    'admin', coalesce((select jsonb_agg(jsonb_build_object('user_id', user_id, 'nama', coalesce(name, ''), 'tingkat', keu_tingkat,
               'sampai', keu_sampai, 'aktif', keu_tingkat is not null and keu_sampai > now()) order by name) from kk_staff where role = 'admin'), '[]'::jsonb),
    'log', coalesce((select jsonb_agg(jsonb_build_object('nama', coalesce(s.name, ''), 'apa', l.apa, 'at', l.at) order by l.at desc)
             from (select * from keu_log_baca order by at desc limit 30) l left join kk_staff s on s.user_id = l.user_id), '[]'::jsonb));
end $$;

create or replace function public.keu_hak_set(p_user uuid, p_tingkat int, p_hari int default 30) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform keu__pemilik();
  if not exists (select 1 from kk_staff where user_id = p_user and role = 'admin') then raise exception 'Hak keuangan hanya untuk admin'; end if;
  if p_tingkat is not null and (p_tingkat < 1 or p_tingkat > 3) then raise exception 'Tingkat 1 sampai 3'; end if;
  if p_tingkat is not null and (p_hari is null or p_hari < 1 or p_hari > 90) then raise exception 'Lama hak 1 sampai 90 hari'; end if;
  update kk_staff set keu_tingkat = p_tingkat,
    keu_sampai = case when p_tingkat is null then null else now() + make_interval(days => p_hari) end where user_id = p_user;
  perform pos__audit('kk_staff', p_user::text, 'hak_keuangan', null, jsonb_build_object('tingkat', p_tingkat, 'hari', p_hari));
  return keu_hak_daftar();
end $$;

-- Untuk halaman: tingkat saya (admin melihat tab Keuangan hanya bila aktif).
create or replace function public.keu_hak_saya() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('tingkat', case when kk__pemilik_mfa() then 9 else coalesce((select keu_tingkat from kk_staff
           where user_id = auth.uid() and role = 'admin' and keu_sampai > now()), 0) end,
    'sampai', (select keu_sampai from kk_staff where user_id = auth.uid()))
$$;

-- Laporan untuk pemegang hak keuangan: HANYA bulan yang sudah ditutup, dipotong sesuai tingkat, dan dicatat.
create or replace function public.keu_laporan_baca(p_bulan date default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_t int := keu__tingkat(); d jsonb; v_bulan date;
begin
  if v_t = 0 then raise exception 'Khusus pemilik'; end if;
  v_bulan := coalesce(date_trunc('month', p_bulan)::date, (select max(bulan) from keu_tutup));
  select data into d from keu_tutup where bulan = v_bulan;
  if v_t < 9 then insert into keu_log_baca(user_id, apa) values (auth.uid(), 'laporan ' || coalesce(to_char(v_bulan, 'YYYY-MM'), '-')); end if;
  if d is null then return jsonb_build_object('bulan', null, 'tersedia',
       coalesce((select jsonb_agg(to_char(bulan, 'YYYY-MM') order by bulan desc) from keu_tutup), '[]'::jsonb)); end if;
  if v_t < 2 then d := d - 'bagian_pemilik' - 'sudah_diambil' - 'tetap_di_usaha' - 'cadangan'; end if;
  return d || jsonb_build_object('tingkat', v_t,
    'tersedia', coalesce((select jsonb_agg(to_char(bulan, 'YYYY-MM') order by bulan desc) from keu_tutup), '[]'::jsonb),
    'kas_di_tangan', case when v_t >= 2 then keu__kas_saldo() end,
    'modal', case when v_t >= 3 then (select coalesce(sum(nilai), 0) from keu_modal) end,
    'utang', case when v_t >= 3 then (select coalesce(sum(jumlah - dibayar), 0) from keu_utang) end);
end $$;

-- ---------- Kenari: acara ----------
create or replace function public.keu_acara_daftar(p_tahun int default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_th int := coalesce(p_tahun, extract(year from now() at time zone 'Asia/Makassar')::int);
begin
  perform keu__pemilik();
  return jsonb_build_object('tahun', v_th, 'acara', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'nama', nama, 'tanggal', tanggal,
      'nilai', nilai, 'dp', dp, 'lunas', lunas, 'sisa', nilai - dp - lunas,
      'status', case when dp + lunas >= nilai then 'lunas' when dp > 0 then 'dp' else 'belum bayar' end,
      'biaya', honor_kru + bahan + transport, 'honor_kru', honor_kru, 'bahan', bahan, 'transport', transport,
      'untung', nilai - honor_kru - bahan - transport, 'ket', ket) order by tanggal desc)
    from keu_acara where extract(year from tanggal) = v_th), '[]'::jsonb),
    'piutang', (select coalesce(sum(nilai - dp - lunas), 0) from keu_acara));
end $$;

create or replace function public.keu_acara_simpan(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id bigint := nullif(p->>'id', '')::bigint;
begin
  perform keu__pemilik();
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'Isian tidak sah'; end if;
  if v_id is null then
    insert into keu_acara(nama, tanggal, nilai, dp, lunas, honor_kru, bahan, transport, ket)
    values (trim(p->>'nama'), (p->>'tanggal')::date, (p->>'nilai')::bigint, coalesce((p->>'dp')::bigint, 0), coalesce((p->>'lunas')::bigint, 0),
            coalesce((p->>'honor_kru')::bigint, 0), coalesce((p->>'bahan')::bigint, 0), coalesce((p->>'transport')::bigint, 0),
            left(trim(coalesce(p->>'ket', '')), 200));
  else
    update keu_acara set nama = trim(p->>'nama'), tanggal = (p->>'tanggal')::date, nilai = (p->>'nilai')::bigint,
      dp = coalesce((p->>'dp')::bigint, 0), lunas = coalesce((p->>'lunas')::bigint, 0), honor_kru = coalesce((p->>'honor_kru')::bigint, 0),
      bahan = coalesce((p->>'bahan')::bigint, 0), transport = coalesce((p->>'transport')::bigint, 0),
      ket = left(trim(coalesce(p->>'ket', '')), 200) where id = v_id;
    if not found then raise exception 'Acara tidak ada'; end if;
  end if;
  return keu_acara_daftar(extract(year from (p->>'tanggal')::date)::int);
exception
  when check_violation then raise exception 'Cek isian: nama 2-80 huruf, angka tidak minus, DP + pelunasan tidak melebihi nilai';
  when not_null_violation or invalid_text_representation or invalid_datetime_format then raise exception 'Isi nama, tanggal, dan nilai dengan benar';
end $$;

-- ---------- Modal, aset, utang ----------
create or replace function public.keu_modal_daftar() returns jsonb
language plpgsql security definer set search_path = public as $$
declare s keu_settings; v_untung numeric;
begin
  perform keu__pemilik();
  select * into s from keu_settings where id = 1;
  -- rata-rata untung bersih 3 bulan terakhir yang sudah ditutup (balik modal)
  select avg((data->>'untung_bersih')::numeric) into v_untung from (select data from keu_tutup order by bulan desc limit 3) t;
  return jsonb_build_object(
    'modal', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'usaha', usaha, 'nama', nama, 'nilai', nilai, 'tanggal', tanggal,
        'umur_bulan', umur_bulan,
        'susut_bulan', case when s.aset_nyala and umur_bulan is not null then round(nilai::numeric / umur_bulan)::bigint end,
        'nilai_buku', case when s.aset_nyala and umur_bulan is not null then greatest(nilai - round(nilai::numeric / umur_bulan
            * ((extract(year from age(now(), tanggal)) * 12 + extract(month from age(now(), tanggal)))::int)), 0)::bigint end) order by tanggal)
      from keu_modal), '[]'::jsonb),
    'total_modal', (select coalesce(sum(nilai), 0) from keu_modal),
    'untung_rata', round(v_untung)::bigint,
    'balik_modal_bulan', case when v_untung > 0 then ceil((select coalesce(sum(nilai), 0) from keu_modal) / v_untung)::int end,
    'utang', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'usaha', usaha, 'pihak', pihak, 'jumlah', jumlah, 'dibayar', dibayar,
        'sisa', jumlah - dibayar, 'jatuh_tempo', jatuh_tempo) order by jatuh_tempo nulls last) from keu_utang where dibayar < jumlah), '[]'::jsonb),
    'total_utang', (select coalesce(sum(jumlah - dibayar), 0) from keu_utang),
    'aset_nyala', s.aset_nyala);
end $$;

create or replace function public.keu_modal_tambah(p_nama text, p_nilai bigint, p_usaha text default 'koi', p_umur_bulan int default null,
  p_tanggal date default null) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform keu__pemilik();
  insert into keu_modal(usaha, nama, nilai, umur_bulan, tanggal)
    values (coalesce(p_usaha, 'koi'), trim(p_nama), p_nilai, p_umur_bulan, coalesce(p_tanggal, (now() at time zone 'Asia/Makassar')::date));
  return keu_modal_daftar();
exception when check_violation or not_null_violation then raise exception 'Isi nama (2-80 huruf), nilai, dan umur 1-240 bulan';
end $$;

create or replace function public.keu_utang_tambah(p_pihak text, p_jumlah bigint, p_jatuh_tempo date default null, p_usaha text default 'koi')
returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform keu__pemilik();
  insert into keu_utang(usaha, pihak, jumlah, jatuh_tempo) values (coalesce(p_usaha, 'koi'), trim(p_pihak), p_jumlah, p_jatuh_tempo);
  return keu_modal_daftar();
exception when check_violation or not_null_violation then raise exception 'Isi nama pihak (2-80 huruf) dan jumlah';
end $$;

create or replace function public.keu_utang_bayar(p_id bigint, p_jumlah bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform keu__pemilik();
  if p_jumlah is null or p_jumlah <= 0 then raise exception 'Jumlah tidak wajar'; end if;
  update keu_utang set dibayar = dibayar + p_jumlah where id = p_id;
  if not found then raise exception 'Utang tidak ada'; end if;
  return keu_modal_daftar();
exception when check_violation then raise exception 'Bayar melebihi sisa utang';
end $$;

-- ---------- Ringkasan pajak setahun (angka saja, bukan nasihat pajak) ----------
create or replace function public.keu_pajak(p_tahun int default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_th int := coalesce(p_tahun, extract(year from now() at time zone 'Asia/Makassar')::int); s keu_settings;
begin
  perform keu__pemilik();
  select * into s from keu_settings where id = 1;
  return (select jsonb_build_object('tahun', v_th, 'pbjt_pct', s.pbjt_pct,
      'bulan', coalesce(jsonb_agg(jsonb_build_object('bulan', to_char(m, 'YYYY-MM'), 'omzet', o, 'pbjt', round(o * s.pbjt_pct / 100)::bigint,
                 'pph_05', round(o * 0.005)::bigint) order by m), '[]'::jsonb),
      'omzet_setahun', coalesce(sum(o), 0)::bigint,
      'catatan', 'Angka ringkasan saja. PPh final 0,5% dihitung dari omzet; cek aturan batas omzet bebas pajak terbaru ke petugas/konsultan pajak.')
    from (select date_trunc('month', client_at at time zone 'Asia/Makassar')::date as m, sum(total)::bigint as o from pos_notas
           where status = 'lunas' and extract(year from client_at at time zone 'Asia/Makassar') = v_th group by 1) x);
end $$;

-- ---------- Laporan gabungan DK & Co (75): Koi (laba rugi) + Kenari (acara) per bulan ----------
create or replace function public.keu_gabungan(p_bulan date default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_bulan date := date_trunc('month', coalesce(p_bulan, (now() at time zone 'Asia/Makassar')::date))::date; k jsonb;
  v_kenari_nilai bigint; v_kenari_untung bigint; v_kenari_n int;
begin
  perform keu__pemilik();
  k := keu_laba_rugi(v_bulan);
  select coalesce(sum(nilai), 0), coalesce(sum(nilai - honor_kru - bahan - transport), 0), count(*)
    into v_kenari_nilai, v_kenari_untung, v_kenari_n from keu_acara where date_trunc('month', tanggal)::date = v_bulan;
  return jsonb_build_object('bulan', to_char(v_bulan, 'YYYY-MM'),
    'koi', jsonb_build_object('omzet', k->'omzet', 'untung_bersih', k->'untung_bersih'),
    'kenari', jsonb_build_object('omzet', v_kenari_nilai, 'untung', v_kenari_untung, 'acara', v_kenari_n),
    'printing', null,
    'total_omzet', (k->>'omzet')::bigint + v_kenari_nilai,
    'total_untung', (k->>'untung_bersih')::bigint + v_kenari_untung);
end $$;

-- ---------- Neraca sederhana + bagan akun (44, sakelar MATI) ----------
create or replace function public.keu_neraca() returns jsonb
language plpgsql security definer set search_path = public as $$
declare s keu_settings; v_kas bigint; v_cad bigint; v_aset bigint; v_piutang bigint; v_utang bigint; m jsonb;
begin
  perform keu__pemilik();
  select * into s from keu_settings where id = 1;
  if not s.neraca_nyala then return jsonb_build_object('nyala', false); end if;
  v_kas := keu__kas_saldo();
  select coalesce(sum(case jenis when 'sisih' then jumlah else -jumlah end), 0) into v_cad from keu_cadangan;
  m := keu_modal_daftar();
  select coalesce(sum(coalesce((e->>'nilai_buku')::bigint, (e->>'nilai')::bigint)), 0) into v_aset from jsonb_array_elements(m->'modal') e;
  select coalesce(sum(nilai - dp - lunas), 0) into v_piutang from keu_acara;
  v_utang := (m->>'total_utang')::bigint;
  return jsonb_build_object('nyala', true, 'per', (now() at time zone 'Asia/Makassar')::date,
    'aset', jsonb_build_object('kas_di_tangan', v_kas, 'rekening_usaha', coalesce(s.saldo_usaha, 0), 'dana_cadangan', v_cad,
              'piutang_acara', v_piutang, 'peralatan', v_aset),
    'total_aset', v_kas + coalesce(s.saldo_usaha, 0) + v_cad + v_piutang + v_aset,
    'kewajiban', jsonb_build_object('utang_usaha', v_utang),
    'ekuitas', v_kas + coalesce(s.saldo_usaha, 0) + v_cad + v_piutang + v_aset - v_utang,
    'bagan_akun', jsonb_build_array('1-100 Kas di tangan', '1-110 Rekening usaha', '1-120 Dana cadangan', '1-200 Piutang acara',
       '1-300 Peralatan', '2-100 Utang usaha', '3-100 Modal pemilik', '4-100 Penjualan', '5-100 Bahan (HPP)', '6-100 Gaji',
       '6-200 Sewa', '6-300 Listrik & air', '6-400 Internet', '6-500 Promo', '6-900 Lain-lain'),
    'catatan', 'Neraca sederhana dari catatan yang ada (bukan audit). Saldo rekening usaha = angka terakhir yang kamu isi di Rencana.');
end $$;

create or replace function public.keu_sakelar_set(p_nama text, p_nyala boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform keu__pemilik();
  if p_nama = 'neraca' then update keu_settings set neraca_nyala = coalesce(p_nyala, false) where id = 1;
  elsif p_nama = 'aset' then update keu_settings set aset_nyala = coalesce(p_nyala, false) where id = 1;
  elsif p_nama = 'api' then update keu_settings set api_nyala = coalesce(p_nyala, false) where id = 1;
  else raise exception 'Sakelar tidak dikenal'; end if;
  perform pos__audit('keu_settings', '1', 'sakelar', null, jsonb_build_object(p_nama, p_nyala));
  return keu_settings_get();
end $$;

revoke execute on function public.keu_hak_daftar(), public.keu_hak_set(uuid, int, int), public.keu_hak_saya(), public.keu_laporan_baca(date),
  public.keu_acara_daftar(int), public.keu_acara_simpan(jsonb), public.keu_modal_daftar(), public.keu_modal_tambah(text, bigint, text, int, date),
  public.keu_utang_tambah(text, bigint, date, text), public.keu_utang_bayar(bigint, bigint), public.keu_pajak(int), public.keu_gabungan(date),
  public.keu_neraca(), public.keu_sakelar_set(text, boolean) from public, anon;
grant execute on function public.keu_hak_daftar(), public.keu_hak_set(uuid, int, int), public.keu_hak_saya(), public.keu_laporan_baca(date),
  public.keu_acara_daftar(int), public.keu_acara_simpan(jsonb), public.keu_modal_daftar(), public.keu_modal_tambah(text, bigint, text, int, date),
  public.keu_utang_tambah(text, bigint, date, text), public.keu_utang_bayar(bigint, bigint), public.keu_pajak(int), public.keu_gabungan(date),
  public.keu_neraca(), public.keu_sakelar_set(text, boolean) to authenticated;
