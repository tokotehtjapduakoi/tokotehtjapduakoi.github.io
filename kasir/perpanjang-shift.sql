-- =====================================================================
-- Tahap 41 (26 Des 2026): "Perpanjang malam ini" + ganti hari jam 06.00.
-- Pemilik: "aku kan nyuruh mereka shift jam 16:00-24:00 tapi nah aku suruh sampai jam 01:00 terus bisa aja aku tambahin
-- lagi 02:00 and so on nah kadang bisa juga 04:00".
--  * Jadwal asli TIDAK diubah. Izin disimpan per kru per malam (pos_perpanjang) dan jadi izin lembur: dibayar menurut absen
--    pulang, paling banyak sampai jam izin. Kerja lebih dari izin tetap menunggu keputusan pemilik (aturan 16 Des).
--  * Tutup otomatis, tanda tutup terlambat, pesanan online terakhir, dan jendela hitung stok ikut jam baru.
--  * Laporan: malam 25 Des = 25 Des 06.00 s/d 26 Des 06.00. Nomor nota tetap tanggal kalender.
-- Dipasang setelah semua berkas lain (fungsi lama ditambal di tempat, seperti cabang-c2.sql); aman dijalankan ulang.
-- Batalkan: kasir/batal-perpanjang-shift.sql.
-- =====================================================================

-- ---------- Ganti hari ----------
create or replace function public.pos__jam_ganti() returns interval language sql immutable as $$ select interval '6 hours' $$;
-- tanpa security definer / set: supaya bisa diringkas Postgres di dalam laporan (tidak lambat untuk ribuan nota)
create or replace function public.pos__hari(p timestamptz) returns date language sql immutable as
$$ select ((p at time zone 'Asia/Makassar') - public.pos__jam_ganti())::date $$;
create or replace function public.pos__awal_hari(p date) returns timestamptz language sql immutable as
$$ select (p::timestamp + public.pos__jam_ganti()) at time zone 'Asia/Makassar' $$;

-- ---------- Izin ----------
create table if not exists public.pos_perpanjang(
  user_id uuid not null,
  day date not null,              -- malam kerja (hari mulai shift)
  sampai timestamptz not null,
  oleh uuid,
  at timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.pos_perpanjang enable row level security;
revoke all on table public.pos_perpanjang from public, anon, authenticated;
grant select, insert, update, delete on table public.pos_perpanjang to service_role;

-- Akhir jadwal kru untuk malam itu, tanpa perpanjangan (null = tidak ada jadwal).
create or replace function public.pos__akhir_jadwal(p_user uuid, p_day date) returns timestamptz
language sql stable security definer set search_path = public as $$
  select (sc.day + sc.end_time + case when sc.end_time <= sc.start_time then interval '1 day' else interval '0' end)::timestamp
           at time zone 'Asia/Makassar'
    from pos_schedule sc where sc.user_id = p_user and sc.day = p_day and not sc.off
$$;
-- Akhir jadwal termasuk perpanjangan.
create or replace function public.pos__akhir_kru(p_user uuid, p_day date) returns timestamptz
language sql stable security definer set search_path = public as $$
  select greatest(pos__akhir_jadwal(p_user, p_day), (select sampai from pos_perpanjang where user_id = p_user and day = p_day))
$$;
-- Sebuah jam selesai, digeser ke izin paling malam pada malam yang sama. p_user null = izin siapa pun (jam tutup toko).
create or replace function public.pos__lanjut(p_user uuid, p_akhir timestamptz) returns timestamptz
language sql stable security definer set search_path = public as $$
  select greatest(p_akhir, (select max(sampai) from pos_perpanjang
     where day = pos__hari(p_akhir - interval '1 minute') and (p_user is null or user_id = p_user)))
$$;
-- Laci masih dalam jam kerja: sampai 2 jam sesudah jam selesai (waktu menghitung uang), jadi jangan ditutup otomatis.
create or replace function public.pos__malam_jalan(p_user uuid, p_buka timestamptz) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(now() < pos__akhir_kru(p_user, pos__hari(p_buka)) + interval '2 hours', false)
$$;
-- Menit lembur berizin: absen sesudah akhir jadwal, paling banyak sampai jam izin.
create or replace function public.pos__izin_min(p_user uuid, p_day date) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(round(sum(greatest(0, extract(epoch from least(p.at, z.sampai) - greatest(m.at, z.s1)))) / 60)::int, 0)
    from (select sampai, pos__akhir_jadwal(p_user, p_day) as s1 from pos_perpanjang where user_id = p_user and day = p_day) z
    join pos_attendance m on m.user_id = p_user and m.kind = 'masuk' and not m.practice
         and (m.at at time zone 'Asia/Makassar')::date = p_day  -- sama dengan pos__workdays
    join lateral (select x.at, x.kind from pos_attendance x where x.user_id = m.user_id and x.at > m.at order by x.at, x.id limit 1) p on true
   where p.kind = 'pulang' and p.at - m.at <= interval '16 hours' and z.s1 is not null
$$;

-- Menit lembur dibayar = berizin + yang disetujui pemilik. Kalau ada izin, yang disetujui paling banyak sisanya
-- (disetujui dulu lalu diberi izin tidak dibayar dua kali).
create or replace function public.pos__lembur_min(p_user uuid, p_day date) returns int
language sql stable security definer set search_path = public as $$
  select i.m + coalesce((select case when i.m = 0 then o.minutes
             else least(o.minutes, greatest(0, (select w.worked_min - w.in_min from pos__workdays(p_user, p_day, p_day) w) - i.m)) end
           from pos_overtime o where o.user_id = p_user and o.day = p_day and o.status = 'ok'), 0)
    from (select pos__izin_min(p_user, p_day) as m) i
$$;

-- Kru: jam izinnya sendiri malam ini. Pemilik 2 langkah: juga daftar kru malam ini.
create or replace function public.pos_malam_ini() returns jsonb
language plpgsql security definer set search_path = public as $$
declare d date := pos__hari(now()); r jsonb;
begin
  if not kk_is_staff() then raise exception 'Khusus kru'; end if;
  r := jsonb_build_object('sampai', (select sampai from pos_perpanjang where user_id = auth.uid() and day = d));
  if not kk_owner_mfa() then return r; end if;
  perform pos__schedule_fill(d, 1);
  return r || jsonb_build_object('day', d, 'batas', pos__awal_hari(d + 1) - interval '1 hour', 'orang', coalesce((
    select jsonb_agg(jsonb_build_object('user_id', x.user_id, 'name', x.name, 'status', x.status, 'jadwal_sampai', x.s1,
        'sampai', x.sampai, 'pulang_at', case when x.status = 'pulang' then x.at end) order by x.status = 'pulang', x.name)
      from (select k.user_id, coalesce(k.name, '') as name, a.at, pos__akhir_jadwal(k.user_id, d) as s1, z.sampai,
                   case when a.kind = 'masuk' then 'masuk'
                        when exists (select 1 from pos_shifts s where s.cashier = k.user_id and s.closed_at is null and pos__hari(s.opened_at) = d) then 'shift'
                        when a.kind = 'pulang' then 'pulang'
                        when now() >= (select (sc.day + sc.start_time)::timestamp at time zone 'Asia/Makassar' - interval '15 minutes'
                                         from pos_schedule sc where sc.user_id = k.user_id and sc.day = d and not sc.off)
                             and now() < pos__akhir_kru(k.user_id, d) + interval '2 hours' then 'jadwal'
                        when z.sampai is not null then 'jadwal' end as status
              from kk_staff k
              left join pos_perpanjang z on z.user_id = k.user_id and z.day = d
              left join lateral (select t.kind, t.at from pos_attendance t where t.user_id = k.user_id and not t.practice
                                    and pos__hari(t.at) = d and t.at <= now() order by t.at desc, t.id desc limit 1) a on true
             where k.role <> 'pemilik') x
     where x.status is not null), '[]'::jsonb));
end $$;

-- Pemilik: izinkan sampai jam tertentu (p_users null = semua yang belum pulang). p_sampai null = batalkan.
-- Jam dikirim utuh (bukan "+1 jam"), jadi ketukan ganda atau kiriman ulang tidak menambah dua kali.
create or replace function public.pos_perpanjang_set(p_users uuid[], p_sampai timestamptz) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d date := pos__hari(now()); v_orang jsonb; o record; v_lama timestamptz; v_n int := 0;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_perpanjang', 0));
  if p_sampai is not null and (p_sampai <= pos__awal_hari(d) or p_sampai > pos__awal_hari(d + 1) - interval '1 hour') then
    raise exception 'Perpanjangan malam ini paling lambat 05.00';
  end if;
  v_orang := pos_malam_ini()->'orang';
  if exists (select 1 from unnest(p_users) u where not exists (select 1 from jsonb_array_elements(v_orang) e where (e->>'user_id')::uuid = u)) then
    raise exception 'Kru itu tidak ada di daftar malam ini';
  end if;
  for o in select (e->>'user_id')::uuid as id, e->>'name' as name, (e->>'jadwal_sampai')::timestamptz as s1
             from jsonb_array_elements(v_orang) e
            where case when p_users is null then p_sampai is null or e->>'status' <> 'pulang' else (e->>'user_id')::uuid = any(p_users) end loop
    if p_sampai <= o.s1 then
      if p_users is null then continue; end if;  -- jadwal orang ini memang sudah lebih malam
      raise exception 'Pilih jam sesudah jam selesai jadwal % (%)', o.name, to_char(o.s1 at time zone 'Asia/Makassar', 'HH24.MI');
    end if;
    select sampai into v_lama from pos_perpanjang where user_id = o.id and day = d;
    if p_sampai is null then delete from pos_perpanjang where user_id = o.id and day = d;
    else insert into pos_perpanjang(user_id, day, sampai, oleh) values (o.id, d, p_sampai, auth.uid())
      on conflict (user_id, day) do update set sampai = excluded.sampai, oleh = excluded.oleh, at = now(); end if;
    v_n := v_n + 1;
    if v_lama is distinct from p_sampai then
      perform pos__audit('pos_perpanjang', o.id::text || ' ' || d::text, case when p_sampai is null then 'batal' else 'izin' end,
        case when v_lama is not null then jsonb_build_object('sampai', v_lama) end, jsonb_build_object('sampai', p_sampai));
    end if;
  end loop;
  if v_n = 0 and p_sampai is not null then raise exception 'Belum ada kru yang bisa diperpanjang malam ini'; end if;
  return pos_malam_ini();
end $$;

-- ---------- Jam tutup toko & pesanan online ----------
create or replace function public.pos__jam_tutup() returns timestamptz
language sql stable security definer set search_path = public as $$
  select case when s.open_to is null then null else pos__lanjut(null,
    ((date_trunc('day', w) + make_interval(hours => s.open_to))
      + case when s.open_from is not null and s.open_to <= s.open_from and extract(hour from w) >= s.open_from
             then interval '1 day' else interval '0' end) at time zone 'Asia/Makassar') end
    from pos_settings s cross join lateral (select now() at time zone 'Asia/Makassar' as w) x where s.id = 1
$$;
-- Dari N menit sebelum tutup sampai ganti hari. Dulu berhenti tepat di jam tutup, jadi terbuka lagi sesudah 00.00.
create or replace function public.pos__pesan_ditutup() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(s.pesan_terakhir_menit > 0 and now() >= t - make_interval(mins => s.pesan_terakhir_menit)
                  and now() < greatest(t, pos__awal_hari(pos__hari(t - interval '1 minute') + 1)), false)
    from pos_settings s cross join lateral (select pos__jam_tutup() as t) x where s.id = 1
$$;
create or replace function public.pos__pesan_terakhir_cek() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if pos__pesan_ditutup() then
    raise exception 'Pesanan online sudah ditutup (pesanan terakhir % menit sebelum toko tutup). Silakan pesan langsung di kasir.',
      (select pesan_terakhir_menit from pos_settings where id = 1);
  end if;
  return new;
end $$;

do $$ declare f text; begin
  foreach f in array array['pos__jam_ganti()', 'pos__hari(timestamptz)', 'pos__awal_hari(date)', 'pos__akhir_jadwal(uuid, date)',
    'pos__akhir_kru(uuid, date)', 'pos__lanjut(uuid, timestamptz)', 'pos__malam_jalan(uuid, timestamptz)', 'pos__izin_min(uuid, date)', 'pos__lembur_min(uuid, date)',
    'pos__jam_tutup()', 'pos__pesan_ditutup()', 'pos__pesan_terakhir_cek()', 'pos_malam_ini()', 'pos_perpanjang_set(uuid[], timestamptz)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  grant execute on function public.pos_malam_ini() to authenticated;
  grant execute on function public.pos_perpanjang_set(uuid[], timestamptz) to authenticated;
end $$;

-- ---------- Tambal fungsi lama di tempat ----------
-- Gagal keras kalau teks yang dicari tidak ada (versi fungsi berubah); yang sudah tertambal dilewati.
do $tambal$
declare d text; b text; r record;
begin
  -- 1) perubahan khusus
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
    if strpos(d, r.baru) > 0 then continue; end if;
    if strpos(d, r.lama) = 0 then raise exception 'Perpanjang shift: pola % tidak ditemukan (%)', r.fungsi, left(r.lama, 60); end if;
    execute replace(d, r.lama, r.baru);
  end loop;
  -- 2) laporan: tanggal kalender -> malam kerja (public. ditulis: sebagian fungsi memakai search_path kosong)
  for r in select p.oid, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in (
      'pos__bonus_day', 'pos_report', 'pos_report_extra', 'pos_report_range', 'pos_payroll', 'pos_overtime_pending', 'pos_export_notas',
      'pos_klaim_kasir', 'pos_promo_report', 'pos_stock_report', 'pos_stok_biaya_promo', 'pos_stok_pemakaian', 'pos_tutup_janggal',
      'pos_cetak_ulang_laporan', 'pos_cash_status', 'pos_uji_hitung', 'pos_uji_hapus', 'pos__waste_detail',
      'keu__hitung', 'keu_cocok_hari', 'keu_pagi', 'keu_ringkas_claude', 'keu_analisa', 'keu_dua_usaha', 'keu_kas_status') loop
    d := pg_get_functiondef(r.oid);
    b := regexp_replace(d, $r$\((now\(\)|[a-z_.]+) at time zone 'Asia/Makassar'\)::date$r$, 'public.pos__hari(\1)', 'g');
    b := regexp_replace(b, $r$(public\.pos__hari\(now\(\)\)|\(public\.pos__hari\(now\(\)\) - 1\)|\([a-z_.]+ \+ 1\)|[a-z_.]+)::timestamp at time zone 'Asia/Makassar'$r$, 'public.pos__awal_hari(\1)', 'g');
    if b = d then
      if d !~ 'pos__(awal_)?hari\(' then raise exception 'Perpanjang shift: pola tanggal % tidak ditemukan', r.proname; end if;
      continue;
    end if;
    execute b;
  end loop;
end $tambal$;
