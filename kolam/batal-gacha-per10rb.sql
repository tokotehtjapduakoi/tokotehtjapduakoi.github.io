-- Membatalkan kolam/gacha-per10rb.sql: tarikan kembali 20rb=1, 45rb=2, 60rb=3, 80rb=4, 100rb=5; peluang 3%/17%, jaminan 10/40.
-- Kartu & poin yang sudah didapat member tetap. Hitungan jaminan (pity) member tetap berjalan dari angkanya sekarang.
delete from public.kk_tiers;
insert into public.kk_tiers values (20000,1),(45000,2),(60000,3),(80000,4),(100000,5);
create or replace function public.kk__pulls(p_member uuid, p_n integer, p_nota text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m kk_members; t text; x float8; c text; cards text[] := '{}'; v_secret boolean := false;
begin
  select * into m from kk_members where user_id = p_member for update;
  for i in 1..p_n loop
    m.pity_sr := m.pity_sr + 1; m.pity_ur := m.pity_ur + 1;
    if m.pity_ur >= 40 then t := 'UR';
    elsif m.pity_sr >= 10 then t := case when random() < 0.03 / 0.20 then 'UR' else 'SR' end;
    else x := random(); t := case when x < 0.03 then 'UR' when x < 0.20 then 'SR' else 'R' end;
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
drop function if exists public.kk__susun_tiers();
delete from public.kk_program where key in ('gacha_per','gacha_bonus_min','gacha_bonus','gacha_maks','gacha_ur_permil','gacha_sr_permil','gacha_pity_sr','gacha_pity_ur');
