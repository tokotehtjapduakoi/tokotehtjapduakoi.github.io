-- Batal Pantauan pemilik: kembali ke keu_gabungan & keu_awas gelombang h (kolam/keuangan-h.sql), hapus fungsi baru.
drop function if exists public.keu_dua_usaha(date);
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
drop function if exists public.keu__kenari(date);
