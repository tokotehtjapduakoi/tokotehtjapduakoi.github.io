-- Hadiah ulang tahun member: foto booth gratis dengan bingkai ulang tahun + minuman (pemilik 26 Des 2026).
-- Alur: tiap jam server membuat voucher untuk member yang ulang tahun hari ini -> email + Kolam Koi -> kru mengetik tanggal lahir dari
-- kartu identitas dan memotret NOTA belanja -> kode yang sama jadi tiket booth. Foto kartu identitas TIDAK pernah diambil atau disimpan.
-- Semua angka diatur pemilik. Bawaan: MATI. Saat dinyalakan, hadiah ulang tahun lama (voucher Teh Tarik) ikut dimatikan supaya tidak dobel.
-- Pasang SESUDAH kolam/sambutan.sql, kolam/ultah.sql dan booth/voucher-jenis.sql, SEBELUM halamannya naik. Aman diulang. Batal: booth/ultah-batal.sql
begin;
create table if not exists public.booth_ultah_atur(
  id int primary key default 1 check (id = 1),
  aktif boolean not null default false,
  min_belanja int not null default 30000 check (min_belanja between 0 and 1000000),
  berlaku_hari int not null default 7 check (berlaku_hari between 1 and 60),
  jenis text[] not null default '{struk}' check (cardinality(jenis) > 0 and jenis <@ '{struk,strip,4r}'),
  minuman text not null default 'Es teh SIZE M' check (length(minuman) <= 40),
  batas_harian int not null default 10 check (batas_harian between 1 and 200),
  gaya text[] not null default '{ulk,ulp,ull,uld}' check (cardinality(gaya) > 0 and gaya <@ '{ulk,ulp,ull,uld}'),
  email boolean not null default true,
  foto_hari int not null default 30 check (foto_hari between 1 and 90));
insert into public.booth_ultah_atur(id) values (1) on conflict do nothing;

create table if not exists public.booth_ultah(
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.kk_members(user_id) on delete cascade,
  tahun int not null,
  hari date not null,
  sampai date not null,
  ticket_id uuid not null unique references public.booth_tickets(id) on delete cascade,
  min_belanja int not null, minuman text not null, -- dicatat saat voucher dibuat: janji ke tamu tidak berubah walau pengaturan diganti
  salah int not null default 0,
  total int,
  email_status text not null default 'antre' check (email_status in ('antre', 'terkirim', 'gagal', 'tidak')),
  email_coba int not null default 0, email_ambil timestamptz,
  created_at timestamptz not null default now(),
  unique (member_id, tahun));
alter table public.booth_ultah_atur enable row level security;
alter table public.booth_ultah enable row level security;
revoke all on public.booth_ultah_atur, public.booth_ultah from public, anon, authenticated;

create or replace function public.booth__ultah_kini() returns date language sql stable set search_path = public as
$$ select (now() at time zone 'Asia/Makassar')::date $$;
create or replace function public.booth__ultah_hadiah(p_isi text[], p_minuman text) returns text language sql immutable set search_path = public as $$
  select concat_ws(' + ', concat_ws(' atau ', case when 'receipt' = any(p_isi) then 'Struk foto' end, case when 'strip2' = any(p_isi) then 'Strip foto' end,
    case when 'single' = any(p_isi) then 'Foto 4R' end), nullif(p_minuman, '')) $$;

-- Dipanggil pg_cron tiap jam. Akun harus sudah ada sebelum hari ulang tahunnya.
create or replace function public.booth__ultah_harian(p_hari date default null) returns int
language plpgsql security definer set search_path = public as $$
declare a booth_ultah_atur; m record; t uuid; n int := 0; h date := coalesce(p_hari, booth__ultah_kini());
begin
  perform pg_advisory_xact_lock(hashtext('booth_ultah_harian'));
  update booth_tickets k set status = 'ditolak', note = 'Voucher ulang tahun lewat masa berlaku' from booth_ultah u
   where u.ticket_id = k.id and k.status in ('menunggu', 'siap') and u.sampai < h;
  select * into a from booth_ultah_atur where id = 1;
  if not a.aktif then return 0; end if;
  for m in select k.user_id, k.nickname, k.email, us.email as masuk from kk_members k left join auth.users us on us.id = k.user_id
      where k.birthday is not null and kk__ultah_mulai(k.birthday, h) = h and (k.created_at at time zone 'Asia/Makassar')::date < h
        and not exists (select 1 from booth_ultah u where u.member_id = k.user_id and u.tahun = extract(year from h)) loop
    insert into booth_tickets(code, method, status, note, layouts) values (booth__ticket_code(), 'voucher', 'menunggu', left('Ulang tahun · ' || m.nickname, 200),
      (case when 'struk' = any(a.jenis) then array['receipt'] else '{}'::text[] end) || (case when 'strip' = any(a.jenis) then array['strip2', 'strip3', 'strip4'] else '{}'::text[] end)
      || (case when '4r' = any(a.jenis) then array['single'] else '{}'::text[] end)) returning id into t;
    insert into booth_ultah(member_id, tahun, hari, sampai, ticket_id, min_belanja, minuman, email_status)
    values (m.user_id, extract(year from h), h, h + a.berlaku_hari, t, a.min_belanja, a.minuman,
      case when a.email and (m.email is not null or m.masuk not like '%@member.tjapduakoi.id') then 'antre' else 'tidak' end);
    n := n + 1;
  end loop;
  return n;
end $$;

-- Kru: lihat voucher. Tanggal lahir tidak pernah dikirim ke layar kru.
create or replace function public.booth_ultah_lihat(p_code text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare u booth_ultah; t booth_tickets;
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  select * into t from booth_tickets where code = upper(trim(coalesce(p_code, '')));
  select * into u from booth_ultah where ticket_id = t.id;
  if u.id is null then return jsonb_build_object('ok', false, 'why', 'tidak_ada'); end if;
  return jsonb_build_object('ok', true, 'code', t.code, 'nama', (select nickname from kk_members where user_id = u.member_id), 'sampai', u.sampai,
    'status', case when t.status = 'menunggu' and u.sampai < booth__ultah_kini() then 'ditolak' when t.status = 'menunggu' and u.salah >= 3 then 'terkunci' else t.status end,
    'min', u.min_belanja, 'hadiah', booth__ultah_hadiah(t.layouts, u.minuman), 'minuman', u.minuman, 'sisa', greatest(3 - u.salah, 0));
end $$;

-- Kru: aktifkan. Salah tanggal dijawab lewat nilai balik (bukan raise) supaya hitungannya tersimpan.
create or replace function public.booth_ultah_aktif(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a booth_ultah_atur; u booth_ultah; t booth_tickets; m kk_members; v_total int; v_foto text := nullif(p->>'foto', ''); v_cocok boolean;
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  perform pg_advisory_xact_lock(hashtext('booth_ultah_aktif'));
  select * into t from booth_tickets where code = upper(trim(coalesce(p->>'code', ''))) for update;
  select * into u from booth_ultah where ticket_id = t.id for update;
  if u.id is null then return jsonb_build_object('ok', false, 'why', 'tidak_ada'); end if;
  if t.status <> 'menunggu' then return jsonb_build_object('ok', false, 'why', t.status); end if;
  if u.sampai < booth__ultah_kini() then return jsonb_build_object('ok', false, 'why', 'ditolak'); end if;
  if u.salah >= 3 then return jsonb_build_object('ok', false, 'why', 'terkunci'); end if;
  select * into m from kk_members where user_id = u.member_id;
  if m.user_id = auth.uid() or exists (select 1 from kk_staff s where s.user_id = auth.uid() and s.phone = m.phone) then
    raise exception 'Voucher milik sendiri diaktifkan kru lain atau pemilik'; end if;
  select * into a from booth_ultah_atur where id = 1;
  if not a.aktif then raise exception 'Hadiah ulang tahun sedang dimatikan pemilik'; end if;
  v_total := (p->>'total')::int;
  if coalesce(v_total, 0) not between u.min_belanja and 100000000 then return jsonb_build_object('ok', false, 'why', 'kurang', 'min', u.min_belanja); end if;
  if u.min_belanja > 0 and (coalesce(v_foto, '') !~ '^ultah/[0-9a-f-]{36}\.(jpg|webp|png)$'
     or not exists (select 1 from storage.objects where bucket_id = 'booth-bukti' and name = v_foto)) then raise exception 'Foto notanya belum terkirim'; end if;
  if v_foto is not null and exists (select 1 from booth_tickets where proof_path = v_foto) then raise exception 'Foto nota ini sudah dipakai'; end if;
  if (select count(*) from booth_ultah x join booth_tickets k on k.id = x.ticket_id
       where x.total is not null and (k.decided_at at time zone 'Asia/Makassar')::date = booth__ultah_kini()) >= a.batas_harian then
    return jsonb_build_object('ok', false, 'why', 'penuh'); end if;
  v_cocok := (p->>'tgl')::int = extract(day from m.birthday) and (p->>'bln')::int = extract(month from m.birthday)
    and (not m.birthday_tahun or (p->>'thn')::int = extract(year from m.birthday));
  if v_cocok is not true then
    update booth_ultah set salah = salah + 1 where id = u.id;
    perform pos__audit('booth_ultah', u.id::text, 'tanggal_beda', null, jsonb_build_object('ke', u.salah + 1));
    return jsonb_build_object('ok', false, 'why', case when u.salah >= 2 then 'terkunci' else 'beda' end, 'sisa', 2 - u.salah);
  end if;
  update booth_tickets set status = 'siap', decided_by = auth.uid(), decided_at = now(), proof_path = v_foto where id = t.id;
  update booth_ultah set total = v_total where id = u.id;
  perform pos__audit('booth_ultah', u.id::text, 'aktif', null, jsonb_build_object('total', v_total));
  return jsonb_build_object('ok', true, 'code', t.code, 'nama', m.nickname, 'minuman', u.minuman);
end $$;

-- Member: kartu di Kolam Koi.
create or replace function public.booth_ultah_saya() returns jsonb
language sql stable security definer set search_path = public as $$
  -- kode yang sudah diaktifkan kasir tetap berlaku di iPad, jadi kartunya tetap tampil walau hadiahnya baru dimatikan
  select jsonb_build_object('aktif', a.aktif or exists (select 1 from booth_ultah u join booth_tickets t on t.id = u.ticket_id
      where u.member_id = auth.uid() and t.status = 'siap' and u.sampai >= booth__ultah_kini()), 'min', a.min_belanja, 'berlaku', a.berlaku_hari,
    'hadiah', booth__ultah_hadiah((case when 'struk' = any(a.jenis) then array['receipt'] else '{}'::text[] end) || (case when 'strip' = any(a.jenis) then array['strip2'] else '{}'::text[] end)
      || (case when '4r' = any(a.jenis) then array['single'] else '{}'::text[] end), a.minuman),
    'voucher', (select jsonb_build_object('code', t.code, 'status', t.status, 'hari', u.hari, 'sampai', u.sampai, 'min', u.min_belanja, 'hadiah', booth__ultah_hadiah(t.layouts, u.minuman))
       from booth_ultah u join booth_tickets t on t.id = u.ticket_id where u.member_id = auth.uid() and u.sampai >= booth__ultah_kini() order by u.hari desc limit 1))
  from booth_ultah_atur a where a.id = 1 and exists (select 1 from kk_members where user_id = auth.uid()) $$;

-- Pemilik SAJA (kk__pemilik_mfa, bukan kk_owner_mfa yang juga meloloskan admin modul Booth): pengaturan, daftar, buka kunci.
create or replace function public.booth_ultah_admin() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;
  return jsonb_build_object('atur', (select to_jsonb(a) - 'id' from booth_ultah_atur a where id = 1),
    'member', (select count(*) from kk_members), 'berisi', (select count(*) from kk_members where birthday is not null),
    'daftar', coalesce((select jsonb_agg(x.j order by x.w desc) from (select u.created_at w, jsonb_build_object('id', u.id, 'nama', m.nickname, 'code', t.code, 'hari', u.hari, 'sampai', u.sampai,
        'status', case when t.status = 'menunggu' and u.salah >= 3 then 'terkunci' else t.status end, 'hadiah', booth__ultah_hadiah(t.layouts, u.minuman), 'total', u.total,
        'kru', (select s.name from kk_staff s where s.user_id = t.decided_by), 'jam', t.decided_at, 'foto', case when t.proof_purged_at is null then t.proof_path end, 'email', u.email_status) j
      from booth_ultah u join booth_tickets t on t.id = u.ticket_id join kk_members m on m.user_id = u.member_id order by u.created_at desc limit 100) x), '[]'::jsonb));
end $$;

create or replace function public.booth_ultah_simpan(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a booth_ultah_atur; b booth_ultah_atur; k text;
begin
  if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;
  for k in select jsonb_object_keys(coalesce(p, '{}')) loop
    if k not in ('aktif', 'min_belanja', 'berlaku_hari', 'jenis', 'minuman', 'batas_harian', 'gaya', 'email', 'foto_hari') then raise exception 'Setelan % tidak dikenal', k; end if;
  end loop;
  select * into a from booth_ultah_atur where id = 1 for update;
  b := jsonb_populate_record(a, p); b.minuman := trim(b.minuman);
  begin
    update booth_ultah_atur set aktif = b.aktif, min_belanja = b.min_belanja, berlaku_hari = b.berlaku_hari, jenis = b.jenis, minuman = b.minuman,
      batas_harian = b.batas_harian, gaya = b.gaya, email = b.email, foto_hari = b.foto_hari where id = 1;
  exception when check_violation or not_null_violation then raise exception 'Ada angka atau pilihan yang tidak wajar'; end;
  if b.aktif then update kk_program set value = 0 where key = 'ultah_voucher'; end if; -- satu hadiah ulang tahun saja
  perform pos__audit('booth_ultah_atur', '1', 'atur', to_jsonb(a), p);
  return booth_ultah_admin();
end $$;

create or replace function public.booth_ultah_buka(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk__pemilik_mfa() then raise exception 'Khusus pemilik'; end if;
  update booth_ultah set salah = 0 where id = p_id;
  perform pos__audit('booth_ultah', p_id::text, 'buka_kunci', null, null);
end $$;

-- Pengirim email (Edge Function kirim-ultah, service role). Alamat hanya keluar lewat sini.
create or replace function public.booth_ultah_email_ambil(p_max int default 20) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  with x as (select u.id from booth_ultah u join booth_tickets t on t.id = u.ticket_id where u.email_status = 'antre' and t.status = 'menunggu' and u.sampai >= booth__ultah_kini()
       and (select aktif and email from booth_ultah_atur where id = 1) and (u.email_ambil is null or u.email_ambil < now() - interval '30 minutes')
       order by u.created_at limit least(greatest(coalesce(p_max, 20), 0), 50) for update of u skip locked),
    y as (update booth_ultah u set email_ambil = now(), email_coba = email_coba + 1 from x where u.id = x.id returning u.*)
  select coalesce(jsonb_agg(jsonb_build_object('id', y.id, 'email', coalesce(m.email, us.email), 'nama', m.nickname, 'code', t.code, 'sampai', y.sampai, 'min', y.min_belanja,
      'hadiah', booth__ultah_hadiah(t.layouts, y.minuman))), '[]'::jsonb) into v
    from y join booth_tickets t on t.id = y.ticket_id join kk_members m on m.user_id = y.member_id left join auth.users us on us.id = m.user_id;
  return v;
end $$;
create or replace function public.booth_ultah_email_hasil(p_id uuid, p_ok boolean) returns void
language sql security definer set search_path = public as $$
  update booth_ultah set email_status = case when p_ok then 'terkirim' when email_coba >= 5 then 'gagal' else 'antre' end where id = p_id and email_status = 'antre' $$;
-- Foto nota yang sudah lewat masa simpan; ditandai sesudah berkasnya benar-benar hilang.
create or replace function public.booth_ultah_foto_lama() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  update booth_tickets t set proof_purged_at = now() where t.proof_path like 'ultah/%' and t.proof_purged_at is null
    and not exists (select 1 from storage.objects o where o.bucket_id = 'booth-bukti' and o.name = t.proof_path);
  return coalesce((select jsonb_agg(o.name) from storage.objects o left join booth_tickets t on t.proof_path = o.name
    where o.bucket_id = 'booth-bukti' and o.name like 'ultah/%'
      and case when t.id is null then o.created_at < now() - interval '1 day' else t.decided_at < now() - make_interval(days => (select foto_hari from booth_ultah_atur where id = 1)) end), '[]'::jsonb);
end $$;

-- Foto nota diunggah kru ke bucket privat yang sudah ada.
drop policy if exists booth_ultah_unggah on storage.objects;
create policy booth_ultah_unggah on storage.objects for insert to authenticated
  with check (bucket_id = 'booth-bukti' and name ~ '^ultah/[0-9a-f-]{36}\.(jpg|webp|png)$' and public.kk_is_staff());

-- iPad: tiket ulang tahun membawa nama, tanggal, dan gaya bingkainya.
create or replace function public.booth_ticket_check(p_device text, p_code text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare tk booth_tickets; u booth_ultah;
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  if booth__device_status(p_device) <> 'approved' then raise exception 'Perangkat belum disetujui pemilik'; end if;
  select * into tk from booth_tickets where code = upper(trim(coalesce(p_code, '')));
  if tk.id is null then return jsonb_build_object('ok', false, 'why', 'tidak_ada'); end if;
  select * into u from booth_ultah where ticket_id = tk.id;
  if tk.status <> 'siap' then return jsonb_build_object('ok', false, 'why', case when u.id is not null and tk.status = 'menunggu' then 'ultah_belum' else tk.status end); end if;
  return jsonb_build_object('ok', true, 'method', tk.method, 'layouts', to_jsonb(tk.layouts))
    || case when u.id is null then '{}'::jsonb else jsonb_build_object('ultah', jsonb_build_object('hari', u.hari,
         'nama', (select nickname from kk_members where user_id = u.member_id), 'gaya', (select to_jsonb(gaya) from booth_ultah_atur where id = 1))) end;
end $$;

revoke execute on function public.booth__ultah_kini(), public.booth__ultah_hadiah(text[], text), public.booth__ultah_harian(date), public.booth_ultah_lihat(text), public.booth_ultah_aktif(jsonb),
  public.booth_ultah_saya(), public.booth_ultah_admin(), public.booth_ultah_simpan(jsonb), public.booth_ultah_buka(uuid), public.booth_ultah_email_ambil(int),
  public.booth_ultah_email_hasil(uuid, boolean), public.booth_ultah_foto_lama(), public.booth_ticket_check(text, text) from public, anon, authenticated;
grant execute on function public.booth_ultah_lihat(text), public.booth_ultah_aktif(jsonb), public.booth_ultah_saya(), public.booth_ultah_admin(),
  public.booth_ultah_simpan(jsonb), public.booth_ultah_buka(uuid), public.booth_ticket_check(text, text) to authenticated;
grant execute on function public.booth_ultah_email_ambil(int), public.booth_ultah_email_hasil(uuid, boolean), public.booth_ultah_foto_lama() to service_role;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') and exists (select 1 from pg_extension where extname = 'pg_net') and exists (select 1 from pg_extension where extname = 'supabase_vault') then
    execute $s$ select cron.schedule('booth-ultah', '5 * * * *', 'select public.booth__ultah_harian()') $s$;
    -- apikey = kunci publik website: Verify JWT fungsi ini dibiarkan menyala, penjaga sebenarnya x-cron-secret
    execute $s$ select cron.schedule('kirim-ultah', '10,40 0-12 * * *', $c$
      select net.http_post(url := 'https://trqjrhgtvvfviwcdhccp.supabase.co/functions/v1/kirim-ultah',
        headers := jsonb_build_object('content-type', 'application/json', 'apikey', 'sb_publishable_u1ddXj_2pbs27cqPpJi9Zg_Q78So7lr', 'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'wa_cron_secret')),
        body := '{}'::jsonb, timeout_milliseconds := 60000) $c$) $s$; -- jam UTC = 08.10-20.40 WITA, supaya email tidak datang tengah malam
  end if;
end $$;
commit;
