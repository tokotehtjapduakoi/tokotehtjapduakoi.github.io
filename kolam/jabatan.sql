-- =====================================================================
-- JABATAN SIAP PAKAI untuk pekerja (22 Des 2026; susunan disetujui pemilik 17 Des)
-- Admin Kolam Koi → Staf: pemilik memilih satu jabatan, server memetakannya ke peran + modul yang SUDAH ada.
-- Tidak ada hak baru yang lebih luas dari sekarang.
--   kasir_karavan → kasir, tanpa modul      (app Kasir; cek bukti booth sudah ada di Kasir → Booth)
--   kru_booth     → kasir, tanpa modul      (sama dengan kasir; jabatan dicatat supaya jelas tugasnya)
--   admin_booth   → admin, modul booth
--   supervisor    → admin, modul booth + cek (+ setujui batal nota kecil, berlaku untuk semua admin, batas di pos__void_admin_guard)
-- Keuangan, harga, staf, hadiah tetap khusus pemilik. "Atur sendiri" (kk_set_peran) tetap ada; kalau peran/modul
-- diubah lewat jalan lain sehingga tidak cocok lagi dengan jabatannya, jabatan otomatis dikosongkan (trigger).
-- Jalankan SETELAH kolam/hub-admin.sql. Aman dijalankan ulang. Batal: kolam/batal-jabatan.sql.
-- =====================================================================

alter table public.kk_staff add column if not exists jabatan text;
alter table public.kk_staff drop constraint if exists kk_staff_jabatan_check;
alter table public.kk_staff add constraint kk_staff_jabatan_check
  check (jabatan is null or jabatan in ('kasir_karavan','kru_booth','admin_booth','supervisor'));

-- Daftar jabatan dikunci di server (bukan dari isian halaman).
create or replace function public.kk__jabatan_peta(p_jabatan text) returns jsonb
language sql immutable set search_path = public as $$
  select case p_jabatan
    when 'kasir_karavan' then '{"role":"kasir","modules":[],"nama":"Kasir karavan"}'::jsonb
    when 'kru_booth'     then '{"role":"kasir","modules":[],"nama":"Kru booth"}'::jsonb
    when 'admin_booth'   then '{"role":"admin","modules":["booth"],"nama":"Admin booth"}'::jsonb
    when 'supervisor'    then '{"role":"admin","modules":["booth","cek"],"nama":"Supervisor"}'::jsonb
  end $$;

-- Peran/modul berubah dan tidak cocok lagi dengan jabatan → jabatan dikosongkan ("Atur sendiri").
create or replace function public.kk__jabatan_cek() returns trigger
language plpgsql set search_path = public as $$
declare m jsonb;
begin
  if new.jabatan is not null then
    m := kk__jabatan_peta(new.jabatan);
    if m is null or new.role <> m->>'role'
       or new.modules is distinct from array(select x from jsonb_array_elements_text(m->'modules') x order by x) then
      new.jabatan := null;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists kk_staff_jabatan_cek on public.kk_staff;
create trigger kk_staff_jabatan_cek before insert or update on public.kk_staff
  for each row execute function public.kk__jabatan_cek();

create or replace function public.kk_set_jabatan(p_user uuid, p_jabatan text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_old kk_staff; v_new kk_staff; m jsonb;
begin
  if not exists (select 1 from kk_staff where user_id = auth.uid() and role = 'pemilik')
     or coalesce(auth.jwt()->>'aal', '') <> 'aal2' then raise exception 'Khusus pemilik'; end if;
  m := kk__jabatan_peta(p_jabatan);
  if m is null then raise exception 'Jabatan tidak dikenal'; end if;
  if p_user is null or p_user = auth.uid() then raise exception 'Tidak bisa mengubah jabatan sendiri'; end if;
  select * into v_old from kk_staff where user_id = p_user for update;
  if v_old.user_id is null then raise exception 'Staf tidak ada'; end if;
  if v_old.role = 'pemilik' then raise exception 'Peran pemilik tidak diubah di sini'; end if;
  update kk_staff set role = m->>'role', jabatan = p_jabatan,
    modules = array(select x from jsonb_array_elements_text(m->'modules') x order by x)
    where user_id = p_user returning * into v_new;
  perform pos__audit('kk_staff', p_user::text, 'peran',
    jsonb_build_object('role', v_old.role, 'modules', v_old.modules, 'name', v_old.name, 'jabatan', v_old.jabatan),
    jsonb_build_object('role', v_new.role, 'modules', v_new.modules, 'name', v_new.name, 'jabatan', v_new.jabatan));
  return jsonb_build_object('role', v_new.role, 'modules', v_new.modules, 'jabatan', v_new.jabatan);
end $$;

-- Riwayat peran (menggantikan versi hub-admin): + jabatan, supaya tampil "jadi Admin booth oleh David".
create or replace function public.kk_peran_log() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not (exists (select 1 from kk_staff where user_id = auth.uid() and role = 'pemilik')
          and coalesce(auth.jwt()->>'aal', '') = 'aal2') then raise exception 'Khusus pemilik'; end if;
  if to_regclass('public.pos_audit') is null then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(x order by (x->>'at') desc) from (
    select jsonb_build_object('at', a.at, 'oleh', coalesce(s.name, ''), 'siapa', coalesce(a.new->>'name', a.old->>'name', ''),
             'dari', a.old->>'role', 'ke', a.new->>'role', 'modules', a.new->'modules',
             'jabatan', kk__jabatan_peta(a.new->>'jabatan')->>'nama') x
      from pos_audit a left join kk_staff s on s.user_id = a.by_user
     where a.tbl = 'kk_staff' and a.action = 'peran' order by a.at desc limit 50) y), '[]'::jsonb);
end $$;

revoke execute on function public.kk__jabatan_peta(text), public.kk__jabatan_cek() from public, anon, authenticated;
revoke execute on function public.kk_set_jabatan(uuid, text) from public, anon;
grant execute on function public.kk_set_jabatan(uuid, text) to authenticated;
