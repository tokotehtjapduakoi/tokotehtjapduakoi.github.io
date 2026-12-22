-- Batalkan kolam/keuangan-h.sql (gelombang h). Gelombang a–g tetap.
-- Ikut hilang: janji uang masuk, omzet Kenari per bulan. Catatan kas 'keluar_lain' (bagian Kenari/rumah dari pisah belanja)
-- diubah jadi 'ambil_pribadi' supaya saldo kas di tangan tetap sama. Biaya acara & pinjaman hasil pisah belanja tetap ada.
drop function if exists public.keu_awas(), public.keu_kas_alasan(bigint, text), public.keu_janji_selesai(bigint, text),
  public.keu_janji_simpan(text, bigint, date, text), public.keu_janji_daftar(), public.keu_pisah_simpan(jsonb),
  public.keu_papan_bayar(bigint, bigint), public.keu_utang_lunas(bigint), public.keu_papan(), public.keu_kenari_omzet_set(date, bigint);
drop table if exists public.keu_janji, public.keu_kenari_omzet;
update public.keu_kas set jenis = 'ambil_pribadi' where jenis = 'keluar_lain';
alter table public.keu_kas drop constraint if exists keu_kas_jenis_check;
alter table public.keu_kas add constraint keu_kas_jenis_check
  check (jenis in ('setor','belanja_usaha','belanja_kecil','balik_laci','ambil_pribadi','hitung'));
alter table public.keu_acara alter column nilai drop default;
alter table public.keu_settings drop column if exists selisih_nyala, drop column if exists janji_nyala,
  drop column if exists pisah_nyala, drop column if exists papan_nyala;

-- Kembalikan versi gelombang f (acara dengan nilai/DP/pelunasan, gabungan dari nilai acara).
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

-- Kembalikan keu_sakelar_set versi gelombang g.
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
