-- Batalkan Tahap 38: kembali ke 'penuh' (nota lewat kuota tidak diantrekan). Antrean yang sudah ada tetap dikirim.
begin;
create or replace function public.pos__email_antre(p_nota uuid, p_email text, p_kode text) returns text
language plpgsql security definer set search_path = public as $$
declare v_e text := pos__email(p_email); v_kode text := upper(regexp_replace(coalesce(p_kode, ''), '[\s-]', '', 'g')); n int;
begin
  if not coalesce((select email_auto from pos_settings where id = 1), false) then return 'mati'; end if;
  if v_e is null then return 'email'; end if;
  if v_kode !~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$' then return 'tanpa_kode'; end if;
  if not exists (select 1 from pos_notas where id = p_nota and status = 'lunas') then return 'bukan_lunas'; end if;
  if exists (select 1 from pos_email_queue where nota_id = p_nota) then return 'sudah'; end if;
  -- kuota Gmail per hari (WITA): penuh = tidak diantrekan, kasir memakai WA
  if (select count(*) from pos_email_queue where created_at >= date_trunc('day', now() at time zone 'Asia/Makassar') at time zone 'Asia/Makassar')
     >= (select email_daily_limit from pos_settings where id = 1) then return 'penuh'; end if;
  insert into pos_email_queue(nota_id, email, email_samar, kode)
  values (p_nota, v_e, left(v_e, 1) || '***' || substr(v_e, position('@' in v_e)), v_kode)
  on conflict (nota_id) do nothing;
  get diagnostics n = row_count;
  return case when n = 1 then 'antre' else 'sudah' end;
end $$;
revoke execute on function public.pos__email_antre(uuid, text, text) from public, anon, authenticated;
commit;
