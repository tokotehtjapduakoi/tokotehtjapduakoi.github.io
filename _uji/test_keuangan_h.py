"""Keuangan gelombang (h) (kolam/keuangan-h.sql): Kenari pemasukan dari Pesanan & Uang Kenari, papan tagihan pemasok,
pisah belanja, janji uang masuk, penjelas selisih kecil, sakelar."""
import json

import pytest

from db import SqlError, aal2
from test_pos_checkout import Toko

FUNGSI = ["keu_kenari_omzet_set(current_date, 1)", "keu_papan()", "keu_utang_lunas(1)", "keu_papan_bayar(1, 1)",
          "keu_pisah_simpan('{}')", "keu_janji_daftar()", "keu_janji_simpan('Bu X', 1, current_date)",
          "keu_janji_selesai(1, 'masuk')", "keu_kas_alasan(null, 'lain')", "keu_awas()", "keu_sakelar_set('papan', true)"]


def j(db, q, siapa):
    return json.loads(db.sql(f"select {q}", sebagai=siapa)[0][0])


def nyala(db, p, *nama):
    for n in nama:
        j(db, f"keu_sakelar_set('{n}', true)", p)


@pytest.fixture
def toko(db):
    return Toko(db)


def test_hanya_pemilik(db, toko):
    admin = aal2(db.user("admin@x.id", peran="kasir"))
    db.sql(f"update kk_staff set role = 'admin', modules = array['booth','cek'] where user_id = '{admin['sub']}'")
    for siapa in (toko.kasir, admin, {**toko.pemilik, "aal": "aal1"}, db.member("6281200000009")):
        for f in FUNGSI:
            with pytest.raises(SqlError, match="Khusus pemilik"):
                db.sql(f"select {f}", sebagai=siapa)
    for t in ("keu_janji", "keu_kenari_omzet"):
        with pytest.raises(SqlError, match="permission denied"):
            db.sql(f"select * from {t}", sebagai=toko.kasir)


def test_bawaan_mati(db, toko):
    p = toko.pemilik
    s = j(db, "keu_settings_get()", p)
    assert not any(s[k] for k in ("papan_nyala", "pisah_nyala", "janji_nyala", "selisih_nyala"))
    for q, pesan in (("keu_papan()", "Papan tagihan belum"), ("keu_janji_daftar()", "Janji uang masuk belum"),
                     ("keu_pisah_simpan('{}')", "Pisah belanja belum"), ("keu_kas_alasan(null, 'lain')", "Penjelas selisih belum")):
        with pytest.raises(SqlError, match=pesan):
            db.sql(f"select {q}", sebagai=p)
    assert j(db, "keu_awas()", p) == []
    assert j(db, "keu_sakelar_set('dokumen', true)", p)["dokumen_nyala"] is True   # sakelar lama tetap jalan


def test_kenari_omzet_dari_pesanan(db, toko):
    p = toko.pemilik
    j(db, """keu_acara_simpan('{"nama":"Nikah A","tanggal":"2026-11-10","honor_kru":500000,"bahan":200000}')""", p)
    g = j(db, "keu_gabungan('2026-11-01')", p)
    assert g["kenari"]["omzet_kosong"] is True and g["kenari"]["untung"] == -700000 and g["kenari"]["biaya"] == 700000
    a = j(db, "keu_kenari_omzet_set('2026-11-15', 3000000)", p)
    assert a["omzet"][0] == {"bulan": "2026-11", "jumlah": 3000000, "sumber": "Pesanan & Uang Kenari"}
    j(db, "keu_kenari_omzet_set('2026-11-01', 3500000)", p)           # isi ulang = timpa, bukan dobel
    g = j(db, "keu_gabungan('2026-11-01')", p)
    assert g["kenari"]["omzet"] == 3500000 and g["kenari"]["untung"] == 2800000 and not g["kenari"]["omzet_kosong"]
    assert g["total_omzet"] == g["koi"]["omzet"] + 3500000
    with pytest.raises(SqlError, match="Bulan tidak wajar"):
        db.sql("select keu_kenari_omzet_set(current_date + 40, 1)", sebagai=p)
    with pytest.raises(SqlError, match="Jumlah tidak wajar"):
        db.sql("select keu_kenari_omzet_set('2026-11-01', -1)", sebagai=p)
    j(db, "keu_kenari_omzet_set('2026-11-01', null)", p)              # kosongkan
    assert j(db, "keu_gabungan('2026-11-01')", p)["kenari"]["omzet_kosong"] is True


def test_acara_lama_tidak_diubah(db, toko):
    p = toko.pemilik
    db.sql("insert into keu_acara(nama, tanggal, nilai, dp, honor_kru) values ('Lama', '2026-10-01', 5000000, 1000000, 100000)")
    aid = db.sql("select id from keu_acara where nama = 'Lama'")[0][0]
    j(db, f"""keu_acara_simpan('{{"id":{aid},"nama":"Lama","tanggal":"2026-10-01","honor_kru":200000}}')""", p)
    assert tuple(map(int, db.sql(f"select nilai, dp, honor_kru from keu_acara where id = {aid}")[0])) == (5000000, 1000000, 200000)


def test_papan_tagihan(db, toko):
    p = toko.pemilik
    nyala(db, p, "papan")
    j(db, "keu_utang_tambah('Toko es', 100000, current_date - 2)", p)
    j(db, "keu_utang_tambah('Gas Pak Udin', 50000, current_date + 3)", p)
    j(db, "keu_utang_tambah('Toko cup', 300000, current_date + 30)", p)
    b = j(db, "keu_papan()", p)
    assert [x["pihak"] for x in b["lewat"]] == ["Toko es"] and [x["pihak"] for x in b["minggu"]] == ["Gas Pak Udin"]
    assert [x["pihak"] for x in b["nanti"]] == ["Toko cup"] and b["lunas"] == []
    es = b["lewat"][0]["id"]
    b = j(db, f"keu_papan_bayar({es}, 40000)", p)
    assert b["lewat"][0]["sisa"] == 60000
    with pytest.raises(SqlError, match="melebihi sisa"):
        db.sql(f"select keu_papan_bayar({es}, 70000)", sebagai=p)
    b = j(db, f"keu_utang_lunas({es})", p)
    assert b["lewat"] == [] and b["lunas"][0]["pihak"] == "Toko es"
    with pytest.raises(SqlError, match="sudah lunas"):
        db.sql(f"select keu_utang_lunas({es})", sebagai=p)
    j(db, "keu_utang_tambah('Toko es', 10000, current_date - 1)", p)
    assert [x["kunci"] for x in j(db, "keu_awas()", p)] == ["pemasok"]


def test_pisah_belanja(db, toko):
    p = toko.pemilik
    nyala(db, p, "pisah")
    awal = j(db, "keu_kas_status()", p)["saldo"]
    isi = {"total": 300000, "ket": "Pasar pagi", "baris": [{"ke": "koi", "jumlah": 150000}, {"ke": "kenari", "jumlah": 100000},
                                                          {"ke": "rumah", "jumlah": 50000}]}
    r = j(db, f"keu_pisah_simpan($j${json.dumps(isi)}$j$)", p)
    assert r["saldo"] == awal - 300000 and r["pisah"] == {"koi": 150000, "kenari": 100000, "rumah": 50000}
    assert int(db.sql("select bahan from keu_acara where nama = 'Belanja: Pasar pagi'")[0][0]) == 100000
    assert j(db, "keu_pinjam_daftar()", p)["usaha_ke_pribadi"] == 50000
    # hanya bagian Koi yang jadi biaya Koi
    assert int(db.sql("select count(*) from keu_kas where jenis = 'belanja_usaha' and jumlah = 150000")[0][0]) == 1
    assert int(db.sql("select count(*) from keu_kas where jenis = 'keluar_lain'")[0][0]) == 2
    for salah, pesan in (({**isi, "total": 299000}, "harus sama dengan total"),
                         ({**isi, "baris": [{"ke": "koi", "jumlah": 300000}]}, "2 atau 3 bagian"),
                         ({**isi, "baris": [{"ke": "koi", "jumlah": 200000}, {"ke": "toko", "jumlah": 100000}]}, "tidak dikenal"),
                         ({**isi, "baris": [{"ke": "koi", "jumlah": 300100}, {"ke": "rumah", "jumlah": -100}]}, "lebih dari 0"),
                         ({**isi, "ket": ""}, "minimal 2 huruf")):
        with pytest.raises(SqlError, match=pesan):
            db.sql(f"select keu_pisah_simpan($j${json.dumps(salah)}$j$)", sebagai=p)
    assert j(db, "keu_kas_status()", p)["saldo"] == awal - 300000      # yang gagal tidak menyimpan setengah


def test_janji_uang_masuk(db, toko):
    p = toko.pemilik
    nyala(db, p, "janji")
    d = j(db, "keu_janji_simpan('Bu Sari', 750000, current_date - 1, 'DP tenda')", p)
    assert d[0]["lewat"] is True and "Bu Sari" in d[0]["wa"] and "750.000" in d[0]["wa"]
    d = j(db, "keu_janji_simpan('Pak Budi', 200000, current_date + 2)", p)
    assert [x["nama"] for x in d] == ["Bu Sari", "Pak Budi"] and d[1]["wa"] is None
    assert [x["kunci"] for x in j(db, "keu_awas()", p)] == ["janji"]
    for q, pesan in (("keu_janji_simpan('X', 1, current_date)", "2 sampai 60"), ("keu_janji_simpan('Bu X', 0, current_date)", "Jumlah"),
                     ("keu_janji_simpan('Bu X', 1, null)", "Tanggal"), (f"keu_janji_selesai({d[0]['id']}, 'apa')", "Cara")):
        with pytest.raises(SqlError, match=pesan):
            db.sql(f"select {q}", sebagai=p)
    d = j(db, f"keu_janji_selesai({d[0]['id']}, 'masuk')", p)
    assert [x["nama"] for x in d] == ["Pak Budi"] and j(db, "keu_awas()", p) == []


def test_penjelas_selisih(db, toko):
    p = toko.pemilik
    nyala(db, p, "selisih")
    j(db, """keu_settings_set('{"kas_awal":1000000}')""", p)
    saldo = j(db, "keu_kas_status()", p)["saldo"]
    j(db, f"keu_kas_hitung({saldo - 15000})", p)
    r = j(db, "keu_kas_alasan(null, 'lupa')", p)
    assert r["saldo"] == saldo - 15000                                   # alasan tidak mengubah angka
    ket = db.sql("select ket from keu_kas where jenis = 'hitung' order by id desc limit 1")[0][0]
    assert ket.endswith("alasan: belanja kecil lupa dicatat")
    j(db, "keu_kas_alasan(null, 'salah_hitung')", p)                    # ganti alasan, tidak menumpuk
    ket = db.sql("select ket from keu_kas where jenis = 'hitung' order by id desc limit 1")[0][0]
    assert ket.count("alasan:") == 1 and ket.endswith("salah hitung")
    with pytest.raises(SqlError, match="Alasan tidak dikenal"):
        db.sql("select keu_kas_alasan(null, 'hilang')", sebagai=p)
    j(db, f"keu_kas_hitung({saldo - 15000 + 50000})", p)
    with pytest.raises(SqlError, match="sampai Rp20.000"):
        db.sql("select keu_kas_alasan(null, 'lain')", sebagai=p)


def test_batal_bersih(db, toko):
    from pathlib import Path
    p = toko.pemilik
    nyala(db, p, "pisah")
    isi = {"total": 20000, "ket": "Es", "baris": [{"ke": "koi", "jumlah": 10000}, {"ke": "rumah", "jumlah": 10000}]}
    j(db, f"keu_pisah_simpan($j${json.dumps(isi)}$j$)", p)
    saldo = j(db, "keu_kas_status()", p)["saldo"]
    db.sql((Path(__file__).parent.parent / "kolam" / "batal-keuangan-h.sql").read_text(encoding="utf-8"))
    assert j(db, "keu_kas_status()", p)["saldo"] == saldo
    assert "papan_nyala" not in j(db, "keu_settings_get()", p)
    assert "piutang" in j(db, "keu_acara_daftar()", p)                   # versi f kembali
