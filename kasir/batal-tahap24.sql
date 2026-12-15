-- Batal Tahap 24: kembali ke gaji per jam saja (fungsi versi Tahap 22), hapus gaji bulanan.

create or replace function public.pos_leave_request(p_day date, p_kind text, p_reason text, p_photo_path text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare st pos_settings; v_today date := (now() at time zone 'Asia/Makassar')::date; v_reason text := left(trim(coalesce(p_reason, '')), 200);
  v_photo text := nullif(trim(coalesce(p_photo_path, '')), ''); v_late boolean; v_clash boolean; v_id bigint; v_butuh int; v_pakai int; v_jatah int; v_lebih boolean;
begin
  if not kk_is_staff() then raise exception 'Khusus kru'; end if;
  if coalesce(p_kind, '') not in ('libur','sakit') then raise exception 'Pilih libur atau sakit'; end if;
  if p_day is null or p_day < v_today then raise exception 'Pilih tanggal hari ini atau setelahnya'; end if;
  if p_day > v_today + 90 then raise exception 'Paling jauh 90 hari ke depan'; end if;
  if p_kind = 'sakit' then
    if p_day > v_today + 1 then raise exception 'Sakit/darurat hanya untuk hari ini atau besok'; end if;
    if v_photo is null and length(v_reason) < 10 then raise exception 'Sakit/darurat: lampirkan foto atau tulis keterangan (minimal 10 huruf)'; end if;
  end if;
  if v_photo is not null and (not pos__photo_ok(v_photo) or pos__photo_used(v_photo, false)
                              or exists (select 1 from pos_leave where photo_path = v_photo)) then
    raise exception 'Foto bukti tidak valid';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_leave', 0));
  if exists (select 1 from pos_leave where user_id = auth.uid() and day = p_day and status <> 'ditolak') then
    raise exception 'Kamu sudah mengajukan libur untuk tanggal itu';
  end if;
  select * into st from pos_settings where id = 1;
  v_pakai := pos__libur_terpakai(auth.uid(), p_day);
  v_jatah := pos__libur_jatah(auth.uid(), p_day);
  v_lebih := v_jatah > 0 and (p_kind = 'libur' or st.libur_bulan_sakit) and v_pakai >= v_jatah;
  if v_lebih and st.libur_potong = 0 then
    raise exception 'Libur bulan % sudah % dari %. Pilih tanggal di bulan lain, atau bicarakan dengan pemilik.', to_char(p_day, 'MM/YYYY'), v_pakai, v_jatah;
  end if;
  v_butuh := case when pos__hari_ramai(p_day) then st.libur_h_ramai else st.libur_h_biasa end;
  v_late := p_kind = 'libur' and p_day - v_today < v_butuh;
  v_clash := (select count(*) from pos_leave where day = p_day and status <> 'ditolak') >= st.libur_maks;
  insert into pos_leave(user_id, day, kind, reason, photo_path, late, clash) values (auth.uid(), p_day, p_kind, v_reason, v_photo, v_late, v_clash)
  returning id into v_id;
  perform pos__audit('pos_leave', v_id::text, 'ajukan', null, jsonb_build_object('day', p_day, 'kind', p_kind, 'late', v_late, 'clash', v_clash));
  return jsonb_build_object('id', v_id, 'late', v_late, 'clash', v_clash, 'butuh_hari', v_butuh, 'lebih', v_lebih, 'potong', case when v_lebih then st.libur_potong else 0 end);
end $$;

create or replace function public.pos_leave_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'name', coalesce(st.name, ''), 'day', l.day, 'kind', l.kind,
      'reason', l.reason, 'photo_path', l.photo_path, 'status', l.status, 'late', l.late, 'clash', l.clash, 'created_at', l.created_at,
      'ramai', pos__hari_ramai(l.day), 'terpakai', pos__libur_terpakai(l.user_id, l.day), 'jatah', pos__libur_jatah(l.user_id, l.day), 'potong', (select libur_potong from pos_settings where id = 1),
      'others', (select count(*) from pos_leave o where o.day = l.day and o.id <> l.id and o.status <> 'ditolak'))
      order by l.status <> 'menunggu', l.day, l.id)
    from pos_leave l left join kk_staff st on st.user_id = l.user_id
   where l.status = 'menunggu' or l.created_at > now() - interval '30 days'), '[]'::jsonb);
end $$;

create or replace function public.pos_my_work() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_today date := (now() at time zone 'Asia/Makassar')::date;
  v_bulan timestamptz := date_trunc('month', now() at time zone 'Asia/Makassar')::timestamp at time zone 'Asia/Makassar';
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  perform pos__schedule_fill(v_today, 28);
  return jsonb_build_object(
    'last', (select jsonb_build_object('kind', kind, 'at', at) from pos_attendance where user_id = auth.uid() order by at desc, id desc limit 1),
    'schedule', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'start', to_char(start_time, 'HH24:MI'),
        'end', to_char(end_time, 'HH24:MI'), 'note', note, 'off', off) order by day, start_time)
      from pos_schedule where user_id = auth.uid() and day between v_today and v_today + 13), '[]'::jsonb),
    'hours_month', pos__work_hours(auth.uid(), v_bulan, now()),
    'leave', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'day', day, 'kind', kind, 'status', status, 'late', late, 'clash', clash) order by day)
      from pos_leave where user_id = auth.uid() and day >= v_today - 7), '[]'::jsonb),
    'rules', (select jsonb_build_object('h_biasa', libur_h_biasa, 'h_ramai', libur_h_ramai, 'maks', libur_maks) from pos_settings where id = 1),
    'kuota', (select jsonb_build_object('sakit', libur_bulan_sakit, 'potong', libur_potong, 'bulan',
        (select jsonb_object_agg(to_char(b, 'YYYY-MM'), jsonb_build_object('pakai', pos__libur_terpakai(auth.uid(), b::date), 'maks', pos__libur_jatah(auth.uid(), b::date)))
           from generate_series(date_trunc('month', v_today), date_trunc('month', v_today + 90), interval '1 month') b))
      from pos_settings where id = 1),
    'special', coalesce((select jsonb_agg(day order by day) from pos_special_days where day between v_today and v_today + 90), '[]'::jsonb));
end $$;

create or replace function public.pos_payroll(p_from date, p_to date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_from timestamptz; v_to timestamptz; v_today date := (now() at time zone 'Asia/Makassar')::date; st pos_settings;
  v_bonus jsonb; v_share jsonb;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_from is null or p_to is null or p_to < p_from then raise exception 'Rentang tanggal tidak valid'; end if;
  if p_to - p_from + 1 > 62 then raise exception 'Rentang paling panjang 62 hari'; end if;
  perform pos__schedule_fill(v_today, 28);
  select * into st from pos_settings where id = 1;
  v_from := p_from::timestamp at time zone 'Asia/Makassar';
  v_to := (p_to + 1)::timestamp at time zone 'Asia/Makassar';
  select coalesce(jsonb_agg(pos__bonus_day(g::date) order by g), '[]'::jsonb) into v_bonus
    from generate_series(p_from, least(p_to, v_today), interval '1 day') g;
  -- bagian bonus tiap kru: pool hari itu × menit dibayar kru ÷ menit dibayar semua kru hari itu
  select coalesce(jsonb_object_agg(u, b), '{}'::jsonb) into v_share from (
    select m.user_id::text as u, sum((bd->>'paid')::numeric * m.mins / nullif(tot.mins, 0)) as b
      from jsonb_array_elements(v_bonus) bd
      cross join lateral (select s.user_id, pos__paid_min(s.user_id, (bd->>'day')::date) as mins from kk_staff s) m
      cross join lateral (select sum(pos__paid_min(s.user_id, (bd->>'day')::date)) as mins from kk_staff s) tot
     where (bd->>'paid')::numeric > 0
     group by m.user_id) x;
  return jsonb_build_object('from', p_from, 'to', p_to, 'settings', pos__sdm_settings(), 'bonus_days', v_bonus,
    'staff', coalesce((select jsonb_agg(x order by x->>'name') from (
    select jsonb_build_object('user_id', s.user_id, 'name', coalesce(s.name, ''), 'role', s.role, 'hourly', r.hourly,
      'hours', round(pay.in_min / 60.0, 2), 'worked_hours', round(pay.worked_min / 60.0, 2),
      'ot_hours', round(pay.ot_min / 60.0, 2), 'ot_pay', round(pay.ot_lembur * st.lembur_rate / 60.0),
      'ot_pending', pay.ot_pending, 'late', pay.late,
      'base', round((pay.in_min + pay.ot_norm) * coalesce(r.hourly, 0) / 60.0),
      'bonus', round(coalesce((v_share->>s.user_id::text)::numeric, 0)),
      'libur_lebih', lb.hari, 'potong_libur', lb.n * st.libur_potong, 'hadir', pay.hadir,
      'libur', (select count(*) from pos_leave l where l.user_id = s.user_id and l.status = 'ok' and l.kind = 'libur' and l.day between p_from and p_to),
      'sakit', (select count(*) from pos_leave l where l.user_id = s.user_id and l.status = 'ok' and l.kind = 'sakit' and l.day between p_from and p_to),
      'gross', round((pay.in_min + pay.ot_norm) * coalesce(r.hourly, 0) / 60.0) + round(pay.ot_lembur * st.lembur_rate / 60.0)
               + round(coalesce((v_share->>s.user_id::text)::numeric, 0)) - lb.n * st.libur_potong,
      'claims', (select jsonb_build_object('issued', count(*), 'claimed', count(*) filter (where kr.claimed_by is not null))
                   from kk_receipts kr join pos_notas n on n.id = kr.pos_nota_id
                  where n.cashier = s.user_id and n.status = 'lunas' and n.client_at >= v_from and n.client_at < v_to),
      'kas_kurang', (select coalesce(sum(least(y.sel, 0)), 0) from (select coalesce(sh.cash_counted, case when sh.forced_at is not null then sh.received_count end)
                      - pos_shift_expected(sh.id) as sel from pos_shifts sh
                     where sh.cashier = s.user_id and not sh.practice and sh.closed_at is not null and sh.opened_at >= v_from and sh.opened_at < v_to) y),
      'waste', (select coalesce(round(sum(-m.qty * coalesce(i.cost_per_unit, 0))), 0) from pos_stock_moves m join pos_ingredients i on i.id = m.ingredient_id
                 where m.kind = 'waste' and m.by_user = s.user_id and m.at >= v_from and m.at < v_to),
      'last', (select jsonb_build_object('kind', a.kind, 'at', a.at) from pos_attendance a where a.user_id = s.user_id order by a.at desc, a.id desc limit 1),
      'schedule', coalesce((select jsonb_agg(jsonb_build_object('day', sc.day, 'start', to_char(sc.start_time, 'HH24:MI'),
          'end', to_char(sc.end_time, 'HH24:MI'), 'off', sc.off) order by sc.day) from pos_schedule sc
          where sc.user_id = s.user_id and sc.day between v_today and v_today + 6), '[]'::jsonb)) as x
      from kk_staff s
      left join pos_pay_rates r on r.user_id = s.user_id
      cross join lateral (
        select coalesce(sum(w.in_min), 0) as in_min, coalesce(sum(w.worked_min), 0) as worked_min,
               coalesce(sum(o.minutes) filter (where o.status = 'ok'), 0) as ot_min,
               coalesce(sum(least(o.minutes, greatest(0, st.lembur_jam_normal * 60 - w.in_min))) filter (where o.status = 'ok'), 0) as ot_norm,
               coalesce(sum(o.minutes - least(o.minutes, greatest(0, st.lembur_jam_normal * 60 - w.in_min))) filter (where o.status = 'ok'), 0) as ot_lembur,
               count(*) filter (where o.status is null and w.worked_min - w.in_min >= 15 and w.day < v_today) as ot_pending,
               count(*) filter (where w.late) as late, count(*) filter (where w.worked_min > 0) as hadir
          from pos__workdays(s.user_id, p_from, p_to) w
          left join pos_overtime o on o.user_id = s.user_id and o.day = w.day) pay
      cross join lateral (select count(*)::int as n, coalesce(jsonb_agg(d order by d), '[]'::jsonb) as hari
                            from pos__libur_lebih(s.user_id, p_from, p_to) d) lb) t), '[]'::jsonb));
end $$;

drop function if exists public.pos_pay_monthly_save(uuid, int);
drop function if exists public.pos__libur_potong(uuid, date);
alter table public.pos_pay_rates drop column if exists monthly;
alter table public.pos_pay_rates alter column hourly drop default;

create or replace function public.pos_me(p_device text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_shift pos_shifts; v_wait pos_shifts; v_forced pos_shifts;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  perform pos__auto_close();
  -- log masuk: sekali per akun per HP per hari WITA
  if p_device is not null and not exists (select 1 from pos_audit where tbl = 'masuk' and by_user = auth.uid() and row_id = p_device
       and at >= (now() at time zone 'Asia/Makassar')::date::timestamp at time zone 'Asia/Makassar') then
    perform pos__audit('masuk', left(p_device, 80), 'masuk', null, null);
  end if;
  select * into v_shift from pos_shifts where cashier = auth.uid() and closed_at is null
   order by opened_at desc, id desc limit 1;
  select * into v_wait from pos_shifts where closed_at is not null and coalesce(handover, false)
     and received_at is null order by id desc limit 1;
  -- shift saya yang ditutup paksa pemilik dan HP-nya belum keluar
  select * into v_forced from pos_shifts where cashier = auth.uid() and forced_at is not null and forced_ack_at is null
   order by id desc limit 1;
  return jsonb_build_object(
    -- naikkan setiap kali setup.sql berubah dan aplikasi memakai fungsi/kolom barunya (cocokkan SKEMA di kasir.js)
    'schema', 13,
    'forced_close', case when v_forced.id is null then null else jsonb_build_object(
      'shift_id', v_forced.id, 'at', v_forced.forced_at, 'reason', v_forced.forced_reason) end,
    'role', (select role from kk_staff where user_id = auth.uid()),
    'name', (select name from kk_staff where user_id = auth.uid()),
    'mfa', coalesce(auth.jwt()->>'aal', '') = 'aal2',
    'device', pos__device_status(p_device),
    -- target omzet harian: persen tercapai saja (kasir tidak perlu angka rupiah)
    'target_pct', (select case when pos__target((now() at time zone 'Asia/Makassar')::date) is null then null else least(999, round(coalesce((select sum(total) from pos_notas
                       where status = 'lunas' and client_at >= (now() at time zone 'Asia/Makassar')::date::timestamp at time zone 'Asia/Makassar'), 0)
                       * 100.0 / pos__target((now() at time zone 'Asia/Makassar')::date)))::int end from pos_settings s where s.id = 1),
    'test_until', (select test_until from pos_devices where id = p_device and test_until > now()),
    -- kasir hanya tahu ADA ambil/tambah kas hari ini (tanpa jumlah); hitungan laci tetap buta
    'my_expenses', case when v_shift.id is null then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object(
        'id', c.id, 'amount', c.amount, 'reason', c.reason, 'status', c.status, 'at', c.at) order by c.id)
        from pos_cash_moves c where c.shift_id = v_shift.id and c.by_cashier), '[]'::jsonb) end,
    'cash_moves_today', exists (select 1 from pos_cash_moves
                                 where at >= (now() at time zone 'Asia/Makassar')::date::timestamp at time zone 'Asia/Makassar'),
    'shift', case when v_shift.id is null then null else jsonb_build_object(
      'id', v_shift.id, 'opened_at', v_shift.opened_at, 'cash_start', v_shift.cash_start,
      -- hitung stok saat tutup toko: wajib bila ada resep; done = sudah dihitung setelah nota terakhir (tanpa angka)
      'stock_count', jsonb_build_object('required', pos__stock_required(), 'done', pos__stock_count_ok(v_shift.id))) end,
    'handover_waiting', case when v_wait.id is null then null else jsonb_build_object(
      'shift_id', v_wait.id, 'is_mine', v_wait.cashier = auth.uid(), 'forced', v_wait.forced_at is not null,
      'cashier_name', (select name from kk_staff where user_id = v_wait.cashier))
      -- hitungan penutup hanya terlihat pemilik; kasir penerima menghitung buta
      || case when kk_is_owner() then jsonb_build_object('cash_counted', v_wait.cash_counted)
              else '{}'::jsonb end
      end);
end $$;

create or replace function public.pos_shift_receive(p_device text, p_count int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_old pos_shifts; v_id bigint;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if not pos_device_ok(p_device) then raise exception 'Perangkat belum disetujui pemilik'; end if;
  if p_count is null or p_count < 0 then raise exception 'Hitungan uang tidak valid'; end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_shift', 0));
  select * into v_old from pos_shifts where closed_at is not null and coalesce(handover, false)
     and received_at is null order by id desc limit 1 for update;
  if v_old.id is null then raise exception 'Tidak ada serah terima yang menunggu'; end if;
  -- Laci tutup paksa belum dihitung siapa pun, jadi kasir yang sama boleh menghitungnya.
  if v_old.cashier = auth.uid() and v_old.forced_at is null then
    raise exception 'Serah terima harus diterima kasir lain';
  end if;
  update pos_shifts set received_count = p_count, received_by = auth.uid(), received_at = now()
   where id = v_old.id;
  insert into pos_shifts(cashier, device, cash_start, received_from)
  values (auth.uid(), p_device, p_count, v_old.id) returning id into v_id;
  -- tutup paksa: dibanding uang yang seharusnya ada (tanpa hitungan penutup)
  return jsonb_build_object('shift', pos__shift_out(v_id), 'forced', v_old.forced_at is not null,
    'selisih', p_count - coalesce(v_old.cash_counted, pos_shift_expected(v_old.id)));
end $$;
