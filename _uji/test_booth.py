"""iPadBooth (booth/setup.sql): hak akses, alur kiosk, QR, retensi, pemilik."""
import json

import pytest

from db import AKAR, Db, SqlError, aal2

DEV = "a" * 32
INTERNAL = ["booth__device_status", "booth__layout_shots", "booth__theme_live", "booth__theme_cfg",
            "booth__theme_out", "booth__settings_out", "booth__my_open", "booth__card_rates",
            "booth__ticket_code", "booth__ticket_out", "booth__ticket_release",
            "booth__tiket_dari_nota", "booth__tiket_nota_batal", "booth__print_bersih"]


def j(db, q, sebagai=None):
    (b,) = db.sql(q, sebagai=sebagai)
    return json.loads(b[0])


def siap(db):
    """Kru kiosk + pemilik (aal2) + iPad disetujui. Kembalikan (kru, pemilik)."""
    kru = db.user("kru@x.id", peran="kasir")
    pemilik = aal2(db.user("pemilik@x.id", peran="pemilik"))
    db.sql(f"select booth_device_request('{DEV}', 'iPad uji')", sebagai=kru)
    db.sql(f"select booth_device_decide('{DEV}', true)", sebagai=pemilik)
    return kru, pemilik


def mulai(db, kru, layout="strip2", tema="koi-klasik"):
    (b,) = db.sql(f"select booth_session_start('{DEV}', '{layout}', '{tema}', 'id')", sebagai=kru)
    return b[0]


def unggah(db, kru, sesi, nama="photo.jpg", uid=None):
    db.sql(f"insert into storage.objects(bucket_id, name, owner, metadata) values "
           f"('booth', '{uid or kru['sub']}/{sesi}/{nama}', '{kru['sub']}', '{{\"size\": 1234}}')", sebagai=kru)


def selesai(db, kru, sesi, shots=2, motion=False):
    p = {"session": sesi, "photo_path": f"{kru['sub']}/{sesi}/photo.jpg", "photo_sig": "eyJhbGciOiJIUzI1NiJ9.x.y",
         "shots": shots, "mirror": True}
    if motion:
        p |= {"motion_path": f"{kru['sub']}/{sesi}/motion.mp4", "motion_sig": "eyJhbGciOiJIUzI1NiJ9.m.n"}
    return j(db, f"select booth_finish($p${json.dumps(p)}$p$::jsonb)", kru)


def test_setup_bawaan(db):
    assert db.sql("select count(*) from booth_themes where active") == [("4",)]
    assert db.sql("select retention_days, motion_enabled from booth_settings") == [("14", "t")]
    assert db.sql("select public from storage.buckets where id in ('booth','booth-aset') order by id") == [("f",), ("t",)]


@pytest.mark.parametrize("f", INTERNAL)
def test_fungsi_internal_tertutup(db, f):
    for peran in ("anon", "authenticated"):
        assert db.sql(f"select bool_or(has_function_privilege('{peran}', p.oid, 'execute')) from pg_proc p "
                      f"where p.pronamespace = 'public'::regnamespace and p.proname = '{f}'") == [("f",)], (f, peran)


def test_tabel_tertutup_untuk_klien(db):
    kru, pemilik = siap(db)
    for t in ("booth_settings", "booth_themes", "booth_sessions", "booth_memories", "booth_devices"):
        for s in (kru, pemilik, {"role": "anon"}):
            with pytest.raises(SqlError, match="permission denied"):
                db.sql(f"select * from {t}", sebagai=s)


def test_anon_hanya_halaman_qr(db):
    anon = {"role": "anon"}
    for q in (f"select booth_kiosk('{DEV}')", "select booth_admin_overview(7)", "select booth_finish('{}'::jsonb)",
              f"select booth_device_request('{DEV}', '')"):
        with pytest.raises(SqlError, match="permission denied"):
            db.sql(q, sebagai=anon)
    assert j(db, "select booth_memory('zzz')", anon) == {"status": "not_found"}
    assert j(db, "select booth_memory('0123456789abcdef0123456789abcdef')", anon) == {"status": "not_found"}


def test_bukan_staf_ditolak(db):
    m = db.member("6281200000001")
    for q in (f"select booth_kiosk('{DEV}')", f"select booth_device_request('{DEV}', 'x')"):
        with pytest.raises(SqlError, match="Khusus staf"):
            db.sql(q, sebagai=m)


def test_ipad_harus_disetujui_dan_bukan_perangkat_kasir(db):
    kru = db.user("kru@x.id", peran="kasir")
    assert db.sql(f"select booth_device_request('{DEV}', 'iPad')", sebagai=kru) == [("pending",)]
    assert j(db, f"select booth_kiosk('{DEV}')", kru) == {"device": "pending"}
    with pytest.raises(SqlError, match="belum disetujui"):
        mulai(db, kru)
    pemilik = aal2(db.user("pemilik@x.id", peran="pemilik"))
    db.sql(f"select booth_device_decide('{DEV}', true)", sebagai=pemilik)
    k = j(db, f"select booth_kiosk('{DEV}')", kru)
    assert k["device"] == "approved" and len(k["themes"]) == 4 and k["settings"]["retention_days"] == 14
    # iPad booth tidak otomatis lolos pemeriksaan perangkat kasir (POS)
    assert db.sql(f"select pos_device_ok('{DEV}')") == [("f",)]
    db.sql(f"select booth_device_decide('{DEV}', false)", sebagai=pemilik)
    with pytest.raises(SqlError, match="belum disetujui"):
        mulai(db, kru)


def test_alur_lengkap_dan_qr(db):
    kru, pemilik = siap(db)
    sesi = mulai(db, kru)
    unggah(db, kru, sesi)
    unggah(db, kru, sesi, "motion.mp4")
    r = selesai(db, kru, sesi, motion=True)
    assert len(r["token"]) == 32
    anon = {"role": "anon"}
    m = j(db, f"select booth_memory('{r['token']}')", anon)
    assert m["status"] == "ok" and m["layout"] == "strip2" and m["mirror"] is True
    assert m["photo_path"].endswith("/photo.jpg") and m["motion_path"].endswith("/motion.mp4")
    assert m["theme_name"] == "Koi Klasik"
    # token tidak disimpan mentah
    assert db.sql(f"select count(*) from booth_memories where token_hash = '{r['token']}'") == [("0",)]
    assert db.sql("select status, shots, motion from booth_sessions") == [("done", "2", "t")]
    j(db, f"select booth_memory('{r['token']}')", anon)
    assert db.sql("select views, bytes from booth_memories") == [("2", "2468")]
    # sesi sudah selesai tidak bisa diselesaikan lagi
    with pytest.raises(SqlError, match="Sesi sudah selesai"):
        selesai(db, kru, sesi)


def test_isolasi_sesi_dan_unggah(db):
    kru, pemilik = siap(db)
    lain = db.user("lain@x.id", peran="kasir")
    sesi = mulai(db, kru)
    # kru lain tidak bisa mengunggah ke sesi ini (folder uid lain / sesi bukan miliknya)
    with pytest.raises(SqlError):
        unggah(db, lain, sesi)
    with pytest.raises(SqlError):
        unggah(db, lain, sesi, uid=kru["sub"])
    # nama berkas di luar daftar ditolak
    with pytest.raises(SqlError):
        unggah(db, kru, sesi, "x.html")
    unggah(db, kru, sesi)
    with pytest.raises(SqlError, match="Sesi tidak ditemukan"):
        selesai(db, lain, sesi)
    with pytest.raises(SqlError, match="tidak ditemukan"):
        db.sql(f"select booth_session_event('{sesi}', 'retake')", sebagai=lain)
    # path milik sendiri wajib; jumlah foto harus sesuai layout
    with pytest.raises(SqlError, match="Jumlah foto"):
        selesai(db, kru, sesi, shots=3)
    # kru hanya bisa membaca (menandatangani) berkas sendiri; pemilik semua
    assert db.sql("select count(*) from storage.objects where bucket_id = 'booth'", sebagai=lain) == [("0",)]
    assert db.sql("select count(*) from storage.objects where bucket_id = 'booth'", sebagai=kru) == [("1",)]
    assert db.sql("select count(*) from storage.objects where bucket_id = 'booth'", sebagai=pemilik) == [("1",)]


def test_foto_wajib_terunggah(db):
    kru, _ = siap(db)
    sesi = mulai(db, kru)
    with pytest.raises(SqlError, match="Foto belum terunggah"):
        selesai(db, kru, sesi)
    unggah(db, kru, sesi)
    with pytest.raises(SqlError, match="Video belum terunggah"):
        selesai(db, kru, sesi, motion=True)


def test_kedaluwarsa_dan_cabut(db):
    kru, pemilik = siap(db)
    anon = {"role": "anon"}
    tokens = []
    for _ in range(2):
        s = mulai(db, kru)
        unggah(db, kru, s)
        tokens.append(selesai(db, kru, s)["token"])
    db.sql("update booth_memories set expires_at = now() - interval '1 minute' "
           "where id = (select id from booth_memories order by created_at limit 1)")
    hasil = sorted(j(db, f"select booth_memory('{t}')", anon)["status"] for t in tokens)
    assert hasil == ["expired", "ok"]
    (aktif,) = db.sql("select id from booth_memories where expires_at > now()")
    db.sql(f"select booth_memory_revoke('{aktif[0]}')", sebagai=pemilik)
    assert sorted(j(db, f"select booth_memory('{t}')", anon)["status"] for t in tokens) == ["expired", "revoked"]
    daftar = j(db, "select booth_cleanup_list()", pemilik)
    assert len(daftar) == 2 and all(p.endswith("/photo.jpg") for p in daftar)
    db.sql("delete from storage.objects where bucket_id = 'booth'", sebagai=pemilik)
    assert db.sql("select booth_cleanup_done()", sebagai=pemilik) == [("2",)]
    assert db.sql("select count(*) from booth_memories where purged_at is not null") == [("2",)]


def test_berkas_yatim_ikut_dibersihkan(db):
    kru, pemilik = siap(db)
    s = mulai(db, kru)
    unggah(db, kru, s)
    assert j(db, "select booth_cleanup_list()", pemilik) == []
    db.sql("update storage.objects set created_at = now() - interval '2 days'")
    assert len(j(db, "select booth_cleanup_list()", pemilik)) == 1


def test_perawatan_batas_sesi_tema(db):
    kru, pemilik = siap(db)
    db.sql("select booth_settings_save('{\"maintenance\": true}')", sebagai=pemilik)
    with pytest.raises(SqlError, match="perawatan"):
        mulai(db, kru)
    db.sql("select booth_settings_save('{\"maintenance\": false, \"max_sessions_10min\": 1}')", sebagai=pemilik)
    mulai(db, kru)
    with pytest.raises(SqlError, match="Terlalu banyak sesi"):
        mulai(db, kru)
    db.sql("update booth_settings set max_sessions_10min = 40")
    with pytest.raises(SqlError, match="Layout"):
        mulai(db, kru, layout="strip9")
    with pytest.raises(SqlError, match="Tema tidak tersedia"):
        mulai(db, kru, tema="tidak-ada")
    db.sql("update booth_themes set ends_at = now() - interval '1 hour', starts_at = now() - interval '2 hours' where id = 'lampion'")
    with pytest.raises(SqlError, match="Tema tidak tersedia"):
        mulai(db, kru, tema="lampion")
    assert "lampion" not in [t["id"] for t in j(db, f"select booth_kiosk('{DEV}')", kru)["themes"]]


def test_pemilik_wajib_aal2(db):
    kru, pemilik = siap(db)
    assert db.sql("select booth_me()", sebagai=kru) == [("kasir",)]
    assert db.sql("select booth_me()", sebagai=db.member("6281200000009")) == [(None,)]
    with pytest.raises(SqlError, match="permission denied"):
        db.sql("select booth_me()", sebagai={"role": "anon"})
    pemilik_aal1 = {**pemilik, "aal": "aal1"}
    for s in (kru, pemilik_aal1):
        for q in ("select booth_admin_overview(7)", "select booth_admin_themes()", "select booth_devices_list()",
                  "select booth_settings_save('{}')", "select booth_cleanup_list()", "select booth_admin_memories(10)"):
            with pytest.raises(SqlError, match="Khusus pemilik"):
                db.sql(q, sebagai=s)


def test_simpan_tema_divalidasi(db):
    _, pemilik = siap(db)
    t = j(db, """select booth_theme_save('{"id":"natal-26","name":"Natal","category":"seasonal",
      "config":{"paper":"#FFFFFF","ink":"#000000","pattern":"dots","hack":"<script>"},"active":true}')""", pemilik)
    assert t["config"] == {"paper": "#FFFFFF", "ink": "#000000", "pattern": "dots"} and t["live"] is True
    for buruk, pesan in (('{"id":"x y","name":"a"}', "Kode tema"), ('{"id":"ok-1","name":""}', "Nama tema"),
                         ('{"id":"ok-1","name":"a","config":{"paper":"red"}}', "Warna"),
                         ('{"id":"ok-1","name":"a","overlay_path":"tema/ok-1/x.png"}', "overlay"),
                         ('{"id":"ok-1","name":"a","config":{"title":"' + "x" * 41 + '"}}', "40")):
        with pytest.raises(SqlError, match=pesan):
            db.sql(f"select booth_theme_save('{buruk}')", sebagai=pemilik)
    assert db.sql("select count(*) from pos_audit where tbl = 'booth_themes'") == [("1",)]


def test_ringkasan_pemilik(db):
    kru, pemilik = siap(db)
    s = mulai(db, kru)
    db.sql(f"select booth_session_event('{s}', 'retake')", sebagai=kru)
    db.sql(f"select booth_session_event('{s}', 'fail')", sebagai=kru)
    unggah(db, kru, s)
    selesai(db, kru, s)
    s2 = mulai(db, kru, layout="single")
    db.sql(f"select booth_session_abandon('{s2}')", sebagai=kru)
    o = j(db, "select booth_admin_overview(7)", pemilik)
    x = o["totals"]
    assert (x["sessions"], x["done"], x["abandoned"], x["photos"], x["retakes"], x["capture_fails"]) == (2, 1, 1, 2, 1, 1)
    assert o["by_layout"] == [{"layout": "strip2", "sessions": 1}]
    assert o["memories"]["active"] == 1 and o["storage_bytes"] == 1234


def test_setup_dijalankan_ulang(db):
    kru, pemilik = siap(db)
    s = mulai(db, kru)
    for f in ("booth/setup.sql", "booth/setup.sql", "kolam/setup.sql", "kasir/setup.sql"):
        Db._psql(db.nama, (AKAR / f).read_text())
    assert db.sql("select count(*) from booth_themes") == [("4",)]
    assert j(db, f"select booth_kiosk('{DEV}')", kru)["device"] == "approved"
    unggah(db, kru, s)
    assert len(selesai(db, kru, s)["token"]) == 32


def test_kartu_koi_diundi_server(db):
    kru, pemilik = siap(db)
    s = mulai(db, kru, layout="card")
    unggah(db, kru, s)
    with pytest.raises(SqlError, match="Kartu belum diundi"):
        selesai(db, kru, s, shots=1)
    k1 = j(db, f"select booth_card_draw('{s}')", kru)
    assert j(db, f"select booth_card_draw('{s}')", kru) == k1  # diulang = sama, tidak bisa diundi ulang
    assert k1["rarity"] in ("Common", "Uncommon", "Rare", "Super Rare", "Ultra Rare", "Epic", "Legendary", "Secret Rare")
    assert k1["serial"].startswith("KOI-") and 100 <= k1["power"] < 1200
    tok = selesai(db, kru, s, shots=1)["token"]
    assert j(db, f"select booth_memory('{tok}')", {"role": "anon"})["card"] == k1
    # bukan sesi kartu / bukan milik kru
    s2 = mulai(db, kru, layout="receipt")
    with pytest.raises(SqlError, match="bukan kartu"):
        db.sql(f"select booth_card_draw('{s2}')", sebagai=kru)
    lain = db.user("lain@x.id", peran="kasir")
    s3 = mulai(db, kru, layout="card")
    with pytest.raises(SqlError, match="tidak ditemukan"):
        db.sql(f"select booth_card_draw('{s3}')", sebagai=lain)
    # struk = 1 foto, tanpa kartu
    unggah(db, kru, s2)
    assert j(db, f"select booth_memory('{selesai(db, kru, s2, shots=1)['token']}')", {"role": "anon"})["card"] is None


@pytest.mark.parametrize("layout", ["poster", "tiket", "receipt"])
def test_gaya_satu_foto(db, layout):
    kru, _ = siap(db)
    s = mulai(db, kru, layout=layout)
    unggah(db, kru, s)
    with pytest.raises(SqlError, match="Jumlah foto"):
        selesai(db, kru, s, shots=2)
    assert len(selesai(db, kru, s, shots=1)["token"]) == 32


def test_peluang_kartu_diatur_pemilik(db):
    kru, pemilik = siap(db)
    hanya_rahasia = {k: 0 for k in ("Common", "Uncommon", "Rare", "Super Rare", "Ultra Rare", "Epic", "Legendary")}
    hanya_rahasia["Secret Rare"] = 5
    db.sql(f"select booth_settings_save($p${json.dumps({'card_rates': hanya_rahasia})}$p$::jsonb)", sebagai=pemilik)
    s = mulai(db, kru, layout="card")
    assert j(db, f"select booth_card_draw('{s}')", kru)["rarity"] == "Secret Rare"
    for buruk, pesan in (({**hanya_rahasia, "Secret Rare": 0}, "tidak boleh 0"), ({"Common": 1}, "wajib angka"),
                         ({**hanya_rahasia, "Epic": 5000}, "0-1000")):
        with pytest.raises(SqlError, match=pesan):
            db.sql(f"select booth_settings_save($p${json.dumps({'card_rates': buruk})}$p$::jsonb)", sebagai=pemilik)
    for peran in ("anon", "authenticated"):
        for hak in ("usage", "select", "update"):
            assert db.sql(f"select has_sequence_privilege('{peran}', 'public.booth_card_serial', '{hak}')") == [("f",)]


# ---------- Tahap 3: bayar (tiket booth) ----------
def bayar_nyala(db, pemilik, **atur):
    p = {"pay_enabled": True, "price_points": 10, "price_rupiah": 25000} | atur
    j(db, f"select booth_settings_save($p${json.dumps(p)}$p$::jsonb)", pemilik)


def member_berkartu(db, phone="6281200000050", bank=0, kartu=None):
    m = db.member(phone)
    db.sql(f"insert into kk_members(user_id, phone, nickname) values ('{m['sub']}', '{phone}', 'Mem') "
           f"on conflict (user_id) do nothing")
    db.sql(f"update kk_members set bank = {bank} where user_id = '{m['sub']}'")
    for card, qty in (kartu or {}).items():
        db.sql(f"insert into kk_inventory(member_id, card_id, qty) values ('{m['sub']}', '{card}', {qty})")
    return m


def mulai_tiket(db, kru, kode, layout="strip2"):
    (b,) = db.sql(f"select booth_session_start('{DEV}', '{layout}', 'koi-klasik', 'id', '{kode}')", sebagai=kru)
    return b[0]


def bukti(db, m, nama="11111111-2222-3333-4444-555555555555.jpg"):
    path = f"{m['sub']}/{nama}"
    db.sql(f"insert into storage.objects(bucket_id, name, owner, metadata) values "
           f"('booth-bukti', '{path}', '{m['sub']}', '{{\"size\": 99}}')", sebagai=m)
    return path


def test_bayar_mati_bawaan_kiosk_tanpa_tiket(db):
    kru, pemilik = siap(db)
    assert j(db, f"select booth_kiosk('{DEV}')", kru)["settings"]["pay_enabled"] is False
    assert mulai(db, kru)  # gratis seperti sebelumnya
    assert db.sql("select public from storage.buckets where id = 'booth-bukti'") == [("f",)]


def test_tukar_poin_jadi_tiket_lalu_dipakai_sekali(db):
    kru, pemilik = siap(db)
    bayar_nyala(db, pemilik)
    m = member_berkartu(db, bank=5, kartu={"kohaku": 4, "showa": 2})  # kartu R = 1 poin
    info = j(db, "select booth_member()", m)
    assert info["pay"]["price_points"] == 10 and len(info["cards"]) == 2
    with pytest.raises(SqlError, match="belum cukup"):
        db.sql("""select booth_buy_points('{"kohaku": 4}')""", sebagai=m)  # 5 + 4 = 9
    with pytest.raises(SqlError, match="tidak cukup"):
        db.sql("""select booth_buy_points('{"kohaku": 9}')""", sebagai=m)
    with pytest.raises(SqlError, match="tidak dikenal"):
        db.sql("""select booth_buy_points('{"palsu": 1}')""", sebagai=m)
    t = j(db, """select booth_buy_points('{"kohaku": 4, "showa": 2}')""", m)  # 5 + 6 = 11, sisa 1
    assert t["status"] == "siap" and len(t["code"]) == 6 and t["bank"] == 1
    assert db.sql(f"select bank from kk_members where user_id = '{m['sub']}'") == [("1",)]
    assert db.sql(f"select coalesce(sum(qty), 0) from kk_inventory where member_id = '{m['sub']}'") == [("0",)]
    # kiosk: kode wajib, dicek dulu, dipakai sekali
    with pytest.raises(SqlError, match="tidak berlaku"):
        mulai(db, kru)
    assert j(db, f"select booth_ticket_check('{DEV}', '{t['code'].lower()}')", kru)["ok"] is True
    sesi = mulai_tiket(db, kru, t["code"])
    assert j(db, f"select booth_ticket_check('{DEV}', '{t['code']}')", kru) == {"ok": False, "why": "dipakai"}
    with pytest.raises(SqlError, match="tidak berlaku"):
        mulai_tiket(db, kru, t["code"])
    unggah(db, kru, sesi)
    selesai(db, kru, sesi)
    assert j(db, "select booth_member()", m)["tickets"][0]["status"] == "dipakai"


def test_tiket_kembali_bila_sesi_ditinggal(db):
    kru, pemilik = siap(db)
    pemilik_tiket = j(db, "select booth_voucher_create(1, 'uji')", pemilik)
    bayar_nyala(db, pemilik)
    sesi = mulai_tiket(db, kru, pemilik_tiket[0])
    db.sql(f"select booth_session_abandon('{sesi}')", sebagai=kru)
    assert j(db, f"select booth_ticket_check('{DEV}', '{pemilik_tiket[0]}')", kru)["ok"] is True
    # sesi menggantung > 30 menit juga mengembalikan tiket saat sesi berikutnya dimulai
    sesi = mulai_tiket(db, kru, pemilik_tiket[0])
    db.sql(f"update booth_sessions set created_at = now() - interval '31 minutes' where id = '{sesi}'")
    lain = j(db, "select booth_voucher_create(1, '')", pemilik)[0]
    mulai_tiket(db, kru, lain)
    assert j(db, f"select booth_ticket_check('{DEV}', '{pemilik_tiket[0]}')", kru)["ok"] is True


def test_qris_bukti_dicek_kasir(db):
    kru, pemilik = siap(db)
    bayar_nyala(db, pemilik)
    m = member_berkartu(db)
    lain = member_berkartu(db, phone="6281200000051")
    kasir2 = db.user("kasir2@x.id", peran="kasir")
    # unggah hanya ke folder sendiri, nama uuid
    with pytest.raises(SqlError):
        bukti(db, m, nama="bukti.jpg")
    with pytest.raises(SqlError):
        db.sql(f"insert into storage.objects(bucket_id, name, owner) values "
               f"('booth-bukti', '{lain['sub']}/11111111-2222-3333-4444-555555555555.jpg', '{m['sub']}')", sebagai=m)
    with pytest.raises(SqlError, match="belum terunggah"):
        db.sql(f"select booth_buy_qris('{m['sub']}/99999999-2222-3333-4444-555555555555.jpg')", sebagai=m)
    p = bukti(db, m)
    t = j(db, f"select booth_buy_qris('{p}')", m)
    assert t["status"] == "menunggu" and t["code"] is None and t["amount"] == 25000
    with pytest.raises(SqlError, match="sudah dipakai"):
        db.sql(f"select booth_buy_qris('{p}')", sebagai=m)
    # member tidak bisa membaca bukti, staf bisa; member tidak bisa memutuskan
    assert db.sql("select count(*) from storage.objects where bucket_id = 'booth-bukti'", sebagai=m) == [("0",)]
    assert db.sql("select count(*) from storage.objects where bucket_id = 'booth-bukti'", sebagai=kru) == [("1",)]
    with pytest.raises(SqlError, match="Khusus staf"):
        db.sql(f"select booth_qris_list()", sebagai=m)
    daftar = j(db, "select booth_qris_list()", kru)
    assert daftar[0]["status"] == "menunggu" and daftar[0]["phone4"] == "0050" and daftar[0]["proof_path"] == p
    with pytest.raises(SqlError, match="alasan"):
        db.sql(f"select booth_qris_decide('{t['id']}', false, '')", sebagai=kru)
    assert j(db, f"select booth_qris_decide('{t['id']}', true, '')", kru)["status"] == "siap"
    with pytest.raises(SqlError, match="sudah diputuskan"):
        db.sql(f"select booth_qris_decide('{t['id']}', false, 'telat')", sebagai=kasir2)
    kode = j(db, "select booth_member()", m)["tickets"][0]["code"]
    assert len(kode) == 6 and mulai_tiket(db, kru, kode)
    assert db.sql(f"select count(*) from pos_audit where tbl = 'booth_tickets' and action = 'terima'") == [("1",)]
    # ditolak: alasan terlihat member, kode tidak pernah muncul
    p2 = bukti(db, m, nama="22222222-2222-3333-4444-555555555555.png")
    t2 = j(db, f"select booth_buy_qris('{p2}')", m)
    j(db, f"select booth_qris_decide('{t2['id']}', false, 'nominal kurang')", kasir2)
    t2 = j(db, "select booth_member()", m)["tickets"][0]
    assert t2["status"] == "ditolak" and t2["note"] == "nominal kurang" and t2["code"] is None


def test_qris_batas_menunggu_dan_staf_bukan_untuk_diri_sendiri(db):
    kru, pemilik = siap(db)
    bayar_nyala(db, pemilik)
    m = member_berkartu(db)
    for i in range(3):
        j(db, f"select booth_buy_qris('{bukti(db, m, nama=f'1111111{i}-2222-3333-4444-555555555555.jpg')}')", m)
    with pytest.raises(SqlError, match="menunggu dicek"):
        db.sql(f"select booth_buy_qris('{bukti(db, m, nama='19999999-2222-3333-4444-555555555555.jpg')}')", sebagai=m)
    # staf yang juga member tidak boleh menerima buktinya sendiri
    db.sql(f"insert into kk_staff(user_id, role, name) values ('{m['sub']}', 'kasir', 'Mem')")
    tid = j(db, "select booth_qris_list()", kru)[0]["id"]
    with pytest.raises(SqlError, match="milik sendiri"):
        db.sql(f"select booth_qris_decide('{tid}', true, '')", sebagai=m)


def test_bayar_ditutup_dan_voucher_pemilik(db):
    kru, pemilik = siap(db)
    m = member_berkartu(db, bank=50)
    with pytest.raises(SqlError, match="ditutup"):
        db.sql("select booth_buy_points('{}')", sebagai=m)
    bayar_nyala(db, pemilik, pay_qris=False)
    with pytest.raises(SqlError, match="ditutup"):
        db.sql(f"select booth_buy_qris('{bukti(db, m)}')", sebagai=m)
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql("select booth_voucher_create(1, '')", sebagai=kru)
    with pytest.raises(SqlError, match="1-50"):
        db.sql("select booth_voucher_create(51, '')", sebagai=pemilik)
    kode = j(db, "select booth_voucher_create(3, 'promo')", pemilik)
    assert len(set(kode)) == 3
    adm = j(db, "select booth_admin_tickets(10)", pemilik)
    assert adm["summary"]["unused"] == 3
    tid = next(t["id"] for t in adm["tickets"] if t["code"] == kode[0])
    db.sql(f"select booth_ticket_cancel('{tid}', 'bocor')", sebagai=pemilik)
    assert j(db, f"select booth_ticket_check('{DEV}', '{kode[0]}')", kru) == {"ok": False, "why": "ditolak"}
    assert mulai_tiket(db, kru, kode[1])
    # bukan member → halaman bayar menolak
    with pytest.raises(SqlError, match="member Kolam Koi"):
        db.sql("select booth_member()", sebagai=kru)


def test_bukti_dibersihkan_setelah_masa_simpan(db):
    kru, pemilik = siap(db)
    bayar_nyala(db, pemilik, proof_days=7)
    m = member_berkartu(db)
    p = bukti(db, m)
    t = j(db, f"select booth_buy_qris('{p}')", m)
    assert j(db, "select booth_proof_cleanup_list()", pemilik) == []
    j(db, f"select booth_qris_decide('{t['id']}', true, '')", kru)
    db.sql(f"update booth_tickets set decided_at = now() - interval '8 days' where id = '{t['id']}'")
    assert j(db, "select booth_proof_cleanup_list()", pemilik) == [p]
    db.sql(f"delete from storage.objects where bucket_id = 'booth-bukti' and name = '{p}'", sebagai=pemilik)
    assert db.sql("select booth_proof_cleanup_done()", sebagai=pemilik) == [("1",)]


def test_tiket_dari_nota_kasir(db):
    """Item iPadBooth di menu kasir: nota lunas membuat tiket siap (1 per porsi), nota batal membatalkan tiket."""
    from test_pos_checkout import Toko
    t = Toko(db)
    (bi,), = db.sql("select kasir_item_id from booth_settings")
    assert db.sql(f"select active, name from pos_items where id = {bi}") == [("f", "iPadBooth")]
    assert db.sql(f"select name, price, active from pos_variants where item_id = {bi} order by id") == [
        ("Struk Kenangan", "8000", "t"), ("Strip Foto", "15000", "t"), ("Kartu Koi", "15000", "f"),
        ("Poster Film", "15000", "f"), ("Tiket Konser", "15000", "f"), ("Struk Hidup", "12000", "f")]
    db.sql(f"update pos_items set active = true where id = {bi}")
    (bv,), = db.sql(f"select id from pos_variants where item_id = {bi} and name = 'Strip Foto'")
    p = t.payload(lines=[{"variant_id": t.vid, "qty": 1}, {"variant_id": int(bv), "qty": 2}], total=45000, cash_received=50000)
    t.checkout(p)
    tiket = j(db, f"select booth_tiket_nota('{p['id']}')", t.kasir)
    assert len(tiket) == 2 and all(x["status"] == "siap" for x in tiket)
    assert db.sql("select count(*) from booth_tickets where method = 'kasir' and amount = 15000") == [("2",)]
    with pytest.raises(SqlError, match="permission denied"):
        db.sql(f"select booth_tiket_nota('{p['id']}')", sebagai={"role": "anon"})
    db.sql(f"select booth_device_request('{DEV}', 'iPad uji')", sebagai=t.kasir)
    db.sql(f"select booth_device_decide('{DEV}', true)", sebagai=t.pemilik)
    assert j(db, f"select booth_ticket_check('{DEV}', '{tiket[0]['code']}')", t.kasir) == {
        "ok": True, "method": "kasir", "layouts": ["single", "strip2", "strip3", "strip4", "grid4"]}
    db.sql("update booth_settings set pay_enabled = true")
    with pytest.raises(SqlError, match="gaya foto lain"):
        db.sql(f"select booth_session_start('{DEV}', 'receipt', 'koi-klasik', 'id', '{tiket[0]['code']}')", sebagai=t.kasir)
    db.sql("update booth_settings set pay_enabled = false")
    p2 = t.payload(code="ABCDE23457")
    t.checkout(p2)
    assert j(db, f"select booth_tiket_nota('{p2['id']}')", t.kasir) == []
    db.sql(f"update pos_notas set status = 'batal', voided_at = now() where id = '{p['id']}'")
    assert {x["status"] for x in j(db, f"select booth_tiket_nota('{p['id']}')", t.kasir)} == {"ditolak"}
    assert j(db, f"select booth_ticket_check('{DEV}', '{tiket[0]['code']}')", t.kasir)["ok"] is False


def test_qris_di_ipad(db):
    """Bayar QRIS di iPad: tiket menunggu + kode, kasir menerima di daftar bukti, iPad melihat siap."""
    kru, pemilik = siap(db)
    with pytest.raises(SqlError, match="ditutup"):
        db.sql(f"select booth_kiosk_qris('{DEV}', 1)", sebagai=kru)
    db.sql("update booth_settings set pay_enabled = true, pay_qris = true")
    (bi,), = db.sql("select kasir_item_id from booth_settings")
    (vs,), = db.sql(f"select id from pos_variants where item_id = {bi} and name = 'Struk Kenangan'")
    (vk,), = db.sql(f"select id from pos_variants where item_id = {bi} and name = 'Kartu Koi'")
    with pytest.raises(SqlError, match="tidak dijual"):  # item booth belum dinyalakan di kasir
        db.sql(f"select booth_kiosk_qris('{DEV}', {vs})", sebagai=kru)
    db.sql(f"update pos_items set active = true where id = {bi}")
    assert [(x["name"], x["price"]) for x in j(db, f"select booth_kiosk('{DEV}')", kru)["produk"]] == [
        ("Struk Kenangan", 8000), ("Strip Foto", 15000)]
    with pytest.raises(SqlError, match="tidak dijual"):  # harga menyusul = nonaktif
        db.sql(f"select booth_kiosk_qris('{DEV}', {vk})", sebagai=kru)
    q1 = j(db, f"select booth_kiosk_qris('{DEV}', {vs})", kru)
    assert q1["amount"] == 8000 and q1["name"] == "Struk Kenangan" and len(q1["code"]) == 6
    assert j(db, f"select booth_ticket_check('{DEV}', '{q1['code']}')", kru) == {"ok": False, "why": "menunggu"}
    q2 = j(db, f"select booth_kiosk_qris('{DEV}', {vs})", kru)
    assert j(db, f"select booth_kiosk_qris_status('{DEV}', '{q1['id']}')", kru)["status"] == "ditolak"
    baris = [x for x in j(db, "select booth_qris_list()", kru) if x["id"] == q2["id"]][0]
    assert baris["ipad"] is True and baris["code"] == q2["code"] and baris["proof_path"] is None
    with pytest.raises(SqlError, match="akun kasir"):  # akun iPad tidak boleh menerima pembayarannya sendiri
        db.sql(f"select booth_qris_decide('{q2['id']}', true, '')", sebagai=kru)
    kasir2 = db.user("kasir2@x.id", peran="kasir")
    with pytest.raises(SqlError, match="foto bukti kasir"):  # terima tanpa foto & nota ditutup (test_qris_ipad_terima_nota)
        db.sql(f"select booth_qris_decide('{q2['id']}', true, '')", sebagai=kasir2)
    j(db, f"select booth_qris_decide('{q2['id']}', false, 'uang belum masuk')", kasir2)  # tolak tetap tanpa nota
    assert j(db, f"select booth_kiosk_qris_status('{DEV}', '{q2['id']}')", kru)["status"] == "ditolak"
    with pytest.raises(SqlError, match="permission denied"):
        db.sql(f"select booth_kiosk_qris('{DEV}', {vs})", sebagai={"role": "anon"})


def test_poin_per_produk(db):
    """Tukar poin: harga poin beda per produk booth, tiket hanya berlaku untuk gaya produknya; pemilik mengatur poin."""
    kru, pemilik = siap(db)
    db.sql("update booth_settings set pay_enabled = true, pay_points = true")
    (bi,), = db.sql("select kasir_item_id from booth_settings")
    db.sql(f"update pos_items set active = true where id = {bi}")
    (vs,), = db.sql(f"select id from pos_variants where item_id = {bi} and name = 'Struk Kenangan'")
    (vf,), = db.sql(f"select id from pos_variants where item_id = {bi} and name = 'Strip Foto'")
    m = member_berkartu(db, bank=25)
    assert [(x["name"], x["points"]) for x in j(db, "select booth_member()", m)["produk"]] == [("Struk Kenangan", 10), ("Strip Foto", 20)]
    t = j(db, f"select booth_buy_points('{{}}', {vs})", m)
    assert t["points"] == 10 and t["bank"] == 15
    assert db.sql(f"select layouts from booth_tickets where id = '{t['id']}'") == [("{receipt}",)]
    with pytest.raises(SqlError, match="Poin belum cukup"):
        db.sql(f"select booth_buy_points('{{}}', {vf})", sebagai=m)
    db.sql(f"""select booth_settings_save('{{"variant_points": {{"{vf}": 12}}}}')""", sebagai=pemilik)
    assert j(db, f"select booth_buy_points('{{}}', {vf})", m)["bank"] == 3
    with pytest.raises(SqlError, match="tidak dikenal"):
        db.sql("""select booth_settings_save('{"variant_points": {"999999": 5}}')""", sebagai=pemilik)
    produk = j(db, "select booth_admin_produk()", pemilik)
    assert len(produk) == 6
    hidup = [p for p in produk if p["name"] == "Struk Hidup"]
    assert len(hidup) == 1 and hidup[0]["layouts"] == ["receipt", "hidup"] and hidup[0]["active"] is False and hidup[0]["points"] == 15


def test_qris_ipad_terima_nota(db):
    """Terima QRIS iPad: foto bukti kasir + nota LUNAS QRIS (masuk laporan), tiket yang ada ditautkan, tanpa tiket kedua."""
    from test_pos_checkout import Toko
    t = Toko(db)
    (bi,), = db.sql("select kasir_item_id from booth_settings")
    db.sql(f"update pos_items set active = true where id = {bi}")
    db.sql("update booth_settings set pay_enabled = true, pay_qris = true")
    (vs,), = db.sql(f"select id from pos_variants where item_id = {bi} and name = 'Strip Foto'")
    ipad = db.user("ipad@x.id", peran="kasir")
    db.sql(f"select booth_device_request('{DEV}', 'iPad uji')", sebagai=ipad)
    db.sql(f"select booth_device_decide('{DEV}', true)", sebagai=t.pemilik)
    q = j(db, f"select booth_kiosk_qris('{DEV}', {vs})", ipad)
    nid = "33333333-4444-4555-8666-777777777777"
    p = {"id": nid, "device": "dev1", "photo_path": f"{t.kasir['sub']}/{nid}.jpg", "code": "ABCDE23458"}
    terima = lambda siapa, x=p: j(db, f"select booth_qris_terima('{q['id']}', $j${json.dumps(x)}$j$::jsonb)", siapa)
    with pytest.raises(SqlError, match="Foto bukti tidak ditemukan"):  # foto belum terunggah
        terima(t.kasir)
    with pytest.raises(SqlError, match="akun kasir"):  # akun iPad tidak menerima sendiri
        terima(ipad)
    t.foto(t.kasir, p["photo_path"])
    r = terima(t.kasir)
    assert r["status"] == "siap" and r["no"].startswith("K")
    nota = db.sql(f"select n.status, n.total, m.kind, n.cashier::text, n.photo_path from pos_notas n "
                  f"join pos_pay_methods m on m.id = n.method_id where n.id = '{nid}'")
    assert nota == [("lunas", "15000", "qris", t.kasir["sub"], p["photo_path"])]
    assert db.sql(f"select variant_id::text, qty, price from pos_nota_lines where nota_id = '{nid}'") == [(str(vs), "1", "15000")]
    # satu tiket saja: tiket QRIS yang ada ditautkan ke nota, tidak ada tiket kasir baru
    assert db.sql(f"select id::text, method, status from booth_tickets where nota_id = '{nid}'") == [(q["id"], "qris", "siap")]
    assert j(db, f"select booth_kiosk_qris_status('{DEV}', '{q['id']}')", ipad)["status"] == "siap"
    assert j(db, f"select booth_ticket_check('{DEV}', '{q['code']}')", ipad)["ok"] is True
    assert terima(t.kasir)["no"] == r["no"]  # kirim ulang (sinyal putus) = nota yang sama
    kasir2 = db.user("kasir2@x.id", peran="kasir")
    with pytest.raises(SqlError, match="sudah diputuskan"):
        terima(kasir2, {**p, "id": "33333333-4444-4555-8666-777777777778"})
    # nota dibatalkan -> tiket yang belum dipakai ikut batal
    db.sql(f"update pos_notas set status = 'batal', voided_at = now() where id = '{nid}'")
    assert j(db, f"select booth_ticket_check('{DEV}', '{q['code']}')", ipad)["ok"] is False


def test_setelan_cetak_dan_cetak_ulang_kasir(db):
    """Setelan cetak pemilik (bawaan: tombol ada, otomatis mati, 1 salinan, 80 mm, printer foto belum ada) + cetak ulang 24 jam oleh staf."""
    kru, pemilik = siap(db)
    awal = j(db, f"select booth_kiosk('{DEV}')", kru)["settings"]["print"]
    assert awal == {"aktif": True, "otomatis": False, "salinan": 1, "struk_mm": 80, "foto": False, "mutu": "tajam"}
    s = j(db, """select booth_settings_save('{"print": {"otomatis": true, "salinan": 9, "struk_mm": 57, "mutu": "x"}}')""", pemilik)
    assert s["print"] == {"aktif": True, "otomatis": True, "salinan": 2, "struk_mm": 80, "foto": False, "mutu": "tajam"}
    assert j(db, """select booth_settings_save('{"print": {"mutu": "halus"}}')""", pemilik)["print"]["mutu"] == "halus"
    with pytest.raises(SqlError, match="tidak sah"):
        db.sql("""select booth_settings_save('{"print": 5}')""", sebagai=pemilik)
    sesi = mulai(db, kru, layout="receipt")
    unggah(db, kru, sesi)
    unggah(db, kru, sesi, "motion.mp4")
    selesai(db, kru, sesi, shots=1, motion=True)
    kasir2 = db.user("kasir2@x.id", peran="kasir")
    daftar = j(db, "select booth_print_list()", kasir2)
    assert [(x["layout"], x["photo_path"].endswith("/photo.jpg")) for x in daftar] == [("receipt", True)]
    foto, video = daftar[0]["photo_path"], daftar[0]["photo_path"].replace("photo.jpg", "motion.mp4")
    lihat = lambda nama: db.sql(f"select count(*) from storage.objects where bucket_id = 'booth' and name = '{nama}'", sebagai=kasir2)
    assert lihat(foto) == [("1",)] and lihat(video) == [("0",)]  # staf: foto saja, bukan video
    db.sql("update booth_memories set created_at = now() - interval '25 hours'")
    assert j(db, "select booth_print_list()", kasir2) == [] and lihat(foto) == [("0",)]
    with pytest.raises(SqlError, match="Khusus staf"):
        db.sql("select booth_print_list()", sebagai=db.member("6281200000077"))


def test_celah_bayar_booth_ditutup(db):
    """Audit keamanan 8 Des 2026: QRIS member tanpa produk, terima tanpa foto kasir, nota uji, nota batal."""
    from test_pos_checkout import Toko
    t = Toko(db)
    (bi,), = db.sql("select kasir_item_id from booth_settings")
    db.sql(f"update pos_items set active = true where id = {bi}")
    bayar_nyala(db, t.pemilik, pay_points=True, pay_qris=True)
    (vs, harga), = db.sql(f"select id, price from pos_variants where item_id = {bi} and name = 'Strip Foto'")
    m = member_berkartu(db, bank=100)
    # 1. produk aktif: member wajib memilih produk (tiket tanpa produk = semua gaya, harga umum)
    with pytest.raises(SqlError, match="pilih produk"):
        db.sql(f"select booth_buy_qris('{bukti(db, m)}')", sebagai=m)
    with pytest.raises(SqlError, match="pilih produk"):
        db.sql("select booth_buy_points('{}')", sebagai=m)
    q = j(db, f"select booth_buy_qris('{bukti(db, m, nama='22222222-2222-3333-4444-555555555555.jpg')}', {vs})", m)
    # 2. terima tanpa foto kasir + nota ditolak, juga untuk tiket lama tanpa produk
    with pytest.raises(SqlError, match="foto bukti kasir"):
        db.sql(f"select booth_qris_decide('{q['id']}', true, '')", sebagai=t.kasir)
    (lama,), = db.sql(f"insert into booth_tickets(code, method, status, member_id, amount, proof_path, created_by, note) "
                      f"values ('LAMA22', 'qris', 'menunggu', '{m['sub']}', {harga}, 'x/lama.jpg', '{m['sub']}', 'Strip Foto') returning id::text")
    with pytest.raises(SqlError, match="foto bukti kasir"):
        db.sql(f"select booth_qris_decide('{lama}', true, '')", sebagai=t.kasir)
    # 3. nota uji tidak boleh mengaktifkan tiket booth berbayar
    nid = "44444444-4444-4555-8666-777777777777"
    p = {"id": nid, "device": "dev1", "photo_path": t.foto(t.kasir, f"{t.kasir['sub']}/{nid}.jpg"), "code": "ABCDE2345B", "test": True}
    with pytest.raises(SqlError, match="mode uji"):
        db.sql(f"select booth_qris_terima('{q['id']}', $j${json.dumps(p)}$j$::jsonb)", sebagai=t.kasir)
    assert j(db, f"select booth_qris_terima('{q['id']}', $j${json.dumps({**p, 'test': False})}$j$::jsonb)", t.kasir)["status"] == "siap"
    # tiket lama tanpa produk tetap bisa diterima lewat foto kasir (produk dicari dari namanya)
    nid2 = "55555555-4444-4555-8666-777777777777"
    p2 = {"id": nid2, "device": "dev1", "photo_path": t.foto(t.kasir, f"{t.kasir['sub']}/{nid2}.jpg"), "code": "ABCDE2345C"}
    assert j(db, f"select booth_qris_terima('{lama}', $j${json.dumps(p2)}$j$::jsonb)", t.kasir)["status"] == "siap"
    # 4. tiket dari nota yang dibatalkan tidak hidup lagi saat sesinya ditinggal
    kru = db.user("ipad@x.id", peran="kasir")
    db.sql(f"select booth_device_request('{DEV}', 'iPad')", sebagai=kru)
    db.sql(f"select booth_device_decide('{DEV}', true)", sebagai=t.pemilik)
    kode = db.sql(f"select code from booth_tickets where id = '{q['id']}'")[0][0]
    sesi = mulai_tiket(db, kru, kode, layout="strip3")
    db.sql(f"update pos_notas set status = 'batal' where id = '{nid}'")
    db.sql(f"select booth_session_abandon('{sesi}')", sebagai=kru)
    assert db.sql(f"select status from booth_tickets where id = '{q['id']}'") == [("dipakai",)]


def test_selesai_dikirim_ulang_dengan_token_sama_dapat_qr_sama(db):
    """Audit 8 Des: balasan booth_finish hilang -> iPad kirim ulang -> QR yang sama, bukan galat."""
    kru, _ = siap(db)
    sesi = mulai(db, kru)
    unggah(db, kru, sesi)
    tok = "0123456789abcdef0123456789abcdef"
    p = {"token": tok, "session": sesi, "photo_path": f"{kru['sub']}/{sesi}/photo.jpg",
         "photo_sig": "eyJhbGciOiJIUzI1NiJ9.x.y", "shots": 2, "mirror": False}
    a = j(db, f"select booth_finish($p${json.dumps(p)}$p$::jsonb)", kru)
    b = j(db, f"select booth_finish($p${json.dumps(p)}$p$::jsonb)", kru)
    assert a["token"] == b["token"] == tok and a["expires_at"] == b["expires_at"]
    assert db.sql("select count(*) from booth_memories") == [("1",)]
    # token lain untuk sesi yang sudah selesai tetap ditolak
    p["token"] = "f" * 32
    with pytest.raises(SqlError, match="Sesi sudah selesai"):
        j(db, f"select booth_finish($p${json.dumps(p)}$p$::jsonb)", kru)

