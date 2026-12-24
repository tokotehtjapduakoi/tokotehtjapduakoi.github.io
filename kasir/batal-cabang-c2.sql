-- Batal C2: kembali ke satu laci untuk seluruh toko. Hanya aman selama belum ada cabang kedua yang berjualan
-- (nomor nota cabang lain dan kolom cabang_id ikut hilang). Fungsi shift kembali ke versi Tahap 39.
do $tambal$
declare d text; b text;
begin
  d := pg_get_functiondef('public.pos_checkout(jsonb)'::regprocedure);
  b := regexp_replace(d,
    'insert into pos_counters\(day, cabang_id, seq\) values \(v_day, pos__cabang_shift\(v_shift\), 1\)\s+on conflict \(day, cabang_id\) do update set seq = pos_counters\.seq \+ 1\s+returning seq into v_seq;\s+v_no := pos__awalan_nota\(v_shift\) \|\|',
    'insert into pos_counters(day, seq) values (v_day, 1)
    on conflict (day) do update set seq = pos_counters.seq + 1
    returning seq into v_seq;
    v_no := ''K'' ||');
  if b = d then raise exception 'Batal C2: pola pos_checkout tidak ditemukan'; end if;
  execute b;
  execute replace(pg_get_functiondef('public.pos_me(text)'::regprocedure), ' and cabang_id = pos__cabang_hp(p_device)', '');
  for d in select pg_get_functiondef(p.oid) from pg_proc p
            where p.pronamespace = 'public'::regnamespace and p.proname in ('kk_add_receipt', 'kk_add_receipts', 'kk_use_voucher')
  loop execute replace(d, 'pos__pola_nota()', '''^K[0-9]{6}-[0-9]+$'''); end loop;
end $tambal$;

create or replace function public.pos_shift_open(p_device text, p_cash_start integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if pos__pemilik_tanpa_mfa() then raise exception 'Akun pemilik: verifikasi 2 langkah dulu untuk buka toko'; end if;
  if not pos_device_ok(p_device) then raise exception 'Perangkat belum disetujui pemilik'; end if;
  if p_cash_start is null or p_cash_start < 0 then raise exception 'Modal awal tidak valid'; end if;
  if (select (to_jsonb(s)->>'closed_until')::date from pos_settings s where id = 1) >= (now() at time zone 'Asia/Makassar')::date then
    raise exception 'Toko sedang libur (diatur pemilik), tidak bisa buka toko';
  end if;
  perform pos__auto_close();
  perform pg_advisory_xact_lock(hashtextextended('pos_shift', 0));
  if exists (select 1 from pos_shifts where closed_at is null) then
    raise exception 'Masih ada shift terbuka';
  end if;
  if exists (select 1 from pos_shifts where closed_at is not null and coalesce(handover, false) and received_at is null) then
    raise exception 'Ada serah terima kas yang menunggu, terima dulu';
  end if;
  insert into pos_shifts(cashier, device, cash_start) values (auth.uid(), p_device, p_cash_start)
  returning id into v_id;
  return pos__shift_out(v_id);
end $$;

create or replace function public.pos_shift_receive(p_device text, p_count integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_old pos_shifts; v_id bigint;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if pos__pemilik_tanpa_mfa() then raise exception 'Akun pemilik: verifikasi 2 langkah dulu untuk menerima serah terima'; end if;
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
  return jsonb_build_object('shift', pos__shift_out(v_id), 'forced', v_old.forced_at is not null,
    'cocok', p_count = coalesce(v_old.cash_counted, pos_shift_expected(v_old.id))); -- angka selisih hanya di laporan pemilik
end $$;


drop trigger if exists pos_shifts_cabang on public.pos_shifts;
drop trigger if exists pos_notas_cabang on public.pos_notas;
drop function if exists public.pos__shift_cabang();
drop function if exists public.pos__nota_cabang();
drop function if exists public.pos__awalan_nota(bigint);
drop function if exists public.pos__cabang_shift(bigint);
drop function if exists public.pos__pola_nota();
drop function if exists public.pos__cabang_hp(text);
drop index if exists public.pos_shifts_satu_laci;
create unique index pos_shifts_satu_laci on public.pos_shifts ((true))
  where (closed_at is null) or (coalesce(handover, false) and received_at is null);
drop index if exists public.pos_notas_cabang;
delete from public.pos_counters where cabang_id <> 1;
alter table public.pos_counters drop constraint if exists pos_counters_pkey;
alter table public.pos_counters drop column if exists cabang_id;
alter table public.pos_counters add constraint pos_counters_pkey primary key (day);
alter table public.pos_notas drop column if exists cabang_id;
alter table public.pos_shifts drop column if exists cabang_id;
