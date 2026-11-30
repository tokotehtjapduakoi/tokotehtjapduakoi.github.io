-- iPadBooth: HP/iPad mana saja langsung bisa dipakai setelah login staf (tanpa persetujuan pemilik).
-- Pemilik tetap bisa mencabut perangkat di /booth/pemilik/ → Perangkat. Aman dijalankan berkali-kali.
-- Batalkan: jalankan ulang fungsi booth_device_request versi lama dari git (sebelum 2026-11-30).
create or replace function public.booth_device_request(p_device text, p_label text) returns text
language plpgsql security definer set search_path = public as $$
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  if coalesce(p_device, '') !~ '^[0-9a-f]{32}$' then raise exception 'Kode perangkat tidak sah'; end if;
  if length(coalesce(trim(p_label), '')) > 80 then raise exception 'Nama perangkat terlalu panjang'; end if;
  insert into booth_devices(id, label, requested_by, approved_at)
  values (p_device, coalesce(trim(p_label), ''), auth.uid(), now())
  on conflict (id) do update set approved_at = now()
   where booth_devices.approved_at is null and booth_devices.revoked_at is null;
  if found then
    perform pos__audit('booth_devices', p_device, 'minta', null, (select to_jsonb(d) from booth_devices d where d.id = p_device));
  end if;
  return booth__device_status(p_device);
end $$;

-- Setujui perangkat yang sedang menunggu (yang dicabut tidak disentuh).
update public.booth_devices set approved_at = now() where approved_at is null and revoked_at is null;
