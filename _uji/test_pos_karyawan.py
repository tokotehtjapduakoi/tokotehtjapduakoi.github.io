"""Karyawan: absen selfie, jam kerja, upah per jam, kasbon, jadwal, rekap gaji (pemilik)."""
import json

import pytest

from db import SqlError
from test_pos_shift import Laci, ditolak


@pytest.fixture
def laci(db):
    return Laci(db)


def j(db, q, siapa):
    return json.loads(db.sql(q, sebagai=siapa)[0][0])


def absen(db, laci, kasir, kind, lat="null"):
    f = laci.foto(kasir, f"absen-{laci.n + 1}")
    return j(db, f"select pos_attend('{kind}', '{f}', {lat}, null, 'dev1')", kasir)


def test_absen_dan_gaji(db, laci):
    absen(db, laci, laci.a, "masuk", "-0.5")
    ditolak(db, f"select pos_attend('masuk', '{laci.foto(laci.a, 'x1')}', null, null, 'dev1')", "absen pulang dulu", laci.a)
    absen(db, laci, laci.a, "pulang")
    db.sql("update pos_attendance set at = at - interval '8 hours' where kind = 'masuk'")  # kerja 8 jam
    ditolak(db, f"select pos_attend('pulang', '{laci.foto(laci.a, 'x2')}', null, null, 'dev1')", "Belum absen masuk", laci.a)
    db.sql(f"select pos_pay_rate_save('{laci.a['sub']}', 10000)", sebagai=laci.pemilik)
    kid = int(db.sql(f"select pos_kasbon_add('{laci.a['sub']}', 25000, 'Pinjam bensin')", sebagai=laci.pemilik)[0][0])
    hari = db.sql("select (now() at time zone 'Asia/Makassar')::date")[0][0]
    db.sql(f"select pos_schedule_save('{hari}', '{laci.a['sub']}', '16:00', '23:00', '')", sebagai=laci.pemilik)
    me = j(db, "select pos_my_work()", laci.a)
    assert me["last"]["kind"] == "pulang" and "kasbon" not in me and len(me["schedule"]) == 1  # kasbon tidak ditampilkan lagi
    awal = db.sql("select ((now() at time zone 'Asia/Makassar')::date - 1)")[0][0]
    p = j(db, f"select pos_payroll('{awal}', '{hari}')", laci.pemilik)
    a = next(s for s in p["staff"] if s["name"] == "a@x.id")
    # Tahap 19: yang dibayar = jam absen di dalam jadwal; sisanya menunggu persetujuan lembur
    assert float(a["worked_hours"]) == pytest.approx(8, abs=0.05) and a["hourly"] == 10000 and "kasbon" not in a
    assert a["gross"] == pytest.approx(float(a["hours"]) * 10000, abs=600) and float(a["hours"]) <= 7.05
    db.sql(f"select pos_kasbon_settle({kid})", sebagai=laci.pemilik)
    ditolak(db, f"select pos_kasbon_settle({kid})", "sudah lunas", laci.pemilik)


def test_hak_dan_validasi(db, laci):
    ditolak(db, "select pos_attend('masuk', null, null, null, 'dev1')", "selfie wajib", laci.a)
    ditolak(db, f"select pos_attend('masuk', '{laci.foto(laci.a, 'y')}', 100, 0, 'dev1')", "Lokasi tidak valid", laci.a)
    for q in (f"select pos_pay_rate_save('{laci.a['sub']}', 1)", f"select pos_kasbon_add('{laci.a['sub']}', 1, 'abc')",
              "select pos_payroll(current_date, current_date)"):
        ditolak(db, q, "Khusus pemilik", laci.a)
    ditolak(db, "select pos_payroll(current_date - 100, current_date)", "62 hari", laci.pemilik)
    for t in ("pos_attendance", "pos_pay_rates", "pos_kasbon", "pos_schedule"):
        with pytest.raises(SqlError, match="permission denied"):
            db.sql(f"select * from {t}", sebagai=laci.a)
