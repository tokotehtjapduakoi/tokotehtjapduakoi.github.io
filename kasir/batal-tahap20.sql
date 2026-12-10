-- Batal Tahap 20: biaya promo dihapus (catatan nota, waste, dan tiket tidak berubah).
drop function if exists public.pos_promo_report(date, date), public.pos_promo_set(numeric, int), public.pos__promo(timestamptz, timestamptz),
  public.pos__promo_sumber(text, text), public.pos__hpp_variant(bigint);
alter table public.pos_settings drop column if exists promo_budget_pct, drop column if exists promo_struk_hpp;
