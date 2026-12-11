-- iPadBooth: foto & video booth dihapus otomatis setelah 4 hari (permintaan pemilik, 8 Des 2026).
-- Jalankan SETELAH booth/setup.sql. Aman diulang.
--
-- Cara kerja:
-- 1. Masa simpan hasil booth jadi 4 hari (bisa diubah pemilik di Atur → "Simpan hasil (hari)").
-- 2. Kenangan lama yang masa simpannya masih 14 hari dipendekkan jadi created_at + 4 hari.
-- 3. Tiap jam pg_cron memanggil Edge Function `booth-bersih`. Fungsi itu menghapus berkas lewat
--    Storage API (bukan hapus baris storage.objects, supaya berkasnya benar-benar hilang),
--    lalu menandai kenangan sebagai purged. Halaman QR kenangan itu menampilkan "sudah kedaluwarsa".
-- Edge Function wajib sudah di-deploy sebelum jadwal ini berguna (supabase/functions/booth-bersih).

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- 1 + 2. Masa simpan 4 hari
update public.booth_settings set retention_days = 4 where id = 1;
update public.booth_memories m set expires_at = m.created_at + make_interval(days => s.retention_days)
  from public.booth_settings s
 where s.id = 1 and m.purged_at is null and m.expires_at > m.created_at + make_interval(days => s.retention_days);

-- Daftar berkas yang boleh dihapus (satu sumber untuk tombol pemilik dan jadwal otomatis).
create or replace function public.booth__berkas_kedaluwarsa() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(o.name order by o.name), '[]'::jsonb) from storage.objects o
   where o.bucket_id = 'booth' and (
     exists (select 1 from booth_memories m where o.name in (m.photo_path, m.motion_path)
               and (m.expires_at <= now() or m.revoked_at is not null))
     or (o.created_at < now() - interval '1 day'
         and not exists (select 1 from booth_memories m where o.name in (m.photo_path, m.motion_path))))
$$;

create or replace function public.booth__tandai_purged() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update booth_memories m set purged_at = now()
   where m.purged_at is null and (m.expires_at <= now() or m.revoked_at is not null) and m.photo_sig <> 'r2' -- R2: booth__r2_tandai (booth/r2.sql)
     and not exists (select 1 from storage.objects o where o.bucket_id = 'booth' and o.name = m.photo_path);
  get diagnostics n = row_count;
  return n;
end $$;

-- Tombol "Bersihkan" pemilik tetap jalan, sekarang memakai fungsi bersama di atas.
create or replace function public.booth_cleanup_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return booth__berkas_kedaluwarsa();
end $$;

create or replace function public.booth_cleanup_done() returns int
language plpgsql security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  return booth__tandai_purged();
end $$;

-- Kunci acak di Vault: hanya jadwal ini yang boleh memicu Edge Function.
do $$ begin
  if not exists (select 1 from vault.secrets where name = 'booth_bersih_kunci') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(24), 'hex'), 'booth_bersih_kunci',
                                'Kunci pemicu Edge Function booth-bersih');
  end if;
end $$;

create or replace function public.booth__kunci_bersih() returns text
language sql stable security definer set search_path = public as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'booth_bersih_kunci'
$$;

-- Fungsi pembantu hanya untuk service_role (dipakai Edge Function), tidak untuk tamu/staf.
revoke all on function public.booth__berkas_kedaluwarsa(), public.booth__tandai_purged(), public.booth__kunci_bersih()
  from public, anon, authenticated;
grant execute on function public.booth__berkas_kedaluwarsa(), public.booth__tandai_purged(), public.booth__kunci_bersih()
  to service_role;

-- 3. Jadwal tiap jam, menit ke-17.
select cron.unschedule(jobid) from cron.job where jobname = 'booth-bersih';
select cron.schedule('booth-bersih', '17 * * * *', $$
  select net.http_post(
    url := 'https://trqjrhgtvvfviwcdhccp.supabase.co/functions/v1/booth-bersih',
    headers := jsonb_build_object('content-type', 'application/json', 'x-kunci', public.booth__kunci_bersih()),
    body := '{}'::jsonb, timeout_milliseconds := 30000)
$$);

-- Membatalkan: select cron.unschedule('booth-bersih'); update booth_settings set retention_days = 14 where id = 1;
