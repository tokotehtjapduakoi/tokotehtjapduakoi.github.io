-- Batal Tahap 15: hapus index tambahan dan kembalikan policy baca kk_* ke bentuk lama (auth.uid() per baris).
-- Aman dijalankan kapan saja; tidak menyentuh data.
do $$ declare x text[]; begin
  foreach x slice 1 in array array[['booth_sessions','theme_id'],['booth_sessions','ticket_id'],['kk_collection','card_id'],['kk_exchanges','member_id'],['kk_exchanges','used_by'],['kk_inventory','card_id'],['kk_posts','staff_id'],['kk_pulls','card_id'],['kk_receipts','claimed_by'],['kk_receipts','created_by'],['mh_results','room_id'],['mh_rooms','host'],['mj_audit','by_user'],['mj_blocks','by_user'],['mj_codes','created_by'],['mj_codes','game'],['mj_gates','updated_by'],['mj_passes','decided_by'],['mj_passes','game'],['mj_settings','updated_by'],['pos_nota_lines','variant_id'],['pos_notas','discount_id'],['pos_notas','method_id'],['pos_options','ingredient_id'],['pos_price_history','variant_id'],['pos_recipes','ingredient_id'],['pos_stock_moves','count_id'],['pos_variants','item_id']] loop
    execute format('drop index if exists public.%I', x[1] || '_' || x[2] || '_fk');
  end loop;
  foreach x slice 1 in array array[['kk_collection','member_id','kk_is_staff'],['kk_exchanges','member_id','kk_is_staff'],['kk_inventory','member_id','kk_is_staff'],['kk_members','user_id','kk_is_staff'],['kk_posts','member_id','kk_is_staff'],['kk_pulls','member_id','kk_is_staff'],['kk_staff','user_id','kk_is_owner']] loop
    if exists (select 1 from pg_policies where schemaname = 'public' and tablename = x[1] and policyname = 'baca') then
      execute format('alter policy baca on public.%I using (%I = auth.uid() or public.%I())', x[1], x[2], x[3]);
    end if;
  end loop;
end $$;
