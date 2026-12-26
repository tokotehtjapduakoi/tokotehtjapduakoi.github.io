-- Batal booth/ultah.sql: jadwal, fungsi, tabel dilepas; voucher yang belum dipakai ditutup; hadiah ulang tahun lama dinyalakan lagi.
begin;
do $$ begin if exists (select 1 from pg_extension where extname = 'pg_cron') then execute $s$ select cron.unschedule(jobname) from cron.job where jobname in ('booth-ultah', 'kirim-ultah') $s$; end if; end $$;
update public.booth_tickets set status = 'ditolak' where id in (select ticket_id from public.booth_ultah) and status in ('menunggu', 'siap');
create or replace function public.booth_ticket_check(p_device text, p_code text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare tk booth_tickets;
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  if booth__device_status(p_device) <> 'approved' then raise exception 'Perangkat belum disetujui pemilik'; end if;
  select * into tk from booth_tickets where code = upper(trim(coalesce(p_code, '')));
  if tk.id is null then return jsonb_build_object('ok', false, 'why', 'tidak_ada'); end if;
  if tk.status <> 'siap' then return jsonb_build_object('ok', false, 'why', tk.status); end if;
  return jsonb_build_object('ok', true, 'method', tk.method, 'layouts', to_jsonb(tk.layouts));
end $$;
drop policy if exists booth_ultah_unggah on storage.objects;
drop function if exists public.booth__ultah_harian(date), public.booth_ultah_lihat(text), public.booth_ultah_aktif(jsonb), public.booth_ultah_saya(), public.booth_ultah_simpan(jsonb),
  public.booth_ultah_admin(), public.booth_ultah_buka(uuid), public.booth_ultah_email_ambil(int), public.booth_ultah_email_hasil(uuid, boolean), public.booth_ultah_foto_lama(),
  public.booth__ultah_hadiah(text[], text), public.booth__ultah_kini();
drop table if exists public.booth_ultah, public.booth_ultah_atur;
update public.kk_program set value = 1 where key = 'ultah_voucher';
commit;
