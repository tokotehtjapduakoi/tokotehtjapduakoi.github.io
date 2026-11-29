"""Backup: semua tabel pos_* dan kk_* sebagai JSON, hanya pemilik (aal2) atau kunci service; tercatat untuk pengingat."""
import json

import pytest

from db import SqlError
from test_pos_checkout import Toko

LAYANAN = {"role": "service_role"}


@pytest.fixture
def toko(db):
    return Toko(db)


def test_backup_isi_dan_tercatat(db, toko):
    toko.checkout(toko.payload())
    lap = json.loads(db.sql("select pos_report()", sebagai=toko.pemilik)[0][0])
    assert lap["last_backup_at"] is None
    b = json.loads(db.sql("select pos_backup()", sebagai=toko.pemilik)[0][0])
    assert {"pos_notas", "pos_nota_lines", "pos_shifts", "kk_receipts", "kk_staff"} <= set(b["tables"])
    assert len(b["tables"]["pos_notas"]) == 1 and b["rows"] > 0
    lap = json.loads(db.sql("select pos_report()", sebagai=toko.pemilik)[0][0])
    assert lap["last_backup_at"] is not None
    # kunci service (GitHub Actions) juga boleh
    assert json.loads(db.sql("select pos_backup()", sebagai=LAYANAN)[0][0])["rows"] > 0


def test_backup_hanya_pemilik(db, toko):
    for siapa in (toko.kasir, {**toko.pemilik, "aal": "aal1"}):
        with pytest.raises(SqlError, match="Khusus pemilik"):
            db.sql("select pos_backup()", sebagai=siapa)
