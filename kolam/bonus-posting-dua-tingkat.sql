-- Bonus posting dua tingkat (pemilik, 4 Des 2026). Jalankan SEKALI di SQL Editor Supabase Kolam Koi.
-- Isinya sama persis dengan bagian di kolam/setup.sql (menjalankan ulang setup penuh nanti tidak membatalkannya).
--   Nota >= posting_min_belanja (Rp20.000)        -> seperti dulu: es teh gratis ATAU 1 tarikan (pilihan pelanggan).
--   Nota >= posting_booth_min_belanja (Rp40.000)  -> itu + 1 tiket foto booth gaya Receipt gratis.
-- Ubah ambang:  update kk_program set value = 45000 where key = 'posting_booth_min_belanja';
-- Matikan tingkat 2 (kembali persis seperti dulu):  update kk_program set value = 0 where key = 'posting_booth_min_belanja';
-- Butuh tabel booth_tickets + fungsi booth__ticket_code (booth/setup.sql). Tanpa itu, bonus nota >= ambang ditolak dengan pesan jelas.

begin;

insert into public.kk_program values
 ('posting_booth_min_belanja',40000,'Bonus posting: nota minimal sekian (Rp) dapat tambahan 1 tiket foto booth Receipt gratis. 0 = mati')
on conflict (key) do nothing;

create or replace function public.kk_me() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m kk_members; mon timestamptz := date_trunc('month', now() at time zone 'Asia/Makassar') at time zone 'Asia/Makassar';
begin
  select * into m from kk_members where user_id = auth.uid();
  if not found then return null; end if;
  return jsonb_build_object(
    'nickname', m.nickname, 'phone', m.phone, 'show_on_board', m.show_on_board,
    'pity_sr', m.pity_sr, 'pity_ur', m.pity_ur, 'bank', m.bank, 'trx', m.trx, 'spent', m.spent,
    'inv', coalesce((select jsonb_object_agg(card_id, qty) from kk_inventory where member_id = m.user_id and qty > 0), '{}'::jsonb),
    'ever', coalesce((select jsonb_agg(card_id) from kk_collection where member_id = m.user_id), '[]'::jsonb),
    'exchanged', coalesce((select sum(points) from kk_exchanges where member_id = m.user_id), 0),
    'ex_month', coalesce((select sum(points) from kk_exchanges where member_id = m.user_id and created_at >= mon), 0),
    'skins', coalesce((select jsonb_agg(item) from kk_exchanges where member_id = m.user_id and kind = 'skin'), '[]'::jsonb),
    'vouchers', coalesce((select jsonb_agg(jsonb_build_object('nm', item, 'code', code, 'at', created_at, 'used_at', used_at) order by created_at desc)
                 from kk_exchanges where member_id = m.user_id and kind in ('hadiah','bonus')), '[]'::jsonb),
    'ref_code', m.ref_code,
    'ref_month', (select count(*) from kk_members f where f.referred_by = m.user_id and f.ref_paid and f.ref_done_at >= mon),
    'ref_total', (select count(*) from kk_members f where f.referred_by = m.user_id and f.ref_done_at is not null),
    'ref_pending', (select count(*) from kk_members f where f.referred_by = m.user_id and f.ref_done_at is null),
    'ref_max', kk__prog('ajak_maks_per_bulan', 15),
    'ref_min', kk__prog('ajak_min_belanja', 20000),
    'referred_by', (select r.nickname from kk_members r where r.user_id = m.referred_by),
    'ref_done', m.ref_done_at is not null,
    'can_use_ref', m.referred_by is null and m.trx = 0,
    'bonus_pulls', m.bonus_pulls,
    'post_today', (select count(*) from kk_posts p where p.member_id = m.user_id and p.day = (now() at time zone 'Asia/Makassar')::date),
    'post_min', kk__prog('posting_min_belanja', 20000),
    'post_booth_min', kk__prog('posting_booth_min_belanja', 0)
  );
end $$;

create or replace function public.kk_posting_status(p_phone text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m kk_members; v_day date := (now() at time zone 'Asia/Makassar')::date;
  v_min integer := kk__prog('posting_min_belanja', 20000);
  v_batas timestamptz := (date_trunc('day', now() at time zone 'Asia/Makassar') - make_interval(days => kk__prog('posting_maks_hari', 3) - 1)) at time zone 'Asia/Makassar';
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  select * into m from kk_members where phone = p_phone;
  if not found then return null; end if;
  return jsonb_build_object('nickname', m.nickname, 'phone', m.phone, 'min', v_min, 'hari', kk__prog('posting_maks_hari', 3),
    'booth_min', kk__prog('posting_booth_min_belanja', 0),
    'today', (select count(*) from kk_posts where member_id = m.user_id and day = v_day) >= kk__prog('posting_per_hari', 1),
    'nota', coalesce((select jsonb_agg(jsonb_build_object('nota', r.nota, 'total', r.total, 'at', r.claimed_at) order by r.claimed_at desc)
              from kk_receipts r where r.claimed_by = m.user_id and r.total >= v_min and r.claimed_at >= v_batas
               and r.voided_at is null
               and not exists (select 1 from kk_posts p where p.nota = r.nota)), '[]'::jsonb));
end $$;

create or replace function public.kk_posting_bonus(p_phone text, p_choice text, p_nota text, p_link text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare m kk_members; r kk_receipts; v_code text; v_day date := (now() at time zone 'Asia/Makassar')::date; v_n integer;
  v_min integer := kk__prog('posting_min_belanja', 20000);
  v_booth integer := kk__prog('posting_booth_min_belanja', 0); v_tiket text;
  v_batas timestamptz := (date_trunc('day', now() at time zone 'Asia/Makassar') - make_interval(days => kk__prog('posting_maks_hari', 3) - 1)) at time zone 'Asia/Makassar';
begin
  if not kk_owner_mfa() then raise exception 'Bonus posting hanya diterbitkan pemilik'; end if;
  if p_choice not in ('esteh','tarik') then raise exception 'Pilih es teh atau tarikan'; end if;
  select * into m from kk_members where phone = p_phone for update;
  if not found then raise exception 'Nomor itu belum terdaftar sebagai member'; end if;
  -- sama seperti klaim nota: staf tidak memberi bonus ke nomornya sendiri
  if exists (select 1 from kk_staff where user_id = auth.uid() and phone = m.phone) then
    raise exception 'Bonus posting untuk nomor sendiri tidak bisa diberikan sendiri';
  end if;
  select count(*) into v_n from kk_posts where member_id = m.user_id and day = v_day;
  if v_n >= kk__prog('posting_per_hari', 1) then raise exception '% sudah dapat bonus posting hari ini', m.nickname; end if;
  select * into r from kk_receipts where nota = upper(trim(coalesce(p_nota, ''))) for update;
  if not found or r.claimed_by is distinct from m.user_id then raise exception 'Nota itu bukan milik %', m.nickname; end if;
  if r.voided_at is not null then raise exception 'Nota % sudah dibatalkan', r.nota; end if;
  if r.total < v_min then raise exception 'Nota % di bawah minimal belanja', r.nota; end if;
  if r.claimed_at < v_batas then raise exception 'Nota % sudah lewat batas hari', r.nota; end if;
  if exists (select 1 from kk_posts p where p.nota = r.nota) then raise exception 'Nota % sudah dipakai untuk bonus posting', r.nota; end if;
  -- Tingkat 2: nota >= posting_booth_min_belanja (0 = mati) dapat tambahan 1 tiket foto booth gaya Receipt.
  if v_booth > 0 and r.total >= v_booth and to_regclass('public.booth_tickets') is null then
    raise exception 'Fitur iPadBooth belum aktif di database';
  end if;
  insert into kk_posts(member_id, day, choice, link, staff_id, nota) values (m.user_id, v_day, p_choice, left(coalesce(trim(p_link), ''), 300), auth.uid(), r.nota);
  if p_choice = 'esteh' then
    v_code := kk__give_bonus(m.user_id, 'Es teh gratis · bonus posting');
  else
    update kk_members set bonus_pulls = bonus_pulls + 1 where user_id = m.user_id;
  end if;
  if v_booth > 0 and r.total >= v_booth then
    insert into booth_tickets(code, method, status, member_id, created_by, layouts, note)
    values (booth__ticket_code(), 'voucher', 'siap', m.user_id, auth.uid(), array['receipt'], 'Bonus posting · Receipt')
    returning code into v_tiket;
  end if;
  return jsonb_build_object('nickname', m.nickname, 'choice', p_choice, 'code', v_code, 'nota', r.nota, 'booth_code', v_tiket);
end $$;

commit;
