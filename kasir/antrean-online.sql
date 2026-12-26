-- =====================================================================
-- Status antrean untuk pemesan online (/menu/), 26 Des 2026. Jalankan SETELAH kasir/antrean-tv.sql dan kasir/cabang-c2.sql.
-- Aman diulang. Batal: kasir/batal-antrean-online.sql
-- Baca saja dari pos_preorders + pos_notas + pos_order_states: nomor = nomor TV antrean dan layar Lunas kasir, keadaan =
-- tombol SIAP / DIAMBIL yang sudah ada. Tidak ada fungsi pos_* lama yang diubah, kru tidak mendapat pekerjaan baru.
-- Pemesan hanya mendapat pesanannya sendiri (kode + token HP) dan sebuah angka; tanpa nama, isi, atau nomor orang lain.
-- Pemilik mengatur di Admin Kolam > Pelanggan: antrean_online (bawaan 0 = mati), antrean_online_menit (batas "belum ditandai").
-- =====================================================================
insert into public.kk_program(key, value, note) values
 ('antrean_online', 0, 'Status antrean di pesanan online /menu (1 = nyala)'),
 ('antrean_online_menit', 30, 'Menit sampai pesanan yang belum ditandai SIAP dianggap terlupa')
on conflict (key) do nothing;

create or replace function public.pos_preorder_antrean(p_code text, p_device text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_po record; n record; v_state text; v_nomor int; v_depan int; v_ragu boolean;
  v_basi timestamptz := now() - make_interval(mins => kk__prog('antrean_online_menit', 30));
  v_lewat timestamptz := now() - interval '4 hours'; -- sama dengan TV dan antrean kasir
begin
  if kk__prog('antrean_online', 0) <> 1 then return jsonb_build_object('aktif', false); end if;
  select p.nota_id, p.taken_at into v_po from pos_preorders p
   where p.code = upper(trim(p_code)) and p.device = p_device and p.taken_at is not null and p.rejected_at is null
     and p.created_at > now() - interval '1 day' order by p.id desc limit 1;
  if not found then return null; end if;

  select x.id, x.no, x.status, x.client_at, x.cabang_id into n from pos_notas x where x.id = v_po.nota_id;
  if not found then -- belum Lunas = belum punya nomor
    return jsonb_build_object('aktif', true, 'keadaan', case when v_po.taken_at < v_lewat then 'lewat' else 'menunggu_nota' end);
  end if;
  if n.status = 'batal' then return jsonb_build_object('aktif', true, 'keadaan', 'batal'); end if;
  if n.client_at < v_lewat then return jsonb_build_object('aktif', true, 'keadaan', 'lewat'); end if;

  if n.status = 'lunas' then v_nomor := nullif(regexp_replace(split_part(n.no, '-', 2), '\D', '', 'g'), '')::int; end if;
  select o.state into v_state from pos_order_states o where o.nota_id = n.id;
  if v_state is not null then return jsonb_build_object('aktif', true, 'keadaan', v_state, 'nomor', v_nomor); end if;

  -- Pesanan di depan yang belum ditandai. Lama belum ditandai padahal nota sesudahnya sudah = kru lupa menekan: tidak dihitung.
  -- Lama belum ditandai dan tidak ada nota sesudahnya yang ditandai = tombol tidak dipakai: jumlah tidak ditampilkan (null).
  if n.status = 'lunas' then
    select count(*) filter (where not d.lupa), coalesce(bool_or(d.lama and not d.lupa), false) into v_depan, v_ragu
      from (select x.client_at < v_basi as lama,
                   x.client_at < v_basi and exists (select 1 from pos_notas y join pos_order_states s on s.nota_id = y.id
                     where y.cabang_id = x.cabang_id and y.status = 'lunas' and y.client_at > x.client_at) as lupa
              from pos_notas x
             where x.status = 'lunas' and x.cabang_id = n.cabang_id and x.client_at >= v_lewat
               and (x.client_at, x.no) < (n.client_at, n.no)
               and not exists (select 1 from pos_order_states o where o.nota_id = x.id)) d;
    if v_ragu then v_depan := null; end if;
  end if;
  return jsonb_build_object('aktif', true, 'keadaan', 'dibuat', 'nomor', v_nomor, 'depan', v_depan, 'lama', n.client_at < v_basi);
end $$;
revoke execute on function public.pos_preorder_antrean(text, text) from public;
grant execute on function public.pos_preorder_antrean(text, text) to anon, authenticated;

create or replace function public.pos_antrean_online_set(p_aktif boolean, p_menit int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_aktif is null or p_menit is null then raise exception 'Isi dulu pengaturannya'; end if;
  if p_menit not between 5 and 120 then raise exception 'Isi 5 sampai 120 menit'; end if;
  update kk_program set value = p_aktif::int where key = 'antrean_online';
  update kk_program set value = p_menit where key = 'antrean_online_menit';
end $$;
revoke execute on function public.pos_antrean_online_set(boolean, int) from public, anon;
grant execute on function public.pos_antrean_online_set(boolean, int) to authenticated;
