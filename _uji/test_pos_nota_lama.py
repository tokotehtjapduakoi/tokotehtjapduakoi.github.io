"""kasir/nota-lama.sql: kru mencari satu nota lama lewat nomor. Hanya saat shift terbuka, cabangnya sendiri, dibatasi per jam, tercatat."""
import json

import pytest

from db import AKAR, Db, SqlError
from test_pos_checkout import Toko


@pytest.fixture
def toko(db):
    return Toko(db)


def j(db, q, siapa):
    r = db.sql(f"select {q}", sebagai=siapa)
    return json.loads(r[0][0]) if r and r[0][0] else None


def cari(db, no, siapa):
    return j(db, f"pos_nota_lama_cari('{no}')", siapa)


def tolak(db, q, pesan, siapa):
    with pytest.raises(SqlError, match=pesan):
        db.sql(f"select {q}", sebagai=siapa)


def nota_lama(db, toko, hari=1):
    """Nota dari shift yang sudah ditutup, dibuat `hari` hari lalu."""
    n = toko.checkout(toko.payload())
    db.sql("alter table pos_notas disable trigger user;"
           f"update pos_notas set client_at = now() - interval '{hari} days', received_at = now() - interval '{hari} days' where id = '{n['id']}';"
           "alter table pos_notas enable trigger user")
    toko.buka_shift(toko.kasir)
    return n


def test_ketemu_isi_nota_tanpa_data_rahasia(db, toko):
    n = nota_lama(db, toko)
    r = cari(db, " " + n["no"].lower() + " ", toko.kasir)
    assert r["id"] == n["id"] and r["no"] == n["no"] and r["total"] == 30000 and r["status"] == "lunas" and r["lines"][0]["qty"] == 2
    assert set(r) == {"id", "no", "client_at", "total", "method", "status", "offline", "kasir", "lines"}   # tanpa foto, nomor HP, voucher


def test_siapa_boleh(db, toko):
    n = nota_lama(db, toko)
    lain, luar = db.user("lain@x.id", peran="kasir"), db.user("luar@x.id")
    tolak(db, f"pos_nota_lama_cari('{n['no']}')", "Buka toko dulu", lain)
    tolak(db, f"pos_nota_lama_cari('{n['no']}')", "Khusus kasir", luar)
    tolak(db, "pos_nota_lama_data()", "Khusus kasir", luar)
    for f in (f"pos_nota_lama_cari('{n['no']}')", "pos_nota_lama_data()", "pos_nota_lama_atur()", "pos_nota_lama_kembalikan()"):
        tolak(db, f, "permission denied", {"role": "anon"})
    for f in ("pos_nota_lama_atur(false)", "pos_nota_lama_kembalikan()"):
        tolak(db, f, "Khusus pemilik", toko.kasir)
        tolak(db, f, "Khusus pemilik", {**toko.pemilik, "aal": "aal1"})
    for t in ("pos_nota_lama_setelan", "pos_nota_lama_catatan"):
        with pytest.raises(SqlError, match="permission denied"):
            db.sql(f"select * from {t}", sebagai=toko.kasir)
    toko.buka_shift(lain)
    assert cari(db, n["no"], lain)["id"] == n["id"]                     # kru lain yang sedang jaga boleh
    assert cari(db, n["no"], toko.pemilik)["id"] == n["id"]             # pemilik tanpa shift


def test_jawaban_sama_untuk_yang_tidak_boleh(db, toko):
    n = nota_lama(db, toko, hari=9)
    assert cari(db, n["no"], toko.kasir) is None                        # lewat 7 hari
    for salah in ("K990101-001", "%", "K______-___", "", "x" * 500):
        assert cari(db, salah, toko.kasir) is None
    db.sql("select pos_nota_lama_atur(p_hari => 10)", sebagai=toko.pemilik)
    assert cari(db, n["no"], toko.kasir)["id"] == n["id"]


def test_cabang_lain_tidak_ketemu(db, toko):
    n = nota_lama(db, toko)
    db.sql("insert into pos_cabang(id, kode, nama) values (77, 'ZZ', 'Uji') on conflict do nothing")
    db.sql(f"update pos_shifts set cabang_id = 77 where id = (select shift_id from pos_notas where id = '{n['id']}')")
    assert cari(db, n["no"], toko.kasir) is None


def test_tanpa_kode_cabang_memakai_cabang_shift(db, toko):
    n = nota_lama(db, toko)
    assert cari(db, n["no"][1:], toko.kasir)["id"] == n["id"]           # "261230-014" -> K261230-014
    assert cari(db, n["no"][1:], toko.pemilik)["id"] == n["id"]


def test_hari_dihitung_sampai_awal_harinya(db, toko):
    """Pilihan "7 hari lalu" di layar harus mencakup seluruh hari itu, bukan hanya jam sesudah sekarang."""
    n = nota_lama(db, toko)
    batas = "((now() at time zone 'Asia/Makassar')::date - 7)::timestamp at time zone 'Asia/Makassar'"
    for geser, ada in (("interval '1 minute'", True), ("interval '-1 minute'", False)):
        db.sql(f"alter table pos_notas disable trigger user; update pos_notas set client_at = {batas} + {geser} where id = '{n['id']}'; alter table pos_notas enable trigger user")
        assert (cari(db, n["no"], toko.kasir) is not None) is ada


def test_batas_per_jam_termasuk_yang_tidak_ketemu(db, toko):
    n = nota_lama(db, toko)
    for i in range(20):
        cari(db, f"K990101-{i:03d}", toko.kasir)
    tolak(db, f"pos_nota_lama_cari('{n['no']}')", "Terlalu banyak", toko.kasir)
    db.sql("update pos_nota_lama_catatan set at = now() - interval '61 minutes'")
    assert cari(db, n["no"], toko.kasir)["id"] == n["id"]


def test_sakelar_catatan_dan_kembalikan(db, toko):
    n = nota_lama(db, toko)
    assert j(db, "pos_nota_lama_data()", toko.kasir) == {"cari": True, "layar": True, "hari": 7}
    cari(db, n["no"], toko.kasir)
    r = j(db, "pos_nota_lama_atur(p_cari => false, p_layar => false, p_hari => 3)", toko.pemilik)
    assert (r["cari"], r["layar"], r["hari"]) == (False, False, 3) and r["dicari"][0]["no"] == n["no"] and r["dicari"][0]["ketemu"] is True
    tolak(db, f"pos_nota_lama_cari('{n['no']}')", "dimatikan", toko.kasir)
    assert j(db, "pos_nota_lama_data()", toko.kasir) == {"cari": False, "layar": False, "hari": 3}
    r = j(db, "pos_nota_lama_kembalikan()", toko.pemilik)
    assert (r["cari"], r["layar"], r["hari"]) == (True, True, 7)
    for h in (0, 32):
        with pytest.raises(SqlError):
            db.sql(f"select pos_nota_lama_atur(p_hari => {h})", sebagai=toko.pemilik)


def test_cetak_ulang_nota_lama_tetap_tercatat(db, toko):
    n = nota_lama(db, toko)
    db.sql(f"select pos_cetak_ulang_catat('{n['id']}', 'dev1')", sebagai=toko.kasir)
    assert db.sql(f"select count(*) from pos_cetak_ulang where nota_id = '{n['id']}'")[0][0] == "1"


def test_pasang_ulang_dan_batal(db, toko):
    db.sql("select pos_nota_lama_atur(p_hari => 5)", sebagai=toko.pemilik)
    Db._psql(db.nama, (AKAR / "kasir" / "nota-lama.sql").read_text(encoding="utf-8"))
    assert j(db, "pos_nota_lama_data()", toko.kasir)["hari"] == 5
    Db._psql(db.nama, (AKAR / "kasir" / "batal-nota-lama.sql").read_text(encoding="utf-8"))
    assert db.sql("select count(*) from pg_proc where proname like 'pos_nota_lama%'")[0][0] == "0"
