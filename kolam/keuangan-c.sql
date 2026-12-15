-- Keuangan pemilik · gelombang (c) + saran 73 · 16 Des 2026 · batalkan: kolam/batal-keuangan-c.sql
-- Anggaran per pos (2) + batas wajar (18), tagihan rutin (7), titik impas (3), arus kas 30 hari (6), dana cadangan (9),
-- ringkasan pagi dengan saran tindakan (73). Butuh kolam/keuangan.sql (gelombang a+b) sudah terpasang.
-- PRIVASI: semua fungsi keu_* khusus pemilik + 2 langkah (keu__pemilik). Tabel tanpa izin langsung.
-- Fungsi milik Kasir hanya DIBACA (pos_notas untuk rata-rata omzet), tidak diubah.

alter table public.keu_settings add column if not exists cadangan_target_bulan int not null default 3
  check (cadangan_target_bulan between 1 and 12);
alter table public.keu_settings add column if not exists saldo_usaha bigint check (saldo_usaha >= 0);
alter table public.keu_settings add column if not exists saldo_usaha_at timestamptz;

-- ---------- Tagihan rutin usaha (sewa, listrik, internet, gaji di luar Kasir, langganan) ----------
create table if not exists public.keu_rutin(
  id bigserial primary key,
  nama text not null check (length(trim(nama)) between 2 and 60),
  pos text not null check (pos in ('sewa','listrik_air','internet','gaji','promo','lain')),
  jumlah bigint not null check (jumlah > 0 and jumlah <= 1000000000),
  hari int not null check (hari between 1 and 28),          -- tanggal jatuh tempo tiap bulan
  aktif boolean not null default true,
  at timestamptz not null default now()
);
-- Tandai dibayar per bulan; biaya_id = baris keu_biaya yang dibuat (masuk laba rugi).
create table if not exists public.keu_rutin_bayar(
  rutin_id bigint not null references public.keu_rutin(id) on delete cascade,
  bulan date not null check (bulan = date_trunc('month', bulan)::date),
  biaya_id bigint references public.keu_biaya(id) on delete set null,
  at timestamptz not null default now(),
  primary key (rutin_id, bulan)
);

-- ---------- Anggaran per pos: batas % omzet ATAU batas rupiah per bulan ----------
create table if not exists public.keu_anggaran(
  pos text primary key check (pos in ('bahan','gaji','sewa','listrik_air','internet','promo','lain')),
  batas_pct numeric check (batas_pct > 0 and batas_pct <= 100),
  batas_rp bigint check (batas_rp > 0),
  constraint keu_anggaran_satu check ((batas_pct is null) <> (batas_rp is null))
);
insert into public.keu_anggaran(pos, batas_pct) values ('bahan', 35) on conflict do nothing;   -- patokan margin 65%

-- ---------- Dana cadangan usaha: disisihkan / dipakai ----------
create table if not exists public.keu_cadangan(
  id bigserial primary key,
  jenis text not null check (jenis in ('sisih','pakai')),
  jumlah bigint not null check (jumlah > 0 and jumlah <= 1000000000),
  ket text not null default '',
  tanggal date not null default (now() at time zone 'Asia/Makassar')::date,
  at timestamptz not null default now()
);

alter table public.keu_rutin enable row level security;
alter table public.keu_rutin_bayar enable row level security;
alter table public.keu_anggaran enable row level security;
alter table public.keu_cadangan enable row level security;
revoke all on public.keu_rutin, public.keu_rutin_bayar, public.keu_anggaran, public.keu_cadangan from public, anon, authenticated;
revoke all on sequence public.keu_rutin_id_seq, public.keu_cadangan_id_seq from public, anon, authenticated;

-- ---------- Hitungan dasar (internal) ----------
-- Biaya tetap sebulan = tagihan rutin aktif + gaji kru bulan lalu dari Kasir (kalau gaji tidak dicatat sebagai tagihan rutin).
create or replace function public.keu__biaya_tetap() returns bigint
language plpgsql security definer set search_path = public as $$
declare v_rutin bigint; v_gaji bigint := 0;
begin
  select coalesce(sum(jumlah), 0) into v_rutin from keu_rutin where aktif;
  if not exists (select 1 from keu_rutin where aktif and pos = 'gaji') then
    v_gaji := coalesce((keu__hitung((date_trunc('month', now() at time zone 'Asia/Makassar') - interval '1 month')::date)->>'gaji_kru')::bigint, 0);
  end if;
  return v_rutin + v_gaji;
end $$;

-- Rata-rata omzet per hari 14 hari terakhir (nota lunas) dan persen bahan 30 hari terakhir (bawaan 35%).
create or replace function public.keu__dasar() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_omzet14 numeric; v_omzet30 numeric; v_hpp30 numeric; s keu_settings; v_bahan numeric;
begin
  select * into s from keu_settings where id = 1;
  select coalesce(sum(total), 0) into v_omzet14 from pos_notas where status = 'lunas' and client_at >= now() - interval '14 days';
  select coalesce(sum(n.total), 0) into v_omzet30 from pos_notas n where n.status = 'lunas' and n.client_at >= now() - interval '30 days';
  select coalesce(sum(l.qty * pos__hpp_variant(l.variant_id)), 0) into v_hpp30 from pos_nota_lines l join pos_notas n on n.id = l.nota_id
   where n.status = 'lunas' and n.client_at >= now() - interval '30 days';
  v_bahan := case when v_omzet30 > 0 and v_hpp30 > 0 then round(v_hpp30 * 100 / v_omzet30, 1) else 35 end;
  return jsonb_build_object('omzet_hari', round(v_omzet14 / 14)::bigint, 'bahan_pct', v_bahan,
    -- sisa dari tiap rupiah omzet setelah bahan + pajak daerah + potongan QRIS (perkiraan kasar: QRIS dianggap semua omzet)
    'margin', greatest(1 - v_bahan / 100 - s.pbjt_pct / 100 - s.qris_pct / 100, 0.05));
end $$;
revoke execute on function public.keu__biaya_tetap(), public.keu__dasar() from public, anon, authenticated;

-- ---------- Tagihan rutin ----------
create or replace function public.keu_rutin_simpan(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id bigint := nullif(p->>'id', '')::bigint;
begin
  perform keu__pemilik();
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'Isian tidak sah'; end if;
  if v_id is null then
    insert into keu_rutin(nama, pos, jumlah, hari) values (trim(p->>'nama'), p->>'pos', (p->>'jumlah')::bigint, (p->>'hari')::int);
  else
    update keu_rutin set nama = trim(p->>'nama'), pos = p->>'pos', jumlah = (p->>'jumlah')::bigint, hari = (p->>'hari')::int,
      aktif = coalesce((p->>'aktif')::boolean, aktif) where id = v_id;
    if not found then raise exception 'Tagihan tidak ada'; end if;
  end if;
  return keu_rencana();
exception
  when check_violation or not_null_violation then raise exception 'Isi nama (2-60 huruf), pos, jumlah, dan tanggal 1-28';
  when invalid_text_representation then raise exception 'Jumlah dan tanggal harus angka';
end $$;

create or replace function public.keu_rutin_hapus(p_id bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v keu_rutin;
begin
  perform keu__pemilik();
  select * into v from keu_rutin where id = p_id;
  if not found then raise exception 'Tagihan tidak ada'; end if;
  delete from keu_rutin where id = p_id;   -- biaya yang sudah dicatat tetap ada di laba rugi
  perform pos__audit('keu_rutin', p_id::text, 'hapus', to_jsonb(v), null);
  return keu_rencana();
end $$;

-- Tandai dibayar bulan ini: dicatat sebagai biaya bulanan (masuk laba rugi), kecuali pos gaji saat Kasir sudah menghitung gaji kru.
create or replace function public.keu_rutin_bayar(p_id bigint, p_bulan date default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v keu_rutin; v_bulan date := date_trunc('month', coalesce(p_bulan, (now() at time zone 'Asia/Makassar')::date))::date;
  v_biaya bigint;
begin
  perform keu__pemilik();
  select * into v from keu_rutin where id = p_id;
  if not found then raise exception 'Tagihan tidak ada'; end if;
  perform keu__terbuka(v_bulan);
  if exists (select 1 from keu_rutin_bayar where rutin_id = p_id and bulan = v_bulan) then raise exception 'Sudah ditandai dibayar bulan ini'; end if;
  insert into keu_biaya(bulan, pos, jumlah, ket) values (v_bulan, v.pos, v.jumlah, v.nama) returning id into v_biaya;
  insert into keu_rutin_bayar(rutin_id, bulan, biaya_id) values (p_id, v_bulan, v_biaya);
  return keu_rencana();
end $$;

-- ---------- Anggaran ----------
create or replace function public.keu_anggaran_set(p_pos text, p_pct numeric default null, p_rp bigint default null) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform keu__pemilik();
  if p_pos not in ('bahan','gaji','sewa','listrik_air','internet','promo','lain') then raise exception 'Pos anggaran tidak dikenal'; end if;
  if p_pct is not null and p_rp is not null then raise exception 'Pilih persen omzet ATAU rupiah, bukan dua-duanya'; end if;
  if p_pct is null and p_rp is null then delete from keu_anggaran where pos = p_pos; return keu_rencana(); end if;
  insert into keu_anggaran(pos, batas_pct, batas_rp) values (p_pos, p_pct, p_rp)
    on conflict (pos) do update set batas_pct = excluded.batas_pct, batas_rp = excluded.batas_rp;
  perform pos__audit('keu_anggaran', p_pos, 'ubah', null, jsonb_build_object('pct', p_pct, 'rp', p_rp));
  return keu_rencana();
exception when check_violation then raise exception 'Angka anggaran tidak wajar';
end $$;

-- ---------- Dana cadangan & saldo usaha ----------
create or replace function public.keu_cadangan_catat(p_jenis text, p_jumlah bigint, p_ket text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform keu__pemilik();
  if p_jenis not in ('sisih','pakai') then raise exception 'Jenis tidak dikenal'; end if;
  if p_jumlah is null or p_jumlah <= 0 or p_jumlah > 1000000000 then raise exception 'Jumlah tidak wajar'; end if;
  if p_jenis = 'pakai' and p_jumlah > coalesce((select sum(case jenis when 'sisih' then jumlah else -jumlah end) from keu_cadangan), 0)
    then raise exception 'Dana cadangan tidak cukup'; end if;
  insert into keu_cadangan(jenis, jumlah, ket) values (p_jenis, p_jumlah, left(trim(coalesce(p_ket, '')), 120));
  return keu_rencana();
end $$;

create or replace function public.keu_saldo_usaha_set(p_jumlah bigint, p_target_bulan int default null) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform keu__pemilik();
  if p_jumlah is null or p_jumlah < 0 or p_jumlah > 100000000000 then raise exception 'Jumlah tidak wajar'; end if;
  if p_target_bulan is not null and (p_target_bulan < 1 or p_target_bulan > 12) then raise exception 'Target cadangan 1 sampai 12 bulan'; end if;
  update keu_settings set saldo_usaha = p_jumlah, saldo_usaha_at = now(),
    cadangan_target_bulan = coalesce(p_target_bulan, cadangan_target_bulan) where id = 1;
  return keu_rencana();
end $$;

-- ---------- Satu layar rencana: tagihan, anggaran, impas, cadangan, arus kas 30 hari ----------
create or replace function public.keu_rencana() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s keu_settings; v_hari date := (now() at time zone 'Asia/Makassar')::date;
  v_bulan date := date_trunc('month', (now() at time zone 'Asia/Makassar'))::date;
  lr jsonb; d jsonb; v_tetap bigint; v_cad bigint; v_saldo numeric; v_min numeric; v_min_tgl date; v_seri jsonb := '[]';
  v_tgl date; v_keluar bigint; v_masuk numeric;
begin
  perform keu__pemilik();
  select * into s from keu_settings where id = 1;
  lr := keu__hitung(v_bulan);
  d := keu__dasar();
  v_tetap := keu__biaya_tetap();
  select coalesce(sum(case jenis when 'sisih' then jumlah else -jumlah end), 0) into v_cad from keu_cadangan;
  -- arus kas 30 hari: saldo usaha + (omzet harian × margin) − tagihan rutin yang belum dibayar pada tanggalnya
  if s.saldo_usaha is not null then
    v_saldo := s.saldo_usaha; v_min := v_saldo; v_min_tgl := v_hari;
    v_masuk := (d->>'omzet_hari')::numeric * (d->>'margin')::numeric;
    for i in 0..30 loop   -- hari ke-0 = hari ini: tagihan bulan ini yang jatuh tempo hari ini/sudah lewat tapi belum dibayar
      v_tgl := v_hari + i;
      select coalesce(sum(r.jumlah), 0) into v_keluar from keu_rutin r
       where r.aktif and (r.hari = extract(day from v_tgl) or (i = 0 and r.hari < extract(day from v_tgl)))
         and not exists (select 1 from keu_rutin_bayar b where b.rutin_id = r.id and b.bulan = date_trunc('month', v_tgl)::date);
      v_saldo := v_saldo + v_masuk - v_keluar;
      if v_saldo < v_min then v_min := v_saldo; v_min_tgl := v_tgl; end if;
      if v_keluar > 0 or i in (7, 14, 21, 30) then
        v_seri := v_seri || jsonb_build_object('tanggal', v_tgl, 'saldo', round(v_saldo)::bigint, 'keluar', v_keluar);
      end if;
    end loop;
  end if;
  return jsonb_build_object(
    'bulan', to_char(v_bulan, 'YYYY-MM'),
    'tagihan', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'nama', r.nama, 'pos', r.pos, 'jumlah', r.jumlah, 'hari', r.hari,
        'aktif', r.aktif, 'dibayar', b.rutin_id is not null,
        'jatuh_tempo', make_date(extract(year from v_bulan)::int, extract(month from v_bulan)::int, r.hari),
        'sisa_hari', make_date(extract(year from v_bulan)::int, extract(month from v_bulan)::int, r.hari) - v_hari)
        order by r.hari, r.id)
      from keu_rutin r left join keu_rutin_bayar b on b.rutin_id = r.id and b.bulan = v_bulan), '[]'::jsonb),
    'anggaran', coalesce((select jsonb_agg(x order by x->>'pos') from (
        select jsonb_build_object('pos', a.pos, 'batas_pct', a.batas_pct, 'batas_rp', a.batas_rp,
          'batas', coalesce(a.batas_rp, round((lr->>'omzet')::numeric * a.batas_pct / 100))::bigint,
          'pakai', p.pakai,
          'status', case when coalesce(a.batas_rp, round((lr->>'omzet')::numeric * a.batas_pct / 100)) <= 0 then case when p.pakai > 0 then 'lewat' else 'aman' end
                         when p.pakai > coalesce(a.batas_rp, round((lr->>'omzet')::numeric * a.batas_pct / 100)) then 'lewat'
                         when p.pakai >= 0.8 * coalesce(a.batas_rp, round((lr->>'omzet')::numeric * a.batas_pct / 100)) then 'dekat'
                         else 'aman' end) as x
          from keu_anggaran a
          cross join lateral (select case a.pos
              when 'bahan' then (lr->>'hpp')::bigint
              when 'gaji' then (lr->>'gaji_kru')::bigint + coalesce((lr->'biaya'->>'gaji')::bigint, 0)
              when 'promo' then (lr->>'promo')::bigint + coalesce((lr->'biaya'->>'promo')::bigint, 0)
              when 'lain' then coalesce((lr->'biaya'->>'lain')::bigint, 0) + (lr->>'belanja_kas')::bigint + (lr->>'pengeluaran_kasir')::bigint
              else coalesce((lr->'biaya'->>a.pos)::bigint, 0) end as pakai) p) y), '[]'::jsonb),
    'omzet_bulan', (lr->>'omzet')::bigint,
    'biaya_tetap', v_tetap, 'omzet_hari', (d->>'omzet_hari')::bigint, 'bahan_pct', d->'bahan_pct',
    'impas_harian', round((v_tetap + s.gaji_pemilik) / (d->>'margin')::numeric / 30)::bigint,
    'cadangan', jsonb_build_object('saldo', v_cad, 'target_bulan', s.cadangan_target_bulan,
       'target', v_tetap * s.cadangan_target_bulan, 'saran_sisih', (lr->>'cadangan')::bigint,
       'riwayat', coalesce((select jsonb_agg(jsonb_build_object('jenis', jenis, 'jumlah', jumlah, 'ket', ket, 'tanggal', tanggal) order by at desc)
                             from (select * from keu_cadangan order by at desc limit 10) c), '[]'::jsonb)),
    'arus_kas', case when s.saldo_usaha is null then null else jsonb_build_object(
       'saldo_awal', s.saldo_usaha, 'per', s.saldo_usaha_at, 'masuk_hari', round(v_masuk)::bigint,
       'terendah', round(v_min)::bigint, 'terendah_tgl', v_min_tgl, 'kurang', v_min < 0, 'seri', v_seri) end);
end $$;

-- Rupiah gaya Indonesia untuk teks saran: Rp1.250.000
create or replace function public.keu__rp(p bigint) returns text
language sql immutable as $$ select case when p < 0 then '−' else '' end || 'Rp' || replace(to_char(abs(p), 'FM999G999G999G999'), ',', '.') $$;
revoke execute on function public.keu__rp(bigint) from public, anon, authenticated;

-- ---------- Ringkasan pagi dengan saran tindakan (saran 73) ----------
create or replace function public.keu_pagi() returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb; k jsonb; v_kemarin bigint; v_impas bigint; o jsonb := '[]';
  v_d0 timestamptz := ((now() at time zone 'Asia/Makassar')::date - 1)::timestamp at time zone 'Asia/Makassar';
begin
  perform keu__pemilik();
  r := keu_rencana();
  v_impas := (r->>'impas_harian')::bigint;
  select coalesce(sum(total), 0) into v_kemarin from pos_notas where status = 'lunas' and client_at >= v_d0 and client_at < v_d0 + interval '1 day';
  if v_impas > 0 and v_kemarin < v_impas then
    o := o || jsonb_build_object('tingkat', 'awas', 'teks', format('Omzet kemarin %s, di bawah titik impas %s.', keu__rp(v_kemarin), keu__rp(v_impas)),
      'saran', 'Cek jam ramai di laporan Kasir, lalu pasang promo atau story di jam sepi.');
  end if;
  o := o || coalesce((select jsonb_agg(jsonb_build_object('tingkat', case when (t->>'sisa_hari')::int < 0 then 'awas' else 'info' end,
        'teks', format('%s %s %s.', t->>'nama', keu__rp((t->>'jumlah')::bigint),
                       case when (t->>'sisa_hari')::int < 0 then 'lewat jatuh tempo' when (t->>'sisa_hari')::int = 0 then 'jatuh tempo hari ini'
                            else 'jatuh tempo ' || (t->>'sisa_hari') || ' hari lagi' end),
        'saran', 'Bayar, lalu tandai dibayar di Keuangan → Rencana.'))
      from jsonb_array_elements(r->'tagihan') t
     where (t->>'aktif')::boolean and not (t->>'dibayar')::boolean and (t->>'sisa_hari')::int <= 3), '[]'::jsonb);
  o := o || coalesce((select jsonb_agg(jsonb_build_object('tingkat', case a->>'status' when 'lewat' then 'awas' else 'info' end,
        'teks', format('Anggaran %s %s (%s dari %s).', replace(a->>'pos', '_', ' & '), case a->>'status' when 'lewat' then 'lewat batas' else 'hampir habis' end,
                       keu__rp((a->>'pakai')::bigint), keu__rp((a->>'batas')::bigint)),
        'saran', case a->>'pos' when 'bahan' then 'Cek takaran gram kru dan catatan waste di Cek Barang.'
                                when 'promo' then 'Tahan promo baru sampai bulan depan.'
                                else 'Tunda belanja pos ini kalau tidak mendesak.' end))
      from jsonb_array_elements(r->'anggaran') a where a->>'status' in ('lewat','dekat')), '[]'::jsonb);
  k := keu_kas_status();
  if (k->>'lewat_batas')::boolean then
    o := o || jsonb_build_object('tingkat', 'awas', 'teks', format('Kas di tangan %s, lewat batas.', keu__rp((k->>'saldo')::bigint)),
      'saran', 'Setor sebagian ke rekening hari ini, demi keamanan.');
  end if;
  if (r->'arus_kas') is not null and (r->'arus_kas'->>'kurang')::boolean then
    o := o || jsonb_build_object('tingkat', 'awas', 'teks', format('Perkiraan saldo usaha minus pada %s.', r->'arus_kas'->>'terendah_tgl'),
      'saran', 'Siapkan uang dari dana cadangan atau tunda tagihan yang bisa ditunda.');
  end if;
  if (r->'cadangan'->>'target')::bigint > 0 and (r->'cadangan'->>'saldo')::bigint < (r->'cadangan'->>'target')::bigint
     and extract(day from now() at time zone 'Asia/Makassar') <= 3 then
    o := o || jsonb_build_object('tingkat', 'info', 'teks', format('Dana cadangan %s dari target %s.',
        keu__rp((r->'cadangan'->>'saldo')::bigint), keu__rp((r->'cadangan'->>'target')::bigint)),
      'saran', 'Awal bulan: sisihkan bagian cadangan dari untung bulan lalu.');
  end if;
  return jsonb_build_object('kemarin', v_kemarin, 'impas', v_impas, 'saran', o);
end $$;

revoke execute on function public.keu_rutin_simpan(jsonb), public.keu_rutin_hapus(bigint), public.keu_rutin_bayar(bigint, date),
  public.keu_anggaran_set(text, numeric, bigint), public.keu_cadangan_catat(text, bigint, text), public.keu_saldo_usaha_set(bigint, int),
  public.keu_rencana(), public.keu_pagi() from public, anon;
grant execute on function public.keu_rutin_simpan(jsonb), public.keu_rutin_hapus(bigint), public.keu_rutin_bayar(bigint, date),
  public.keu_anggaran_set(text, numeric, bigint), public.keu_cadangan_catat(text, bigint, text), public.keu_saldo_usaha_set(bigint, int),
  public.keu_rencana(), public.keu_pagi() to authenticated;
