"""kolam/sakelar-semua.sql: satu daftar nyala/mati untuk pemilik. Hanya membaca, dan kuncinya sama dengan daftar di layar."""
import json
import re

import pytest

from db import AKAR
from test_pos_shift import Laci, ditolak

BOOTH = ["gif.sql", "terang.sql", "ultah.sql"]  # dipasang terpisah di database asli


@pytest.fixture
def laci(db):
    return Laci(db)


def baca(db, siapa):
    return json.loads(db.sql("select kk_sakelar_semua()", sebagai=siapa)[0][0])


def test_hanya_pemilik_dua_langkah(db, laci):
    for siapa in (laci.a, {**laci.pemilik, "aal": "aal1"}):
        ditolak(db, "select kk_sakelar_semua()", "Khusus pemilik", siapa)
    ditolak(db, "select kk_sakelar_semua()", "permission denied", {"role": "anon"})


def test_keadaan_mengikuti_pengaturan(db, laci):
    d = baca(db, laci.pemilik)
    assert (d["toko_buka"], d["booth_buka"], d["lap_tutup"], d["kontrol"]) == (True, True, False, True)
    db.sql("update booth_settings set maintenance = true; update pos_settings set closed_until = pos__hari(now()), wa_auto = true; "
           "update kk_program set value = 1 where key = 'kritik_aktif'")
    d = baca(db, laci.pemilik)
    assert (d["toko_buka"], d["booth_buka"], d["nota_wa"], d["kritik_aktif"]) == (False, False, True, True)


def test_semua_baris_di_layar_punya_keadaan(db, laci):
    """Baris tanpa keadaan akan tampil "belum terbaca": jangan sampai ada kunci yang salah tulis."""
    js = (AKAR / "kolam" / "admin" / "sakelar.js").read_text(encoding="utf-8")
    kunci = re.findall(r'^\s*\["([a-z_]+)",', js, re.M)
    assert baca(db, laci.pemilik)["booth_ultah"] is None  # fitur belum dipasang: halaman tetap terbuka
    for f in BOOTH:
        db._psql(db.nama, (AKAR / "booth" / f).read_text(encoding="utf-8"))
    d = baca(db, laci.pemilik)
    assert len(kunci) > 25 and [k for k in kunci if not isinstance(d.get(k), (bool, int))] == []
