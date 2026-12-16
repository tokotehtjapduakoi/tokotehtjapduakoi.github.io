-- Batalkan Tahap 29 (SDM gelombang 1: absen tanpa sinyal, alasan telat, pemilik isi absen, pengingat pulang, pengumuman).
-- Tabel pengumuman dan kolom baru DISIMPAN (riwayat tidak hilang); absen yang sudah masuk tetap ada.
begin;
drop function if exists public.pos_attend_offline(text, text, numeric, numeric, text, timestamptz, timestamptz);
drop function if exists public.pos_absen_alasan(text);
drop function if exists public.pos_absen_telat_saya();
drop function if exists public.pos_absen_isi(uuid, text, timestamptz, text);
drop function if exists public.pos_absen_masih_masuk();
drop function if exists public.pos_absen_catatan(date, date);
drop function if exists public.pos_pengumuman_set(text);
drop function if exists public.pos_pengumuman();
drop function if exists public.pos_pengumuman_baca(bigint);
update public.pos_settings set absen_offline = false, alasan_telat = false, pengingat_pulang = false, pengumuman_on = false where id = 1;
-- pos_aturan_tutup kembali ke versi Tahap 28:
-- Aturan tutup + sakelar absen dari HP terdaftar (pemilik 2 langkah).
create or replace function public.pos_aturan_tutup(p jsonb default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k text;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if p is not null then
    if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
    for k in select jsonb_object_keys(p) loop
      if k in ('member_di_kasir', 'absen_hp_terdaftar') then
        if jsonb_typeof(p->k) <> 'boolean' then raise exception 'Isi ya atau tidak'; end if;
      elsif k not in ('tutup_menit', 'pesan_terakhir_menit') then raise exception 'Setelan % tidak dikenal', k;
      elsif coalesce(p->>k, '') !~ '^[0-9]{1,3}$' or (p->>k)::int > 120 then raise exception 'Isi menit 0 sampai 120'; end if;
    end loop;
    update pos_settings set tutup_menit = coalesce((p->>'tutup_menit')::int, tutup_menit),
           pesan_terakhir_menit = coalesce((p->>'pesan_terakhir_menit')::int, pesan_terakhir_menit),
           member_di_kasir = coalesce((p->>'member_di_kasir')::boolean, member_di_kasir),
           absen_hp_terdaftar = coalesce((p->>'absen_hp_terdaftar')::boolean, absen_hp_terdaftar) where id = 1;
    perform pos__audit('pos_settings', '1', 'aturan_tutup', null, p);
  end if;
  return (select jsonb_build_object('tutup_menit', tutup_menit, 'pesan_terakhir_menit', pesan_terakhir_menit,
            'telat_menit', telat_menit, 'jam_tutup', pos__jam_tutup(), 'member_di_kasir', member_di_kasir,
            'absen_hp_terdaftar', absen_hp_terdaftar) from pos_settings where id = 1);
end $$;
revoke execute on function public.pos_aturan_tutup(jsonb) from public, anon;
grant execute on function public.pos_aturan_tutup(jsonb) to authenticated;
commit;
