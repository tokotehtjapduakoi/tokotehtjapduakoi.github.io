-- =====================================================================
-- ADMIN KOLAM KOI = PINTU PEMILIK (4 Des 2026)
-- Peran "admin" untuk staf kepercayaan: pemilik mencentang modul yang boleh dibuka.
-- Jalankan SETELAH kolam/setup.sql, kasir/setup.sql, booth/setup.sql, mahjong/setup.sql,
-- kasir/cek-barang/setup.sql. Aman dijalankan ulang. Batal: kolam/batal-hub-admin.sql.
--
-- Cara kerjanya: semua fungsi "khusus pemilik" di Kasir, Booth, Cek Barang, Mahjong, dan Kolam
-- sudah memanggil kk_is_owner() / kk_owner_mfa(). File ini hanya mengganti kk_is_owner():
--   pemilik            -> selalu boleh (sama seperti sebelumnya)
--   admin + kode 2 langkah (aal2) -> boleh HANYA bila alamat panggilan (request.path dari PostgREST,
--                         misalnya /rpc/booth_admin_overview atau /cb_tas) termasuk modul yang dicentang.
-- Alamat yang tidak dikenal, Storage, dan panggilan tanpa PostgREST -> admin ditolak (gagal tertutup).
-- Urusan staf, peran, cadangan data, dan keamanan selalu khusus pemilik.
--
-- PENTING: kolam/setup.sql juga mendefinisikan kk_is_owner(). Bila kolam/setup.sql dijalankan ulang,
-- jalankan ulang file ini. Kalau lupa, admin hanya kehilangan akses (pemilik tidak terpengaruh).
-- =====================================================================

-- ---------- Kolom & peran ----------
alter table public.kk_staff add column if not exists modules text[] not null default '{}';
alter table public.kk_staff drop constraint if exists kk_staff_role_check;
alter table public.kk_staff add constraint kk_staff_role_check check (role in ('pemilik','admin','kasir'));
alter table public.kk_staff drop constraint if exists kk_staff_modules_check;
-- Keputusan pemilik 10 Des: modul admin hanya Booth & Cek Barang. Kolam & Mahjong (hadiah, poin, kuota = uang) khusus pemilik.
update public.kk_staff set modules = array(select m from unnest(modules) m where m in ('booth','cek'));
alter table public.kk_staff add constraint kk_staff_modules_check
  check (modules <@ array['booth','cek']::text[]);

-- ---------- KHUSUS PEMILIK (tidak bisa diberikan ke admin dalam kondisi apa pun) ----------
-- Keputusan pemilik 4 Des: "bisa bedain akun admin dan pemilik". Daftar ini menang atas centang modul.
--  * Semua Kasir (pos_*): laporan keuangan/omzet, HPP & stok bernilai rupiah, ekspor, cadangan, harga menu, diskon,
--    metode bayar, void & batal nota, kas (ambil/tambah, pengeluaran, kasbon, tutup paksa), gaji, perangkat & keamanan Kasir.
--  * Staf, peran, riwayat peran, audit.
--  * Hadiah/poin/harga/program: setelan & harga booth (variant_points, harga poin/QRIS), tiket gratis & batal tiket booth,
--    persetujuan perangkat iPad, setelan & kuota hadiah Mahjong, harga kunci game, kode akses gratis,
--    sakelar program Kolam (klaim nota lama, nota manual), hapus nota ESB.
--    (kk_rewards, kk_program, kk_tiers tidak punya fungsi ubah: hanya pemilik lewat dasbor Supabase.)
-- Authenticator: tiap akun hanya bisa mengatur ulang faktornya sendiri (Supabase Auth); tidak ada fungsi untuk orang lain.
create or replace function public.kk__khusus_pemilik() returns text[]
language sql immutable set search_path = public as $$ select array[
  'kk_set_staff','kk_set_peran','kk_peran_log','kk_staff','pos_audit',
  'kk_set_legacy_claim','kk_set_kasir_nota_manual','kk_delete_receipt','kk_add_receipts',
  'booth_settings_save','booth_voucher_create','booth_ticket_cancel','booth_device_decide',
  'mj_admin_set','mj_gate_set','mj_code_make','mj_code_off'] $$;

-- ---------- Modul dari alamat panggilan ----------
create or replace function public.kk__modul(p_path text) returns text
language sql immutable set search_path = public as $$
  select case
    when n = '' then null
    when n !~ '^[a-z0-9_]+$' then null      -- %5F / huruf aneh: gagal tertutup (khusus pemilik)
    when n = any(public.kk__khusus_pemilik()) then null
    -- Kasir untuk admin (pemilik 10 Des) hanya: menyetujui batal nota kecil (batas di trigger pos_void_requests).
    -- Antrean pesanan sudah terbuka untuk semua staf lewat kk_is_staff, bukan lewat jalur ini.
    when n in ('pos_void_pending', 'pos_void_decide') then 'kasir_batal'
    when n like 'pos\_%' then null          -- seluruh Kasir lainnya: khusus pemilik
    when n like 'booth\_%' then 'booth'
    when n like 'cb\_%' then 'cek'
    -- kk_* (Kolam) dan mj_* (Mahjong): khusus pemilik sejak 10 Des (tidak ada cabang = null)
  end
  from (select regexp_replace(coalesce(p_path, ''), '^/(rpc/)?|/+$', '', 'g') as n) x
$$;
revoke execute on function public.kk__modul(text), public.kk__khusus_pemilik() from public, anon, authenticated;

create or replace function public.kk_is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from kk_staff s where s.user_id = auth.uid() and (
    s.role = 'pemilik'
    or (s.role = 'admin' and coalesce(auth.jwt()->>'aal', '') = 'aal2'
        and public.kk__modul(current_setting('request.path', true)) = any(s.modules || array['kasir_batal']))))
$$;

-- ---------- Untuk halaman: peran & modul saya ----------
create or replace function public.kk_peran_saya() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('role', s.role, 'name', s.name,
    'modules', case when s.role = 'pemilik' then to_jsonb(array['kolam','booth','cek','mahjong','kasir','keuangan'])
                    when s.role = 'admin' then to_jsonb(s.modules) else '[]'::jsonb end,
    'mfa', coalesce(auth.jwt()->>'aal', '') = 'aal2')
  from kk_staff s where s.user_id = auth.uid()
$$;

-- ---------- Pemilik memberi / mencabut peran admin ----------
-- p_modules: daftar JSON, mis. ["booth","cek"]. p_role: 'admin' (dengan p_modules) atau 'kasir' (admin dicabut, tetap bisa jualan di Kasir).
-- Pemilik lain dan diri sendiri tidak bisa diubah di sini. Setiap perubahan dicatat di pos_audit.
drop function if exists public.kk_set_peran(uuid, text, text[]);
create or replace function public.kk_set_peran(p_user uuid, p_role text, p_modules jsonb default '[]') returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_old kk_staff; v_new kk_staff; v_mod text[];
begin
  if not exists (select 1 from kk_staff where user_id = auth.uid() and role = 'pemilik')
     or coalesce(auth.jwt()->>'aal', '') <> 'aal2' then raise exception 'Khusus pemilik'; end if;
  if p_user is null or p_user = auth.uid() then raise exception 'Tidak bisa mengubah peran sendiri'; end if;
  select * into v_old from kk_staff where user_id = p_user for update;
  if v_old.user_id is null then raise exception 'Staf tidak ada'; end if;
  if v_old.role = 'pemilik' then raise exception 'Peran pemilik tidak diubah di sini'; end if;
  if p_role not in ('admin', 'kasir') then raise exception 'Peran harus admin atau kasir'; end if;
  if jsonb_typeof(coalesce(p_modules, '[]')) <> 'array' then raise exception 'Modul harus berupa daftar'; end if;
  select coalesce(array_agg(distinct m order by m), '{}') into v_mod from jsonb_array_elements_text(coalesce(p_modules, '[]')) m where m is not null;
  if not v_mod <@ array['booth','cek'] then raise exception 'Modul tidak dikenal atau khusus pemilik'; end if;
  -- admin tanpa modul tetap boleh: menyetujui batal nota kecil di Kasir
  if p_role = 'kasir' then v_mod := '{}'; end if;
  update kk_staff set role = p_role, modules = v_mod where user_id = p_user returning * into v_new;
  if to_regprocedure('public.pos__audit(text,text,text,jsonb,jsonb)') is not null then
    perform pos__audit('kk_staff', p_user::text, 'peran',
      jsonb_build_object('role', v_old.role, 'modules', v_old.modules, 'name', v_old.name),
      jsonb_build_object('role', v_new.role, 'modules', v_new.modules, 'name', v_new.name));
  end if;
  return jsonb_build_object('role', v_new.role, 'modules', v_new.modules);
end $$;

-- Riwayat perubahan peran (pemilik): 50 terakhir.
create or replace function public.kk_peran_log() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not (exists (select 1 from kk_staff where user_id = auth.uid() and role = 'pemilik')
          and coalesce(auth.jwt()->>'aal', '') = 'aal2') then raise exception 'Khusus pemilik'; end if;
  if to_regclass('public.pos_audit') is null then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(x order by (x->>'at') desc) from (
    select jsonb_build_object('at', a.at, 'oleh', coalesce(s.name, ''), 'siapa', coalesce(a.new->>'name', a.old->>'name', ''),
             'dari', a.old->>'role', 'ke', a.new->>'role', 'modules', a.new->'modules') x
      from pos_audit a left join kk_staff s on s.user_id = a.by_user
     where a.tbl = 'kk_staff' and a.action = 'peran' order by a.at desc limit 50) y), '[]'::jsonb);
end $$;

revoke execute on function public.kk_peran_saya(), public.kk_set_peran(uuid, text, jsonb), public.kk_peran_log()
  from public, anon;
grant execute on function public.kk_peran_saya(), public.kk_set_peran(uuid, text, jsonb), public.kk_peran_log(),
  public.kk_is_owner() to authenticated;

-- ---------- Admin di Kasir: setujui batal nota kecil (pemilik 10 Des) ----------
-- Batas nominal (bawaan Rp50.000) diubah pemilik; admin maksimal 1 persetujuan batal per shift. Menolak tetap boleh.
alter table public.pos_settings add column if not exists admin_void_max int not null default 50000 check (admin_void_max between 0 and 10000000);
create or replace function public.pos__void_admin_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare n pos_notas; v_max int;
begin
  if new.approved is true and old.decided_at is null
     and exists (select 1 from kk_staff where user_id = new.decided_by and role = 'admin') then
    select * into n from pos_notas where id = new.nota_id;
    select admin_void_max into v_max from pos_settings where id = 1;
    if n.total > v_max then
      raise exception 'Admin hanya boleh menyetujui batal nota sampai Rp% (nota ini Rp%). Minta pemilik.', v_max, n.total;
    end if;
    if exists (select 1 from pos_void_requests q join pos_notas m on m.id = q.nota_id
                where q.approved and q.id <> new.id and m.shift_id = n.shift_id
                  and exists (select 1 from kk_staff s where s.user_id = q.decided_by and s.role = 'admin')) then
      raise exception 'Admin hanya boleh menyetujui 1 batal nota per shift. Minta pemilik.';
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.pos__void_admin_guard() from public, anon, authenticated;
drop trigger if exists pos_void_admin_guard on public.pos_void_requests;
create trigger pos_void_admin_guard before update on public.pos_void_requests
  for each row execute function public.pos__void_admin_guard();

create or replace function public.pos_admin_void_max_set(p_max int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_max is null or p_max < 0 or p_max > 10000000 then raise exception 'Batas batal admin tidak valid'; end if;
  update pos_settings set admin_void_max = p_max where id = 1;
  perform pos__audit('pos_settings', '1', 'admin_void_max', null, jsonb_build_object('max', p_max));
end $$;
revoke execute on function public.pos_admin_void_max_set(int) from public, anon;
grant execute on function public.pos_admin_void_max_set(int) to authenticated;
