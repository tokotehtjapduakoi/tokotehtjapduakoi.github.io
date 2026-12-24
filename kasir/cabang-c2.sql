-- =====================================================================
-- Banyak cabang C2 (24 Des 2026): shift, laci, dan nomor nota per cabang.
-- Kontrak: RANCANGAN/koi/banyak-cabang/KONTRAK.md · tiket 02. Batal: kasir/batal-cabang-c2.sql
-- Selama hanya ada satu cabang, tidak ada yang berubah: semua baris lama cabang 1, nomor nota tetap K…
--  * pos_shifts.cabang_id diisi pemicu dari HP (pos_devices.cabang_id); satu laci terbuka PER CABANG.
--  * pos_notas.cabang_id diisi pemicu dari shift, sebelum baris nota ditulis (isian pos_checkout tidak berubah).
--  * Nomor nota berurutan per cabang, awalan = kode cabang (cabang 1 = K).
--  * Penjaga nomor nota POS di Kolam Koi ikut mengenali awalan semua cabang.
-- Dipasang setelah semua berkas lain (fungsi lama ditambal di tempat, bukan ditulis ulang).
-- =====================================================================
alter table public.pos_shifts add column if not exists cabang_id int not null default 1 references public.pos_cabang(id);
alter table public.pos_notas add column if not exists cabang_id int not null default 1 references public.pos_cabang(id);
-- pos_counters (cabang 1) TIDAK diubah: kalau setup.sql dipasang ulang, pos_checkout lama tetap jalan
-- (nomor cabang lain sementara ikut K…, tidak pernah macet). Cabang lain punya penghitung sendiri.
create table if not exists public.pos_counters_cabang (
  day date not null, cabang_id int not null references public.pos_cabang(id), seq int not null,
  primary key (day, cabang_id)
);
alter table public.pos_counters_cabang enable row level security;
revoke all on public.pos_counters_cabang from public, anon, authenticated;
grant all on public.pos_counters_cabang to service_role;
drop index if exists public.pos_shifts_satu_laci;
create unique index pos_shifts_satu_laci on public.pos_shifts (cabang_id)
  where (closed_at is null) or (coalesce(handover, false) and received_at is null);
create index if not exists pos_notas_cabang on public.pos_notas (cabang_id, client_at);

create or replace function public.pos__cabang_hp(p_device text) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select cabang_id from pos_devices where id = p_device), 1)
$$;
revoke execute on function public.pos__cabang_hp(text) from public, anon, authenticated;

create or replace function public.pos__shift_cabang() returns trigger
language plpgsql security definer set search_path = public as $$
begin new.cabang_id := pos__cabang_hp(new.device); return new; end $$;
revoke execute on function public.pos__shift_cabang() from public, anon, authenticated;
drop trigger if exists pos_shifts_cabang on public.pos_shifts;
create trigger pos_shifts_cabang before insert on public.pos_shifts for each row execute function public.pos__shift_cabang();

create or replace function public.pos__nota_cabang() returns trigger
language plpgsql security definer set search_path = public as $$
begin new.cabang_id := coalesce((select cabang_id from pos_shifts where id = new.shift_id), 1); return new; end $$;
revoke execute on function public.pos__nota_cabang() from public, anon, authenticated;
drop trigger if exists pos_notas_cabang on public.pos_notas;
create trigger pos_notas_cabang before insert on public.pos_notas for each row execute function public.pos__nota_cabang();

create or replace function public.pos__nota_seq(p_day date, p_shift bigint) returns int
language plpgsql security definer set search_path = public as $$
declare v_cab int := pos__cabang_shift(p_shift); v int;
begin
  if v_cab = 1 then
    insert into pos_counters(day, seq) values (p_day, 1)
    on conflict (day) do update set seq = pos_counters.seq + 1 returning seq into v;
  else
    insert into pos_counters_cabang(day, cabang_id, seq) values (p_day, v_cab, 1)
    on conflict (day, cabang_id) do update set seq = pos_counters_cabang.seq + 1 returning seq into v;
  end if;
  return v;
end $$;
revoke execute on function public.pos__nota_seq(date, bigint) from public, anon, authenticated;

-- awalan nomor nota = kode cabang shift
create or replace function public.pos__awalan_nota(p_shift bigint) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select c.kode from pos_shifts s join pos_cabang c on c.id = s.cabang_id where s.id = p_shift), 'K')
$$;
revoke execute on function public.pos__awalan_nota(bigint) from public, anon, authenticated;

create or replace function public.pos__cabang_shift(p_shift bigint) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select cabang_id from pos_shifts where id = p_shift), 1)
$$;
revoke execute on function public.pos__cabang_shift(bigint) from public, anon, authenticated;

-- pola nomor nota POS semua cabang (aktif maupun tidak), untuk penjaga di Kolam Koi
create or replace function public.pos__pola_nota() returns text
language sql stable security definer set search_path = public as $$
  select '^(' || coalesce((select string_agg(kode, '|' order by id) from pos_cabang), 'K') || ')[0-9]{6}-[0-9]+$'
$$;
revoke execute on function public.pos__pola_nota() from public, anon, authenticated;

create or replace function public.pos_shift_open(p_device text, p_cash_start integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id bigint; v_cab int;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if pos__pemilik_tanpa_mfa() then raise exception 'Akun pemilik: verifikasi 2 langkah dulu untuk buka toko'; end if;
  if not pos_device_ok(p_device) then raise exception 'Perangkat belum disetujui pemilik'; end if;
  v_cab := pos__cabang_saya(p_device);  -- cabang aktif & kru terdaftar di cabang itu
  if p_cash_start is null or p_cash_start < 0 then raise exception 'Modal awal tidak valid'; end if;
  if (select (to_jsonb(s)->>'closed_until')::date from pos_settings s where id = 1) >= (now() at time zone 'Asia/Makassar')::date then
    raise exception 'Toko sedang libur (diatur pemilik), tidak bisa buka toko';
  end if;
  perform pos__auto_close();
  perform pg_advisory_xact_lock(hashtextextended('pos_shift', 0));
  if exists (select 1 from pos_shifts where closed_at is null and cabang_id = v_cab) then
    raise exception 'Masih ada shift terbuka';
  end if;
  if exists (select 1 from pos_shifts where closed_at is not null and coalesce(handover, false) and received_at is null
                and cabang_id = v_cab) then
    raise exception 'Ada serah terima kas yang menunggu, terima dulu';
  end if;
  insert into pos_shifts(cashier, device, cash_start) values (auth.uid(), p_device, p_cash_start)
  returning id into v_id;
  return pos__shift_out(v_id);
end $$;

create or replace function public.pos_shift_receive(p_device text, p_count integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_old pos_shifts; v_id bigint; v_cab int;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if pos__pemilik_tanpa_mfa() then raise exception 'Akun pemilik: verifikasi 2 langkah dulu untuk menerima serah terima'; end if;
  if not pos_device_ok(p_device) then raise exception 'Perangkat belum disetujui pemilik'; end if;
  v_cab := pos__cabang_saya(p_device);
  if p_count is null or p_count < 0 then raise exception 'Hitungan uang tidak valid'; end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_shift', 0));
  select * into v_old from pos_shifts where closed_at is not null and coalesce(handover, false)
     and received_at is null and cabang_id = v_cab order by id desc limit 1 for update;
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

-- Tambal di tempat: pos_checkout (nomor nota per cabang), pos_me (laci menunggu di cabang HP ini),
-- penjaga nomor nota POS di Kolam Koi. Gagal keras kalau teks yang dicari tidak ada (versi fungsi berubah).
do $tambal$
declare d text; b text;
begin
  d := pg_get_functiondef('public.pos_checkout(jsonb)'::regprocedure);
  b := regexp_replace(d,
    'insert into pos_counters\(day, seq\) values \(v_day, 1\)\s+on conflict \(day\) do update set seq = pos_counters\.seq \+ 1\s+returning seq into v_seq;\s+v_no := ''K'' \|\|',
    'v_seq := pos__nota_seq(v_day, v_shift);
    v_no := pos__awalan_nota(v_shift) ||');
  if b = d then raise exception 'C2: pola nomor nota di pos_checkout tidak ditemukan'; end if;
  execute b;

  d := pg_get_functiondef('public.pos_me(text)'::regprocedure);
  b := regexp_replace(d,
    'select \* into v_wait from pos_shifts where closed_at is not null and coalesce\(handover, false\)',
    'select * into v_wait from pos_shifts where closed_at is not null and coalesce(handover, false) and cabang_id = pos__cabang_hp(p_device)');
  if b = d then raise exception 'C2: pola laci menunggu di pos_me tidak ditemukan'; end if;
  execute b;

  for d in select pg_get_functiondef(p.oid) from pg_proc p
            where p.pronamespace = 'public'::regnamespace and p.proname in ('kk_add_receipt', 'kk_add_receipts', 'kk_use_voucher')
  loop
    b := replace(d, '''^K[0-9]{6}-[0-9]+$''', 'pos__pola_nota()');
    if b = d then raise exception 'C2: pola nomor nota POS di Kolam Koi tidak ditemukan'; end if;
    execute b;
  end loop;
end $tambal$;
