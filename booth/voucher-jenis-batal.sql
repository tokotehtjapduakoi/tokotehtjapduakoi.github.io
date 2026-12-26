-- Batalkan voucher-jenis.sql: kembali ke fungsi tiga isian (voucher-hidup.sql).
begin;
drop function if exists public.booth_voucher_create(int, text, boolean, text[]);
commit;
-- Voucher booth mencatat isi paketnya: struk biasa, atau struk + Struk Hidup bila pemilik mencentangnya.
-- Pemilik 23 Des 2026: Struk Hidup terpisah, "harganya berbeda, anggap kayak addon". Dulu voucher tidak punya isi, jadi semua terbuka gratis.
-- Halaman lama yang memanggil dengan dua isian tetap jalan (p_hidup bawaannya false). Aman diulang. Batal: booth/voucher-hidup-batal.sql
begin;
drop function if exists public.booth_voucher_create(int, text);
create or replace function public.booth_voucher_create(p_count int, p_note text, p_hidup boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_codes jsonb := '[]'::jsonb; t booth_tickets; v_note text := trim(coalesce(p_note, ''));
  v_isi text[] := case when coalesce(p_hidup, false) then array['receipt', 'hidup'] else array['receipt'] end;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if coalesce(p_count, 0) not between 1 and 50 then raise exception 'Jumlah voucher 1-50'; end if;
  if length(v_note) > 200 then raise exception 'Catatan paling panjang 200 huruf'; end if;
  for i in 1..p_count loop
    insert into booth_tickets(code, method, status, note, created_by, layouts)
    values (booth__ticket_code(), 'voucher', 'siap', v_note, auth.uid(), v_isi) returning * into t;
    v_codes := v_codes || to_jsonb(t.code);
  end loop;
  perform pos__audit('booth_tickets', 'voucher', 'buat', null, jsonb_build_object('count', p_count, 'note', v_note, 'hidup', coalesce(p_hidup, false), 'codes', v_codes));
  return v_codes;
end $$;
revoke all on function public.booth_voucher_create(int, text, boolean) from public, anon;
grant execute on function public.booth_voucher_create(int, text, boolean) to authenticated;
commit;
