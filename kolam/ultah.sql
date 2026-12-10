-- =====================================================================
-- KOLAM KOI: HADIAH ULANG TAHUN v2 (9 Des 2026, menunggu oke pemilik)
-- Memperluas Tahap 16 (kasir/setup.sql). Jalankan SETELAH kasir/setup.sql dan kolam/sambutan.sql. Aman diulang.
-- Batal: kolam/batal-ultah.sql (kembali ke perilaku Tahap 16 + sambutan).
-- PENTING: jalankan ulang file ini setiap kali kasir/setup.sql atau kolam/sambutan.sql dijalankan ulang
-- (keduanya menimpa kk_ultah*, kk_pull_bonus, kk_program_set).
--
-- Yang berubah:
--  * Tanggal lahir cukup tanggal + bulan; tahun opsional (privasi). Tetap hanya bisa diisi SEKALI (ubah lewat pemilik).
--  * Hadiah terbuka H-7 sampai H+6 (14 hari), sekali per ulang tahun; ulang tahun awal Januari ikut terbuka akhir Desember.
--  * Hadiah (keputusan pemilik 9 Des): voucher "Teh Tarik Tjap Dua Koi SIZE M gratis" di Hadiahku, dipakai di Kasir lewat kode TK-.
--    Nama hadiah bisa diganti pemilik di Admin (kk_settings.ultah_hadiah); ultah_tarikan (tarikan gacha) tetap ada, bawaan 0.
--  * Syarat anti curang tetap: sudah pernah belanja + akun minimal 30 hari.
--  * Tarikan ulang tahun tercatat terpisah di kk_pulls (nota 'ULTAH').
--  * Pemilik: daftar "ulang tahun minggu ini" + teks WhatsApp siap kirim (dikirim manual, tidak otomatis).
-- =====================================================================

alter table public.kk_members add column if not exists birthday_tahun boolean not null default true;
alter table public.kk_members add column if not exists ultah_sisa integer not null default 0;
insert into public.kk_program(key, value, note) values
  ('ultah_voucher', 1, 'Hadiah ulang tahun: 1 = voucher (nama di kk_settings.ultah_hadiah) masuk Hadiahku, 0 = tidak')
on conflict (key) do nothing;
alter table public.kk_settings add column if not exists ultah_hadiah text not null default 'Teh Tarik Tjap Dua Koi SIZE M gratis';

-- Hari ulang tahun yang sedang/akan datang: tahun ini, atau tahun depan bila jendela tahun ini sudah lewat.
create or replace function public.kk__ultah_hari(p_birthday date, p_today date) returns date
language sql immutable set search_path = public as $$
  -- akhir Desember yang baru lewat (hari ini awal Januari) dihitung ulang tahun tahun lalu
  select case when kk__ultah_mulai(p_birthday, (p_today - interval '1 year')::date) + 6 >= p_today
                then kk__ultah_mulai(p_birthday, (p_today - interval '1 year')::date)
              when kk__ultah_mulai(p_birthday, p_today) + 6 >= p_today then kk__ultah_mulai(p_birthday, p_today)
              else kk__ultah_mulai(p_birthday, (p_today + interval '1 year')::date) end
$$;
revoke execute on function public.kk__ultah_hari(date, date) from public, anon, authenticated;

create or replace function public.kk_ultah() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m kk_members; v_today date := (now() at time zone 'Asia/Makassar')::date; v_hari date;
        v_bonus int := kk__prog('ultah_tarikan', 0); v_up int := kk__prog('ultah_voucher', 0);
begin
  select * into m from kk_members where user_id = auth.uid();
  if not found then raise exception 'Bukan member'; end if;
  if m.birthday is not null then v_hari := kk__ultah_hari(m.birthday, v_today); end if;
  return jsonb_build_object('birthday', m.birthday, 'bulan', extract(month from m.birthday), 'tanggal', extract(day from m.birthday),
    'ada_tahun', m.birthday_tahun, 'bonus', v_bonus,
    'voucher', case when v_up > 0 then (select ultah_hadiah from kk_settings where id = 1) end, 'hari', v_hari, 'mulai', v_hari - 7, 'sampai', v_hari + 6,
    'syarat', m.trx > 0 and m.created_at < now() - interval '30 days',
    'can_claim', (v_bonus > 0 or v_up > 0) and v_hari is not null and v_today between v_hari - 7 and v_hari + 6
                 and coalesce(m.ultah_year, 0) <> extract(year from v_hari) and m.trx > 0
                 and m.created_at < now() - interval '30 days',
    'claimed_this_year', v_hari is not null and coalesce(m.ultah_year, 0) = extract(year from v_hari));
end $$;

-- Isi tanggal lahir: tanggal + bulan, tahun opsional. Sekali saja.
create or replace function public.kk_ultah_set(p_tanggal int, p_bulan int, p_tahun int default null) returns void
language plpgsql security definer set search_path = public as $$
declare v date;
begin
  if p_tahun is not null and (p_tahun < 1930 or p_tahun > extract(year from now())::int - 5) then raise exception 'Tahun lahir tidak valid'; end if;
  begin v := make_date(coalesce(p_tahun, 2000), p_bulan, p_tanggal);  -- 2000 = tahun kabisat, 29 Feb tetap sah
  exception when others then raise exception 'Tanggal lahir tidak valid'; end;
  update kk_members set birthday = v, birthday_tahun = p_tahun is not null where user_id = auth.uid() and birthday is null;
  if not found then raise exception 'Tanggal lahir sudah diisi. Minta ubah lewat WhatsApp toko.'; end if;
end $$;

-- Versi lama (tanggal lengkap) tetap jalan untuk HP yang masih memakai halaman lama.
create or replace function public.kk_ultah_set(p_birthday date) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_birthday is null or p_birthday < date '1930-01-01' or p_birthday > (now() - interval '5 years')::date then
    raise exception 'Tanggal lahir tidak valid';
  end if;
  perform kk_ultah_set(extract(day from p_birthday)::int, extract(month from p_birthday)::int, extract(year from p_birthday)::int);
end $$;

-- Ambil hadiah: mengembalikan jumlah tarikan (voucher hadiah, bila menyala, masuk Hadiahku).
create or replace function public.kk_ultah_claim() returns integer
language plpgsql security definer set search_path = public as $$
declare m kk_members; v_today date := (now() at time zone 'Asia/Makassar')::date; v_hari date;
        v_bonus int := greatest(kk__prog('ultah_tarikan', 0), 0); v_up int := kk__prog('ultah_voucher', 0);
begin
  select * into m from kk_members where user_id = auth.uid() for update;
  if not found then raise exception 'Bukan member'; end if;
  if v_bonus <= 0 and v_up <= 0 then raise exception 'Hadiah ulang tahun belum aktif'; end if;
  if m.birthday is null then raise exception 'Isi tanggal lahir dulu'; end if;
  v_hari := kk__ultah_hari(m.birthday, v_today);
  if v_today not between v_hari - 7 and v_hari + 6 then raise exception 'Hadiah bisa diambil mulai 7 hari sebelum ulang tahunmu'; end if;
  if coalesce(m.ultah_year, 0) = extract(year from v_hari) then raise exception 'Hadiah tahun ini sudah diambil'; end if;
  if m.trx < 1 or m.created_at > now() - interval '30 days' then
    raise exception 'Hadiah untuk member yang sudah belanja dan terdaftar minimal 30 hari';
  end if;
  update kk_members set bonus_pulls = bonus_pulls + v_bonus, ultah_sisa = ultah_sisa + v_bonus, ultah_year = extract(year from v_hari)
   where user_id = m.user_id;
  if v_up > 0 then
    perform kk__give_bonus(m.user_id, coalesce((select ultah_hadiah from kk_settings where id = 1), 'Hadiah') || ' · ulang tahun');
  end if;
  return v_bonus;
end $$;

-- Tarikan bonus: label nota mengikuti asal (sambutan, perk, ulang tahun, lalu bonus posting). Peluang tetap dari kk__pulls.
create or replace function public.kk_pull_bonus() returns jsonb
language plpgsql security definer set search_path = public as $$
declare m kk_members; res jsonb; v_label text;
begin
  select * into m from kk_members where user_id = auth.uid() for update;
  if not found then raise exception 'Masuk sebagai member dulu'; end if;
  if m.bonus_pulls < 1 then raise exception 'Tidak ada tarikan bonus'; end if;
  v_label := case when m.sambutan_sisa > 0 then 'SAMBUTAN' when m.perk_sisa > 0 then 'PERK-TARIKAN'
                  when m.ultah_sisa > 0 then 'ULTAH' else 'BONUS-POSTING' end;
  update kk_members set bonus_pulls = bonus_pulls - 1,
         sambutan_sisa = sambutan_sisa - (v_label = 'SAMBUTAN')::int, perk_sisa = perk_sisa - (v_label = 'PERK-TARIKAN')::int,
         ultah_sisa = ultah_sisa - (v_label = 'ULTAH')::int
   where user_id = m.user_id;
  res := kk__pulls(m.user_id, 1, v_label);
  return jsonb_build_object('status', 'ok', 'pulls', 1, 'cards', res->'cards', 'secret', (res->>'secret')::boolean);
end $$;

-- Pemilik + 2 langkah: member yang ulang tahun dalam 7 hari ke depan (atau masih dalam jendela hadiah).
create or replace function public.kk_ultah_minggu() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_today date := (now() at time zone 'Asia/Makassar')::date;
begin
  if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;
  return coalesce((select jsonb_agg(x order by x->>'hari') from (
    select jsonb_build_object('nickname', m.nickname, 'phone', m.phone, 'hari', h.d, 'sampai', h.d + 6,
             'diambil', coalesce(m.ultah_year, 0) = extract(year from h.d),
             'syarat', m.trx > 0 and m.created_at < now() - interval '30 days') x
      from kk_members m, lateral (select kk__ultah_hari(m.birthday, v_today) d) h
     where m.birthday is not null and v_today between h.d - 7 and h.d + 6) y), '[]'::jsonb);
end $$;

-- Pengaturan program (khusus pemilik): sambutan + ulang tahun. Menggantikan versi di kolam/sambutan.sql (daftar kunci lebih lengkap).
create or replace function public.kk_program_set(p_key text, p_value int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_key not in ('sambutan_poin','sambutan_tarikan','sambutan_kartu','sambutan_sampai','ultah_tarikan','ultah_voucher') then
    raise exception 'Angka ini tidak diatur di sini'; end if;
  if p_value is null or p_value < 0 or (p_key in ('sambutan_poin','sambutan_tarikan') and p_value > 100)
     or (p_key = 'ultah_tarikan' and p_value > 10) or (p_key in ('sambutan_kartu','ultah_voucher') and p_value > 1)
     then raise exception 'Angka tidak wajar'; end if;
  if p_key = 'sambutan_sampai' and p_value <> 0 and to_date(p_value::text, 'YYYYMMDD') is null then raise exception 'Tanggal tidak sah'; end if;
  update kk_program set value = p_value where key = p_key;
end $$;

-- Nama hadiah ulang tahun (pemilik + 2 langkah), mis. ganti ke produk lain nanti.
create or replace function public.kk_ultah_hadiah_set(p_nama text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;
  if char_length(trim(coalesce(p_nama, ''))) not between 3 and 60 then raise exception 'Nama hadiah 3 sampai 60 huruf'; end if;
  update kk_settings set ultah_hadiah = trim(p_nama) where id = 1;
end $$;

revoke execute on function public.kk_ultah_hadiah_set(text) from public, anon;
grant execute on function public.kk_ultah_hadiah_set(text) to authenticated;
revoke execute on function public.kk_ultah(), public.kk_ultah_set(int, int, int), public.kk_ultah_set(date), public.kk_ultah_claim(),
  public.kk_ultah_minggu(), public.kk_program_set(text, int) from public, anon;
grant execute on function public.kk_ultah(), public.kk_ultah_set(int, int, int), public.kk_ultah_set(date), public.kk_ultah_claim(),
  public.kk_ultah_minggu(), public.kk_program_set(text, int), public.kk_pull_bonus() to authenticated;
