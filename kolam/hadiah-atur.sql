-- Atur hadiah tukar poin (kk_rewards) dari Admin Kolam → tab Pelanggan. Khusus pemilik + login 2 langkah.
-- Pemilik 22 Des: "untuk paket dan menu makanan nanti sediakan aja alat untuk nambahin ... jadi aku aja yang isi".
-- Voucher yang sudah ditukar menyimpan nama hadiah sendiri (kk_exchanges.item), jadi ubah/hapus tidak mengubah voucher lama.
-- Batal: drop function public.kk_hadiah_simpan(integer, integer, text, text); drop function public.kk_hadiah_hapus(integer);

create or replace function public.kk_hadiah_simpan(p_lama integer, p_poin integer, p_nama text, p_isi text) returns void
language plpgsql security definer set search_path = public as $$
declare v_nama text := btrim(coalesce(p_nama, '')); v_isi text := btrim(coalesce(p_isi, ''));
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if p_poin is null or p_poin < 1 or p_poin > 10000 then raise exception 'Poin diisi 1 sampai 10000'; end if;
  if char_length(v_nama) < 2 or char_length(v_nama) > 60 then raise exception 'Nama hadiah 2 sampai 60 huruf'; end if;
  if char_length(v_isi) > 160 then raise exception 'Isi hadiah paling panjang 160 huruf'; end if;
  if exists (select 1 from kk_rewards where points = p_poin and points is distinct from p_lama) then
    raise exception 'Sudah ada hadiah % poin. Pakai angka poin lain', p_poin; end if;
  if p_lama is null then
    if (select count(*) from kk_rewards) >= 12 then raise exception 'Paling banyak 12 hadiah'; end if;
    insert into kk_rewards(points, name, detail) values (p_poin, v_nama, v_isi);
  else
    update kk_rewards set points = p_poin, name = v_nama, detail = v_isi where points = p_lama;
    if not found then raise exception 'Hadiah tidak ditemukan. Muat ulang halaman'; end if;
  end if;
end $$;

create or replace function public.kk_hadiah_hapus(p_poin integer) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kk_owner_mfa() then raise exception 'Khusus pemilik'; end if;
  if (select count(*) from kk_rewards) <= 1 then raise exception 'Sisakan minimal 1 hadiah'; end if;
  delete from kk_rewards where points = p_poin;
  if not found then raise exception 'Hadiah tidak ditemukan. Muat ulang halaman'; end if;
end $$;

revoke all on function public.kk_hadiah_simpan(integer, integer, text, text), public.kk_hadiah_hapus(integer) from public, anon;
grant execute on function public.kk_hadiah_simpan(integer, integer, text, text), public.kk_hadiah_hapus(integer) to authenticated;
