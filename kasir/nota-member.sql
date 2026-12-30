-- =====================================================================
-- Nota cepat untuk member yang datang lagi (pemilik, 31 Des 2026: "scan atau sebut email", "utama nota email dulu").
-- Jalankan SETELAH kasir/masuk-acc.sql. Aman diulang. Batal: kasir/batal-nota-member.sql
-- Sebut email: nota ke emailnya saja, member membuka sendiri. Scan kartu: nota juga menunggu di Kolam miliknya.
-- Kasir tidak pernah menerima email utuh atau id member, hanya tiket acak sekali pakai. Tiket gagal tidak menggagalkan Lunas.
-- Sakelar bawaan MATI, di Kasir > Atur > Nota member.
-- =====================================================================
create table if not exists public.pos_member_setelan(
  id int primary key default 1 check (id = 1), sebut boolean not null default false, scan boolean not null default false,
  maks_jam int not null default 60 check (maks_jam between 10 and 300), lama jsonb);  -- lama = setelan sebelum yang terakhir
insert into public.pos_member_setelan(id) values (1) on conflict do nothing;
create table if not exists public.pos_member_tiket(
  id uuid primary key default gen_random_uuid(), cashier uuid not null, member uuid not null references public.kk_members(user_id) on delete cascade,
  cara text not null check (cara in ('sebut', 'scan')), habis timestamptz not null default now() + interval '30 minutes', nota_id uuid);
create table if not exists public.pos_member_kartu(  -- satu kartu berlaku per member; yang disimpan hanya sidiknya
  member uuid primary key references public.kk_members(user_id) on delete cascade, token_hash text not null, kode_hash text not null, habis timestamptz not null);
create table if not exists public.pos_member_nota(
  nota_id uuid primary key references public.pos_notas(id) on delete cascade, member uuid not null references public.kk_members(user_id) on delete cascade,
  kode text not null, at timestamptz not null default now());
create index if not exists pos_member_nota_member on public.pos_member_nota(member);
alter table public.pos_member_cek_log add column if not exists kind text not null default 'email';  -- email | cari | salah
alter table public.pos_member_setelan enable row level security;
alter table public.pos_member_tiket enable row level security;
alter table public.pos_member_kartu enable row level security;
alter table public.pos_member_nota enable row level security;
revoke all on public.pos_member_setelan, public.pos_member_tiket, public.pos_member_kartu, public.pos_member_nota from public, anon, authenticated;
grant select, insert, update, delete on public.pos_member_setelan, public.pos_member_tiket, public.pos_member_kartu, public.pos_member_nota to service_role;

create or replace function public.pos__member_singkat(p text) returns text language sql immutable set search_path = public as $$
  select left(k[1], 20) || case when k[2] <> '' then ' ' || upper(left(k[2], 1)) || '.' else '' end
    from (select regexp_split_to_array(trim(coalesce(p, '')), '\s+') k) x $$;
create or replace function public.pos__member_samar(p text) returns text language sql immutable set search_path = public as $$
  select case when length(d) >= 6 then left(d, 4) || '••••' || right(d, 1) else left(d, 1) || '••••' end || '@' || split_part(p, '@', 2)
    from (select split_part(p, '@', 1) d) x where p is not null $$;
create or replace function public.pos__member_hash(p text) returns text language sql immutable set search_path = public as $$
  select encode(extensions.digest(p, 'sha256'), 'hex') $$;

create or replace function public.pos_member_sakelar() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce(kk_is_staff(), false) then raise exception 'Khusus staf'; end if;
  return (select jsonb_build_object('sebut', sebut, 'scan', scan) from pos_member_setelan where id = 1);
end $$;

create or replace function public.pos_member_cari(p_awal text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t text := lower(trim(coalesce(p_awal, ''))); s pos_member_setelan; v_ids uuid[]; v_hasil jsonb;
begin
  if not coalesce(kk_is_staff(), false) then raise exception 'Khusus staf'; end if;
  select * into s from pos_member_setelan where id = 1;
  if not coalesce(s.sebut, false) then raise exception 'Cari member dimatikan pemilik'; end if;
  if length(split_part(t, '@', 1)) < 4 or length(t) > 254 then raise exception 'Ketik minimal 4 huruf depan emailnya'; end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_member:' || auth.uid()::text, 0));  -- batas tidak bisa dilewati dengan panggilan bersamaan
  delete from pos_member_cek_log where at < now() - interval '1 day';
  if (select count(*) from pos_member_cek_log where by_user = auth.uid() and kind <> 'salah' and at > now() - interval '1 hour') >= s.maks_jam then
    raise exception 'Terlalu banyak cari member. Ketik emailnya lengkap.';
  end if;
  insert into pos_member_cek_log(by_user, kind) values (auth.uid(), 'cari');
  delete from pos_member_tiket where habis < now() - interval '1 day';
  -- left() = pencocokan huruf biasa, jadi % dan _ bukan tanda pencarian
  select array_agg(user_id) into v_ids from (select user_id from kk_members where left(lower(email), length(t)) = t limit 4) x;
  if cardinality(v_ids) > 3 then return '{"banyak":true,"hasil":[]}'; end if;
  with b as (insert into pos_member_tiket(cashier, member, cara) select auth.uid(), u, 'sebut' from unnest(v_ids) u returning id, member)
  select jsonb_agg(jsonb_build_object('tiket', b.id, 'nama', pos__member_singkat(coalesce(m.nama_lengkap, m.nickname)), 'samar', pos__member_samar(m.email)) order by m.nickname, m.email)
    into v_hasil from b join kk_members m on m.user_id = b.member;
  return jsonb_build_object('banyak', false, 'hasil', coalesce(v_hasil, '[]'::jsonb));
end $$;

create or replace function public.pos_member_scan(p_kode text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_token boolean := coalesce(trim(p_kode) ~ '^KOI:[0-9a-f]{32}$', false); v_isi text; v_member uuid; v_tiket uuid;
begin
  if not coalesce(kk_is_staff(), false) then raise exception 'Khusus staf'; end if;
  if not coalesce((select scan from pos_member_setelan where id = 1), false) then raise exception 'Scan kartu dimatikan pemilik'; end if;
  v_isi := case when v_token then substr(trim(p_kode), 5) else regexp_replace(upper(coalesce(p_kode, '')), '[^A-Z0-9]', '', 'g') end;
  if not v_token then
    perform pg_advisory_xact_lock(hashtextextended('pos_member:' || auth.uid()::text, 0));
    if (select count(*) from pos_member_cek_log where by_user = auth.uid() and kind = 'salah' and at > now() - interval '10 minutes') >= 10 then
      raise exception 'Terlalu banyak kode salah. Tunggu 10 menit, atau ketik emailnya.';
    end if;
  end if;
  delete from pos_member_kartu where habis > now() and case when v_token then token_hash else kode_hash end = pos__member_hash(v_isi) returning member into v_member;
  if v_member is null then
    if not v_token then insert into pos_member_cek_log(by_user, kind) values (auth.uid(), 'salah'); end if;
    return '{"ok":false}';
  end if;
  insert into pos_member_tiket(cashier, member, cara) values (auth.uid(), v_member, 'scan') returning id into v_tiket;
  return (select jsonb_build_object('ok', true, 'tiket', v_tiket, 'nama', pos__member_singkat(coalesce(nama_lengkap, nickname)), 'samar', pos__member_samar(email))
    from kk_members where user_id = v_member);
end $$;

-- Kolam: kartu 2 menit untuk ditunjukkan ke kasir. Kartu lama langsung mati.
create or replace function public.kk_kartu_buat() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_token text := encode(extensions.gen_random_bytes(16), 'hex'); b bytea := extensions.gen_random_bytes(6); v_kode text;
begin
  if not exists (select 1 from kk_members where user_id = auth.uid()) then raise exception 'Masuk sebagai member dulu'; end if;
  if not coalesce((select scan from pos_member_setelan where id = 1), false) then raise exception 'Kartu member sedang dimatikan'; end if;
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', get_byte(b, i) % 31 + 1, 1), '') into v_kode from generate_series(0, 5) i;
  insert into pos_member_kartu(member, token_hash, kode_hash, habis)
    values (auth.uid(), pos__member_hash(v_token), pos__member_hash(v_kode), now() + interval '2 minutes')
    on conflict (member) do update set token_hash = excluded.token_hash, kode_hash = excluded.kode_hash, habis = excluded.habis;
  return jsonb_build_object('token', 'KOI:' || v_token, 'kode', v_kode, 'detik', 120);
end $$;

-- Nota hasil scan yang belum dibuka. Dibuka lewat kk_claim_code, jadi semua aturannya (sekali, batal, nota sendiri) tetap berlaku.
create or replace function public.kk_nota_menunggu() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'nyala', coalesce((select s.scan from pos_member_setelan s where s.id = 1), false) and exists (select 1 from kk_members where user_id = auth.uid()),
    'nota', coalesce((select jsonb_agg(jsonb_build_object('kode', n.kode, 'total', r.total, 'at', n.at) order by n.at)
      from pos_member_nota n join kk_receipts r on r.pos_nota_id = n.nota_id join kk_members m on m.user_id = n.member
     where n.member = auth.uid() and r.claimed_by is null and r.voided_at is null and not r.held and r.expires_at > now()
       and (r.bound_email is null or r.bound_email = m.email) and (r.bound_phone is null or r.bound_phone = m.phone)), '[]'::jsonb)) $$;

create or replace function public.pos__member_kirim(p jsonb, p_nota uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_t uuid; m kk_members; v_cara text; v_kode text := upper(regexp_replace(coalesce(p->>'code', ''), '[\s-]', '', 'g')); r jsonb;
begin
  if p->>'member_tiket' ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then v_t := (p->>'member_tiket')::uuid; end if;
  -- nota yang sama boleh dikirim ulang (sinyal putus); nota lain tidak bisa memakai tiketnya
  update pos_member_tiket t set nota_id = p_nota where t.id = v_t and t.cashier = auth.uid() and (t.nota_id = p_nota or (t.nota_id is null and t.habis > now()))
    returning t.cara into v_cara;
  if v_cara is null then
    insert into pos_nota_lewat(nota_id, cashier, alasan, catatan) values (p_nota, auth.uid(), 'lainnya', 'pilihan member kedaluwarsa') on conflict (nota_id) do nothing;
    return '{"kirim":"member_habis"}';
  end if;
  select k.* into m from kk_members k join pos_member_tiket t on t.member = k.user_id where t.id = v_t;
  r := jsonb_build_object('member', pos__member_singkat(coalesce(m.nama_lengkap, m.nickname)));
  if not exists (select 1 from kk_receipts where pos_nota_id = p_nota and code_hash = pos__member_hash(v_kode)) then return r || '{"kirim":"tanpa_kode"}'; end if;
  -- bound_phone sengaja tidak diisi: kolom itu bisa dibaca kasir pembuat nota
  update kk_receipts set bound_email = m.email, expires_at = greatest(expires_at, now() + interval '7 days')
   where pos_nota_id = p_nota and bound_phone is null and claimed_by is null and voided_at is null;
  if v_cara = 'scan' then
    delete from pos_member_nota where at < now() - interval '30 days';
    insert into pos_member_nota(nota_id, member, kode) values (p_nota, m.user_id, v_kode) on conflict (nota_id) do nothing;
  end if;
  return r || jsonb_build_object('kirim', case when m.email is null then 'kartu' else 'email:' || pos__email_antre(p_nota, m.email, v_kode) end);
end $$;

-- Satu baris disisipkan ke pos_checkout_kirim, di dalam blok yang tidak pernah menggagalkan Lunas.
do $do$
declare d text := pg_get_functiondef('public.pos_checkout_kirim(jsonb)'::regprocedure); a text := '    v_e := pos__email(p->>''email'');';
begin
  if position('pos__member_kirim' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'pos_checkout_kirim berubah, cek dulu'; end if;
  execute replace(d, a, '    if p ? ''member_tiket'' then return r || pos__member_kirim(p, v_id); end if;' || chr(10) || a);
end $do$;

create or replace function public.pos_member_atur(p_sebut boolean default null, p_scan boolean default null, p_maks int default null) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(kk_owner_mfa(), false) then raise exception 'Khusus pemilik'; end if;
  if p_maks not between 10 and 300 then raise exception 'Isi 10 sampai 300 per jam'; end if;
  update pos_member_setelan set sebut = coalesce(p_sebut, sebut), scan = coalesce(p_scan, scan), maks_jam = coalesce(p_maks, maks_jam),
    lama = jsonb_build_object('sebut', sebut, 'scan', scan, 'maks_jam', maks_jam)
   where id = 1 and (coalesce(p_sebut, sebut), coalesce(p_scan, scan), coalesce(p_maks, maks_jam)) is distinct from (sebut, scan, maks_jam);
  return (select to_jsonb(s) - 'id' from pos_member_setelan s where id = 1) || jsonb_build_object('hari_ini', coalesce((
    select jsonb_agg(jsonb_build_object('nama', x.nama, 'cari', x.n) order by x.n desc, x.nama) from (
      select coalesce(k.name, 'Sudah keluar') as nama, count(*) n from pos_member_cek_log c left join kk_staff k on k.user_id = c.by_user
       where c.kind = 'cari' and (c.at at time zone 'Asia/Makassar')::date = (now() at time zone 'Asia/Makassar')::date group by 1) x), '[]'::jsonb));
end $$;
create or replace function public.pos_member_kembalikan() returns jsonb
language plpgsql security definer set search_path = public as $$
declare l jsonb := (select lama from pos_member_setelan where id = 1);
begin
  if not coalesce(kk_owner_mfa(), false) then raise exception 'Khusus pemilik'; end if;
  return pos_member_atur((l->>'sebut')::boolean, (l->>'scan')::boolean, (l->>'maks_jam')::int);
end $$;

revoke execute on function public.pos__member_singkat(text), public.pos__member_samar(text), public.pos__member_hash(text), public.pos__member_kirim(jsonb, uuid) from public, anon, authenticated;
revoke execute on function public.pos_member_sakelar(), public.pos_member_cari(text), public.pos_member_scan(text), public.kk_kartu_buat(), public.kk_nota_menunggu(),
  public.pos_member_atur(boolean, boolean, int), public.pos_member_kembalikan() from public, anon;
grant execute on function public.pos_member_sakelar(), public.pos_member_cari(text), public.pos_member_scan(text), public.kk_kartu_buat(), public.kk_nota_menunggu(),
  public.pos_member_atur(boolean, boolean, int), public.pos_member_kembalikan() to authenticated;
