-- =====================================================================
-- Isi nota hidup (/nota/), 30 Des 2026. Jalankan SETELAH kolam/pelanggan.sql, kolam/kabar.sql, dan kasir/antrean-online.sql.
-- Aman diulang. Batal: kasir/batal-nota-isi.sql
-- Pemegang kode nota (kode acak yang sama dengan pos_nota_publik) melihat keadaan pesanan ITU SAJA: nomor, jumlah pesanan di depan,
-- lalu satu ajakan. Tanpa nama, isi, atau nomor orang lain. Tidak ada fungsi lama yang diubah.
-- Semua sakelar bawaan MATI; diatur pemilik di Admin Kolam > Pelanggan > Isi nota.
-- =====================================================================
insert into public.kk_program(key, value, note) values
 ('nota_antrean_aktif', 0, 'Halaman nota: nomor antrean dan ajakan (sakelar induk)'),
 ('nota_booth_aktif', 0, 'Halaman nota: ajakan iPadBooth selama menunggu'),
 ('nota_ulasan_aktif', 0, 'Halaman nota: ajakan ulasan Google (butuh link ulasan)'),
 ('nota_story_aktif', 0, 'Halaman nota: kartu Story'),
 ('nota_lagi_aktif', 0, 'Halaman nota: Pesan ini lagi (hari lain)'),
 ('nota_ramai_aktif', 0, 'Halaman nota: Pesan untuk ramai-ramai (hari lain)'),
 ('nota_salah_aktif', 0, 'Halaman nota: Pesanan salah? Chat kami')
on conflict (key) do nothing;
-- Nota tempat member pertama kali diajak menulis ulasan; ajakan tetap ada di nota itu saja sampai dibuka.
alter table public.kk_members add column if not exists ulasan_nota text;

-- Kode nota -> baris nota; kode salah = kosong, tanpa petunjuk.
create or replace function public.pos__nota_dari_kode(p_kode text) returns public.kk_receipts
language sql stable security definer set search_path = public as $$
  select r from kk_receipts r
   where upper(regexp_replace(coalesce(p_kode, ''), '[^A-Za-z0-9]', '', 'g')) ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$'
     and r.code_hash = encode(extensions.digest(upper(regexp_replace(p_kode, '[^A-Za-z0-9]', '', 'g')), 'sha256'), 'hex')
     and r.pos_nota_id is not null
$$;
-- Nota yang isinya hanya iPadBooth tidak ikut antrean minuman.
create or replace function public.pos__nota_booth_saja(p_nota uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (select 1 from pos_nota_lines l join pos_variants v on v.id = l.variant_id join pos_items i on i.id = v.item_id
                      where l.nota_id = p_nota and i.category is distinct from 'Booth')
$$;
revoke execute on function public.pos__nota_dari_kode(text), public.pos__nota_booth_saja(uuid) from public, anon, authenticated;

create or replace function public.pos_nota_hidup(p_kode text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  r kk_receipts := pos__nota_dari_kode(p_kode); n record; m record; v_state text; v_k text; v_nomor int; v_depan int; v_ragu boolean;
  v_basi timestamptz := now() - make_interval(mins => kk__prog('antrean_online_menit', 30));
  v_lewat timestamptz := now() - interval '4 hours'; -- sama dengan TV, antrean kasir, dan /menu
  v_url text; v_kartu jsonb; v_salah boolean := kk__prog('nota_salah_aktif', 0) = 1;
begin
  if r.nota is null then return null; end if;
  select x.id, x.no, x.status, x.client_at, x.cabang_id into n from pos_notas x where x.id = r.pos_nota_id;
  if not found or n.status <> 'lunas' then return null; end if;
  if kk__prog('nota_antrean_aktif', 0) <> 1 then return jsonb_build_object('aktif', false, 'salah', v_salah); end if;

  if pos__nota_booth_saja(n.id) then v_k := 'tanpa_minum';
  else
    select o.state into v_state from pos_order_states o where o.nota_id = n.id;
    v_k := case when v_state = 'diambil' then 'diambil' when n.client_at < v_lewat then 'lewat' else coalesce(v_state, 'dibuat') end;
  end if;
  if v_k in ('dibuat', 'siap') then v_nomor := nullif(regexp_replace(split_part(n.no, '-', 2), '\D', '', 'g'), '')::int; end if;
  if v_k = 'dibuat' then -- hitungan yang sama dengan pos_preorder_antrean: pesanan yang lupa ditandai kru tidak dihitung
    select count(*) filter (where not d.lupa), coalesce(bool_or(d.lama and not d.lupa), false) into v_depan, v_ragu
      from (select x.client_at < v_basi as lama,
                   x.client_at < v_basi and exists (select 1 from pos_notas y join pos_order_states s on s.nota_id = y.id
                     where y.cabang_id = x.cabang_id and y.status = 'lunas' and y.client_at > x.client_at) as lupa
              from pos_notas x
             where x.status = 'lunas' and x.cabang_id = n.cabang_id and x.client_at >= v_lewat
               and (x.client_at, x.no) < (n.client_at, n.no) and not pos__nota_booth_saja(x.id)
               and not exists (select 1 from pos_order_states o where o.nota_id = x.id)) d;
    if v_ragu then v_depan := null; end if;
  end if;

  if r.claimed_by is not null then
    if kk__prog('nota_ulasan_aktif', 0) = 1 then
      select ulasan_at, ulasan_nota into m from kk_members where user_id = r.claimed_by;
      if m.ulasan_at is null or m.ulasan_nota = r.nota then select value into v_url from kk_teks where key = 'ulasan_url'; end if;
    end if;
    -- kartu terbaik dari tarikan nota ini
    select jsonb_build_object('id', c.id, 'nama', case when c.id = 'tjap' then 'Koi Yin-Yang' when c.name like 'Koi %' then c.name else 'Koi ' || c.name end)
      into v_kartu from kk_pulls p join kk_cards c on c.id = p.card_id
     where p.nota = r.nota and p.member_id = r.claimed_by
     order by array_position(array['UR','SR','R'], c.tier), p.id limit 1;
  end if;

  return jsonb_build_object('aktif', true, 'keadaan', v_k, 'nomor', v_nomor, 'depan', v_depan, 'lama', v_k = 'dibuat' and n.client_at < v_basi,
    'booth', kk__prog('nota_booth_aktif', 0) = 1 and coalesce((select not b.maintenance from booth_settings b limit 1), false),
    'ulasan', v_url, 'story', kk__prog('nota_story_aktif', 0) = 1, 'story_min', kk__prog('posting_min_belanja', 20000), 'kartu', v_kartu,
    'lagi', kk__prog('nota_lagi_aktif', 0) = 1, 'ramai', kk__prog('nota_ramai_aktif', 0) = 1, 'salah', v_salah);
end $$;

-- Ajakan ulasan sudah tampil (p_buka false) atau dibuka (true): member pemilik nota tidak diajak lagi, juga di Kolam.
create or replace function public.pos_nota_ulasan(p_kode text, p_buka boolean) returns void
language plpgsql security definer set search_path = public as $$
declare r kk_receipts := pos__nota_dari_kode(p_kode);
begin
  if r.claimed_by is null or kk__prog('nota_ulasan_aktif', 0) <> 1 then return; end if;
  if coalesce(p_buka, false) then
    update kk_members set ulasan_at = coalesce(ulasan_at, now()), ulasan_nota = null
     where user_id = r.claimed_by and (ulasan_at is null or ulasan_nota = r.nota);
  else
    update kk_members set ulasan_at = now(), ulasan_nota = r.nota where user_id = r.claimed_by and ulasan_at is null;
  end if;
end $$;
revoke execute on function public.pos_nota_hidup(text), public.pos_nota_ulasan(text, boolean) from public;
grant execute on function public.pos_nota_hidup(text), public.pos_nota_ulasan(text, boolean) to anon, authenticated;

create or replace function public.pos_nota_isi_set(p_kunci text, p_nyala boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_nyala is null or p_kunci is null or p_kunci not in ('nota_antrean_aktif', 'nota_booth_aktif', 'nota_ulasan_aktif', 'nota_story_aktif',
     'nota_lagi_aktif', 'nota_ramai_aktif', 'nota_salah_aktif') then raise exception 'Sakelar tidak dikenal'; end if;
  update kk_program set value = p_nyala::int where key = p_kunci;
end $$;
revoke execute on function public.pos_nota_isi_set(text, boolean) from public, anon;
grant execute on function public.pos_nota_isi_set(text, boolean) to authenticated;
