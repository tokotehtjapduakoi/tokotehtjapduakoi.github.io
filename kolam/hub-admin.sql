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
alter table public.kk_staff add constraint kk_staff_modules_check
  check (modules <@ array['kolam','booth','kasir','keuangan','cek','mahjong']::text[]);

-- ---------- Modul dari alamat panggilan ----------
-- keuangan = laporan uang (omzet, untung, gaji, ekspor nota). kasir = setujui, stok, atur menu.
create or replace function public.kk__modul(p_path text) returns text
language sql immutable set search_path = public as $$
  select case
    when n = '' then null
    -- selalu khusus pemilik
    when n in ('kk_set_staff','kk_set_peran','kk_peran_log','kk_staff','pos_backup','pos_security_status',
               'pos_audit','pos_staff_invites') or n like 'pos\_staff\_%' then null
    when n like 'booth\_%' then 'booth'
    when n like 'cb\_%' then 'cek'
    when n like 'mj\_%' then 'mahjong'
    when n in ('pos_report','pos_report_extra','pos_report_range','pos_weekly_report','pos_menu_margin',
               'pos_payroll','pos_pay_rate_save','pos_export_notas','pos_stock_report') then 'keuangan'
    when n like 'pos\_%' then 'kasir'
    when n like 'kk\_%' then 'kolam'
  end
  from (select regexp_replace(coalesce(p_path, ''), '^/(rpc/)?|/+$', '', 'g') as n) x
$$;
revoke execute on function public.kk__modul(text) from public, anon, authenticated;

create or replace function public.kk_is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from kk_staff s where s.user_id = auth.uid() and (
    s.role = 'pemilik'
    or (s.role = 'admin' and coalesce(auth.jwt()->>'aal', '') = 'aal2'
        and public.kk__modul(current_setting('request.path', true)) = any(s.modules))))
$$;

-- ---------- Untuk halaman: peran & modul saya ----------
create or replace function public.kk_peran_saya() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('role', s.role, 'name', s.name,
    'modules', case when s.role = 'pemilik' then to_jsonb(array['kolam','booth','kasir','keuangan','cek','mahjong'])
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
  if not v_mod <@ array['kolam','booth','kasir','keuangan','cek','mahjong'] then raise exception 'Modul tidak dikenal'; end if;
  if p_role = 'admin' and cardinality(v_mod) = 0 then raise exception 'Centang minimal satu modul'; end if;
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
