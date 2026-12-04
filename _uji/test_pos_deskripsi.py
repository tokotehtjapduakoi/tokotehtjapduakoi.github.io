"""Tahap 17: deskripsi kecil di bawah nama menu (menu online + Kasir > Atur)."""
import json
from pathlib import Path

import pytest

from db import SqlError
from test_pos_checkout import Toko

AKAR = Path(__file__).resolve().parent.parent
ANON = {"role": "anon"}


def menu(db):
    return {i["name"]: i for i in json.loads(db.sql("select pos_public_order_menu()", sebagai=ANON)[0][0])}


def test_deskripsi_simpan_tampil_hapus(db):
    t = Toko(db)
    item = int(db.sql(f"select item_id from pos_variants where id = {t.vid}")[0][0])
    simpan = lambda p: db.sql(f"select pos_item_save('{json.dumps(p)}')", sebagai=t.pemilik)
    assert menu(db)["Teh Tarik"]["description"] is None
    simpan({"id": item, "description": "  Teh susu kental, dikocok berbusa "})
    assert menu(db)["Teh Tarik"]["description"] == "Teh susu kental, dikocok berbusa"
    pub = json.loads(db.sql("select pos_public_menu()", sebagai=ANON)[0][0])
    assert pub["items"][0]["description"] == "Teh susu kental, dikocok berbusa"
    allc = json.loads(db.sql("select pos_catalog_all()", sebagai=t.pemilik)[0][0])
    assert allc["items"][0]["description"] == "Teh susu kental, dikocok berbusa"
    # ubah kolom lain tidak menghapus deskripsi
    simpan({"id": item, "has_options": True})
    assert menu(db)["Teh Tarik"]["description"] == "Teh susu kental, dikocok berbusa"
    with pytest.raises(SqlError, match="maksimal 120"):
        simpan({"id": item, "description": "x" * 121})
    simpan({"id": item, "description": ""})
    assert menu(db)["Teh Tarik"]["description"] is None
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql(f"select pos_item_save('{json.dumps({'id': item, 'description': 'a'})}')", sebagai=t.kasir)


def test_isi_awal_hanya_yang_kosong_dan_aman_diulang(db):
    db.sql("insert into pos_items(name) values ('TEH TARIK TJAP DUA KOI'), ('MILO TEH TARIK'), ('Houjicha Teh Tarik'), ('MATCHA TEH TARIK')")
    db.sql("update pos_items set description = 'Punya pemilik' where name = 'MATCHA TEH TARIK'")
    db.sql((AKAR / "kasir" / "tahap17-deskripsi.sql").read_text(encoding="utf-8"))
    d = dict(db.sql("select name, description from pos_items where name in ('TEH TARIK TJAP DUA KOI', 'MILO TEH TARIK', 'Houjicha Teh Tarik', 'MATCHA TEH TARIK')"))
    assert d == {"TEH TARIK TJAP DUA KOI": "Teh susu / milk tea kental ala kopitiam, dikocok berbusa",
                 "MILO TEH TARIK": "Teh tarik dengan bubuk Milo", "MATCHA TEH TARIK": "Punya pemilik",
                 "Houjicha Teh Tarik": "Teh tarik dengan houjicha murni"}
