"""Isi Website (isi/setup.sql): draf, terbit, riwayat, kembalikan. Isi karangan."""
import json
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import pytest

from db import AKAR, SqlError, aal2

WA = {"kontak": {"wa": "6281234567890"}}
PEMILIK = ("select isi_draf('koi')", "select isi_draf_simpan('koi', '{}', 0)", "select isi_terbitkan('koi', 0)", "select isi_riwayat('koi')",
           "select isi_kembalikan('koi', 1)")


@pytest.fixture
def bos(db):
    return aal2(db.user("bos@x.id", peran="pemilik"))


def p(db, siapa, q):
    return json.loads(db.sql("select " + q, sebagai=siapa)[0][0])


def baca(db):
    return p(db, {"role": "anon"}, "isi_baca('koi')")


def simpan(db, bos, isi, dari=None):
    if dari is None:
        dari = p(db, bos, "isi_draf('koi')")["no"]
    return p(db, bos, f"isi_draf_simpan('koi', $j${json.dumps(isi)}$j$, {dari})")["no"]


def terbit(db, bos, isi):
    return p(db, bos, f"isi_terbitkan('koi', {simpan(db, bos, isi)})")["versi"]


def nanti(**k):
    return (datetime.now(timezone.utc) + timedelta(**k)).isoformat(timespec="seconds")


def kabar(**k):
    return {"pengumuman": {"nyala": True, "judul": "Libur dulu", "sampai": nanti(days=3), "tempat": ["beranda"], **k}}


def test_selain_pemilik_ditolak(db, bos):
    terbit(db, bos, WA)
    admin = db.user("adm@x.id", peran="kasir")
    db.sql(f"select kk_set_peran('{admin['sub']}', 'admin', '[\"booth\",\"cek\"]')", sebagai=bos)
    for siapa in (aal2(db.user("tamu@x.id")), aal2(db.user("kasir@x.id", peran="kasir")), aal2(admin), {**bos, "aal": "aal1"}):
        for q in PEMILIK:
            with pytest.raises(SqlError, match="Khusus pemilik"):
                db.sql(q, sebagai=siapa)
    for siapa in ({"role": "anon"}, {"role": "service_role"}):
        for q in PEMILIK:
            with pytest.raises(SqlError, match="permission denied"):
                db.sql(q, sebagai=siapa)
    for siapa in ({"role": "anon"}, bos):  # tabel dan fungsi dalam tertutup, juga untuk pemilik
        for q in ("select * from isi_situs", "select * from isi_versi", "select * from isi_kolom", "delete from isi_versi",
                  "select isi__versi_baru('koi', '{}', null)", "select isi__terbit('koi')", "select isi__buka('koi', true)"):
            with pytest.raises(SqlError, match="permission denied"):
                db.sql(q, sebagai=siapa)
    assert baca(db) == {"versi": 1, "isi": WA}


def test_draf_tidak_terlihat_sampai_terbit(db, bos):
    assert baca(db) == {"versi": 0, "isi": {}}
    no = simpan(db, bos, WA)
    assert baca(db) == {"versi": 0, "isi": {}}
    d = p(db, bos, "isi_draf('koi')")
    assert d["isi"] == WA and d["belum_terbit"] == ["kontak.wa"] and d["no"] == no and d["oleh"]
    assert next(k for k in d["kolom"] if k["kolom"] == "wa")["nama"] == "Nomor WhatsApp"
    assert p(db, bos, f"isi_terbitkan('koi', {no})") == {"versi": 1, "baru": True}
    assert p(db, bos, f"isi_terbitkan('koi', {no})") == {"versi": 1, "baru": False}  # ketukan kedua
    assert baca(db) == {"versi": 1, "isi": WA} and len(p(db, bos, "isi_riwayat('koi')")) == 1


def test_dua_hp_bersamaan(db, bos):
    awal = p(db, bos, "isi_draf('koi')")["no"]
    lain = {"kontak": {"instagram": "koi.uji"}}
    no = simpan(db, bos, WA, awal)
    assert simpan(db, bos, WA, awal) == no  # jawaban pertama hilang karena sinyal, HP yang sama mengirim lagi
    with pytest.raises(SqlError, match="HP lain"):
        simpan(db, bos, lain, awal)
    with pytest.raises(SqlError, match="sudah berubah"):
        db.sql(f"select isi_terbitkan('koi', {awal})", sebagai=bos)

    def coba(nama):
        try:
            return simpan(db, bos, {"kontak": {"instagram": nama}}, no)
        except SqlError as e:
            assert "HP lain" in str(e)
    with ThreadPoolExecutor(4) as ex:
        assert sum(x is not None for x in ex.map(coba, ["a.uji", "b.uji", "c.uji", "d.uji"])) == 1


def test_riwayat_menyebut_siapa_dan_dari_apa_ke_apa(db, bos):
    terbit(db, bos, WA)
    terbit(db, bos, {"kontak": {"wa": "6289999999999", "tiktok": "koi_uji"}})
    r = p(db, bos, "isi_riwayat('koi')")
    assert [x["id"] for x in r] == [2, 1] and r[0]["oleh"] and r[0]["pada"] and r[0]["dikembalikan_dari"] is None
    assert r[0]["perubahan"] == [
        {"kunci": "kontak.wa", "nama": "Nomor WhatsApp", "sebelum": "6281234567890", "sesudah": "6289999999999", "sekarang": "6289999999999"},
        {"kunci": "kontak.tiktok", "nama": "Akun TikTok", "sebelum": None, "sesudah": "koi_uji", "sekarang": "koi_uji"}]
    assert r[1]["perubahan"][0]["sekarang"] == "6289999999999"  # baris lama menyebut isi yang tayang saat ini


def test_kembalikan_membatalkan_baris_itu_saja(db, bos):
    terbit(db, bos, WA)
    salah = terbit(db, bos, {"kontak": {"wa": "6289999999999"}})
    terbit(db, bos, {"kontak": {"wa": "6289999999999", "instagram": "koi.uji"}})  # perubahan lain sesudahnya
    assert p(db, bos, f"isi_kembalikan('koi', {salah})") == {"versi": 4, "baru": True}
    benar = {"kontak": {"wa": "6281234567890", "instagram": "koi.uji"}}
    assert baca(db) == {"versi": 4, "isi": benar}
    d = p(db, bos, "isi_draf('koi')")
    assert d["isi"] == benar and d["belum_terbit"] == []  # nomor yang salah tidak ikut terbit lagi lewat draf
    assert p(db, bos, f"isi_kembalikan('koi', {salah})") == {"versi": 4, "baru": False}  # ketukan kedua
    assert p(db, bos, "isi_riwayat('koi')")[0]["dikembalikan_dari"] == salah
    p(db, bos, "isi_kembalikan('koi', 4)")  # pengembalian pun bisa dikembalikan
    assert baca(db)["isi"]["kontak"] == {"wa": "6289999999999", "instagram": "koi.uji"}
    with pytest.raises(SqlError, match="Riwayat itu tidak ada"):
        db.sql("select isi_kembalikan('koi', 99)", sebagai=bos)


def test_kembalikan_baris_pertama_ke_bawaan(db, bos):
    v = terbit(db, bos, WA)
    p(db, bos, f"isi_kembalikan('koi', {v})")
    assert baca(db) == {"versi": 2, "isi": {}}


def test_kembalikan_tidak_membuang_draf_yang_sedang_ditulis(db, bos):
    terbit(db, bos, WA)
    v = terbit(db, bos, {"kontak": {"wa": "6289999999999"}})
    simpan(db, bos, {"kontak": {"wa": "6287777777777", "tiktok": "koi_uji"}})
    p(db, bos, f"isi_kembalikan('koi', {v})")
    assert baca(db)["isi"] == WA
    assert p(db, bos, "isi_draf('koi')")["isi"] == {"kontak": {"wa": "6287777777777", "tiktok": "koi_uji"}}


@pytest.mark.parametrize("isi, pesan", [
    ([], "tidak terbaca"), ({"kontak": 1}, "tidak terbaca"), ({"asing": {"a": "b"}}, "tidak dikenal"), ({"kontak": {"qris": "x"}}, "tidak dikenal"),
    ({"kontak": {"wa": 628}}, "jenis isian salah"), ({"kontak": {"wa": None}}, "jenis isian salah"), ({"pengumuman": {"judul": "x" * 41}}, "terlalu panjang"),
    ({"pengumuman": {"judul": "<b>Libur</b>"}}, "tidak bisa dipakai"), ({"pengumuman": {"isi": "satu\ndua"}}, "tidak bisa dipakai"),
    ({"pengumuman": {"jenis": "promo"}}, "pilihan tidak dikenal"), ({"pengumuman": {"tempat": ["kasir"]}}, "pilihan tidak dikenal"),
    ({"pengumuman": {"tempat": ["menu", "menu"]}}, "pilihan tidak dikenal"), ({"pengumuman": {"nyala": "ya"}}, "jenis isian salah")])
def test_draf_ditolak(db, bos, isi, pesan):
    with pytest.raises(SqlError, match=pesan):
        simpan(db, bos, isi)


@pytest.mark.parametrize("isi, pesan", [
    ({"kontak": {"wa": "0812"}}, "Nomor WhatsApp belum benar"), ({"kontak": {"wa": " "}}, "Nomor WhatsApp belum diisi"), ({"kontak": {"instagram": "a b"}}, "belum benar"),
    *[({"kontak": {"gofood": t}}, "salin tautan") for t in (
        "javascript:alert(1)", "http://gofood.link/a", "https://gofood.link.jahat.com/a", "https://gofood.link@jahat.com", "https://jahat.com/gofood.link",
        "https://jahatgofood.co.id/a", "https://gofood.link\\@jahat.com", "https://gofood.link:8080/a", "https://gofood.link/a b", "//gofood.link/a")],
    (kabar(judul=" "), "Judul pengumuman"), (kabar(tempat=[]), "Pilih tempat"), (kabar(sampai=""), "kapan pengumuman berhenti"),
    (kabar(sampai=nanti(days=-1)), "sudah lewat"), (kabar(sampai=nanti(days=61)), "paling lama 60 hari"), (kabar(mulai=nanti(days=5)), "berhenti sebelum mulai"),
    (kabar(sampai="infinity"), "tanggal belum benar"), (kabar(sampai="2030-02-31T10:00Z"), "tanggal belum benar")])
def test_terbit_ditolak_tapi_draf_tersimpan(db, bos, isi, pesan):
    no = simpan(db, bos, isi)
    with pytest.raises(SqlError, match=pesan):
        db.sql(f"select isi_terbitkan('koi', {no})", sebagai=bos)
    assert baca(db)["versi"] == 0


def test_isi_yang_benar_terbit(db, bos):
    isi = kabar(isi="Buka lagi Sabtu, ya. \"Teh\" & roti menunggu.", jenis="libur", mulai="", tempat=["beranda", "menu", "kolam"])
    isi["kontak"] = {**WA["kontak"], "gofood": "https://www.gofood.co.id/samarinda", "grabfood": "", "tiktok": "koi_uji", "wa_pesan_umum": ""}
    terbit(db, bos, isi)
    assert baca(db)["isi"] == isi


def test_kembalikan_tetap_bisa_walau_pengumumannya_sudah_lewat(db, bos):
    terbit(db, bos, kabar())
    db.sql("update isi_versi set isi = jsonb_set(isi, '{pengumuman,sampai}', '\"2026-01-01T00:00Z\"')")
    v = terbit(db, bos, WA)
    p(db, bos, f"isi_kembalikan('koi', {v})")
    assert baca(db)["isi"]["pengumuman"]["judul"] == "Libur dulu"


def test_pasang_ulang_dan_batal(db, bos):
    terbit(db, bos, WA)
    setup, batal = ((AKAR / "isi" / f).read_text(encoding="utf-8") for f in ("setup.sql", "batal.sql"))
    db.sql(setup)
    assert baca(db) == {"versi": 1, "isi": WA}
    db.sql(batal)
    db.sql(batal)
    assert db.sql("select count(*) from pg_proc where proname like 'isi\\_%' and pronamespace = 'public'::regnamespace") == [("0",)]
    db.sql(setup)
    assert baca(db) == {"versi": 1, "isi": WA}


def test_google_kerja(db, bos):
    """isi/google-kerja.sql: satu sakelar baru, hak ubah tetap hanya pemilik dengan langkah kedua."""
    with pytest.raises(SqlError, match="tidak dikenal"):
        simpan(db, bos, {"masuk": {"google": False}})
    for _ in range(2):  # aman diulang
        db._psql(db.nama, (AKAR / "isi" / "google-kerja.sql").read_text(encoding="utf-8"))
    with pytest.raises(SqlError):
        simpan(db, bos, {"masuk": {"google": "mati"}})
    for siapa in ({"role": "anon"}, db.user("kasir3@x.id", peran="kasir"), aal2(db.user("admin3@x.id", peran="admin")), {**bos, "aal": "aal1"}):
        with pytest.raises(SqlError):
            simpan(db, siapa, {"masuk": {"google": False}}, 0)
    terbit(db, bos, {"masuk": {"google": False}})
    assert baca(db)["isi"] == {"masuk": {"google": False}}


def test_toko_buka(db, bos):
    """isi/toko-buka.sql: satu sakelar baru, hak ubah tetap hanya pemilik dengan langkah kedua."""
    with pytest.raises(SqlError, match="tidak dikenal"):
        simpan(db, bos, {"toko": {"segera": False}})
    for _ in range(2):
        db._psql(db.nama, (AKAR / "isi" / "toko-buka.sql").read_text(encoding="utf-8"))
    for siapa in ({"role": "anon"}, db.user("kasir2@x.id", peran="kasir"), aal2(db.user("admin2@x.id", peran="admin")), {**bos, "aal": "aal1"}):
        with pytest.raises(SqlError):
            simpan(db, siapa, {"toko": {"segera": False}}, 0)
    for salah in ("false", 0, None):
        with pytest.raises(SqlError):
            simpan(db, bos, {"toko": {"segera": salah}})
    terbit(db, bos, {"toko": {"segera": False}})
    assert baca(db)["isi"] == {"toko": {"segera": False}}
