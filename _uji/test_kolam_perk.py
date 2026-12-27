"""Perk member buatan pemilik (kolam/perk.sql): beberapa perk per hari, tanggal, kuota per bulan. Perk bawaan dimatikan di templat."""
import json
import pathlib
import threading
import time

import pytest

from db import SqlError, aal2

AKAR = pathlib.Path(__file__).resolve().parent.parent
KINI = "extract(isodow from now() at time zone 'Asia/Makassar')::int"
TGL = "(now() at time zone 'Asia/Makassar')::date"
A, B = "6281200000001", "6281200000002"


@pytest.fixture
def bos(db):
    db.sql("update kk_perk_daftar set dihapus = now()")
    return aal2(db.user("bos@x.id", peran="pemilik"))


@pytest.fixture
def kasir(db):
    return db.user("kasir@x.id", peran="kasir")


def simpan(db, bos, judul="Gratis topping", jenis="kasir", hari=f"array[{KINI}]", id_="null", ekor=""):
    return int(db.sql(f"select kk_perk_simpan({id_}, '{judul}', 'Tunjukkan ke kasir', '{jenis}', {hari}{ekor})", sebagai=bos)[0][0])


def baca(db, q, siapa):
    return json.loads(db.sql(f"select {q}", sebagai=siapa)[0][0])


def pakai(db, kasir, hp, perk):
    return db.sql(f"select kk_perk_pakai('{hp}', null, {perk})", sebagai=kasir)


def klaim(db, kasir, m, nama="POS-1", kode="ABCDE23456"):
    db.sql("insert into kk_receipts(nota, total, created_by, code_hash, expires_at) values ("
           f"'{nama}', 45000, '{kasir['sub']}', encode(extensions.digest('{kode}','sha256'),'hex'), now() + interval '2 hours')")
    assert db.sql(f"select kk_claim_code('{kode}')->>'status'", sebagai=m) == [("ok",)]


def test_hanya_pemilik_yang_mengubah(db, bos):
    p = simpan(db, bos)
    manajer = db.user("manajer@x.id", peran="kasir")
    db.sql(f"update kk_staff set jabatan = 'manajer' where user_id = '{manajer['sub']}'")
    admin = db.user("admin@x.id", peran="admin")
    for siapa in (aal2(db.user("kru@x.id", peran="kasir")), aal2(manajer), aal2(admin), aal2(db.member(A)), {**bos, "aal": "aal1"}):
        for q in ("kk_perk_semua()", "kk_perk_simpan(null, 'x', '', 'kasir', array[1])", f"kk_perk_simpan({p}, 'x', '', 'kasir', array[1])",
                  f"kk_perk_hapus({p})", "kk_perk_set(1, 'upsize', 'x')"):
            with pytest.raises(SqlError, match="Khusus pemilik"):
                db.sql(f"select {q}", sebagai=siapa)
    for siapa in ({"role": "anon"}, {"role": "service_role"}):
        for q in ("kk_perk_semua()", "kk_perk_simpan(null, 'x', '', 'kasir', array[1])", f"kk_perk_hapus({p})", f"kk__perk_terpakai({p})", "kk__perk_kini()"):
            with pytest.raises(SqlError, match="permission denied"):
                db.sql(f"select {q}", sebagai=siapa)
    for siapa in (bos, {"role": "anon"}):
        for q in ("update kk_perk_daftar set judul = 'x'", "delete from kk_perk_daftar", "insert into kk_perk_daftar(judul, jenis, hari) values ('x', 'kasir', '{1}')",
                  "select kuota from kk_perk_daftar", "delete from kk_perk_log"):
            with pytest.raises(SqlError, match="permission denied"):
                db.sql(q, sebagai=siapa)


def test_simpan_ubah_hapus(db, bos, kasir):
    p = simpan(db, bos, "  Gratis topping ", hari="array[5,1,5]", ekor=f", {TGL}, {TGL} + 30, 20")
    (x,) = baca(db, "kk_perk_semua()", bos)
    assert (x["id"], x["judul"], x["hari"], x["kuota"], x["terpakai"], x["aktif"]) == (p, "Gratis topping", [1, 5], 20, 0, True)
    with pytest.raises(SqlError, match="sudah ada"):  # ketukan dobel
        simpan(db, bos, "gratis TOPPING", hari="array[1,5]")
    assert simpan(db, bos, "Diskon teman", hari="array[2]", id_=p) == p
    (x,) = baca(db, "kk_perk_semua()", bos)
    assert (x["judul"], x["hari"], x["mulai"], x["kuota"]) == ("Diskon teman", [2], None, None)
    for q, pesan in (("null, ' ', '', 'kasir', array[1]", "Judul"), (f"null, '{'x' * 41}', '', 'kasir', array[1]", "Judul"),
                     (f"null, 'x', '{'x' * 161}', 'kasir', array[1]", "Keterangan"), ("null, 'x', '', 'upsize', array[1]", "Jenis"),
                     ("null, 'x', '', null, array[1]", "Jenis"), ("null, 'x', '', 'kasir', '{}'", "satu hari"), ("null, 'x', '', 'kasir', null", "satu hari"),
                     ("null, 'x', '', 'kasir', array[0]", "Hari tidak sah"), ("null, 'x', '', 'kasir', array[1,null]", "Hari tidak sah"),
                     ("null, 'x', '', 'kasir', array[1], '2030-01-02', '2030-01-01'", "Tanggal selesai"),
                     ("null, 'x', '', 'kasir', array[1], null, null, 0", "Kuota"), ("999999, 'x', '', 'kasir', array[1]", "tidak ada")):
        with pytest.raises(SqlError, match=pesan):
            db.sql(f"select kk_perk_simpan({q})", sebagai=bos)
    # perk yang sudah dipakai: hilang dari semua layar, catatannya tetap ada
    db.member(A)
    simpan(db, bos, "Diskon teman", id_=p)
    pakai(db, kasir, A, p)
    db.sql(f"select kk_perk_hapus({p})", sebagai=bos)
    assert baca(db, "kk_perk_semua()", bos) == [] and baca(db, f"kk_perk_status('{A}')", kasir)["perks"] == []
    assert db.sql("select d.judul from kk_perk_log l join kk_perk_daftar d on d.id = l.perk_id") == [("Diskon teman",)]
    for q in (f"kk_perk_hapus({p})", f"kk_perk_simpan({p}, 'x', '', 'kasir', array[1])"):
        with pytest.raises(SqlError, match="Perk tidak ada"):
            db.sql(f"select {q}", sebagai=bos)


def test_beberapa_perk_satu_hari(db, bos, kasir):
    m = db.member(A)
    a, b = simpan(db, bos, "Satu"), simpan(db, bos, "Dua")
    c = simpan(db, bos, "Tiga", "tarikan_ekstra")
    pakai(db, kasir, A, b)
    with pytest.raises(SqlError, match="sudah dipakai"):
        pakai(db, kasir, A, b)
    with pytest.raises(SqlError, match="otomatis"):
        pakai(db, kasir, A, c)
    s = baca(db, f"kk_perk_status('{A}')", kasir)
    assert [(x["id"], x["dipakai"], x["otomatis"]) for x in s["perks"]] == [(a, False, False), (b, True, False), (c, False, True)]
    # halaman lama: perk pertama yang ditandai kasir, dengan nama jenis lama
    assert (s["perk"]["judul"], s["perk"]["jenis"], s["dipakai"], s["otomatis"]) == ("Satu", "upsize", False, False)
    assert baca(db, "kk_perk_saya()", m)["dipakai"] is False
    db.sql(f"select kk_perk_pakai(p_phone => '{A}')", sebagai=kasir)
    klaim(db, kasir, m)
    saya = baca(db, "kk_perk_saya()", m)
    assert saya["dipakai"] is True and [(x["id"], x["dipakai"]) for x in saya["minggu"]] == [(a, True), (b, True), (c, True)]
    assert db.sql("select count(*) from kk_perk_log") == [("3",)]


def test_tanggal(db, bos, kasir):
    m = db.member(A)
    depan = simpan(db, bos, "Besok", hari="array[1,2,3,4,5,6,7]", ekor=f", {TGL} + 1")
    lewat = simpan(db, bos, "Kemarin", hari="array[1,2,3,4,5,6,7]", ekor=f", null, {TGL} - 1")
    kini = simpan(db, bos, "Hari ini saja", hari="array[1,2,3,4,5,6,7]", ekor=f", {TGL}, {TGL}")
    simpan(db, bos, "Dimatikan", ekor=", null, null, null, false")
    assert [x["id"] for x in baca(db, f"kk_perk_status('{A}')", kasir)["perks"]] == [kini]
    for p in (depan, lewat):
        with pytest.raises(SqlError, match="tidak berlaku hari ini"):
            pakai(db, kasir, A, p)
    minggu = baca(db, "kk_perk_saya()", m)["minggu"]
    hari = int(db.sql(f"select {KINI}")[0][0])
    assert [x["hari"] for x in minggu if x["id"] == kini] == [hari] and lewat not in [x["id"] for x in minggu]
    assert [x["hari"] for x in minggu if x["id"] == depan] == list(range(hari + 1, 8))
    # halaman depan tanpa login membaca hal yang sama, dan perk yang masih lama belum bocor
    simpan(db, bos, "Rahasia bulan depan", ekor=f", {TGL} + 20")
    anon = {"role": "anon"}
    assert db.sql("select count(*) from kk_perk", sebagai=anon) == [(str(len(minggu)),)]
    assert "Rahasia bulan depan" not in [x[0] for x in db.sql("select judul from kk_perk_daftar", sebagai=anon)]


def test_kuota_per_bulan(db, bos, kasir):
    ma, mb = db.member(A), db.member(B)
    p = simpan(db, bos, ekor=", null, null, 1")
    otomatis = simpan(db, bos, "Bonus", "tarikan_ekstra", ekor=", null, null, 1")
    # pemakaian bulan lalu tidak dihitung
    db.sql(f"insert into kk_perk_log(member_id, hari, perk_id, jenis) values ('{ma['sub']}', date_trunc('month', {TGL})::date - 1, {p}, 'kasir')")
    pakai(db, kasir, A, p)
    with pytest.raises(SqlError, match="sudah dipakai"):  # member yang sama: pesannya tetap "sudah dipakai"
        pakai(db, kasir, A, p)
    with pytest.raises(SqlError, match="Kuota"):
        pakai(db, kasir, B, p)
    assert [x["habis"] for x in baca(db, f"kk_perk_status('{B}')", kasir)["perks"]] == [True, False]
    klaim(db, kasir, ma)
    klaim(db, kasir, mb, "POS-2", "FGHJK23456")  # kuota habis: klaim tetap berhasil, tanpa bonus
    assert db.sql("select bonus_pulls from kk_members order by phone") == [("1",), ("0",)]
    assert {x["id"]: x["terpakai"] for x in baca(db, "kk_perk_semua()", bos)} == {p: 1, otomatis: 1}
    simpan(db, bos, id_=p, ekor=", null, null, 2")
    pakai(db, kasir, B, p)


def test_dua_kasir_bersamaan_tidak_lewat_kuota(db, bos, kasir):
    db.member(A), db.member(B)
    p = simpan(db, bos, ekor=", null, null, 1")
    galat = []

    def pertama():
        try:
            db.sql(f"begin; select kk_perk_pakai('{A}', null, {p}); select pg_sleep(3); commit;", sebagai=kasir)
        except SqlError as e:
            galat.append(e)
    t = threading.Thread(target=pertama)
    t.start()
    for _ in range(50):  # tunggu sampai kasir pertama memegang kuncinya
        if db.sql("select count(*) from pg_stat_activity where datname = current_database() and query like '%pg_sleep(3)%' and wait_event = 'PgSleep'") == [("1",)]:
            break
        time.sleep(0.05)
    else:
        pytest.fail("kasir pertama tidak sempat jalan")
    with pytest.raises(SqlError, match="Kuota"):
        pakai(db, kasir, B, p)
    t.join()
    assert galat == [] and db.sql("select count(*) from kk_perk_log") == [("1",)]


def test_formulir_lama_tetap_jalan(db, bos):
    db.sql("select kk_perk_set(1, 'upsize', 'Upsize gratis', 'a')", sebagai=bos)
    assert db.sql("select hari, jenis, judul, detail, aktif from kk_perk order by hari", sebagai=bos) == [("1", "upsize", "Upsize gratis", "a", "t")]
    p = simpan(db, bos, "Dua hari", hari="array[2,3]", ekor=", null, null, 5")
    db.sql("select kk_perk_set(3, 'poin_ganda', 'Poin ganda', '')", sebagai=bos)
    db.sql("select kk_perk_set(1, '')", sebagai=bos)
    assert db.sql("select hari, jenis, judul from kk_perk order by hari", sebagai=bos) == [("2", "upsize", "Dua hari"), ("3", "poin_ganda", "Poin ganda")]
    db.sql("select kk_perk_set(2, 'upsize', 'Ganti nama')", sebagai=bos)
    assert [(x["id"], x["judul"], x["kuota"]) for x in baca(db, "kk_perk_semua()", bos)][0] == (p, "Ganti nama", 5)


def test_batal_lalu_pasang_lagi(db, bos, kasir):
    ma = db.member(A)
    senin = f"date_trunc('week', {TGL})::date"
    a, b = simpan(db, bos, "Satu", hari="array[1,2]"), simpan(db, bos, "Dua", "poin_ganda", hari="array[1]")
    db.sql(f"insert into kk_perk_log(member_id, hari, perk_id, jenis) values ('{ma['sub']}', {senin}, {a}, 'kasir'), ('{ma['sub']}', {senin}, {b}, 'poin_ganda')")
    batal, pasang = [(AKAR / "kolam" / f).read_text(encoding="utf-8") for f in ("batal-perk.sql", "perk.sql")]
    db._psql(db.nama, batal)
    assert db.sql("select hari, jenis, judul from kk_perk order by hari") == [("1", "upsize", "Satu"), ("2", "upsize", "Satu")]
    assert db.sql("select jenis from kk_perk_log") == [("upsize",)]
    assert db.sql("select jsonb_array_length(pemakaian) from kk_perk_arsip") == [("2",)]
    assert db.sql("select count(*) from pg_proc where proname in ('kk_perk_semua','kk_perk_simpan','kk_perk_hapus','kk__perk_kini','kk__perk_catat','kk__perk_terpakai')") == [("0",)]
    db.sql(f"delete from kk_perk where hari = {KINI}")
    db.sql(f"insert into kk_perk(hari, jenis, judul) values ({KINI}, 'upsize', 'Versi lama')")
    assert baca(db, f"kk_perk_status('{A}')", kasir)["perk"]["judul"] == "Versi lama"
    db._psql(db.nama, pasang)
    db._psql(db.nama, pasang)  # aman diulang
    assert db.sql("select count(*) from kk_perk") == db.sql("select count(*) from kk_perk_daftar")
    assert db.sql("select l.jenis, d.jenis from kk_perk_log l join kk_perk_daftar d on d.id = l.perk_id") == [("kasir", "kasir")]
    assert baca(db, f"kk_perk_status('{A}')", kasir)["perks"][0]["judul"] == "Versi lama"
