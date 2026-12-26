-- Batalkan strip-kembar.sql: paketnya dimatikan (tidak dihapus supaya nota lama utuh), fungsi antrean kembali seperti antrean-printer.sql.
begin;
update pos_variants set active = false where name = 'Strip Foto Kembar' and item_id = (select kasir_item_id from booth_settings where id = 1);
create or replace function public.booth_antre_ambil(p_alat text, p_cabang int, p_mm int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_c int := booth__antre_cabang(p_cabang); t booth_antre; v_no int;
begin
  select no into v_no from booth_meja where cabang_id = v_c and mm = p_mm and alat = p_alat for update;
  if not found then raise exception 'Printer sedang dipegang alat lain'; end if;
  update booth_meja set dilihat = now() where cabang_id = v_c and mm = p_mm and no = v_no;
  -- masih 'diambil' padahal meja meminta tugas baru = percobaan sebelumnya terputus
  update booth_antre set status = 'cek' where cabang_id = v_c and mm = p_mm and status = 'diambil' and printer = v_no;
  update booth_antre set status = 'diambil', alat = p_alat, printer = v_no, diambil_pada = now()
   where id = (select id from booth_antre where cabang_id = v_c and mm = p_mm and status = 'menunggu' and (bit is not null or mm = 102) order by dibuat, id limit 1 for update skip locked)
  returning * into t;
  if t.id is null then return null; end if;
  if t.mm = 102 then return (select jsonb_build_object('id', t.id, 'nomor', t.huruf || '-' || t.urut, 'mm', 102, 'lembar', t.sisa, 'layout', m.layout, 'foto', m.photo_path, 'r2', m.photo_sig = 'r2')
    from (select 1) x left join booth_memories m on m.session_id = t.session_id and m.revoked_at is null and m.purged_at is null); end if; -- foto dicabut tamu: 'foto' kosong
  return jsonb_build_object('id', t.id, 'nomor', t.huruf || '-' || t.urut, 'mm', t.mm, 'tinggi', t.tinggi, 'lembar', t.sisa,
    'bit', replace(encode(t.bit, 'base64'), E'\n', ''));
end $$;
commit;
