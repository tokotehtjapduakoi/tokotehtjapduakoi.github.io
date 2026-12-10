-- Batal Tahap 19: paket SDM dihapus (pola, hari khusus, pengajuan libur, keputusan lembur IKUT TERHAPUS); gaji & jadwal kembali seperti Tahap 18.
drop function if exists public.pos_sdm_set(jsonb), public.pos__sdm_settings(), public.pos_pattern_save(uuid, jsonb), public.pos_special_day_set(date, text),
  public.pos_schedule_week(date), public.pos_leave_request(date, text, text, text), public.pos_leave_list(), public.pos_leave_decide(bigint, boolean),
  public.pos_overtime_pending(), public.pos_overtime_decide(uuid, date, boolean), public.pos__bonus_day(date), public.pos__paid_min(uuid, date),
  public.pos__workdays(uuid, date, date), public.pos__hari_ramai(date), public.pos__schedule_fill(date, int);
drop table if exists public.pos_schedule_pattern, public.pos_special_days, public.pos_leave, public.pos_overtime;
delete from public.pos_schedule where off;
drop index if exists public.pos_schedule_satu;
alter table public.pos_schedule drop column if exists off, drop column if exists auto;
create or replace function public.pos_my_work() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_today date := (now() at time zone 'Asia/Makassar')::date;
  v_bulan timestamptz := date_trunc('month', now() at time zone 'Asia/Makassar')::timestamp at time zone 'Asia/Makassar';
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  return jsonb_build_object(
    'last', (select jsonb_build_object('kind', kind, 'at', at) from pos_attendance where user_id = auth.uid() order by at desc, id desc limit 1),
    'schedule', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'start', to_char(start_time, 'HH24:MI'),
        'end', to_char(end_time, 'HH24:MI'), 'note', note) order by day, start_time)
      from pos_schedule where user_id = auth.uid() and day between v_today and v_today + 6), '[]'::jsonb),
    'hours_month', pos__work_hours(auth.uid(), v_bulan, now()),
    'kasbon', coalesce((select sum(amount) from pos_kasbon where user_id = auth.uid() and settled_at is null), 0));
end $$;

create or replace function public.pos_schedule_save(p_day date, p_user uuid, p_start time, p_end time, p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_day is null or p_user is null then raise exception 'Pilih hari dan staf'; end if;
  if not exists (select 1 from kk_staff where user_id = p_user) then raise exception 'Staf tidak ada'; end if;
  delete from pos_schedule where day = p_day and user_id = p_user;
  if p_start is not null then
    if p_end is null then raise exception 'Isi jam selesai'; end if;
    insert into pos_schedule(day, user_id, start_time, end_time, note) values (p_day, p_user, p_start, p_end, left(coalesce(p_note, ''), 100));
  end if;
  perform pos__audit('pos_schedule', p_day::text, 'jadwal', null,
    jsonb_build_object('user', p_user, 'start', p_start, 'end', p_end));
end $$;

create or replace function public.pos_payroll(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_from timestamptz; v_to timestamptz; v_today date := (now() at time zone 'Asia/Makassar')::date;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_from is null or p_to is null or p_to < p_from then raise exception 'Rentang tanggal tidak valid'; end if;
  if p_to - p_from + 1 > 62 then raise exception 'Rentang paling panjang 62 hari'; end if;
  v_from := p_from::timestamp at time zone 'Asia/Makassar';
  v_to := (p_to + 1)::timestamp at time zone 'Asia/Makassar';
  return jsonb_build_object('from', p_from, 'to', p_to, 'staff', coalesce((select jsonb_agg(x order by x->>'name') from (
    select jsonb_build_object('user_id', st.user_id, 'name', coalesce(st.name, ''), 'role', st.role,
      'hourly', r.hourly, 'hours', h.hours, 'gross', round(h.hours * coalesce(r.hourly, 0)),
      -- kasbon tidak lagi memotong gaji (fitur kasbon disembunyikan atas permintaan pemilik; data lama tetap ada)
      'kasbon', k.total, 'net', round(h.hours * coalesce(r.hourly, 0)),
      'last', (select jsonb_build_object('kind', a.kind, 'at', a.at) from pos_attendance a where a.user_id = st.user_id
                order by a.at desc, a.id desc limit 1),
      'schedule', coalesce((select jsonb_agg(jsonb_build_object('day', s.day, 'start', to_char(s.start_time, 'HH24:MI'),
          'end', to_char(s.end_time, 'HH24:MI')) order by s.day) from pos_schedule s
          where s.user_id = st.user_id and s.day between v_today and v_today + 6), '[]'::jsonb),
      'kasbon_list', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'amount', b.amount, 'reason', b.reason, 'at', b.at) order by b.at)
          from pos_kasbon b where b.user_id = st.user_id and b.settled_at is null), '[]'::jsonb)) as x
      from kk_staff st
      left join pos_pay_rates r on r.user_id = st.user_id
      cross join lateral (select pos__work_hours(st.user_id, v_from, v_to) as hours) h
      cross join lateral (select coalesce(sum(amount), 0)::bigint as total from pos_kasbon b
                           where b.user_id = st.user_id and b.settled_at is null) k) t), '[]'::jsonb));
end $$;

alter table public.pos_settings drop constraint if exists pos_settings_bonus_urut;
alter table public.pos_settings drop column if exists lembur_rate, drop column if exists lembur_jam_normal, drop column if exists telat_menit,
  drop column if exists bonus_on, drop column if exists bonus_mode, drop column if exists bonus_t1, drop column if exists bonus_p1,
  drop column if exists bonus_t2, drop column if exists bonus_p2, drop column if exists libur_h_biasa, drop column if exists libur_h_ramai,
  drop column if exists libur_maks, drop column if exists min_kru;
do $$ declare f text; begin
  foreach f in array array['public.pos_my_work()', 'public.pos_schedule_save(date, uuid, time, time, text)', 'public.pos_payroll(date, date)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
