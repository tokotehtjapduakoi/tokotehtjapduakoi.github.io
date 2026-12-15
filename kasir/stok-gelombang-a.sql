-- Stok bahan gelombang (a): terima barang lewat draf (saran 2, 16, 17, 19).
-- Alur: Claude (kunci service) atau pemilik membuat DRAF dari foto nota -> stok belum berubah.
--       Pemilik (MFA) menekan Setujui -> pergerakan 'masuk' per baris + harga per satuan diperbarui
--       (rata-rata tertimbang stok lama + belanja baru, belanja diberi buffer 8%).
-- Merek -> satu bahan: setiap merek yang disetujui diingat (pos_ingredient_aliases), jadi draf berikutnya
-- dengan merek yang sama langsung menunjuk bahan yang benar.
-- Dijalankan SETELAH kasir/setup.sql. Tidak mengubah tabel lama selain menambah baris pergerakan saat disetujui.
-- Batalkan: kasir/batal-stok-gelombang-a.sql.

create table if not exists public.pos_ingredient_aliases(
  alias text primary key check (alias = lower(trim(alias)) and length(alias) between 2 and 80),
  ingredient_id bigint not null references public.pos_ingredients(id),
  at timestamptz not null default now()
);

create table if not exists public.pos_stock_drafts(
  id bigserial primary key,
  toko text not null check (length(toko) between 1 and 80),
  tanggal date not null,
  foto_path text,
  catatan text check (catatan is null or length(catatan) <= 300),
  baris jsonb not null check (jsonb_typeof(baris) = 'array'),
  status text not null default 'draf' check (status in ('draf','disetujui','ditolak')),
  source text not null check (source in ('app','claude')),
  dibuat_at timestamptz not null default now(),
  diputus_at timestamptz,
  diputus_oleh uuid,
  total int,
  dompet_dicatat boolean not null default false
);
create index if not exists pos_stock_drafts_status on public.pos_stock_drafts(status, dibuat_at desc);

-- Saran 61: cara hitung harga per satuan saat belanja disetujui. 'rata' = rata-rata tertimbang (bawaan), 'terakhir' = harga beli terakhir.
alter table public.pos_settings add column if not exists hpp_cara text not null default 'rata';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'pos_settings_hpp_cara_ok') then
    alter table public.pos_settings add constraint pos_settings_hpp_cara_ok check (hpp_cara in ('rata','terakhir'));
  end if;
end $$;

alter table public.pos_ingredient_aliases enable row level security;
alter table public.pos_stock_drafts enable row level security;
revoke all on table public.pos_ingredient_aliases, public.pos_stock_drafts from public, anon, authenticated;
revoke all on sequence public.pos_stock_drafts_id_seq from public, anon, authenticated;
grant select, insert, update, delete on table public.pos_ingredient_aliases, public.pos_stock_drafts to service_role;
grant usage, select on sequence public.pos_stock_drafts_id_seq to service_role;

-- Periksa & rapikan baris draf. Mengembalikan baris bersih; menolak yang tidak masuk akal.
-- Baris: {bahan_id | nama_baru + satuan, merek, kemasan, jumlah_kemasan, isi_per_kemasan, harga_total}
--   isi_per_kemasan dalam SATUAN DASAR bahan (g/ml/pcs/porsi), mis. 1 kaleng SKM = 490 (g).
create or replace function public.pos__draf_baris(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare x jsonb; v_out jsonb := '[]'; v_ing bigint; v_nama text; v_sat text; v_merek text; v_kem text;
  v_jml numeric; v_isi numeric; v_harga numeric; n int := 0; v_num text := '^[0-9]+(\.[0-9]+)?$';
begin
  if jsonb_typeof(p) is distinct from 'array' or jsonb_array_length(p) = 0 then raise exception 'Isi minimal satu baris barang'; end if;
  if jsonb_array_length(p) > 60 then raise exception 'Terlalu banyak baris (maksimal 60)'; end if;
  for x in select * from jsonb_array_elements(p) loop
    n := n + 1;
    if jsonb_typeof(x) <> 'object' then raise exception 'Baris % tidak valid', n; end if;
    v_ing := case when x ? 'bahan_id' and x->>'bahan_id' ~ '^[0-9]{1,18}$' then (x->>'bahan_id')::bigint end;
    v_nama := nullif(trim(coalesce(x->>'nama_baru', '')), '');
    v_sat := nullif(trim(coalesce(x->>'satuan', '')), '');
    v_merek := nullif(lower(trim(coalesce(x->>'merek', ''))), '');
    v_kem := left(nullif(trim(coalesce(x->>'kemasan', '')), ''), 30);
    -- merek yang pernah disetujui menunjuk bahannya
    if v_ing is null and v_nama is null and v_merek is not null then
      select ingredient_id into v_ing from pos_ingredient_aliases where alias = v_merek;
    end if;
    if v_ing is not null then
      if not exists (select 1 from pos_ingredients where id = v_ing) then raise exception 'Baris %: bahan tidak ada', n; end if;
      v_nama := null; v_sat := (select unit from pos_ingredients where id = v_ing);
    elsif v_nama is not null then
      if length(v_nama) > 60 then raise exception 'Baris %: nama terlalu panjang', n; end if;
      if v_sat is null or v_sat not in ('g','ml','pcs','porsi') then raise exception 'Baris %: satuan harus g, ml, pcs, atau porsi', n; end if;
    else
      raise exception 'Baris %: pilih bahan atau tulis nama bahan baru', n;
    end if;
    if v_merek is not null and length(v_merek) > 80 then raise exception 'Baris %: merek terlalu panjang', n; end if;
    if coalesce(x->>'jumlah_kemasan', '') !~ v_num or coalesce(x->>'isi_per_kemasan', '') !~ v_num then
      raise exception 'Baris %: jumlah dan isi kemasan harus angka', n;
    end if;
    v_jml := (x->>'jumlah_kemasan')::numeric; v_isi := (x->>'isi_per_kemasan')::numeric;
    if v_jml <= 0 or v_jml > 100000 or v_isi <= 0 or v_isi > 1000000 then raise exception 'Baris %: jumlah tidak masuk akal', n; end if;
    v_harga := case when x->>'harga_total' ~ '^[0-9]{1,11}$' then (x->>'harga_total')::numeric end;
    if x ? 'harga_total' and x->>'harga_total' is not null and v_harga is null then raise exception 'Baris %: harga harus rupiah bulat', n; end if;
    v_out := v_out || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
      'bahan_id', v_ing, 'nama_baru', v_nama, 'satuan', v_sat, 'merek', v_merek, 'kemasan', v_kem,
      'jumlah_kemasan', v_jml, 'isi_per_kemasan', v_isi, 'harga_total', v_harga)));
  end loop;
  return v_out;
end $$;
revoke execute on function public.pos__draf_baris(jsonb) from public, anon, authenticated;

-- Jalur Claude (nomor 16): buat draf terima barang. Pemilik juga boleh. Stok TIDAK berubah.
-- p = {toko, tanggal (YYYY-MM-DD), foto_path?, catatan?, baris:[...]}
create or replace function public.pos_stok_draf_tambah(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_actor text := pos__stock_actor(); v_foto text := nullif(trim(coalesce(p->>'foto_path', '')), '');
  v_baris jsonb; v_id bigint; v_tgl date;
begin
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'Data draf tidak valid'; end if;
  if length(trim(coalesce(p->>'toko', ''))) not between 1 and 80 then raise exception 'Tulis nama toko (maksimal 80 huruf)'; end if;
  if coalesce(p->>'tanggal', '') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Tanggal harus YYYY-MM-DD'; end if;
  v_tgl := (p->>'tanggal')::date;
  if v_tgl > (now() at time zone 'Asia/Makassar')::date + 1 or v_tgl < '2024-01-01' then raise exception 'Tanggal tidak masuk akal'; end if;
  if length(coalesce(p->>'catatan', '')) > 300 then raise exception 'Catatan terlalu panjang (maksimal 300 huruf)'; end if;
  if v_foto is not null and not pos__stock_photo_ok(v_foto, v_actor) then raise exception 'Foto nota tidak ditemukan'; end if;
  v_baris := pos__draf_baris(p->'baris');
  insert into pos_stock_drafts(toko, tanggal, foto_path, catatan, baris, source)
  values (trim(p->>'toko'), v_tgl, v_foto, nullif(trim(coalesce(p->>'catatan', '')), ''), v_baris, v_actor)
  returning id into v_id;
  perform pos__audit('pos_stock_drafts', v_id::text, 'draf', null, jsonb_build_object('toko', trim(p->>'toko'), 'baris', v_baris));
  return jsonb_build_object('id', v_id, 'baris', v_baris);
end $$;

-- Pemilik mengubah baris draf sebelum menyetujui (mis. menunjuk bahan yang sudah ada).
create or replace function public.pos_stok_draf_ubah(p_id bigint, p_baris jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_old jsonb; v_baris jsonb;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  select baris into v_old from pos_stock_drafts where id = p_id and status in ('draf','dipesan') for update;
  if not found then raise exception 'Draf tidak ada atau sudah diputus'; end if;
  v_baris := pos__draf_baris(p_baris);
  update pos_stock_drafts set baris = v_baris where id = p_id;
  perform pos__audit('pos_stock_drafts', p_id::text, 'ubah', jsonb_build_object('baris', v_old), jsonb_build_object('baris', v_baris));
  return v_baris;
end $$;

-- Daftar draf {hpp_cara, draf:[...]}: yang menunggu dulu, lalu 20 terakhir yang sudah diputus. Pemilik atau Claude.
create or replace function public.pos_stok_draf_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform pos__stock_actor();
  return jsonb_build_object('hpp_cara', (select hpp_cara from pos_settings where id = 1), 'draf', coalesce((select jsonb_agg(to_jsonb(d) - 'diputus_oleh' order by d.status in ('disetujui','ditolak'), d.dibuat_at desc)
    from (select * from pos_stock_drafts where status in ('draf','dipesan')
          union all
          (select * from pos_stock_drafts where status in ('disetujui','ditolak') order by diputus_at desc limit 20)) d), '[]'));
end $$;

-- Setujui (HANYA pemilik dengan MFA; Claude tidak bisa menyetujui drafnya sendiri).
-- Per baris: bahan baru dibuat bila perlu, merek diingat, stok masuk, harga per satuan =
--   (stok lama × harga lama + harga belanja × 1,08) ÷ (stok lama + jumlah baru). Stok lama minus dihitung 0.
create or replace function public.pos_stok_draf_setujui(p_id bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d record; x jsonb; v_ing bigint; v_qty numeric; v_lama numeric; v_cpu numeric; v_baru numeric;
  v_total numeric := 0; v_hasil jsonb := '[]'; v_mid bigint;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  select * into d from pos_stock_drafts where id = p_id for update;
  if not found or d.status not in ('draf','dipesan') then raise exception 'Draf tidak ada atau sudah diputus'; end if;
  for x in select * from jsonb_array_elements(pos__draf_baris(d.baris)) loop
    v_ing := (x->>'bahan_id')::bigint;
    if v_ing is null then
      select id into v_ing from pos_ingredients where lower(name) = lower(x->>'nama_baru');
      if v_ing is not null and (select unit from pos_ingredients where id = v_ing) <> x->>'satuan' then
        raise exception 'Bahan "%" sudah ada dengan satuan lain', x->>'nama_baru';
      end if;
      if v_ing is null then
        insert into pos_ingredients(name, unit, buy_unit, buy_qty)
        values (x->>'nama_baru', x->>'satuan', coalesce(x->>'kemasan', ''), (x->>'isi_per_kemasan')::numeric)
        returning id into v_ing;
        perform pos__audit('pos_ingredients', v_ing::text, 'tambah', null, x);
      end if;
    end if;
    if x->>'merek' is not null then
      insert into pos_ingredient_aliases(alias, ingredient_id) values (x->>'merek', v_ing)
      on conflict (alias) do update set ingredient_id = excluded.ingredient_id, at = now();
    end if;
    v_qty := (x->>'jumlah_kemasan')::numeric * (x->>'isi_per_kemasan')::numeric;
    if v_qty > 1000000000 then raise exception 'Jumlah terlalu besar'; end if;
    select cost_per_unit into v_cpu from pos_ingredients where id = v_ing for update;
    v_lama := greatest(pos__stock_level(v_ing), 0);
    v_baru := v_cpu;
    if x ? 'harga_total' then
      v_total := v_total + (x->>'harga_total')::numeric;
      v_baru := case when (select hpp_cara from pos_settings where id = 1) = 'terakhir'
                     then round((x->>'harga_total')::numeric * 1.08 / v_qty, 4)
                     else round((v_lama * v_cpu + (x->>'harga_total')::numeric * 1.08) / (v_lama + v_qty), 4) end;
      update pos_ingredients set cost_per_unit = v_baru,
        buy_unit = coalesce(x->>'kemasan', buy_unit), buy_qty = (x->>'isi_per_kemasan')::numeric where id = v_ing;
      perform pos__audit('pos_ingredients', v_ing::text, 'harga', jsonb_build_object('cost_per_unit', v_cpu),
                         jsonb_build_object('cost_per_unit', v_baru, 'draf', p_id));
    end if;
    insert into pos_stock_moves(ingredient_id, kind, qty, cost, note, photo_path, by_user, source)
    values (v_ing, 'masuk', v_qty, (x->>'harga_total')::numeric,
            left(concat_ws(' · ', 'draf #' || p_id, d.toko, x->>'merek', x->>'jumlah_kemasan' || ' ' || coalesce(x->>'kemasan', 'kemasan')), 200),
            null, auth.uid(), d.source)
    returning id into v_mid;
    v_hasil := v_hasil || jsonb_build_array(jsonb_build_object('bahan_id', v_ing, 'masuk', v_qty,
      'harga_lama', v_cpu, 'harga_baru', v_baru, 'stok', pos__stock_level(v_ing)));
  end loop;
  update pos_stock_drafts set status = 'disetujui', diputus_at = now(), diputus_oleh = auth.uid(), total = v_total::int
   where id = p_id;
  perform pos__audit('pos_stock_drafts', p_id::text, 'setujui', null, jsonb_build_object('hasil', v_hasil));
  return jsonb_build_object('id', p_id, 'total', v_total::int, 'baris', v_hasil);
end $$;

create or replace function public.pos_stok_draf_tolak(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  update pos_stock_drafts set status = 'ditolak', diputus_at = now(), diputus_oleh = auth.uid()
   where id = p_id and status in ('draf','dipesan');
  if not found then raise exception 'Draf tidak ada atau sudah diputus'; end if;
  perform pos__audit('pos_stock_drafts', p_id::text, 'tolak', null, null);
end $$;

-- Setelah Claude mencatat pengeluaran "Bahan baku" di Dompet Koi: tandai supaya tidak dicatat dua kali.
-- Mengembalikan false bila sudah pernah ditandai.
create or replace function public.pos_stok_draf_tandai_dompet(p_id bigint) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  perform pos__stock_actor();
  update pos_stock_drafts set dompet_dicatat = true where id = p_id and status = 'disetujui' and not dompet_dicatat;
  return found;
end $$;

create or replace function public.pos_stok_hpp_cara_set(p_cara text) returns text
language plpgsql security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if coalesce(p_cara, '') not in ('rata','terakhir') then raise exception 'Pilih rata atau terakhir'; end if;
  update pos_settings set hpp_cara = p_cara where id = 1;
  perform pos__audit('pos_settings', '1', 'hpp_cara', null, jsonb_build_object('hpp_cara', p_cara));
  return p_cara;
end $$;
revoke execute on function public.pos_stok_hpp_cara_set(text) from public, anon;
grant execute on function public.pos_stok_hpp_cara_set(text) to authenticated;

-- Cari bahan dari teks nota (nama atau merek yang pernah disetujui). Untuk Claude saat mengisi draf.
create or replace function public.pos_stok_cari_bahan(p_teks text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare q text := lower(trim(coalesce(p_teks, '')));
begin
  perform pos__stock_actor();
  if length(q) < 2 or length(q) > 80 then raise exception 'Tulis 2–80 huruf'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('bahan_id', i.id, 'nama', i.name, 'satuan', i.unit, 'cocok', m.cocok))
    from (select id, 'nama' as cocok from pos_ingredients where lower(name) like '%' || q || '%'
          union
          select ingredient_id, 'merek' from pos_ingredient_aliases where alias like '%' || q || '%') m
    join pos_ingredients i on i.id = m.id where i.active), '[]');
end $$;

revoke execute on function public.pos_stok_draf_tambah(jsonb), public.pos_stok_draf_ubah(bigint, jsonb),
  public.pos_stok_draf_list(), public.pos_stok_draf_setujui(bigint), public.pos_stok_draf_tolak(bigint),
  public.pos_stok_draf_tandai_dompet(bigint), public.pos_stok_cari_bahan(text) from public, anon;
grant execute on function public.pos_stok_draf_tambah(jsonb), public.pos_stok_draf_ubah(bigint, jsonb),
  public.pos_stok_draf_list(), public.pos_stok_draf_setujui(bigint), public.pos_stok_draf_tolak(bigint),
  public.pos_stok_draf_tandai_dompet(bigint), public.pos_stok_cari_bahan(text) to authenticated, service_role;
