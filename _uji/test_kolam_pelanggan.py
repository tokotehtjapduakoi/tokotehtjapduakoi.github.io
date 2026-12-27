"""Pelanggan gelombang A (kolam/pelanggan.sql): tahu dari mana, kritik, ulasan kunjungan kedua, Sahabat Kolam, misi, corong, biaya promo."""
import json

import pytest

from db import SqlError, aal2


def nyala(db, *keys):
    for k in keys:
        db.sql(f"update kk_program set value = 1 where key = '{k}'")


def kunjungan(db, m, hari_lalu, nota=None, total=25000):
    """Nota yang sudah diklaim member `hari_lalu` hari yang lalu (tanpa memicu trigger cap)."""
    nota = nota or f"N-{m['sub'][:6]}-{hari_lalu}"
    db.sql(f"insert into kk_receipts(nota, total, claimed_by, claimed_at) values "
           f"('{nota}', {total}, '{m['sub']}', now() - interval '{hari_lalu} days')")
    return nota


def saya(db, m):
    return json.loads(db.sql("select kk_pelanggan_saya()", sebagai=m)[0][0])


def pemilik(db):
    return aal2(db.user("pemilik@x.id", peran="pemilik"))


def test_semua_mati_secara_bawaan(db):
    m = db.member("6281400000001")
    kunjungan(db, m, 0)
    kunjungan(db, m, 3)
    s = saya(db, m)
    assert (s["tanya_tahu"], s["sahabat"], s["misi"], s["kritik_nota"], s["ulasan_url"], s["hadiah_baru"]) == (False, None, None, None, None, 0)
    with pytest.raises(SqlError, match="belum dibuka"):
        db.sql("select kk_kritik_kirim('N', 5, '')", sebagai=m)


def test_tahu_dari_sekali_dan_qr_asal_dari_daftar_resmi(db):
    nyala(db, "tahu_dari_aktif")
    m = db.member("6281400000001")
    assert saya(db, m)["tanya_tahu"] is True
    db.sql("select kk_tahu_dari_set('teman', 'cup')", sebagai=m)
    db.sql("select kk_tahu_dari_set('ig', 'meja')", sebagai=m)  # tidak menimpa
    assert db.sql(f"select tahu_dari, daftar_dari from kk_members where user_id = '{m['sub']}'") == [("teman", "cup")]
    assert saya(db, m)["tanya_tahu"] is False
    m2 = db.member("6281400000002")
    db.sql("select kk_tahu_dari_set('lewati', 'situs-jahat')", sebagai=m2)
    assert db.sql(f"select tahu_dari, daftar_dari from kk_members where user_id = '{m2['sub']}'") == [("lewati", None)]
    with pytest.raises(SqlError, match="tidak dikenal"):
        db.sql("select kk_tahu_dari_set('<script>', null)", sebagai=m2)


def test_kritik_hanya_nota_sendiri_sekali_dan_bisa_diralat_10_menit(db):
    nyala(db, "kritik_aktif")
    m, lain = db.member("6281400000001"), db.member("6281400000002")
    n = kunjungan(db, m, 0)
    assert saya(db, m)["kritik_nota"] == n
    with pytest.raises(SqlError, match="tidak ditemukan"):
        db.sql(f"select kk_kritik_kirim('{n}', 1, 'iseng')", sebagai=lain)
    db.sql(f"select kk_kritik_kirim('{n}', 2, 'Tehnya kemanisan')", sebagai=m)
    db.sql(f"select kk_kritik_kirim('{n}', 3, 'ralat')", sebagai=m)  # salah pencet
    assert db.sql(f"select bintang, isi from kk_kritik where nota = '{n}'") == [("3", "ralat")]
    assert saya(db, m)["kritik_nota"] is None
    db.sql(f"update kk_kritik set created_at = now() - interval '11 minutes' where nota = '{n}'")
    with pytest.raises(SqlError, match="sudah terkirim"):
        db.sql(f"select kk_kritik_kirim('{n}', 5, '')", sebagai=m)
    lama = kunjungan(db, m, 5)
    with pytest.raises(SqlError, match="tidak ditemukan"):
        db.sql(f"select kk_kritik_kirim('{lama}', 5, '')", sebagai=m)


def test_kritik_tidak_bisa_dibaca_member_dan_pemilik_lihat_tanpa_nomor(db):
    nyala(db, "kritik_aktif")
    m = db.member("6281400000001")
    n = kunjungan(db, m, 0)
    db.sql(f"select kk_kritik_kirim('{n}', 1, 'lama')", sebagai=m)
    with pytest.raises(SqlError):
        db.sql("select * from kk_kritik", sebagai=m)
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql("select kk_kritik_daftar()", sebagai=m)
    p = pemilik(db)
    (d,) = json.loads(db.sql("select kk_kritik_daftar()", sebagai=p)[0][0])
    assert d["bintang"] == 1 and "6281400000001" not in json.dumps(d)
    db.sql(f"select kk_kritik_selesai({d['id']})", sebagai=p)
    assert json.loads(db.sql("select kk_kritik_daftar()", sebagai=p)[0][0]) == []


def test_ulasan_mulai_kunjungan_kedua_sekali_dan_link_harus_google(db):
    nyala(db, "ulasan_aktif")
    p = pemilik(db)
    with pytest.raises(SqlError, match="link ulasan"):
        db.sql("select kk_ulasan_url_set('https://evil.example/g.page/r/x')", sebagai=p)
    url = "https://g.page/r/ABC123/review"
    db.sql(f"select kk_ulasan_url_set('{url}')", sebagai=p)
    m = db.member("6281400000001")
    kunjungan(db, m, 0)
    assert saya(db, m)["ulasan_url"] is None          # kunjungan pertama
    kunjungan(db, m, 0, nota="N-sama-hari")
    assert saya(db, m)["ulasan_url"] is None          # hari yang sama = 1 kunjungan
    kunjungan(db, m, 4)
    assert saya(db, m)["ulasan_url"] == url
    db.sql("select kk_ulasan_tutup()", sebagai=m)
    assert saya(db, m)["ulasan_url"] is None


def test_sahabat_5_kunjungan_90_hari_tenggang_dan_hadiah_sekali(db):
    nyala(db, "sahabat_aktif")
    db.sql("update kk_program set value = 3 where key = 'sahabat_tarikan'")
    m = db.member("6281400000001")
    for h in (1, 10, 20, 30):
        kunjungan(db, m, h)
    s = saya(db, m)
    assert (s["sahabat"]["ya"], s["sahabat"]["kunjungan"], s["hadiah_baru"]) == (False, 4, 0)
    kunjungan(db, m, 40)
    s = saya(db, m)
    assert (s["sahabat"]["ya"], s["hadiah_baru"]) == (True, 3)
    assert saya(db, m)["hadiah_baru"] == 0  # tidak dobel
    assert db.sql(f"select bonus_pulls from kk_members where user_id = '{m['sub']}'") == [("3",)]
    # kunjungan lama keluar dari jendela 90 hari, tapi masih masa tenggang
    db.sql(f"update kk_receipts set claimed_at = claimed_at - interval '80 days' where claimed_by = '{m['sub']}' and nota like '%-40'")
    assert saya(db, m)["sahabat"]["ya"] is True
    db.sql(f"update kk_members set sahabat_sampai = current_date - 1 where user_id = '{m['sub']}'")
    assert saya(db, m)["sahabat"]["ya"] is False


def test_misi_datang_dua_kali_minggu_ini_sekali(db):
    nyala(db, "misi_aktif")
    m = db.member("6281400000001")
    hari = db.sql("select extract(isodow from (now() at time zone 'Asia/Makassar'))::int")[0][0]
    if hari == "1":
        pytest.skip("Senin: belum ada hari kedua dalam minggu ini")
    kunjungan(db, m, 0)
    s = saya(db, m)
    assert s["misi"][0]["kode"] == "dua_kali" and s["misi"][0]["selesai"] is False
    kunjungan(db, m, 1)
    s = saya(db, m)
    assert s["misi"][0]["selesai"] is True and s["hadiah_baru"] == 1
    assert saya(db, m)["hadiah_baru"] == 0


def test_corong_dan_biaya_promo_khusus_pemilik(db):
    m = db.member("6281400000001")
    kunjungan(db, m, 0)
    kunjungan(db, m, 2)
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql("select kk_corong()", sebagai=m)
    p = pemilik(db)
    c = json.loads(db.sql("select kk_corong(2)", sebagai=p)[0][0])
    assert len(c["minggu"]) == 2
    total = sum(w["nota"] for w in c["minggu"])
    assert total == 2 and sum(w["daftar"] for w in c["minggu"]) == 1
    assert sum(w["balik"] for w in c["minggu"]) == 1
    # biaya: voucher dipakai bulan ini × biaya per voucher
    db.sql(f"insert into kk_exchanges(member_id, kind, item, points, code, used_at) values "
           f"('{m['sub']}', 'bonus', 'Es teh gratis · kartu pertama', 0, 'TK-AAAAA', now()),"
           f"('{m['sub']}', 'bonus', 'Es teh gratis · ajak teman', 0, 'TK-BBBBB', now())")
    db.sql("select kk_biaya_promo_set('Es teh gratis', 5000)", sebagai=p)
    db.sql("select kk_anggaran_promo_set(20000)", sebagai=p)
    b = json.loads(db.sql("select kk_biaya_promo()", sebagai=p)[0][0])
    assert (b["total"], b["persen"]) == (10000, 50)
    assert {"item": "Es teh gratis", "dipakai": 2, "biaya": 5000} in b["baris"]
    admin = aal2(db.user("admin@x.id", peran="admin"))
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql("select kk_biaya_promo()", sebagai=admin)


def test_anggaran_hanya_lewat_fungsi_pemilik(db):
    p, m = pemilik(db), db.member("6281400000001")
    kru, admin = db.user("kasir@x.id", peran="kasir"), aal2(db.user("admin@x.id", peran="admin"))
    db.sql("select kk_anggaran_promo_set(20000)", sebagai=p)
    n = int(db.sql("select count(*) from kk_program")[0][0])
    for siapa in ({"role": "anon"}, m, kru, admin):
        baca = dict(db.sql("select key, value from kk_program", sebagai=siapa))
        assert "promo_anggaran_bulan" not in baca
        assert len(baca) == n - 1 and "gacha_ur_permil" in baca  # aturan lain tetap terbaca
    assert json.loads(db.sql("select kk_biaya_promo()", sebagai=p)[0][0])["anggaran"] == 20000


def test_pengaturan_hanya_kunci_yang_diizinkan(db):
    p = pemilik(db)
    db.sql("select kk_pelanggan_set('kritik_aktif', 1)", sebagai=p)
    with pytest.raises(SqlError, match="tidak diatur"):
        db.sql("select kk_pelanggan_set('gacha_ur_permil', 999)", sebagai=p)
    with pytest.raises(SqlError, match="tidak wajar"):
        db.sql("select kk_pelanggan_set('sahabat_tarikan', 500)", sebagai=p)
    m = db.member("6281400000001")
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql("select kk_pelanggan_set('kritik_aktif', 0)", sebagai=m)
