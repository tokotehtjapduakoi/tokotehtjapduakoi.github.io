-- Sakelar pemilik (29 Des 2026: "semua harus ada sakelar dan bisa kuisi dan bisa kuatur kalau kamu down").
-- Satu kolom untuk semua sakelar; kunci yang tidak ada = menyala. Dijaga di server: email, halaman foto, dan TV benar-benar berhenti.
-- Menutup foto TIDAK menghapus apa pun. Tautan berkas yang sudah terbuka di HP tamu masih hidup sampai masanya habis (paling lama 6 jam).
-- Cocokkan dulu dengan fungsi live. Jalankan SETELAH terang.sql; aman diulang. Pembatal: sakelar-batal.sql
begin;
alter table public.booth_settings add column if not exists saklar jsonb not null default '{}'::jsonb;

create or replace function public.booth__saklar(p_nama text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select (s.saklar->>p_nama)::boolean from booth_settings s where s.id = 1), true)
$$;

-- Hanya nama yang dikenal. bingkai = daftar konsep yang DIMATIKAN.
create or replace function public.booth__saklar_bersih(p jsonb) returns jsonb
language plpgsql immutable set search_path = public as $$
declare k text; v jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'Sakelar tidak sah'; end if;
  for k, v in select * from jsonb_each(p) loop
    if k = 'bingkai' then
      if jsonb_typeof(v) <> 'array' then raise exception 'Sakelar tidak sah'; end if;
      if jsonb_array_length(v) > 80 or exists (select 1 from jsonb_array_elements(v) x where jsonb_typeof(x) <> 'string' or x #>> '{}' !~ '^[a-z0-9]{2,8}$') then raise exception 'Sakelar tidak sah'; end if;
    elsif k in ('detik_bingkai', 'detik_pilih', 'detik_cek', 'detik_hias', 'detik_tambah', 'stiker_maks', 'jepret_lebih') then -- angka alur tamu
      if jsonb_typeof(v) <> 'number' or v #>> '{}' !~ '^[0-9]{1,3}$' then raise exception 'Sakelar tidak sah'; end if;
      if not (case k when 'stiker_maks' then (v #>> '{}')::int between 1 and 20 when 'jepret_lebih' then (v #>> '{}')::int between 1 and 4 else (v #>> '{}')::int between 20 and 600 end) then raise exception 'Sakelar tidak sah'; end if;
    elsif k = 'kartu_hari' then -- masa berlaku kartu cetak (kartu-cetak.sql)
      if jsonb_typeof(v) <> 'number' or v #>> '{}' !~ '^[0-9]{1,2}$' or (v #>> '{}')::int not between 1 and 30 then raise exception 'Sakelar tidak sah'; end if;
    elsif k not in ('email', 'foto', 'tv', 'lensa', 'tulisan', 'flash', 'inggris', 'timer', 'stiker', 'filter', 'lebih', 'tambah', 'kartu') or jsonb_typeof(v) <> 'boolean' then raise exception 'Sakelar tidak sah';
    end if;
  end loop;
  return p;
end $$;
revoke all on function public.booth__saklar(text), public.booth__saklar_bersih(jsonb) from public, anon, authenticated;

create or replace function public.booth__settings_out() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('retention_days', s.retention_days, 'idle_seconds', s.idle_seconds,
    'motion_enabled', s.motion_enabled, 'gif_enabled', s.gif_enabled, 'auto_bright', s.auto_bright, 'saklar', s.saklar, 'mirror', s.mirror, 'maintenance', s.maintenance,
    'maintenance_note', s.maintenance_note, 'max_sessions_10min', s.max_sessions_10min, 'card_rates', s.card_rates,
    'pay_enabled', s.pay_enabled, 'pay_points', s.pay_points, 'pay_qris', s.pay_qris,
    'price_points', s.price_points, 'price_rupiah', s.price_rupiah, 'proof_days', s.proof_days, 'print', s.print)
  from booth_settings s where s.id = 1
$$;

create or replace function public.booth_settings_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_old jsonb;
begin
  if not kk__kode() then raise exception 'Khusus pemilik'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'Data tidak sah'; end if;
  v_old := booth__settings_out();
  update booth_settings set
    retention_days = coalesce((p->>'retention_days')::int, retention_days),
    idle_seconds = coalesce((p->>'idle_seconds')::int, idle_seconds),
    motion_enabled = coalesce((p->>'motion_enabled')::boolean, motion_enabled),
    gif_enabled = coalesce((p->>'gif_enabled')::boolean, gif_enabled),
    auto_bright = coalesce((p->>'auto_bright')::boolean, auto_bright),
    mirror = coalesce((p->>'mirror')::boolean, mirror),
    maintenance = coalesce((p->>'maintenance')::boolean, maintenance),
    maintenance_note = coalesce(trim(p->>'maintenance_note'), maintenance_note),
    max_sessions_10min = coalesce((p->>'max_sessions_10min')::int, max_sessions_10min),
    card_rates = case when p ? 'card_rates' then booth__card_rates(p->'card_rates') else card_rates end,
    pay_enabled = coalesce((p->>'pay_enabled')::boolean, pay_enabled),
    pay_points = coalesce((p->>'pay_points')::boolean, pay_points),
    pay_qris = coalesce((p->>'pay_qris')::boolean, pay_qris),
    price_points = coalesce((p->>'price_points')::int, price_points),
    variant_points = case when jsonb_typeof(p->'variant_points') = 'object' then booth__poin_bersih(p->'variant_points') else variant_points end,
    price_rupiah = coalesce((p->>'price_rupiah')::int, price_rupiah),
    proof_days = coalesce((p->>'proof_days')::int, proof_days),
    print = case when p ? 'print' then booth__print_bersih(case when jsonb_typeof(p->'print') = 'object' then print || (p->'print') else null end) else print end,
    saklar = case when p ? 'saklar' then saklar || booth__saklar_bersih(p->'saklar') else saklar end,
    updated_at = now()
  where id = 1;
  perform pos__audit('booth_settings', '1', 'ubah', v_old, booth__settings_out());
  return booth__settings_out();
end $$;

create or replace function public.booth_memory(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m booth_memories;
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{32}$' then return jsonb_build_object('status', 'not_found'); end if;
  select * into m from booth_memories where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if m.id is null then return jsonb_build_object('status', 'not_found'); end if;
  if m.revoked_at is not null or m.purged_at is not null then return jsonb_build_object('status', 'revoked'); end if;
  if booth__akhir(m) <= now() then return jsonb_build_object('status', 'expired'); end if;
  if not booth__saklar('foto') then return jsonb_build_object('status', 'tutup'); end if;
  update booth_memories set views = least(views + 1, 2000000000), last_view_at = now() where id = m.id;
  -- Tidak ada data pribadi: hanya berkas, tema, layout, waktu.
  return jsonb_build_object('status', 'ok', 'email', booth__saklar('email'), 'photo_path', m.photo_path, 'photo_sig', m.photo_sig,
    'motion_path', m.motion_path, 'motion_sig', m.motion_sig, 'mirror', m.mirror, 'theme_name', m.theme_name, 'layout', m.layout,
    'created_at', m.created_at, 'expires_at', m.expires_at,
    'photo_expired', m.expires_at <= now(), 'motion_expires_at', m.motion_expires_at,
    -- verifikasi kartu asli (data undian server, tanpa data pribadi)
    'card', (select s.extra->'card' from booth_sessions s where s.id = m.session_id));
end $$;

create or replace function public.booth_tv(p_since timestamptz default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'now', case when booth__saklar('tv') and booth__saklar('foto') then now() end, -- null = layar TV mengambil dari awal lagi sesudah dinyalakan
    'items', coalesce((select jsonb_agg(x order by x.at) from (
        select m.id, m.photo_path, m.photo_sig, m.layout, m.created_at as at from booth_memories m
         where booth__saklar('tv') and booth__saklar('foto') and m.tv_ok and m.revoked_at is null and m.purged_at is null and m.expires_at > now()
           and m.created_at > now() - interval '3 days' and m.izin_at > coalesce(p_since, '-infinity')
         order by m.created_at desc limit 60) x), '[]'),
    'hidden', coalesce((select jsonb_agg(m.id) from booth_memories m
         where m.created_at > now() - interval '3 days'
           and (not booth__saklar('tv') or not booth__saklar('foto') or not m.tv_ok or m.revoked_at is not null or m.purged_at is not null)), '[]'));
$$;

create or replace function public.booth_email_mulai(p_token text, p_sidik text, p_tamu boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k booth_email_kiriman; m uuid; r jsonb;
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{32}$' or coalesce(p_sidik, '') !~ '^[0-9a-f]{64}$' then raise exception 'Foto tidak ditemukan'; end if;
  if not (booth__saklar('email') and booth__saklar('foto')) then return '{"boleh":false,"aksi":"batas"}'::jsonb; end if; -- 'batas' = jawaban yang sudah dikenal kirim-kenangan
  select id into m from booth_memories where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') for update; -- dua ketukan bersamaan antre di sini
  if m is null then raise exception 'Foto tidak ditemukan'; end if;
  delete from booth_email_kiriman where mulai < now() - interval '1 day';
  select * into k from booth_email_kiriman where memory_id = m and sidik = p_sidik;
  if k.status = 'jalan' and k.mulai > now() - interval '5 minutes' then return jsonb_build_object('aksi', 'jalan'); end if;
  if k.status = 'terkirim' and k.selesai > now() - interval '10 minutes' then return jsonb_build_object('aksi', 'sudah', 'terlampir', k.terlampir); end if;
  r := case when p_tamu then booth_email_tamu(p_token) else booth_email_catat(p_token) end; -- izin, masa berlaku, dan batas tetap di satu tempat
  if not (r->>'boleh')::boolean then return r || '{"aksi":"batas"}'; end if;
  insert into booth_email_kiriman(memory_id, sidik) values (m, p_sidik)
    on conflict (memory_id, sidik) do update set status = 'jalan', terlampir = false, mulai = now(), selesai = null;
  return r || '{"aksi":"kirim"}';
end $$;

create or replace function public.booth__r2_kenangan(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('photo_path', m.photo_path, 'motion_path', m.motion_path)
    from booth_memories m
   where coalesce(p_token, '') ~ '^[0-9a-f]{32}$'
     and m.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
     and m.photo_sig = 'r2' and booth__saklar('foto') and m.revoked_at is null and m.purged_at is null and booth__akhir(m) > now()
$$;
commit;
