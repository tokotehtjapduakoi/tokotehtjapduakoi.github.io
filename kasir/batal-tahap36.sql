-- Batalkan Kasir Tahap 36 (member Kolam Koi pakai email). Satu transaksi: kalau sudah ada member yang mendaftar pakai
-- email (tanpa nomor HP), batal DITOLAK supaya celah lama (kode terikat nomor lolos untuk member tanpa nomor) tidak kembali.
-- Member nomor HP + PIN tidak tersentuh. Edge Function kode-email dimatikan terpisah (dashboard Supabase).
do $$ declare n int;
begin
  select count(*) into n from public.kk_members where phone is null;
  if n > 0 then raise exception 'Batal Tahap 36 ditolak: ada % member email tanpa nomor HP. Hubungi Claude dulu.', n; end if;
end $$;

drop function if exists public.kk_daftar_email(jsonb);
drop function if exists public.kk_kode_email_catat(text, text);
drop function if exists public.kk_kontak_saya();
drop function if exists public.pos_member_email(text);
drop table if exists public.kk_kode_email_log;
drop table if exists public.pos_member_cek_log;

-- versi sebelum Tahap 36
create or replace function public.pos_klaim_kasir(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_from timestamptz; v_to timestamptz;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_from is null or p_to is null or p_to < p_from then raise exception 'Pilih tanggal awal dan akhir'; end if;
  if p_to - p_from + 1 > 366 then raise exception 'Rentang paling panjang 366 hari'; end if;
  v_from := p_from::timestamp at time zone 'Asia/Makassar';
  v_to := (p_to + 1)::timestamp at time zone 'Asia/Makassar';
  return (with k as (select coalesce(st.name, '') as kasir, (n.client_at at time zone 'Asia/Makassar')::date as day,
                            r.claimed_by is not null as klaim
                       from kk_receipts r join pos_notas n on n.id = r.pos_nota_id
                       left join kk_staff st on st.user_id = n.cashier
                      where n.status = 'lunas' and n.client_at >= v_from and n.client_at < v_to)
    select jsonb_build_object(
      'per_kasir', coalesce((select jsonb_agg(jsonb_build_object('cashier', kasir, 'issued', i, 'claimed', c) order by i desc, kasir)
                               from (select kasir, count(*) as i, count(*) filter (where klaim) as c from k group by kasir) a), '[]'::jsonb),
      'per_hari', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'cashier', kasir, 'issued', i, 'claimed', c) order by day, kasir)
                              from (select day, kasir, count(*) as i, count(*) filter (where klaim) as c from k group by day, kasir) b), '[]'::jsonb)));
end $$;

create or replace function public.kk_claim_code(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  m kk_members; r kk_receipts; v_code text := regexp_replace(upper(coalesce(p_code, '')), '[^A-Z0-9]', '', 'g');
begin
  select * into m from kk_members where user_id = auth.uid() for update;
  if not found then raise exception 'Masuk sebagai member dulu'; end if;
  if m.fail_day is distinct from current_date then m.fails := 0; end if;
  if m.fails >= 10 then
    return jsonb_build_object('status', 'blocked');
  end if;

  -- kode salah format (termasuk huruf O/I/L atau angka 0/1) tidak akan pernah cocok: salah biasa
  select * into r from kk_receipts
   where code_hash = encode(extensions.digest(v_code, 'sha256'), 'hex')
     and v_code ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$'
   for update;
  if not found then
    update kk_members set fails = m.fails + 1, fail_day = current_date where user_id = m.user_id;
    return jsonb_build_object('status', 'not_found', 'left', 9 - m.fails);
  end if;
  if r.voided_at is not null then return jsonb_build_object('status', 'void'); end if;
  if r.held then return jsonb_build_object('status', 'pending'); end if;
  if r.claimed_by is not null then
    return jsonb_build_object('status', 'used', 'mine', r.claimed_by = m.user_id);
  end if;
  if r.expires_at is not null and r.expires_at < now() then return jsonb_build_object('status', 'expired'); end if;
  if r.bound_phone is not null and r.bound_phone <> m.phone then
    update kk_members set fails = m.fails + 1, fail_day = current_date where user_id = m.user_id;
    return jsonb_build_object('status', 'wrong_phone', 'left', 9 - m.fails);
  end if;
  if exists (select 1 from kk_staff where user_id = r.created_by and phone = m.phone) then
    return jsonb_build_object('status', 'staff_own');
  end if;
  return kk__draw(m.user_id, r.nota);
end $$;

create or replace function public.pos_checkout_kirim(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb; v_id uuid; v_e text; v_wa text; v_kode text; v_alasan text := coalesce(nullif(p->>'kirim_lewat', ''), 'kosong');
begin
  r := pos_checkout(p);  -- semua pemeriksaan kasir/nota di sana; galat = Lunas ditolak seperti biasa
  v_id := (r->>'id')::uuid;
  if not exists (select 1 from pos_notas where id = v_id and status = 'lunas' and cashier = auth.uid()) then
    return r || '{"kirim":"uji"}';
  end if;
  begin
    v_e := pos__email(p->>'email');
    v_wa := pos__wa_hp(p->>'wa_phone');
    if v_e is not null or v_wa is not null then
      v_kode := upper(regexp_replace(coalesce(p->>'code', ''), '[\s-]', '', 'g'));
      if not exists (select 1 from kk_receipts where pos_nota_id = v_id
                       and code_hash = encode(extensions.digest(v_kode, 'sha256'), 'hex')) then
        return r || '{"kirim":"tanpa_kode"}';
      end if;
      if v_e is not null then return r || jsonb_build_object('kirim', 'email:' || pos__email_antre(v_id, v_e, v_kode)); end if;
      return r || jsonb_build_object('kirim', 'wa:' || pos__wa_antre(v_id, v_wa, v_kode, 'kasir'));
    end if;
    if exists (select 1 from pos_preorders where nota_id = v_id) then return r || '{"kirim":"online"}'; end if;
    if v_alasan not in ('menolak', 'tidak_punya', 'lainnya') then v_alasan := 'kosong'; end if;
    insert into pos_nota_lewat(nota_id, cashier, alasan, catatan)
    values (v_id, auth.uid(), v_alasan, left(regexp_replace(trim(coalesce(p->>'kirim_catatan', '')), '\s+', ' ', 'g'), 80))
    on conflict (nota_id) do nothing;
    return r || '{"kirim":"lewat"}';
  exception when others then
    return r || '{"kirim":"gagal"}';  -- kirim nota tidak boleh pernah menggagalkan Lunas
  end;
end $$;
revoke execute on function public.pos_checkout_kirim(jsonb) from public, anon;
grant execute on function public.pos_checkout_kirim(jsonb) to authenticated;

create or replace function public.kk_pesanan_saya() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('nota', r.nota, 'state', kk__nota_state(r.pos_nota_id), 'at', r.created_at) order by r.created_at desc), '[]'::jsonb)
  from kk_receipts r join kk_members m on m.user_id = auth.uid()
  where r.pos_nota_id is not null and r.voided_at is null and r.created_at > now() - interval '4 hours'
    and (r.claimed_by = m.user_id or r.bound_phone = m.phone)
$$;

create or replace function public.kk_push_tujuan(p_pos uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', l.endpoint, 'p256dh', l.p256dh, 'auth', l.auth)), '[]'::jsonb)
  from kk_receipts r join kk_members m on m.user_id = r.claimed_by or m.phone = r.bound_phone
  join kk_push_langganan l on l.member_id = m.user_id
  where r.pos_nota_id = p_pos and r.voided_at is null and r.created_at > now() - interval '4 hours'
$$;

create or replace function public.kk__kabar_calon(p_kelompok text)
returns table(member_id uuid, nama text, phone text, sisa int)
language sql stable security definer set search_path = public as $$
  with m as (
    select k.* from kk_members k
    where k.izin_kabar is true
      and (select count(*) from kk_kabar_log g where g.member_id = k.user_id and g.at > now() - interval '7 days') < 2),
  akhir as (select r.claimed_by id, max(r.claimed_at) t from kk_receipts r where r.voided_at is null and r.claimed_at is not null group by 1)
  select m.user_id, m.nickname, m.phone,
         case when p_kelompok = 'cap_hampir' then greatest(0, kk__prog('cap_target', 10) - m.cap) end
  from m left join akhir a on a.id = m.user_id
  where case p_kelompok
    when 'lama' then a.t between now() - interval '60 days' and now() - interval '14 days'
    when 'cap_hampir' then m.cap between greatest(1, kk__prog('cap_target', 10) - 2) and kk__prog('cap_target', 10) - 1
    when 'hadiah' then exists (select 1 from kk_exchanges e where e.member_id = m.user_id and e.kind in ('hadiah','bonus')
                               and e.used_at is null and e.created_at < now() - interval '14 days')
    when 'sahabat' then m.sahabat_sampai >= (now() at time zone 'Asia/Makassar')::date
    else false end
  order by m.nickname
$$;
revoke execute on function public.kk__kabar_calon(text) from public, anon, authenticated;

alter table public.kk_members drop constraint if exists kk_members_kontak;
alter table public.kk_members drop column if exists email;
alter table public.kk_members drop column if exists nama_lengkap;
alter table public.kk_members drop column if exists wa;
alter table public.kk_members alter column phone set not null;
alter table public.kk_receipts drop column if exists bound_email;
alter table public.kk_receipts drop column if exists klaim_staf;
drop function if exists public.kk__kontak(text, text);
