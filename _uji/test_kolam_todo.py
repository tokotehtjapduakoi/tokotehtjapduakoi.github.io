"""Todo & Ide (kolam/todo.sql): catatan pribadi pemilik. Isi karangan."""
import json

import pytest

from db import AKAR, SqlError, aal2

SEMUA = ("select kk_todo_daftar()", "select kk_todo_daftar(true)", "select kk_todo_simpan(null, 'todo', 'coba')",
         "select kk_todo_simpan(1, 'todo', 'diganti', '2030-01-02', '10:00')", "select kk_todo_tandai(1, 'buang')", "select kk_todo_urut('{1}')")


@pytest.fixture
def bos(db):
    return aal2(db.user("bos@x.id", peran="pemilik"))


def daftar(db, bos, dibuang="false"):
    return json.loads(db.sql(f"select kk_todo_daftar({dibuang})", sebagai=bos)[0][0])


def simpan(db, bos, jenis, teks, id_="null"):
    return int(db.sql(f"select kk_todo_simpan({id_}, '{jenis}', $t${teks}$t$)", sebagai=bos)[0][0])


def tandai(db, bos, id_, aksi):
    db.sql(f"select kk_todo_tandai({id_}, '{aksi}')", sebagai=bos)


def gagal(db, q, siapa, pesan):
    with pytest.raises(SqlError, match=pesan):
        db.sql(q, sebagai=siapa)


def test_selain_pemilik_ditolak(db, bos):
    simpan(db, bos, "todo", "Cat ulang papan menu")
    orang = [aal2(db.user("pelanggan@x.id")), aal2(db.user("kasir@x.id", peran="kasir"))]
    for i, jabatan in enumerate(("kasir_karavan", "kru_booth", "admin_booth", "supervisor")):
        u = db.user(f"j{i}@x.id", peran="kasir")
        db.sql(f"select kk_set_jabatan('{u['sub']}', '{jabatan}')", sebagai=bos)
        orang.append(aal2(u))
    penuh = db.user("adm@x.id", peran="kasir")
    db.sql(f"select kk_set_peran('{penuh['sub']}', 'admin', '[\"booth\",\"cek\"]')", sebagai=bos)
    orang.append(aal2(penuh))
    orang.append({**bos, "aal": "aal1"})  # pemilik dengan sandi saja
    for siapa in orang:
        for q in SEMUA:
            gagal(db, q, siapa, "Khusus pemilik")
    # jalur panggilan yang membuka modul admin tetap tidak membuka catatan
    for jalur in ("/rpc/pos_void_pending", "/rpc/booth_x", "/rpc/cb_x"):
        gagal(db, f"do $x$ begin perform set_config('request.path', '{jalur}', false); end $x$; select kk_todo_daftar()", aal2(penuh), "Khusus pemilik")
    for siapa in ({"role": "anon"}, {"role": "service_role"}):
        for q in SEMUA:
            gagal(db, q, siapa, "permission denied")
    assert [x["teks"] for x in daftar(db, bos)] == ["Cat ulang papan menu"]


def test_tabel_dan_jalur_titipan_tertutup_dari_website(db, bos):
    for siapa in ({"role": "anon"}, {"role": "service_role"}, bos):
        gagal(db, "select * from kk_todo", siapa, "permission denied")
        gagal(db, "insert into kk_todo(jenis, teks) values ('ide', 'x')", siapa, "permission denied")
        gagal(db, "select kk__todo_titip('ide', 'x')", siapa, "permission denied")
    assert db.sql("select relrowsecurity from pg_class where relname = 'kk_todo'") == [("t",)]


def test_sesi_google_pemilik_yang_tercatat_boleh(db):
    p = db.user("bos@gmail.com", peran="pemilik")
    s = db.sql(f"insert into auth.sessions(user_id) values ('{p['sub']}') returning id")[0][0]
    p = {**p, "session_id": s}
    gagal(db, "select kk_todo_daftar()", p, "Khusus pemilik")
    db.sql(f"insert into kk_sesi_pemilik(session_id, user_id) values ('{s}', '{p['sub']}')")
    assert daftar(db, p) == []
    # Google admin dibatalkan: sesi Google tertutup, sandi + kode tetap membuka
    db._psql(db.nama, (AKAR / "kolam" / "batal-admin-google.sql").read_text(encoding="utf-8"))
    gagal(db, "select kk_todo_daftar()", p, "Khusus pemilik")
    assert daftar(db, aal2(p)) == []


def test_tambah_ubah_selesai_buang_kembalikan(db, bos):
    a = simpan(db, bos, "todo", "  Beli lampu 'tenda' <b>\n")
    assert daftar(db, bos)[0]["teks"] == "Beli lampu 'tenda' <b>"
    assert simpan(db, bos, "ide", "Beli lampu hias", a) == a
    tandai(db, bos, a, "selesai")
    x = daftar(db, bos)[0]
    assert (x["jenis"], x["teks"]) == ("ide", "Beli lampu hias") and x["selesai"]
    tandai(db, bos, a, "selesai")  # ketukan dobel tidak menggeser waktunya
    assert daftar(db, bos)[0]["selesai"] == x["selesai"]
    tandai(db, bos, a, "buang")
    assert daftar(db, bos) == [] and [y["id"] for y in daftar(db, bos, "true")] == [a]
    gagal(db, f"select kk_todo_simpan({a}, 'ide', 'x')", bos, "Catatan tidak ada")
    tandai(db, bos, a, "kembalikan")
    assert daftar(db, bos)[0]["selesai"] == x["selesai"] and daftar(db, bos, "true") == []
    tandai(db, bos, a, "buka")
    assert daftar(db, bos)[0]["selesai"] is None


def test_isian_salah_dan_kembar(db, bos):
    a = simpan(db, bos, "todo", "Telepon tukang")
    assert simpan(db, bos, "todo", "telepon TUKANG ") == a
    for q, pesan in (("select kk_todo_simpan(null, 'lain', 'x')", "jenis"), ("select kk_todo_simpan(null, null, 'x')", "jenis"),
                     ("select kk_todo_simpan(null, 'todo', E' \\n ')", "1 sampai 500"), ("select kk_todo_simpan(null, 'todo', null)", "1 sampai 500"),
                     ("select kk_todo_simpan(null, 'todo', repeat('a', 501))", "1 sampai 500"), (f"select kk_todo_simpan({a}, 'todo', repeat('a', 501))", "1 sampai 500"),
                     (f"select kk_todo_tandai({a}, 'hapus')", "Aksi"), (f"select kk_todo_tandai({a}, null)", "Aksi"),
                     ("select kk_todo_tandai(999, 'buang')", "tidak ada"), ("select kk_todo_simpan(999, 'todo', 'x')", "tidak ada")):
        gagal(db, q, bos, pesan)
    tandai(db, bos, a, "buang")
    b = simpan(db, bos, "todo", "Telepon tukang")
    assert b != a
    gagal(db, f"select kk_todo_tandai({a}, 'kembalikan')", bos, "sama sudah ada")
    c = simpan(db, bos, "todo", "Lain")
    gagal(db, f"select kk_todo_simpan({c}, 'todo', 'telepon tukang')", bos, "sama sudah ada")


def test_urutan(db, bos):
    a, b, c = (simpan(db, bos, "todo", t) for t in ("satu", "dua", "tiga"))
    db.sql(f"select kk_todo_urut('{{{c},{a},{b}}}')", sebagai=bos)
    assert [x["id"] for x in daftar(db, bos)] == [c, a, b]
    tandai(db, bos, c, "selesai")
    assert [x["id"] for x in daftar(db, bos)] == [a, b, c]  # yang selesai turun ke bawah
    db.sql("select kk_todo_urut(null)", sebagai=bos)


def test_titipan_lewat_koneksi_database(db, bos):
    a = db.sql("select kk__todo_titip('ide', 'Payung bergambar koi', 'chat contoh 1 Jan')")
    assert db.sql("select kk__todo_titip('ide', 'payung bergambar KOI', 'diulang')") == a
    (x,) = daftar(db, bos)
    assert (x["jenis"], x["teks"], x["asal"]) == ("ide", "Payung bergambar koi", "chat contoh 1 Jan")


def test_tanggal_dan_jam(db, bos):
    def isi(q):
        id_ = int(db.sql(f"select kk_todo_simpan({q})", sebagai=bos)[0][0])
        return id_, next((x["tanggal"], x["jam"]) for x in daftar(db, bos) if x["id"] == id_)
    a, t = isi("null, 'todo', 'Servis mesin es', '2030-01-02', '10:00'")
    assert t == ("2030-01-02", "10:00:00")
    # ditambah lagi: tanpa tanggal tidak menghapus, dengan tanggal memindahkan
    assert isi("null, 'todo', 'servis mesin ES'") == (a, ("2030-01-02", "10:00:00"))
    assert isi("null, 'todo', 'Servis mesin es', '2030-01-05'") == (a, ("2030-01-05", None))
    # mengubah: yang dikirim menggantikan, kosong = dihapus
    assert isi(f"{a}, 'todo', 'Servis mesin es', '2030-02-28', '23:59'")[1] == ("2030-02-28", "23:59:00")
    tandai(db, bos, a, "selesai")
    tandai(db, bos, a, "buka")
    assert daftar(db, bos)[0]["tanggal"] == "2030-02-28"
    for q, pesan in ((f"{a}, 'todo', 'x', null, '10:00'", "Pilih tanggal"), ("null, 'todo', 'x', null, '10:00'", "Pilih tanggal"), ("null, 'todo', 'x', 'infinity'", "tidak valid"),
                     ("null, 'todo', 'x', '1999-01-01'", "tidak valid"), ("null, 'todo', 'x', '2030-01-01', '24:00'", "tidak valid"), ("null, 'todo', 'x', '2030-02-30'", "out of range")):
        gagal(db, f"select kk_todo_simpan({q})", bos, pesan)
    assert daftar(db, bos)[0]["jam"] == "23:59:00" and len(daftar(db, bos)) == 1
    assert isi(f"{a}, 'todo', 'Servis mesin es'")[1] == (None, None)
    db.sql("select kk__todo_titip('todo', 'Servis mesin es', 'chat contoh', '2030-03-01', '08:30')")
    assert [(x["id"], x["tanggal"], x["jam"]) for x in daftar(db, bos)] == [(a, "2030-03-01", "08:30:00")]


def test_ulang_dan_batal_tidak_menghapus_catatan(db, bos):
    simpan(db, bos, "todo", "Tetap ada")
    pasang, batal = ((AKAR / "kolam" / f).read_text(encoding="utf-8") for f in ("todo.sql", "batal-todo.sql"))
    db._psql(db.nama, pasang)
    db._psql(db.nama, batal)
    assert db.sql("select count(*) from pg_proc where proname like 'kk%todo%'") == [("0",)]
    assert db.sql("select teks from kk_todo") == [("Tetap ada",)]
    db._psql(db.nama, "create function kk_todo_simpan(p_id bigint, p_jenis text, p_teks text) returns bigint language sql as 'select 1::bigint'")  # bentuk lama
    db._psql(db.nama, pasang)
    assert db.sql("select count(*) from pg_proc where proname = 'kk_todo_simpan'") == [("1",)]
    assert [x["teks"] for x in daftar(db, bos)] == ["Tetap ada"]
