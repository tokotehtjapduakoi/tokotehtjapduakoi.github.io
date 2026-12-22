-- Pantauan pemilik dua usaha (RANCANGAN/koi/pantauan-pemilik/RANCANGAN.md). KHUSUS PEMILIK + kode 2 langkah (keu__pemilik).
-- Membaca Pesanan & Uang Kenari (skema kenari, satu database) hanya-baca. Tidak ada tabel baru, tidak ada hak tabel baru.
-- Pasang SESUDAH kolam/keuangan-h.sql. Batal: kolam/batal-pantauan-pemilik.sql.

-- Uang Kenari satu bulan + keadaan sekarang. Jaminan (uang titipan yang dikembalikan) bukan omzet → tidak dihitung.
create or replace function public.keu__kenari(p_bulan date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_awal date := date_trunc('month', p_bulan)::date; v_akhir date := (date_trunc('month', p_bulan) + interval '1 month')::date;
  v_from timestamptz := v_awal::timestamp at time zone 'Asia/Makassar'; v_to timestamptz := v_akhir::timestamp at time zone 'Asia/Makassar';
  v_hari date := (now() at time zone 'Asia/Makassar')::date;
  v_masuk bigint := 0; v_pesan bigint := 0; v_acara int := 0; v_menunggu int := 0; v_piutang bigint := 0; v_lewat int := 0; v_lewat_rp bigint := 0;
  v_koreksi bigint; v_biaya bigint; v_n_biaya int;
begin
  if to_regclass('kenari.pembayaran') is not null then
    select coalesce(sum(b.jumlah), 0) into v_masuk from kenari.pembayaran b join kenari.tagihan t on t.id = b.tagihan_id
     where b.status = 'cocok' and t.jenis <> 'jaminan' and coalesce(b.diputus, b.dibuat) >= v_from and coalesce(b.diputus, b.dibuat) < v_to;
    select count(*), coalesce(sum(total), 0) into v_acara, v_pesan from kenari.pesanan
     where status <> 'batal' and tanggal_acara >= v_awal and tanggal_acara < v_akhir;
    select count(*) into v_menunggu from kenari.pembayaran where status = 'menunggu';
    with t as (select t.jumlah, t.jatuh_tempo,
                      coalesce((select sum(b.jumlah) from kenari.pembayaran b where b.tagihan_id = t.id and b.status = 'cocok'), 0) dibayar
                 from kenari.tagihan t join kenari.pesanan p on p.id = t.pesanan_id
                where p.status in ('ditahan','terkunci') and t.jenis <> 'jaminan')
    select coalesce(sum(greatest(jumlah - dibayar, 0)), 0), count(*) filter (where dibayar < jumlah and jatuh_tempo < v_hari),
           coalesce(sum(jumlah - dibayar) filter (where dibayar < jumlah and jatuh_tempo < v_hari), 0)
      into v_piutang, v_lewat, v_lewat_rp from t;
  end if;
  select jumlah into v_koreksi from keu_kenari_omzet where bulan = v_awal;   -- ketikan pemilik = koreksi, menimpa (bukan menambah)
  select coalesce(sum(honor_kru + bahan + transport), 0), count(*) into v_biaya, v_n_biaya
    from keu_acara where tanggal >= v_awal and tanggal < v_akhir;
  return jsonb_build_object('ada', to_regclass('kenari.pembayaran') is not null,
    'masuk', v_masuk, 'koreksi', v_koreksi, 'omzet', coalesce(v_koreksi, v_masuk),
    'sumber', case when v_koreksi is not null then 'diketik' else 'dari pesanan' end,
    'omzet_kosong', v_koreksi is null and v_masuk = 0,
    'biaya', v_biaya, 'untung', coalesce(v_koreksi, v_masuk) - v_biaya,
    'acara', greatest(v_acara, v_n_biaya), 'nilai_pesanan', v_pesan,
    'menunggu', v_menunggu, 'piutang', v_piutang, 'lewat', v_lewat, 'lewat_rp', v_lewat_rp);
end $$;
revoke execute on function public.keu__kenari(date) from public, anon, authenticated;

-- Gabungan (Usaha): omzet Kenari kini otomatis dari pesanan; ketikan tetap menimpa.
create or replace function public.keu_gabungan(p_bulan date default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_bulan date := date_trunc('month', coalesce(p_bulan, (now() at time zone 'Asia/Makassar')::date))::date; k jsonb; n jsonb;
begin
  perform keu__pemilik();
  k := keu_laba_rugi(v_bulan);
  n := keu__kenari(v_bulan);
  return jsonb_build_object('bulan', to_char(v_bulan, 'YYYY-MM'),
    'koi', jsonb_build_object('omzet', k->'omzet', 'untung_bersih', k->'untung_bersih'),
    'kenari', jsonb_build_object('omzet', n->'omzet', 'omzet_kosong', n->'omzet_kosong', 'biaya', n->'biaya',
      'untung', n->'untung', 'acara', n->'acara', 'sumber', n->>'sumber'),
    'printing', null,
    'total_omzet', (k->>'omzet')::bigint + (n->>'omzet')::bigint,
    'total_untung', (k->>'untung_bersih')::bigint + (n->>'untung')::bigint);
end $$;

-- Layar "Dua usaha": bulan ini vs bulan lalu untuk Koi dan Kenari + yang perlu dilihat (maks 3, merah dulu).
create or replace function public.keu_dua_usaha(p_bulan date default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_hari date := (now() at time zone 'Asia/Makassar')::date;
  v_bulan date := date_trunc('month', coalesce(p_bulan, v_hari))::date; v_lalu date := (v_bulan - interval '1 month')::date;
  v_from timestamptz := v_bulan::timestamp at time zone 'Asia/Makassar';
  v_to timestamptz := (v_bulan + interval '1 month')::timestamp at time zone 'Asia/Makassar';
  -- pembanding adil: bulan lalu sampai tanggal yang sama (bulan berjalan saja)
  v_sd int := case when v_bulan = date_trunc('month', v_hari)::date then extract(day from v_hari)::int end;
  k jsonb; n jsonb; nl jsonb; v_awas jsonb;
begin
  perform keu__pemilik();
  k := keu_laba_rugi(v_bulan);
  n := keu__kenari(v_bulan); nl := keu__kenari(v_lalu);
  v_awas := keu_awas();
  if (n->>'lewat')::int > 0 then v_awas := v_awas || jsonb_build_object('kunci', 'kenari_lewat', 'warna', 'merah',
    'teks', format('%s tagihan klien Kenari lewat tempo (%s). Ingatkan dari dasbor Kenari.', n->>'lewat', keu__rp((n->>'lewat_rp')::bigint))); end if;
  if (n->>'menunggu')::int > 0 then v_awas := v_awas || jsonb_build_object('kunci', 'kenari_bukti', 'warna', 'kuning',
    'teks', format('%s bukti transfer klien Kenari menunggu dicek.', n->>'menunggu')); end if;
  return jsonb_build_object('bulan', to_char(v_bulan, 'YYYY-MM'), 'lalu', to_char(v_lalu, 'YYYY-MM'), 'sampai_tgl', v_sd,
    'koi', jsonb_build_object(
      'omzet', k->'omzet', 'untung', k->'untung_bersih', 'omzet_lalu', k->'lalu'->'omzet', 'untung_lalu', k->'lalu'->'untung_bersih',
      'nota', (select count(*) from pos_notas where status = 'lunas' and client_at >= v_from and client_at < v_to),
      'nota_member', (select count(*) from kk_receipts where created_at >= v_from and created_at < v_to),
      'member_baru', (select count(*) from kk_members where created_at >= v_from and created_at < v_to)),
    'kenari', n || jsonb_build_object('omzet_lalu', nl->'omzet', 'untung_lalu', nl->'untung'),
    'total', jsonb_build_object('omzet', (k->>'omzet')::bigint + (n->>'omzet')::bigint,
      'untung', (k->>'untung_bersih')::bigint + (n->>'untung')::bigint,
      'untung_lalu', (k->'lalu'->>'untung_bersih')::bigint + (nl->>'untung')::bigint),
    'awas', coalesce((select jsonb_agg(x order by case x->>'warna' when 'merah' then 0 when 'kuning' then 1 else 2 end, o)
                        from (select x, o from jsonb_array_elements(v_awas) with ordinality a(x, o)
                               order by case x->>'warna' when 'merah' then 0 when 'kuning' then 1 else 2 end, o limit 3) s), '[]'::jsonb),
    'awas_semua', jsonb_array_length(v_awas));
end $$;

-- Peringatan omzet Kenari kosong: hanya kalau tidak ada uang masuk dari pesanan DAN belum diketik.
create or replace function public.keu_awas() returns jsonb
language plpgsql security definer set search_path = public as $$
declare s keu_settings; v_hari date := (now() at time zone 'Asia/Makassar')::date; o jsonb := '[]'; v_n int; v_rp bigint; nl jsonb;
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
  nl := keu__kenari((date_trunc('month', v_hari) - interval '1 month')::date);
  if (nl->>'omzet_kosong')::boolean and (nl->>'acara')::int > 0 then
    o := o || jsonb_build_object('kunci', 'kenari', 'warna', 'abu',
      'teks', 'Omzet Kenari bulan lalu kosong: belum ada uang masuk di Pesanan & Uang Kenari. Kalau ada uang di luar sistem, isi di Usaha.');
  end if;
  return o;
end $$;

revoke execute on function public.keu_dua_usaha(date) from public, anon;
grant execute on function public.keu_dua_usaha(date) to authenticated;
