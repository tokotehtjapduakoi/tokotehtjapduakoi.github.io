-- Batal kasir/nota-member.sql: kasir kembali mengetik email lengkap. Nota dan member tidak tersentuh.
-- Yang ikut hilang: setelan, jumlah pencarian, dan daftar nota scan yang belum dibuka (kodenya tetap ada di email).
do $do$
declare d text := pg_get_functiondef('public.pos_checkout_kirim(jsonb)'::regprocedure);
begin
  if position('pos__member_kirim' in d) > 0 then
    execute replace(d, '    if p ? ''member_tiket'' then return r || pos__member_kirim(p, v_id); end if;' || chr(10), '');
  end if;
end $do$;
drop function if exists public.pos_member_sakelar(), public.pos_member_cari(text), public.pos_member_scan(text), public.kk_kartu_buat(), public.kk_nota_menunggu(),
  public.pos_member_atur(boolean, boolean, int), public.pos_member_kembalikan(), public.pos__member_kirim(jsonb, uuid),
  public.pos__member_singkat(text), public.pos__member_samar(text), public.pos__member_hash(text);
drop table if exists public.pos_member_nota, public.pos_member_kartu, public.pos_member_tiket, public.pos_member_setelan;
alter table public.pos_member_cek_log drop column if exists kind;
