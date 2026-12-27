"""Paket Sambutan + perk mingguan (kolam/sambutan.sql). Di templat uji keduanya dimatikan; tiap uji menyalakan sendiri."""
import json

import pytest

from db import SqlError, aal2

KODE = "ABCDE23456"


def nyalakan_sambutan(db, sampai="20991231"):
    db.sql(f"update kk_program set value = {sampai} where key = 'sambutan_sampai'")


def perk_hari_ini(db, jenis):
    """Perk aktif untuk hari ini (WITA), apa pun harinya."""
    db.sql("update kk_perk_daftar set dihapus = now()")
    db.sql(f"insert into kk_perk_daftar(hari, jenis, judul) values "
           f"(array[extract(isodow from now() at time zone 'Asia/Makassar')::int], '{'kasir' if jenis == 'upsize' else jenis}', 'Uji')")


def nota(db, kasir, nama="POS-1", kode=KODE, total=45000):
    db.sql("insert into kk_receipts(nota, total, created_by, code_hash, expires_at) values ("
           f"'{nama}', {total}, '{kasir['sub']}', encode(extensions.digest('{kode}','sha256'),'hex'), now() + interval '2 hours')")


def member_baris(db, m):
    return db.sql(f"select bank, bonus_pulls, sambutan_at is not null from kk_members where user_id = '{m['sub']}'")[0]


def test_sambutan_sekali_saat_daftar(db):
    nyalakan_sambutan(db)
    m = db.member("6281200000001")
    assert member_baris(db, m) == ("10", "1", "t")
    assert db.sql(f"select qty from kk_inventory where member_id = '{m['sub']}' and card_id = 'kohaku'") == [("1",)]
    assert db.sql(f"select count(*) from kk_collection where member_id = '{m['sub']}'") == [("1",)]
    # baris member di-update (mis. ganti nama) tidak memberi lagi
    db.sql(f"update kk_members set nickname = 'X' where user_id = '{m['sub']}'")
    assert member_baris(db, m) == ("10", "1", "t")
    s = json.loads(db.sql("select kk_perk_saya()", sebagai=m)[0][0])["sambutan"]
    assert s["poin"] == 10 and s["tarikan"] == 1 and s["kartu"] is True


def test_sambutan_lewat_batas_waktu_atau_mati(db):
    nyalakan_sambutan(db, "20200101")
    m = db.member("6281200000001")
    assert member_baris(db, m) == ("0", "0", "f")
    nyalakan_sambutan(db, "0")
    m2 = db.member("6281200000002")
    assert member_baris(db, m2) == ("0", "0", "f")


def test_nomor_sama_tidak_bisa_daftar_dua_kali(db):
    nyalakan_sambutan(db)
    db.member("6281200000001")
    with pytest.raises(SqlError):
        db.member("6281200000001")
    assert db.sql("select count(*), sum(bank) from kk_members") == [("1", "10")]


def test_tarikan_ekstra_sekali_per_hari(db):
    perk_hari_ini(db, "tarikan_ekstra")
    kasir = db.user("kasir@x.id", peran="kasir")
    m = db.member("6281200000001")
    nota(db, kasir)
    nota(db, kasir, "POS-2", "FGHJK23456")
    assert db.sql("select kk_claim_code('ABCDE-23456')->>'status'", sebagai=m) == [("ok",)]
    assert db.sql("select kk_claim_code('FGHJK-23456')->>'status'", sebagai=m) == [("ok",)]
    assert member_baris(db, m)[1] == "1"
    assert json.loads(db.sql("select kk_perk_saya()", sebagai=m)[0][0])["dipakai"] is True


def test_poin_ganda_menambah_poin_sebanyak_tarikan(db):
    perk_hari_ini(db, "poin_ganda")
    kasir = db.user("kasir@x.id", peran="kasir")
    m = db.member("6281200000001")
    nota(db, kasir, total=45000)  # 2 tarikan
    db.sql("select kk_claim_code('ABCDE-23456')", sebagai=m)
    assert member_baris(db, m)[0] == "2"


def test_perk_mati_tidak_memberi(db):
    kasir = db.user("kasir@x.id", peran="kasir")
    m = db.member("6281200000001")
    nota(db, kasir)
    db.sql("select kk_claim_code('ABCDE-23456')", sebagai=m)
    assert member_baris(db, m)[:2] == ("0", "0")


def test_upsize_ditandai_kasir_sekali(db):
    perk_hari_ini(db, "upsize")
    kasir = db.user("kasir@x.id", peran="kasir")
    m = db.member("6281200000001")
    st = json.loads(db.sql("select kk_perk_status('6281200000001')", sebagai=kasir)[0][0])
    assert st["perk"]["jenis"] == "upsize" and st["dipakai"] is False
    db.sql("select kk_perk_pakai('6281200000001', 'POS-9')", sebagai=kasir)
    with pytest.raises(SqlError, match="sudah dipakai"):
        db.sql("select kk_perk_pakai('6281200000001')", sebagai=kasir)
    with pytest.raises(SqlError, match="Khusus kasir"):
        db.sql("select kk_perk_pakai('6281200000001')", sebagai=m)
    assert json.loads(db.sql("select kk_perk_saya()", sebagai=m)[0][0])["dipakai"] is True


def test_upsize_bukan_hari_perk_atau_perk_otomatis(db):
    kasir = db.user("kasir@x.id", peran="kasir")
    db.member("6281200000001")
    with pytest.raises(SqlError, match="tidak ada perk"):
        db.sql("select kk_perk_pakai('6281200000001')", sebagai=kasir)
    perk_hari_ini(db, "poin_ganda")
    with pytest.raises(SqlError, match="otomatis"):
        db.sql("select kk_perk_pakai('6281200000001')", sebagai=kasir)


def test_pengaturan_khusus_pemilik(db):
    bos = aal2(db.user("bos@x.id", peran="pemilik"))
    kasir = aal2(db.user("kasir@x.id", peran="kasir"))
    db.sql("select kk_program_set('sambutan_poin', 8)", sebagai=bos)
    assert db.sql("select value from kk_program where key = 'sambutan_poin'") == [("8",)]
    db.sql("update kk_perk_daftar set aktif = true")
    db.sql("select kk_perk_set(2, 'tarikan_ekstra', 'Selasa seru', '')", sebagai=bos)
    db.sql("select kk_perk_set(1, '')", sebagai=bos)
    assert db.sql("select hari, jenis from kk_perk order by hari") == [("2", "tarikan_ekstra"), ("3", "poin_ganda"), ("4", "tarikan_ekstra")]
    for q in ("select kk_program_set('sambutan_poin', 50)", "select kk_perk_set(2, 'upsize', 'x')"):
        with pytest.raises(SqlError, match="Khusus pemilik"):
            db.sql(q, sebagai=kasir)
    with pytest.raises(SqlError, match="Khusus pemilik"):  # pemilik tanpa kode 2 langkah
        db.sql("select kk_program_set('sambutan_poin', 5)", sebagai={**bos, "aal": "aal1"})
    with pytest.raises(SqlError, match="tidak diatur"):
        db.sql("select kk_program_set('ajak_maks_per_bulan', 99)", sebagai=bos)
    with pytest.raises(SqlError, match="tidak wajar"):
        db.sql("select kk_program_set('sambutan_poin', 500)", sebagai=bos)


def test_tarikan_bonus_tercatat_per_asal(db):
    nyalakan_sambutan(db)
    perk_hari_ini(db, "tarikan_ekstra")
    kasir = db.user("kasir@x.id", peran="kasir")
    m = db.member("6281200000001")
    nota(db, kasir)
    db.sql("select kk_claim_code('ABCDE-23456')", sebagai=m)
    db.sql("update kk_members set bonus_pulls = bonus_pulls + 1 where phone = '6281200000001'")  # bonus posting
    for _ in range(3):
        db.sql("select kk_pull_bonus()", sebagai=m)
    assert db.sql("select nota from kk_pulls where nota not like 'POS-%' order by id") == [("SAMBUTAN",), ("PERK-TARIKAN",), ("BONUS-POSTING",)]
    assert member_baris(db, m)[1] == "0"
    with pytest.raises(SqlError, match="Tidak ada tarikan bonus"):
        db.sql("select kk_pull_bonus()", sebagai=m)


def test_poin_ganda_satu_nota_tidak_dobel(db):
    perk_hari_ini(db, "poin_ganda")
    kasir = db.user("kasir@x.id", peran="kasir")
    m = db.member("6281200000001")
    nota(db, kasir, total=45000)
    db.sql("select kk_claim_code('ABCDE-23456')", sebagai=m)
    assert db.sql("select kk_claim_code('ABCDE-23456')->>'status'", sebagai=m) == [("used",)]  # klaim ulang nota sama
    assert member_baris(db, m)[0] == "2"
    assert db.sql("select count(*) from kk_perk_log") == [("1",)]
