-- =====================================================================
-- KOLAM KOI: GACHA PER Rp10.000 (15 Des 2026, RANCANGAN, menunggu "oke naik" pemilik)
-- Jalankan SETELAH kolam/setup.sql. Aman diulang. Batal: kolam/batal-gacha-per10rb.sql.
--
-- Kata pemilik: "cap itu cuman bisa di dapat 1 kali sehari ... tapi kalau gacha koi dia tergantung pembelanjaan",
-- "kita kasih per 10 ribu tarikannya terus kalau transaksi 100 ribu minimal dapat ekstra 1 tarikan",
-- "Kita kurangin kesempatan yang rare dan super rare".
--
-- Aturan: tiap gacha_per (Rp10.000) = 1 tarikan; tiap kelipatan gacha_bonus_min (Rp100.000) dapat +gacha_bonus (1);
-- maksimal gacha_maks (33 = nota Rp300.000) per nota. Disimpan sebagai baris kk_tiers (10rb=1 ... 100rb=11 ... 200rb=22 ... 300rb=33),
-- jadi Kasir (nota), perk poin ganda, dan halaman member otomatis ikut tanpa diubah.
-- Peluang & jaminan dipindah dari angka tetap ke kk_program (permil = per 1000):
--   gacha_ur_permil 10 (1%), gacha_sr_permil 60 (6%), gacha_pity_sr 25, gacha_pity_ur 100 (pemilik 15 Des: SR 6%, UR 1%, jaminan SR 25, +1 tiap kelipatan Rp100rb, batas nota Rp300rb = 33 tarikan, nota 10rb boleh tanpa cap).
-- Ubah angka: update kk_program, lalu (khusus aturan tarikan) select kk__susun_tiers();
-- =====================================================================

insert into public.kk_program(key, value, note) values
  ('gacha_per', 10000, 'Gacha: tiap kelipatan Rp ini = 1 tarikan'),
  ('gacha_bonus_min', 100000, 'Gacha: tiap kelipatan Rp ini dapat tarikan tambahan'),
  ('gacha_bonus', 1, 'Gacha: jumlah tarikan tambahan untuk nota besar'),
  ('gacha_maks', 33, 'Gacha: maksimal tarikan per nota'),
  ('gacha_ur_permil', 10, 'Gacha: peluang Ultra Rare per 1000 tarikan (10 = 1%)'),
  ('gacha_sr_permil', 60, 'Gacha: peluang Super Rare per 1000 tarikan (60 = 6%)'),
  ('gacha_pity_sr', 25, 'Gacha: Super Rare dijamin paling lambat tarikan ke-'),
  ('gacha_pity_ur', 100, 'Gacha: Ultra Rare dijamin paling lambat tarikan ke-')
on conflict (key) do nothing;

-- Tabel tarikan disusun ulang dari aturan di atas.
create or replace function public.kk__susun_tiers() returns void
language plpgsql security definer set search_path = public as $$
declare v_per int := greatest(1000, kk__prog('gacha_per', 10000)); v_bmin int := kk__prog('gacha_bonus_min', 100000);
  v_b int := greatest(0, kk__prog('gacha_bonus', 1)); v_maks int := greatest(1, kk__prog('gacha_maks', 33)); i int := 1; n int;
begin
  delete from kk_tiers;
  loop
    n := least(v_maks, i + (i * v_per / greatest(1, v_bmin)) * v_b);   -- +bonus tiap kelipatan Rp100rb
    insert into kk_tiers(min_total, pulls) values (i * v_per, n) on conflict (min_total) do update set pulls = excluded.pulls;
    exit when n >= v_maks or i >= 200;
    i := i + 1;
  end loop;
end $$;
revoke execute on function public.kk__susun_tiers() from public, anon, authenticated;
select public.kk__susun_tiers();

-- kk__pulls dari setup.sql, angka peluang & jaminan dibaca dari kk_program.
create or replace function public.kk__pulls(p_member uuid, p_n integer, p_nota text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m kk_members; t text; x float8; c text; cards text[] := '{}'; v_secret boolean := false;
  v_ur float8 := kk__prog('gacha_ur_permil', 30) / 1000.0; v_sr float8 := kk__prog('gacha_sr_permil', 170) / 1000.0;
  v_psr int := greatest(1, kk__prog('gacha_pity_sr', 10)); v_pur int := greatest(1, kk__prog('gacha_pity_ur', 40));
begin
  select * into m from kk_members where user_id = p_member for update;
  for i in 1..p_n loop
    m.pity_sr := m.pity_sr + 1; m.pity_ur := m.pity_ur + 1;
    if m.pity_ur >= v_pur then t := 'UR';
    elsif m.pity_sr >= v_psr then t := case when random() < v_ur / nullif(v_ur + v_sr, 0) then 'UR' else 'SR' end;
    else x := random(); t := case when x < v_ur then 'UR' when x < v_ur + v_sr then 'SR' else 'R' end;
    end if;
    if t <> 'R' then m.pity_sr := 0; end if;
    if t = 'UR' then m.pity_ur := 0; end if;
    select id into c from kk_cards d2 where d2.tier = t and not d2.secret order by random() limit 1;
    cards := cards || c;
    insert into kk_pulls(member_id, nota, card_id, tier) values (m.user_id, p_nota, c, t);
    insert into kk_inventory(member_id, card_id, qty) values (m.user_id, c, 1)
      on conflict (member_id, card_id) do update set qty = kk_inventory.qty + 1;
    insert into kk_collection(member_id, card_id) values (m.user_id, c) on conflict do nothing;
  end loop;

  -- kartu rahasia: terbuka saat ke-12 koi biasa pernah dimiliki
  if (select count(*) from kk_collection k join kk_cards d on d.id = k.card_id where k.member_id = m.user_id and not d.secret)
       = (select count(*) from kk_cards d2 where not d2.secret)
     and not exists (select 1 from kk_collection k join kk_cards d on d.id = k.card_id where k.member_id = m.user_id and d.secret) then
    for c in select d2.id from kk_cards d2 where d2.secret loop
      insert into kk_inventory(member_id, card_id, qty) values (m.user_id, c, 1)
        on conflict (member_id, card_id) do update set qty = kk_inventory.qty + 1;
      insert into kk_collection(member_id, card_id) values (m.user_id, c) on conflict do nothing;
      v_secret := true;
    end loop;
  end if;
  update kk_members set pity_sr = m.pity_sr, pity_ur = m.pity_ur where user_id = m.user_id;
  return jsonb_build_object('cards', to_jsonb(cards), 'secret', v_secret);
end $$;
revoke execute on function public.kk__pulls(uuid, integer, text) from public, anon, authenticated;
