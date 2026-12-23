-- Batalkan antrean-cetak.sql. iPad kembali mencetak langsung (Menu kru -> Cetak struk -> Langsung dari iPad ini).
begin;
drop function if exists public.booth_antre_kirim(text, uuid, uuid, int, int, text), public.booth_antre_status(text, uuid),
  public.booth_antre_meja(text, int, int, boolean), public.booth_antre_ambil(text, int, int), public.booth_antre_tandai(text, uuid, text, int), public.booth__antre_cabang(int);
drop table if exists public.booth_antre, public.booth_meja;
commit;
