"""Tahap 24: gaji per bulan per kru; potongan libur lebih = gaji ÷ (hari bulan − jatah), dibulatkan Rp1.000."""
import pytest

from db import AKAR, Db, SqlError
from test_pos_libur_kuota import B, hari
from test_pos_sdm import ajukan, toko  # noqa: F401  (fixture)
from test_pos_stok import H, j

AKHIR = f"({B} + interval '1 month' - interval '1 day')::date"


def gaji(db, toko, kru, rp):
    db.sql(f"select pos_pay_monthly_save('{kru['sub']}', {'null' if rp is None else rp})", sebagai=toko.pemilik)


def potong_harus(db, rp, jatah):
    hari_bulan = int(db.sql(f"select extract(day from {AKHIR})::int")[0][0])
    return round(rp / (hari_bulan - jatah) / 1000) * 1000


def payroll(db, toko, dari=B, sampai=AKHIR):
    return {x["name"]: x for x in j(db, f"select pos_payroll({dari}, {sampai})", toko.pemilik)["staff"]}


def test_gaji_penuh_dan_libur_kelima_dipotong(db, toko):
    gaji(db, toko, toko.kasir, 1200000)
    ids = [ajukan(db, toko.kasir, hari(n)) for n in (1, 2, 3, 4, 5)]  # ke-5 boleh: potongan otomatis > 0
    p = potong_harus(db, 1200000, 4)
    assert (ids[4]["lebih"], ids[4]["potong"]) == (True, p) and 40000 <= p <= 50000
    for x in ids:
        db.sql(f"select pos_leave_decide({x['id']}, true)", sebagai=toko.pemilik)
    k, b = payroll(db, toko)["kasir@x.id"], payroll(db, toko)["budi@x.id"]
    assert (k["monthly"], k["base"], k["potong_libur"], k["gross"]) == (1200000, 1200000, p, 1200000 - p)
    assert (b["monthly"], b["base"], b["potong_libur"]) == (None, 0, 0)  # budi tetap per jam


def test_jatah_tujuh_gaji_16_juta_terlihat_kru(db, toko):
    gaji(db, toko, toko.budi, 1600000)
    db.sql(f"select pos_libur_jatah_set('{toko.budi['sub']}', 7)", sebagai=toko.pemilik)
    p = potong_harus(db, 1600000, 7)
    me = j(db, "select pos_my_work()", toko.budi)
    bln = db.sql(f"select to_char({B}, 'YYYY-MM')")[0][0]
    assert me["kuota"]["bulan"][bln] == {"pakai": 0, "maks": 7, "potong": p} and 60000 <= p <= 80000


def test_rentang_sebagian_dibagi_per_hari(db, toko):
    gaji(db, toko, toko.kasir, 1200000)
    hari_bulan = int(db.sql(f"select extract(day from {AKHIR})::int")[0][0])
    assert payroll(db, toko, B, f"{B} + 14")["kasir@x.id"]["base"] == round(1200000 * 15 / hari_bulan)


def test_kosongkan_kembali_per_jam_dan_khusus_pemilik(db, toko):
    gaji(db, toko, toko.kasir, 1200000)
    gaji(db, toko, toko.kasir, None)
    for n in (1, 2, 3, 4):
        ajukan(db, toko.kasir, hari(n))
    with pytest.raises(SqlError, match="sudah 4 dari 4"):  # per jam + potongan umum 0 = ditolak lagi
        ajukan(db, toko.kasir, hari(5))
    assert payroll(db, toko)["kasir@x.id"]["monthly"] is None
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql(f"select pos_pay_monthly_save('{toko.kasir['sub']}', 9000000)", sebagai=toko.kasir)
    with pytest.raises(SqlError, match="tidak valid"):
        gaji(db, toko, toko.kasir, -1)


def test_mangkir_hanya_hari_berjadwal_tanpa_absen_dan_tanpa_libur(db, toko):
    for n in (3, 4):
        db.sql(f"insert into pos_schedule(day, user_id, start_time, end_time) values ({H} - {n}, '{toko.kasir['sub']}', '10:00', '18:00')")
    db.sql(f"insert into pos_leave(user_id, day, kind, reason, status) values ('{toko.kasir['sub']}', {H} - 4, 'libur', '', 'ok')")
    g = payroll(db, toko, f"{H} - 6", f"{H} - 1")
    assert (g["kasir@x.id"]["mangkir"], g["budi@x.id"]["mangkir"]) == (1, 0)


def test_batal_lalu_jalankan_ulang(db, toko):
    gaji(db, toko, toko.kasir, 1200000)
    Db._psql(db.nama, (AKAR / "kasir" / "batal-tahap24.sql").read_text())
    assert "monthly" not in payroll(db, toko)["kasir@x.id"]
    Db._psql(db.nama, (AKAR / "kasir" / "setup.sql").read_text())
    gaji(db, toko, toko.kasir, 1200000)
    assert payroll(db, toko)["kasir@x.id"]["base"] == 1200000
