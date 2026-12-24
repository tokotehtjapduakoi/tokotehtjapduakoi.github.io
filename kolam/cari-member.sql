-- =====================================================================
-- Cari member lewat nomor HP, email, atau nomor WhatsApp (25 Des 2026). Batal: kolam/batal-cari-member.sql
-- Member yang daftar lewat email/Google tidak punya nomor HP login, jadi dulu tidak ketemu di admin, perk, dan bonus posting.
--  * kk__cari_member: satu pencari untuk semua. Nomor HP login > email > nomor WA (hanya kalau tepat satu member yang memakainya,
--    karena nomor WA diisi sendiri dan tidak dibuktikan). Menerima juga kunci (user_id) dari hasil pencarian.
--  * kk_member_lookup: kru hanya menerima kolom yang dipakai layar + kontak tersamar (dulu seluruh baris, termasuk email & WA utuh).
-- Dipasang setelah semua berkas lain (fungsi lama ditambal di tempat).
-- =====================================================================
create or replace function public.kk__cari_member(p text) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare v text := trim(coalesce(p, '')); d text; r uuid;
begin
  if v ~* '^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$' then
    return (select user_id from kk_members where user_id = v::uuid);
  end if;
  if position('@' in v) > 0 then
    return (select user_id from kk_members where email = pos__email(v));  -- email tidak sah = null = tidak ketemu
  end if;
  d := regexp_replace(v, '\D', '', 'g');
  if d like '0%' then d := '62' || substr(d, 2); elsif d like '8%' then d := '62' || d; end if;
  if d !~ '^62[0-9]{8,13}$' then return null; end if;
  select user_id into r from kk_members where phone = d;
  if r is null and (select count(*) from kk_members where wa = d) = 1 then select user_id into r from kk_members where wa = d; end if;
  return r;
end $$;
revoke execute on function public.kk__cari_member(text) from public, anon, authenticated;

create or replace function public.kk_member_lookup(p_phone text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v text := trim(coalesce(p_phone, '')); d text := regexp_replace(v, '\D', '', 'g');
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  if position('@' in v) = 0 and d !~ '^(62|0|8)[0-9]{8,14}$' then raise exception 'Nomor HP tidak valid'; end if;
  return (select jsonb_build_object('kunci', m.user_id, 'kontak', kk__kontak(m.phone, m.email), 'phone', m.phone, 'nickname', m.nickname,
            'trx', m.trx, 'spent', m.spent, 'bank', m.bank, 'ref_code', m.ref_code, 'referred_by', m.referred_by is not null,
            'ref_done_at', m.ref_done_at, 'bonus_pulls', m.bonus_pulls, 'created_at', m.created_at)
            from kk_members m where m.user_id = kk__cari_member(v));
end $$;
revoke execute on function public.kk_member_lookup(text) from public, anon;
grant execute on function public.kk_member_lookup(text) to authenticated;

do $tambal$
declare f text; d text; b text;
begin
  foreach f in array array['kk_favorit_member', 'kk_perk_status', 'kk_perk_pakai', 'kk_posting_status', 'kk_posting_bonus', 'mj_block'] loop
    select pg_get_functiondef(p.oid) into strict d from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = f;
    b := replace(d, 'from kk_members where phone = p_phone', 'from kk_members where user_id = kk__cari_member(p_phone)');
    if b = d then raise exception 'cari-member: pola di % tidak ditemukan', f; end if;
    if f = 'kk_posting_status' then
      d := b;
      b := replace(b, '''phone'', m.phone,', '''phone'', m.phone, ''kunci'', m.user_id, ''kontak'', kk__kontak(m.phone, m.email),');
      if b = d then raise exception 'cari-member: pola kontak di % tidak ditemukan', f; end if;
    end if;
    execute b;
  end loop;
end $tambal$;
