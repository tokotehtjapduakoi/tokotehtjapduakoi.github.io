"""Tahap 29: SDM gelombang 1: absen tanpa sinyal, alasan telat, pemilik isi absen, pengingat pulang, pengumuman.
Semua sakelar MATI bawaan."""
import json
import uuid

import pytest

from db import AKAR, Db, SqlError
from test_pos_shift import Laci

HARI_INI = "(now() at time zone 'Asia/Makassar')::date"


@pytest.fixture
def laci(db):
    return Laci(db)


def j(db, q, siapa):
    r = db.sql(q, sebagai=siapa)[0][0]
    return json.loads(r) if r else None


def nyala(db, laci, **k):
    return j(db, f"select pos_aturan_tutup('{json.dumps(k)}')", laci.pemilik)


def hadir(db, kasir, kind, at="now()"):
    db.sql(f"insert into pos_attendance(user_id, kind, at, photo_path) values ('{kasir['sub']}', '{kind}', {at}, '{uuid.uuid4()}.jpg')")


def offline(db, laci, kind, at_hp, hp_now):
    f = laci.foto(laci.a, f"absen-{laci.n + 1}")
    return j(db, f"select pos_attend_offline('{kind}', '{f}', null, null, 'dev1', {at_hp}, {hp_now})", laci.a)


def test_sakelar_mati_bawaan_dan_hanya_pemilik(db, laci):
    a = j(db, "select pos_aturan_tutup()", laci.a)
    assert [a[k] for k in ("absen_offline", "alasan_telat", "pengingat_pulang", "pengumuman_on")] == [False] * 4
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql("""select pos_aturan_tutup('{"absen_offline": true}')""", sebagai=laci.a)
    with pytest.raises(SqlError, match="ya atau tidak"):
        nyala(db, laci, pengumuman_on="ya")
    assert nyala(db, laci, absen_offline=True, pengumuman_on=True)["absen_offline"] is True


def test_absen_offline_mati_ditolak(db, laci):
    with pytest.raises(SqlError, match="belum dinyalakan"):
        offline(db, laci, "masuk", "now() - interval '5 minutes'", "now()")


def test_absen_offline_jam_hp_mundur_dikoreksi_dan_ditandai(db, laci):
    nyala(db, laci, absen_offline=True)
    # HP 10 menit terlambat; absen 40 menit lalu menurut jam HP = 30 menit lalu menurut server.
    r = offline(db, laci, "masuk", "now() - interval '40 minutes'", "now() - interval '10 minutes'")
    assert r["jam_hp_beda"] is True
    menit = db.sql(f"select round(extract(epoch from now() - at) / 60) from pos_attendance where id = {r['id']}")[0][0]
    assert int(float(menit)) == 30
    c = j(db, f"select pos_absen_catatan({HARI_INI} - 1, {HARI_INI})", laci.pemilik)
    assert c["offline"][0]["jam_hp_beda"] is True and c["offline"][0]["geser_menit"] == 10 and c["offline"][0]["tunda_menit"] == 30
    r2 = offline(db, laci, "pulang", "now() - interval '1 minute'", "now()")
    assert r2["jam_hp_beda"] is False


def test_absen_offline_batas_24_jam_dan_urutan(db, laci):
    nyala(db, laci, absen_offline=True)
    with pytest.raises(SqlError, match="lebih dari 12 jam"):
        offline(db, laci, "masuk", "now() - interval '13 hours'", "now()")
    hadir(db, laci.a, "masuk")
    with pytest.raises(SqlError, match="Sudah ada absen sesudah"):
        offline(db, laci, "pulang", "now() - interval '5 minutes'", "now()")
    with pytest.raises(SqlError, match="tidak valid"):
        offline(db, laci, "pulang", "now()", "now() - interval '1 minute'")


def test_alasan_telat(db, laci):
    db.sql("update pos_settings set telat_menit = 0 where id = 1")
    db.sql(f"select pos_schedule_save({HARI_INI}, '{laci.a['sub']}', '00:00', '23:59', '')", sebagai=laci.pemilik)
    assert j(db, "select pos_absen_telat_saya()", laci.a) is None  # belum absen
    hadir(db, laci.a, "masuk")
    t = j(db, "select pos_absen_telat_saya()", laci.a)
    assert t["alasan"] is None
    with pytest.raises(SqlError, match="belum dinyalakan"):
        db.sql("select pos_absen_alasan('macet')", sebagai=laci.a)
    nyala(db, laci, alasan_telat=True)
    with pytest.raises(SqlError, match="Pilih salah satu"):
        db.sql("select pos_absen_alasan('malas')", sebagai=laci.a)
    db.sql("select pos_absen_alasan('hujan')", sebagai=laci.a)
    assert j(db, "select pos_absen_telat_saya()", laci.a)["alasan"] == "hujan"
    c = j(db, f"select pos_absen_catatan({HARI_INI}, {HARI_INI})", laci.pemilik)
    assert [x["alasan"] for x in c["telat"]] == ["hujan"]
    with pytest.raises(SqlError, match="Tidak ada absen telat"):  # kru lain tanpa jadwal
        hadir(db, laci.b, "masuk")
        db.sql("select pos_absen_alasan('macet')", sebagai=laci.b)


def test_pemilik_isi_absen_kru_lupa(db, laci):
    hadir(db, laci.a, "masuk", "now() - interval '3 hours'")
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql(f"select pos_absen_isi('{laci.b['sub']}', 'masuk', now(), 'lupa')", sebagai=laci.a)
    with pytest.raises(SqlError, match="masa depan"):
        db.sql(f"select pos_absen_isi('{laci.a['sub']}', 'pulang', now() + interval '1 hour', 'lupa')", sebagai=laci.pemilik)
    r = j(db, f"select pos_absen_isi('{laci.a['sub']}', 'pulang', now() - interval '1 hour', 'HP mati')", laci.pemilik)
    assert list(db.sql(f"select status, reason from pos_attend_fix where id = {r['id']}")[0]) == ["ok", "Diisi pemilik: HP mati"]
    assert db.sql(f"select count(*) from pos_attendance where user_id = '{laci.a['sub']}' and device = 'pemilik'")[0][0] == "1"
    with pytest.raises(SqlError, match="Sudah ada absen pulang"):
        db.sql(f"select pos_absen_isi('{laci.a['sub']}', 'pulang', now() - interval '50 minutes', 'dobel')", sebagai=laci.pemilik)
    c = j(db, f"select pos_absen_catatan({HARI_INI} - 1, {HARI_INI})", laci.pemilik)
    assert [x["kind"] for x in c["diisi_pemilik"]] == ["pulang"]


def test_masih_masuk_dan_belum_pulang(db, laci):
    assert j(db, "select pos_absen_masih_masuk()", laci.b) == []
    hadir(db, laci.a, "masuk")
    m = j(db, "select pos_absen_masih_masuk()", laci.b)
    assert len(m) == 1 and m[0]["saya"] is False and set(m[0]) == {"user_id", "name", "saya"}
    assert j(db, "select pos_absen_masih_masuk()", laci.a)[0]["saya"] is True
    hadir(db, laci.b, "masuk", "now() - interval '17 hours'")  # lupa pulang kemarin
    assert len(j(db, "select pos_absen_masih_masuk()", laci.a)) == 1
    c = j(db, f"select pos_absen_catatan({HARI_INI} - 1, {HARI_INI})", laci.pemilik)
    assert [x["user_id"] for x in c["belum_pulang"]] == [laci.b["sub"]]
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql(f"select pos_absen_catatan({HARI_INI}, {HARI_INI})", sebagai=laci.a)


def test_pengumuman(db, laci):
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql("select pos_pengumuman_set('halo')", sebagai=laci.a)
    p1 = j(db, "select pos_pengumuman_set('Besok buka jam 10')", laci.pemilik)
    assert j(db, "select pos_pengumuman()", laci.a) is None  # sakelar mati
    nyala(db, laci, pengumuman_on=True)
    assert j(db, "select pos_pengumuman()", laci.a)["isi"] == "Besok buka jam 10"
    db.sql(f"select pos_pengumuman_baca({p1['id']})", sebagai=laci.a)
    db.sql(f"select pos_pengumuman_baca({p1['id']})", sebagai=laci.a)  # dua kali aman
    assert j(db, "select pos_pengumuman()", laci.a) is None
    o = j(db, "select pos_pengumuman()", laci.pemilik)
    assert len(o["baca"]) == 1 and len(o["belum"]) == 1
    p2 = j(db, "select pos_pengumuman_set('Seragam baru')", laci.pemilik)
    assert j(db, "select pos_pengumuman()", laci.a)["id"] == p2["id"]
    with pytest.raises(SqlError, match="tidak berlaku"):
        db.sql(f"select pos_pengumuman_baca({p1['id']})", sebagai=laci.b)
    assert j(db, "select pos_pengumuman_set(null)", laci.pemilik) is None
    assert j(db, "select pos_pengumuman()", laci.b) is None
    with pytest.raises(SqlError, match="minimal 3"):
        db.sql("select pos_pengumuman_set('  ')", sebagai=laci.pemilik)


def test_tabel_baru_tertutup_untuk_klien(db, laci):
    for t in ("pos_pengumuman", "pos_pengumuman_baca"):
        with pytest.raises(SqlError, match="permission denied"):
            db.sql(f"select * from {t}", sebagai=laci.a)


def test_batal_lalu_jalankan_ulang(db, laci):
    j(db, "select pos_pengumuman_set('Tetap tersimpan')", laci.pemilik)
    Db._psql(db.nama, (AKAR / "kasir" / "batal-tahap29.sql").read_text())
    a = j(db, "select pos_aturan_tutup()", laci.a)
    assert "absen_offline" not in a and a["absen_hp_terdaftar"] is False  # kembali ke Tahap 28
    with pytest.raises(SqlError, match="does not exist"):
        db.sql("select pos_pengumuman()", sebagai=laci.a)
    Db._psql(db.nama, (AKAR / "kasir" / "setup.sql").read_text())
    assert j(db, "select pos_pengumuman()", laci.pemilik)["isi"] == "Tetap tersimpan"
