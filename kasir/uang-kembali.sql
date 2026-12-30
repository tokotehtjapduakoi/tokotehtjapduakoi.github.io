-- =====================================================================
-- Batal nota: uang kembali dicatat sekali, manajer boleh menyetujui, nota pembatalan (pemilik, 30 Des 2026).
-- Jalankan SETELAH kasir/setup.sql dan kolam/jabatan.sql. Aman diulang. Batal: kasir/batal-uang-kembali.sql
-- batal_aktif bawaan MATI: selama mati, batal berjalan persis seperti dulu. Diatur di Kasir > Atur > Batal nota.
--
-- Uang laci: nota yang batal tetap dihitung di shift asalnya (uangnya memang masuk), lalu uang kembali mengurangi
-- shift yang MENYERAHKAN, satu kali. Tunai dan QRIS memakai jalan yang sama; hitungan shift yang sudah tutup tidak berubah.
-- =====================================================================
alter table public.pos_settings add column if not exists batal_aktif boolean not null default false,
  add column if not exists batal_batas int check (batal_batas >= 0),            -- kosong = manajer tanpa batas
  add column if not exists batal_teks text not null default '' check (length(batal_teks) <= 200),
  add column if not exists batal_lama jsonb;                                    -- setelan sebelum yang terakhir
alter table public.pos_void_requests add column if not exists dibuat boolean,   -- minumannya sudah dibuat?
  add column if not exists kembali_rp int, add column if not exists kembali_at timestamptz,
  add column if not exists kembali_oleh uuid, add column if not exists kembali_shift bigint references public.pos_shifts(id);
create index if not exists pos_void_kembali_shift on public.pos_void_requests(kembali_shift) where kembali_shift is not null;
create index if not exists pos_void_nota on public.pos_void_requests(nota_id);

-- Jabatan manajer = kasir biasa + hak memutuskan batal (dan nanti selisih, RANCANGAN/koi/selisih-manajer).
alter table public.kk_staff drop constraint if exists kk_staff_jabatan_check;
alter table public.kk_staff add constraint kk_staff_jabatan_check
  check (jabatan is null or jabatan in ('kasir_karavan','kru_booth','manajer','admin_booth','supervisor'));
create or replace function public.kk__jabatan_peta(p_jabatan text) returns jsonb
language sql immutable set search_path = public as $$
  select case p_jabatan
    when 'kasir_karavan' then '{"role":"kasir","modules":[],"nama":"Kasir karavan"}'::jsonb
    when 'kru_booth'     then '{"role":"kasir","modules":[],"nama":"Kru booth"}'::jsonb
    when 'manajer'       then '{"role":"kasir","modules":[],"nama":"Manajer"}'::jsonb
    when 'admin_booth'   then '{"role":"admin","modules":["booth"],"nama":"Admin booth"}'::jsonb
    when 'supervisor'    then '{"role":"admin","modules":["booth","cek"],"nama":"Supervisor"}'::jsonb
  end $$;

-- Manajer wajib kode 2 langkah. Tidak memakai kk__kuat, supaya membatalkan admin-google.sql tidak merusak fungsi ini.
create or replace function public.pos__batal_manajer() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(auth.jwt()->>'aal', '') = 'aal2' and exists (select 1 from kk_staff where user_id = auth.uid() and role = 'kasir' and jabatan = 'manajer')
     and (select batal_aktif from pos_settings where id = 1)
$$;
-- Nota batal yang uang kembalinya dicatat (disetujui saat sakelar menyala).
create or replace function public.pos__batal_uang(p_nota uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from pos_void_requests q where q.nota_id = p_nota and q.approved and q.kembali_rp is not null)
$$;
revoke execute on function public.pos__batal_manajer(), public.pos__batal_uang(uuid) from public, anon, authenticated;

create or replace function public.pos_shift_expected(p_shift bigint) returns integer
language sql stable security definer set search_path = public as $$
  select s.cash_start + coalesce((
    select sum(case when n.status = 'lunas' and n.price_mismatch and n.server_total > n.total then n.server_total else n.total end)
      from pos_notas n join pos_pay_methods m on m.id = n.method_id
     where n.shift_id = s.id and (n.status = 'lunas' or pos__batal_uang(n.id)) and m.kind = 'tunai'), 0)::int
    + coalesce((select sum(n.cash_part) from pos_notas n
     where n.shift_id = s.id and (n.status = 'lunas' or pos__batal_uang(n.id)) and n.cash_part > 0), 0)::int
    + coalesce((select sum(case when c.kind = 'tambah' then c.amount else -c.amount end)
                  from pos_cash_moves c where c.shift_id = s.id and not c.after_close and c.status <> 'ditolak'), 0)::int
    - coalesce((select sum(q.kembali_rp) from pos_void_requests q where q.kembali_shift = s.id), 0)::int
    from pos_shifts s where s.id = p_shift
$$;

create or replace function public.pos_void_pending() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_pemilik boolean := kk_owner_mfa(); v_batas int := (select batal_batas from pos_settings where id = 1);
begin
  if not v_pemilik and not pos__batal_manajer() then raise exception 'Khusus pemilik'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', q.id, 'nota_id', n.id, 'no', n.no, 'total', n.total, 'method', m.name,
      'client_at', n.client_at, 'cashier', coalesce(st.name, ''), 'reason', q.reason, 'photo_path', n.photo_path,
      'requested_at', q.requested_at, 'dibuat', q.dibuat,
      -- manajer: bukan pengajuan atau notanya sendiri, dan tidak di atas batasnya
      'boleh', v_pemilik or (q.requested_by is distinct from auth.uid() and n.cashier <> auth.uid() and (v_batas is null or n.total <= v_batas)),
      'sendiri', auth.uid() in (q.requested_by, n.cashier),
      'claimed', coalesce(r.claimed_by is not null, false),
      'pulls', (select count(*) from kk_pulls p where r.claimed_by is not null and p.nota = r.nota),
      'lines', coalesce((select jsonb_agg(jsonb_build_object('item', l.item_name, 'variant', l.variant_name,
                                                              'qty', l.qty, 'price', l.price, 'free', l.free) order by l.id)
                           from pos_nota_lines l where l.nota_id = n.id), '[]'::jsonb))
      order by q.requested_at, q.id)
    from pos_void_requests q
    join pos_notas n on n.id = q.nota_id
    join pos_pay_methods m on m.id = n.method_id
    left join kk_staff st on st.user_id = n.cashier
    left join kk_receipts r on r.pos_nota_id = n.id
    where q.decided_at is null), '[]'::jsonb);
end $$;

create or replace function public.pos_void_decide(p_req bigint, p_approve boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  q pos_void_requests; n pos_notas; r kk_receipts; pl record; have int;
  missing text[] := '{}'; v_note text; v_pemilik boolean := kk_owner_mfa(); v_set pos_settings;
begin
  if not v_pemilik and not pos__batal_manajer() then raise exception 'Khusus pemilik'; end if;
  if p_approve is null then raise exception 'Pilih setujui atau tolak'; end if;
  select * into q from pos_void_requests where id = p_req;
  if not found then raise exception 'Pengajuan tidak ada'; end if;
  -- urutan kunci: nota, lalu pengajuan (sama seperti pos_void_request: nota lebih dulu)
  select * into n from pos_notas where id = q.nota_id for update;
  select * into q from pos_void_requests where id = p_req for update;
  if q.decided_at is not null then raise exception 'Pengajuan sudah diputuskan'; end if;

  select * into v_set from pos_settings where id = 1;
  if not v_pemilik then
    if auth.uid() in (q.requested_by, n.cashier) then raise exception 'Tidak bisa memutuskan pengajuanmu sendiri. Minta pemilik'; end if;
    if n.total > v_set.batal_batas then raise exception 'Di atas batas manajer. Minta pemilik'; end if;
  end if;

  if not p_approve then
    update pos_void_requests set decided_by = auth.uid(), decided_at = now(), approved = false where id = p_req;
    perform pos__audit('pos_void_requests', p_req::text, 'tolak_void', null,
      jsonb_build_object('nota', n.no, 'reason', q.reason));
    return jsonb_build_object('approved', false, 'cards_missing', '[]'::jsonb);
  end if;

  if n.status <> 'lunas' then raise exception 'Nota sudah batal'; end if;
  update pos_notas set status = 'batal', voided_at = now() where id = n.id;
  -- Stok bahan dikembalikan: kebalikan dari stok keluar nota ini.
  insert into pos_stock_moves(ingredient_id, kind, qty, nota_id, by_user, note)
  select ingredient_id, 'batal', -sum(qty), n.id, auth.uid(), 'Nota ' || n.no || ' dibatalkan'
    from pos_stock_moves where nota_id = n.id and kind = 'jual'
   group by ingredient_id;
  -- Minumannya sudah dibuat: bahannya terpakai, jadi dicatat terbuang (stok seharusnya tidak naik).
  if q.dibuat then
    insert into pos_stock_moves(ingredient_id, kind, qty, nota_id, by_user, note, reason)
    select ingredient_id, 'waste', sum(qty), n.id, auth.uid(), 'Nota ' || n.no || ' batal, sudah dibuat', 'gagal'
      from pos_stock_moves where nota_id = n.id and kind = 'jual'
     group by ingredient_id;
  end if;
  -- Bahan yang sudah dihitung SETELAH nota ini terjual: hitungan rak sudah tanpa porsi itu, jadi stok seharusnya
  -- tidak boleh naik lagi. Baris penyeimbang (kind 'hitung', nota_id nota ini) menahan stok sama dengan hitungan,
  -- supaya hitung berikutnya tidak menunjukkan kekurangan palsu. Laporan menghitungnya sebagai batal, bukan selisih.
  insert into pos_stock_moves(ingredient_id, kind, qty, nota_id, count_id, by_user, note)
  select j.ingredient_id, 'hitung', j.qty, n.id,
         (select h.count_id from pos_stock_moves h where h.ingredient_id = j.ingredient_id and h.kind = 'hitung'
             and h.nota_id is null order by h.at desc, h.id desc limit 1),
         auth.uid(), 'penyeimbang void nota ' || n.no
    from (select ingredient_id, sum(qty) as qty, max(at) as at from pos_stock_moves
           where nota_id = n.id and kind = 'jual' group by ingredient_id) j
   where q.dibuat is not true
     and exists (select 1 from pos_stock_moves h where h.ingredient_id = j.ingredient_id and h.kind = 'hitung'
                    and h.nota_id is null and h.at > j.at);
  -- Total 0 tidak punya baris kk_receipts.
  select * into r from kk_receipts where pos_nota_id = n.id for update;
  if found then
    update kk_receipts set voided_at = now() where nota = r.nota;
    if r.claimed_by is not null then
      -- hitungan member yang naik saat klaim ikut diturunkan (kk__draw selalu menaikkan trx/spent,
      -- juga untuk nota too_small; tak boleh di bawah 0)
      update kk_members set trx = greatest(trx - 1, 0), spent = greatest(spent - r.total, 0)
       where user_id = r.claimed_by;
      -- tarik kartu hasil klaim: satu kartu per baris tarikan, selama inventori member masih ada
      for pl in select id, member_id, card_id from kk_pulls where nota = r.nota order by id loop
        select qty into have from kk_inventory where member_id = pl.member_id and card_id = pl.card_id for update;
        if coalesce(have, 0) > 0 then
          update kk_inventory set qty = qty - 1 where member_id = pl.member_id and card_id = pl.card_id;
        else
          missing := missing || pl.card_id;
        end if;
      end loop;
    end if;
  end if;
  if cardinality(missing) > 0 then
    v_note := 'Kartu sudah tidak ada di inventori: ' || array_to_string(missing, ', ');
  end if;
  update pos_void_requests set decided_by = auth.uid(), decided_at = now(), approved = true, cards_note = v_note,
         kembali_rp = case when v_set.batal_aktif and n.total > 0 then n.total end
   where id = p_req;
  perform pos__audit('pos_notas', n.id::text, 'void', jsonb_build_object('status', 'lunas'),
    jsonb_build_object('status', 'batal', 'nota', n.no, 'reason', q.reason, 'request', p_req,
                       'cards_missing', to_jsonb(missing)));
  return jsonb_build_object('approved', true, 'cards_missing', to_jsonb(missing));
end $$;

create or replace function public.pos_batal_ajukan(p_nota uuid, p_reason text, p_dibuat boolean) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  if p_dibuat is null then raise exception 'Jawab dulu: minumannya sudah dibuat?'; end if;
  v_id := pos_void_request(p_nota, p_reason);
  update pos_void_requests set dibuat = p_dibuat where id = v_id;
  return v_id;
end $$;

-- Layar kru: uang kembali yang belum diserahkan, dan yang selesai 12 jam terakhir (untuk cetak). Semua kru, supaya kasir pengganti bisa melanjutkan.
create or replace function public.pos_batal_data() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_set pos_settings; v_cabang int;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  select * into v_set from pos_settings where id = 1;
  select cabang_id into v_cabang from pos_shifts where cashier = auth.uid() and closed_at is null order by id desc limit 1;
  return jsonb_build_object('aktif', v_set.batal_aktif, 'teks', v_set.batal_teks,
    'manajer', v_set.batal_aktif and exists (select 1 from kk_staff where user_id = auth.uid() and role = 'kasir' and jabatan = 'manajer'),
    'daftar', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'nota_id', n.id, 'no', n.no, 'at', n.client_at, 'total', n.total,
        'metode', m.name, 'jumlah', q.kembali_rp, 'batal_at', q.decided_at, 'selesai', q.kembali_at,
        'lines', coalesce((select jsonb_agg(jsonb_build_object('item', l.item_name, 'variant', l.variant_name, 'qty', l.qty,
                   'price', l.price, 'free', l.free, 'options', l.options) order by l.id)
                   from pos_nota_lines l where l.nota_id = n.id), '[]'::jsonb)) order by q.decided_at, q.id)
      from pos_void_requests q join pos_notas n on n.id = q.nota_id join pos_pay_methods m on m.id = n.method_id
     where q.approved and q.kembali_rp is not null and (q.kembali_at is null or q.kembali_at > now() - interval '12 hours')
       and (v_cabang is null or n.cabang_id = v_cabang)), '[]'::jsonb));
end $$;

-- "Uang sudah dikembalikan". Jumlah diambil dari nota, tidak diketik. Ditekan lagi = jawaban yang sama, tidak dicatat dua kali.
create or replace function public.pos_uang_kembali(p_req bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare q pos_void_requests; s pos_shifts;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  -- urutan kunci: shift, lalu pengajuan; tutup toko yang bersamaan menunggu atau ditolak di sini
  select * into s from pos_shifts where cashier = auth.uid() and closed_at is null order by id desc limit 1 for update;
  select * into q from pos_void_requests where id = p_req for update;
  if not found then raise exception 'Pengajuan tidak ada'; end if;
  if q.approved is not true then raise exception 'Batalnya belum disetujui'; end if;
  if q.kembali_rp is null then raise exception 'Tidak ada uang yang perlu dikembalikan'; end if;
  if q.kembali_at is null then
    if s.id is null then raise exception 'Buka toko dulu, uangnya diambil dari laci shift kamu'; end if;
    if s.cabang_id <> (select cabang_id from pos_notas where id = q.nota_id) then raise exception 'Nota ini dari cabang lain'; end if;
    update pos_void_requests set kembali_at = now(), kembali_oleh = auth.uid(), kembali_shift = s.id where id = q.id returning * into q;
    perform pos__audit('pos_void_requests', q.id::text, 'uang_kembali', null, jsonb_build_object('jumlah', q.kembali_rp, 'shift', s.id));
  end if;
  return jsonb_build_object('id', q.id, 'jumlah', q.kembali_rp, 'selesai', q.kembali_at);
end $$;

-- Halaman nota online: pemegang kode nota ITU SAJA. Tanpa nama kru, alasan, atau penyetuju.
create or replace function public.pos_nota_batal(p_kode text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('at', q.decided_at, 'jumlah', q.kembali_rp, 'diserahkan', q.kembali_at,
                            'teks', (select batal_teks from pos_settings where id = 1))
    from pos__nota_dari_kode(p_kode) r join pos_void_requests q on q.nota_id = r.pos_nota_id
   where q.approved and q.kembali_rp is not null
$$;

-- ---------- Pemilik: Atur > Batal nota ----------
create or replace function public.pos_batal_setelan() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_set pos_settings;
begin
  if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;
  select * into v_set from pos_settings where id = 1;
  return jsonb_build_object('aktif', v_set.batal_aktif, 'batas', v_set.batal_batas, 'teks', v_set.batal_teks, 'lama', v_set.batal_lama,
    'staf', coalesce((select jsonb_agg(jsonb_build_object('id', user_id, 'nama', name, 'manajer', coalesce(jabatan = 'manajer', false)) order by name)
                        from kk_staff where role = 'kasir'), '[]'::jsonb),
    'per_orang', coalesce((select jsonb_agg(jsonb_build_object('nama', x.nama, 'n', x.n, 'total', x.total) order by x.n desc, x.nama)
      from (select coalesce(st.name, '') as nama, count(*) as n, sum(n.total) as total
              from pos_void_requests q join pos_notas n on n.id = q.nota_id left join kk_staff st on st.user_id = n.cashier
             where q.approved and q.decided_at > now() - interval '30 days' group by 1) x), '[]'::jsonb),
    'riwayat', coalesce((select jsonb_agg(to_jsonb(x) order by x.diajukan desc) from (
      select n.no, n.total, m.name as metode, q.reason as alasan, q.dibuat, q.approved as setuju, q.requested_at as diajukan, q.decided_at as diputuskan,
             q.kembali_rp as jumlah, q.kembali_at as diserahkan, a.name as mengajukan, b.name as memutuskan, c.name as menyerahkan
        from pos_void_requests q join pos_notas n on n.id = q.nota_id join pos_pay_methods m on m.id = n.method_id
        left join kk_staff a on a.user_id = q.requested_by left join kk_staff b on b.user_id = q.decided_by
        left join kk_staff c on c.user_id = q.kembali_oleh
       order by q.requested_at desc limit 30) x), '[]'::jsonb));
end $$;

create or replace function public.pos_batal_atur(p_aktif boolean, p_batas int, p_teks text) returns void
language plpgsql security definer set search_path = public as $$
declare v_lama jsonb; v_baru jsonb;
begin
  if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_aktif is null then raise exception 'Sakelar harus nyala atau mati'; end if;
  if p_batas < 0 or p_batas > 100000000 then raise exception 'Batas tidak valid'; end if;
  if length(trim(coalesce(p_teks, ''))) > 200 then raise exception 'Teks paling panjang 200 huruf'; end if;
  select jsonb_build_object('aktif', batal_aktif, 'batas', batal_batas, 'teks', batal_teks) into v_lama from pos_settings where id = 1 for update;
  v_baru := jsonb_build_object('aktif', p_aktif, 'batas', p_batas, 'teks', trim(coalesce(p_teks, '')));
  if v_lama = v_baru then return; end if;
  update pos_settings set batal_aktif = p_aktif, batal_batas = p_batas, batal_teks = trim(coalesce(p_teks, '')), batal_lama = v_lama where id = 1;
  perform pos__audit('pos_settings', '1', 'batal_nota', v_lama, v_baru);
end $$;

create or replace function public.pos_batal_kembalikan() returns void
language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;
  select batal_lama into v from pos_settings where id = 1;
  if v is null then raise exception 'Belum ada setelan sebelumnya'; end if;
  perform pos_batal_atur((v->>'aktif')::boolean, (v->>'batas')::int, v->>'teks');
end $$;

revoke execute on function public.pos_batal_ajukan(uuid, text, boolean), public.pos_batal_data(), public.pos_uang_kembali(bigint),
  public.pos_batal_setelan(), public.pos_batal_atur(boolean, int, text), public.pos_batal_kembalikan() from public, anon;
grant execute on function public.pos_batal_ajukan(uuid, text, boolean), public.pos_batal_data(), public.pos_uang_kembali(bigint),
  public.pos_batal_setelan(), public.pos_batal_atur(boolean, int, text), public.pos_batal_kembalikan() to authenticated;
revoke execute on function public.pos_nota_batal(text) from public;
grant execute on function public.pos_nota_batal(text) to anon, authenticated;
