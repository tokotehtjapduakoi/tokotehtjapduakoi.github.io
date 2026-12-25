-- Status kiriman email foto (25 Des 2026): HP dijawab segera, surat dikirim di belakang, halaman menanyakan hasilnya.
-- Foto + alamat yang sama tidak dikirim dua kali selagi berjalan atau 10 menit sesudah terkirim.
-- Alamat email tidak disimpan: hanya sidik SHA-256 (token foto + alamat), dihapus sesudah sehari.
-- Perlu booth/email-kenangan.sql + booth/email-tamu.sql. Aman diulang. Batal: booth/email-status-batal.sql
begin;
create table if not exists public.booth_email_kiriman (
  memory_id uuid not null references public.booth_memories(id) on delete cascade,
  sidik text not null check (sidik ~ '^[0-9a-f]{64}$'),
  status text not null default 'jalan' check (status in ('jalan', 'terkirim', 'gagal')),
  terlampir boolean not null default false,
  mulai timestamptz not null default now(),
  selesai timestamptz,
  primary key (memory_id, sidik));
alter table public.booth_email_kiriman enable row level security; -- tanpa kebijakan: hanya lewat fungsi di bawah
revoke all on public.booth_email_kiriman from public, anon, authenticated;

create or replace function public.booth_email_mulai(p_token text, p_sidik text, p_tamu boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k booth_email_kiriman; m uuid; r jsonb;
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{32}$' or coalesce(p_sidik, '') !~ '^[0-9a-f]{64}$' then raise exception 'Foto tidak ditemukan'; end if;
  select id into m from booth_memories where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') for update; -- dua ketukan bersamaan antre di sini
  if m is null then raise exception 'Foto tidak ditemukan'; end if;
  delete from booth_email_kiriman where mulai < now() - interval '1 day';
  select * into k from booth_email_kiriman where memory_id = m and sidik = p_sidik;
  if k.status = 'jalan' and k.mulai > now() - interval '5 minutes' then return jsonb_build_object('aksi', 'jalan'); end if;
  if k.status = 'terkirim' and k.selesai > now() - interval '10 minutes' then return jsonb_build_object('aksi', 'sudah', 'terlampir', k.terlampir); end if;
  r := case when p_tamu then booth_email_tamu(p_token) else booth_email_catat(p_token) end; -- izin, masa berlaku, dan batas tetap di satu tempat
  if not (r->>'boleh')::boolean then return r || '{"aksi":"batas"}'; end if;
  insert into booth_email_kiriman(memory_id, sidik) values (m, p_sidik)
    on conflict (memory_id, sidik) do update set status = 'jalan', terlampir = false, mulai = now(), selesai = null;
  return r || '{"aksi":"kirim"}';
end $$;

create or replace function public.booth_email_selesai(p_token text, p_sidik text, p_ok boolean, p_terlampir boolean) returns void
language sql security definer set search_path = public as $$
  update booth_email_kiriman k set status = case when p_ok then 'terkirim' else 'gagal' end, terlampir = coalesce(p_terlampir, false), selesai = now()
    from booth_memories m where m.id = k.memory_id and m.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') and k.sidik = p_sidik and k.status = 'jalan' $$;

create or replace function public.booth_email_status(p_token text, p_sidik text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('status', k.status, 'terlampir', k.terlampir) from booth_email_kiriman k join booth_memories m on m.id = k.memory_id
   where m.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') and k.sidik = p_sidik $$;

revoke all on function public.booth_email_mulai(text, text, boolean), public.booth_email_selesai(text, text, boolean, boolean), public.booth_email_status(text, text) from public;
grant execute on function public.booth_email_mulai(text, text, boolean), public.booth_email_selesai(text, text, boolean, boolean), public.booth_email_status(text, text) to anon, authenticated;
notify pgrst, 'reload schema';
commit;
