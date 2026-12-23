-- Uji kolam/juara.sql di database: jalankan SESUDAH isi juara.sql dalam satu transaksi (begin; juara.sql; berkas ini). Selalu berakhir dengan galat "HASIL: ..." sehingga semuanya batal.
do $t$
declare m uuid; o uuid; r jsonb; h text := ''; i int; id bigint; gm text[] := array['catur','dam','sudoku','ludo'];
begin
  select user_id into m from kk_members where user_id not in (select user_id from kk_staff) limit 1;
  select user_id into o from kk_staff where role = 'pemilik' limit 1;
  if m is null then raise exception 'HASIL: tidak ada member non-kru untuk diuji'; end if;
  perform set_config('request.jwt.claims', '{}', true);
  h := h || ' anon=' || (kk_juara_catat('ujiujiuji1','catur',2)->>'alasan');
  perform set_config('request.jwt.claims', json_build_object('sub', m, 'role', 'authenticated')::text, true);
  delete from kk_cap_log where member_id = m and at > now() - interval '2 days';
  h := h || ' tanpaNota=' || (kk_juara_catat('ujiujiuji1','catur',2)->>'alasan');
  insert into kk_cap_log(member_id, hari, nota) values (m, (now() at time zone 'Asia/Makassar')::date, 'UJI-JUARA');
  h := h || ' gameSalah=' || (kk_juara_catat('ujiujiuji1','mahjong',2)->>'alasan');
  h := h || ' tandaSalah=' || (kk_juara_catat('x','catur',2)->>'alasan');
  h := h || ' menang=' || (kk_juara_catat('ujiujiuji1','catur',2)->>'skor');
  h := h || ' ulang=' || (kk_juara_catat('ujiujiuji1','catur',2)->>'ulang');
  h := h || ' cepat=' || (kk_juara_catat('ujiujiuji2','catur',2)->>'alasan');
  for i in 2..3 loop update kk_juara_skor set at = at - interval '1 minute' where member_id = m; r := kk_juara_catat('ujiujiuji'||i,'catur',1); end loop;
  update kk_juara_skor set at = at - interval '1 minute' where member_id = m;
  h := h || ' game4=' || (kk_juara_catat('ujiujiuji4','catur',1)->>'alasan');
  for i in 5..11 loop update kk_juara_skor set at = at - interval '1 minute' where member_id = m; r := kk_juara_catat('ujiujiuji'||i, gm[2 + (i % 3)], 3); end loop;
  h := h || ' baris=' || (select count(*) from kk_juara_skor where member_id = m);
  update kk_juara_skor set at = at - interval '1 minute' where member_id = m;
  h := h || ' ke11=' || (kk_juara_catat('ujiujiuji99','congklak',1)->>'alasan');
  r := kk_juara_papan('bulan');
  h := h || ' papan=' || (r->'papan'->0->>'urut') || '/' || (r->'papan'->0->>'skor') || '/aku:' || (r->'papan'->0->>'aku') || '/kunci:' || (select string_agg(k, ',') from jsonb_object_keys(r->'papan'->0) k) || ' peserta=' || (r->>'peserta') || ' minggu=' || (kk_juara_papan('minggu')->'aku'->>'skor');
  begin perform kk_juara_hadiah_simpan(null, 1, 'Uji', 1, 30, 100, true); h := h || ' memberSimpan=LOLOS(SALAH)'; exception when others then h := h || ' memberSimpan=ditolak:' || sqlstate; end;
  begin perform kk_juara_hadiah_baca(); h := h || ' memberBaca=LOLOS(SALAH)'; exception when others then h := h || ' memberBaca=ditolak'; end;
  if o is not null then
    perform set_config('request.jwt.claims', json_build_object('sub', o, 'role', 'authenticated', 'aal', 'aal1')::text, true);
    h := h || ' kru=' || (kk_juara_catat('ujiujiuji77','catur',2)->>'alasan');
    begin id := kk_juara_hadiah_simpan(null, 1, '  Teh Tarik SIZE M  ', 4, 30, 4546, true);
      h := h || ' pemilikSimpan=ok hppTanpa2Langkah=' || coalesce((kk_juara_hadiah_baca()->0->>'hpp'), 'kosong') || ' hadiahDiPapan=' || (kk_juara_papan('bulan')->'hadiah'->0->>'nama');
      h := h || ' hapus=' || kk_juara_hadiah_hapus(id);
    exception when others then h := h || ' pemilikSimpan=GAGAL:' || sqlerrm; end;
  end if;
  raise exception 'HASIL:%', h;
end $t$;
