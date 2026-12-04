-- Hadiah booth gaya Receipt (permintaan pemilik 4 Des 2026). Jalankan SEKALI di SQL Editor Supabase Kolam Koi,
-- SETELAH booth/setup.sql pernah dijalankan. Isinya sama persis dengan bagian di booth/setup.sql & kolam/setup.sql,
-- jadi menjalankan ulang setup penuh nanti tidak membatalkan perubahan ini.
--
-- 1) Tukar poin -> tiket booth hanya untuk gaya Receipt (Struk Kenangan). Tiket QRIS/kasir/voucher pemilik tidak berubah.
--    Batalkan:  update booth_settings set poin_receipt = false where id = 1;
-- 2) Bonus posting / tag @tokoteh.tjapduakoi -> tiket foto booth Receipt (bukan es teh / tarikan). Syarat lama tetap.
--    Batalkan:  update kk_program set value = 0 where key = 'posting_hadiah_booth';

begin;

alter table public.booth_settings add column if not exists poin_receipt boolean not null default true;

insert into public.kk_program values
 ('posting_hadiah_booth',1,'1 = hadiah bonus posting berupa tiket foto booth Receipt; 0 = voucher es teh / tarikan kartu (lama)')
on conflict (key) do nothing;

alter table public.kk_posts drop constraint if exists kk_posts_choice_check;
alter table public.kk_posts add constraint kk_posts_choice_check check (choice in ('esteh','tarik','booth'));

create or replace function public.booth_member() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m kk_members; st booth_settings;
begin
  select * into m from kk_members where user_id = auth.uid();
  if m.user_id is null then raise exception 'Masuk sebagai member Kolam Koi dulu'; end if;
  select * into st from booth_settings where id = 1;
  return jsonb_build_object(
    'pay', jsonb_build_object('enabled', st.pay_enabled, 'points', st.pay_points, 'qris', st.pay_qris,
                              'price_points', st.price_points, 'price_rupiah', st.price_rupiah, 'poin_receipt', st.poin_receipt),
    'produk', booth__produk(false),
    'nickname', m.nickname, 'bank', m.bank,
    'cards', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'tier', c.tier, 'qty', i.qty)
                                         order by array_position(array['R','SR','UR'], c.tier), c.id)
                         from kk_inventory i join kk_cards c on c.id = i.card_id
                        where i.member_id = m.user_id and i.qty > 0), '[]'::jsonb),
    'tickets', coalesce((select jsonb_agg(booth__ticket_out(t) order by t.created_at desc)
                           from (select * from booth_tickets where member_id = m.user_id
                                  order by created_at desc limit 20) t), '[]'::jsonb));
end $$;

create or replace function public.booth_buy_points(p_cards jsonb, p_variant bigint default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m kk_members; st booth_settings; k text; q int; have int; v_tier text; pts int; t booth_tickets;
        pt jsonb := '{"R":1,"SR":5,"UR":25}'; v_harga int; v_gaya text[]; v_nama text := '';
begin
  select * into st from booth_settings where id = 1;
  if not (st.pay_enabled and st.pay_points) then raise exception 'Tukar poin untuk booth sedang ditutup'; end if;
  -- Saklar poin_receipt: tukar poin hanya untuk produk yang gayanya Receipt saja. Aplikasi lama (tanpa produk) dapat produk Receipt.
  if st.poin_receipt then
    if p_variant is null then
      select (x->>'id')::bigint into p_variant from jsonb_array_elements(booth__produk(false)) x
       where x->'layouts' = '["receipt"]'::jsonb order by (x->>'price')::int limit 1;
    elsif booth__gaya_varian(p_variant) is distinct from array['receipt'] then
      raise exception 'Tukar poin khusus foto booth Receipt (Struk Kenangan)';
    end if;
  end if;
  -- Harga poin per produk (Pemilik Booth -> Atur). Tanpa produk (aplikasi lama) = harga poin umum, semua gaya.
  v_harga := st.price_points;
  if p_variant is not null then
    select x->>'name', (x->>'points')::int into v_nama, v_harga from jsonb_array_elements(booth__produk(false)) x
     where (x->>'id')::bigint = p_variant;
    if v_harga is null then raise exception 'Produk booth ini tidak dijual'; end if;
    v_gaya := booth__gaya_varian(p_variant);
  end if;
  if st.poin_receipt and v_gaya is null then v_gaya := array['receipt']; v_nama := 'Receipt'; end if;
  select * into m from kk_members where user_id = auth.uid() for update;
  if not found then raise exception 'Masuk sebagai member Kolam Koi dulu'; end if;
  if p_cards is not null and jsonb_typeof(p_cards) <> 'object' then raise exception 'Data kartu tidak sah'; end if;
  pts := m.bank;
  for k, q in select key, (value)::int from jsonb_each_text(coalesce(p_cards, '{}'::jsonb)) loop
    if q < 0 then raise exception 'Jumlah kartu tidak valid'; end if;
    if q = 0 then continue; end if;
    select tier into v_tier from kk_cards where id = k;
    if v_tier is null then raise exception 'Kartu tidak dikenal'; end if;
    select i.qty into have from kk_inventory i where i.member_id = m.user_id and i.card_id = k for update;
    if coalesce(have, 0) < q then raise exception 'Kartu % tidak cukup', k; end if;
    pts := pts + q * (pt->>v_tier)::int;
  end loop;
  if pts < v_harga then raise exception 'Poin belum cukup'; end if;
  for k, q in select key, (value)::int from jsonb_each_text(coalesce(p_cards, '{}'::jsonb)) loop
    if q > 0 then update kk_inventory set qty = qty - q where member_id = m.user_id and card_id = k; end if;
  end loop;
  update kk_members set bank = pts - v_harga where user_id = m.user_id;
  insert into booth_tickets(code, method, status, member_id, points, cards, created_by, layouts, note)
  values (booth__ticket_code(), 'poin', 'siap', m.user_id, v_harga, coalesce(p_cards, '{}'::jsonb), auth.uid(), v_gaya, v_nama)
  returning * into t;
  return booth__ticket_out(t) || jsonb_build_object('bank', pts - v_harga);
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
    'booth', kk__prog('posting_hadiah_booth', 1) = 1,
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
  v_batas timestamptz := (date_trunc('day', now() at time zone 'Asia/Makassar') - make_interval(days => kk__prog('posting_maks_hari', 3) - 1)) at time zone 'Asia/Makassar';
begin
  if not kk_owner_mfa() then raise exception 'Bonus posting hanya diterbitkan pemilik'; end if;
  if p_choice not in ('esteh','tarik','booth') then raise exception 'Pilihan hadiah tidak dikenal'; end if;
  -- Saklar kk_program.posting_hadiah_booth: 1 = hadiah hanya tiket foto booth Receipt, 0 = es teh / tarikan (lama).
  if kk__prog('posting_hadiah_booth', 1) = 1 then
    if p_choice <> 'booth' then raise exception 'Hadiah posting sekarang tiket foto booth Receipt. Muat ulang halaman admin.'; end if;
    if to_regclass('public.booth_tickets') is null then raise exception 'Fitur iPadBooth belum aktif di database'; end if;
  elsif p_choice = 'booth' then raise exception 'Hadiah posting berupa tiket booth sedang dimatikan';
  end if;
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
  insert into kk_posts(member_id, day, choice, link, staff_id, nota) values (m.user_id, v_day, p_choice, left(coalesce(trim(p_link), ''), 300), auth.uid(), r.nota);
  if p_choice = 'booth' then
    insert into booth_tickets(code, method, status, member_id, created_by, layouts, note)
    values (booth__ticket_code(), 'voucher', 'siap', m.user_id, auth.uid(), array['receipt'], 'Bonus posting · Receipt')
    returning code into v_code;
  elsif p_choice = 'esteh' then
    v_code := kk__give_bonus(m.user_id, 'Es teh gratis · bonus posting');
  else
    update kk_members set bonus_pulls = bonus_pulls + 1 where user_id = m.user_id;
  end if;
  return jsonb_build_object('nickname', m.nickname, 'choice', p_choice, 'code', v_code, 'nota', r.nota);
end $$;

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
    'post_booth', kk__prog('posting_hadiah_booth', 1) = 1
  );
end $$;

commit;
