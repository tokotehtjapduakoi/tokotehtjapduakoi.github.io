-- Voucher booth bisa dibuka pemilik untuk strip dan foto 4R (pemilik 26 Des 2026: "kenapa nda ada dipilihan voucher ? Yang strip dll").
-- Halaman lama (dua isian) tetap jalan: tanpa p_foto, voucher hanya untuk struk. Voucher yang sudah dibuat tidak berubah. Aman diulang. Pasang SEBELUM halaman barunya naik. Batal: booth/voucher-foto-batal.sql
begin;
drop function if exists public.booth_voucher_create(int, text, boolean);
create or replace function public.booth_voucher_create(p_count int, p_note text, p_hidup boolean default false, p_foto boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_codes jsonb := '[]'::jsonb; t booth_tickets; v_note text := trim(coalesce(p_note, ''));
  v_isi text[] := case when coalesce(p_hidup, false) then array['receipt', 'hidup'] else array['receipt'] end
    || case when coalesce(p_foto, false) then array['strip2', 'strip3', 'strip4', 'single'] else array[]::text[] end;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if coalesce(p_count, 0) not between 1 and 50 then raise exception 'Jumlah voucher 1-50'; end if;
  if length(v_note) > 200 then raise exception 'Catatan paling panjang 200 huruf'; end if;
  for i in 1..p_count loop
    insert into booth_tickets(code, method, status, note, created_by, layouts)
    values (booth__ticket_code(), 'voucher', 'siap', v_note, auth.uid(), v_isi) returning * into t;
    v_codes := v_codes || to_jsonb(t.code);
  end loop;
  perform pos__audit('booth_tickets', 'voucher', 'buat', null, jsonb_build_object('count', p_count, 'note', v_note, 'hidup', coalesce(p_hidup, false), 'foto', coalesce(p_foto, false), 'codes', v_codes));
  return v_codes;
end $$;
revoke all on function public.booth_voucher_create(int, text, boolean, boolean) from public, anon;
grant execute on function public.booth_voucher_create(int, text, boolean, boolean) to authenticated;
commit;
