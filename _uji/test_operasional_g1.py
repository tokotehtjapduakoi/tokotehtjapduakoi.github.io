"""Operasional gelombang 1 (kasir/operasional-gelombang-1.sql): tugas buka/tutup berulang, suhu dengan batas, alat & lapor rusak.
Dipasang mati; kru tidak bisa mengatur; kirim 2x tidak dobel; foto harus milik pelapor & sudah terunggah."""
import json

import pytest

from db import SqlError, aal2


def j(db, q, siapa):
    return json.loads(db.sql(q, sebagai=siapa)[0][0])


def ditolak(db, q, pesan, siapa):
    with pytest.raises(SqlError, match=pesan):
        db.sql(q, sebagai=siapa)


def kirim(baris):
    return "select op_kru_kirim($c$" + json.dumps({"baris": baris}) + "$c$)"


def test_operasional_g1(db):
    pem = aal2(db.user("pemilik@x.id", peran="pemilik"))
    a = db.user("a@x.id", peran="kasir")
    b = db.user("b@x.id", peran="kasir")
    tamu = db.user("tamu@x.id")
    # dipasang MATI; draf 14 tugas (checklist lama + suhu + utilitas + mingguan)
    assert db.sql("select aktif from op_setelan") == [("f",)]
    assert db.sql("select count(*) from op_tugas") == [("14",)]
    assert j(db, "select op_kru('buka')", a) == {"aktif": False}
    ditolak(db, kirim([]), "belum dinyalakan", a)
    ditolak(db, "select op_kru('buka')", "Khusus karyawan", tamu)
    # kru & pemilik tanpa 2 langkah tidak bisa mengatur / menyalakan / membaca catatan; tidak ada hapus
    db.sql("update op_setelan set aktif = true", sebagai=a)  # RLS: 0 baris berubah
    assert db.sql("select aktif from op_setelan") == [("f",)]
    ditolak(db, "insert into op_alat(nama) values ('x')", "row-level security", {**pem, "aal": "aal1"})
    assert db.sql("select * from op_catat", sebagai=a) == []
    ditolak(db, "delete from op_tugas", "permission denied", pem)
    ditolak(db, "select op_ringkas()", "Khusus pemilik", a)
    db.sql("update op_setelan set aktif = true", sebagai=pem)

    d = j(db, "select op_kru('buka')", a)
    assert d["aktif"] and len(d["tugas"]) == 6 and d["alat"] == []
    assert "harga" not in json.dumps(d)
    suhu = next(t for t in d["tugas"] if t["jenis"] == "angka")
    gas = d["tugas"][0]["id"]
    assert suhu["batas_max"] == 5
    ditolak(db, kirim([{"id": "aaaaaaaa-0000-4000-8000-000000000001", "tugas_id": suhu["id"], "nilai": "abc"}]), "Isi angka", a)
    r = j(db, kirim([{"id": "aaaaaaaa-0000-4000-8000-000000000001", "tugas_id": gas},
                     {"id": "aaaaaaaa-0000-4000-8000-000000000002", "tugas_id": suhu["id"], "nilai": "8,5"}]), a)
    assert r["tercatat"] == 2
    # kirim ulang (sinyal putus) atau HP lain mengirim tugas yang sama hari ini: tidak dobel
    assert j(db, kirim([{"id": "aaaaaaaa-0000-4000-8000-000000000001", "tugas_id": gas}]), a)["tercatat"] == 0
    assert j(db, kirim([{"id": "bbbbbbbb-0000-4000-8000-000000000001", "tugas_id": gas}]), b)["tercatat"] == 0
    assert len(j(db, "select op_kru('buka')", a)["tugas"]) == 4  # yang sudah dikerjakan hilang dari daftar
    assert db.sql("select luar_batas, nilai from op_catat where nilai is not null") == [("t", "8.5")]

    # tugas mingguan: dikerjakan hari ini -> tidak muncul lagi sampai 7 hari
    t = j(db, "select op_kru('tutup')", a)["tugas"]
    kulkas = next(x["id"] for x in t if x["judul"].startswith("Bersihkan kulkas"))
    j(db, kirim([{"id": "cccccccc-0000-4000-8000-000000000001", "tugas_id": kulkas}]), a)
    db.sql(f"update op_catat set tanggal = tanggal - 6 where tugas_id = '{kulkas}'")
    assert kulkas not in [x["id"] for x in j(db, "select op_kru('tutup')", a)["tugas"]]
    db.sql(f"update op_catat set tanggal = tanggal - 1 where tugas_id = '{kulkas}'")
    assert kulkas in [x["id"] for x in j(db, "select op_kru('tutup')", a)["tugas"]]

    # alat & lapor rusak
    alat = db.sql("insert into op_alat(nama, tempat) values ('Kulkas kaca','Karavan') returning id", sebagai=pem)[0][0]
    rid = "dddddddd-0000-4000-8000-000000000001"
    foto = f"alat/{a['sub']}/{rid}.jpg"

    def lapor(**o):
        p = {"id": rid, "alat_id": alat, "teks": "Tidak dingin sejak pagi", "foto": foto}
        p.update(o)
        return "select op_lapor_rusak($c$" + json.dumps(p) + "$c$)"
    ditolak(db, lapor(), "Foto belum terunggah", a)
    ditolak(db, f"insert into storage.objects(bucket_id, name) values ('cek-barang','alat/{b['sub']}/x.jpg')", "row-level security", a)
    db.sql(f"insert into storage.objects(bucket_id, name) values ('cek-barang','{foto}')", sebagai=a)
    ditolak(db, lapor(teks=""), "satu kalimat", a)
    ditolak(db, lapor(), "Foto belum terunggah", b)  # foto milik karyawan lain
    assert j(db, lapor(), a) == {"ok": True}
    assert j(db, lapor(), a)["ulang"] is True  # kirim 2x
    r = j(db, "select op_ringkas()", pem)
    assert [x["alat"] for x in r["rusak"]] == ["Kulkas kaca"]
    assert r["luar_batas"][0]["nilai"] == 8.5
    ditolak(db, f"select op_alat_baik('{alat}', 'ganti termostat')", "Khusus pemilik", a)
    j(db, f"select op_alat_baik('{alat}', 'ganti termostat')", pem)
    assert j(db, "select op_ringkas()", pem)["rusak"] == []

    # tugas terlewat: tutup kemarin tidak dikerjakan -> muncul di ringkasan pemilik
    db.sql("update op_tugas set mulai = mulai - 2")
    terlewat = [x["judul"] for x in j(db, "select op_ringkas()", pem)["terlewat"]]
    assert "Karavan dikunci" in terlewat and "Gas & kompor aman" not in terlewat

    # dimatikan lagi: kru tidak bisa mencatat
    db.sql("update op_setelan set aktif = false", sebagai=pem)
    ditolak(db, lapor(id="dddddddd-0000-4000-8000-000000000002"), "belum dinyalakan", a)
