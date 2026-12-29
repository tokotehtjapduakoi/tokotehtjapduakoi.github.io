-- Halaman "Semua sakelar" di Admin Koi (pemilik 29 Des 2026: "semua harus ada sakelar ... dan bisa kuatur").
-- Hanya MEMBACA keadaan nyala/mati dari tabel yang sudah ada; mengubahnya tetap di layar masing-masing. Batal: kolam/batal-sakelar-semua.sql
create or replace function public.kk_sakelar_semua() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare g jsonb := coalesce((select jsonb_object_agg(key, value > 0) from kk_program where key ~ '(_aktif|_online|_voucher|_kartu)$'), '{}');
  p jsonb; k jsonb; m jsonb; b jsonb; u jsonb; f jsonb; e jsonb;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  select to_jsonb(x) into p from pos_settings x limit 1;  select to_jsonb(x) into k from kk_settings x limit 1;
  select to_jsonb(x) into m from mj_settings x limit 1;   select to_jsonb(x) into b from booth_settings x limit 1;
  if to_regclass('public.booth_ultah_atur') is not null then execute 'select to_jsonb(x) from public.booth_ultah_atur x limit 1' into u; end if; -- booth/ultah.sql dipasang terpisah
  select to_jsonb(x) into f from keu_settings x limit 1;
  select to_jsonb(x) into e from keu_laporan_email x where user_id = auth.uid();
  return g || jsonb_build_object(
    'booth_buka', not (b->>'maintenance')::boolean, 'booth_tiket', b->'pay_enabled', 'booth_qris', b->'pay_qris', 'booth_poin', b->'pay_points',
    'booth_video', b->'motion_enabled', 'booth_gif', b->'gif_enabled', 'booth_terang', b->'auto_bright', 'booth_ultah', u->'aktif',
    'toko_buka', coalesce((p->>'closed_until')::date < pos__hari(now()), true), 'nota_email', p->'email_auto', 'nota_wa', p->'wa_auto', 'pengumuman', p->'pengumuman_on',
    'member_kasir', p->'member_di_kasir', 'bonus', p->'bonus_on', 'absen_hp', p->'absen_hp_terdaftar', 'absen_offline', p->'absen_offline', 'pengingat_pulang', p->'pengingat_pulang',
    'esb_klaim', k->'legacy_nota_claim', 'esb_kasir', k->'kasir_nota_manual', 'mahjong', m->'enabled', 'mahjong_hadiah', m->'reward_on',
    'kontrol', keu__batas()->'nyala', 'lap_tutup', coalesce(e->'tutup', 'false'), 'lap_harian', coalesce(e->'harian', 'false'), 'lap_bulanan', coalesce(e->'bulanan', 'false'),
    'keu_tambahan', (select count(*) from jsonb_each(coalesce(f, '{}')) x where x.key ~ '_nyala$' and x.value = 'true'));
end $$;
revoke execute on function public.kk_sakelar_semua() from public, anon, authenticated;
grant execute on function public.kk_sakelar_semua() to authenticated;
