-- Setoran laci: pemilik mengatur uang yang selalu ditinggal di laci; saat tutup toko kru menyerahkan sisanya,
-- pemilik menekan "Sudah kuterima" dan jumlahnya tercatat sebagai ambil kas (pemilik, 28 Des 2026).
-- laci_tinggal kosong = fitur mati, tutup toko seperti biasa. Aman dijalankan ulang. Batal: kasir/batal-setoran-laci.sql
alter table public.pos_settings add column if not exists laci_tinggal int
  constraint pos_settings_laci_tinggal_ok check (laci_tinggal between 0 and 100000000);
alter table public.pos_shifts add column if not exists setor int,
  add column if not exists setor_terima int, add column if not exists setor_at timestamptz,
  add column if not exists setor_by uuid;

-- Ditambal di tempat (bukan ditulis ulang) supaya tambalan lain di fungsi ini, mis. perpanjang shift, tetap ada.
do $tambal$
declare d text := pg_get_functiondef('public.pos_shift_close(int, text, boolean)'::regprocedure);
  v_dari text := $l$handover = p_handover where id = v_id;$l$; v_jadi text := $b$handover = p_handover,
         -- Uang yang diserahkan ke pemilik = hitungan kru dikurangi uang yang selalu ditinggal di laci.
         setor = (select case when p_handover or practice or s.laci_tinggal is null then null
                         else greatest(0, p_cash_counted - s.laci_tinggal) end from pos_settings s where s.id = 1)
   where id = v_id;$b$;
begin
  if strpos(d, v_jadi) > 0 then return; end if;
  if strpos(d, v_dari) = 0 then raise exception 'Setoran laci: pola pos_shift_close tidak ditemukan'; end if;
  execute replace(d, v_dari, v_jadi);
end $tambal$;

-- Setoran yang belum diterima. Dikurangi ambil kas yang sudah dicatat pemilik sesudah tutup; dilewati kalau shift
-- berikutnya dibuka dengan semua uang masih di laci (uangnya tidak jadi diserahkan).
create or replace function public.pos__setoran_sisa(s public.pos_shifts) returns int
language sql stable security definer set search_path = public as $$
  select case when s.setor is null or s.setor_at is not null then 0
    when exists (select 1 from pos_shifts n where n.id = (select min(m.id) from pos_shifts m
                   where m.id > s.id and m.cabang_id = s.cabang_id and not m.practice)
                  and n.cash_start >= s.cash_counted + pos__cash_after(s.id)) then 0
    else greatest(0, least(s.setor, s.setor + pos__cash_after(s.id))) end
$$;
revoke all on function public.pos__setoran_sisa(public.pos_shifts) from public, anon, authenticated;

-- Layar kru sesudah tutup toko (juga sesudah aplikasi dibuka ulang): hanya shift terakhirnya sendiri.
create or replace function public.pos_setoran_saya() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v pos_shifts; v_n int;
begin
  if not kk_is_staff() then raise exception 'Khusus kasir'; end if;
  select * into v from pos_shifts where cabang_id = (select x.cabang_id from pos_shifts x where x.cashier = auth.uid()
     order by x.id desc limit 1) order by id desc limit 1;
  if v.id is null or v.cashier <> auth.uid() or v.closed_at is null or v.setor is null
     or v.closed_at < now() - interval '12 hours' then return null; end if;
  v_n := pos__setoran_sisa(v);
  return jsonb_build_object('serah', v_n, 'tinggal', v.cash_counted - v.setor, 'diterima', v.setor_at is not null);
end $$;

create or replace function public.pos_setoran() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_tinggal int := (select laci_tinggal from pos_settings where id = 1); v_t jsonb;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  v_t := pos__cash_target();
  return jsonb_build_object('tinggal', v_tinggal,
    'kurang', case when v_tinggal is not null and v_t is not null and not (v_t->>'open')::boolean
                   then greatest(0, v_tinggal - (v_t->>'expected')::int) else 0 end,
    'menunggu', coalesce((select jsonb_agg(jsonb_build_object('shift_id', x.id, 'jumlah', x.sisa, 'kasir', coalesce(st.name, ''),
        'at', x.closed_at) order by x.id)
      from (select s.id, s.cashier, s.closed_at, pos__setoran_sisa(s) as sisa from pos_shifts s
             where s.setor > 0 and s.setor_at is null) x
      left join kk_staff st on st.user_id = x.cashier where x.sisa > 0), '[]'::jsonb));
end $$;

create or replace function public.pos_setoran_atur(p_tinggal int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_lama int;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_tinggal < 0 or p_tinggal > 100000000 then raise exception 'Jumlah uang tidak valid'; end if;
  select laci_tinggal into v_lama from pos_settings where id = 1 for update;
  update pos_settings set laci_tinggal = p_tinggal where id = 1;
  perform pos__audit('pos_settings', '1', 'laci_tinggal', jsonb_build_object('laci_tinggal', v_lama),
                     jsonb_build_object('laci_tinggal', p_tinggal));
  return pos_setoran();
end $$;

-- p_jumlah = uang yang benar-benar diterima. Bedanya dengan laporan kru hanya terlihat pemilik.
create or replace function public.pos_setoran_terima(p_shift bigint, p_jumlah int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v pos_shifts; v_sisa int;
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_jumlah is null or p_jumlah < 0 then raise exception 'Jumlah uang tidak valid'; end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_shift', 0));
  select * into v from pos_shifts where id = p_shift for update;
  if v.id is null or v.setor is null then raise exception 'Setoran tidak ada'; end if;
  if v.setor_at is not null then raise exception 'Setoran ini sudah diterima'; end if;
  v_sisa := pos__setoran_sisa(v);
  if v_sisa = 0 then raise exception 'Setoran ini sudah tidak menunggu'; end if;
  if p_jumlah > v.cash_counted + pos__cash_after(v.id) then raise exception 'Lebih besar dari uang yang dihitung di laci'; end if;
  -- Bukti = foto laci saat tutup toko; pemilik tidak perlu memotret lagi (pemilik, 25 Des 2026).
  if p_jumlah > 0 then
    insert into pos_cash_moves(shift_id, kind, amount, reason, photo_path, by_user, at, after_close)
    values (v.id, 'ambil', p_jumlah, 'Setoran tutup toko', v.close_photo, auth.uid(), clock_timestamp(), true);
  end if;
  update pos_shifts set setor_terima = p_jumlah, setor_at = now(), setor_by = auth.uid() where id = v.id;
  perform pos__audit('pos_shifts', v.id::text, 'setoran_terima', jsonb_build_object('setor', v_sisa),
                     jsonb_build_object('diterima', p_jumlah));
  return jsonb_build_object('diterima', p_jumlah, 'selisih', p_jumlah - v_sisa);
end $$;

revoke all on function public.pos_setoran_saya(), public.pos_setoran(), public.pos_setoran_atur(int),
  public.pos_setoran_terima(bigint, int) from public, anon;
grant execute on function public.pos_setoran_saya(), public.pos_setoran(), public.pos_setoran_atur(int),
  public.pos_setoran_terima(bigint, int) to authenticated;
