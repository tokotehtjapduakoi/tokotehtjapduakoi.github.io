-- Keuangan pemilik · gelombang (a)+(b) · 16 Des 2026 · batalkan: kolam/batal-keuangan.sql
-- Keputusan pemilik 16 Des: dua buku (usaha di sini, pribadi tetap di Dompet Keluarga), bagian pemilik = jumlah tetap
-- tiap bulan, mulai dari uang tunai + laba rugi. Rancangan: RANCANGAN/koi/keuangan/STATUS-38-SARAN.md.
--
-- PRIVASI (aturan pemilik 16 Des): SEMUA fungsi keu_* khusus pemilik + 2 langkah (kk__pemilik_mfa). Tabel keu_* tanpa
-- izin langsung (RLS nyala, tanpa kebijakan). Admin/manajer tidak bisa: kk__modul tidak memetakan 'keu_%' ke modul mana pun.
-- Hak keuangan per orang (tingkat 1-3, berbatas waktu) menyusul di gelombang (f).
--
-- Fungsi milik chat lain HANYA DIBACA, tidak diubah: pos_report_range, pos_payroll, pos__promo, pos__hpp_variant,
-- pos__sales, tabel pos_cash_moves / pos_notas. Butuh: kasir/setup.sql, kolam/sambutan.sql (kk__pemilik_mfa).
-- Jalankan ulang file ini bila kasir/setup.sql dijalankan ulang (tidak menimpa apa pun milik Kasir, tapi aman diulang).

-- ---------- Pengaturan (satu baris) ----------
create table if not exists public.keu_settings(
  id int primary key default 1 check (id = 1),
  gaji_pemilik bigint not null default 0 check (gaji_pemilik >= 0),          -- bagian pemilik tetap per bulan
  target_laba bigint not null default 0 check (target_laba >= 0),
  cadangan_pct numeric not null default 10 check (cadangan_pct between 0 and 50),
  pbjt_pct numeric not null default 0 check (pbjt_pct between 0 and 20),     -- pajak daerah restoran, 0 = tidak dihitung
  qris_pct numeric not null default 0 check (qris_pct between 0 and 5),      -- potongan QRIS (MDR) dari omzet non-tunai QRIS
  modal_kembalian bigint not null default 100000 check (modal_kembalian between 0 and 5000000),
  batas_kas bigint not null default 2000000 check (batas_kas between 0 and 100000000),
  kas_mulai timestamptz not null default now(),                               -- ambil dari laci sebelum ini tidak dihitung
  kas_awal bigint not null default 0 check (kas_awal >= 0)
);
insert into public.keu_settings(id) values (1) on conflict do nothing;

-- ---------- Kas di tangan pemilik: yang dicatat hanya KELUARNYA (+ hitung sesekali) ----------
-- Masuknya otomatis dari pos_cash_moves kind 'ambil' (pemilik mengambil uang dari laci di Kasir).
create table if not exists public.keu_kas(
  id bigserial primary key,
  jenis text not null check (jenis in ('setor','belanja_usaha','belanja_kecil','balik_laci','ambil_pribadi','hitung')),
  jumlah bigint not null,                    -- positif = keluar dari kantong; jenis 'hitung' = selisih (+ lebih / − kurang)
  ket text not null default '',
  bukti text,                                -- path foto di bucket 'bukti' (boleh kosong: belanja kecil tanpa nota)
  tanggal date not null default (now() at time zone 'Asia/Makassar')::date,
  by_user uuid default auth.uid(),
  at timestamptz not null default now(),
  constraint keu_kas_jumlah check (jenis = 'hitung' or jumlah > 0)
);
create index if not exists keu_kas_tanggal on public.keu_kas(tanggal);

-- ---------- Biaya bulanan yang tidak lewat Kasir (sewa, listrik, internet, gaji tunai di luar Kasir, lain) ----------
create table if not exists public.keu_biaya(
  id bigserial primary key,
  bulan date not null check (bulan = date_trunc('month', bulan)::date),
  pos text not null check (pos in ('sewa','listrik_air','internet','gaji','promo','lain')),
  jumlah bigint not null check (jumlah > 0),
  ket text not null default '',
  at timestamptz not null default now()
);
create index if not exists keu_biaya_bulan on public.keu_biaya(bulan);

-- ---------- Tutup buku bulanan: angka dibekukan, bulan terkunci ----------
create table if not exists public.keu_tutup(
  bulan date primary key check (bulan = date_trunc('month', bulan)::date),
  data jsonb not null,
  at timestamptz not null default now()
);

alter table public.keu_settings enable row level security;
alter table public.keu_kas enable row level security;
alter table public.keu_biaya enable row level security;
alter table public.keu_tutup enable row level security;
revoke all on public.keu_settings, public.keu_kas, public.keu_biaya, public.keu_tutup from public, anon, authenticated;
revoke all on sequence public.keu_kas_id_seq, public.keu_biaya_id_seq from public, anon, authenticated;

-- ---------- Penjaga ----------
create or replace function public.keu__pemilik() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;
end $$;

create or replace function public.keu__terbuka(p_tanggal date) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if exists (select 1 from keu_tutup where bulan = date_trunc('month', p_tanggal)::date) then
    raise exception 'Buku bulan itu sudah ditutup';
  end if;
end $$;

-- Saldo kas di tangan = awal + ambil dari laci (sejak kas_mulai) − keluar + selisih hitung.
create or replace function public.keu__kas_saldo() returns bigint
language sql stable security definer set search_path = public as $$
  select s.kas_awal
       + coalesce((select sum(m.amount) from pos_cash_moves m where m.kind = 'ambil' and not m.by_cashier
                     and m.status = 'ok' and m.at >= s.kas_mulai), 0)
       - coalesce((select sum(k.jumlah) from keu_kas k where k.jenis <> 'hitung' and k.at >= s.kas_mulai), 0)
       + coalesce((select sum(k.jumlah) from keu_kas k where k.jenis = 'hitung' and k.at >= s.kas_mulai), 0)
  from keu_settings s where s.id = 1
$$;
revoke execute on function public.keu__pemilik(), public.keu__terbuka(date), public.keu__kas_saldo()
  from public, anon, authenticated;

-- ---------- Pengaturan ----------
create or replace function public.keu_settings_get() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform keu__pemilik();
  return (select to_jsonb(s) - 'id' from keu_settings s where id = 1);
end $$;

create or replace function public.keu_settings_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k text;
begin
  perform keu__pemilik();
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'Isian tidak sah'; end if;
  for k in select jsonb_object_keys(p) loop
    if k not in ('gaji_pemilik','target_laba','cadangan_pct','pbjt_pct','qris_pct','modal_kembalian','batas_kas','kas_awal')
      then raise exception 'Pengaturan % tidak dikenal', k; end if;
    if jsonb_typeof(p->k) <> 'number' then raise exception 'Isi % dengan angka', k; end if;
  end loop;
  update keu_settings set
    gaji_pemilik = coalesce((p->>'gaji_pemilik')::bigint, gaji_pemilik),
    target_laba = coalesce((p->>'target_laba')::bigint, target_laba),
    cadangan_pct = coalesce((p->>'cadangan_pct')::numeric, cadangan_pct),
    pbjt_pct = coalesce((p->>'pbjt_pct')::numeric, pbjt_pct),
    qris_pct = coalesce((p->>'qris_pct')::numeric, qris_pct),
    modal_kembalian = coalesce((p->>'modal_kembalian')::bigint, modal_kembalian),
    batas_kas = coalesce((p->>'batas_kas')::bigint, batas_kas),
    -- kas_awal diisi = mulai hitung kas di tangan dari sekarang (ambil laci sebelumnya tidak dihitung lagi)
    kas_awal = coalesce((p->>'kas_awal')::bigint, kas_awal),
    kas_mulai = case when p ? 'kas_awal' then now() else kas_mulai end  -- catatan lama tetap ada, tidak dihitung lagi
  where id = 1;
  perform pos__audit('keu_settings', '1', 'ubah', null, p);
  return keu_settings_get();
exception when check_violation then raise exception 'Angka di luar batas wajar';
end $$;

-- ---------- Kas di tangan ----------
create or replace function public.keu_kas_catat(p_jenis text, p_jumlah bigint, p_ket text default '', p_bukti text default null,
  p_tanggal date default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_tgl date := coalesce(p_tanggal, (now() at time zone 'Asia/Makassar')::date);
begin
  perform keu__pemilik();
  if p_jenis not in ('setor','belanja_usaha','belanja_kecil','balik_laci','ambil_pribadi') then raise exception 'Jenis tidak dikenal'; end if;
  if p_jumlah is null or p_jumlah <= 0 or p_jumlah > 100000000 then raise exception 'Jumlah tidak wajar'; end if;
  if v_tgl > (now() at time zone 'Asia/Makassar')::date then raise exception 'Tanggal tidak boleh di masa depan'; end if;
  if p_bukti is not null and not pos__photo_ok(p_bukti) then raise exception 'Foto bukti tidak dikenal'; end if;
  perform keu__terbuka(v_tgl);
  insert into keu_kas(jenis, jumlah, ket, bukti, tanggal) values (p_jenis, p_jumlah, left(trim(coalesce(p_ket, '')), 120), p_bukti, v_tgl);
  return keu_kas_status();
end $$;

-- Hitung sesekali: pemilik menghitung uang yang dipegang, selisihnya dicatat (tanpa menghitung tiap pecahan).
create or replace function public.keu_kas_hitung(p_dihitung bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_selisih bigint;
begin
  perform keu__pemilik();
  if p_dihitung is null or p_dihitung < 0 or p_dihitung > 100000000 then raise exception 'Jumlah tidak wajar'; end if;
  perform keu__terbuka((now() at time zone 'Asia/Makassar')::date);
  v_selisih := p_dihitung - keu__kas_saldo();
  insert into keu_kas(jenis, jumlah, ket) values ('hitung', v_selisih, 'dihitung ' || p_dihitung);
  return keu_kas_status() || jsonb_build_object('selisih_baru', v_selisih);
end $$;

-- Batalkan catatan kas (salah pencet). Hanya bulan yang belum ditutup.
create or replace function public.keu_kas_hapus(p_id bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v keu_kas;
begin
  perform keu__pemilik();
  select * into v from keu_kas where id = p_id;
  if not found then raise exception 'Catatan tidak ada'; end if;
  perform keu__terbuka(v.tanggal);
  delete from keu_kas where id = p_id;
  perform pos__audit('keu_kas', p_id::text, 'hapus', to_jsonb(v), null);
  return keu_kas_status();
end $$;

create or replace function public.keu_kas_status() returns jsonb
language plpgsql security definer set search_path = public as $$
declare s keu_settings; v_saldo bigint; v_senin date := date_trunc('week', (now() at time zone 'Asia/Makassar'))::date;
  v_jual jsonb;
begin
  perform keu__pemilik();
  select * into s from keu_settings where id = 1;
  v_saldo := keu__kas_saldo();
  v_jual := pos__sales(v_senin::timestamp at time zone 'Asia/Makassar', now());
  return jsonb_build_object(
    'saldo', v_saldo, 'batas', s.batas_kas, 'lewat_batas', s.batas_kas > 0 and v_saldo > s.batas_kas,
    'modal_kembalian', s.modal_kembalian, 'mulai', s.kas_mulai,
    'hitung_terakhir', (select jsonb_build_object('tanggal', tanggal, 'selisih', jumlah) from keu_kas where jenis = 'hitung'
                          order by at desc limit 1),
    -- porsi tunai vs non-tunai minggu ini (Senin s.d. sekarang)
    'minggu_omzet', (v_jual->>'omzet')::bigint,
    'minggu_tunai', coalesce((select sum((e->>'total')::bigint) from jsonb_array_elements(v_jual->'by_method') e
                               join pos_pay_methods m on m.name = e->>'name' and m.kind = 'tunai'), 0),
    'riwayat', coalesce((select jsonb_agg(x.r order by x.at desc) from (
        (select jsonb_build_object('id', k.id, 'jenis', k.jenis, 'jumlah', k.jumlah, 'ket', k.ket, 'tanggal', k.tanggal,
                                   'bukti', k.bukti is not null) as r, k.at
           from keu_kas k where k.at >= s.kas_mulai order by k.at desc limit 30)
        union all
        (select jsonb_build_object('id', null, 'jenis', 'ambil_laci', 'jumlah', m.amount, 'ket', m.reason,
                                   'tanggal', (m.at at time zone 'Asia/Makassar')::date, 'bukti', true) as r, m.at
           from pos_cash_moves m where m.kind = 'ambil' and not m.by_cashier and m.status = 'ok' and m.at >= s.kas_mulai
          order by m.at desc limit 30)) x), '[]'::jsonb));
end $$;

-- ---------- Biaya bulanan di luar Kasir ----------
create or replace function public.keu_biaya_tambah(p_bulan date, p_pos text, p_jumlah bigint, p_ket text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_bulan date := date_trunc('month', p_bulan)::date;
begin
  perform keu__pemilik();
  if p_bulan is null then raise exception 'Pilih bulan'; end if;
  if p_pos not in ('sewa','listrik_air','internet','gaji','promo','lain') then raise exception 'Pos biaya tidak dikenal'; end if;
  if p_jumlah is null or p_jumlah <= 0 or p_jumlah > 1000000000 then raise exception 'Jumlah tidak wajar'; end if;
  perform keu__terbuka(v_bulan);
  insert into keu_biaya(bulan, pos, jumlah, ket) values (v_bulan, p_pos, p_jumlah, left(trim(coalesce(p_ket, '')), 120));
  return keu_laba_rugi(v_bulan);
end $$;

create or replace function public.keu_biaya_hapus(p_id bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v keu_biaya;
begin
  perform keu__pemilik();
  select * into v from keu_biaya where id = p_id;
  if not found then raise exception 'Biaya tidak ada'; end if;
  perform keu__terbuka(v.bulan);
  delete from keu_biaya where id = p_id;
  perform pos__audit('keu_biaya', p_id::text, 'hapus', to_jsonb(v), null);
  return keu_laba_rugi(v.bulan);
end $$;

-- ---------- Laba rugi satu bulan (dari angka Kasir + biaya + kas di tangan) ----------
-- Hitungan dalam fungsi tanpa penjaga supaya bisa dipakai tutup buku & banding bulan lalu.
create or replace function public.keu__hitung(p_bulan date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_awal date := date_trunc('month', p_bulan)::date;
  v_akhir date := (date_trunc('month', p_bulan) + interval '1 month - 1 day')::date;
  v_from timestamptz := v_awal::timestamp at time zone 'Asia/Makassar';
  v_to timestamptz := (v_akhir + 1)::timestamp at time zone 'Asia/Makassar';
  s keu_settings; r jsonb; v_promo jsonb; v_hari int; v_lewat int;
  v_omzet bigint; v_hpp bigint; v_hpp_gratis bigint; v_promo_rp bigint; v_gaji_kru bigint; v_kasir bigint;
  v_kas_belanja bigint; v_qris bigint; v_pbjt bigint; v_pph bigint; v_biaya jsonb; v_biaya_total bigint;
  v_kotor bigint; v_bersih bigint; v_cadangan bigint; v_ambil bigint; v_tetap bigint;
begin
  select * into s from keu_settings where id = 1;
  r := pos_report_range(v_awal, v_akhir);
  v_promo := pos__promo(v_from, v_to);
  v_omzet := (r->>'omzet')::bigint;
  -- HPP baris gratis (hadiah) sudah ikut di hpp_total; dipindah ke baris "hadiah & promo" supaya tidak terhitung dua kali.
  v_hpp_gratis := coalesce((select round(sum(l.qty * pos__hpp_variant(l.variant_id))) from pos_nota_lines l
                             join pos_notas n on n.id = l.nota_id
                            where l.free and n.status = 'lunas' and n.client_at >= v_from and n.client_at < v_to), 0)::bigint;
  v_hpp := (r->>'hpp_total')::bigint - v_hpp_gratis;
  v_promo_rp := (v_promo->>'total')::bigint;
  v_gaji_kru := coalesce((select round(sum((e->>'gross')::numeric)) from jsonb_array_elements(pos_payroll(v_awal, v_akhir)->'staff') e), 0)::bigint;
  v_kasir := (r->>'pengeluaran')::bigint;
  v_kas_belanja := coalesce((select sum(jumlah) from keu_kas where jenis in ('belanja_usaha','belanja_kecil')
                              and tanggal between v_awal and v_akhir), 0);
  v_ambil := coalesce((select sum(jumlah) from keu_kas where jenis = 'ambil_pribadi' and tanggal between v_awal and v_akhir), 0);
  v_qris := round(coalesce((select sum((e->>'total')::numeric) from jsonb_array_elements(r->'by_method') e
                             where e->>'name' ilike '%qris%'), 0) * s.qris_pct / 100)::bigint;
  v_pbjt := round(v_omzet * s.pbjt_pct / 100)::bigint;
  v_pph := (r->>'pajak_umkm')::bigint;
  select coalesce(jsonb_object_agg(pos, total), '{}'::jsonb), coalesce(sum(total), 0) into v_biaya, v_biaya_total
    from (select pos, sum(jumlah)::bigint as total from keu_biaya where bulan = v_awal group by pos) b;
  v_kotor := v_omzet - v_hpp;
  v_bersih := v_kotor - v_promo_rp - v_gaji_kru - v_kasir - v_kas_belanja - v_biaya_total - v_qris - v_pbjt - v_pph;
  v_cadangan := greatest(round(v_bersih * s.cadangan_pct / 100), 0)::bigint;
  v_hari := v_akhir - v_awal + 1;
  v_lewat := greatest(least(v_akhir, (now() at time zone 'Asia/Makassar')::date) - v_awal + 1, 0);
  -- biaya tetap sebulan = gaji kru + biaya bulanan + gaji pemilik; impas harian = biaya tetap ÷ margin kotor ÷ hari
  v_tetap := v_gaji_kru + v_biaya_total + s.gaji_pemilik;
  return jsonb_build_object(
    'bulan', to_char(v_awal, 'YYYY-MM'), 'hari', v_hari, 'hari_lewat', v_lewat,
    'omzet', v_omzet, 'hpp', v_hpp, 'untung_kotor', v_kotor,
    'promo', v_promo_rp, 'promo_anggaran', (v_promo->>'budget')::bigint,
    'gaji_kru', v_gaji_kru, 'pengeluaran_kasir', v_kasir, 'belanja_kas', v_kas_belanja,
    'biaya', v_biaya, 'qris', v_qris, 'pbjt', v_pbjt, 'pph', v_pph,
    'untung_bersih', v_bersih,
    'bagian_pemilik', s.gaji_pemilik, 'sudah_diambil', v_ambil,
    'cadangan', v_cadangan, 'cadangan_pct', s.cadangan_pct,
    'tetap_di_usaha', v_bersih - s.gaji_pemilik - v_cadangan,
    'target_laba', s.target_laba,
    'hpp_pct', case when v_omzet > 0 then round(v_hpp * 100.0 / v_omzet, 1) end,
    'impas_harian', case when v_omzet > v_hpp and v_omzet > 0
                         then round(v_tetap / ((v_omzet - v_hpp)::numeric / v_omzet) / v_hari)::bigint end);
end $$;
revoke execute on function public.keu__hitung(date) from public, anon, authenticated;

create or replace function public.keu_laba_rugi(p_bulan date default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_bulan date := date_trunc('month', coalesce(p_bulan, (now() at time zone 'Asia/Makassar')::date))::date;
  v_ini jsonb; v_lalu jsonb;
begin
  perform keu__pemilik();
  v_ini := coalesce((select data || jsonb_build_object('ditutup', at) from keu_tutup where bulan = v_bulan), keu__hitung(v_bulan));
  v_lalu := coalesce((select data from keu_tutup where bulan = (v_bulan - interval '1 month')::date),
                     keu__hitung((v_bulan - interval '1 month')::date));
  return v_ini || jsonb_build_object(
    'lalu', jsonb_build_object('bulan', v_lalu->'bulan', 'omzet', v_lalu->'omzet', 'untung_bersih', v_lalu->'untung_bersih'),
    'biaya_rinci', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'pos', pos, 'jumlah', jumlah, 'ket', ket) order by at)
                               from keu_biaya where bulan = v_bulan), '[]'::jsonb));
end $$;

-- Tutup buku: hanya bulan yang sudah lewat. Sesudahnya angka bulan itu beku dan catatan bulan itu tidak bisa diubah.
create or replace function public.keu_tutup_buku(p_bulan date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_bulan date := date_trunc('month', p_bulan)::date;
begin
  perform keu__pemilik();
  if p_bulan is null or v_bulan >= date_trunc('month', (now() at time zone 'Asia/Makassar'))::date then
    raise exception 'Hanya bulan yang sudah lewat yang bisa ditutup';
  end if;
  if exists (select 1 from keu_tutup where bulan = v_bulan) then raise exception 'Buku bulan itu sudah ditutup'; end if;
  insert into keu_tutup(bulan, data) values (v_bulan, keu__hitung(v_bulan));
  perform pos__audit('keu_tutup', v_bulan::text, 'tutup', null, null);
  return keu_laba_rugi(v_bulan);
end $$;

-- Tiga angka mingguan (Senin s.d. sekarang vs minggu lalu pada jam yang sama).
create or replace function public.keu_mingguan() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_senin timestamptz := date_trunc('week', (now() at time zone 'Asia/Makassar'))::timestamp at time zone 'Asia/Makassar';
  v_ini jsonb; v_lalu jsonb; v_hpp_ini bigint; v_hpp_lalu bigint;
begin
  perform keu__pemilik();
  v_ini := pos__sales(v_senin, now());
  v_lalu := pos__sales(v_senin - interval '7 days', now() - interval '7 days');
  select coalesce(round(sum(l.qty * pos__hpp_variant(l.variant_id))), 0) into v_hpp_ini from pos_nota_lines l
    join pos_notas n on n.id = l.nota_id where n.status = 'lunas' and n.client_at >= v_senin and n.client_at < now();
  select coalesce(round(sum(l.qty * pos__hpp_variant(l.variant_id))), 0) into v_hpp_lalu from pos_nota_lines l
    join pos_notas n on n.id = l.nota_id where n.status = 'lunas' and n.client_at >= v_senin - interval '7 days'
     and n.client_at < now() - interval '7 days';
  return jsonb_build_object(
    'omzet', (v_ini->>'omzet')::bigint, 'omzet_lalu', (v_lalu->>'omzet')::bigint,
    'untung_kotor', (v_ini->>'omzet')::bigint - v_hpp_ini, 'untung_kotor_lalu', (v_lalu->>'omzet')::bigint - v_hpp_lalu,
    'kas_di_tangan', keu__kas_saldo());
end $$;

revoke execute on function public.keu_settings_get(), public.keu_settings_set(jsonb),
  public.keu_kas_catat(text, bigint, text, text, date), public.keu_kas_hitung(bigint), public.keu_kas_hapus(bigint),
  public.keu_kas_status(), public.keu_biaya_tambah(date, text, bigint, text), public.keu_biaya_hapus(bigint),
  public.keu_laba_rugi(date), public.keu_tutup_buku(date), public.keu_mingguan() from public, anon;
grant execute on function public.keu_settings_get(), public.keu_settings_set(jsonb),
  public.keu_kas_catat(text, bigint, text, text, date), public.keu_kas_hitung(bigint), public.keu_kas_hapus(bigint),
  public.keu_kas_status(), public.keu_biaya_tambah(date, text, bigint, text), public.keu_biaya_hapus(bigint),
  public.keu_laba_rugi(date), public.keu_tutup_buku(date), public.keu_mingguan() to authenticated;
