-- Stok gelombang (g) · Pemilik mandiri: satu sakelar "Wajib laporan bahan saat buka" (Kasir > Stok).
-- Mati = daftar kru kosong, dan layar Kasir sudah membuka Jual bila daftarnya kosong. Centang per bahan tidak berubah.
-- pos_stok_hitung_buka sengaja tidak ikut dimatikan: HP yang daftarnya sudah terbuka tetap bisa mengirim, tidak tertahan.
-- Jalankan SETELAH stok-gelombang-f.sql. Aman diulang. Batal: batal-stok-gelombang-g.sql.
alter table public.pos_settings add column if not exists laporan_buka boolean not null default true;

create or replace function public.pos_stok_buka_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_shift bigint;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  select id into v_shift from pos_shifts where cashier = auth.uid() and closed_at is null order by opened_at desc, id desc limit 1;
  return jsonb_build_object('sudah', exists (select 1 from pos_stock_counts where shift_id = v_shift and kind = 'buka'),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'unit', i.unit, 'jenis', i.jenis)
                         order by case i.jenis when 'kemasan' then 0 when 'cadangan' then 1 else 2 end, coalesce(i.urut_hitung, 50), i.name, i.id)
                       from pos_ingredients i where i.id = any (pos__stok_kunci())
                         and (select laporan_buka from pos_settings where id = 1)), '[]'),
    'alasan', '["timbangan rusak","tidak ada di karavan","lainnya"]'::jsonb);
end $$;

create or replace function public.pos_stok_setelan_hitung(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p ? 'shift_jam' then
    if coalesce(p->>'shift_jam', '') !~ '^[0-9]{1,2}(\.[0-9])?$' or (p->>'shift_jam')::numeric not between 2 and 16 then raise exception 'Lama shift 2–16 jam'; end if;
    update pos_settings set shift_jam = (p->>'shift_jam')::numeric where id = 1;
  end if;
  if p ? 'hari_hitung_penuh' then
    if jsonb_typeof(p->'hari_hitung_penuh') <> 'null' and coalesce(p->>'hari_hitung_penuh', '') !~ '^[0-6]$' then raise exception 'Hari 0–6'; end if;
    update pos_settings set hari_hitung_penuh = (p->>'hari_hitung_penuh')::int where id = 1;
  end if;
  if p ? 'laporan_buka' then
    if jsonb_typeof(p->'laporan_buka') is distinct from 'boolean' then raise exception 'Laporan bahan: pilih nyala atau mati'; end if;
    update pos_settings set laporan_buka = (p->>'laporan_buka')::boolean where id = 1;
  end if;
  if p ? 'bahan' then
    if coalesce(p->'bahan'->>'id', '') !~ '^[0-9]{1,18}$' then raise exception 'Bahan tidak ada'; end if;
    update pos_ingredients set kunci = coalesce((p->'bahan'->>'kunci')::boolean, kunci),
      urut_hitung = case when p->'bahan' ? 'urut' then nullif(p->'bahan'->>'urut', '')::int else urut_hitung end
     where id = (p->'bahan'->>'id')::bigint;
    if not found then raise exception 'Bahan tidak ada'; end if;
  end if;
  if p <> '{}'::jsonb then perform pos__audit('pos_settings', '1', 'stok_hitung', null, p); end if;
  return (select jsonb_build_object('shift_jam', shift_jam, 'hari_hitung_penuh', hari_hitung_penuh, 'laporan_buka', laporan_buka) from pos_settings where id = 1);
end $$;

revoke execute on function public.pos_stok_buka_list(), public.pos_stok_setelan_hitung(jsonb) from public, anon;
grant execute on function public.pos_stok_buka_list() to authenticated;
grant execute on function public.pos_stok_setelan_hitung(jsonb) to authenticated, service_role;
