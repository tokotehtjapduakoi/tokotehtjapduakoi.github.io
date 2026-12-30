"""Pesanan online mengikuti shift Kasir (kasir/pesan-online-jam.sql). Di templat uji penjaganya dimatikan; di sini dipasang lagi."""
import json
import pathlib
import uuid

import pytest

from db import SqlError
from test_pos_checkout import Toko
from test_pos_perpanjang import BESOK, MALAM, Malam
from test_pos_pesan_online import ANON, pesan, pesan_bayar, sudah

KASIR = pathlib.Path(__file__).resolve().parent.parent / "kasir"


def pasang(db):
    db._psql(db.nama, (KASIR / "pesan-online-jam.sql").read_text(encoding="utf-8"))


def sebab(db):
    r = json.loads(db.sql("select pos_pesan_online()", sebagai=ANON)[0][0])
    assert r["buka"] is (r["sebab"] is None)
    return r["sebab"]


@pytest.fixture
def m(db):
    pasang(db)  # sebelum Malam: jam tiruan dipasang ke semua fungsi yang memakai now()
    m = Malam(db)
    db.sql("delete from pos_shifts")
    return m


def test_sepanjang_malam(db, m):
    m.jam("15:30")
    assert sebab(db) == "belum_buka"
    s = m.buka(m.a, "16:00")
    for t in ("16:01", "23:59", "00:30", "03:00", "05:59"):  # tutup 02.00, 03.00: tetap buka selama shift jalan
        m.jam(t)
        assert sebab(db) is None, t
    m.jam(f"{BESOK} 06:01")  # lupa tutup shift: hari toko sudah berganti
    assert sebab(db) == "belum_buka"
    db.sql(f"update pos_shifts set closed_at = '{BESOK} 02:00+08' where id = {s}")
    for t in ("02:01", "05:00", f"{BESOK} 10:00", f"{BESOK} 16:30"):
        m.jam(t)
        assert sebab(db) == "belum_buka", t


def test_serah_terima_tetap_buka(db, m):
    s = m.buka(m.a, "16:00")
    db.sql(f"update pos_shifts set closed_at = '{MALAM} 20:00+08', handover = true where id = {s}")
    m.jam("20:05")
    assert sebab(db) is None
    db.sql(f"update pos_shifts set received_at = '{MALAM} 20:10+08' where id = {s}")
    assert sebab(db) == "belum_buka"  # sudah diterima, shift baru belum ada


def test_shift_latihan_tidak_membuka(db, m):
    s = m.buka(m.a, "16:00")
    m.jam("17:00")
    assert sebab(db) is None
    db.sql(f"update pos_shifts set practice = true where id = {s}")
    assert sebab(db) == "belum_buka"


def test_libur(db, m):
    db.sql(f"update pos_settings set closed_until = '{MALAM}' where id = 1")
    m.jam("17:00")
    assert json.loads(db.sql("select pos_pesan_online()", sebagai=ANON)[0][0]) == {"buka": False, "sebab": "libur", "libur_sampai": MALAM}
    m.jam(f"{BESOK} 10:00")
    assert sebab(db) == "belum_buka"
    # libur untuk besok diisi saat toko masih melayani: malam ini tidak ikut tertutup
    m.buka(m.a, "16:00")
    m.jam("22:00")
    assert sebab(db) is None


def test_pesanan_terakhir_dan_perpanjangan_tetap_jalan(db, m):
    db.sql("update pos_settings set open_from = 16, open_to = 0, pesan_terakhir_menit = 15 where id = 1")
    m.buka(m.a, "16:00")
    m.jam("23:50")
    assert sebab(db) == "terakhir"
    m.jam("23:40")
    m.panjang("02:00", m.a)
    for t, harap in (("23:50", None), ("00:30", None), ("01:50", "terakhir")):
        m.jam(t)
        assert sebab(db) == harap, t


def test_yang_ditolak_hanya_pesanan_baru(db):
    t = Toko(db)
    pasang(db)
    db.sql("delete from pos_preorders")
    db.sql("update pos_shifts set opened_at = now(), closed_at = null")
    isi = [{"variant_id": t.vid, "qty": 1}]
    cid, hp = str(uuid.uuid4()), "hpujiAAAAAAAAAAAAAAAAAAA"
    kode = pesan(db, isi, cid=cid, hp=hp)["code"]
    db.sql("update pos_shifts set closed_at = now()")
    with pytest.raises(SqlError, match="Toko sedang tutup"):
        pesan(db, isi)
    assert pesan(db, isi, cid=cid, hp=hp)["code"] == kode  # kiriman ulang karena sinyal putus
    sudah(db, kode, hp)
    assert db.sql("select paid_claimed_at is not null, rejected_at is null from pos_preorders") == [("t", "t")]
    db.sql("update pos_settings set closed_until = current_date + 2 where id = 1")
    with pytest.raises(SqlError, match="Toko sedang libur"):
        pesan(db, isi)
    for q in ("pos__shift_jalan()", "pos__pesan_jam_cek()"):
        with pytest.raises(SqlError, match="permission denied"):
            db.sql(f"select {q}", sebagai=ANON)
    db._psql(db.nama, (KASIR / "batal-pesan-online-jam.sql").read_text(encoding="utf-8"))
    assert pesan_bayar(db, isi)


def test_batal_perpanjang_ikut_melepas_penjaga(db):
    t = Toko(db)
    pasang(db)
    db._psql(db.nama, (KASIR / "batal-menu-mandiri.sql").read_text(encoding="utf-8"))
    db._psql(db.nama, (KASIR / "batal-masuk-acc.sql").read_text(encoding="utf-8"))
    db._psql(db.nama, (KASIR / "batal-perpanjang-shift.sql").read_text(encoding="utf-8"))
    db.sql("update pos_shifts set closed_at = now()")
    assert pesan_bayar(db, [{"variant_id": t.vid, "qty": 1}])
