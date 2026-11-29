"""Pengeluaran kecil kasir dari laci: foto wajib, langsung mengurangi uang seharusnya, pemilik setujui/tolak."""
import json

import pytest

from db import SqlError
from test_pos_shift import Laci, ditolak


@pytest.fixture
def laci(db):
    return Laci(db)


def keluar(db, laci, kasir, jumlah, alasan="Es batu", foto="baru"):
    if foto == "baru":
        foto = laci.foto(kasir, f"keluar-{laci.n + 1}")
    return json.loads(db.sql(f"select pos_cash_expense({jumlah}, $r${alasan}$r$, $f${foto}$f$)", sebagai=kasir)[0][0])


def putus(db, laci, mid, setuju):
    return json.loads(db.sql(f"select pos_cash_expense_decide({mid}, {str(setuju).lower()})", sebagai=laci.pemilik)[0][0])


def test_pengeluaran_disetujui(db, laci):
    s = laci.buka(laci.a, 100000)
    r = keluar(db, laci, laci.a, 20000)
    assert r["status"] == "menunggu"
    assert db.sql(f"select pos_shift_expected({s['id']})") == [("80000",)]  # uang sudah keluar
    me = json.loads(db.sql("select pos_me('dev1')", sebagai=laci.a)[0][0])
    assert [(e["amount"], e["status"]) for e in me["my_expenses"]] == [(20000, "menunggu")]
    tunggu = json.loads(db.sql("select pos_cash_expense_pending()", sebagai=laci.pemilik)[0][0])
    assert [(e["amount"], e["reason"], e["cashier"]) for e in tunggu] == [(20000, "Es batu", "a@x.id")]
    assert putus(db, laci, r["id"], True)["status"] == "ok"
    assert json.loads(db.sql("select pos_cash_expense_pending()", sebagai=laci.pemilik)[0][0]) == []
    laci.tutup(laci.a, 80000, True)
    lap = json.loads(db.sql("select pos_report()", sebagai=laci.pemilik)[0][0])
    assert lap["shifts"][0]["selisih"] == 0 and lap["shifts"][0]["ambil"] == 20000
    with pytest.raises(SqlError, match="sudah diputuskan"):
        putus(db, laci, r["id"], False)


def test_pengeluaran_ditolak_jadi_selisih(db, laci):
    s = laci.buka(laci.a, 100000)
    r = keluar(db, laci, laci.a, 30000, "Beli rokok")
    putus(db, laci, r["id"], False)
    assert db.sql(f"select pos_shift_expected({s['id']})") == [("100000",)]  # tidak diakui
    laci.tutup(laci.a, 70000, True)
    lap = json.loads(db.sql("select pos_report()", sebagai=laci.pemilik)[0][0])
    assert lap["shifts"][0]["selisih"] == -30000 and lap["shifts"][0]["ambil"] == 0
    assert db.sql("select action from pos_audit where tbl = 'pos_cash_moves' order by id") == [
        ("pengeluaran",), ("pengeluaran_tolak",)]


def test_validasi(db, laci):
    ditolak(db, "select pos_cash_expense(1000, 'Es batu', 'x')", "Foto bukti tidak ditemukan", laci.a)
    f = laci.foto(laci.a, "k1")
    ditolak(db, f"select pos_cash_expense(1000, 'Es batu', '{f}')", "Buka shift dulu", laci.a)
    laci.buka(laci.a, 50000)
    ditolak(db, f"select pos_cash_expense(0, 'Es batu', '{f}')", "Jumlah uang tidak valid", laci.a)
    ditolak(db, f"select pos_cash_expense(200001, 'Es batu', '{f}')", "maksimal Rp200.000", laci.a)
    ditolak(db, f"select pos_cash_expense(1000, 'Es', '{f}')", "minimal 3 huruf", laci.a)
    ditolak(db, f"select pos_cash_expense(60000, 'Es batu', '{f}')", "tidak cukup", laci.a)
    ditolak(db, "select pos_cash_expense(1000, 'Es batu', null)", "Foto nota/barang wajib", laci.a)
    keluar(db, laci, laci.a, 1000, foto=f)
    ditolak(db, f"select pos_cash_expense(1000, 'Es batu', '{f}')", "sudah dipakai", laci.a)
    ditolak(db, "select pos_cash_expense_pending()", "Khusus pemilik", laci.a)
    ditolak(db, "select pos_cash_expense_decide(1, true)", "Khusus pemilik", laci.a)
    ditolak(db, "select pos_cash_expense_decide(999, true)", "tidak ada", laci.pemilik)
