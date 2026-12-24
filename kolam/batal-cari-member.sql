-- Batal cari-member: kembali mencari lewat nomor HP saja.
do $tambal$
declare f text; d text;
begin
  foreach f in array array['kk_favorit_member', 'kk_perk_status', 'kk_perk_pakai', 'kk_posting_status', 'kk_posting_bonus', 'mj_block'] loop
    select pg_get_functiondef(p.oid) into strict d from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = f;
    execute replace(replace(d, 'from kk_members where user_id = kk__cari_member(p_phone)', 'from kk_members where phone = p_phone'),
      ' ''kunci'', m.user_id, ''kontak'', kk__kontak(m.phone, m.email),', '');
  end loop;
end $tambal$;
create or replace function public.kk_member_lookup(p_phone text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_phone text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  if v_phone like '0%' then v_phone := '62' || substr(v_phone, 2); elsif v_phone like '8%' then v_phone := '62' || v_phone; end if;
  if v_phone !~ '^62[0-9]{8,13}$' then raise exception 'Nomor HP tidak valid'; end if;
  return (select to_jsonb(m) from kk_members m where m.phone = v_phone);
end $$;
revoke execute on function public.kk_member_lookup(text) from public, anon;
drop function if exists public.kk__cari_member(text);
