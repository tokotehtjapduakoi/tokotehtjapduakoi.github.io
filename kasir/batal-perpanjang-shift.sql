-- Membatalkan kasir/perpanjang-shift.sql: laporan kembali per tanggal kalender, izin perpanjangan tidak berlaku lagi.
-- Kalau kasir/masuk-acc.sql terpasang, jalankan kasir/batal-masuk-acc.sql lebih dulu: keduanya memakai fungsi yang sama.
-- Jalankan kasir/batal-menu-mandiri.sql dan kolam/batal-kontrol-uang.sql dulu bila terpasang (memakai pos__hari).
-- Tabel pos_perpanjang sengaja dibiarkan (bukti izin lembur); hapus sendiri bila memang tidak diperlukan.
-- Lembur yang sudah dibayar lewat izin tidak ikut tersimpan di pos_overtime: selesaikan gaji periode berjalan dulu.
do $tambal$
declare d text; r record;
begin
  for r in select * from (values
    ('pos__auto_close', $l$opened_at < v_cut$l$, $b$opened_at < v_cut and not pos__malam_jalan(cashier, opened_at)$b$),
    ('pos_shift_close', $l$now() > v_end + make_interval(mins => v_m)$l$, $b$now() > pos__lanjut(auth.uid(), v_end) + make_interval(mins => v_m)$b$),
    ('pos_shift_close', $l$close_sched_end = v_end,$l$, $b$close_sched_end = case when v_flag = 'lewat' then pos__lanjut(auth.uid(), v_end) else v_end end,$b$),
    ('pos__paid_min', $l$coalesce((select minutes from pos_overtime where user_id = p_user and day = p_day and status = 'ok'), 0)$l$,
                      $b$pos__lembur_min(p_user, p_day)$b$),
    ('pos_overtime_pending', $l$w.worked_min - w.in_min$l$, $b$w.worked_min - w.in_min - pos__izin_min(st.user_id, w.day)$b$),
    ('pos_overtime_decide', $l$w.worked_min - w.in_min$l$, $b$w.worked_min - w.in_min - pos__izin_min(p_user, w.day)$b$),
    ('pos_payroll', $l$left join pos_overtime o on o.user_id = s.user_id and o.day = w.day) pay$l$,
                    $b$cross join lateral (select l.m as minutes, case when l.m > 0 then 'ok' end as status, l.izin,
                 (select ov.status from pos_overtime ov where ov.user_id = s.user_id and ov.day = w.day) as putus
            from (select pos__lembur_min(s.user_id, w.day) as m, pos__izin_min(s.user_id, w.day) as izin) l) o) pay$b$),
    ('pos_payroll', $l$o.status is null and w.worked_min - w.in_min >= 15$l$, $b$o.putus is null and w.worked_min - w.in_min - o.izin >= 15$b$),
    ('pos_stok_jendela', $l$return jsonb_build_object('ada', true,$l$,
                         $b$v_tutup := pos__lanjut(null, v_tutup at time zone 'Asia/Makassar') at time zone 'Asia/Makassar'; return jsonb_build_object('ada', true,$b$),
    ('pos__stok_tandai_terlambat', $l$v_lewat > interval '30 minutes'$l$, $b$now() > pos__lanjut(null, now() - v_lewat) + interval '30 minutes'$b$),
    ('keu_dua_usaha', $l$(v_bulan + interval '1 month')::timestamp at time zone 'Asia/Makassar'$l$, $b$public.pos__awal_hari((v_bulan + interval '1 month')::date)$b$),
    ('keu_tutup_buku', $l$date_trunc('month', (now() at time zone 'Asia/Makassar'))::date$l$, $b$date_trunc('month', public.pos__hari(now()))::date$b$),
    ('keu_pajak', $l$client_at at time zone 'Asia/Makassar'$l$, $b$public.pos__hari(client_at)::timestamp$b$),
    ('pos_report', $l$extract(isodow from (client_at at time zone 'Asia/Makassar'))$l$, $b$extract(isodow from public.pos__hari(client_at))$b$)
  ) v(fungsi, lama, baru) loop
    select pg_get_functiondef(p.oid) into strict d from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.fungsi;
    execute replace(d, r.baru, r.lama);
  end loop;
  for r in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in (
      'pos__bonus_day', 'pos_report', 'pos_report_extra', 'pos_report_range', 'pos_payroll', 'pos_overtime_pending', 'pos_export_notas',
      'pos_klaim_kasir', 'pos_promo_report', 'pos_stock_report', 'pos_stok_biaya_promo', 'pos_stok_pemakaian', 'pos_tutup_janggal',
      'pos_cetak_ulang_laporan', 'pos_cash_status', 'pos_uji_hitung', 'pos_uji_hapus', 'pos__waste_detail',
      'keu__hitung', 'keu_cocok_hari', 'keu_pagi', 'keu_ringkas_claude', 'keu_analisa', 'keu_dua_usaha', 'keu_kas_status') loop
    d := pg_get_functiondef(r.oid);
    d := replace(d, 'public.pos__awal_hari((v_bulan + interval ''1 month'')::date)', '(v_bulan + interval ''1 month'')::timestamp at time zone ''Asia/Makassar''');
    d := regexp_replace(d, $r$public\.pos__awal_hari\((public\.pos__hari\(now\(\)\)|\(public\.pos__hari\(now\(\)\) - 1\)|\([a-z_.]+ \+ 1\)|[a-z_.]+)\)$r$, '\1::timestamp at time zone ''Asia/Makassar''', 'g');
    execute regexp_replace(d, $r$public\.pos__hari\((now\(\)|[a-z_.]+)\)$r$, '(\1 at time zone ''Asia/Makassar'')::date', 'g');
  end loop;
end $tambal$;

create or replace function public.pos__jam_tutup() returns timestamptz
language sql stable security definer set search_path = public as $$
  select case when s.open_to is null then null else
    ((date_trunc('day', w) + make_interval(hours => s.open_to))
      + case when s.open_from is not null and s.open_to <= s.open_from and extract(hour from w) >= s.open_from
             then interval '1 day' else interval '0' end) at time zone 'Asia/Makassar' end
    from pos_settings s cross join lateral (select now() at time zone 'Asia/Makassar' as w) x where s.id = 1
$$;
create or replace function public.pos__pesan_terakhir_cek() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_t timestamptz := pos__jam_tutup(); v_n int := (select pesan_terakhir_menit from pos_settings where id = 1);
begin
  if v_t is not null and v_n > 0 and now() >= v_t - make_interval(mins => v_n) and now() < v_t then
    raise exception 'Pesanan online sudah ditutup (pesanan terakhir % menit sebelum toko tutup). Silakan pesan langsung di kasir.', v_n;
  end if;
  return new;
end $$;

drop function if exists public.pos_perpanjang_set(uuid[], timestamptz);
drop function if exists public.pos_malam_ini();
-- pesan-online-jam.sql memakai fungsi di bawah: ikut dilepas supaya pesanan online tidak macet (isi = batal-pesan-online-jam.sql)
drop trigger if exists pos_preorders_jam on public.pos_preorders;
drop function if exists public.pos__pesan_jam_cek();
drop function if exists public.pos_pesan_online();
drop function if exists public.pos__shift_jalan();
drop function if exists public.pos__pesan_ditutup();
drop function if exists public.pos__lembur_min(uuid, date);
drop function if exists public.pos__izin_min(uuid, date);
drop function if exists public.pos__malam_jalan(uuid, timestamptz);
drop function if exists public.pos__lanjut(uuid, timestamptz);
drop function if exists public.pos__akhir_kru(uuid, date);
drop function if exists public.pos__akhir_jadwal(uuid, date);
drop function if exists public.pos__awal_hari(date);
drop function if exists public.pos__hari(timestamptz);
drop function if exists public.pos__jam_ganti();
