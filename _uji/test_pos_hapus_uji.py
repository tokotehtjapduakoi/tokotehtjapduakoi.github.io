"""Tahap 30: pemilik menghapus nota uji dua langkah (hitung, lalu hapus dengan jumlah yang sama). Nota asli tidak tersentuh."""
import json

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


def j(db, q, siapa):
    return json.loads(db.sql(q, sebagai=siapa)[0][0])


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
    assert j(db, "select pos_uji_hitung()", toko.pemilik)["notas"] == 2
    assert j(db, "select pos_uji_hitung(current_date + 2, null)", toko.pemilik)["notas"] == 0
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


def test_buka_toko_di_hp_mode_uji_jadi_latihan(db, toko):
    """Tutup toko asli Rp100.000 -> shift di HP mode uji (modal 0) otomatis latihan -> shift asli berikutnya
    dengan modal Rp100.000 tidak diperingatkan modal awal beda."""
    db.sql("update pos_shifts set closed_at = now(), handover = false, cash_counted = 100000 where closed_at is null")
    db.sql("select pos_test_mode('dev1', 120)", sebagai=toko.pemilik)
    db.sql("select pos_shift_open('dev1', 0)", sebagai=toko.kasir)
    assert db.sql("select practice from pos_shifts where closed_at is null") == [("t",)]
    db.sql("update pos_shifts set closed_at = now(), handover = false, cash_counted = 5000 where closed_at is null")
    db.sql("select pos_test_mode('dev1', 0)", sebagai=toko.pemilik)
    db.sql("select pos_shift_open('dev1', 100000)", sebagai=toko.kasir)
    assert db.sql("select practice from pos_shifts where closed_at is null") == [("f",)]
    sh = j(db, "select pos_report()", toko.pemilik)["shifts"]
    assert [(s["practice"], s["start_mismatch"]) for s in sh[-2:]] == [(True, False), (False, False)]
    assert j(db, "select pos_uji_hitung()", toko.pemilik)["shift_latihan"] == 1


def test_absen_di_hp_mode_uji_tidak_masuk_jam_kerja(db, toko):
    u = toko.kasir["sub"]
    # pasangan asli 1 jam (sebelum mode uji) + pasangan latihan 1 jam di HP mode uji
    db.sql(f"insert into pos_attendance(user_id, kind, at, photo_path, device) values "
           f"('{u}', 'masuk', now() - interval '1 day', 'a1', 'dev1'), "
           f"('{u}', 'pulang', now() - interval '23 hours', 'a2', 'dev1')")
    db.sql("select pos_test_mode('dev1', 120)", sebagai=toko.pemilik)
    db.sql(f"insert into pos_attendance(user_id, kind, at, photo_path, device) values "
           f"('{u}', 'masuk', now() + interval '1 minute', 'a3', 'dev1'), "
           f"('{u}', 'pulang', now() + interval '61 minutes', 'a4', 'dev1')")
    assert db.sql("select photo_path from pos_attendance where practice order by photo_path") == [("a3",), ("a4",)]
    assert db.sql(f"select pos__work_hours('{u}', now() - interval '2 days', now() + interval '1 day')") == [("1.00",)]
    assert db.sql(f"select sum(worked_min) from pos__workdays('{u}', current_date - 2, current_date + 1)") == [("60",)]
