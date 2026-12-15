-- Membatalkan kolam/cap-putaran1.sql: fungsi kartu cap kembali seperti cap.sql, hadiah putaran pertama berhenti.
-- Voucher yang sudah keluar di Hadiahku TETAP (hak member). Log disimpan dulu; hapus tabelnya hanya kalau yakin.
-- Saat nota diklaim (kk__draw mengisi claimed_by): 1 cap per hari; penuh -> voucher + kartu baru dari 0.
create or replace function public.kk__cap_klaim() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_target int := greatest(1, kk__prog('cap_target', 10)); v_cap int;
begin
  if kk__prog('cap_aktif', 1) <> 1 or new.total < kk__prog('cap_min', 20000) then return new; end if;
  insert into kk_cap_log(member_id, hari, nota)
    values (new.claimed_by, (now() at time zone 'Asia/Makassar')::date, new.nota)
    on conflict (member_id, hari) do nothing;
  if not found then return new; end if;
  update kk_members set cap = cap + 1 where user_id = new.claimed_by returning cap into v_cap;
  if v_cap >= v_target then
    perform kk__give_bonus(new.claimed_by, coalesce((select cap_hadiah from kk_settings where id = 1), 'Teh Tarik Tjap Dua Koi SIZE M gratis') || ' · kartu cap');
    update kk_members set cap = 0, cap_kartu = cap_kartu + 1 where user_id = new.claimed_by;
  end if;
  return new;
end $$;
revoke execute on function public.kk__cap_klaim() from public, anon, authenticated;
-- Member: isi kartu cap miliknya.
create or replace function public.kk_cap_saya() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m kk_members;
begin
  select * into m from kk_members where user_id = auth.uid();
  if not found then return null; end if;
  return jsonb_build_object('aktif', kk__prog('cap_aktif', 1) = 1, 'cap', m.cap, 'target', greatest(1, kk__prog('cap_target', 10)),
    'kartu', m.cap_kartu, 'min', kk__prog('cap_min', 20000),
    'hadiah', coalesce((select cap_hadiah from kk_settings where id = 1), 'Teh Tarik Tjap Dua Koi SIZE M gratis'),
    'hari_ini', exists (select 1 from kk_cap_log where member_id = m.user_id and hari = (now() at time zone 'Asia/Makassar')::date));
end $$;
revoke execute on function public.kk_cap_saya() from public, anon;
grant execute on function public.kk_cap_saya() to authenticated;

create or replace function public.kk__cap_void() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from kk_cap_log where nota = new.nota and member_id = new.claimed_by;
  if found then update kk_members set cap = greatest(cap - 1, 0) where user_id = new.claimed_by; end if;
  return new;
end $$;
revoke execute on function public.kk__cap_void() from public, anon, authenticated;
drop function if exists public.kk__cap1_hadiah(uuid, int);
-- kolom kk_cap_log.dihitung dibiarkan (tidak dipakai lagi)
delete from public.kk_program where key in ('cap1_aktif','cap2_awal');
-- drop table if exists public.kk_cap1_log;   -- opsional, sesudah dicek
