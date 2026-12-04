"""Cek Barang Rutin (kasir/cek-barang/setup.sql): pemilik atur tas, karyawan hanya kirim cek, kirim 2x tidak dobel."""
import json

import pytest

from db import SqlError, aal2


def j(db, q, siapa):
    return json.loads(db.sql(q, sebagai=siapa)[0][0])


def ditolak(db, q, pesan, siapa):
    with pytest.raises(SqlError, match=pesan):
        db.sql(q, sebagai=siapa)


def test_cek_barang(db):
    pem = aal2(db.user("pemilik@x.id", peran="pemilik"))
    a = db.user("a@x.id", peran="kasir")
    b = db.user("b@x.id", peran="kasir")
    tamu = db.user("tamu@x.id")
    # jadwal bawaan buka & tutup; draf daftar barang bertanda "(draf)"
    assert db.sql("select count(*) from cb_jadwal where harian") == [("2",)]
    assert db.sql("select count(*) from cb_tas where nama like '(draf)%'") == [("4",)]
    db.sql("update cb_tas set arsip = true", sebagai=pem)  # uji di bawah memakai tas baru
    tas = db.sql("insert into cb_tas(nama) values ('Kotak gelas') returning id", sebagai=pem)[0][0]
    gelas = db.sql(f"insert into cb_barang(tas_id, nama, jumlah) values ('{tas}','Gelas',3) returning id", sebagai=pem)[0][0]
    ceret = db.sql(f"insert into cb_barang(tas_id, nama) values ('{tas}','Ceret') returning id", sebagai=pem)[0][0]
    # karyawan & pemilik tanpa 2 langkah tidak bisa mengatur atau menghapus
    ditolak(db, "insert into cb_tas(nama) values ('x')", "row-level security", a)
    ditolak(db, "insert into cb_tas(nama) values ('x')", "row-level security", {**pem, "aal": "aal1"})
    ditolak(db, f"delete from cb_barang where id = '{ceret}'", "permission denied", pem)
    assert db.sql("select * from cb_cek", sebagai=a) == []
    ditolak(db, "select cb_data()", "Khusus karyawan", tamu)
    d = j(db, "select cb_data()", a)
    assert len(d["tas"][0]["barang"]) == 2
    jad = d["jadwal"][0]["id"]
    assert db.sql("select cb_mulai()", sebagai=a) == [(a["sub"],)]
    cid = "aaaaaaaa-0000-4000-8000-000000000001"
    f0, f1 = f"cek/{a['sub']}/{cid}-0.jpg", f"cek/{a['sub']}/{cid}-1.jpg"
    db.sql(f"insert into storage.objects(bucket_id, name) values ('cek-barang','{f0}'), ('cek-barang','{f1}')", sebagai=a)
    ditolak(db, f"insert into storage.objects(bucket_id, name) values ('cek-barang','cek/{b['sub']}/x-0.jpg')", "row-level security", a)
    ditolak(db, "insert into storage.objects(bucket_id, name) values ('cek-barang','patokan/x.jpg')", "row-level security", a)

    def cek(**o):
        c = {"id": cid, "tas": tas, "jadwal": jad, "foto": f0, "dimuat": d["sekarang"],
             "barang": [{"id": gelas, "status": "ada", "ada": 2}, {"id": ceret, "status": "rusak", "catatan": "tutup retak", "foto": f1}]}
        c.update(o)
        return "select cb_kirim($c$" + json.dumps(c) + "$c$)"
    ditolak(db, cek(barang=[{"id": gelas, "status": "ada"}]), "belum dicentang", a)
    ditolak(db, cek(barang=[{"id": gelas, "status": "ada", "ada": 9}, {"id": ceret, "status": "ada"}]), "harus 0 sampai 3", a)
    ditolak(db, cek(barang=[{"id": gelas, "status": "ada"}, {"id": ceret, "status": "rusak", "foto": f1}]), "catatan", a)
    ditolak(db, cek(), "belum terunggah", b)  # foto karyawan lain
    assert j(db, cek(), a)["status"] == "baru"
    assert j(db, cek(), a)["status"] == "sudah"  # kirim 2x
    assert db.sql("select count(*) from cb_cek") == [("1",)]
    r = j(db, "select cb_ringkas()", pem)
    assert len(r["cek"]) == 1 and len(r["masalah"]) == 2 and len(r["belum"]) == 1
    ditolak(db, "select cb_ringkas()", "Khusus pemilik", a)
