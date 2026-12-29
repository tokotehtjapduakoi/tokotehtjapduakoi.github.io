"""QRIS toko satu sumber (kasir/qris.sql). Semua QRIS di sini karangan, tidak bisa dibayar."""
import binascii
import json
from concurrent.futures import ThreadPoolExecutor

import pytest

from db import AKAR, SqlError, aal2


def t(k, v):
    return f"{k}{len(v):02d}{v}"


def qris(nama="TOKO CONTOH", nmid="ID0000000000001", jenis="11", tambah="", mata="360"):
    s = (t("00", "01") + t("01", jenis) + t("26", t("00", "ID.CO.CONTOH.WWW") + t("01", "000000000000000001"))
         + t("51", t("00", "ID.CO.QRIS.WWW") + t("02", nmid) + t("03", "UMI")) + t("52", "5814") + t("53", mata) + tambah
         + t("58", "ID") + t("59", nama) + t("60", "KOTA CONTOH") + "6304")
    return s + f"{binascii.crc_hqx(s.encode(), 0xFFFF):04X}"


A, B = qris(), qris("WARUNG LAIN", "ID0000000000002")


@pytest.fixture
def bos(db):
    return aal2(db.user("bos@x.id", peran="pemilik"))


def p(db, siapa, q):
    h = db.sql("select " + q, sebagai=siapa)
    return json.loads(h[0][0]) if h and h[0][0] else None


def ganti(db, bos, isi, dari, nama=None):
    return p(db, bos, f"pos_qris_ganti($q${isi}$q$, {dari}, {'null' if nama is None else f'$q${nama}$q$'})")


def test_hanya_pemilik_dengan_kode(db, bos):
    admin = db.user("adm@x.id", peran="kasir")
    db.sql(f"select kk_set_peran('{admin['sub']}', 'admin', '[\"booth\",\"cek\"]')", sebagai=bos)
    semua = ("select pos_qris_riwayat()", f"select pos_qris_periksa('{A}')", f"select pos_qris_ganti('{A}', 0, 'TOKO CONTOH')", "select pos_qris_kembali(1, 0)")
    for siapa in (aal2(db.user("tamu@x.id")), aal2(db.user("kasir@x.id", peran="kasir")), aal2(admin), {**bos, "aal": "aal1"}):
        for q in semua:
            with pytest.raises(SqlError, match="Khusus pemilik"):
                db.sql(q, sebagai=siapa)
    for siapa in ({"role": "anon"}, {"role": "service_role"}):
        for q in (*semua, "select * from pos_qris"):
            with pytest.raises(SqlError, match="permission denied"):
                db.sql(q, sebagai=siapa)
    assert p(db, {"role": "anon"}, "pos_qris_toko()") is None  # belum diisi: layar menulis "Bayar di kasir"


def test_ganti_dilihat_dulu_dan_nama_diketik(db, bos):
    with pytest.raises(SqlError, match="Ketik nama tokonya: TOKO CONTOH"):
        ganti(db, bos, A, 0)
    assert ganti(db, bos, A, 0, " toko  contoh ") == {"versi": 1, "baru": True}
    lihat = p(db, bos, f"pos_qris_periksa('{B}')")
    assert lihat["lama"]["nama"] == "TOKO CONTOH" and lihat["baru"]["nama"] == "WARUNG LAIN" and lihat["baru"]["nmid"] == "ID0000000000002"
    assert lihat["nmid_beda"] and not lihat["sama"] and lihat["versi"] == 1
    assert p(db, {"role": "anon"}, "pos_qris_toko()") == {"versi": 1, "isi": A, "nama": "TOKO CONTOH"}  # melihat tidak mengubah
    with pytest.raises(SqlError, match="Uang akan masuk ke toko lain"):
        ganti(db, bos, B, 1, "TOKO CONTOH")
    # NMID sama, cetakan baru dari bank: tidak perlu mengetik nama
    assert ganti(db, bos, qris("TOKO CONTOH 2"), 1) == {"versi": 2, "baru": True}


def test_sebelumnya_satu_ketukan(db, bos):
    ganti(db, bos, A, 0, "TOKO CONTOH")
    ganti(db, bos, B, 1, "WARUNG LAIN")
    assert p(db, bos, "pos_qris_kembali(1, 2)") == {"versi": 3, "baru": True}
    assert p(db, bos, "pos_qris_kembali(1, 2)") == {"versi": 3, "baru": False}  # ketukan kedua
    assert p(db, bos, "pos_qris_toko()")["isi"] == A
    r = p(db, bos, "pos_qris_riwayat()")
    assert [x["versi"] for x in r] == [3, 2, 1] and r[0]["dari_versi"] == 1 and r[0]["oleh"]
    assert db.sql("select count(*) from pos_audit where tbl = 'pos_qris'") == [("3",)]
    with pytest.raises(SqlError, match="tidak ada di riwayat"):
        p(db, bos, "pos_qris_kembali(9, 3)")


def test_dua_hp_bersamaan(db, bos):
    ganti(db, bos, A, 0, "TOKO CONTOH")

    def coba(i):
        try:
            return ganti(db, bos, qris(f"TOKO {i}"), 1)
        except SqlError as e:
            assert "HP lain" in str(e)
    with ThreadPoolExecutor(4) as ex:
        assert sum(x is not None for x in ex.map(coba, range(4))) == 1


@pytest.mark.parametrize("isi, pesan", [
    ("https://jahat.com/" + "a" * 60, "bukan QRIS"), ("", "bukan QRIS"), (A[:-20], "bukan QRIS"), (A[:-1] + ("0" if A[-1] != "0" else "1"), "tidak terbaca utuh"),
    (A.replace("TOKO CONTOH", "TOKO PALSU!"), "tidak terbaca utuh"), (qris(jenis="12"), "sekali pakai"), (qris(tambah=t("54", "10000")), "sekali pakai"),
    (qris(nmid="XX1"), "bukan QRIS toko"), (qris(mata="840"), "bukan QRIS toko")])
def test_bukan_qris_toko_ditolak(db, bos, isi, pesan):
    with pytest.raises(SqlError, match=pesan):
        ganti(db, bos, isi, 0, "TOKO CONTOH")


def test_pasang_ulang_dan_batal(db, bos):
    ganti(db, bos, A, 0, "TOKO CONTOH")
    setup, batal = ((AKAR / "kasir" / f).read_text(encoding="utf-8") for f in ("qris.sql", "batal-qris.sql"))
    db.sql(setup)
    db.sql(batal)
    db.sql(batal)
    db.sql(setup)
    assert p(db, bos, "pos_qris_toko()")["isi"] == A
