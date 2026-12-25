-- Tiket Main: kode sekali pakai untuk bebas main semua game Kolam Koi 24 jam sejak ditukar (pemilik 26 Des 2026: "hadiah gitu atau pun yah dijual").
-- 2 tabel baru + 5 fungsi baru. Tidak mengubah tabel atau fungsi lama. Tiket TIDAK memberi cap, poin, atau Skor Juara (itu hanya dari nota belanja).
-- Pembatal: kolam/batal-tiket-main.sql

create table if not exists public.kk_tiket_main(
  kode text primary key check (kode ~ '^[2-9A-HJ-NP-Z]{8}$'),            -- 32^8 kemungkinan, tanpa huruf yang mirip angka
  jenis text not null check (jenis in ('hadiah','jual')),
  catatan text not null default '' check (char_length(catatan) <= 60),
  dibuat_oleh uuid,
  dibuat_at timestamptz not null default now(),
  hangus_at timestamptz not null default now() + interval '60 days',     -- batas menukar
  batal_at timestamptz,
  dipakai_oleh uuid references public.kk_members(user_id) on delete set null,
  dipakai_at timestamptz,
  sampai timestamptz
);
create index if not exists kk_tiket_main_pemakai on public.kk_tiket_main(dipakai_oleh, sampai);
alter table public.kk_tiket_main enable row level security;              -- tanpa policy: hanya lewat fungsi di bawah
revoke all on public.kk_tiket_main from public, anon, authenticated;

create table if not exists public.kk_tiket_coba(                          -- salah ketik per akun, penahan tebak-tebakan
  member_id uuid not null references public.kk_members(user_id) on delete cascade,
  at timestamptz not null default now()
);
create index if not exists kk_tiket_coba_member on public.kk_tiket_coba(member_id, at);
alter table public.kk_tiket_coba enable row level security;
revoke all on public.kk_tiket_coba from public, anon, authenticated;

-- 1. Batas bebas main dari tiket milik sendiri (null = tidak ada).
create or replace function public.kk_tiket_saya() returns timestamptz
language sql stable security definer set search_path = public as $$
  select max(sampai) from kk_tiket_main where dipakai_oleh = auth.uid() and sampai > now()
$$;

-- 2. Menukar. Akun selalu dari auth.uid(). Masih bebas main (nota atau tiket lain) = waktunya disambung, bukan hangus percuma.
create or replace function public.kk_tiket_tukar(p_kode text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_kode text := upper(regexp_replace(left(coalesce(p_kode, ''), 40), '[^0-9A-Za-z]', '', 'g')); v_mulai timestamptz; v_sampai timestamptz;
begin
  if v_uid is null or not exists (select 1 from kk_members where user_id = v_uid) then return jsonb_build_object('ok', false, 'alasan', 'masuk'); end if;
  perform pg_advisory_xact_lock(hashtextextended('kk_tiket:' || v_uid::text, 0));   -- ketuk dua kali tidak melewati batas
  delete from kk_tiket_coba where member_id = v_uid and at < now() - interval '1 hour';
  if (select count(*) from kk_tiket_coba where member_id = v_uid) >= 10 then return jsonb_build_object('ok', false, 'alasan', 'tunggu'); end if;
  select greatest(now(), max(x)) into v_mulai from (
    select sampai as x from kk_tiket_main where dipakai_oleh = v_uid
    union all select at + interval '24 hours' from kk_cap_log where member_id = v_uid) s;
  update kk_tiket_main set dipakai_oleh = v_uid, dipakai_at = now(), sampai = v_mulai + interval '24 hours'
    where kode = v_kode and dipakai_at is null and batal_at is null and hangus_at > now() returning sampai into v_sampai;   -- satu pernyataan: dua orang tidak bisa menang bersama
  if v_sampai is not null then return jsonb_build_object('ok', true, 'sampai', v_sampai); end if;
  select sampai into v_sampai from kk_tiket_main where kode = v_kode and dipakai_oleh = v_uid;
  if found then return jsonb_build_object('ok', true, 'ulang', true, 'sampai', v_sampai); end if;   -- jawaban pertama hilang di jalan
  insert into kk_tiket_coba(member_id) values (v_uid);
  return jsonb_build_object('ok', false, 'alasan', 'kode');   -- salah, sudah dipakai orang lain, dibatalkan, atau hangus: jawabannya sama
end $$;

-- 3–5. Admin: hanya pemilik dengan login 2 langkah.
create or replace function public.kk_tiket_buat(p_jumlah integer, p_jenis text, p_catatan text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_abjad constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; v_kode text; v_b bytea; v_hasil text[] := '{}'; v_n int;
begin
  if not kk_owner_mfa() then raise exception 'tidak ditemukan' using errcode = 'P0002'; end if;
  if p_jumlah is null or p_jumlah not between 1 and 50 then raise exception 'Jumlah tiket 1 sampai 50.'; end if;
  if p_jenis is null or p_jenis not in ('hadiah','jual') then raise exception 'Pilih hadiah atau dijual.'; end if;
  if char_length(btrim(coalesce(p_catatan, ''))) > 60 then raise exception 'Catatan paling panjang 60 huruf.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('kk_tiket_buat', 0));
  if (select count(*) from kk_tiket_main where dipakai_at is null and batal_at is null and hangus_at > now()) + p_jumlah > 1000 then
    raise exception 'Tiket yang belum dipakai sudah terlalu banyak (batas 1.000).'; end if;
  while coalesce(array_length(v_hasil, 1), 0) < p_jumlah loop
    v_b := extensions.gen_random_bytes(8);
    select string_agg(substr(v_abjad, (get_byte(v_b, i) % 32) + 1, 1), '') into v_kode from generate_series(0, 7) i;
    insert into kk_tiket_main(kode, jenis, catatan, dibuat_oleh) values (v_kode, p_jenis, btrim(coalesce(p_catatan, '')), auth.uid()) on conflict do nothing;
    get diagnostics v_n = row_count;
    if v_n = 1 then v_hasil := v_hasil || v_kode; end if;
  end loop;
  return to_jsonb(v_hasil);
end $$;

create or replace function public.kk_tiket_daftar() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'tidak ditemukan' using errcode = 'P0002'; end if;
  return jsonb_build_object(
    'rekap', (select coalesce(jsonb_object_agg(jenis, r), '{}'::jsonb) from (select jenis, jsonb_build_object('dibuat', count(*), 'dipakai', count(dipakai_at),
       'sisa', count(*) filter (where dipakai_at is null and batal_at is null and hangus_at > now())) as r from kk_tiket_main group by jenis) x),
    'daftar', (select coalesce(jsonb_agg(jsonb_build_object('kode', t.kode, 'jenis', t.jenis, 'catatan', t.catatan, 'dibuat_at', t.dibuat_at, 'hangus_at', t.hangus_at,
       'batal_at', t.batal_at, 'dipakai_at', t.dipakai_at, 'nama', m.nickname) order by t.dibuat_at desc, t.kode), '[]'::jsonb)
       from (select * from kk_tiket_main order by dibuat_at desc, kode limit 200) t left join kk_members m on m.user_id = t.dipakai_oleh));
end $$;

create or replace function public.kk_tiket_batal(p_kode text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'tidak ditemukan' using errcode = 'P0002'; end if;
  update kk_tiket_main set batal_at = now() where kode = p_kode and dipakai_at is null and batal_at is null;
  return found;
end $$;

revoke execute on function public.kk_tiket_saya(), public.kk_tiket_tukar(text), public.kk_tiket_buat(integer, text, text), public.kk_tiket_daftar(), public.kk_tiket_batal(text) from public, anon;
grant execute on function public.kk_tiket_saya(), public.kk_tiket_tukar(text), public.kk_tiket_buat(integer, text, text), public.kk_tiket_daftar(), public.kk_tiket_batal(text) to authenticated;
