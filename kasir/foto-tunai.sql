-- =====================================================================
-- Foto bukti hanya untuk QRIS dan transfer (pemilik, 19 Des 2026: "qris aja"). Tunai lunas tanpa foto.
-- Jalankan SETELAH kasir/setup.sql. Aman diulang. Batal: kasir/batal-foto-tunai.sql
-- Sakelar pemilik: Kasir > Atur > Metode bayar > Foto bukti (foto_tunai, bawaan mati).
-- =====================================================================
begin;
alter table public.pos_settings add column if not exists foto_tunai boolean not null default false;
alter table public.pos_notas alter column photo_path drop not null;

-- Ditambal di tempat supaya tambalan lain di fungsi ini tetap ada. Bayar campur memakai metode QRIS/transfer, jadi tetap wajib foto.
-- Nota tunai tanpa sinyal tidak ditolak walau sakelar baru dinyalakan: uangnya sudah diterima.
do $tambal$
declare d text := pg_get_functiondef('public.pos_checkout(jsonb)'::regprocedure);
  a1 text := $x$if v_photo is null then raise exception 'Foto bukti wajib'; end if;$x$; b1 text := $x$if v_photo is null and (coalesce((select foto_tunai from pos_settings where id = 1), true) and not v_offline
      or not exists (select 1 from pos_pay_methods where id = (p->>'method_id')::bigint and kind = 'tunai'))
  then raise exception 'Foto bukti wajib'; end if;$x$;
  a2 text := $x$if not pos__photo_ok(v_photo) then$x$; b2 text := $x$if v_photo is not null and not pos__photo_ok(v_photo) then$x$;
begin
  if strpos(d, b1) > 0 then return; end if;
  if strpos(d, a1) = 0 or strpos(d, a2) = 0 then raise exception 'Foto tunai: pola pos_checkout tidak ditemukan'; end if;
  execute replace(replace(d, a1, b1), a2, b2);
end $tambal$;

create or replace function public.pos_aturan_tutup(p jsonb default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k text;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if p is not null then
    if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
    for k in select jsonb_object_keys(p) loop
      if k in ('member_di_kasir', 'absen_hp_terdaftar', 'absen_offline', 'pengingat_pulang', 'pengumuman_on', 'foto_tunai') then
        if jsonb_typeof(p->k) <> 'boolean' then raise exception 'Isi ya atau tidak'; end if;
      elsif k not in ('tutup_menit', 'pesan_terakhir_menit') then raise exception 'Setelan % tidak dikenal', k;
      elsif coalesce(p->>k, '') !~ '^[0-9]{1,3}$' or (p->>k)::int > 120 then raise exception 'Isi menit 0 sampai 120'; end if;
    end loop;
    update pos_settings set tutup_menit = coalesce((p->>'tutup_menit')::int, tutup_menit),
           pesan_terakhir_menit = coalesce((p->>'pesan_terakhir_menit')::int, pesan_terakhir_menit),
           member_di_kasir = coalesce((p->>'member_di_kasir')::boolean, member_di_kasir),
           absen_hp_terdaftar = coalesce((p->>'absen_hp_terdaftar')::boolean, absen_hp_terdaftar),
           absen_offline = coalesce((p->>'absen_offline')::boolean, absen_offline),
           pengingat_pulang = coalesce((p->>'pengingat_pulang')::boolean, pengingat_pulang),
           pengumuman_on = coalesce((p->>'pengumuman_on')::boolean, pengumuman_on),
           foto_tunai = coalesce((p->>'foto_tunai')::boolean, foto_tunai) where id = 1;
    perform pos__audit('pos_settings', '1', 'aturan_tutup', null, p);
  end if;
  return (select jsonb_build_object('tutup_menit', tutup_menit, 'pesan_terakhir_menit', pesan_terakhir_menit,
            'telat_menit', telat_menit, 'jam_tutup', pos__jam_tutup(), 'member_di_kasir', member_di_kasir,
            'absen_hp_terdaftar', absen_hp_terdaftar, 'absen_offline', absen_offline,
            'pengingat_pulang', pengingat_pulang, 'pengumuman_on', pengumuman_on, 'foto_tunai', foto_tunai) from pos_settings where id = 1);
end $$;
commit;
