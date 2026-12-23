-- Batal booth/voucher-hidup.sql: kembali ke fungsi lama (voucher tanpa isi paket).
begin;
drop function if exists public.booth_voucher_create(int, text, boolean);
create or replace function public.booth_voucher_create(p_count int, p_note text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_codes jsonb := '[]'::jsonb; t booth_tickets; v_note text := trim(coalesce(p_note, ''));
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if coalesce(p_count, 0) not between 1 and 50 then raise exception 'Jumlah voucher 1-50'; end if;
  if length(v_note) > 200 then raise exception 'Catatan paling panjang 200 huruf'; end if;
  for i in 1..p_count loop
    insert into booth_tickets(code, method, status, note, created_by)
    values (booth__ticket_code(), 'voucher', 'siap', v_note, auth.uid()) returning * into t;
    v_codes := v_codes || to_jsonb(t.code);
  end loop;
  perform pos__audit('booth_tickets', 'voucher', 'buat', null, jsonb_build_object('count', p_count, 'note', v_note, 'codes', v_codes));
  return v_codes;
end $$;
revoke all on function public.booth_voucher_create(int, text) from public, anon;
grant execute on function public.booth_voucher_create(int, text) to authenticated;
commit;
