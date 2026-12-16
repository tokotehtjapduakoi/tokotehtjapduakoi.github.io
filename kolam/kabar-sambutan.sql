-- =====================================================================
-- KOLAM KOI: KABAR "BARU GABUNG" + "HARI JADI" (promosi gelombang 1, 16 Des 2026, pratinjau)
-- Jalankan SETELAH kolam/kabar.sql. Aman diulang. Batal: kolam/batal-kabar-sambutan.sql
--
-- Rekap promosi (usulan 2 + U29): dua kelompok baru di Admin Kolam > Kirim kabar lewat WA.
--  * baru      = daftar 3-21 hari lalu dan baru datang 1 hari: ajakan kunjungan kedua. Sekali seumur member.
--  * hari_jadi = tanggal daftar jatuh 0-6 hari lagi, sudah >= 1 tahun: ucapan "setahun di Kolam". Sekali per tahun.
-- Tanpa hadiah (tidak ada biaya promo). Aturan kabar.sql tetap: hanya member yang setuju (izin_kabar),
-- maks 2 kabar per 7 hari, pemilik menekan tombol WA sendiri (tidak ada kirim otomatis).
-- Kelompok lama (lama, cap_hampir, hadiah, sahabat) disalin apa adanya dari kabar.sql.
-- =====================================================================

create or replace function public.kk__kabar_calon(p_kelompok text)
returns table(member_id uuid, nama text, phone text, sisa int)
language sql stable security definer set search_path = public as $$
  with m as (
    select k.* from kk_members k
    where k.izin_kabar is true
      and (select count(*) from kk_kabar_log g where g.member_id = k.user_id and g.at > now() - interval '7 days') < 2),
  akhir as (select r.claimed_by id, max(r.claimed_at) t from kk_receipts r where r.voided_at is null and r.claimed_at is not null group by 1)
  select m.user_id, m.nickname, m.phone,
         case when p_kelompok = 'cap_hampir' then greatest(0, kk__prog('cap_target', 10) - m.cap) end
  from m left join akhir a on a.id = m.user_id
  where case p_kelompok
    when 'lama' then a.t between now() - interval '60 days' and now() - interval '14 days'
    when 'cap_hampir' then m.cap between greatest(1, kk__prog('cap_target', 10) - 2) and kk__prog('cap_target', 10) - 1
    when 'hadiah' then exists (select 1 from kk_exchanges e where e.member_id = m.user_id and e.kind in ('hadiah','bonus')
                               and e.used_at is null and e.created_at < now() - interval '14 days')
    when 'sahabat' then m.sahabat_sampai >= (now() at time zone 'Asia/Makassar')::date
    when 'baru' then kk__hari_wita(m.created_at) between kk__hari_wita(now()) - 21 and kk__hari_wita(now()) - 3
                 and kk__kunjungan(m.user_id, date '2000-01-01') <= 1
                 and not exists (select 1 from kk_kabar_log g where g.member_id = m.user_id and g.kelompok = 'baru')
    when 'hari_jadi' then kk__hari_wita(m.created_at) <= kk__hari_wita(now()) - 365
                 and exists (select 1 from generate_series(0, 6) d
                             where to_char(kk__hari_wita(now()) + d, 'MM-DD') = to_char(kk__hari_wita(m.created_at), 'MM-DD'))
                 and not exists (select 1 from kk_kabar_log g where g.member_id = m.user_id and g.kelompok = 'hari_jadi'
                                 and g.at > now() - interval '300 days')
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
                 from unnest(array['lama','cap_hampir','hadiah','sahabat','baru','hari_jadi']) k));
end $$;

create or replace function public.kk_kabar_kelompok(p_kelompok text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_kelompok not in ('lama','cap_hampir','hadiah','sahabat','baru','hari_jadi') then raise exception 'Kelompok tidak dikenal'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.member_id, 'nama', c.nama, 'phone', c.phone, 'sisa', c.sisa))
                   from kk__kabar_calon(p_kelompok) c), '[]'::jsonb);
end $$;
