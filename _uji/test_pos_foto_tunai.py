"""kasir/foto-tunai.sql: tunai lunas tanpa foto; QRIS, transfer, dan campur tetap wajib; sakelar hanya pemilik."""
import itertools
import json

import pytest

from db import AKAR, Db, SqlError
from test_pos_checkout import Toko

PASANG = AKAR / "kasir" / "foto-tunai.sql"
BATAL = AKAR / "kasir" / "batal-foto-tunai.sql"


@pytest.fixture
def toko(db):
    t = Toko(db)
    for _ in range(2):  # aman diulang
        Db._psql(db.nama, PASANG.read_text(encoding="utf-8"))
    return t


NOMOR = itertools.product("ABCDEFGH", repeat=3)


def tanpa(toko, **ubah):
    return toko.payload(foto=False, photo_path=None, code="ABCDE23" + "".join(next(NOMOR)), **ubah)


def sakelar(db, nyala, siapa):
    return json.loads(db.sql(f"select pos_aturan_tutup('{{\"foto_tunai\":{str(nyala).lower()}}}')", sebagai=siapa)[0][0])


def test_tunai_tanpa_foto(db, toko):
    r = [toko.checkout(tanpa(toko)) for _ in range(2)]  # dua nota tanpa foto tidak dianggap foto yang sama
    assert [x["change"] for x in r] == [20000, 20000]
    assert db.sql("select count(*) from pos_notas where photo_path is null")[0][0] == "2"


def test_bukan_tunai_tetap_wajib(db, toko):
    toko.ditolak(tanpa(toko, method_id=toko.qris, cash_received=None), "Foto bukti wajib")
    toko.ditolak(tanpa(toko, method_id=toko.qris, cash_received=None, cash_part=10000), "Foto bukti wajib")
    tf = int(db.sql("insert into pos_pay_methods(name, kind) values ('Transfer uji', 'transfer') returning id")[0][0])
    toko.ditolak(tanpa(toko, method_id=tf, cash_received=None), "Foto bukti wajib")
    toko.ditolak(tanpa(toko, method_id=tf, cash_received=None, cash_part=10000), "Foto bukti wajib")


def test_foto_yang_dikirim_tetap_diperiksa(toko):
    toko.ditolak(toko.payload(foto=False), "Foto bukti tidak ditemukan")
    assert toko.checkout(toko.payload())["total"] == 30000


def test_sakelar(db, toko):
    with pytest.raises(SqlError, match="Khusus pemilik"):
        sakelar(db, True, toko.kasir)
    assert sakelar(db, True, toko.pemilik)["foto_tunai"] is True
    toko.ditolak(tanpa(toko), "Foto bukti wajib")
    # nota tunai yang dibuat tanpa sinyal tidak boleh macet walau pemilik baru saja menyalakan sakelar
    assert toko.checkout(tanpa(toko, offline=True))["total"] == 30000
    assert sakelar(db, False, toko.pemilik)["foto_tunai"] is False
    assert toko.checkout(tanpa(toko))["total"] == 30000


def test_batal(db, toko):
    Db._psql(db.nama, BATAL.read_text(encoding="utf-8"))
    toko.ditolak(tanpa(toko), "Foto bukti wajib")
    assert toko.checkout(toko.payload())["total"] == 30000
