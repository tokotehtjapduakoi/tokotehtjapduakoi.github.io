"""Mahjong Koi (mahjong/setup.sql): papan dari server, validasi langkah, idempoten, jatah, hadiah pasti, hak akses."""
import json
import uuid
from collections import Counter

import pytest

from db import AKAR, SqlError, aal2

FUNGSI_KLIEN = {"mj_me", "mj_start", "mj_finish", "mj_board", "mj_admin", "mj_admin_set", "mj_block"}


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
    for t in ("mj_games", "mj_settings", "mj_blocks", "mj_audit"):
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
