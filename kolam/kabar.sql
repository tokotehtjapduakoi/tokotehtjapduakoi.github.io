-- =====================================================================
-- KOLAM KOI: KABAR KE MEMBER YANG SETUJU (gelombang B bagian 1, 16 Des 2026, pratinjau)
-- Jalankan SETELAH kolam/pelanggan.sql. Aman diulang. Batal: kolam/batal-kabar.sql
--
-- Keputusan pemilik 16 Des: kirim lewat tombol WA (wa.me) yang dipencet pemilik satu per satu, gratis.
-- Aturan:
--  * Hanya member yang menjawab "Boleh" (izin_kabar = true). Bawaan: belum ditanya (null) = tidak dikirimi.
--  * Maks 2 kabar per member per 7 hari (dicatat saat pemilik menekan tombol WA).
--  * Member bisa mencabut izin kapan saja di tab Akun; pemilik juga bisa (kalau member membalas STOP).
--  * Kelompok: lama tidak datang (14-60 hari), kartu cap tinggal <= 2, hadiah belum diambil > 14 hari, Sahabat Kolam.
--  * Nomor HP hanya keluar ke pemilik + login 2 langkah.
-- =====================================================================

insert into public.kk_program(key, value, note) values
 ('kabar_aktif', 0, 'Tanya izin kabar ke member + daftar kirim kabar di Admin (1 = nyala)')
on conflict (key) do nothing;

alter table public.kk_members add column if not exists izin_kabar boolean;
alter table public.kk_members add column if not exists izin_kabar_at timestamptz;

create table if not exists public.kk_kabar_log(
  id bigserial primary key,
  member_id uuid not null references public.kk_members(user_id) on delete cascade,
  kelompok text not null,
  at timestamptz not null default now()
);
create index if not exists kk_kabar_log_member on public.kk_kabar_log(member_id, at);
alter table public.kk_kabar_log enable row level security;
revoke all on table public.kk_kabar_log from public, anon, authenticated;

create or replace function public.kk_kabar_saya() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('aktif', kk__prog('kabar_aktif', 0) = 1, 'izin', m.izin_kabar)
  from kk_members m where m.user_id = auth.uid()
$$;

create or replace function public.kk_kabar_set(p_izin boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_izin is null then raise exception 'Pilih boleh atau tidak'; end if;
  update kk_members set izin_kabar = p_izin, izin_kabar_at = now() where user_id = auth.uid();
  if not found then raise exception 'Belum terdaftar'; end if;
end $$;

-- Anggota kelompok yang boleh dikirimi sekarang (izin + belum 2 kabar dalam 7 hari).
create or replace function public.kk__kabar_calon(p_kelompok text)
returns table(member_id uuid, nama text, phone text, sisa int)
language sql stable security definer set search_path = public as $$
  with m as (
    select k.* from kk_members k
    where k.izin_kabar is true
      and coalesce(k.phone, k.wa) is not null  -- Tahap 36: member email tanpa nomor WA tidak punya tujuan WA
      and (select count(*) from kk_kabar_log g where g.member_id = k.user_id and g.at > now() - interval '7 days') < 2),
  akhir as (select r.claimed_by id, max(r.claimed_at) t from kk_receipts r where r.voided_at is null and r.claimed_at is not null group by 1)
  select m.user_id, m.nickname, coalesce(m.phone, m.wa),
         case when p_kelompok = 'cap_hampir' then greatest(0, kk__prog('cap_target', 10) - m.cap) end
  from m left join akhir a on a.id = m.user_id
  where case p_kelompok
    when 'lama' then a.t between now() - interval '60 days' and now() - interval '14 days'
    when 'cap_hampir' then m.cap between greatest(1, kk__prog('cap_target', 10) - 2) and kk__prog('cap_target', 10) - 1
    when 'hadiah' then exists (select 1 from kk_exchanges e where e.member_id = m.user_id and e.kind in ('hadiah','bonus')
                               and e.used_at is null and e.created_at < now() - interval '14 days')
    when 'sahabat' then m.sahabat_sampai >= (now() at time zone 'Asia/Makassar')::date
    else false end
  order by m.nickname
$$;
revoke execute on function public.kk__kabar_calon(text) from public, anon, authenticated;

create or replace function public.kk_kabar_ringkas() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return jsonb_build_object('aktif', kk__prog('kabar_aktif', 0),
    'setuju', (select count(*) from kk_members where izin_kabar is true),
    'menolak', (select count(*) from kk_members where izin_kabar is false),
    'belum', (select count(*) from kk_members where izin_kabar is null),
    'kelompok', (select jsonb_object_agg(k, (select count(*) from kk__kabar_calon(k)))
                 from unnest(array['lama','cap_hampir','hadiah','sahabat']) k));
end $$;

create or replace function public.kk_kabar_kelompok(p_kelompok text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_kelompok not in ('lama','cap_hampir','hadiah','sahabat') then raise exception 'Kelompok tidak dikenal'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.member_id, 'nama', c.nama, 'phone', c.phone, 'sisa', c.sisa))
                   from kk__kabar_calon(p_kelompok) c), '[]'::jsonb);
end $$;

-- Dicatat saat pemilik menekan tombol WA; ditolak kalau izin dicabut / sudah 2x seminggu.
create or replace function public.kk_kabar_catat(p_member uuid, p_kelompok text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if not exists (select 1 from kk__kabar_calon(p_kelompok) c where c.member_id = p_member) then
    raise exception 'Member ini tidak bisa dikabari sekarang (izin dicabut atau sudah 2 kabar minggu ini)'; end if;
  insert into kk_kabar_log(member_id, kelompok) values (p_member, p_kelompok);
end $$;

-- Member membalas STOP di WA: pemilik mencabut izinnya.
create or replace function public.kk_kabar_cabut(p_member uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  update kk_members set izin_kabar = false, izin_kabar_at = now() where user_id = p_member;
end $$;

do $$ begin
  execute 'revoke execute on function public.kk_kabar_saya(), public.kk_kabar_set(boolean), public.kk_kabar_ringkas(),
    public.kk_kabar_kelompok(text), public.kk_kabar_catat(uuid, text), public.kk_kabar_cabut(uuid) from public, anon';
  execute 'grant execute on function public.kk_kabar_saya(), public.kk_kabar_set(boolean), public.kk_kabar_ringkas(),
    public.kk_kabar_kelompok(text), public.kk_kabar_catat(uuid, text), public.kk_kabar_cabut(uuid) to authenticated';
end $$;

-- Pengaturan lewat tab Pelanggan: kabar_aktif ikut daftar sakelar.
create or replace function public.kk_kabar_aktif_set(p_value int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_value not in (0, 1) then raise exception 'Angka tidak wajar'; end if;
  update kk_program set value = p_value where key = 'kabar_aktif';
end $$;
revoke execute on function public.kk_kabar_aktif_set(int) from public, anon;
grant execute on function public.kk_kabar_aktif_set(int) to authenticated;
