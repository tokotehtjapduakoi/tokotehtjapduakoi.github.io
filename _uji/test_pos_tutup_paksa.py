"""Tutup paksa shift oleh pemilik (kasir lupa tutup shift / keluar)."""
import json

import pytest

from test_pos_shift import Laci, ditolak


@pytest.fixture
def laci(db):
    return Laci(db)


def me(db, siapa):
    return json.loads(db.sql("select pos_me('dev1')", sebagai=siapa)[0][0])


def paksa(db, siapa, shift, alasan="Kasir lupa tutup shift"):
    return json.loads(db.sql(f"select pos_shift_force_close({shift}, $a${alasan}$a$)", sebagai=siapa)[0][0])


def laporan(db, siapa):
    return json.loads(db.sql("select pos_report()", sebagai=siapa)[0][0])


def test_pemilik_tutup_paksa(db, laci):
    s = laci.buka(laci.a, 100000)
    laci.jual(laci.a, s["id"], 15000)
    r = paksa(db, laci.pemilik, s["id"])
    assert r == {"shift_id": s["id"], "expected": 115000, "cashier": "a@x.id"}
    assert db.sql("select closed_at is not null, handover, cash_counted, forced_reason, forced_ack_at from pos_shifts") == [
        ("t", "t", None, "Kasir lupa tutup shift", None)]
    assert db.sql("select action from pos_audit where tbl='pos_shifts'") == [("tutup_paksa",)]
    m = me(db, laci.a)
    assert m["shift"] is None
    assert m["forced_close"]["shift_id"] == s["id"] and m["forced_close"]["reason"] == "Kasir lupa tutup shift"
    assert m["handover_waiting"]["forced"] is True and m["handover_waiting"]["is_mine"] is True
    assert me(db, laci.b)["forced_close"] is None  # hanya kasir pemilik shift itu yang dikeluarkan
    st = json.loads(db.sql("select pos_cash_status()", sebagai=laci.pemilik)[0][0])
    assert st["target"] is None and st["forced_waiting"] is True
    # kasir tidak bisa jual atau buka shift baru sebelum laci dihitung
    ditolak(db, "select pos_shift_open('dev1', 0)", "serah terima kas yang menunggu", laci.b)
    ditolak(db, "select pos_shift_close(0, 'x', true)", "Tidak ada shift terbuka", laci.a)


def test_hanya_pemilik_dan_validasi(db, laci):
    s = laci.buka(laci.a, 0)
    ditolak(db, f"select pos_shift_force_close({s['id']}, 'lupa')", "Khusus pemilik", laci.b)
    ditolak(db, f"select pos_shift_force_close({s['id']}, 'lupa')", "Khusus pemilik",
            {**laci.pemilik, "aal": "aal1"})
    ditolak(db, f"select pos_shift_force_close({s['id']}, ' x ')", "minimal 3 huruf", laci.pemilik)
    ditolak(db, "select pos_shift_force_close(999, 'lupa')", "Shift tidak ada", laci.pemilik)
    paksa(db, laci.pemilik, s["id"])
    ditolak(db, f"select pos_shift_force_close({s['id']}, 'lupa')", "sudah ditutup", laci.pemilik)
    laci.terima(laci.b, 0)
    laci.tutup(laci.b, 0, True)
    ditolak(db, "select pos_shift_force_close(2, 'lupa')", "sudah ditutup", laci.pemilik)


def test_kasir_sama_boleh_hitung_laci_paksa(db, laci):
    s = laci.buka(laci.a, 100000)
    laci.jual(laci.a, s["id"], 15000)
    paksa(db, laci.pemilik, s["id"])
    r = laci.terima(laci.a, 110000)  # seharusnya 115.000
    assert r["forced"] is True and r["selisih"] == -5000 and r["shift"]["cash_start"] == 110000
    # serah terima biasa tetap harus diterima kasir lain
    laci.tutup(laci.a, 110000, True)
    ditolak(db, "select pos_shift_receive('dev1', 110000)", "diterima kasir lain", laci.a)


def test_ack_menghapus_pemberitahuan(db, laci):
    s = laci.buka(laci.a, 0)
    paksa(db, laci.pemilik, s["id"])
    db.sql(f"select pos_shift_forced_ack({s['id']})", sebagai=laci.b)  # kasir lain: tidak berpengaruh
    assert me(db, laci.a)["forced_close"] is not None
    db.sql(f"select pos_shift_forced_ack({s['id']})", sebagai=laci.a)
    assert me(db, laci.a)["forced_close"] is None
    assert db.sql("select forced_ack_at is not null from pos_shifts") == [("t",)]


def test_laporan_tandai_tutup_paksa(db, laci):
    s = laci.buka(laci.a, 100000)
    laci.jual(laci.a, s["id"], 15000)
    paksa(db, laci.pemilik, s["id"], "Ocha lupa logout")
    x = laporan(db, laci.pemilik)["shifts"][0]
    assert x["forced"] is True and x["forced_reason"] == "Ocha lupa logout" and x["forced_by"] == "pemilik@x.id"
    assert x["counted"] is None and x["selisih"] is None  # belum dihitung
    laci.terima(laci.b, 120000)
    lap = laporan(db, laci.pemilik)
    x = lap["shifts"][0]
    assert x["received_count"] == 120000 and x["selisih"] == 5000 and x["selisih_terima"] is None
    assert lap["shifts"][1]["forced"] is False and lap["shifts"][1]["start_mismatch"] is False
