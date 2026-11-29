"""Foto bukti > 90 hari: pemilik (aal2) bisa melihat dan menghapusnya; foto baru dan kasir tidak bisa."""
import json

import pytest

from db import SqlError
from test_pos_checkout import Toko


@pytest.fixture
def toko(db):
    return Toko(db)


def test_foto_lama(db, toko):
    lama = toko.foto(toko.kasir, f"{toko.kasir['sub']}/lama.jpg")
    baru = toko.foto(toko.kasir, f"{toko.kasir['sub']}/baru.jpg")
    db.sql(f"update storage.objects set created_at = now() - interval '100 days', metadata = '{{\"size\": 1048576}}' "
           f"where name = '{lama}'")
    r = json.loads(db.sql("select pos_old_photos()", sebagai=toko.pemilik)[0][0])
    assert r == {"count": 1, "mb": 1.0, "paths": [lama]}
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql("select pos_old_photos()", sebagai=toko.kasir)
    # kebijakan hapus: kasir tidak bisa, pemilik hanya foto lama
    db.sql("delete from storage.objects where bucket_id = 'bukti'", sebagai=toko.kasir)
    assert db.sql("select count(*) from storage.objects") == [("2",)]
    db.sql("delete from storage.objects where bucket_id = 'bukti'", sebagai=toko.pemilik)
    assert db.sql("select name from storage.objects") == [(baru,)]
