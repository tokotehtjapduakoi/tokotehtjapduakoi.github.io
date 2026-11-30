"""iPadBooth (booth/setup.sql): hak akses, alur kiosk, QR, retensi, pemilik."""
import json

import pytest

from db import AKAR, Db, SqlError, aal2

DEV = "a" * 32
INTERNAL = ["booth__device_status", "booth__layout_shots", "booth__theme_live", "booth__theme_cfg",
            "booth__theme_out", "booth__settings_out", "booth__my_open", "booth__card_rates"]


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
    # login staf = langsung disetujui (HP/iPad mana saja)
    assert db.sql(f"select booth_device_request('{DEV}', 'iPad')", sebagai=kru) == [("approved",)]
    pemilik = aal2(db.user("pemilik@x.id", peran="pemilik"))
    k = j(db, f"select booth_kiosk('{DEV}')", kru)
    assert k["device"] == "approved" and len(k["themes"]) == 4 and k["settings"]["retention_days"] == 14
    # iPad booth tidak otomatis lolos pemeriksaan perangkat kasir (POS)
    assert db.sql(f"select pos_device_ok('{DEV}')") == [("f",)]
    db.sql(f"select booth_device_decide('{DEV}', false)", sebagai=pemilik)
    with pytest.raises(SqlError, match="belum disetujui"):
        mulai(db, kru)
    # perangkat yang dicabut tidak bisa menyetujui dirinya lagi lewat login ulang
    assert db.sql(f"select booth_device_request('{DEV}', 'iPad')", sebagai=kru) == [("revoked",)]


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
