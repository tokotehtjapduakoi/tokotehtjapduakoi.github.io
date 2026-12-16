"""Stok gelombang (a): draf terima barang dari Claude, disetujui pemilik, merek diingat, harga rata-rata tertimbang +8%."""
import json
from decimal import Decimal

import pytest

from db import Db, SqlError, aal2

LAYANAN = {"role": "service_role"}


def js(x):
    return "$j$" + json.dumps(x) + "$j$::jsonb"


class Toko:
    def __init__(self, db):
        self.db = db
        self.kasir = db.user("kasir@x.id", peran="kasir")
        self.pemilik_polos = db.user("pemilik@x.id", peran="pemilik")
        self.pemilik = aal2(self.pemilik_polos)
        self.teh = int(db.sql("select id from pos_ingredients where name = 'Teh daun'")[0][0])
        db.sql(f"update pos_ingredients set cost_per_unit = 0 where id = {self.teh}")

    def j(self, q, sebagai):
        return json.loads(self.db.sql(q, sebagai=sebagai)[0][0])

    def draf(self, baris, sebagai=LAYANAN, **lain):
        p = {"toko": "Toko A", "tanggal": "2026-12-14", "baris": baris, **lain}
        return self.j(f"select pos_stok_draf_tambah({js(p)})", sebagai)

    def setujui(self, did, sebagai=None):
        return self.j(f"select pos_stok_draf_setujui({did})", sebagai or self.pemilik)

    def sisa(self, ing):
        return Decimal(self.db.sql(f"select coalesce(sum(qty),0) from pos_stock_moves where ingredient_id = {ing}")[0][0])

    def cpu(self, ing):
        return Decimal(self.db.sql(f"select cost_per_unit from pos_ingredients where id = {ing}")[0][0])


@pytest.fixture
def t(db):
    return Toko(db)


def baris_teh(t, **ubah):
    return [{"bahan_id": t.teh, "merek": "Teh Cap X", "kemasan": "kg", "jumlah_kemasan": 2,
             "isi_per_kemasan": 1000, "harga_total": 100000, **ubah}]


def test_draf_tidak_mengubah_stok_dan_hanya_pemilik_yang_menyetujui(t):
    d = t.draf(baris_teh(t))
    assert t.sisa(t.teh) == 0
    for siapa in (LAYANAN, t.pemilik_polos, t.kasir):
        with pytest.raises(SqlError, match="Khusus pemilik|permission"):
            t.setujui(d["id"], siapa)
    with pytest.raises(SqlError):
        t.draf(baris_teh(t), sebagai=t.kasir)
    with pytest.raises(SqlError):
        t.db.sql("select pos_stok_draf_list()", sebagai={"role": "anon"})
    daftar = t.j("select pos_stok_draf_list()", t.pemilik)["draf"]
    assert [x["status"] for x in daftar] == ["draf"] and "diputus_oleh" not in daftar[0]


def test_setujui_menambah_stok_dan_harga_rata_rata_tertimbang(t):
    d = t.draf(baris_teh(t))
    h = t.setujui(d["id"])
    assert t.sisa(t.teh) == 2000
    assert t.cpu(t.teh) == Decimal("54.0000")  # 100.000 × 1,08 ÷ 2.000 g
    assert h["total"] == 100000
    # stok lama 2.000 g @54 + belanja 1.000 g Rp60.000 → (108.000 + 64.800) ÷ 3.000 = 57,6
    t.setujui(t.draf(baris_teh(t, jumlah_kemasan=1, harga_total=60000))["id"])
    assert t.sisa(t.teh) == 3000 and t.cpu(t.teh) == Decimal("57.6000")
    with pytest.raises(SqlError, match="sudah diputus"):
        t.setujui(d["id"])
    sumber = t.db.sql(f"select distinct source from pos_stock_moves where ingredient_id = {t.teh}")
    assert sumber == [("claude",)]


def test_merek_diingat_dan_bahan_baru_dibuat(t):
    t.setujui(t.draf(baris_teh(t))["id"])
    d2 = t.draf([{"merek": "TEH CAP X", "kemasan": "kg", "jumlah_kemasan": 1, "isi_per_kemasan": 1000}])
    assert d2["baris"][0]["bahan_id"] == t.teh  # merek beda huruf besar tetap dikenali
    d3 = t.draf([{"nama_baru": "Krimer Z", "satuan": "g", "kemasan": "kaleng", "jumlah_kemasan": 3,
                  "isi_per_kemasan": 500, "harga_total": 90000}])
    t.setujui(d3["id"])
    (ing, buy_unit, buy_qty), = t.db.sql("select id, buy_unit, buy_qty from pos_ingredients where name = 'Krimer Z'")
    assert t.sisa(int(ing)) == 1500 and buy_unit == "kaleng" and Decimal(buy_qty) == 500
    # nama sama, satuan beda → ditolak, tidak membuat bahan dobel
    d4 = t.draf([{"nama_baru": "krimer z", "satuan": "ml", "jumlah_kemasan": 1, "isi_per_kemasan": 1}])
    with pytest.raises(SqlError, match="satuan lain"):
        t.setujui(d4["id"])
    assert t.db.sql("select count(*) from pos_ingredients where lower(name) = 'krimer z'") == [("1",)]


def test_pemilik_mengubah_lalu_menolak(t):
    d = t.draf([{"nama_baru": "Teh lain", "satuan": "g", "jumlah_kemasan": 1, "isi_per_kemasan": 500}])
    b = t.j(f"select pos_stok_draf_ubah({d['id']}, {js(baris_teh(t))})", t.pemilik)
    assert b[0]["bahan_id"] == t.teh
    with pytest.raises(SqlError, match="Khusus pemilik"):
        t.db.sql(f"select pos_stok_draf_ubah({d['id']}, {js(baris_teh(t))})", sebagai=LAYANAN)
    t.db.sql(f"select pos_stok_draf_tolak({d['id']})", sebagai=t.pemilik)
    assert t.sisa(t.teh) == 0
    with pytest.raises(SqlError, match="sudah diputus"):
        t.setujui(d["id"])


def test_tandai_dompet_sekali_saja(t):
    d = t.draf(baris_teh(t))
    assert t.db.sql(f"select pos_stok_draf_tandai_dompet({d['id']})", sebagai=LAYANAN) == [("f",)]  # belum disetujui
    t.setujui(d["id"])
    assert t.db.sql(f"select pos_stok_draf_tandai_dompet({d['id']})", sebagai=LAYANAN) == [("t",)]
    assert t.db.sql(f"select pos_stok_draf_tandai_dompet({d['id']})", sebagai=LAYANAN) == [("f",)]


@pytest.mark.parametrize("baris,pesan", [
    ([], "minimal satu"),
    ([{"jumlah_kemasan": 1, "isi_per_kemasan": 1}], "pilih bahan"),
    ([{"bahan_id": 999999, "jumlah_kemasan": 1, "isi_per_kemasan": 1}], "tidak ada"),
    ([{"nama_baru": "X", "satuan": "kg", "jumlah_kemasan": 1, "isi_per_kemasan": 1}], "satuan"),
    ([{"nama_baru": "X", "satuan": "g", "jumlah_kemasan": -1, "isi_per_kemasan": 1}], "angka"),
    ([{"nama_baru": "X", "satuan": "g", "jumlah_kemasan": "1; drop table x", "isi_per_kemasan": 1}], "angka"),
    ([{"nama_baru": "X", "satuan": "g", "jumlah_kemasan": 1, "isi_per_kemasan": 1, "harga_total": 1.5}], "rupiah"),
])
def test_baris_tidak_valid_ditolak(t, baris, pesan):
    with pytest.raises(SqlError, match=pesan):
        t.draf(baris)


def test_tanggal_dan_toko_diperiksa(t):
    with pytest.raises(SqlError, match="YYYY"):
        t.draf(baris_teh(t), tanggal="14/12/2026")
    with pytest.raises(SqlError, match="toko"):
        t.draf(baris_teh(t), toko="")
    with pytest.raises(SqlError, match="Foto nota"):
        t.draf(baris_teh(t), foto_path="tidak/ada.jpg")


def test_cari_bahan_nama_dan_merek(t):
    t.setujui(t.draf(baris_teh(t))["id"])
    hasil = t.j("select pos_stok_cari_bahan('cap x')", LAYANAN)
    assert {(x["bahan_id"], x["cocok"]) for x in hasil} == {(t.teh, "merek")}
    with pytest.raises(SqlError):
        t.db.sql("select pos_stok_cari_bahan('teh')", sebagai=t.kasir)


def test_cara_hpp_harga_terakhir(t):
    t.setujui(t.draf(baris_teh(t))["id"])  # 54/g
    with pytest.raises(SqlError, match="Khusus pemilik"):
        t.db.sql("select pos_stok_hpp_cara_set('terakhir')", sebagai=LAYANAN)
    t.db.sql("select pos_stok_hpp_cara_set('terakhir')", sebagai=t.pemilik)
    assert t.j("select pos_stok_draf_list()", t.pemilik)["hpp_cara"] == "terakhir"
    t.setujui(t.draf(baris_teh(t, jumlah_kemasan=1, harga_total=60000))["id"])
    assert t.cpu(t.teh) == Decimal("64.8000")  # 60.000 × 1,08 ÷ 1.000, tanpa rata-rata
    with pytest.raises(SqlError, match="rata atau terakhir"):
        t.db.sql("select pos_stok_hpp_cara_set('acak')", sebagai=t.pemilik)
