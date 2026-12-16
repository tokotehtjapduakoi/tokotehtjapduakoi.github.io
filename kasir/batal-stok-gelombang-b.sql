-- Batal stok gelombang (b). Stok gudang digabung lagi ke karavan (total tidak berubah); hitung kru kembali ke total stok.
drop function if exists public.pos_stok_pindah(bigint, numeric, text, text);
drop function if exists public.pos_stok_hitung_gudang(jsonb);
drop function if exists public.pos_stok_jenis_set(bigint, text, boolean);
drop function if exists public.pos_stok_lokasi();
drop function if exists public.pos_stok_belanja();
drop function if exists public.pos_stok_harga_riwayat(bigint);
drop function if exists public.pos_stok_biaya_promo(date, date);
create or replace function public.pos__stock_count_apply(p_count bigint, p_items jsonb, p_allowed bigint[],
                                                         p_actor text, p_note text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare e record; v_lvl numeric; v_out jsonb := '[]'::jsonb; v_seen bigint[] := '{}';
begin
  for e in select (x->>'ingredient_id')::bigint as ing, x->>'counted' as c from jsonb_array_elements(p_items) x loop
    if e.ing is null or not (e.ing = any (p_allowed)) then raise exception 'Bahan tidak ada di daftar hitung'; end if;
    if e.ing = any (v_seen) then raise exception 'Bahan yang sama ditulis dua kali'; end if;
    if e.c is null or e.c !~ '^[0-9]+(\.[0-9]+)?$' or e.c::numeric > 1000000000 then
      raise exception 'Hitungan stok tidak valid';
    end if;
    v_seen := v_seen || e.ing;
    v_lvl := pos__stock_level(e.ing);
    insert into pos_stock_moves(ingredient_id, kind, qty, counted, count_id, by_user, source, note)
    values (e.ing, 'hitung', e.c::numeric - v_lvl, e.c::numeric, p_count, auth.uid(), p_actor, p_note);
    v_out := v_out || jsonb_build_object('ingredient_id', e.ing, 'expected', v_lvl, 'counted', e.c::numeric,
                                         'selisih', e.c::numeric - v_lvl);
  end loop;
  return v_out;
end $$;
revoke execute on function public.pos__stock_count_apply(bigint, jsonb, bigint[], text, text) from public, anon, authenticated;
drop function if exists public.pos__stock_level_lokasi(bigint, text);
drop index if exists public.pos_stock_moves_lokasi;
alter table public.pos_stock_moves drop constraint if exists pos_stock_moves_lokasi_ok;
alter table public.pos_stock_moves drop column if exists lokasi;
alter table public.pos_ingredients drop constraint if exists pos_ingredients_jenis_ok;
alter table public.pos_ingredients drop column if exists jenis, drop column if exists etalase;
