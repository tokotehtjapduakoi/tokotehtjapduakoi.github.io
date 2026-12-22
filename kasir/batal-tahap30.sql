-- Batalkan Tahap 30 (hapus nota uji + shift/absen otomatis latihan di HP mode uji). Nota uji yang sudah terhapus tidak kembali; kunci nota kembali menolak semua hapus.
begin;
drop function if exists public.pos_uji_hapus(int, date, date);
drop function if exists public.pos_uji_hitung(date, date);
create or replace function public.pos__nota_lock() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then raise exception 'Nota terkunci: tidak bisa dihapus'; end if;
  if (to_jsonb(new) - '{status,voided_at,held}'::text[]) is distinct from (to_jsonb(old) - '{status,voided_at,held}'::text[]) then
    raise exception 'Nota terkunci: hanya status yang boleh berubah';
  end if;
  -- status hanya lunas -> batal (sekali); voided_at hanya diisi sekali
  if new.status is distinct from old.status and not (old.status = 'lunas' and new.status = 'batal') then
    raise exception 'Nota terkunci: status hanya bisa lunas -> batal';
  end if;
  if new.voided_at is distinct from old.voided_at and old.voided_at is not null then
    raise exception 'Nota terkunci: waktu batal tidak bisa diubah';
  end if;
  return new;
end $$;
revoke execute on function public.pos__nota_lock() from public, anon, authenticated;
create or replace function public.pos__nota_lines_lock() returns trigger
language plpgsql set search_path = public as $$
begin
  raise exception 'Nota terkunci: baris item tidak bisa diubah';
end $$;
revoke execute on function public.pos__nota_lines_lock() from public, anon, authenticated;
drop trigger if exists pos_shifts_uji on public.pos_shifts;
drop trigger if exists pos_attendance_uji on public.pos_attendance;
drop function if exists public.pos__shift_uji();
drop function if exists public.pos__absen_uji();
drop function if exists public.pos__hp_uji(text, timestamptz);
-- fungsi laporan/gaji kembali ke versi sebelum Tahap 30 (kolom practice di pos_attendance disimpan, tidak dipakai lagi)
create or replace function public.pos__cash_target() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select jsonb_build_object('shift_id', s.id, 'open', true, 'cashier', coalesce(st.name, ''),
                               'expected', pos_shift_expected(s.id))
       from pos_shifts s left join kk_staff st on st.user_id = s.cashier
      where s.closed_at is null order by s.id desc limit 1),
    (select jsonb_build_object('shift_id', s.id, 'open', false, 'cashier', coalesce(st.name, ''),
                               'expected', s.cash_counted + pos__cash_after(s.id), 'closed_at', s.closed_at)
       from pos_shifts s left join kk_staff st on st.user_id = s.cashier
      where s.id = (select max(p.id) from pos_shifts p where exists (select 1 from kk_staff k where k.user_id = p.cashier))
        and s.closed_at is not null and s.handover = false))
$$;
revoke execute on function public.pos__cash_target() from public, anon, authenticated;

create or replace function public.pos_report(p_day date default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  d date := coalesce(p_day, (now() at time zone 'Asia/Makassar')::date);
  v_from timestamptz; v_to timestamptz;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  v_from := d::timestamp at time zone 'Asia/Makassar';
  v_to := (d + 1)::timestamp at time zone 'Asia/Makassar';
  return pos__sales(v_from, v_to) || jsonb_build_object(
    'day', d,
    'voids', coalesce((
      select jsonb_agg(jsonb_build_object('no', n.no, 'total', n.total, 'reason', q.reason,
                         'by', coalesce(rq.name, ''), 'approved_by', coalesce(ap.name, '')) order by n.no)
        from pos_notas n
        join pos_void_requests q on q.nota_id = n.id and q.approved
        left join kk_staff rq on rq.user_id = q.requested_by
        left join kk_staff ap on ap.user_id = q.decided_by
       where n.status = 'batal' and n.client_at >= v_from and n.client_at < v_to), '[]'::jsonb),
    'pending_voids', (select count(*) from pos_void_requests where decided_at is null),
    'last_backup_at', (select max(at) from pos_audit where tbl = 'backup'),
    'target', pos__target(d),
    'weekday_targets', (select to_jsonb(s)->'weekday_targets' from pos_settings s where id = 1),
    -- prediksi omzet besok = rata-rata hari yang sama (Senin, Selasa, ...) 4 minggu terakhir yang ada penjualan
    'forecast', (select round(avg(x.omzet))::bigint from (
        select (client_at at time zone 'Asia/Makassar')::date as dd, sum(total) as omzet from pos_notas
         where status = 'lunas' and client_at >= v_to - interval '29 days' and client_at < v_to
           and extract(isodow from (client_at at time zone 'Asia/Makassar')) = extract(isodow from d + 1)
         group by 1) x),
    'db_mb', round(pg_database_size(current_database())::numeric / 1048576, 1),
    -- daftar belanja: bahan aktif yang habis < 4 hari lagi (pemakaian rata-rata 14 hari) atau di bawah batas menipis;
    -- saran beli = kemasan untuk 7 hari pemakaian dikurangi sisa
    'shopping', coalesce((select jsonb_agg(jsonb_build_object('name', b.name, 'unit', b.unit, 'level', round(b.lvl, 1),
        'per_day', round(b.per_day, 1), 'days_left', case when b.per_day > 0 then round(b.lvl / b.per_day, 1) end,
        'buy_unit', b.buy_unit, 'supplier', b.sup->>'supplier_name', 'supplier_wa', b.sup->>'supplier_wa', 'buy', greatest(1, ceil(greatest(b.per_day * 7 - b.lvl, b.min_qty - b.lvl, 0) / greatest(b.buy_qty, 1)))::int)
        order by case when b.per_day > 0 then b.lvl / b.per_day end nulls last, b.name)
      from (select i.name, i.unit, i.buy_unit, i.buy_qty, i.min_qty, pos__stock_level(i.id) as lvl, to_jsonb(i) as sup,
                   coalesce((select -sum(m.qty) / 14 from pos_stock_moves m where m.ingredient_id = i.id and m.kind = 'jual'
                              and m.at >= now() - interval '14 days'), 0) as per_day
              from pos_ingredients i where i.active
               and exists (select 1 from pos_stock_moves m where m.ingredient_id = i.id)) b
     where (b.per_day > 0 and b.lvl / b.per_day < 4) or (b.min_qty > 0 and b.lvl <= b.min_qty)), '[]'::jsonb),
    'day_note', (select note from pos_day_notes where day = d),
    -- uang seharusnya di laci melewati batas: ingatkan setor
    'drawer_over', (select case when s.drawer_limit is not null and (t->>'open')::boolean and (t->>'expected')::int > s.drawer_limit
                         then (t->>'expected')::int end from pos_settings s, pos__cash_target() t where s.id = 1),
    -- 7 hari sampai hari laporan vs 7 hari sebelumnya (nota lunas)
    'week', (select jsonb_build_object(
        'omzet', coalesce(sum(total) filter (where client_at >= v_to - interval '7 days'), 0),
        'notas', count(*) filter (where client_at >= v_to - interval '7 days'),
        'omzet_prev', coalesce(sum(total) filter (where client_at < v_to - interval '7 days'), 0),
        'notas_prev', count(*) filter (where client_at < v_to - interval '7 days'))
      from pos_notas where status = 'lunas' and client_at >= v_to - interval '14 days' and client_at < v_to),
    -- kasir dengan selisih kas kurang (minus) di 3 shift atau lebih dalam 30 hari terakhir
    'selisih_berulang', coalesce((select jsonb_agg(jsonb_build_object('cashier', x.name, 'shifts', x.n, 'total', x.total) order by x.n desc)
      from (select coalesce(st.name, '') as name, count(*) as n, sum(y.sel) as total
              from (select s.cashier, case when s.practice then null else coalesce(s.cash_counted, case when s.forced_at is not null then s.received_count end) end
                           - pos_shift_expected(s.id) as sel
                      from pos_shifts s where s.closed_at >= v_to - interval '30 days' and s.closed_at < v_to) y
              left join kk_staff st on st.user_id = y.cashier
             where y.sel < 0 group by coalesce(st.name, '') having count(*) >= 3) x), '[]'::jsonb),
    -- bahan menipis sekarang (aktif, batas menipis diisi, sisa <= batas)
    'low_stock', coalesce((select jsonb_agg(jsonb_build_object('name', i.name, 'unit', i.unit, 'level', pos__stock_level(i.id),
                     'min', i.min_qty) order by i.name)
                   from pos_ingredients i where i.active and i.min_qty > 0 and pos__stock_level(i.id) <= i.min_qty), '[]'::jsonb),
    -- nota latihan mode uji hari ini (tidak masuk angka mana pun)
    'test_notas', (select jsonb_build_object('count', count(*), 'total', coalesce(sum(total), 0))
                     from pos_notas where status = 'uji' and client_at >= v_from and client_at < v_to),
    'offline', jsonb_build_object(
      'count', (select count(*) from pos_notas where status = 'lunas' and offline
                   and client_at >= v_from and client_at < v_to),
      'mismatch', coalesce((select jsonb_agg(jsonb_build_object('no', no, 'total', total, 'server_total', server_total) order by no)
                              from pos_notas where status = 'lunas' and price_mismatch
                               and client_at >= v_from and client_at < v_to), '[]'::jsonb),
      'held', (select count(*) from pos_notas where status = 'lunas' and held
                  and client_at >= v_from and client_at < v_to),
      'inactive', coalesce((select jsonb_agg(jsonb_build_object('no', n.no, 'total', n.total,
                             'discount', case when n.discount_inactive then d.name end,
                             'method', case when n.method_inactive then m.name end) order by n.no)
                              from pos_notas n join pos_pay_methods m on m.id = n.method_id
                              left join pos_discounts d on d.id = n.discount_id
                             where n.status = 'lunas' and (n.discount_inactive or n.method_inactive)
                               and n.client_at >= v_from and n.client_at < v_to), '[]'::jsonb)),
    'shifts', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', s.id, 'practice', s.practice,
               'cashier', coalesce(st.name, ''), 'opened_at', s.opened_at, 'closed_at', s.closed_at,
               'cash_start', s.cash_start, 'expected', pos_shift_expected(s.id), 'counted', s.cash_counted,
               'received_count', s.received_count,
               -- tutup paksa: tanpa hitungan penutup, selisih = hitungan kasir penerima − seharusnya
               'selisih', case when s.practice then null else coalesce(s.cash_counted, case when s.forced_at is not null then s.received_count end) end
                          - pos_shift_expected(s.id),
               'selisih_terima', s.received_count - s.cash_counted,
               'forced', s.forced_at is not null, 'forced_at', s.forced_at, 'forced_reason', s.forced_reason,
               'forced_by', (select name from kk_staff where user_id = s.forced_by),
               -- ambil/tambah kas pemilik selama shift (masuk hitungan seharusnya) dan setelah tutup toko
               'ambil', coalesce((select sum(amount) from pos_cash_moves c where c.shift_id = s.id and c.kind = 'ambil' and not c.after_close and c.status <> 'ditolak'), 0),
               'tambah', coalesce((select sum(amount) from pos_cash_moves c where c.shift_id = s.id and c.kind = 'tambah' and not c.after_close), 0),
               'ambil_setelah_tutup', coalesce((select sum(amount) from pos_cash_moves c where c.shift_id = s.id and c.kind = 'ambil' and c.after_close and c.status <> 'ditolak'), 0),
               'tambah_setelah_tutup', coalesce((select sum(amount) from pos_cash_moves c where c.shift_id = s.id and c.kind = 'tambah' and c.after_close), 0),
               'start_mismatch', s.received_from is null and exists (
                  select 1 from pos_shifts p where p.id = (
                    -- tutup toko sebelumnya oleh staf yang masih terdaftar (shift user uji yang sudah dihapus diabaikan)
                    select max(p2.id) from pos_shifts p2 where p2.id < s.id and p2.handover = false
                       and exists (select 1 from kk_staff k where k.user_id = p2.cashier))
                   -- modal yang diharapkan = hitungan tutup toko − ambil + tambah kas setelah tutup
                   and s.cash_start <> p.cash_counted + pos__cash_after(p.id))) order by s.opened_at, s.id)
        from pos_shifts s left join kk_staff st on st.user_id = s.cashier
       where s.opened_at >= v_from and s.opened_at < v_to), '[]'::jsonb),
    'cash', (select jsonb_build_object(
               'ambil_total', coalesce(sum(amount) filter (where kind = 'ambil' and status <> 'ditolak'), 0),
               'pengeluaran_kasir', coalesce(sum(amount) filter (where by_cashier and status <> 'ditolak'), 0),
               'pengeluaran_ditolak', count(*) filter (where status = 'ditolak'),
               'tambah_total', coalesce(sum(amount) filter (where kind = 'tambah'), 0),
               'count', count(*), 'moves', pos__cash_moves(v_from, v_to, 1000))
               from pos_cash_moves where at >= v_from and at < v_to),
    'codes', (select jsonb_build_object(
                'issued', count(*),
                'claimed', count(*) filter (where r.claimed_by is not null),
                'expired_unclaimed', count(*) filter (where r.claimed_by is null and r.expires_at < now()))
                from kk_receipts r join pos_notas n on n.id = r.pos_nota_id
               where n.status = 'lunas' and n.client_at >= v_from and n.client_at < v_to),
    -- Klaim dicurigai: member yang dalam 7 hari sudah mengklaim >= 3 nota dari kasir yang sama
    -- (berapa pun cepatnya). Klaim cepat saja (QR dipindai di kasir) wajar, tidak ditandai sendiri;
    -- alasan menyebut jumlahnya dan berapa yang diklaim kurang dari 60 detik setelah nota.
    'suspicious', coalesce((
      select jsonb_agg(jsonb_build_object('no', x.nota, 'reason',
               'Member ini sudah mengklaim ' || x.n || ' nota dari kasir yang sama dalam 7 hari'
               || case when x.cepat > 0 then ' (' || x.cepat || ' di antaranya kurang dari 60 detik setelah nota)'
                       else ' (tidak ada yang kurang dari 60 detik setelah nota)' end)
             order by x.nota)
        from (select r.nota, c.n, c.cepat
                from kk_receipts r join pos_notas n on n.id = r.pos_nota_id
                cross join lateral (
                  select count(*) as n,
                         count(*) filter (where r2.claimed_at - coalesce(n2.received_at, r2.created_at) < interval '60 seconds') as cepat
                    from kk_receipts r2 left join pos_notas n2 on n2.id = r2.pos_nota_id
                   where r2.claimed_by = r.claimed_by and r2.created_by = r.created_by
                     and r2.claimed_at <= r.claimed_at and r2.claimed_at > r.claimed_at - interval '7 days') c
               where n.status = 'lunas' and n.client_at >= v_from and n.client_at < v_to
                 and r.claimed_by is not null and c.n >= 3) x), '[]'::jsonb),
    'storage_mb', (select round(sum((metadata->>'size')::numeric) / 1048576, 2)
                     from storage.objects where bucket_id = 'bukti'),
    -- hitung stok hari ini: jumlah hitungan, nilai rupiah selisih, 5 selisih terbesar
    'stock', pos__stock_summary(v_from, v_to)
  );
end $$;

create or replace function public.pos__work_hours(p_user uuid, p_from timestamptz, p_to timestamptz) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(round(sum(extract(epoch from (p.at - m.at)) / 3600)::numeric, 2), 0)
    from pos_attendance m
    join lateral (select x.at from pos_attendance x where x.user_id = m.user_id and x.at > m.at
                   order by x.at limit 1) p on true
   where m.user_id = p_user and m.kind = 'masuk' and m.at >= p_from and m.at < p_to
     and exists (select 1 from pos_attendance y where y.user_id = m.user_id and y.at = p.at and y.kind = 'pulang')
     and p.at - m.at <= interval '16 hours'
$$;
revoke execute on function public.pos__work_hours(uuid, timestamptz, timestamptz) from public, anon, authenticated;

create or replace function public.pos__workdays(p_user uuid, p_from date, p_to date)
returns table(day date, sched_min int, worked_min int, in_min int, late boolean)
language sql stable security definer set search_path = public as $$
  with d as (select g::date as day from generate_series(p_from, p_to, interval '1 day') g),
  s as (select sc.day, sc.off,
               (sc.day + sc.start_time)::timestamp at time zone 'Asia/Makassar' as s0,
               (sc.day + sc.end_time + case when sc.end_time <= sc.start_time then interval '1 day' else interval '0' end)::timestamp
                 at time zone 'Asia/Makassar' as s1
          from pos_schedule sc where sc.user_id = p_user and sc.day between p_from and p_to),
  w as (select (m.at at time zone 'Asia/Makassar')::date as day, m.at as a0, p.at as a1
          from pos_attendance m
          join lateral (select x.at, x.kind from pos_attendance x where x.user_id = m.user_id and x.at > m.at order by x.at, x.id limit 1) p on true
         where m.user_id = p_user and m.kind = 'masuk' and p.kind = 'pulang' and p.at - m.at <= interval '16 hours'
           and m.at >= (p_from::timestamp at time zone 'Asia/Makassar') and m.at < ((p_to + 1)::timestamp at time zone 'Asia/Makassar'))
  select d.day,
    coalesce((select round(extract(epoch from s.s1 - s.s0) / 60)::int from s where s.day = d.day and not s.off), 0),
    coalesce((select round(sum(extract(epoch from w.a1 - w.a0)) / 60)::int from w where w.day = d.day), 0),
    coalesce((select round(sum(greatest(0, extract(epoch from least(w.a1, s.s1) - greatest(w.a0, s.s0)))) / 60)::int
                from w join s on s.day = w.day and not s.off where w.day = d.day), 0),
    coalesce((select min(w.a0) > min(s.s0) + make_interval(mins => (select telat_menit from pos_settings where id = 1))
                from w join s on s.day = w.day and not s.off where w.day = d.day), false)
    from d
$$;
revoke execute on function public.pos__workdays(uuid, date, date) from public, anon, authenticated;

create or replace function public.pos_absen_pulang_cepat(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_tol int := (select telat_menit from pos_settings where id = 1);
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 62 then raise exception 'Rentang tanggal maksimal 62 hari'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('user_id', x.user_id, 'name', coalesce(k.name, ''), 'day', x.day,
      'menit', round(extract(epoch from x.s1 - x.a1) / 60)::int) order by x.day, k.name)
    from (select sc.user_id, sc.day,
                 (sc.day + sc.end_time + case when sc.end_time <= sc.start_time then interval '1 day' else interval '0' end)::timestamp
                   at time zone 'Asia/Makassar' as s1,
                 (select max(p.at) from pos_attendance m
                    join lateral (select y.at, y.kind from pos_attendance y where y.user_id = m.user_id and y.at > m.at order by y.at, y.id limit 1) p on true
                   where m.user_id = sc.user_id and m.kind = 'masuk' and p.kind = 'pulang' and p.at - m.at <= interval '16 hours'
                     and (m.at at time zone 'Asia/Makassar')::date = sc.day) as a1
            from pos_schedule sc where not sc.off and sc.day between p_from and p_to) x
    left join kk_staff k on k.user_id = x.user_id
   where x.a1 is not null and x.a1 < x.s1 - make_interval(mins => v_tol)), '[]'::jsonb);
end $$;
revoke execute on function public.pos_absen_pulang_cepat(date, date) from public, anon;
grant execute on function public.pos_absen_pulang_cepat(date, date) to authenticated;
commit;
