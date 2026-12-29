-- =====================================================================
-- Pemilik mandiri untuk menu dan pesanan online (29 Des 2026). Semua diatur pemilik dari HP, tanpa programmer:
--  1. Tutup pesanan online dengan satu tombol, bisa buka sendiri pada jam tertentu  -> Kasir > Atur > Jam buka dan libur
--  2. "Habis hari ini" per ukuran, ditandai kru, hilang sendiri saat ganti hari toko (06.00) -> Kasir > Jual, ketuk menunya
--  3. Sakelar antrean minuman (TV), pesanan online, dan cetak foto                  -> Kasir > Atur > Antrean
--  4. Tambah menu lengkap, foto, urutan, riwayat, dan kembalikan                     -> Kasir > Atur > Menu
-- Jalankan SESUDAH pesan-online-jam.sql, antrean-tv.sql, antrean-online.sql, dan booth/antrean-cetak.sql.
-- Aman diulang. Batal: kasir/batal-menu-mandiri.sql
-- shortcut: tutup online dan "habis" berlaku untuk semua cabang, pisahkan per cabang saat cabang kedua ikut menerima pesanan online.
-- =====================================================================
begin;

-- ---------- 1. Tutup pesanan online ----------
alter table public.pos_settings add column if not exists online_tutup boolean not null default false;
alter table public.pos_settings add column if not exists online_tutup_sampai timestamptz;  -- null = sampai pemilik membukanya
alter table public.pos_settings add column if not exists online_tutup_pesan text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'pos_settings_online_pesan_len') then
    alter table public.pos_settings add constraint pos_settings_online_pesan_len check (char_length(online_tutup_pesan) <= 80);
  end if;
end $$;

create or replace function public.pos__online_ditutup() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select online_tutup and (online_tutup_sampai is null or now() < online_tutup_sampai) from pos_settings where id = 1), false)
$$;

create or replace function public.pos_pesan_online() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('buka', x.sebab is null, 'sebab', x.sebab, 'libur_sampai', case when x.sebab = 'libur' then x.closed_until end)
      || case when x.sebab = 'ditutup' then jsonb_build_object('buka_lagi', x.online_tutup_sampai, 'pesan', x.online_tutup_pesan) else '{}'::jsonb end
    from (select s.closed_until, s.online_tutup_sampai, s.online_tutup_pesan, case when pos__online_ditutup() then 'ditutup'
                                      when pos__shift_jalan() then case when pos__pesan_ditutup() then 'terakhir' end
                                      when s.closed_until >= (now() at time zone 'Asia/Makassar')::date then 'libur' else 'belum_buka' end as sebab
            from pos_settings s where s.id = 1) x
$$;

create or replace function public.pos__pesan_jam_cek() returns trigger
language plpgsql security definer set search_path = public as $$
declare v text := pos_pesan_online()->>'sebab';
begin
  if v = 'ditutup' then raise exception 'Pesanan online sedang ditutup. Pesan di kasir ya.'; end if;
  if v = 'libur' then raise exception 'Toko sedang libur, jadi pesanan online ditutup dulu. Sampai ketemu saat kami buka lagi.'; end if;
  if v = 'belum_buka' then raise exception 'Toko sedang tutup, jadi pesanan online belum bisa diterima. Silakan pesan lagi saat toko buka.'; end if;
  return new;
end $$;

create or replace function public.pos_online_tutup_set(p_tutup boolean, p_sampai timestamptz default null, p_pesan text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_old jsonb; v_pesan text := nullif(trim(regexp_replace(coalesce(p_pesan, ''), '\s+', ' ', 'g')), '');
begin
  if not coalesce(kk_owner_mfa(), false) then raise exception 'Khusus pemilik'; end if;
  if p_tutup is null then raise exception 'Pilih buka atau tutup'; end if;
  if char_length(v_pesan) > 80 then raise exception 'Pesan maksimal 80 huruf'; end if;
  if p_tutup and p_sampai is not null and (p_sampai <= now() or p_sampai > now() + interval '60 days') then raise exception 'Pilih jam buka yang belum lewat'; end if;
  select jsonb_build_object('tutup', online_tutup, 'sampai', online_tutup_sampai, 'pesan', online_tutup_pesan) into v_old from pos_settings where id = 1 for update;
  update pos_settings set online_tutup = p_tutup, online_tutup_sampai = case when p_tutup then p_sampai end, online_tutup_pesan = case when p_tutup then v_pesan end where id = 1;
  perform pos__audit('pos_settings', '1', 'online_tutup', v_old, jsonb_build_object('tutup', p_tutup, 'sampai', p_sampai, 'pesan', v_pesan));
  return pos_sakelar();
end $$;

-- ---------- 2. Habis hari ini ----------
alter table public.pos_variants add column if not exists habis_hari date;  -- hari toko saat ditandai; besoknya tidak berlaku lagi

create or replace function public.pos__habis_kini() returns bigint[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(id order by id), '{}') from pos_variants where habis_hari = pos__hari(now())
$$;

-- Satu aturan untuk kasir, menu publik, dan penjaga pesanan online: stok bahan kurang ATAU ditandai kru.
create or replace function public.pos__sold_out() returns bigint[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct x.id), '{}') from (
    select r.variant_id as id from pos_recipes r join pos_ingredients i on i.id = r.ingredient_id
     where i.active and pos__stock_level(r.ingredient_id) < r.qty
       and exists (select 1 from pos_stock_moves m where m.ingredient_id = r.ingredient_id
                    and m.kind in ('masuk', 'hitung', 'produksi_masuk'))
    union select unnest(pos__habis_kini())) x
$$;

-- Untuk layar kasir: yang ditandai kru, dan apakah pemilik sedang menutup pesanan online.
create or replace function public.pos_habis_kini() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  return jsonb_build_object('habis', to_jsonb(pos__habis_kini()), 'online_ditutup', pos__online_ditutup());
end $$;

create or replace function public.pos_habis_set(p_variant bigint, p_habis boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_old date; v_new date := case when p_habis then pos__hari(now()) end;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if p_habis is null then raise exception 'Pilih habis atau ada lagi'; end if;
  select habis_hari into v_old from pos_variants where id = p_variant for update;
  if not found then raise exception 'Ukuran tidak ada'; end if;
  if v_old is distinct from v_new then
    update pos_variants set habis_hari = v_new where id = p_variant;
    perform pos__audit('pos_variants', p_variant::text, case when p_habis then 'habis' else 'ada_lagi' end, null, null);
  end if;
  return pos_habis_kini();
end $$;

-- ---------- 3. Sakelar antrean ----------
insert into public.kk_program(key, value, note) values
 ('antrean_minuman', 1, 'Nomor antrean minuman di TV karavan (1 = nyala)'),
 ('antrean_cetak', 1, 'iPad booth boleh mengirim struk ke Meja cetak (1 = nyala)')
on conflict (key) do nothing;

create or replace function public.pos_antrean_tv() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('now', now(),
    'dibuat', coalesce((select jsonb_agg(x.nomor order by x.at) from (
        select nullif(regexp_replace(split_part(n.no, '-', 2), '\D', '', 'g'), '')::int nomor, n.client_at at
          from pos_notas n left join pos_order_states o on o.nota_id = n.id
         where n.status = 'lunas' and n.client_at >= now() - interval '4 hours' and o.state is null) x
       where x.nomor is not null and kk__prog('antrean_minuman', 1) = 1), '[]'::jsonb),
    'siap', coalesce((select jsonb_agg(jsonb_build_object('nomor', x.nomor, 'at', x.at) order by x.at) from (
        select nullif(regexp_replace(split_part(n.no, '-', 2), '\D', '', 'g'), '')::int nomor, o.at
          from pos_notas n join pos_order_states o on o.nota_id = n.id
         where n.status = 'lunas' and n.client_at >= now() - interval '4 hours' and o.state = 'siap') x
       where x.nomor is not null and kk__prog('antrean_minuman', 1) = 1), '[]'::jsonb))
$$;

-- Mati = struk BARU ditolak; yang sudah mengantre tetap dicetak sampai habis.
create or replace function public.pos__antrean_cetak_cek() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if kk__prog('antrean_cetak', 1) <> 1 then raise exception 'Antrean cetak sedang dimatikan. Cetak langsung dari iPad ini.'; end if;
  return new;
end $$;
do $$ begin
  if to_regclass('public.booth_antre') is not null then
    drop trigger if exists booth_antre_sakelar on public.booth_antre;
    create trigger booth_antre_sakelar before insert on public.booth_antre for each row execute function public.pos__antrean_cetak_cek();
  end if;
end $$;

-- Satu bacaan untuk layar sakelar pemilik (dipakai juga halaman "Semua sakelar").
create or replace function public.pos_sakelar() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce(kk_owner_mfa(), false) then raise exception 'Khusus pemilik'; end if;
  return (select jsonb_build_object('online', jsonb_build_object('ditutup', pos__online_ditutup(), 'sampai', s.online_tutup_sampai, 'pesan', s.online_tutup_pesan, 'kini', pos_pesan_online()),
      'antrean', jsonb_build_object('antrean_minuman', kk__prog('antrean_minuman', 1) = 1, 'antrean_online', kk__prog('antrean_online', 0) = 1, 'antrean_cetak', kk__prog('antrean_cetak', 1) = 1))
    from pos_settings s where s.id = 1);
end $$;

create or replace function public.pos_sakelar_set(p_kunci text, p_nyala boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_old int;
begin
  if not coalesce(kk_owner_mfa(), false) then raise exception 'Khusus pemilik'; end if;
  if p_nyala is null or p_kunci is null or p_kunci not in ('antrean_minuman', 'antrean_online', 'antrean_cetak') then raise exception 'Sakelar tidak dikenal'; end if;
  select value into v_old from kk_program where key = p_kunci for update;
  if not found then raise exception 'Sakelar tidak dikenal'; end if;
  update kk_program set value = p_nyala::int where key = p_kunci;
  perform pos__audit('kk_program', p_kunci, 'sakelar', to_jsonb(v_old), to_jsonb(p_nyala::int));
  return pos_sakelar();
end $$;

-- ---------- 4. Menu lengkap dari HP ----------
alter table public.pos_items add column if not exists foto text;  -- nama berkas di bucket menu-foto; kosong = gambar bawaan
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'pos_items_foto_nama') then
    alter table public.pos_items add constraint pos_items_foto_nama check (foto ~ '^[0-9a-f]{32}\.jpg$');
  end if;
end $$;
-- Publik dibaca (gambar menu), hanya pemilik dengan langkah kedua yang mengunggah. Foto lama tidak dihapus supaya bisa dikembalikan.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('menu-foto', 'menu-foto', true, 204800, '{image/jpeg}')
on conflict (id) do update set public = true, file_size_limit = 204800, allowed_mime_types = '{image/jpeg}';
drop policy if exists menu_foto_unggah on storage.objects;
create policy menu_foto_unggah on storage.objects for insert to authenticated
  with check (bucket_id = 'menu-foto' and public.kk_owner_mfa() and name ~ '^[0-9a-f]{32}\.jpg$');
drop policy if exists menu_foto_baca on storage.objects;
create policy menu_foto_baca on storage.objects for select to authenticated using (bucket_id = 'menu-foto' and public.kk_owner_mfa());

-- "makanan" dan "Makanan" = satu kategori: ikut ejaan yang sudah ada.
create or replace function public.pos__kategori_rapi(p text) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select i.category from pos_items i where lower(trim(i.category)) = lower(k.v) order by i.sort, i.id limit 1), k.v)
    from (select trim(regexp_replace(coalesce(p, ''), '\s+', ' ', 'g')) as v) k
$$;

-- Dua HP mengubah kolom yang sama: yang kedua harus memuat ulang dulu, bukan menimpa. "lama" = isi yang dilihat layar saat dibuka.
create or replace function public.pos__menu_cek_lama(p jsonb, p_kini jsonb) returns void
language plpgsql immutable set search_path = public as $$
begin
  if jsonb_typeof(p->'lama') = 'object' and exists (select 1 from jsonb_object_keys(p->'lama') k where p ? k and (p->'lama')->>k is distinct from p_kini->>k) then
    raise exception 'Menu ini baru saja diubah di HP lain. Muat ulang dulu.'; end if;
end $$;

create or replace function public.pos_item_save(p jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint := nullif(p->>'id', '')::bigint; v_old jsonb; v_new jsonb; v_kat text; v_foto text := nullif(p->>'foto', '');
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if char_length(trim(coalesce(p->>'description', ''))) > 120 then raise exception 'Deskripsi maksimal 120 huruf'; end if;
  if char_length(trim(coalesce(p->>'name', ''))) > 60 then raise exception 'Nama menu maksimal 60 huruf'; end if;
  if char_length(trim(coalesce(p->>'category', ''))) > 40 then raise exception 'Kategori maksimal 40 huruf'; end if;
  if v_foto is not null and not exists (select 1 from storage.objects where bucket_id = 'menu-foto' and name = v_foto) then
    raise exception 'Fotonya belum terunggah, coba lagi'; end if;
  v_kat := case when p->>'category' is not null then pos__kategori_rapi(p->>'category') end;
  if v_id is null then
    if coalesce(trim(p->>'name'), '') = '' then raise exception 'Nama menu wajib diisi'; end if;
    -- menu baru muncul sesudah menu terakhir di kategorinya; kategori baru sesudah semua menu selain Booth dan Hadiah
    insert into pos_items(name, category, sort, active, description, foto)
    values (trim(p->>'name'), coalesce(v_kat, ''),
            coalesce((p->>'sort')::int, (select max(sort) from pos_items where category = v_kat),
                     (select max(sort) from pos_items where category not in ('Booth', 'Hadiah')), 0),
            coalesce((p->>'active')::boolean, true), nullif(trim(p->>'description'), ''), v_foto)
    returning id into v_id;
  else
    select to_jsonb(i) into v_old from pos_items i where i.id = v_id;
    if v_old is null then raise exception 'Menu tidak ada'; end if;
    perform pos__menu_cek_lama(p, v_old);
    update pos_items set name = coalesce(nullif(trim(p->>'name'), ''), name),
      category = coalesce(v_kat, category), sort = coalesce((p->>'sort')::int, sort),
      active = coalesce((p->>'active')::boolean, active),
      has_options = coalesce((p->>'has_options')::boolean, has_options),
      description = case when p ? 'description' then nullif(trim(p->>'description'), '') else description end,
      foto = case when p ? 'foto' then v_foto else foto end where id = v_id;
  end if;
  select to_jsonb(i) into v_new from pos_items i where i.id = v_id;
  perform pos__audit('pos_items', v_id::text, case when v_old is null then 'tambah' else 'ubah' end, v_old, v_new);
  return v_id;
end $$;

-- Ukuran: tambah, ganti nama, harga, dijual atau tidak. Pagar di sini, penyimpanan dan riwayat harga tetap di pos_variant_save.
create or replace function public.pos_menu_ukuran(p jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint := nullif(p->>'id', '')::bigint; v_old jsonb; v_item bigint := nullif(p->>'item_id', '')::bigint; v_nama text := trim(regexp_replace(coalesce(p->>'name', ''), '\s+', ' ', 'g'));
begin
  if not coalesce(kk_owner_mfa(), false) then raise exception 'Khusus pemilik'; end if;
  if v_id is not null then
    select to_jsonb(x), x.item_id into v_old, v_item from pos_variants x where x.id = v_id for update;
    if v_old is null then raise exception 'Ukuran tidak ada'; end if;
    perform pos__menu_cek_lama(p, v_old);
  else
    perform 1 from pos_items where id = v_item for update;
    if not found then raise exception 'Menu tidak ada'; end if;
    if p->>'price' is null then raise exception 'Harga harus berupa angka'; end if;
  end if;
  if (v_id is null or p ? 'name') and v_nama = '' then raise exception 'Nama ukuran tidak boleh kosong atau sama'; end if;
  if char_length(v_nama) > 40 then raise exception 'Nama ukuran maksimal 40 huruf'; end if;
  if p ? 'price' and coalesce(p->>'price', '') !~ '^[0-9]{1,8}$' then raise exception 'Harga harus berupa angka'; end if;
  if v_nama <> '' and exists (select 1 from pos_variants where item_id = v_item and id is distinct from v_id and lower(trim(name)) = lower(v_nama)) then
    raise exception 'Nama ukuran tidak boleh kosong atau sama'; end if;
  return pos_variant_save((p - 'lama' - 'item_id' - 'name') || jsonb_build_object('item_id', v_item) || case when v_nama <> '' then jsonb_build_object('name', v_nama) else '{}'::jsonb end);
end $$;

-- Menu baru + semua ukurannya sekali simpan: gagal satu = tidak ada yang tersimpan. Ketuk dua kali = ditolak karena namanya sudah ada.
create or replace function public.pos_menu_tambah(p jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint; v_nama text := trim(regexp_replace(coalesce(p->>'name', ''), '\s+', ' ', 'g')); e jsonb; n int;
begin
  if not coalesce(kk_owner_mfa(), false) then raise exception 'Khusus pemilik'; end if;
  if jsonb_typeof(p->'variants') is distinct from 'array' then raise exception 'Isi minimal satu ukuran dan harganya'; end if;
  n := jsonb_array_length(p->'variants');
  if n < 1 or n > 8 then raise exception 'Isi 1 sampai 8 ukuran'; end if;
  if pos__kategori_rapi(p->>'category') = '' then raise exception 'Pilih kategorinya'; end if;
  if lower(pos__kategori_rapi(p->>'category')) in ('booth', 'hadiah') then raise exception 'Kategori itu dipakai sistem, pilih yang lain'; end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_menu_tambah', 0));
  if exists (select 1 from pos_items where lower(trim(name)) = lower(v_nama)) then raise exception 'Menu "%" sudah ada', v_nama; end if;
  v_id := pos_item_save(jsonb_build_object('name', v_nama, 'category', p->>'category', 'description', p->>'description', 'foto', p->>'foto'));
  if coalesce((p->>'has_options')::boolean, false) then update pos_items set has_options = true where id = v_id; end if;
  for e in select x from jsonb_array_elements(p->'variants') x loop
    perform pos_menu_ukuran(jsonb_build_object('item_id', v_id, 'name', e->>'name', 'price', e->>'price'));
  end loop;
  return v_id;
end $$;

-- Urutan baru: semua id menu dari atas ke bawah. Kategori mengikuti menu pertamanya.
create or replace function public.pos_menu_urut(p_ids bigint[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(kk_owner_mfa(), false) then raise exception 'Khusus pemilik'; end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_menu_tambah', 0));
  -- menu baru ditambah dari HP lain sesudah daftar ini dibuka: jangan menimpa urutan dengan daftar lama
  if (select array_agg(id order by id) from pos_items) is distinct from (select array_agg(x order by x) from unnest(p_ids) x) then
    raise exception 'Daftar menu baru saja berubah. Muat ulang dulu.'; end if;
  perform pos__audit('pos_items', 'urutan', 'urut', (select to_jsonb(array_agg(id order by sort, id)) from pos_items), to_jsonb(p_ids));
  update pos_items i set sort = u.n * 10 from unnest(p_ids) with ordinality u(id, n) where i.id = u.id and i.sort is distinct from u.n * 10;
end $$;

-- Riwayat satu menu (nama, kategori, deskripsi, foto, harga, tampil) dan kembalikan ke isi sebelum perubahan itu.
-- Bentuk sama dengan riwayat Isi Website dan Cek Barang: [{id, pada, oleh, dikembalikan_dari, perubahan:[{kunci, nama, sebelum, sesudah, sekarang}]}].
-- Baris "tambah" dibatalkan dengan menyembunyikan, jadi yang ditampilkan hanya kolom active.
create or replace function public.pos__menu_ubahan(a pos_audit) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_agg(jsonb_build_object('kunci', d.k, 'nama', d.nama || case when a.tbl = 'pos_variants' then ' ' || (a.new->>'name') else '' end,
      'sebelum', case when a.action = 'tambah' then 'false'::jsonb else a.old->d.k end, 'sesudah', a.new->d.k, 'sekarang', n.kini->d.k) order by d.urut)
    from (select case when a.tbl = 'pos_items' then (select to_jsonb(x) from pos_items x where x.id::text = a.row_id)
                      else (select to_jsonb(x) from pos_variants x where x.id::text = a.row_id) end as kini) n,
      (values (1, 'pos_items', 'name', 'Nama'), (2, 'pos_items', 'category', 'Kategori'), (3, 'pos_items', 'description', 'Keterangan'), (4, 'pos_items', 'foto', 'Foto'),
        (5, 'pos_items', 'has_options', 'Pilihan pesanan'), (6, 'pos_items', 'active', 'Tampil di menu'),
        (7, 'pos_variants', 'name', 'Nama ukuran'), (8, 'pos_variants', 'price', 'Harga'), (9, 'pos_variants', 'active', 'Dijual')) d(urut, tbl, k, nama)
   where d.tbl = a.tbl and n.kini is not null
     and case when a.action = 'tambah' then d.k = 'active' and (a.new->>'active')::boolean else a.action = 'ubah' and a.old ? d.k and a.old->d.k is distinct from a.new->d.k end
$$;
create or replace function public.pos_menu_riwayat(p_item bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce(kk__pemilik_mfa(), false) then raise exception 'Khusus pemilik'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', y.id, 'pada', y.at, 'oleh', st.name, 'tambah', y.action = 'tambah',
      'dikembalikan_dari', (y.new->>'dikembalikan_dari')::bigint, 'perubahan', y.ubahan) order by y.id desc)
    from (select a.*, u.ubahan from pos_audit a cross join lateral (select pos__menu_ubahan(a) as ubahan) u
       where u.ubahan is not null
         and ((a.tbl = 'pos_items' and a.row_id = p_item::text)
           or (a.tbl = 'pos_variants' and a.row_id in (select id::text from pos_variants where item_id = p_item)
             -- ukuran yang lahir bersama menunya sudah terwakili baris "menu ditambahkan"
             and not (a.action = 'tambah' and exists (select 1 from pos_audit i where i.tbl = 'pos_items' and i.row_id = p_item::text and i.action = 'tambah' and i.at = a.at))))
       order by a.id desc limit 15) y
    left join kk_staff st on st.user_id = y.by_user), '[]'::jsonb);
end $$;
create or replace function public.pos_menu_kembalikan(p_audit bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a pos_audit; v jsonb; v_baru bigint;
begin
  if not coalesce(kk__pemilik_mfa(), false) then raise exception 'Khusus pemilik'; end if;
  perform pg_advisory_xact_lock(hashtext('pos_menu_kembalikan')); -- dua ketukan bersamaan: yang kedua melihat hasil yang pertama
  select * into a from pos_audit where id = p_audit and action in ('ubah', 'tambah') and tbl in ('pos_items', 'pos_variants');
  if a.id is null then raise exception 'Riwayat itu tidak ada'; end if;
  -- hanya kolom yang berubah saat itu yang dikembalikan; perubahan lain sesudahnya tidak ikut hilang
  select jsonb_object_agg(u->>'kunci', u->'sebelum') into v from jsonb_array_elements(pos__menu_ubahan(a)) u where u->'sebelum' is distinct from u->'sekarang';
  if v is null then return jsonb_build_object('baru', false); end if;
  v := v || jsonb_build_object('id', a.row_id);
  if a.tbl = 'pos_items' then perform pos_item_save(v); else perform pos_variant_save(v); end if;
  select max(id) into v_baru from pos_audit where tbl = a.tbl and row_id = a.row_id and action = 'ubah' and id > a.id;
  update pos_audit set new = new || jsonb_build_object('dikembalikan_dari', a.id) where id = v_baru;
  return jsonb_build_object('baru', true, 'id', v_baru);
end $$;

create or replace function public.pos_catalog_all() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return jsonb_build_object(
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'category', i.category,
        'sort', i.sort, 'active', i.active, 'has_options', i.has_options, 'description', i.description, 'foto', i.foto,
        'variants', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'price', x.price,
                                    'active', x.active, 'habis', coalesce(x.habis_hari = pos__hari(now()), false)) order by x.id)
                               from pos_variants x where x.item_id = i.id), '[]'::jsonb))
        order by i.sort, i.id) from pos_items i), '[]'::jsonb),
    'methods', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'kind', m.kind,
        'active', m.active, 'sort', m.sort) order by m.sort, m.id) from pos_pay_methods m), '[]'::jsonb),
    'discounts', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'kind', d.kind,
        'value', d.value, 'active', d.active, 'hour_from', d.hour_from, 'hour_to', d.hour_to) order by d.id) from pos_discounts d), '[]'::jsonb),
    'options', coalesce((select jsonb_agg(to_jsonb(o) || jsonb_build_object('ingredient',
        (select name from pos_ingredients g where g.id = o.ingredient_id)) order by o.sort, o.id) from pos_options o), '[]'::jsonb));
end $$;

create or replace function public.pos_public_order_menu() returns jsonb
language sql stable security definer set search_path = public as $$
  with so as (select pos__sold_out() as ids),
       op as (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'grp', o.grp, 'name', o.name, 'price', o.price,
                'single', o.single) order by o.sort, o.id), '[]'::jsonb) as j from pos_options o where o.active)
  select coalesce(jsonb_agg(jsonb_build_object('name', i.name, 'category', i.category, 'description', i.description, 'foto', i.foto,
      'options', case when i.has_options then op.j else '[]'::jsonb end,
      'variants', (select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'price', x.price,
                     'sold_out', x.id = any(so.ids)) order by x.price, x.id)
                     from pos_variants x where x.item_id = i.id and x.active)) order by i.sort, i.id), '[]'::jsonb)
    from pos_items i cross join so cross join op
   where i.active and i.category is distinct from 'Hadiah' and exists (select 1 from pos_variants x where x.item_id = i.id and x.active)
$$;

-- ---------- Izin ----------
revoke execute on function public.pos__online_ditutup(), public.pos__habis_kini(), public.pos__antrean_cetak_cek(), public.pos__kategori_rapi(text), public.pos__menu_cek_lama(jsonb, jsonb),
  public.pos__sold_out(), public.pos__pesan_jam_cek() from public, anon, authenticated;
revoke execute on function public.pos_online_tutup_set(boolean, timestamptz, text), public.pos_habis_kini(), public.pos_habis_set(bigint, boolean), public.pos_sakelar(),
  public.pos_sakelar_set(text, boolean), public.pos_menu_tambah(jsonb), public.pos_menu_ukuran(jsonb), public.pos_menu_urut(bigint[]), public.pos_menu_riwayat(bigint), public.pos_menu_kembalikan(bigint) from public, anon;
revoke execute on function public.pos__menu_ubahan(pos_audit) from public, anon, authenticated;
grant execute on function public.pos_online_tutup_set(boolean, timestamptz, text), public.pos_habis_kini(), public.pos_habis_set(bigint, boolean), public.pos_sakelar(),
  public.pos_sakelar_set(text, boolean), public.pos_menu_tambah(jsonb), public.pos_menu_ukuran(jsonb), public.pos_menu_urut(bigint[]), public.pos_menu_riwayat(bigint), public.pos_menu_kembalikan(bigint) to authenticated;
commit;
