-- Batal Tahap 40: daftar kembali hanya lewat kode email. Akun Google yang sudah tersambung tetap utuh datanya
-- (matikan juga Google di Supabase > Authentication > Providers dan kosongkan googleClientId di kolam/config.js).
drop function if exists public.kk_sambung_selesai(text);
drop function if exists public.kk_sambung_mulai();
drop table if exists public.kk_sambung;
create or replace function public.kk_daftar_email(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u auth.users; v_e text; v_nama text; v_nick text; v_wa text; v_ref text; v_by uuid; v_at bigint;
begin
  if auth.uid() is null then raise exception 'Masuk dulu'; end if;
  select * into u from auth.users where id = auth.uid();
  v_at := nullif(u.raw_app_meta_data->>'daftar_at', '')::bigint;
  if coalesce(u.raw_app_meta_data->>'daftar', '') <> 'email' or v_at is null
     or not exists (select 1 from jsonb_array_elements(coalesce(auth.jwt()->'amr', '[]'::jsonb)) a
                     where a->>'method' in ('otp', 'magiclink') and (a->>'timestamp')::bigint >= v_at) then
    raise exception 'Minta kode ke email dulu, lalu ketik kodenya';
  end if;
  -- staf boleh jadi member (pemilik 22 Des); nota buatannya sendiri tetap ditolak kk_claim_code (staff_own)
  if exists (select 1 from kk_members where user_id = u.id) then raise exception 'Akun ini sudah terdaftar'; end if;
  v_e := pos__email(u.email);
  if v_e is null then raise exception 'Email akun tidak valid'; end if;
  v_nama := left(regexp_replace(trim(coalesce(p->>'nama_lengkap', '')), '\s+', ' ', 'g'), 60);
  if v_nama = '' then raise exception 'Nama lengkap belum diisi'; end if;
  v_nick := left(coalesce(nullif(regexp_replace(trim(coalesce(p->>'panggilan', '')), '\s+', ' ', 'g'), ''), split_part(v_nama, ' ', 1)), 24);
  v_wa := nullif(regexp_replace(coalesce(p->>'wa', ''), '\D', '', 'g'), '');
  if v_wa is not null then
    v_wa := regexp_replace(v_wa, '^0', '62');
    if v_wa !~ '^62[0-9]{8,13}$' then raise exception 'Nomor WhatsApp belum benar. Contoh: 0812 3456 7890'; end if;
  end if;
  v_ref := upper(trim(coalesce(p->>'ref', '')));
  if v_ref <> '' then select user_id into v_by from kk_members where ref_code = v_ref; end if;
  insert into kk_members(user_id, phone, email, nama_lengkap, nickname, wa, ref_code, referred_by)
  values (u.id, null, v_e, v_nama, v_nick, v_wa, kk__new_ref_code(v_nick), v_by);
  return jsonb_build_object('ok', true, 'nickname', v_nick);
exception when unique_violation then
  raise exception 'Email ini sudah terdaftar sebagai member';
end $$;
revoke execute on function public.kk_daftar_email(jsonb) from public, anon;
grant execute on function public.kk_daftar_email(jsonb) to authenticated;
drop function if exists public.kk__sesi_google();
