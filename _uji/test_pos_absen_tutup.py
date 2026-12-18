"""Tahap 26: telat 15 menit, jendela tutup/serah terima (ditandai, bukan lembur), pesanan terakhir sebelum toko tutup."""
import json

import pytest

from db import AKAR, Db, SqlError
from test_pos_pesan_online import pesan, t  # noqa: F401  (fixture t)
from test_pos_shift import Laci, laci  # noqa: F401  (fixture)


def jadwal_selesai(db, kasir, geser):
    """Jadwal kasir 3 jam yang selesai pada now() + geser (WITA).
    Mulai 3 jam sebelum akhir: hari jadwal selalu hari ini/kemarin, juga saat now() + geser lewat tengah malam WITA."""
    akhir = f"((now() + interval '{geser}') at time zone 'Asia/Makassar')"
    db.sql(f"insert into pos_schedule(day, user_id, start_time, end_time) values (({akhir} - interval '3 hours')::date, "
           f"'{kasir['sub']}', ({akhir} - interval '3 hours')::time, {akhir}::time)")


def test_telat_bawaan_15_menit(db):
    assert db.sql("select telat_menit from pos_settings where id = 1")[0][0] == "15"


@pytest.mark.parametrize("geser,flag", [("-2 hours", "lewat"), ("2 hours", "awal"), ("10 minutes", None)])
def test_tutup_di_luar_jendela_ditandai(db, laci, geser, flag):
    jadwal_selesai(db, laci.a, geser)
    laci.buka(laci.a, 0)
    assert laci.tutup(laci.a, 0, True)["flag"] == flag
    hari = db.sql("select (now() at time zone 'Asia/Makassar')::date")[0][0]
    j = json.loads(db.sql(f"select pos_tutup_janggal('{hari}')", sebagai=laci.pemilik)[0][0])
    assert [x["flag"] for x in j] == ([flag] if flag else [])
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql(f"select pos_tutup_janggal('{hari}')", sebagai=laci.a)


def test_tanpa_jadwal_tidak_ditandai(db, laci):
    laci.buka(laci.a, 0)
    assert laci.tutup(laci.a, 0, True)["flag"] is None


def test_pesanan_terakhir_ditutup_sebelum_jam_tutup(db, t):
    # jam tutup = jam bulat berikutnya (WITA), jadi "sekarang" pasti di dalam 120 menit terakhir
    db.sql("update pos_settings set open_to = (extract(hour from now() at time zone 'Asia/Makassar')::int + 1) % 24, "
           "open_from = (extract(hour from now() at time zone 'Asia/Makassar')::int + 13) % 24, pesan_terakhir_menit = 120 where id = 1")
    with pytest.raises(SqlError, match="Pesanan online sudah ditutup"):
        pesan(db, [{"variant_id": t.vid, "qty": 1}])
    db.sql("update pos_settings set pesan_terakhir_menit = 0 where id = 1")  # 0 = mati
    assert pesan(db, [{"variant_id": t.vid, "qty": 1}])["code"]


def test_aturan_tutup_dibaca_kru_diubah_pemilik(db, laci):
    a = json.loads(db.sql("select pos_aturan_tutup()", sebagai=laci.a)[0][0])
    assert (a["tutup_menit"], a["pesan_terakhir_menit"], a["telat_menit"]) == (30, 15, 15)
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql("""select pos_aturan_tutup('{"tutup_menit": 10}')""", sebagai=laci.a)
    with pytest.raises(SqlError, match="tidak dikenal"):
        db.sql("""select pos_aturan_tutup('{"telat_menit": 10}')""", sebagai=laci.pemilik)
    with pytest.raises(SqlError, match="0 sampai 120"):
        db.sql("""select pos_aturan_tutup('{"tutup_menit": 500}')""", sebagai=laci.pemilik)
    b = json.loads(db.sql("""select pos_aturan_tutup('{"tutup_menit": 45, "pesan_terakhir_menit": 10}')""", sebagai=laci.pemilik)[0][0])
    assert (b["tutup_menit"], b["pesan_terakhir_menit"]) == (45, 10)


def test_batal_lalu_jalankan_ulang(db, laci):
    db.sql("update pos_settings set telat_menit = 7 where id = 1")  # setelan pemilik
    Db._psql(db.nama, (AKAR / "kasir" / "batal-tahap26.sql").read_text())
    laci.buka(laci.a, 0)
    assert "flag" not in laci.tutup(laci.a, 0, True)
    Db._psql(db.nama, (AKAR / "kasir" / "setup.sql").read_text())
    assert db.sql("select telat_menit from pos_settings where id = 1")[0][0] == "15"  # kolom baru dibuat lagi: bawaan 15
