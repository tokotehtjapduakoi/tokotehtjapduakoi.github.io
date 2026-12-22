-- =====================================================================
-- KOLAM KOI: NOTA HIDUP + NOTIF "PESANAN SIAP" (gelombang B2, 16 Des 2026, pratinjau)
-- Jalankan SETELAH kolam/kabar.sql. Aman diulang. Batal: kolam/batal-nota-hidup.sql
--
-- Keputusan pemilik 16 Des: notif web push dulu (gratis). Keputusan teknis PUSAT: Web Push standar (VAPID),
-- tanpa layanan pihak ketiga, kirim lewat Edge Function `kabar-siap`, kunci VAPID privat hanya di secrets.
--  * Nota hidup: HP member memeriksa sendiri status pesanan 4 jam terakhir (antre / siap / diambil),
--    jalan juga di iPhone yang tidak memasang Kolam ke layar utama. Pemegang kode struk yang sudah login
--    juga bisa melihat status lewat kode itu.
--  * Langganan push disimpan per member (kk_push_langganan). Edge Function membaca dengan service role.
--  * Status dibaca dari pos_order_states (hanya baca; tabel Kasir tidak diubah).
-- =====================================================================

create table if not exists public.kk_push_langganan(
  endpoint text primary key check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  member_id uuid not null references public.kk_members(user_id) on delete cascade,
  p256dh text not null check (length(p256dh) <= 200),
  auth text not null check (length(auth) <= 100),
  created_at timestamptz not null default now()
);
create index if not exists kk_push_langganan_member on public.kk_push_langganan(member_id);
alter table public.kk_push_langganan enable row level security;
revoke all on table public.kk_push_langganan from public, anon, authenticated;
grant select, delete on table public.kk_push_langganan to service_role;

-- Status satu nota POS (tanpa data pribadi).
create or replace function public.kk__nota_state(p_pos uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select o.state from pos_order_states o where o.nota_id = p_pos), 'antre')
$$;
revoke execute on function public.kk__nota_state(uuid) from public, anon, authenticated;

-- Pesanan saya 4 jam terakhir: nota yang terikat nomor HP saya atau sudah saya klaim.
create or replace function public.kk_pesanan_saya() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('nota', r.nota, 'state', kk__nota_state(r.pos_nota_id), 'at', r.created_at) order by r.created_at desc), '[]'::jsonb)
  from kk_receipts r join kk_members m on m.user_id = auth.uid()
  where r.pos_nota_id is not null and r.voided_at is null and r.created_at > now() - interval '4 hours'
    and (r.claimed_by = m.user_id or r.bound_phone = m.phone or r.bound_email = m.email)  -- Tahap 36: atau email
$$;

-- Status lewat kode struk (untuk yang sudah login tapi notanya belum terikat/diklaim). Kode salah = null, tanpa petunjuk.
create or replace function public.kk_nota_status(p_kode text) returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  select jsonb_build_object('state', kk__nota_state(r.pos_nota_id))
  from kk_receipts r
  where r.code_hash = encode(extensions.digest(regexp_replace(upper(coalesce(p_kode, '')), '[^A-Z0-9]', '', 'g'), 'sha256'), 'hex')
    and r.pos_nota_id is not null and r.voided_at is null and r.created_at > now() - interval '4 hours'
$$;

create or replace function public.kk_push_simpan(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from kk_members where user_id = auth.uid()) then raise exception 'Belum terdaftar'; end if;
  if (select count(*) from kk_push_langganan where member_id = auth.uid()) >= 5 then
    delete from kk_push_langganan where endpoint = (select endpoint from kk_push_langganan where member_id = auth.uid() order by created_at limit 1);
  end if;
  insert into kk_push_langganan(endpoint, member_id, p256dh, auth) values (p_endpoint, auth.uid(), p_p256dh, p_auth)
    on conflict (endpoint) do update set member_id = excluded.member_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
end $$;

create or replace function public.kk_push_hapus(p_endpoint text) returns void
language sql security definer set search_path = public as $$
  delete from kk_push_langganan where endpoint = p_endpoint and member_id = auth.uid()
$$;

-- Untuk Edge Function kabar-siap (service role): langganan pemilik nota + nomor nota. Staf dicek di function.
create or replace function public.kk_push_tujuan(p_pos uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', l.endpoint, 'p256dh', l.p256dh, 'auth', l.auth)), '[]'::jsonb)
  from kk_receipts r join kk_members m on m.user_id = r.claimed_by or m.phone = r.bound_phone or m.email = r.bound_email
  join kk_push_langganan l on l.member_id = m.user_id
  where r.pos_nota_id = p_pos and r.voided_at is null and r.created_at > now() - interval '4 hours'
$$;

do $$ begin
  execute 'revoke execute on function public.kk_pesanan_saya(), public.kk_nota_status(text), public.kk_push_simpan(text, text, text),
    public.kk_push_hapus(text), public.kk_push_tujuan(uuid) from public, anon, authenticated';
  execute 'grant execute on function public.kk_pesanan_saya(), public.kk_push_simpan(text, text, text), public.kk_push_hapus(text) to authenticated';
  execute 'grant execute on function public.kk_nota_status(text) to authenticated';  -- anon tidak: permukaan anon dijaga uji test_kolam_teman
  execute 'grant execute on function public.kk_push_tujuan(uuid) to service_role';
end $$;
