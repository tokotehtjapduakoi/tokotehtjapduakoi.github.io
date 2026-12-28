-- Membatalkan kasir/setoran-laci.sql. Kolom setoran dibiarkan supaya catatan lama tidak hilang.
do $tambal$
declare d text := pg_get_functiondef('public.pos_shift_close(int, text, boolean)'::regprocedure);
  v_dari text := $l$handover = p_handover,
         -- Uang yang diserahkan ke pemilik = hitungan kru dikurangi uang yang selalu ditinggal di laci.
         setor = (select case when p_handover or practice or s.laci_tinggal is null then null
                         else greatest(0, p_cash_counted - s.laci_tinggal) end from pos_settings s where s.id = 1)
   where id = v_id;$l$; v_jadi text := $b$handover = p_handover where id = v_id;$b$;
begin
  if strpos(d, v_jadi) > 0 then return; end if;
  if strpos(d, v_dari) = 0 then raise exception 'Batal setoran laci: pola pos_shift_close tidak ditemukan'; end if;
  execute replace(d, v_dari, v_jadi);
end $tambal$;

drop function if exists public.pos_setoran_saya(), public.pos_setoran(), public.pos_setoran_atur(int),
  public.pos_setoran_terima(bigint, int), public.pos__setoran_sisa(public.pos_shifts);
