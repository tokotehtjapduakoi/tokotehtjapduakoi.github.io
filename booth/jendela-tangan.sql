-- Jendela Tangan = add-on berbayar untuk semua frame (pemilik 26 Des 2026: "fitur extra jendela ini bisa untuk semua frame kita ... dia add on", "add on nya nambah 5 ribu ajadah rata sementara").
-- Tiap paket booth yang sedang dijual mendapat kembaran "... + Jendela Tangan": isi sama + penanda 'jendela', harga +Rp5.000, poin +8. Harganya diubah pemilik di Pemilik > Atur.
-- Pasang SETELAH booth.js v46 naik: booth versi lama tidak mengenal penanda ini dan layar harganya bisa kacau. Aman diulang (harga pemilik tidak ditimpa). Batal: jendela-tangan-batal.sql
begin;
do $$
declare st booth_settings; r record; v bigint; v_isi jsonb;
begin
  select * into st from booth_settings where id = 1 for update;
  if st.kasir_item_id is null then raise exception 'Item kasir iPadBooth belum ada'; end if;
  for r in select x.id, x.name, x.price, st.kasir_variants -> x.id::text as isi, (st.variant_points ->> x.id::text)::int as poin
             from pos_variants x where x.item_id = st.kasir_item_id and x.active and st.kasir_variants ? x.id::text order by x.id loop
    if r.isi ? 'jendela' or r.isi ? 'cetak' or not (r.isi ? 'receipt' or r.isi ? 'strip2' or r.isi ? 'single') then continue; end if;
    select id into v from pos_variants where item_id = st.kasir_item_id and name = r.name || ' + Jendela Tangan' order by id limit 1;
    if v is null then
      insert into pos_variants(item_id, name, price, active) values (st.kasir_item_id, r.name || ' + Jendela Tangan', r.price + 5000, true) returning id into v;
      insert into pos_price_history(variant_id, price) values (v, r.price + 5000);
    else update pos_variants set active = true where id = v; end if;
    v_isi := r.isi || '["jendela"]';
    update booth_settings set kasir_variants = kasir_variants || jsonb_build_object(v::text, v_isi),
      variant_points = case when r.poin is null then variant_points else jsonb_build_object(v::text, r.poin + 8) || variant_points end where id = 1;
  end loop;
end $$;
commit;
