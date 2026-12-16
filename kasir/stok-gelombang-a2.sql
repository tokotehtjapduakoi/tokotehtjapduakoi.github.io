-- Stok bahan gelombang (a2): pesanan ke pemasok (saran 42 + 18 "dipesan -> tiba"), utang ke pemasok (42), retur (62).
-- Dijalankan SETELAH kasir/stok-gelombang-a.sql. Semua fungsi khusus pemilik (MFA) atau Claude (kunci service);
-- nilai rupiah dan utang tidak pernah sampai ke akun kru. Batalkan: kasir/batal-stok-gelombang-a2.sql.
--
-- Alur: pesan (status 'dipesan', stok belum berubah, terlihat "sudah dipesan · tiba X")
--       -> barang tiba: pemilik/Claude sesuaikan jumlah (pos_stok_draf_ubah) -> Setujui (stok masuk).
-- Bayar: 'lunas' (bawaan) atau 'utang' (+ jatuh tempo) -> pos_stok_utang_lunas saat dibayar.
-- Retur: barang dikembalikan ke pemasok -> stok berkurang (gerak 'koreksi', catatan "retur ...") dan nilai retur
--        mengurangi utang draf asal. Harga per satuan tidak berubah.

alter table public.pos_stock_drafts drop constraint if exists pos_stock_drafts_status_check;
alter table public.pos_stock_drafts add constraint pos_stock_drafts_status_check
  check (status in ('dipesan','draf','disetujui','ditolak'));
alter table public.pos_stock_drafts add column if not exists perkiraan_tiba date;
alter table public.pos_stock_drafts add column if not exists bayar text not null default 'lunas';
alter table public.pos_stock_drafts add column if not exists jatuh_tempo date;
alter table public.pos_stock_drafts add column if not exists lunas_at timestamptz;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'pos_stock_drafts_bayar_ok') then
    alter table public.pos_stock_drafts add constraint pos_stock_drafts_bayar_ok check (bayar in ('lunas','utang'));
  end if;
end $$;

create table if not exists public.pos_stock_returns(
  id bigserial primary key,
  draft_id bigint not null references public.pos_stock_drafts(id),
  baris jsonb not null check (jsonb_typeof(baris) = 'array'),
  nilai int not null default 0 check (nilai >= 0),
  alasan text not null check (length(alasan) between 3 and 200),
  source text not null check (source in ('app','claude')),
  at timestamptz not null default now()
);
create index if not exists pos_stock_returns_draft on public.pos_stock_returns(draft_id);
alter table public.pos_stock_returns enable row level security;
revoke all on table public.pos_stock_returns from public, anon, authenticated;
revoke all on sequence public.pos_stock_returns_id_seq from public, anon, authenticated;
grant select, insert, update, delete on table public.pos_stock_returns to service_role;
grant usage, select on sequence public.pos_stock_returns_id_seq to service_role;

-- Pesanan ke pemasok. p = isi draf biasa + {perkiraan_tiba?, bayar?, jatuh_tempo?}. Stok belum berubah.
create or replace function public.pos_stok_po_buat(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v jsonb; v_tiba date; v_bayar text := coalesce(nullif(p->>'bayar', ''), 'lunas'); v_tempo date;
begin
  if coalesce(p->>'perkiraan_tiba', '') !~ '^(\d{4}-\d{2}-\d{2})?$' or coalesce(p->>'jatuh_tempo', '') !~ '^(\d{4}-\d{2}-\d{2})?$' then
    raise exception 'Tanggal harus YYYY-MM-DD';
  end if;
  v_tiba := nullif(p->>'perkiraan_tiba', '')::date; v_tempo := nullif(p->>'jatuh_tempo', '')::date;
  if v_bayar not in ('lunas','utang') then raise exception 'Bayar: lunas atau utang'; end if;
  if v_tempo is not null and v_bayar <> 'utang' then raise exception 'Jatuh tempo hanya untuk utang'; end if;
  v := pos_stok_draf_tambah(p);  -- semua pemeriksaan isi + hak akses ada di sini
  update pos_stock_drafts set status = 'dipesan', perkiraan_tiba = v_tiba, bayar = v_bayar, jatuh_tempo = v_tempo
   where id = (v->>'id')::bigint;
  return v || jsonb_build_object('status', 'dipesan');
end $$;

-- Atur cara bayar draf/pesanan yang belum disetujui (mis. nota ternyata tempo 14 hari).
create or replace function public.pos_stok_draf_bayar(p_id bigint, p_bayar text, p_jatuh_tempo date) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform pos__stock_actor();
  if coalesce(p_bayar, '') not in ('lunas','utang') then raise exception 'Bayar: lunas atau utang'; end if;
  if p_jatuh_tempo is not null and p_bayar <> 'utang' then raise exception 'Jatuh tempo hanya untuk utang'; end if;
  update pos_stock_drafts set bayar = p_bayar, jatuh_tempo = p_jatuh_tempo
   where id = p_id and status in ('dipesan','draf');
  if not found then raise exception 'Draf tidak ada atau sudah diputus'; end if;
end $$;

-- Barang tiba: pesanan jadi draf biasa (siap disesuaikan lalu disetujui).
create or replace function public.pos_stok_po_tiba(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform pos__stock_actor();
  update pos_stock_drafts set status = 'draf' where id = p_id and status = 'dipesan';
  if not found then raise exception 'Pesanan tidak ada atau sudah tiba'; end if;
  perform pos__audit('pos_stock_drafts', p_id::text, 'tiba', null, null);
end $$;

-- Utang ke pemasok yang belum lunas: per draf (sisa = total - retur) dan jumlah per toko. Pemilik/Claude.
create or replace function public.pos_stok_utang_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform pos__stock_actor();
  return (with u as (
      select d.id, d.toko, d.tanggal, d.jatuh_tempo, coalesce(d.total, 0) as total,
             coalesce((select sum(r.nilai) from pos_stock_returns r where r.draft_id = d.id), 0) as retur
        from pos_stock_drafts d where d.status = 'disetujui' and d.bayar = 'utang' and d.lunas_at is null)
    select jsonb_build_object(
      'baris', coalesce(jsonb_agg(jsonb_build_object('id', id, 'toko', toko, 'tanggal', tanggal, 'jatuh_tempo', jatuh_tempo,
                 'sisa', greatest(total - retur, 0), 'lewat', jatuh_tempo < (now() at time zone 'Asia/Makassar')::date)
                 order by jatuh_tempo nulls last, tanggal), '[]'),
      'per_toko', coalesce((select jsonb_object_agg(toko, s) from (select toko, sum(greatest(total - retur, 0)) s from u group by toko) t), '{}'),
      'total', coalesce(sum(greatest(total - retur, 0)), 0)) from u);
end $$;

-- Tandai utang lunas (HANYA pemilik).
create or replace function public.pos_stok_utang_lunas(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  update pos_stock_drafts set lunas_at = now() where id = p_id and status = 'disetujui' and bayar = 'utang' and lunas_at is null;
  if not found then raise exception 'Utang tidak ada atau sudah lunas'; end if;
  perform pos__audit('pos_stock_drafts', p_id::text, 'lunas', null, null);
end $$;

-- Retur ke pemasok (HANYA pemilik). p_baris: [{bahan_id, qty (satuan dasar)}]; p_nilai = rupiah yang dikembalikan
-- atau dipotong dari utang. Bahan harus ada di draf asal dan qty tidak boleh melebihi yang masuk dikurangi retur sebelumnya.
create or replace function public.pos_stok_retur(p_draft bigint, p_baris jsonb, p_nilai int, p_alasan text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d record; x jsonb; v_ing bigint; v_qty numeric; v_masuk numeric; v_sudah numeric; v_id bigint;
  v_alasan text := trim(coalesce(p_alasan, ''));
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  select * into d from pos_stock_drafts where id = p_draft for update;
  if not found or d.status <> 'disetujui' then raise exception 'Retur hanya untuk belanja yang sudah disetujui'; end if;
  if length(v_alasan) not between 3 and 200 then raise exception 'Tulis alasan retur (3–200 huruf)'; end if;
  if p_nilai is null or p_nilai < 0 or p_nilai > coalesce(d.total, 0) then raise exception 'Nilai retur tidak valid'; end if;
  if jsonb_typeof(p_baris) is distinct from 'array' or jsonb_array_length(p_baris) = 0 then raise exception 'Pilih barang yang diretur'; end if;
  for x in select * from jsonb_array_elements(p_baris) loop
    if coalesce(x->>'bahan_id', '') !~ '^[0-9]{1,18}$' or coalesce(x->>'qty', '') !~ '^[0-9]+(\.[0-9]+)?$' then
      raise exception 'Isi retur tidak valid';
    end if;
    v_ing := (x->>'bahan_id')::bigint; v_qty := (x->>'qty')::numeric;
    select coalesce(sum(qty), 0) into v_masuk from pos_stock_moves
     where kind = 'masuk' and ingredient_id = v_ing and note like 'draf #' || p_draft || ' ·%';
    select coalesce(sum((y->>'qty')::numeric), 0) into v_sudah from pos_stock_returns r, jsonb_array_elements(r.baris) y
     where r.draft_id = p_draft and (y->>'bahan_id')::bigint = v_ing;
    if v_masuk = 0 then raise exception 'Bahan itu tidak ada di belanja ini'; end if;
    if v_qty <= 0 or v_qty > v_masuk - v_sudah then raise exception 'Jumlah retur melebihi yang diterima'; end if;
    insert into pos_stock_moves(ingredient_id, kind, qty, note, by_user, source)
    values (v_ing, 'koreksi', -v_qty, left('retur draf #' || p_draft || ' · ' || d.toko || ' · ' || v_alasan, 200), auth.uid(), 'app');
  end loop;
  insert into pos_stock_returns(draft_id, baris, nilai, alasan, source) values (p_draft, p_baris, p_nilai, v_alasan, 'app')
  returning id into v_id;
  perform pos__audit('pos_stock_returns', v_id::text, 'retur', null, jsonb_build_object('draf', p_draft, 'baris', p_baris, 'nilai', p_nilai));
  return jsonb_build_object('id', v_id);
end $$;

do $$ declare f text; begin
  foreach f in array array['public.pos_stok_po_buat(jsonb)', 'public.pos_stok_draf_bayar(bigint, text, date)',
    'public.pos_stok_po_tiba(bigint)', 'public.pos_stok_utang_list()', 'public.pos_stok_utang_lunas(bigint)',
    'public.pos_stok_retur(bigint, jsonb, integer, text)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;
