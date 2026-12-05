-- Batalkan kolam/sambutan.sql. Poin, tarikan, dan kartu yang sudah diterima member TIDAK ditarik kembali.
drop trigger if exists kk_sambutan on public.kk_members;
drop trigger if exists kk_perk_klaim on public.kk_receipts;
drop function if exists public.kk__sambutan();
drop function if exists public.kk__perk_klaim();
drop function if exists public.kk_perk_saya();
drop function if exists public.kk_perk_status(text);
drop function if exists public.kk_perk_pakai(text, text);
drop function if exists public.kk_program_set(text, int);
drop function if exists public.kk_perk_set(int, text, text, text);
drop function if exists public.kk__perk_hari_ini();
drop function if exists public.kk__pemilik_mfa();
drop table if exists public.kk_perk_log;
drop table if exists public.kk_perk;
delete from public.kk_program where key in ('sambutan_poin','sambutan_tarikan','sambutan_kartu','sambutan_sampai');
-- kk_pull_bonus kembali seperti kolam/setup.sql (label BONUS-POSTING)
create or replace function public.kk_pull_bonus() returns jsonb
language plpgsql security definer set search_path = public as $$
declare m kk_members; res jsonb;
begin
  select * into m from kk_members where user_id = auth.uid() for update;
  if not found then raise exception 'Masuk sebagai member dulu'; end if;
  if m.bonus_pulls < 1 then raise exception 'Tidak ada tarikan bonus'; end if;
  update kk_members set bonus_pulls = bonus_pulls - 1 where user_id = m.user_id;
  res := kk__pulls(m.user_id, 1, 'BONUS-POSTING');
  return jsonb_build_object('status', 'ok', 'pulls', 1, 'cards', res->'cards', 'secret', (res->>'secret')::boolean);
end $$;
-- kolom kk_members.sambutan_at, sambutan_sisa, perk_sisa dibiarkan (catatan siapa yang sudah menerima)
