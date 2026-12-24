"""Banyak cabang C2: shift/laci dan nomor nota per cabang (kasir/cabang-c2.sql)."""
import json
import uuid

import pytest

from db import SqlError
from test_pos_checkout import Toko


@pytest.fixture
def toko(db):
    return Toko(db)


def no_nota(db, toko, kasir, device, kode):
    p = toko.payload(kasir=kasir, device=device, code=kode)
    p["client_at"] = db.sql("select now()")[0][0]
    return json.loads(db.sql(f"select pos_checkout($j${json.dumps(p)}$j$::jsonb)", sebagai=kasir)[0][0])["no"]


def cabang_kedua(db, toko):
    """Cabang B aktif, HP dev2 di cabang B, kasir2 boleh di semua cabang."""
    cid = int(db.sql("select pos_cabang_save('{\"nama\":\"Tepian\",\"kode\":\"B\"}')", sebagai=toko.pemilik)[0][0])
    db.sql(f"select pos_cabang_save('{{\"id\":{cid},\"nama\":\"Tepian\",\"kode\":\"B\",\"aktif\":true}}')", sebagai=toko.pemilik)
    k2 = db.user("kasir2@x.id", peran="kasir")
    db.sql("select pos_device_request('dev2','HP Tepian')", sebagai=k2)
    db.sql("select pos_device_decide('dev2', true)", sebagai=toko.pemilik)
    db.sql(f"select pos_device_cabang_set('dev2', {cid})", sebagai=toko.pemilik)
    for k in (toko.kasir, k2):
        db.sql(f"select pos_staff_cabang_set('{k['sub']}', '{{}}'::int[], true)", sebagai=toko.pemilik)
    return cid, k2


def test_satu_cabang_tidak_berubah(db, toko):
    no = no_nota(db, toko, toko.kasir, "dev1", "ABCDE23456")
    assert no.startswith("K") and no.endswith("-001")
    assert db.sql("select distinct cabang_id from pos_shifts") == [("1",)]
    assert db.sql("select distinct cabang_id from pos_notas") == [("1",)]


def test_dua_cabang_laci_sendiri_nomor_sendiri(db, toko):
    cid, k2 = cabang_kedua(db, toko)
    db.sql("select pos_shift_open('dev2', 0)", sebagai=k2)  # cabang 1 sudah buka: cabang B tetap boleh
    assert db.sql(f"select cabang_id from pos_shifts where cashier = '{k2['sub']}' and closed_at is null") == [(str(cid),)]
    a1 = no_nota(db, toko, toko.kasir, "dev1", "ABCDE23456")
    b1 = no_nota(db, toko, k2, "dev2", "ABCDE23457")
    a2 = no_nota(db, toko, toko.kasir, "dev1", "ABCDE23458")
    assert a1.startswith("K") and a1.endswith("-001") and a2.endswith("-002")
    assert b1.startswith("B") and b1.endswith("-001")
    assert db.sql(f"select cabang_id from pos_notas where no = '{b1}'") == [(str(cid),)]


def test_cabang_sama_tetap_satu_laci(db, toko):
    cid, k2 = cabang_kedua(db, toko)
    db.sql("select pos_device_request('dev3','HP Caravan 2')", sebagai=k2)
    db.sql("select pos_device_decide('dev3', true)", sebagai=toko.pemilik)
    with pytest.raises(SqlError, match="Masih ada shift terbuka"):
        db.sql("select pos_shift_open('dev3', 0)", sebagai=k2)  # dev3 di cabang 1, laci cabang 1 sudah terbuka


def test_kru_tanpa_cabang_ditolak_di_cabang_lain(db, toko):
    cid, k2 = cabang_kedua(db, toko)
    k3 = db.user("kasir3@x.id", peran="kasir")
    with pytest.raises(SqlError, match="belum terdaftar di cabang ini"):
        db.sql("select pos_shift_open('dev2', 0)", sebagai=k3)


def test_serah_terima_hanya_di_cabang_sendiri(db, toko):
    cid, k2 = cabang_kedua(db, toko)
    nama = f"{toko.kasir['sub']}/tutup-{uuid.uuid4()}.jpg"
    toko.foto(toko.kasir, nama)
    db.sql(f"select pos_shift_close(0, $f${nama}$f$, true)", sebagai=toko.kasir)  # laci cabang 1 diserahkan
    with pytest.raises(SqlError, match="Tidak ada serah terima"):
        db.sql("select pos_shift_receive('dev2', 0)", sebagai=k2)  # HP cabang B tidak bisa menerima laci cabang 1
    me = json.loads(db.sql("select pos_me('dev2')", sebagai=k2)[0][0])
    assert me.get("handover_waiting") is None


def test_pola_nota_kolam_mengenal_semua_cabang(db, toko):
    cabang_kedua(db, toko)
    assert db.sql("select 'B261224-001' ~ pos__pola_nota(), 'K261224-001' ~ pos__pola_nota(), 'X261224-001' ~ pos__pola_nota()") \
        == [("t", "t", "f")]


def test_fungsi_dalam_tertutup(db, toko):
    for f in ("pos__cabang_hp('dev1')", "pos__pola_nota()", "pos__awalan_nota(1)", "pos__cabang_shift(1)"):
        with pytest.raises(SqlError):
            db.sql(f"select {f}", sebagai=toko.kasir)


def test_batal_c2_bekerja(db, toko):
    from pathlib import Path
    db.sql(Path(__file__).resolve().parent.parent.joinpath("kasir", "batal-cabang-c2.sql").read_text(encoding="utf-8"))
    no = no_nota(db, toko, toko.kasir, "dev1", "ABCDE23459")
    assert no.startswith("K") and no.endswith("-001")
    assert db.sql("select count(*) from information_schema.columns where table_name='pos_notas' and column_name='cabang_id'") == [("0",)]
