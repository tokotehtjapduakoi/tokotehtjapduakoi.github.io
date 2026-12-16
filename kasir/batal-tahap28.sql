-- Batalkan Tahap 28 (SDM: pulang cepat, koreksi absen, tanggal tidak boleh libur, absen dari HP terdaftar).
-- Tabel pos_attend_fix dan kolom baru DISIMPAN (riwayat koreksi tidak hilang); absen koreksi yang sudah disetujui tetap ada.
begin;
drop trigger if exists pos_attendance_hp_cek on public.pos_attendance;
drop trigger if exists pos_leave_larang_cek on public.pos_leave;
drop function if exists public.pos__absen_hp_cek();
drop function if exists public.pos__libur_larang_cek();
drop function if exists public.pos_special_day_set(date, text, boolean);
drop function if exists public.pos_libur_larang();
drop function if exists public.pos_absen_pulang_cepat(date, date);
drop function if exists public.pos_absen_koreksi_minta(text, timestamptz, text);
drop function if exists public.pos_absen_koreksi_list();
drop function if exists public.pos_absen_koreksi_putus(bigint, boolean);
create or replace function public.pos_aturan_tutup(p jsonb default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k text;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  if p is not null then
    if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
    for k in select jsonb_object_keys(p) loop
      if k = 'member_di_kasir' then
        if jsonb_typeof(p->k) <> 'boolean' then raise exception 'Isi ya atau tidak'; end if;
      elsif k not in ('tutup_menit', 'pesan_terakhir_menit') then raise exception 'Setelan % tidak dikenal', k;
      elsif coalesce(p->>k, '') !~ '^[0-9]{1,3}$' or (p->>k)::int > 120 then raise exception 'Isi menit 0 sampai 120'; end if;
    end loop;
    update pos_settings set tutup_menit = coalesce((p->>'tutup_menit')::int, tutup_menit),
           pesan_terakhir_menit = coalesce((p->>'pesan_terakhir_menit')::int, pesan_terakhir_menit),
           member_di_kasir = coalesce((p->>'member_di_kasir')::boolean, member_di_kasir) where id = 1;
    perform pos__audit('pos_settings', '1', 'aturan_tutup', null, p);
  end if;
  return (select jsonb_build_object('tutup_menit', tutup_menit, 'pesan_terakhir_menit', pesan_terakhir_menit,
            'telat_menit', telat_menit, 'jam_tutup', pos__jam_tutup(), 'member_di_kasir', member_di_kasir) from pos_settings where id = 1);
end $$;
revoke execute on function public.pos_aturan_tutup(jsonb) from public, anon;
grant execute on function public.pos_aturan_tutup(jsonb) to authenticated;
commit;
