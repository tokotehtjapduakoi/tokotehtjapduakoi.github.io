"""Jabatan siap pakai (kolam/jabatan.sql): pemilik memilih jabatan, server memetakan ke peran + modul yang sudah ada."""
import json

import pytest

from db import SqlError, aal2
from test_hub_admin import boleh


def siapkan(db):
    bos = aal2(db.user("bos@x.id", peran="pemilik"))
    org = db.user("org@x.id", peran="kasir")
    return bos, org


def jab(db, bos, uid, j):
    return json.loads(db.sql(f"select kk_set_jabatan('{uid}', '{j}')", sebagai=bos)[0][0])


def baris(db, uid):
    return db.sql(f"select role, modules, coalesce(jabatan, '-') from kk_staff where user_id = '{uid}'")[0]


@pytest.mark.parametrize("j,peran,modul", [("kasir_karavan", "kasir", "{}"), ("kru_booth", "kasir", "{}"),
                                           ("admin_booth", "admin", "{booth}"), ("supervisor", "admin", "{booth,cek}")])
def test_peta_jabatan(db, j, peran, modul):
    bos, org = siapkan(db)
    r = jab(db, bos, org["sub"], j)
    assert r["jabatan"] == j and baris(db, org["sub"]) == (peran, modul, j)


def test_admin_booth_hanya_booth(db):
    bos, org = siapkan(db)
    jab(db, bos, org["sub"], "admin_booth")
    a2 = aal2(org)
    assert boleh(db, a2, "/rpc/booth_admin_overview")
    assert not boleh(db, a2, "/cb_tas")
    assert not boleh(db, a2, "/rpc/pos_report") and not boleh(db, a2, "/rpc/keu_laba_rugi")
    jab(db, bos, org["sub"], "supervisor")
    assert boleh(db, a2, "/cb_tas") and not boleh(db, a2, "/rpc/pos_report")


def test_server_menolak(db):
    bos, org = siapkan(db)
    with pytest.raises(SqlError, match="Jabatan tidak dikenal"):
        db.sql(f"select kk_set_jabatan('{org['sub']}', 'pemilik')", sebagai=bos)
    with pytest.raises(SqlError, match="sendiri"):
        db.sql(f"select kk_set_jabatan('{bos['sub']}', 'supervisor')", sebagai=bos)
    bos2 = db.user("bos2@x.id", peran="pemilik")
    with pytest.raises(SqlError, match="pemilik tidak diubah"):
        db.sql(f"select kk_set_jabatan('{bos2['sub']}', 'kasir_karavan')", sebagai=bos)
    jab(db, bos, org["sub"], "supervisor")
    for siapa in (aal2(org), {**bos, "aal": "aal1"}, aal2(db.user("k@x.id", peran="kasir"))):
        with pytest.raises(SqlError, match="Khusus pemilik"):
            db.sql(f"select kk_set_jabatan('{org['sub']}', 'kasir_karavan')", sebagai=siapa)
    db.sql(f"update kk_staff set jabatan = 'raja' where user_id = '{org['sub']}'")   # tulis langsung: jabatan asing dikosongkan
    assert baris(db, org["sub"]) == ("admin", "{booth,cek}", "-")


def test_atur_sendiri_mengosongkan_jabatan_dan_riwayat(db):
    bos, org = siapkan(db)
    jab(db, bos, org["sub"], "admin_booth")
    db.sql(f"""select kk_set_peran('{org["sub"]}', 'admin', '["booth","cek"]')""", sebagai=bos)
    assert baris(db, org["sub"]) == ("admin", "{booth,cek}", "-")      # tidak cocok lagi → jabatan kosong
    jab(db, bos, org["sub"], "kru_booth")
    log = json.loads(db.sql("select kk_peran_log()", sebagai=bos)[0][0])
    assert [x["jabatan"] for x in log] == ["Kru booth", None, "Admin booth"]
    assert log[0]["oleh"] == "bos@x.id" and log[0]["siapa"] == "org@x.id"


def test_batal_bersih(db):
    from pathlib import Path
    bos, org = siapkan(db)
    jab(db, bos, org["sub"], "supervisor")
    db.sql((Path(__file__).parent.parent / "kolam" / "batal-jabatan.sql").read_text(encoding="utf-8"))
    assert db.sql(f"select role, modules from kk_staff where user_id = '{org['sub']}'") == [("admin", "{booth,cek}")]
    assert "jabatan" not in json.loads(db.sql("select kk_peran_log()", sebagai=bos)[0][0])[0]
