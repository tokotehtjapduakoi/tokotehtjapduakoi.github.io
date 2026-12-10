"""Tahap 19: paket SDM: pola jadwal, libur, lembur (perlu persetujuan), bonus omzet harian, ringkasan kru."""
import json
import uuid

import pytest

from db import AKAR, Db, SqlError
from test_pos_stok import H, Stok, j

D = f"({H} - 2)"  # hari kerja contoh (lusa kemarin, WITA)


@pytest.fixture
def toko(db):
    s = Stok(db)
    s.budi = db.user("budi@x.id", peran="kasir")
    for k in (s.kasir, s.budi):
        db.sql(f"select pos_pay_rate_save('{k['sub']}', 10000)", sebagai=s.pemilik)
    return s


def jam(hari, hhmm):
    return f"(({hari}) + time '{hhmm}')::timestamp at time zone 'Asia/Makassar'"


def absen(db, kasir, hari, masuk, pulang):
    for kind, t in (("masuk", masuk), ("pulang", pulang)):
        db.sql(f"insert into pos_attendance(user_id, kind, at, photo_path) values ('{kasir['sub']}', '{kind}', {jam(hari, t)}, '{uuid.uuid4()}.jpg')")


def jadwal(db, toko, kasir, hari, mulai, selesai):
    db.sql(f"select pos_schedule_save({hari}, '{kasir['sub']}', '{mulai}', '{selesai}', '')", sebagai=toko.pemilik)


def gaji(db, toko, dari=D, sampai=D):
    r = j(db, f"select pos_payroll({dari}, {sampai})", toko.pemilik)
    return r, {s["name"]: s for s in r["staff"]}


def test_pola_mengisi_28_hari_dan_pengecualian_tetap(db, toko):
    pola = json.dumps([{"dow": d, "start": "16:00", "end": "23:00"} for d in range(1, 8)])
    db.sql(f"select pos_pattern_save('{toko.kasir['sub']}', '{pola}')", sebagai=toko.pemilik)
    assert db.sql(f"select count(*), bool_and(auto) from pos_schedule where user_id = '{toko.kasir['sub']}' and day >= {H}") == [("28", "t")]
    db.sql(f"select pos_schedule_save({H} + 3, '{toko.kasir['sub']}', null, null, 'libur')", sebagai=toko.pemilik)
    db.sql(f"select pos_pattern_save('{toko.kasir['sub']}', '{pola}')", sebagai=toko.pemilik)  # pola diubah lagi
    assert db.sql(f"select off, auto from pos_schedule where user_id = '{toko.kasir['sub']}' and day = {H} + 3") == [("t", "f")]
    w = j(db, f"select pos_schedule_week({H})", toko.pemilik)
    assert len(w["days"]) == 7 and w["settings"]["min_kru"] == 1
    assert {x["name"] for x in w["staff"]} >= {"kasir@x.id", "budi@x.id"}
    with pytest.raises(SqlError, match="Isi hari dan jam"):
        db.sql(f"select pos_pattern_save('{toko.kasir['sub']}', '[{{\"dow\": 8, \"start\": \"16:00\", \"end\": \"23:00\"}}]')", sebagai=toko.pemilik)
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql(f"select pos_pattern_save('{toko.kasir['sub']}', '[]')", sebagai=toko.kasir)


def test_jam_dari_jadwal_lembur_menunggu_lalu_disetujui(db, toko):
    jadwal(db, toko, toko.kasir, D, "16:00", "23:00")
    absen(db, toko.kasir, D, "15:30", "23:45")  # 30 menit lebih awal + 45 menit molor
    _, s = gaji(db, toko)
    k = s["kasir@x.id"]
    assert (k["hours"], k["worked_hours"], k["ot_pending"], k["late"], k["base"], k["gross"]) == (7, 8.25, 1, 0, 70000, 70000)
    p = j(db, "select pos_overtime_pending()", toko.pemilik)
    assert [(x["name"], x["out_min"]) for x in p] == [("kasir@x.id", 75)]
    db.sql(f"select pos_overtime_decide('{toko.kasir['sub']}', {D}, true)", sebagai=toko.pemilik)
    assert j(db, "select pos_overtime_pending()", toko.pemilik) == []
    _, s = gaji(db, toko)
    k = s["kasir@x.id"]
    # 75 menit disetujui: 60 menit sampai batas 8 jam = upah biasa, 15 menit di atasnya = Rp5.000/jam
    assert (k["ot_hours"], k["base"], k["ot_pay"], k["gross"], k["ot_pending"]) == (1.25, 80000, 1250, 81250, 0)


def test_lembur_ditolak_tidak_dibayar_dan_terlambat_tercatat(db, toko):
    jadwal(db, toko, toko.kasir, D, "16:00", "23:00")
    absen(db, toko.kasir, D, "16:20", "23:40")
    db.sql(f"select pos_overtime_decide('{toko.kasir['sub']}', {D}, false)", sebagai=toko.pemilik)
    _, s = gaji(db, toko)
    k = s["kasir@x.id"]
    assert (k["late"], k["ot_hours"], k["ot_pay"], k["gross"]) == (1, 0, 0, round(400 / 60 * 10000))
    with pytest.raises(SqlError, match="Tidak ada jam di luar jadwal"):
        db.sql(f"select pos_overtime_decide('{toko.budi['sub']}', {D}, true)", sebagai=toko.pemilik)


def test_tanpa_jadwal_semua_jam_menunggu_persetujuan(db, toko):
    absen(db, toko.kasir, D, "10:00", "12:00")
    _, s = gaji(db, toko)
    assert (s["kasir@x.id"]["hours"], s["kasir@x.id"]["ot_pending"]) == (0, 1)


def omzet_hari(db, toko, total):
    n = toko.jual(toko.vid, 1)
    # nota terkunci di produksi; di database uji kuncinya dibuka sebentar untuk memindah nota ke hari D dengan omzet tertentu
    db.sql("alter table pos_notas disable trigger pos_nota_lock")
    db.sql(f"update pos_notas set total = {total}, subtotal = {total}, server_total = {total}, client_at = {jam(D, '12:00')} where id = '{n['id']}'")
    db.sql("alter table pos_notas enable trigger pos_nota_lock")


@pytest.mark.parametrize("total,mode,pool", [(1599999, "lompat", 0), (1700000, "lompat", 34000), (2100000, "lompat", 105000),
                                             (1700000, "kelebihan", 2000), (2100000, "kelebihan", 13000)])
def test_bonus_omzet_dibagi_menurut_jam(db, toko, total, mode, pool):
    db.sql(f"select pos_sdm_set('{{\"bonus_mode\": \"{mode}\"}}')", sebagai=toko.pemilik)
    omzet_hari(db, toko, total)
    for k in (toko.kasir, toko.budi):
        jadwal(db, toko, k, D, "10:00", "18:00")
    absen(db, toko.kasir, D, "10:00", "18:00")  # 8 jam
    absen(db, toko.budi, D, "10:00", "14:00")   # 4 jam
    r, s = gaji(db, toko)
    hari = next(b for b in r["bonus_days"] if b["day"] == r["from"])
    assert (hari["omzet"], hari["pool"], hari["gugur"], hari["paid"]) == (total, pool, None, pool)
    assert (s["kasir@x.id"]["bonus"], s["budi@x.id"]["bonus"]) == (round(pool * 2 / 3), round(pool / 3))
    assert s["kasir@x.id"]["gross"] == 80000 + round(pool * 2 / 3)


def test_bonus_gugur_bila_selisih_stok_merah(db, toko):
    omzet_hari(db, toko, 2100000)
    jadwal(db, toko, toko.kasir, D, "10:00", "18:00")
    absen(db, toko.kasir, D, "10:00", "18:00")
    skm = toko.bahan("SKM Tiga Sapi")
    db.sql(f"update pos_ingredients set cost_per_unit = 10 where id = {skm}")
    db.sql(f"insert into pos_stock_moves(ingredient_id, kind, qty, counted, at) values ({skm}, 'hitung', -50, 0, {jam(D, '20:00')})")
    r, s = gaji(db, toko)
    hari = next(b for b in r["bonus_days"] if b["day"] == r["from"])
    assert (hari["pool"], hari["gugur"], hari["paid"], s["kasir@x.id"]["bonus"]) == (105000, "selisih stok merah", 0, 0)


def test_bonus_bisa_dimatikan_dan_setelan_dijaga(db, toko):
    db.sql("select pos_sdm_set('{\"bonus_on\": false}')", sebagai=toko.pemilik)
    omzet_hari(db, toko, 2100000)
    r, _ = gaji(db, toko)
    assert next(b for b in r["bonus_days"] if b["day"] == r["from"])["pool"] == 0
    with pytest.raises(SqlError, match="tidak masuk akal"):
        db.sql("select pos_sdm_set('{\"bonus_t1\": 3000000}')", sebagai=toko.pemilik)
    with pytest.raises(SqlError, match="tidak dikenal"):
        db.sql("select pos_sdm_set('{\"gaji_bos\": 1}')", sebagai=toko.pemilik)
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql("select pos_sdm_set('{\"lembur_rate\": 1}')", sebagai=toko.kasir)
    assert db.sql("select count(*) from pos_audit where action = 'sdm'") == [("1",)]


def ajukan(db, kasir, hari, kind="libur", alasan="", foto="null"):
    return j(db, f"select pos_leave_request({hari}, '{kind}', '{alasan}', {foto})", kasir)


def test_libur_terlambat_bentrok_dan_keputusan(db, toko):
    db.sql(f"select pos_special_day_set({H} + 5, 'Konser')", sebagai=toko.pemilik)
    a = ajukan(db, toko.kasir, f"{H} + 5")
    assert (a["late"], a["clash"], a["butuh_hari"]) == (True, False, 7)  # hari khusus: H-7
    b = ajukan(db, toko.budi, f"{H} + 5")
    assert b["clash"] is True  # maksimal 1 kru libur per hari
    with pytest.raises(SqlError, match="sudah mengajukan"):
        ajukan(db, toko.kasir, f"{H} + 5")
    lst = j(db, "select pos_leave_list()", toko.pemilik)
    assert [(x["name"], x["late"], x["clash"], x["others"]) for x in lst] == [("kasir@x.id", True, False, 1), ("budi@x.id", True, True, 1)]
    db.sql(f"select pos_leave_decide({a['id']}, true)", sebagai=toko.pemilik)
    db.sql(f"select pos_leave_decide({b['id']}, false)", sebagai=toko.pemilik)
    assert db.sql(f"select off from pos_schedule where user_id = '{toko.kasir['sub']}' and day = {H} + 5") == [("t",)]
    me = j(db, "select pos_my_work()", toko.kasir)
    assert [(x["status"], x["late"]) for x in me["leave"]] == [("ok", True)] and me["rules"]["h_ramai"] == 7
    with pytest.raises(SqlError, match="sudah diputuskan"):
        db.sql(f"select pos_leave_decide({a['id']}, false)", sebagai=toko.pemilik)


def test_libur_jauh_hari_tidak_terlambat(db, toko):
    assert ajukan(db, toko.kasir, f"{H} + 10")["late"] is False


def test_sakit_mendadak_butuh_foto_atau_keterangan(db, toko):
    with pytest.raises(SqlError, match="lampirkan foto atau tulis keterangan"):
        ajukan(db, toko.kasir, H, "sakit")
    assert ajukan(db, toko.kasir, H, "sakit", "Demam sejak pagi")["late"] is False
    foto = toko.foto_baru(toko.budi, "sakit")
    assert ajukan(db, toko.budi, H, "sakit", foto=f"'{foto}'")["id"]
    with pytest.raises(SqlError, match="hanya untuk hari ini atau besok"):
        ajukan(db, toko.kasir, f"{H} + 3", "sakit", "Operasi gigi terjadwal")
    with pytest.raises(SqlError, match="hari ini atau setelahnya"):
        ajukan(db, toko.kasir, f"{H} - 1")


def test_ringkasan_kru_klaim_kas_waste(db, toko):
    jadwal(db, toko, toko.kasir, H, "00:00", "23:59")
    n = toko.jual(toko.vid, 1)
    r, s = gaji(db, toko, H, H)
    k = s["kasir@x.id"]
    assert k["claims"] == {"issued": 1, "claimed": 0} and k["kas_kurang"] == 0 and k["waste"] == 0
    assert db.sql(f"select count(*) from kk_receipts where pos_nota_id = '{n['id']}'") == [("1",)]


def test_batal_lalu_jalankan_ulang(db, toko):
    db.sql(f"select pos_schedule_save({H} + 1, '{toko.kasir['sub']}', null, null, '')", sebagai=toko.pemilik)
    Db._psql(db.nama, (AKAR / "kasir" / "batal-tahap19.sql").read_text())
    assert "bonus_days" not in j(db, f"select pos_payroll({H}, {H})", toko.pemilik)
    Db._psql(db.nama, (AKAR / "kasir" / "setup.sql").read_text())
    assert "bonus_days" in j(db, f"select pos_payroll({H}, {H})", toko.pemilik)
