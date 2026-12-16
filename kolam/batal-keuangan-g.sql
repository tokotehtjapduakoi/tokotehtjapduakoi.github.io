-- Batalkan kolam/keuangan-g.sql (gelombang g). Gelombang a–f tetap. Daftar dokumen ikut terhapus.
drop function if exists public.keu_skor(), public.keu_kas_cepat(text, boolean), public.keu__baca_cepat(text),
  public.keu_dokumen_hapus(bigint), public.keu_dokumen_simpan(jsonb), public.keu_dokumen_daftar();
drop table if exists public.keu_dokumen;
alter table public.keu_settings drop column if exists dokumen_nyala, drop column if exists cepat_nyala,
  drop column if exists samar_nyala, drop column if exists skor_nyala;
-- Kembalikan keu_sakelar_set versi gelombang f (tanpa nama sakelar g).
create or replace function public.keu_sakelar_set(p_nama text, p_nyala boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform keu__pemilik();
  if p_nama = 'neraca' then update keu_settings set neraca_nyala = coalesce(p_nyala, false) where id = 1;
  elsif p_nama = 'aset' then update keu_settings set aset_nyala = coalesce(p_nyala, false) where id = 1;
  elsif p_nama = 'api' then update keu_settings set api_nyala = coalesce(p_nyala, false) where id = 1;
  else raise exception 'Sakelar tidak dikenal'; end if;
  perform pos__audit('keu_settings', '1', 'sakelar', null, jsonb_build_object(p_nama, p_nyala));
  return keu_settings_get();
end $$;
