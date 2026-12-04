"""Peran admin (kolam/hub-admin.sql): pemilik mencentang modul; server memeriksa modul dari alamat panggilan + kode 2 langkah."""
import json

import pytest

from db import SqlError, aal2


def jalur(p):
    """Seperti PostgREST: alamat panggilan tersedia di request.path."""
    return f"do $kk$ begin perform set_config('request.path', '{p}', false); end $kk$;\n"


def pemilik_admin(db, modul=("booth", "cek")):
    bos = aal2(db.user("bos@x.id", peran="pemilik"))
    adm = db.user("adm@x.id", peran="kasir")
    db.sql(f"select kk_set_peran('{adm['sub']}', 'admin', array{list(modul)}::text[])", sebagai=bos)
    return bos, adm


def boleh(db, klaim, p):
    return db.sql(jalur(p) + "select kk_owner_mfa()", sebagai=klaim)[-1][0] == "t"


def test_pemilik_tetap_semua_tanpa_jalur(db):
    bos = aal2(db.user("bos@x.id", peran="pemilik"))
    assert db.sql("select kk_owner_mfa()", sebagai=bos) == [("t",)]
    assert boleh(db, bos, "/rpc/pos_report")


def test_admin_hanya_modul_dicentang(db):
    _, adm = pemilik_admin(db)
    a2 = aal2(adm)
    assert boleh(db, a2, "/rpc/booth_admin_overview")
    assert boleh(db, a2, "/cb_tas")
    assert not boleh(db, a2, "/rpc/pos_report")  # keuangan tidak dicentang
    assert not boleh(db, a2, "/rpc/pos_stock_status")
    assert not boleh(db, a2, "/rpc/mj_admin")
    assert not boleh(db, a2, "/kk_members")
    assert not boleh(db, a2, "")  # tanpa PostgREST (Storage, SQL langsung): ditolak


def test_admin_wajib_kode_2_langkah(db):
    _, adm = pemilik_admin(db)
    assert not boleh(db, adm, "/rpc/booth_admin_overview")  # aal1


def test_urusan_staf_selalu_khusus_pemilik(db):
    _, adm = pemilik_admin(db, ("kolam", "kasir", "keuangan", "booth", "cek", "mahjong"))
    a2 = aal2(adm)
    for p in ("/rpc/kk_set_staff", "/rpc/kk_set_peran", "/rpc/pos_staff_remove", "/rpc/pos_backup",
              "/rpc/pos_security_status", "/kk_staff"):
        assert not boleh(db, a2, p), p
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql(jalur("/rpc/kk_set_peran") + f"select kk_set_peran('{adm['sub']}', 'kasir', '{{}}')", sebagai=a2)


def test_fungsi_modul_jalan_untuk_admin(db):
    _, adm = pemilik_admin(db)
    a2 = aal2(adm)
    r = db.sql(jalur("/rpc/cb_ringkas") + "select cb_ringkas() ? 'belum'", sebagai=a2)
    assert r[-1] == ("t",)
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql(jalur("/rpc/pos_report") + "select pos_report()", sebagai=a2)


def test_kasir_biasa_tidak_berubah(db):
    k = aal2(db.user("k@x.id", peran="kasir"))
    assert not boleh(db, k, "/rpc/booth_admin_overview")


def test_set_peran_dicatat_dan_dicabut(db):
    bos, adm = pemilik_admin(db, ("booth",))
    saya = json.loads(db.sql("select kk_peran_saya()", sebagai=aal2(adm))[0][0])
    assert saya["role"] == "admin" and saya["modules"] == ["booth"]
    db.sql(f"select kk_set_peran('{adm['sub']}', 'kasir', '{{}}')", sebagai=bos)
    assert db.sql(f"select role, modules from kk_staff where user_id = '{adm['sub']}'") == [("kasir", "{}")]
    log = json.loads(db.sql("select kk_peran_log()", sebagai=bos)[0][0])
    assert [x["ke"] for x in log] == ["kasir", "admin"]
    assert db.sql("select count(*) from pos_audit where tbl = 'kk_staff' and action = 'peran'") == [("2",)]


def test_set_peran_aturan(db):
    bos, adm = pemilik_admin(db)
    with pytest.raises(SqlError, match="Modul tidak dikenal"):
        db.sql(f"select kk_set_peran('{adm['sub']}', 'admin', array['dompet'])", sebagai=bos)
    with pytest.raises(SqlError, match="minimal satu modul"):
        db.sql(f"select kk_set_peran('{adm['sub']}', 'admin', '{{}}')", sebagai=bos)
    with pytest.raises(SqlError, match="sendiri"):
        db.sql(f"select kk_set_peran('{bos['sub']}', 'admin', array['booth'])", sebagai=bos)
    bos2 = db.user("bos2@x.id", peran="pemilik")
    with pytest.raises(SqlError, match="pemilik tidak diubah"):
        db.sql(f"select kk_set_peran('{bos2['sub']}', 'admin', array['booth'])", sebagai=bos)
    with pytest.raises(SqlError, match="Khusus pemilik"):  # pemilik tanpa kode 2 langkah
        db.sql(f"select kk_set_peran('{adm['sub']}', 'kasir', '{{}}')", sebagai={**bos, "aal": "aal1"})
