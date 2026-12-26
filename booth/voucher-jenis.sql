-- Pemilik memilih isi voucher booth: struk, strip, 4R, atau campuran (pemilik 26 Des 2026: "ini khusus voucher strip ini struck ini 4r").
-- Halaman lama (dua isian) tetap jalan: tanpa p_jenis, voucher hanya untuk struk. Voucher yang sudah dibuat tidak berubah.
-- Pasang SEBELUM halaman barunya naik. Aman diulang. Batal: booth/voucher-jenis-batal.sql
begin;
drop function if exists public.booth_voucher_create(int, text, boolean);
create or replace function public.booth_voucher_create(p_count int, p_note text, p_hidup boolean default false, p_jenis text[] default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_codes jsonb := '[]'::jsonb; t booth_tickets; v_note text := trim(coalesce(p_note, ''));
  v_isi text[] := case when coalesce(p_hidup, false) then array['receipt', 'hidup'] else array['receipt'] end;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_jenis is not null then
    if cardinality(p_jenis) = 0 or not (p_jenis <@ array['struk', 'strip', '4r']) then raise exception 'Jenis voucher tidak dikenal'; end if;
    v_isi := (case when 'struk' = any(p_jenis) then v_isi else array[]::text[] end)
      || (case when 'strip' = any(p_jenis) then array['strip2', 'strip3', 'strip4'] else array[]::text[] end)
      || (case when '4r' = any(p_jenis) then array['single'] else array[]::text[] end);
  end if;
  if coalesce(p_count, 0) not between 1 and 50 then raise exception 'Jumlah voucher 1-50'; end if;
  if length(v_note) > 200 then raise exception 'Catatan paling panjang 200 huruf'; end if;
  for i in 1..p_count loop
    insert into booth_tickets(code, method, status, note, created_by, layouts)
    values (booth__ticket_code(), 'voucher', 'siap', v_note, auth.uid(), v_isi) returning * into t;
    v_codes := v_codes || to_jsonb(t.code);
  end loop;
  perform pos__audit('booth_tickets', 'voucher', 'buat', null, jsonb_build_object('count', p_count, 'note', v_note, 'hidup', coalesce(p_hidup, false), 'jenis', to_jsonb(p_jenis), 'codes', v_codes));
  return v_codes;
end $$;
revoke all on function public.booth_voucher_create(int, text, boolean, text[]) from public, anon;
grant execute on function public.booth_voucher_create(int, text, boolean, text[]) to authenticated;
commit;
