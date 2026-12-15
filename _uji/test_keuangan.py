"""Keuangan pemilik gelombang (a)+(b) (kolam/keuangan.sql): privasi, kas di tangan, laba rugi, tutup buku."""
import json

import pytest

from db import SqlError, aal2
from test_pos_checkout import Toko
from test_pos_shift import Laci

FUNGSI = ["keu_settings_get()", "keu_settings_set('{}')", "keu_kas_status()", "keu_kas_catat('setor', 1000)",
          "keu_kas_hitung(0)", "keu_kas_hapus(1)", "keu_laba_rugi()", "keu_tutup_buku('2020-01-01')",
          "keu_biaya_tambah('2020-01-01', 'sewa', 1000)", "keu_biaya_hapus(1)", "keu_mingguan()"]


def j(db, q, siapa):
    return json.loads(db.sql(f"select {q}", sebagai=siapa)[0][0])


def ambil_laci(db, laci, jumlah):
    """Pemilik mengambil uang dari laci di Kasir (fungsi milik Kasir, hanya dipakai)."""
    foto = laci.foto(laci.pemilik, f"kas-{laci.n + 1}")
    db.sql(f"select pos_cash_move('ambil', {jumlah}, 'Ambil ke tangan', $f${foto}$f$)", sebagai=laci.pemilik)


@pytest.fixture
def laci(db):
    return Laci(db)


def test_hanya_pemilik_dua_langkah(db, laci):
    admin = aal2(db.user("admin@x.id", peran="kasir"))
    db.sql(f"update kk_staff set role = 'admin', modules = array['kolam','booth','cek','mahjong'] where user_id = '{admin['sub']}'")
    for siapa in (laci.a, admin, {**laci.pemilik, "aal": "aal1"}, db.member("6281200000009")):
        for f in FUNGSI:
            with pytest.raises(SqlError, match="Khusus pemilik"):
                db.sql(f"select {f}", sebagai=siapa)
    for t in ("keu_settings", "keu_kas", "keu_biaya", "keu_tutup"):
        with pytest.raises(SqlError, match="permission denied"):
            db.sql(f"select * from {t}", sebagai=laci.a)
    # anon tidak punya hak eksekusi sama sekali
    assert db.sql("select has_function_privilege('anon', 'public.keu_laba_rugi(date)', 'execute')") == [("f",)]


def test_kas_di_tangan_empat_jalan_dan_hitung(db, laci):
    laci.buka(laci.a, 100000)
    p = laci.pemilik
    assert j(db, "keu_kas_status()", p)["saldo"] == 0
    ambil_laci(db, laci, 300000)
    s = j(db, "keu_kas_status()", p)
    assert s["saldo"] == 300000 and s["riwayat"][0]["jenis"] == "ambil_laci"
    j(db, "keu_kas_catat('belanja_kecil', 20000, 'Es batu')", p)
    j(db, "keu_kas_catat('setor', 200000)", p)
    s = j(db, "keu_kas_catat('balik_laci', 30000, 'modal kembalian')", p)
    assert s["saldo"] == 50000
    s = j(db, "keu_kas_hitung(45000)", p)
    assert s["selisih_baru"] == -5000 and s["saldo"] == 45000 and s["hitung_terakhir"]["selisih"] == -5000
    j(db, "keu_settings_set('{\"batas_kas\": 40000}')", p)
    assert j(db, "keu_kas_status()", p)["lewat_batas"] is True
    # salah pencet → hapus
    idx = j(db, "keu_kas_status()", p)["riwayat"]
    setor = next(r for r in idx if r["jenis"] == "setor")
    assert j(db, f"keu_kas_hapus({setor['id']})", p)["saldo"] == 245000
    for q, pesan in (("keu_kas_catat('setor', 0)", "tidak wajar"), ("keu_kas_catat('curi', 5)", "tidak dikenal"),
                     ("keu_kas_catat('setor', 5, '', 'orang/lain.jpg')", "Foto bukti"),
                     ("keu_kas_catat('setor', 5, '', null, current_date + 2)", "masa depan")):
        with pytest.raises(SqlError, match=pesan):
            db.sql(f"select {q}", sebagai=p)


def test_mulai_hitung_baru_tidak_menghapus_riwayat(db, laci):
    laci.buka(laci.a, 100000)
    ambil_laci(db, laci, 100000)
    j(db, "keu_kas_catat('setor', 60000)", laci.pemilik)
    j(db, "keu_settings_set('{\"kas_awal\": 25000}')", laci.pemilik)
    assert j(db, "keu_kas_status()", laci.pemilik)["saldo"] == 25000
    assert db.sql("select count(*) from keu_kas") == [("1",)]


def test_laba_rugi_hitungan(db):
    t = Toko(db)
    t.checkout(t.payload())          # 2 × 15.000 tunai (payload bawaan Toko)
    p = t.pemilik
    j(db, "keu_settings_set('{\"gaji_pemilik\": 5000, \"cadangan_pct\": 10, \"pbjt_pct\": 10}')", p)
    j(db, "keu_biaya_tambah(current_date, 'sewa', 3000, 'sewa karavan')", p)
    j(db, "keu_kas_catat('belanja_kecil', 1000, 'Gas')", p)
    r = j(db, "keu_laba_rugi()", p)
    assert r["omzet"] == 30000 and r["pbjt"] == 3000 and r["biaya"] == {"sewa": 3000} and r["belanja_kas"] == 1000
    bersih = (r["untung_kotor"] - r["promo"] - r["gaji_kru"] - r["pengeluaran_kasir"] - r["belanja_kas"] - 3000
              - r["qris"] - r["pbjt"] - r["pph"])
    assert r["untung_bersih"] == bersih
    assert r["tetap_di_usaha"] == bersih - 5000 - r["cadangan"]
    assert r["cadangan"] == max(round(bersih * 0.10), 0)
    assert r["lalu"]["omzet"] == 0 and len(r["biaya_rinci"]) == 1


def test_tutup_buku_mengunci_bulan(db, laci):
    p = laci.pemilik
    with pytest.raises(SqlError, match="sudah lewat"):
        db.sql("select keu_tutup_buku(current_date)", sebagai=p)
    lalu = "(date_trunc('month', current_date) - interval '1 month')::date"
    j(db, f"keu_biaya_tambah({lalu}, 'listrik_air', 7000)", p)
    r = j(db, f"keu_tutup_buku({lalu})", p)
    assert r["ditutup"] and r["biaya"] == {"listrik_air": 7000}
    for q in (f"keu_biaya_tambah({lalu}, 'sewa', 1)", f"keu_tutup_buku({lalu})",
              f"keu_kas_catat('setor', 5, '', null, {lalu})"):
        with pytest.raises(SqlError, match="sudah ditutup"):
            db.sql(f"select {q}", sebagai=p)
    bid = db.sql("select id from keu_biaya")[0][0]
    with pytest.raises(SqlError, match="sudah ditutup"):
        db.sql(f"select keu_biaya_hapus({bid})", sebagai=p)


def test_pengaturan_divalidasi(db, laci):
    p = laci.pemilik
    for isi, pesan in (('{"gaji": 1}', "tidak dikenal"), ('{"gaji_pemilik": "satu"}', "angka"),
                       ('{"cadangan_pct": 90}', "batas wajar"), ('[1]', "tidak sah")):
        with pytest.raises(SqlError, match=pesan):
            db.sql(f"select keu_settings_set('{isi}')", sebagai=p)
    assert j(db, "keu_settings_get()", p)["modal_kembalian"] == 100000


def test_mingguan(db, laci):
    m = j(db, "keu_mingguan()", laci.pemilik)
    assert set(m) == {"omzet", "omzet_lalu", "untung_kotor", "untung_kotor_lalu", "kas_di_tangan"}
