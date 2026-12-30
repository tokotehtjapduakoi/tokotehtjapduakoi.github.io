-- Batal kasir/uang-kembali.sql: batal nota kembali khusus pemilik, uang kembali tidak dicatat. Kolom catatan dibiarkan
-- supaya riwayat tidak hilang. Hitungan laci kembali ke cara lama: nota tunai yang batal keluar dari shift asalnya.
drop function if exists public.pos_batal_ajukan(uuid, text, boolean), public.pos_batal_data(), public.pos_uang_kembali(bigint),
  public.pos_nota_batal(text), public.pos_batal_setelan(), public.pos_batal_atur(boolean, int, text), public.pos_batal_kembalikan();
create or replace function public.pos_shift_expected(p_shift bigint) returns integer
language sql stable security definer set search_path = public as $$
  select s.cash_start + coalesce((
    select sum(case when n.price_mismatch and n.server_total > n.total then n.server_total else n.total end)
      from pos_notas n join pos_pay_methods m on m.id = n.method_id
     where n.shift_id = s.id and n.status = 'lunas' and m.kind = 'tunai'), 0)::int
    + coalesce((select sum(n.cash_part) from pos_notas n
     where n.shift_id = s.id and n.status = 'lunas' and n.cash_part > 0), 0)::int
    + coalesce((select sum(case when c.kind = 'tambah' then c.amount else -c.amount end)
                  from pos_cash_moves c where c.shift_id = s.id and not c.after_close and c.status <> 'ditolak'), 0)::int
    from pos_shifts s where s.id = p_shift
$$;

create or replace function public.pos_void_pending() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', q.id, 'nota_id', n.id, 'no', n.no, 'total', n.total, 'method', m.name,
      'client_at', n.client_at, 'cashier', coalesce(st.name, ''), 'reason', q.reason, 'photo_path', n.photo_path,
      'requested_at', q.requested_at,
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
  missing text[] := '{}'; v_note text;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_approve is null then raise exception 'Pilih setujui atau tolak'; end if;
  select * into q from pos_void_requests where id = p_req;
  if not found then raise exception 'Pengajuan tidak ada'; end if;
  -- urutan kunci: nota, lalu pengajuan (sama seperti pos_void_request: nota lebih dulu)
  select * into n from pos_notas where id = q.nota_id for update;
  select * into q from pos_void_requests where id = p_req for update;
  if q.decided_at is not null then raise exception 'Pengajuan sudah diputuskan'; end if;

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
   where exists (select 1 from pos_stock_moves h where h.ingredient_id = j.ingredient_id and h.kind = 'hitung'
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
  update pos_void_requests set decided_by = auth.uid(), decided_at = now(), approved = true, cards_note = v_note
   where id = p_req;
  perform pos__audit('pos_notas', n.id::text, 'void', jsonb_build_object('status', 'lunas'),
    jsonb_build_object('status', 'batal', 'nota', n.no, 'reason', q.reason, 'request', p_req,
                       'cards_missing', to_jsonb(missing)));
  return jsonb_build_object('approved', true, 'cards_missing', to_jsonb(missing));
end $$;

update public.kk_staff set jabatan = 'kasir_karavan' where jabatan = 'manajer';
alter table public.kk_staff drop constraint if exists kk_staff_jabatan_check;
alter table public.kk_staff add constraint kk_staff_jabatan_check
  check (jabatan is null or jabatan in ('kasir_karavan','kru_booth','admin_booth','supervisor'));
create or replace function public.kk__jabatan_peta(p_jabatan text) returns jsonb
language sql immutable set search_path = public as $$
  select case p_jabatan
    when 'kasir_karavan' then '{"role":"kasir","modules":[],"nama":"Kasir karavan"}'::jsonb
    when 'kru_booth'     then '{"role":"kasir","modules":[],"nama":"Kru booth"}'::jsonb
    when 'admin_booth'   then '{"role":"admin","modules":["booth"],"nama":"Admin booth"}'::jsonb
    when 'supervisor'    then '{"role":"admin","modules":["booth","cek"],"nama":"Supervisor"}'::jsonb
  end $$;
drop function if exists public.pos__batal_manajer(), public.pos__batal_uang(uuid);
