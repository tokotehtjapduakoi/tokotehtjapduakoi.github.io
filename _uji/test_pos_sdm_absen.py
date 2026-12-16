"""Tahap 28: pulang cepat, koreksi absen dengan persetujuan, tanggal tidak boleh libur, absen hanya dari HP terdaftar."""
import json

import pytest

from db import AKAR, Db, SqlError
from test_pos_sdm import H, absen, ajukan, jadwal, toko  # noqa: F401  (fixture toko)
from test_pos_shift import Laci


@pytest.fixture
def laci(db):
    return Laci(db)


def j(db, q, siapa):
    return json.loads(db.sql(q, sebagai=siapa)[0][0])


def hadir(db, laci, device):
    f = laci.foto(laci.a, f"absen-{laci.n + 1}")
    return j(db, f"select pos_attend('masuk', '{f}', null, null, '{device}')", laci.a)


def test_absen_hp_terdaftar_mati_bawaan_lalu_dinyalakan(db, laci):
    assert j(db, "select pos_aturan_tutup()", laci.a)["absen_hp_terdaftar"] is False
    assert hadir(db, laci, "hp-pribadi")["kind"] == "masuk"  # mati: HP mana pun boleh (seperti dulu)
    db.sql("delete from pos_attendance")
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql("""select pos_aturan_tutup('{"absen_hp_terdaftar": true}')""", sebagai=laci.a)
    with pytest.raises(SqlError, match="ya atau tidak"):
        db.sql("""select pos_aturan_tutup('{"absen_hp_terdaftar": 1}')""", sebagai=laci.pemilik)
    assert j(db, """select pos_aturan_tutup('{"absen_hp_terdaftar": true}')""", laci.pemilik)["absen_hp_terdaftar"] is True
    with pytest.raises(SqlError, match="HP kasir yang terdaftar"):
        hadir(db, laci, "hp-pribadi")
    assert hadir(db, laci, "dev1")["kind"] == "masuk"  # HP kasir yang disetujui pemilik


def test_tanggal_tidak_boleh_libur(db, toko):
    db.sql(f"select pos_special_day_set({H} + 12, 'Imlek', true)", sebagai=toko.pemilik)
    db.sql(f"select pos_special_day_set({H} + 13, 'Konser')", sebagai=toko.pemilik)  # versi lama: hari khusus saja
    assert [x["note"] for x in j(db, "select pos_libur_larang()", toko.kasir)] == ["Imlek"]
    with pytest.raises(SqlError, match="tidak boleh libur \\(Imlek\\)"):
        ajukan(db, toko.kasir, f"{H} + 12")
    assert ajukan(db, toko.kasir, f"{H} + 13")["id"]
    db.sql(f"select pos_special_day_set({H} + 12, 'Imlek', false)", sebagai=toko.pemilik)  # larangan dicabut
    assert ajukan(db, toko.budi, f"{H} + 12")["id"]
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql(f"select pos_special_day_set({H} + 14, 'X', true)", sebagai=toko.kasir)


def test_sakit_tetap_boleh_di_tanggal_larangan(db, toko):
    db.sql(f"select pos_special_day_set({H}, 'Imlek', true)", sebagai=toko.pemilik)
    assert ajukan(db, toko.kasir, H, "sakit", "demam tinggi sejak pagi")["id"]


def test_pulang_cepat_tercatat_untuk_pemilik(db, toko):
    hari = f"({H} - 1)"
    jadwal(db, toko, toko.kasir, hari, "08:00", "16:00")
    jadwal(db, toko, toko.budi, hari, "08:00", "16:00")
    absen(db, toko.kasir, hari, "08:00", "15:00")  # 60 menit lebih cepat
    absen(db, toko.budi, hari, "08:00", "15:50")   # masih dalam toleransi 15 menit
    r = j(db, f"select pos_absen_pulang_cepat({H} - 7, {H})", toko.pemilik)
    assert [(x["name"], x["menit"]) for x in r] == [("kasir@x.id", 60)]
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql(f"select pos_absen_pulang_cepat({H} - 7, {H})", sebagai=toko.kasir)
    with pytest.raises(SqlError, match="62 hari"):
        db.sql(f"select pos_absen_pulang_cepat({H} - 100, {H})", sebagai=toko.pemilik)


def test_koreksi_absen_disetujui_masuk_hitungan_jam(db, toko):
    hari = f"({H} - 1)"
    db.sql(f"insert into pos_attendance(user_id, kind, at, photo_path) values ('{toko.kasir['sub']}', 'masuk', "
           f"(({hari}) + time '08:00')::timestamp at time zone 'Asia/Makassar', 'm1.jpg')")
    pulang = f"((({hari}) + time '16:00')::timestamp at time zone 'Asia/Makassar')"
    with pytest.raises(SqlError, match="alasan"):
        db.sql(f"select pos_absen_koreksi_minta('pulang', {pulang}, 'lupa')", sebagai=toko.kasir)
    with pytest.raises(SqlError, match="masa depan"):
        db.sql("select pos_absen_koreksi_minta('pulang', now() + interval '1 hour', 'lupa absen pulang')", sebagai=toko.kasir)
    with pytest.raises(SqlError, match="7 hari"):
        db.sql("select pos_absen_koreksi_minta('pulang', now() - interval '8 days', 'lupa absen pulang')", sebagai=toko.kasir)
    with pytest.raises(SqlError, match="Sudah ada absen masuk"):
        db.sql(f"select pos_absen_koreksi_minta('masuk', (({hari}) + time '08:10')::timestamp at time zone 'Asia/Makassar', 'salah jam masuk')",
               sebagai=toko.kasir)
    k = j(db, f"select pos_absen_koreksi_minta('pulang', {pulang}, 'HP mati, lupa absen pulang')", toko.kasir)
    l = j(db, "select pos_absen_koreksi_list()", toko.kasir)
    assert [x["status"] for x in l["saya"]] == ["menunggu"] and l["menunggu"] is None  # kru tidak melihat milik orang lain
    m = j(db, "select pos_absen_koreksi_list()", toko.pemilik)["menunggu"]
    assert [(x["name"], x["kind"]) for x in m] == [("kasir@x.id", "pulang")]
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql(f"select pos_absen_koreksi_putus({k['id']}, true)", sebagai=toko.kasir)
    db.sql(f"select pos_absen_koreksi_putus({k['id']}, true)", sebagai=toko.pemilik)
    jam = db.sql(f"select pos__work_hours('{toko.kasir['sub']}', ({hari})::timestamp at time zone 'Asia/Makassar', now())")[0][0]
    assert float(jam) == 8.0
    with pytest.raises(SqlError, match="sudah diputuskan"):
        db.sql(f"select pos_absen_koreksi_putus({k['id']}, false)", sebagai=toko.pemilik)


def test_koreksi_ditolak_tidak_mengubah_absen_dan_maks_3(db, toko):
    for i in range(3):
        k = j(db, f"select pos_absen_koreksi_minta('masuk', now() - interval '{i + 1} days', 'lupa absen masuk')", toko.kasir)
    with pytest.raises(SqlError, match="3 koreksi menunggu"):
        db.sql("select pos_absen_koreksi_minta('masuk', now() - interval '5 days', 'lupa absen masuk')", sebagai=toko.kasir)
    db.sql(f"select pos_absen_koreksi_putus({k['id']}, false)", sebagai=toko.pemilik)
    assert db.sql("select count(*) from pos_attendance where photo_path like 'koreksi:%'")[0][0] == "0"


def test_koreksi_disetujui_lolos_saat_absen_hp_terdaftar_nyala(db, toko):
    db.sql("update pos_settings set absen_hp_terdaftar = true where id = 1")
    k = j(db, "select pos_absen_koreksi_minta('masuk', now() - interval '1 day', 'lupa absen masuk')", toko.kasir)
    db.sql(f"select pos_absen_koreksi_putus({k['id']}, true)", sebagai=toko.pemilik)
    assert db.sql("select device from pos_attendance")[0][0] == "koreksi"


def test_batal_lalu_jalankan_ulang(db, toko):
    db.sql(f"select pos_special_day_set({H} + 12, 'Imlek', true)", sebagai=toko.pemilik)
    Db._psql(db.nama, (AKAR / "kasir" / "batal-tahap28.sql").read_text())
    assert ajukan(db, toko.kasir, f"{H} + 12")["id"]  # larangan tidak berlaku lagi
    assert "absen_hp_terdaftar" not in j(db, "select pos_aturan_tutup()", toko.kasir)
    Db._psql(db.nama, (AKAR / "kasir" / "setup.sql").read_text())
    assert [x["note"] for x in j(db, "select pos_libur_larang()", toko.kasir)] == ["Imlek"]  # tanda tersimpan
