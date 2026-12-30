-- Membatalkan kasir/masuk-acc.sql: karyawan kembali bisa masuk tanpa persetujuan harian. Website lama dipasang lebih dulu.
-- Riwayat persetujuan ikut terhapus. Jam absen yang sudah tercatat tidak berubah.
begin;
do $$ begin if exists (select 1 from pg_extension where extname = 'pg_cron') then
  execute $s$ select cron.unschedule(jobid) from cron.job where jobname = 'kabar-masuk' $s$; end if; end $$;
create or replace function public.kk_is_staff() returns boolean
language sql stable security definer set search_path = public as
$$ select exists(select 1 from kk_staff where user_id = auth.uid()) $$;
do $$
declare r record; d text; f regprocedure;
begin
  for r in select * from (values
    ('kk_is_owner', 's.role = ''admin'' and coalesce(', 's.role = ''admin'' and pos__masuk_sah() and coalesce('),
    ('pos__batal_manajer', 'jabatan = ''manajer'')', 'jabatan = ''manajer'') and pos__masuk_sah()'),
    ('pos_checkout', 'if not kk_is_staff() then raise exception ''Khusus kasir''; end if;',
      'if not kk_is_staff() then
    if (p->>''offline'')::boolean then v_sisa := pos__masuk_kiriman(p->>''device'', (p->>''client_at'')::timestamptz); end if;
    if v_sisa is null then raise exception ''Khusus kasir''; end if;
    v_held := v_sisa = ''tahan'';
  end if;'),
    ('kk__juara_atur', 's.role = ''admin'' and to_jsonb', 's.role = ''admin'' and pos__masuk_sah() and to_jsonb'),
    ('keu__tingkat', 's.role = ''admin''', 's.role = ''admin'' and pos__masuk_sah()'),
    ('pos_member_email', 'if not exists (select 1 from kk_staff where user_id = auth.uid()) then', 'if not kk_is_staff() then'),
    ('pos_cabang_boleh', 'select auth.uid() is not null and', 'select auth.uid() is not null and (public.kk_is_staff() or not exists (select 1 from public.kk_staff where user_id = auth.uid())) and'),
    ('pos_checkout', 'v_held boolean := false;', 'v_held boolean := false; v_sisa text;'),
    ('booth_card_draw', 'if not kk_is_staff() then', 'if not kk_is_staff() and not kk_masuk_booth() then'),
    ('booth_finish', 'if not kk_is_staff() then', 'if not kk_is_staff() and not kk_masuk_booth() then'),
    ('booth_izin', 'if not kk_is_staff() then', 'if not kk_is_staff() and not kk_masuk_booth() then'),
    ('booth_session_event', 'if not kk_is_staff() then', 'if not kk_is_staff() and not kk_masuk_booth() then'),
    ('booth_session_abandon', 'if not kk_is_staff() then', 'if not kk_is_staff() and not kk_masuk_booth() then'),
    ('booth_antre_kirim', 'if not kk_is_staff() then', 'if not kk_is_staff() and not kk_masuk_booth() then'),
    ('booth_antre_status', 'if not kk_is_staff() then', 'if not kk_is_staff() and not kk_masuk_booth() then'),
    ('booth_email_catat', 'if not kk_is_staff() then', 'if not kk_is_staff() and not kk_masuk_booth() then'),
    ('booth_kiosk_qris_status', 'if not kk_is_staff() then', 'if not kk_is_staff() and not kk_masuk_tiket(p_device, p_id, null) then'),
    ('booth_ticket_check', 'if not kk_is_staff() then', 'if not kk_is_staff() and not kk_masuk_tiket(p_device, null, p_code) then'),
    ('booth_session_start', 'if not kk_is_staff() then', 'if not kk_is_staff() and not kk_masuk_tiket(p_device, null, p_ticket) then'),
    ('booth__r2_unggah_ok', 'public.kk_is_staff() and', '(public.kk_is_staff() or public.kk_masuk_booth()) and'),
    ('pos_attend_offline', 'if not kk_is_staff() then', 'if not kk_is_staff() and pos__masuk_kiriman(p_device, now() - (p_hp_now - p_at_hp)) is distinct from ''biasa'' then')) v(nama, dari, ke)
  loop
    -- papan juara dan bagian booth yang belum dipasang: dilewati
    if (r.nama = 'kk__juara_atur' or r.nama like 'booth%') and not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.nama) then continue; end if;
    select p.oid::regprocedure into strict f from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.nama;
    d := pg_get_functiondef(f);
    execute replace(d, r.ke, r.dari);
  end loop;
end $$;
drop policy if exists pos_bukti_unggah on storage.objects;
create policy pos_bukti_unggah on storage.objects for insert to authenticated
  with check (bucket_id = 'bukti' and public.kk_is_staff() and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists booth_unggah on storage.objects;
create policy booth_unggah on storage.objects for insert to authenticated
  with check (bucket_id = 'booth' and public.kk_is_staff() and public.booth__upload_ok(name));
drop trigger if exists pos_masuk_tutup on public.pos_shifts;
drop trigger if exists pos_masuk_absen on public.pos_attendance;
drop function if exists public.pos__masuk_tutup(), public.pos__masuk_absen(), public.pos_masuk_kabar_ambil(int), public.pos_masuk_kabar_hasil(uuid, boolean),
  public.pos_masuk_kembalikan(), public.pos_masuk_atur(boolean, int, int), public.pos_masuk_keluarkan(uuid), public.pos_masuk_putus(uuid, boolean), public.pos_masuk_daftar(),
  public.pos_masuk(text, text, boolean), public.pos__masuk_kirim(), public.pos__masuk_lanjut(), public.pos__masuk_jadwal(public.pos_masuk), public.pos__masuk_kiriman(text, timestamptz), public.pos_masuk_sisa(), public.kk_masuk_booth(), public.kk_masuk_tiket(text, uuid, text),
  public.pos__masuk_sah(), public.pos__masuk_berlaku(public.pos_masuk), public.pos__masuk_nyala();
drop table if exists public.pos_masuk_kabar, public.pos_masuk_sesi, public.pos_masuk, public.pos_masuk_setelan;
commit;
