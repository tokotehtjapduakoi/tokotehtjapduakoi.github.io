"""Mahjong Koi (mahjong/setup.sql): papan dari server, validasi langkah, idempoten, jatah, hadiah pasti, hak akses."""
import json
import uuid
from collections import Counter

import pytest

from db import AKAR, SqlError, aal2

FUNGSI_KLIEN = {"mj_me", "mj_start", "mj_finish", "mj_board", "mj_admin", "mj_admin_set", "mj_block",
                "mj_unlock_points", "mj_unlock_qris", "mj_pass_list", "mj_pass_decide", "mj_gate_set",
                "mj_code_use", "mj_code_make", "mj_code_off"}


def j(db, q, siapa):
    return json.loads(db.sql(q, sebagai=siapa)[0][0])


def mulai(db, m, mode="harian", gid=None):
    gid = gid or str(uuid.uuid4())
    return j(db, f"select mj_start('{gid}', '{mode}')", m)


def jawaban(db, gid):
    return json.loads(db.sql(f"select solution from mj_games where id = '{gid}'")[0][0])


def akhiri(db, m, gid, moves, menyerah=False):
    return j(db, f"select mj_finish('{gid}', $m${json.dumps(moves)}$m$::jsonb, {str(menyerah).lower()})", m)


def main_sampai_selesai(db, m, mode="harian"):
    g = mulai(db, m, mode)
    return akhiri(db, m, g["id"], jawaban(db, g["id"]))


def hadiah(db, kuota=5, per_member=1):
    db.sql(f"update mj_settings set reward_on = true, reward_quota_month = {kuota}, "
           f"reward_per_member_month = {per_member}, min_seconds = 0")


def pernah_belanja(db, m):
    db.sql(f"update kk_members set trx = 1 where user_id = '{m['sub']}'")


# ---------- papan & validasi ----------
def test_papan_80_ubin_berpasangan_tanpa_jawaban(db):
    m = db.member("6281200000001")
    g = mulai(db, m)
    assert "solution" not in g
    assert len(g["board"]) == 80
    assert all(n % 2 == 0 for n in Counter(t[3] for t in g["board"]).values())
    assert len({t[3] for t in g["board"]}) == 34
    assert g["status"] == "main"


def test_jawaban_server_selalu_selesai(db):
    m = db.member("6281200000001")
    for _ in range(5):
        r = main_sampai_selesai(db, m, "latihan")
        assert (r["status"], r["pairs"], r["cleared"]) == ("selesai", 40, True)
        assert r["score"] >= 400 + 1000 + 895 * 2  # selesai hampir seketika
        assert r["flag"] == "terlalu cepat"       # bawaan min_seconds 60


@pytest.mark.parametrize("moves", [[[0, 0]], [["a", 1]], [[0.5, 1]], [[0, 1, 2]], [[-1, 3]], [[0, 999]], {"a": 1}, "x"])
def test_langkah_tidak_sah_ditolak(db, moves):
    m = db.member("6281200000001")
    g = mulai(db, m)
    r = akhiri(db, m, g["id"], moves, menyerah=True)
    assert (r["status"], r["score"], r["flag"]) == ("ditolak", 0, "langkah tidak sah")
    assert akhiri(db, m, g["id"], jawaban(db, g["id"]))["status"] == "ditolak"  # tidak bisa diulang


def test_ubin_terkunci_dan_ubin_yang_sudah_diambil_ditolak(db):
    m = db.member("6281200000001")
    g = mulai(db, m)
    sol = jawaban(db, g["id"])
    assert akhiri(db, m, g["id"], [sol[0], sol[0]], menyerah=True)["status"] == "ditolak"
    g2 = mulai(db, m)
    b = g2["board"]
    # ubin lapis 0 yang tertutup lapis 1 (x=2, y=3) dipasangkan dengan ubin lain bergambar sama
    i = next(k for k, t in enumerate(b) if t[:3] == [2, 3, 0])
    k2 = next(k for k, t in enumerate(b) if k != i and t[3] == b[i][3])
    assert akhiri(db, m, g2["id"], [[i, k2]], menyerah=True)["status"] == "ditolak"


def test_belum_selesai_harus_menyerah(db):
    m = db.member("6281200000001")
    g = mulai(db, m)
    sol = jawaban(db, g["id"])
    with pytest.raises(SqlError, match="Papan belum selesai"):
        akhiri(db, m, g["id"], sol[:3])
    r = akhiri(db, m, g["id"], sol[:3], menyerah=True)
    assert (r["status"], r["pairs"], r["score"], r["cleared"]) == ("menyerah", 3, 30, False)


# ---------- idempoten & batas ----------
def test_mulai_dan_akhiri_idempoten_hadiah_tidak_dobel(db):
    hadiah(db)
    m = db.member("6281200000001")
    pernah_belanja(db, m)
    gid = str(uuid.uuid4())
    g1, g2 = mulai(db, m, gid=gid), mulai(db, m, gid=gid)
    assert g1["board"] == g2["board"]
    sol = jawaban(db, gid)
    r1, r2 = akhiri(db, m, gid, sol), akhiri(db, m, gid, sol)
    assert r1["reward_code"] and r1["reward_code"] == r2["reward_code"] and r1["score"] == r2["score"]
    assert db.sql("select count(*) from kk_exchanges where kind = 'bonus'") == [("1",)]
    assert db.sql("select count(*) from mj_games where mode = 'harian'") == [("1",)]


def test_jatah_harian(db):
    m = db.member("6281200000001")
    for _ in range(3):
        mulai(db, m)
    with pytest.raises(SqlError, match="Jatah main harian habis"):
        mulai(db, m)
    assert mulai(db, m, "latihan")["mode"] == "latihan"
    me = j(db, "select mj_me()", m)
    assert (me["ranked_today"], me["ranked_per_day"]) == (3, 3)


def test_kedaluwarsa(db):
    m = db.member("6281200000001")
    g = mulai(db, m)
    db.sql(f"update mj_games set started_at = now() - interval '2 hours' where id = '{g['id']}'")
    r = akhiri(db, m, g["id"], jawaban(db, g["id"]))
    assert r["status"] == "kedaluwarsa" and r["score"] is None
    assert j(db, "select mj_me()", m)["open"] is None


def test_permainan_lama_ditinggal_jadi_kedaluwarsa_saat_mulai_baru(db):
    m = db.member("6281200000001")
    g = mulai(db, m, "latihan")
    db.sql(f"update mj_games set started_at = now() - interval '2 hours' where id = '{g['id']}'")
    mulai(db, m, "latihan")
    assert db.sql(f"select status from mj_games where id = '{g['id']}'") == [("kedaluwarsa",)]


def test_member_lain_tidak_bisa_memakai_permainan(db):
    m1, m2 = db.member("6281200000001"), db.member("6281200000002")
    g = mulai(db, m1)
    with pytest.raises(SqlError, match="Permainan tidak ditemukan"):
        akhiri(db, m2, g["id"], jawaban(db, g["id"]))
    with pytest.raises(SqlError, match="Permintaan tidak valid"):
        mulai(db, m2, gid=g["id"])


def test_bukan_member_ditolak(db):
    kasir = db.user("kasir@x.id", peran="kasir")
    with pytest.raises(SqlError, match="Masuk sebagai member"):
        j(db, "select mj_me()", kasir)
    with pytest.raises(SqlError, match="Masuk sebagai member"):
        mulai(db, kasir)


def test_ditutup(db):
    m = db.member("6281200000001")
    db.sql("update mj_settings set enabled = false")
    with pytest.raises(SqlError, match="sedang ditutup"):
        mulai(db, m, "latihan")


# ---------- hadiah pasti ----------
def test_hadiah_mati_bawaan(db):
    m = db.member("6281200000001")
    pernah_belanja(db, m)
    db.sql("update mj_settings set min_seconds = 0")
    r = main_sampai_selesai(db, m)
    assert r["reward_code"] is None and r["reward_note"] is None
    assert j(db, "select mj_me()", m)["reward_on"] is False


def test_hadiah_syarat_member(db):
    hadiah(db)
    baru, lama = db.member("6281200000001"), db.member("6281200000002")
    pernah_belanja(db, lama)
    r = main_sampai_selesai(db, baru)
    assert r["reward_code"] is None and "nota belanja" in r["reward_note"]
    r = main_sampai_selesai(db, lama, "latihan")
    assert r["reward_code"] is None  # latihan tidak berhadiah
    r = main_sampai_selesai(db, lama)
    assert r["reward_code"].startswith("TK-")
    assert db.sql(f"select kind, item, points, member_id from kk_exchanges where code = '{r['reward_code']}'") == \
        [("bonus", "Es teh gratis · Mahjong Koi", "0", lama["sub"])]
    r = main_sampai_selesai(db, lama)
    assert r["reward_code"] is None and "sudah diambil" in r["reward_note"]


def test_hadiah_skor_kurang_dan_tanda(db):
    hadiah(db)
    m = db.member("6281200000001")
    pernah_belanja(db, m)
    db.sql("update mj_settings set reward_min_score = 5000")
    assert "Skor belum mencapai" in main_sampai_selesai(db, m)["reward_note"]
    db.sql("update mj_settings set reward_min_score = 0, min_seconds = 60")
    r = main_sampai_selesai(db, m)
    assert r["flag"] == "terlalu cepat" and "diperiksa" in r["reward_note"] and r["reward_code"] is None


def test_kuota_global(db):
    hadiah(db, kuota=1)
    m1, m2 = db.member("6281200000001"), db.member("6281200000002")
    pernah_belanja(db, m1)
    pernah_belanja(db, m2)
    assert main_sampai_selesai(db, m1)["reward_code"]
    r = main_sampai_selesai(db, m2)
    assert r["reward_code"] is None and "Kuota hadiah bulan ini sudah habis" in r["reward_note"]
    assert j(db, "select mj_me()", m2)["reward_left_month"] == 0


# ---------- peringkat ----------
def test_peringkat_tanpa_tanda_dan_nama_disamarkan(db):
    m1, m2 = db.member("6281200000001"), db.member("6281200000002")
    main_sampai_selesai(db, m1)  # ditandai terlalu cepat: tidak masuk
    assert j(db, "select mj_board()", m1)["rows"] == []
    db.sql("update mj_settings set min_seconds = 0")
    main_sampai_selesai(db, m1)
    main_sampai_selesai(db, m2, "latihan")  # latihan tidak masuk
    db.sql(f"update kk_members set nickname = 'Rina', show_on_board = false where user_id = '{m1['sub']}'")
    assert [(r["n"], r["me"]) for r in j(db, "select mj_board()", m2)["rows"]] == [("Teman Koi", False)]
    assert [(r["n"], r["me"]) for r in j(db, "select mj_board()", m1)["rows"]] == [("Rina", True)]


# ---------- pemilik ----------
def test_fungsi_pemilik_wajib_2_langkah(db):
    kasir = db.user("kasir@x.id", peran="kasir")
    pemilik = db.user("pemilik@x.id", peran="pemilik")
    m = db.member("6281200000001")
    for siapa in (kasir, pemilik, m, aal2(kasir)):
        for q in ("select mj_admin()", "select mj_admin_set('{}'::jsonb)", "select mj_block('6281200000001', true, '')"):
            with pytest.raises(SqlError, match="Khusus pemilik"):
                db.sql(q, sebagai=siapa)
    a = j(db, "select mj_admin()", aal2(pemilik))
    assert a["settings"]["ranked_per_day"] == 3 and a["month"]["games"] == 0


def test_pemilik_atur_dan_blokir(db):
    p = aal2(db.user("pemilik@x.id", peran="pemilik"))
    m = db.member("6281200000001")
    with pytest.raises(SqlError, match="tidak dikenal"):
        db.sql("select mj_admin_set('{\"bank\": 9}'::jsonb)", sebagai=p)
    s = j(db, "select mj_admin_set('{\"ranked_per_day\": 1, \"reward_on\": true, \"reward_quota_month\": 10}'::jsonb)", p)
    assert (s["ranked_per_day"], s["reward_on"], s["reward_quota_month"]) == (1, True, 10)
    db.sql("select mj_block('6281200000001', true, 'curang')", sebagai=p)
    assert j(db, "select mj_me()", m)["blocked"] is True
    with pytest.raises(SqlError, match="dihentikan"):
        mulai(db, m, "latihan")
    db.sql("select mj_block('6281200000001', false, '')", sebagai=p)
    mulai(db, m)
    with pytest.raises(SqlError, match="Jatah main harian habis"):
        mulai(db, m)
    assert db.sql("select string_agg(action, ',' order by id) from mj_audit") == [("atur,blokir,buka_blokir",)]
    assert j(db, "select mj_admin()", p)["today"]["games"] == 1


# ---------- hak akses ----------
def test_hak_fungsi_dan_tabel(db):
    rows = db.sql("select p.proname, has_function_privilege('anon', p.oid, 'execute'), "
                  "has_function_privilege('authenticated', p.oid, 'execute') from pg_proc p "
                  "where p.pronamespace = 'public'::regnamespace and p.proname like 'mj\\_%'")
    assert all(anon == "f" for _, anon, _a in rows), rows
    assert {n for n, _, a in rows if a == "t"} == FUNGSI_KLIEN
    m = db.member("6281200000001")
    for t in ("mj_games", "mj_settings", "mj_blocks", "mj_audit", "mj_gates", "mj_passes", "mj_codes"):
        with pytest.raises(SqlError, match="permission denied"):
            db.sql(f"select count(*) from {t}", sebagai=m)
        with pytest.raises(SqlError, match="permission denied"):
            db.sql(f"delete from {t}", sebagai=m)


def test_jalankan_ulang_semua_setup_aman(db):
    m = db.member("6281200000001")
    g = mulai(db, m)
    for f in ("kolam", "kasir", "mahjong"):
        db._psql(db.nama, (AKAR / f / "setup.sql").read_text())
    assert db.sql(f"select status from mj_games where id = '{g['id']}'") == [("main",)]
    assert db.sql("select has_function_privilege('authenticated', 'public.mj_start(uuid, text)', 'execute')") == [("t",)]
    assert akhiri(db, m, g["id"], jawaban(db, g["id"]))["status"] == "selesai"


# ---------- kunci game (poin / QRIS) ----------
def pemilik(db):
    if not hasattr(db, "_pemilik"):
        db._pemilik = aal2(db.user("pemilik@x.id", peran="pemilik"))
    return db._pemilik


def kunci(db, **harga):
    p = pemilik(db)
    return j(db, f"select mj_gate_set('mahjong', $p${json.dumps({'locked': True, **harga})}$p$::jsonb)", p)


def unggah_bukti(db, m, nama=None, uid=None):
    path = f"{uid or m['sub']}/{nama or uuid.uuid4().hex}.jpg"
    db.sql(f"insert into storage.objects(bucket_id, name, owner, metadata) values "
           f"('bukti-game', '{path}', '{m['sub']}', '{{\"size\": 1234}}')", sebagai=m)
    return path


def test_kunci_mati_bawaan(db):
    m = db.member("6281200000001")
    g = j(db, "select mj_me()", m)["gate"]
    assert (g["locked"], g["open"]) == (False, True)
    mulai(db, m, "latihan")


def test_kunci_butuh_harga_dan_khusus_pemilik(db):
    kasir = db.user("kasir@x.id", peran="kasir")
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql("select mj_gate_set('mahjong', '{\"locked\": true}'::jsonb)", sebagai=aal2(kasir))
    with pytest.raises(SqlError, match="Isi harga"):
        kunci(db)
    with pytest.raises(SqlError, match="tidak dikenal"):
        kunci(db, price_points=5, bank=1)


def test_terkunci_tidak_bisa_main(db):
    m = db.member("6281200000001")
    kunci(db, price_points=50)
    assert j(db, "select mj_me()", m)["gate"]["open"] is False
    for mode in ("latihan", "harian"):
        with pytest.raises(SqlError, match="terkunci"):
            mulai(db, m, mode)


def test_buka_dengan_poin(db):
    m = db.member("6281200000001")
    kunci(db, price_points=50, days=30)
    db.sql(f"update kk_members set bank = 40 where user_id = '{m['sub']}'")
    with pytest.raises(SqlError, match="Poin belum cukup"):
        db.sql(f"select mj_unlock_points('{uuid.uuid4()}', 'mahjong')", sebagai=m)
    db.sql(f"update kk_members set bank = 70 where user_id = '{m['sub']}'")
    pid = str(uuid.uuid4())
    r = j(db, f"select mj_unlock_points('{pid}', 'mahjong')", m)
    assert (r["open"], r["bank"]) == (True, 20) and r["until"]
    assert j(db, f"select mj_unlock_points('{pid}', 'mahjong')", m)["bank"] == 20   # kiriman ulang tidak memotong lagi
    assert db.sql(f"select bank from kk_members where user_id = '{m['sub']}'") == [("20",)]
    with pytest.raises(SqlError, match="sudah terbuka"):
        db.sql(f"select mj_unlock_points('{uuid.uuid4()}', 'mahjong')", sebagai=m)
    mulai(db, m, "latihan")
    # masa berlaku habis: terkunci lagi
    db.sql("update mj_passes set valid_until = now() - interval '1 minute'")
    with pytest.raises(SqlError, match="terkunci"):
        mulai(db, m, "latihan")


def test_poin_tidak_bisa_kalau_harga_poin_kosong(db):
    m = db.member("6281200000001")
    kunci(db, price_rp=5000)
    db.sql(f"update kk_members set bank = 999 where user_id = '{m['sub']}'")
    with pytest.raises(SqlError, match="tidak bisa dibuka dengan poin"):
        db.sql(f"select mj_unlock_points('{uuid.uuid4()}', 'mahjong')", sebagai=m)


def test_qris_bukti_disetujui_kasir(db):
    m = db.member("6281200000001")
    kasir = db.user("kasir@x.id", peran="kasir")
    kunci(db, price_rp=5000)
    with pytest.raises(SqlError, match="belum terunggah"):
        db.sql(f"select mj_unlock_qris('{uuid.uuid4()}', 'mahjong', '{m['sub']}/x.jpg')", sebagai=m)
    path = unggah_bukti(db, m)
    pid = str(uuid.uuid4())
    g = j(db, f"select mj_unlock_qris('{pid}', 'mahjong', '{path}')", m)
    assert g["open"] is False and g["pending"]["amount_rp"] == 5000
    with pytest.raises(SqlError, match="masih dicek"):
        db.sql(f"select mj_unlock_qris('{uuid.uuid4()}', 'mahjong', '{unggah_bukti(db, m)}')", sebagai=m)
    with pytest.raises(SqlError, match="terkunci"):
        mulai(db, m, "latihan")
    lst = j(db, "select mj_pass_list()", kasir)
    assert [(x["id"], x["amount_rp"], x["proof"]) for x in lst["pending"]] == [(pid, 5000, path)]
    with pytest.raises(SqlError, match="Khusus staf"):
        db.sql(f"select mj_pass_decide('{pid}', true, '')", sebagai=m)
    assert j(db, f"select mj_pass_decide('{pid}', true, '')", kasir)["status"] == "aktif"
    with pytest.raises(SqlError, match="sudah diputuskan"):
        db.sql(f"select mj_pass_decide('{pid}', false, 'dobel')", sebagai=kasir)
    me = j(db, "select mj_me()", m)["gate"]
    assert me["open"] is True and me["until"] is None and me["pending"] is None   # days kosong = selamanya
    mulai(db, m, "latihan")
    assert j(db, "select mj_pass_list()", kasir)["recent"][0]["status"] == "aktif"


def test_qris_ditolak_butuh_alasan_lalu_bisa_kirim_ulang(db):
    m = db.member("6281200000001")
    kasir = db.user("kasir@x.id", peran="kasir")
    kunci(db, price_rp=5000)
    pid = str(uuid.uuid4())
    db.sql(f"select mj_unlock_qris('{pid}', 'mahjong', '{unggah_bukti(db, m)}')", sebagai=m)
    with pytest.raises(SqlError, match="alasan"):
        db.sql(f"select mj_pass_decide('{pid}', false, '')", sebagai=kasir)
    db.sql(f"select mj_pass_decide('{pid}', false, 'nominal tidak cocok')", sebagai=kasir)
    g = j(db, "select mj_me()", m)["gate"]
    assert g["open"] is False and g["rejected"]["note"] == "nominal tidak cocok"
    g = j(db, f"select mj_unlock_qris('{uuid.uuid4()}', 'mahjong', '{unggah_bukti(db, m)}')", m)
    assert g["pending"] and g["rejected"] is None


def test_bukti_qris_hanya_milik_sendiri(db):
    m = db.member("6281200000001")
    lain = db.member("6281200000002")
    kunci(db, price_rp=5000)
    path = unggah_bukti(db, m)
    with pytest.raises(SqlError, match="belum terunggah"):
        db.sql(f"select mj_unlock_qris('{uuid.uuid4()}', 'mahjong', '{path}')", sebagai=lain)
    with pytest.raises(SqlError):
        unggah_bukti(db, lain, uid=m["sub"])          # tidak bisa mengunggah ke folder orang lain
    assert db.sql("select count(*) from storage.objects where bucket_id = 'bukti-game'", sebagai=lain) == [("0",)]
    kasir = db.user("kasir@x.id", peran="kasir")
    assert db.sql("select count(*) from storage.objects where bucket_id = 'bukti-game'", sebagai=kasir) == [("1",)]


def test_buka_kunci_lagi_semua_bisa_main(db):
    m = db.member("6281200000001")
    kunci(db, price_points=10)
    p = pemilik(db)
    db.sql("select mj_gate_set('mahjong', '{\"locked\": false}'::jsonb)", sebagai=p)
    mulai(db, m, "latihan")
    a = j(db, "select mj_admin()", p)
    assert a["gates"][0]["locked"] is False and a["passes"]["pending"] == 0


def test_kode_akses_pemilik(db):
    p = pemilik(db)
    a, b, c = (db.member(f"628120000000{i}") for i in (1, 2, 3))
    kunci(db, price_rp=5000)
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql("select mj_code_make('mahjong', '{}'::jsonb)", sebagai=db.user("kasir@x.id", peran="kasir"))
    k = j(db, "select mj_code_make('mahjong', '{\"max_uses\": 2, \"days\": 7, \"note\": \"tes\"}'::jsonb)", p)
    assert k["code"].startswith("MJ-") and len(k["code"]) == 11
    with pytest.raises(SqlError, match="tidak berlaku"):
        db.sql("select mj_code_use('MJ-SALAH123')", sebagai=a)
    g = j(db, f"select mj_code_use(' {k['code'][3:].lower()} ')", a)      # tanpa MJ-, huruf kecil, spasi: tetap bisa
    assert g["open"] is True and g["until"]
    mulai(db, a, "latihan")
    with pytest.raises(SqlError, match="sudah kamu pakai"):
        db.sql(f"select mj_code_use('{k['code']}')", sebagai=a)
    j(db, f"select mj_code_use('{k['code']}')", b)
    with pytest.raises(SqlError, match="habis"):
        db.sql(f"select mj_code_use('{k['code']}')", sebagai=c)
    k2 = j(db, "select mj_code_make('mahjong', '{}'::jsonb)", p)
    db.sql(f"select mj_code_off('{k2['code']}')", sebagai=p)
    with pytest.raises(SqlError, match="tidak berlaku"):
        db.sql(f"select mj_code_use('{k2['code']}')", sebagai=c)
    codes = j(db, "select mj_admin()", p)["codes"]
    assert {(x["code"], x["used"], x["active"]) for x in codes} == {(k["code"], 2, True), (k2["code"], 0, False)}
