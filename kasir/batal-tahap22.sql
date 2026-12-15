-- Batal Tahap 22 (batas libur per bulan): kembalikan fungsi Tahap 19, hapus rekap & kolom setelan.
-- Data pengajuan libur tidak disentuh.
drop function if exists public.pos_leave_rekap(date);
drop function if exists public.pos_libur_jatah_set(uuid, int);
drop function if exists public.pos__libur_jatah(uuid, date);
drop function if exists public.pos__libur_lebih(uuid, date, date);
drop table if exists public.pos_libur_jatah;

create or replace function public.pos__sdm_settings() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('lembur_rate', lembur_rate, 'lembur_jam_normal', lembur_jam_normal, 'telat_menit', telat_menit,
    'bonus_on', bonus_on, 'bonus_mode', bonus_mode, 'bonus_t1', bonus_t1, 'bonus_p1', bonus_p1, 'bonus_t2', bonus_t2, 'bonus_p2', bonus_p2,
    'libur_h_biasa', libur_h_biasa, 'libur_h_ramai', libur_h_ramai, 'libur_maks', libur_maks, 'min_kru', min_kru,
    'open_from', to_jsonb(s)->'open_from', 'open_to', to_jsonb(s)->'open_to')
    from pos_settings s where id = 1
$$;

create or replace function public.pos_sdm_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_old jsonb; k text; v_new jsonb;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'Isian tidak valid'; end if;
  for k in select jsonb_object_keys(p) loop
    if k not in ('lembur_rate','lembur_jam_normal','telat_menit','bonus_on','bonus_mode','bonus_t1','bonus_p1','bonus_t2','bonus_p2',
                 'libur_h_biasa','libur_h_ramai','libur_maks','min_kru') then raise exception 'Setelan % tidak dikenal', k; end if;
    if jsonb_typeof(p->k) = 'null' then raise exception 'Setelan % tidak boleh kosong', k; end if;
  end loop;
  select to_jsonb(s) into v_old from pos_settings s where id = 1;
  begin
    update pos_settings set
      lembur_rate = coalesce((p->>'lembur_rate')::int, lembur_rate),
      lembur_jam_normal = coalesce((p->>'lembur_jam_normal')::numeric, lembur_jam_normal),
      telat_menit = coalesce((p->>'telat_menit')::int, telat_menit),
      bonus_on = coalesce((p->>'bonus_on')::boolean, bonus_on),
      bonus_mode = coalesce(p->>'bonus_mode', bonus_mode),
      bonus_t1 = coalesce((p->>'bonus_t1')::int, bonus_t1), bonus_p1 = coalesce((p->>'bonus_p1')::numeric, bonus_p1),
      bonus_t2 = coalesce((p->>'bonus_t2')::int, bonus_t2), bonus_p2 = coalesce((p->>'bonus_p2')::numeric, bonus_p2),
      libur_h_biasa = coalesce((p->>'libur_h_biasa')::int, libur_h_biasa), libur_h_ramai = coalesce((p->>'libur_h_ramai')::int, libur_h_ramai),
      libur_maks = coalesce((p->>'libur_maks')::int, libur_maks), min_kru = coalesce((p->>'min_kru')::int, min_kru)
     where id = 1;
  exception when check_violation or invalid_text_representation or numeric_value_out_of_range or invalid_parameter_value then
    raise exception 'Angka setelan tidak masuk akal (batas bonus 1 harus di bawah batas 2)';
  end;
  select to_jsonb(s) into v_new from pos_settings s where id = 1;
  perform pos__audit('pos_settings', '1', 'sdm', v_old, v_new);
  return pos__sdm_settings();
end $$;

create or replace function public.pos_leave_request(p_day date, p_kind text, p_reason text, p_photo_path text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare st pos_settings; v_today date := (now() at time zone 'Asia/Makassar')::date; v_reason text := left(trim(coalesce(p_reason, '')), 200);
  v_photo text := nullif(trim(coalesce(p_photo_path, '')), ''); v_late boolean; v_clash boolean; v_id bigint; v_butuh int;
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
  v_butuh := case when pos__hari_ramai(p_day) then st.libur_h_ramai else st.libur_h_biasa end;
  v_late := p_kind = 'libur' and p_day - v_today < v_butuh;
  v_clash := (select count(*) from pos_leave where day = p_day and status <> 'ditolak') >= st.libur_maks;
  insert into pos_leave(user_id, day, kind, reason, photo_path, late, clash) values (auth.uid(), p_day, p_kind, v_reason, v_photo, v_late, v_clash)
  returning id into v_id;
  perform pos__audit('pos_leave', v_id::text, 'ajukan', null, jsonb_build_object('day', p_day, 'kind', p_kind, 'late', v_late, 'clash', v_clash));
  return jsonb_build_object('id', v_id, 'late', v_late, 'clash', v_clash, 'butuh_hari', v_butuh);
end $$;

create or replace function public.pos_leave_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'name', coalesce(st.name, ''), 'day', l.day, 'kind', l.kind,
      'reason', l.reason, 'photo_path', l.photo_path, 'status', l.status, 'late', l.late, 'clash', l.clash, 'created_at', l.created_at,
      'ramai', pos__hari_ramai(l.day),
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
      'gross', round((pay.in_min + pay.ot_norm) * coalesce(r.hourly, 0) / 60.0) + round(pay.ot_lembur * st.lembur_rate / 60.0)
               + round(coalesce((v_share->>s.user_id::text)::numeric, 0)),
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
               count(*) filter (where w.late) as late
          from pos__workdays(s.user_id, p_from, p_to) w
          left join pos_overtime o on o.user_id = s.user_id and o.day = w.day) pay) t), '[]'::jsonb));
end $$;

revoke execute on function public.pos__sdm_settings() from public, anon, authenticated;
drop function if exists public.pos__libur_terpakai(uuid, date);
alter table public.pos_settings drop column if exists libur_bulan, drop column if exists libur_bulan_sakit, drop column if exists libur_bawa_sisa, drop column if exists libur_potong;
