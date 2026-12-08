-- Batalkan kolam/ultah.sql: kembali ke hadiah ulang tahun Tahap 16 (kasir/setup.sql) dan kk_pull_bonus/kk_program_set dari kolam/sambutan.sql.
-- Tanggal lahir, hadiah, dan voucher yang sudah diterima member tidak dihapus.
drop function if exists public.kk_ultah_set(int, int, int);
drop function if exists public.kk_ultah_minggu();
drop function if exists public.kk_ultah_hadiah_set(text);

create or replace function public.kk_ultah() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m kk_members; v_today date := (now() at time zone 'Asia/Makassar')::date; v_mulai date; v_bonus int := kk__prog('ultah_tarikan', 0);
begin
  select * into m from kk_members where user_id = auth.uid();
  if not found then raise exception 'Bukan member'; end if;
  if m.birthday is not null then v_mulai := kk__ultah_mulai(m.birthday, v_today); end if;
  return jsonb_build_object('birthday', m.birthday, 'bonus', v_bonus,
    'can_claim', v_bonus > 0 and m.birthday is not null and v_today between v_mulai and v_mulai + 6
                 and coalesce(m.ultah_year, 0) <> extract(year from v_today) and m.trx > 0
                 and m.created_at < now() - interval '30 days',
    'claimed_this_year', coalesce(m.ultah_year, 0) = extract(year from v_today));
end $$;

create or replace function public.kk_ultah_set(p_birthday date) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_birthday is null or p_birthday < date '1930-01-01' or p_birthday > (now() - interval '5 years')::date then
    raise exception 'Tanggal lahir tidak valid';
  end if;
  update kk_members set birthday = p_birthday where user_id = auth.uid() and birthday is null;
  if not found then raise exception 'Tanggal lahir sudah diisi. Minta ubah lewat WhatsApp toko.'; end if;
end $$;

create or replace function public.kk_ultah_claim() returns integer
language plpgsql security definer set search_path = public as $$
declare m kk_members; v_today date := (now() at time zone 'Asia/Makassar')::date; v_mulai date; v_bonus int := kk__prog('ultah_tarikan', 0);
begin
  select * into m from kk_members where user_id = auth.uid() for update;
  if not found then raise exception 'Bukan member'; end if;
  if v_bonus <= 0 then raise exception 'Hadiah ulang tahun belum aktif'; end if;
  if m.birthday is null then raise exception 'Isi tanggal lahir dulu'; end if;
  v_mulai := kk__ultah_mulai(m.birthday, v_today);
  if v_today not between v_mulai and v_mulai + 6 then raise exception 'Hadiah bisa diambil 7 hari sejak hari ulang tahunmu'; end if;
  if coalesce(m.ultah_year, 0) = extract(year from v_today) then raise exception 'Hadiah tahun ini sudah diambil'; end if;
  if m.trx < 1 or m.created_at > now() - interval '30 days' then
    raise exception 'Hadiah untuk member yang sudah belanja dan terdaftar minimal 30 hari';
  end if;
  update kk_members set bonus_pulls = bonus_pulls + v_bonus, ultah_year = extract(year from v_today)
   where user_id = m.user_id;
  return v_bonus;
end $$;

create or replace function public.kk_pull_bonus() returns jsonb
language plpgsql security definer set search_path = public as $$
declare m kk_members; res jsonb; v_label text;
begin
  select * into m from kk_members where user_id = auth.uid() for update;
  if not found then raise exception 'Masuk sebagai member dulu'; end if;
  if m.bonus_pulls < 1 then raise exception 'Tidak ada tarikan bonus'; end if;
  v_label := case when m.sambutan_sisa > 0 then 'SAMBUTAN' when m.perk_sisa > 0 then 'PERK-TARIKAN' else 'BONUS-POSTING' end;
  update kk_members set bonus_pulls = bonus_pulls - 1,
         sambutan_sisa = sambutan_sisa - (v_label = 'SAMBUTAN')::int, perk_sisa = perk_sisa - (v_label = 'PERK-TARIKAN')::int
   where user_id = m.user_id;
  res := kk__pulls(m.user_id, 1, v_label);
  return jsonb_build_object('status', 'ok', 'pulls', 1, 'cards', res->'cards', 'secret', (res->>'secret')::boolean);
end $$;

create or replace function public.kk_program_set(p_key text, p_value int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_key not in ('sambutan_poin','sambutan_tarikan','sambutan_kartu','sambutan_sampai') then raise exception 'Angka ini tidak diatur di sini'; end if;
  if p_value is null or p_value < 0 or (p_key in ('sambutan_poin','sambutan_tarikan') and p_value > 100) or (p_key = 'sambutan_kartu' and p_value > 1)
     then raise exception 'Angka tidak wajar'; end if;
  if p_key = 'sambutan_sampai' and p_value <> 0 and to_date(p_value::text, 'YYYYMMDD') is null then raise exception 'Tanggal tidak sah'; end if;
  update kk_program set value = p_value where key = p_key;
end $$;

drop function if exists public.kk__ultah_hari(date, date);
delete from public.kk_program where key = 'ultah_voucher';
grant execute on function public.kk_ultah(), public.kk_ultah_set(date), public.kk_ultah_claim(), public.kk_pull_bonus(), public.kk_program_set(text, int) to authenticated;
-- kolom kk_members.birthday_tahun & ultah_sisa dibiarkan
