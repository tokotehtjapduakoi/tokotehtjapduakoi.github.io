-- =====================================================================
-- Cari nota lama lewat nomor + layar Kasir tidak tidur (pemilik, 31 Des 2026: "Gas buatkan pratinjaunya").
-- Jalankan SETELAH kasir/cabang-c2.sql. Aman diulang. Batal: kasir/batal-nota-lama.sql
-- Nomor nota berurutan, jadi tanpa batas orang bisa membuka semuanya dan menjumlahkan omzet. Karena itu:
-- satu nota per pencarian, hanya saat shift sendiri terbuka, hanya cabang shift itu, 20 pencarian per jam, semuanya tercatat.
-- Tidak keluar: foto bukti, nomor HP, voucher, uang diterima. Sakelar bawaan NYALA, di Kasir > Atur > Nota lama dan layar.
-- =====================================================================
create table if not exists public.pos_nota_lama_setelan(
  id int primary key default 1 check (id = 1), cari boolean not null default true, layar boolean not null default true,
  hari int not null default 7 check (hari between 1 and 31), lama jsonb);  -- lama = setelan sebelum yang terakhir
insert into public.pos_nota_lama_setelan(id) values (1) on conflict do nothing;
create table if not exists public.pos_nota_lama_catatan(
  id bigserial primary key, user_id uuid not null, no text not null, ketemu boolean not null, at timestamptz not null default now());
create index if not exists pos_nota_lama_catatan_user_at on public.pos_nota_lama_catatan(user_id, at);
alter table public.pos_nota_lama_setelan enable row level security;
alter table public.pos_nota_lama_catatan enable row level security;
revoke all on public.pos_nota_lama_setelan, public.pos_nota_lama_catatan from public, anon, authenticated;
revoke all on sequence public.pos_nota_lama_catatan_id_seq from public, anon, authenticated;
grant select, insert, update, delete on public.pos_nota_lama_setelan, public.pos_nota_lama_catatan to service_role;
grant usage, select on sequence public.pos_nota_lama_catatan_id_seq to service_role;

create or replace function public.pos_nota_lama_data() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce(kk_is_staff(), false) then raise exception 'Khusus kasir'; end if;
  return (select jsonb_build_object('cari', cari, 'layar', layar, 'hari', hari) from pos_nota_lama_setelan where id = 1);
end $$;

-- Kosong (null) = tidak ketemu; jawabannya sama untuk nomor salah, terlalu lama, dan cabang lain.
create or replace function public.pos_nota_lama_cari(p_no text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); bos boolean := coalesce(kk_owner_mfa(), false); a pos_nota_lama_setelan; v_cab int; r jsonb;
        v_no text := upper(left(trim(coalesce(p_no, '')), 24)); v_awal timestamptz;
begin
  if not coalesce(kk_is_staff(), false) then raise exception 'Khusus kasir'; end if;
  select * into a from pos_nota_lama_setelan where id = 1;
  if not coalesce(a.cari, false) then raise exception 'Cari nota lama sedang dimatikan'; end if;
  if not bos then
    select s.cabang_id into v_cab from pos_shifts s where s.cashier = u and s.closed_at is null order by s.id desc limit 1;
    if not found then raise exception 'Buka toko dulu'; end if;
    perform pg_advisory_xact_lock(hashtextextended('nota-lama' || u::text, 0));  -- ketukan serentak tidak melewati batas
    if (select count(*) from pos_nota_lama_catatan where user_id = u and at > now() - interval '1 hour') >= 20 then
      raise exception 'Terlalu banyak mencari, coba sebentar lagi'; end if;
  end if;
  -- tanpa kode cabang ("261230-014"): pakai cabang shift ini; pemilik tanpa shift = cabang pertama
  if v_no ~ '^[0-9]{6}-[0-9]+$' then v_no := coalesce((select kode from pos_cabang where id = coalesce(v_cab, 1)), 'K') || v_no; end if;
  v_awal := ((now() at time zone 'Asia/Makassar')::date - a.hari)::timestamp at time zone 'Asia/Makassar';  -- sejak awal hari itu, bukan jam sekarang
  select jsonb_build_object('id', n.id, 'no', n.no, 'client_at', n.client_at, 'total', n.total, 'method', m.name, 'status', n.status,
           'offline', n.offline, 'kasir', coalesce((select nullif(trim(k.name), '') from kk_staff k where k.user_id = n.cashier), 'Sudah keluar'),
           'lines', coalesce((select jsonb_agg(jsonb_build_object('item', l.item_name, 'variant', l.variant_name, 'qty', l.qty, 'price', l.price,
                                                                  'free', l.free, 'options', l.options, 'note', l.note) order by l.id)
                                from pos_nota_lines l where l.nota_id = n.id), '[]'::jsonb))
    into r
    from pos_notas n join pos_shifts s on s.id = n.shift_id join pos_pay_methods m on m.id = n.method_id
   where n.no = v_no and n.client_at >= v_awal and (bos or s.cabang_id = v_cab);
  insert into pos_nota_lama_catatan(user_id, no, ketemu) values (u, v_no, r is not null);
  return r;
end $$;

-- Pemilik (2 langkah): lihat dan atur. Kosong = tidak diubah.
create or replace function public.pos_nota_lama_atur(p_cari boolean default null, p_layar boolean default null, p_hari int default null) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(kk_owner_mfa(), false) then raise exception 'Khusus pemilik'; end if;
  update pos_nota_lama_setelan set cari = coalesce(p_cari, cari), layar = coalesce(p_layar, layar), hari = coalesce(p_hari, hari),
    lama = jsonb_build_object('cari', cari, 'layar', layar, 'hari', hari)
   where id = 1 and (coalesce(p_cari, cari), coalesce(p_layar, layar), coalesce(p_hari, hari)) is distinct from (cari, layar, hari);
  return (select to_jsonb(s) - 'id' from pos_nota_lama_setelan s where id = 1) || jsonb_build_object('dicari', coalesce((
    select jsonb_agg(x order by x.at desc) from (
      select coalesce(k.name, 'Sudah keluar') as nama, c.no, c.ketemu, c.at from pos_nota_lama_catatan c left join kk_staff k on k.user_id = c.user_id
       where c.at > now() - interval '7 days' order by c.at desc limit 30) x), '[]'::jsonb));
end $$;
create or replace function public.pos_nota_lama_kembalikan() returns jsonb
language plpgsql security definer set search_path = public as $$
declare l jsonb := (select lama from pos_nota_lama_setelan where id = 1);
begin
  if not coalesce(kk_owner_mfa(), false) then raise exception 'Khusus pemilik'; end if;
  return pos_nota_lama_atur((l->>'cari')::boolean, (l->>'layar')::boolean, (l->>'hari')::int);
end $$;
revoke execute on function public.pos_nota_lama_data(), public.pos_nota_lama_cari(text), public.pos_nota_lama_atur(boolean, boolean, int),
  public.pos_nota_lama_kembalikan() from public, anon;
grant execute on function public.pos_nota_lama_data(), public.pos_nota_lama_cari(text), public.pos_nota_lama_atur(boolean, boolean, int),
  public.pos_nota_lama_kembalikan() to authenticated;
