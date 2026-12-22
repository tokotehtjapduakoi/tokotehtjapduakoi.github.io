-- Stok gelombang (f) · Laporan bahan saat buka (keputusan pemilik 18 Des 2026, KEPUTUSAN.md).
-- 1. Daftar timbang buka = SEMUA bahan aktif (bahan, kemasan, cadangan). Pemilik mematikan per bahan lewat centang
--    "Ditimbang saat buka" (kolom kunci, kini bawaan true). Pilihan otomatis "5 bahan teratas" dibuang.
-- 2. Bahan yang benar-benar tidak bisa ditimbang boleh dilewati dengan alasan; tercatat (pos_stock_skips) dan tampil ke pemilik.
-- 3. HP dalam Mode uji: laporan diterima tapi TIDAK ditulis ke stok (balasan {ok, uji:true}).
-- Kasir tetap tidak bisa jualan sebelum laporan selesai (layar kru: chat Kasir). Kru tidak melihat angka seharusnya.
-- Jalankan SETELAH stok-gelombang-c.sql. Aman diulang. Batal: batal-stok-gelombang-f.sql.

alter table public.pos_ingredients alter column kunci set default true;
-- Sekali saja: bila pemilik belum pernah memilih bahan kunci, semua bahan aktif ikut ditimbang.
update public.pos_ingredients set kunci = true
 where active and not exists (select 1 from public.pos_ingredients where kunci);

create table if not exists public.pos_stock_skips (
  id bigserial primary key,
  count_id bigint not null references public.pos_stock_counts(id),
  ingredient_id bigint not null references public.pos_ingredients(id),
  alasan text not null check (alasan in ('timbangan rusak', 'tidak ada di karavan', 'lainnya')),
  catatan text not null default '' check (char_length(catatan) <= 120),
  by_user uuid not null,
  at timestamptz not null default now(),
  unique (count_id, ingredient_id)
);
alter table public.pos_stock_skips enable row level security;
revoke all on public.pos_stock_skips from public, anon, authenticated;
revoke all on sequence public.pos_stock_skips_id_seq from public, anon, authenticated;

create or replace function public.pos__stok_kunci() returns bigint[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(id order by id), '{}') from pos_ingredients where active and kunci
$$;
revoke execute on function public.pos__stok_kunci() from public, anon, authenticated;

-- Daftar kru: dikelompokkan per jenis (kemasan & cadangan dulu, lalu bahan), tanpa angka apa pun.
create or replace function public.pos_stok_buka_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_shift bigint;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  select id into v_shift from pos_shifts where cashier = auth.uid() and closed_at is null order by opened_at desc, id desc limit 1;
  return jsonb_build_object('sudah', exists (select 1 from pos_stock_counts where shift_id = v_shift and kind = 'buka'),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'unit', i.unit, 'jenis', i.jenis)
                         order by case i.jenis when 'kemasan' then 0 when 'cadangan' then 1 else 2 end, coalesce(i.urut_hitung, 50), i.name, i.id)
                       from pos_ingredients i where i.id = any (pos__stok_kunci())), '[]'),
    'alasan', '["timbangan rusak","tidak ada di karavan","lainnya"]'::jsonb);
end $$;

-- p_items: [{ingredient_id, counted, at?}] atau [{ingredient_id, lewati: alasan, catatan?}]. Semua bahan di daftar wajib ada.
create or replace function public.pos_stok_hitung_buka(p_items jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_shift pos_shifts; v_count bigint; v_list bigint[] := pos__stok_kunci(); v_rows jsonb; v_isi jsonb; v_lewat jsonb; v_ids bigint[];
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  select * into v_shift from pos_shifts where cashier = auth.uid() and closed_at is null order by opened_at desc, id desc limit 1;
  if v_shift.id is null then raise exception 'Tidak ada shift terbuka'; end if;
  if not pos_device_ok(v_shift.device) then raise exception 'Perangkat belum disetujui pemilik'; end if;
  if cardinality(v_list) = 0 then raise exception 'Belum ada bahan untuk dihitung'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'Isi hitungan semua bahan'; end if;
  select coalesce(jsonb_agg(x), '[]') into v_isi from jsonb_array_elements(p_items) x where not (x ? 'lewati');
  select coalesce(jsonb_agg(x), '[]') into v_lewat from jsonb_array_elements(p_items) x where x ? 'lewati';
  if exists (select 1 from jsonb_array_elements(v_lewat) x where coalesce(x->>'lewati', '') not in ('timbangan rusak', 'tidak ada di karavan', 'lainnya')
               or (x->>'lewati' = 'lainnya' and char_length(btrim(coalesce(x->>'catatan', ''))) < 3)
               or char_length(coalesce(x->>'catatan', '')) > 120) then
    raise exception 'Pilih alasan bahan yang dilewati (untuk "lainnya" tulis singkat)';
  end if;
  select array_agg(distinct (x->>'ingredient_id')::bigint) into v_ids from jsonb_array_elements(p_items) x
   where (x->>'ingredient_id') ~ '^[0-9]{1,18}$' and (x->>'ingredient_id')::bigint = any (v_list);
  if coalesce(cardinality(v_ids), 0) < cardinality(v_list) or jsonb_array_length(p_items) <> cardinality(v_ids) then
    raise exception 'Isi hitungan semua bahan';
  end if;
  -- Mode uji (pemilik menyalakan di HP ini): laporan diterima, stok asli tidak disentuh.
  if exists (select 1 from pos_devices where id = v_shift.device and test_until > now()) then
    return jsonb_build_object('ok', true, 'uji', true);
  end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_stock', 0));
  if exists (select 1 from pos_stock_counts where shift_id = v_shift.id and kind = 'buka') then
    return jsonb_build_object('ok', true, 'ulang', true);  -- kiriman ulang dari HP (sinyal buruk): tidak dobel
  end if;
  insert into pos_stock_counts(shift_id, by_user, kind) values (v_shift.id, auth.uid(), 'buka') returning id into v_count;
  v_rows := pos__stock_count_apply(v_count, v_isi, v_list, 'app', 'hitung buka');
  insert into pos_stock_skips(count_id, ingredient_id, alasan, catatan, by_user)
  select v_count, (x->>'ingredient_id')::bigint, x->>'lewati', btrim(coalesce(x->>'catatan', '')), auth.uid() from jsonb_array_elements(v_lewat) x;
  perform pos__audit('pos_stock_counts', v_count::text, 'hitung', null,
    jsonb_build_object('kind', 'buka', 'shift_id', v_shift.id, 'items', v_rows, 'lewati', v_lewat));
  return jsonb_build_object('ok', true);
end $$;

-- Pemilik/Claude: bahan yang dilewati kru saat buka (default 14 hari terakhir), terbaru dulu.
create or replace function public.pos_stok_lewati(p_hari int default 14) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform pos__stock_actor();
  return coalesce((select jsonb_agg(jsonb_build_object('at', s.at, 'bahan', i.name, 'alasan', s.alasan, 'catatan', s.catatan,
      'oleh', coalesce((select name from kk_staff where user_id = s.by_user), '')) order by s.at desc)
    from pos_stock_skips s join pos_ingredients i on i.id = s.ingredient_id
    where s.at > now() - make_interval(days => least(greatest(coalesce(p_hari, 14), 1), 90))), '[]');
end $$;

revoke execute on function public.pos_stok_buka_list(), public.pos_stok_hitung_buka(jsonb), public.pos_stok_lewati(int) from public, anon;
grant execute on function public.pos_stok_buka_list(), public.pos_stok_hitung_buka(jsonb) to authenticated;
grant execute on function public.pos_stok_lewati(int) to authenticated, service_role;
