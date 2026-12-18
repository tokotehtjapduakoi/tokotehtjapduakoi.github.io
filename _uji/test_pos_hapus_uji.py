"""Tahap 30: pemilik menghapus nota uji dua langkah (hitung, lalu hapus dengan jumlah yang sama). Nota asli tidak tersentuh."""
import pytest

from db import AKAR, Db, SqlError
from test_pos_checkout import Toko


@pytest.fixture
def toko(db):
    return Toko(db)


def siapkan(db, toko):
    """1 nota lunas + 1 nota batal (mode uji mati), lalu 2 nota uji (satu sudah 'siap' di antrean)."""
    lunas = toko.checkout(toko.payload(code="ABCDE23457"))
    batal = toko.checkout(toko.payload(code="ABCDE23458"))
    db.sql(f"update pos_notas set status = 'batal', voided_at = now() where id = '{batal['id']}'")
    db.sql("select pos_test_mode('dev1', 120)", sebagai=toko.pemilik)
    u1 = toko.checkout(toko.payload(test=True))
    toko.checkout(toko.payload(test=True))
    db.sql(f"select pos_queue_mark('{u1['id']}', 'siap')", sebagai=toko.kasir)
    return lunas, batal


def n(db, q):
    return int(db.sql(q)[0][0])


def test_bukan_pemilik_ditolak(db, toko):
    siapkan(db, toko)
    for siapa in (toko.kasir, {"role": "anon"}):
        for q in ("select pos_uji_hitung()", "select pos_uji_hapus(2)"):
            with pytest.raises(SqlError, match="Khusus pemilik|permission denied"):
                db.sql(q, sebagai=siapa)
    assert n(db, "select count(*) from pos_notas where status = 'uji'") == 2


def test_hapus_hanya_uji(db, toko):
    lunas, batal = siapkan(db, toko)
    assert int(db.sql("select pos_uji_hitung()", sebagai=toko.pemilik)[0][0]) == 2
    assert int(db.sql("select pos_uji_hitung(current_date + 2, null)", sebagai=toko.pemilik)[0][0]) == 0
    assert int(db.sql("select pos_uji_hapus(2)", sebagai=toko.pemilik)[0][0]) == 2
    assert db.sql("select status from pos_notas order by status") == [("batal",), ("lunas",)]
    assert n(db, f"select count(*) from pos_nota_lines where nota_id not in ('{lunas['id']}', '{batal['id']}')") == 0
    assert n(db, "select count(*) from pos_nota_lines") == 2
    assert n(db, "select count(*) from pos_order_states") == 0
    assert n(db, "select count(*) from kk_receipts") == 2
    a = db.sql("select by_user, new->>'count' from pos_audit where action = 'hapus_uji'")
    assert a == [(toko.pemilik["sub"], "2")]
    # nota terkunci tetap berlaku di luar fungsi ini
    with pytest.raises(SqlError, match="Nota terkunci"):
        db.sql(f"delete from pos_notas where id = '{lunas['id']}'")
    with pytest.raises(SqlError, match="Hitung nota uji dulu"):
        db.sql("select pos_uji_hapus(0)", sebagai=toko.pemilik)


def test_jumlah_beda_tidak_menghapus(db, toko):
    siapkan(db, toko)
    with pytest.raises(SqlError, match="Hitung ulang"):
        db.sql("select pos_uji_hapus(1)", sebagai=toko.pemilik)
    assert n(db, "select count(*) from pos_notas where status = 'uji'") == 2
    assert n(db, "select count(*) from pos_nota_lines") == 4
    assert n(db, "select count(*) from pos_order_states") == 1
    assert n(db, "select count(*) from pos_audit where action = 'hapus_uji'") == 0


def test_batal_lalu_jalankan_ulang(db, toko):
    siapkan(db, toko)
    Db._psql(db.nama, (AKAR / "kasir" / "batal-tahap30.sql").read_text())
    with pytest.raises(SqlError, match="pos_uji_hapus"):
        db.sql("select pos_uji_hapus(2)", sebagai=toko.pemilik)
    with pytest.raises(SqlError, match="Nota terkunci"):
        db.sql("delete from pos_notas where status = 'uji'")
    Db._psql(db.nama, (AKAR / "kasir" / "setup.sql").read_text())
    assert int(db.sql("select pos_uji_hapus(2)", sebagai=toko.pemilik)[0][0]) == 2
