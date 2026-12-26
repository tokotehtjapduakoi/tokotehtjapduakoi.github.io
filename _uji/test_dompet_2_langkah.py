"""Dompet: akun yang sudah memasang verifikasi 2 langkah harus memasukkan kodenya; akun yang belum memasang tetap seperti biasa."""
import uuid

import pytest

from db import AKAR, Db, SqlError, aal2


@pytest.fixture
def dompet(cluster):
    nama = "dompet_" + uuid.uuid4().hex[:8]
    Db._buat(nama)
    Db._psql(nama, "create publication supabase_realtime")
    for f in ("_uji/supabase_tiruan.sql", "dompet/schema.sql", "dompet/migrasi-2.sql", "dompet/migrasi-3.sql", "dompet/migrasi-4.sql",
              "dompet/migrasi-5.sql"):
        Db._psql(nama, (AKAR / f).read_text(encoding="utf-8"))
    return Db(nama)


def test_kode_wajib_hanya_setelah_dipasang(dompet):
    d, papa = dompet, dompet.user("papa@uji.id")
    hh = d.sql("select create_household('Rumah', 'Papa')", sebagai=papa)[0][0]
    tambah = (f"insert into transactions(household_id, book, kind, amount, category) "
              f"values ('{hh}', 'keluarga', 'keluar', 1000, 'Makan')")
    lihat = "select (select count(*) from transactions), (select count(*) from households), (select count(*) from members)"
    d.sql(tambah, sebagai=papa)
    assert [int(x) for x in d.sql(lihat, sebagai=papa)[0]] == [1, 1, 1]

    # pendaftaran yang belum dibuktikan tidak boleh mengunci pemilik
    d.sql(f"insert into auth.mfa_factors(user_id, status) values ('{papa['sub']}', 'unverified')")
    assert int(d.sql(lihat, sebagai=papa)[0][0]) == 1

    d.sql("update auth.mfa_factors set status = 'verified'")
    assert [int(x) for x in d.sql(lihat, sebagai=papa)[0]] == [0, 0, 0]
    with pytest.raises(SqlError, match="row-level security"):
        d.sql(tambah, sebagai=papa)
    with pytest.raises(SqlError, match="anggota penuh"):
        d.sql(f"select set_member_role('{papa['sub']}', 'penuh')", sebagai=papa)
    d.sql(tambah, sebagai=aal2(papa))
    assert [int(x) for x in d.sql(lihat, sebagai=aal2(papa))[0]] == [2, 1, 1]

    # HP hilang: faktor dihapus dari dasbor Supabase, akun terbuka lagi dengan sandi saja
    d.sql("delete from auth.mfa_factors")
    assert int(d.sql(lihat, sebagai=papa)[0][0]) == 2


def test_faktor_orang_lain_tidak_berpengaruh(dompet):
    d, papa, mama = dompet, dompet.user("papa@uji.id"), dompet.user("mama@uji.id")
    d.sql("select create_household('Rumah', 'Papa')", sebagai=papa)
    d.sql(f"insert into auth.mfa_factors(user_id, status) values ('{mama['sub']}', 'verified')")
    assert int(d.sql("select count(*) from households", sebagai=papa)[0][0]) == 1
    assert int(d.sql("select count(*) from households", sebagai=aal2(mama))[0][0]) == 0


def test_pembatal(dompet):
    d, papa = dompet, dompet.user("papa@uji.id")
    d.sql("select create_household('Rumah', 'Papa')", sebagai=papa)
    d.sql(f"insert into auth.mfa_factors(user_id, status) values ('{papa['sub']}', 'verified')")
    for f in ("dompet/batal-migrasi-5.sql", "dompet/batal-migrasi-4.sql"):
        Db._psql(d.nama, (AKAR / f).read_text(encoding="utf-8"))
    assert int(d.sql("select count(*) from households", sebagai=papa)[0][0]) == 1


def test_baris_anggota_sendiri(dompet):
    """Sesi tanpa kode tidak bisa mengubah apa pun di barisnya; peran dan rumah tangga tidak pernah bisa diubah langsung."""
    d, papa = dompet, dompet.user("papa@uji.id")
    d.sql("select create_household('Rumah', 'Papa')", sebagai=papa)
    nama = lambda: d.sql("select display_name from members")[0][0]
    for ubah in ("role = 'lihat'", "household_id = gen_random_uuid()", "user_id = gen_random_uuid()"):
        with pytest.raises(SqlError, match="permission denied"):
            d.sql(f"update members set {ubah}", sebagai=papa)
    d.sql(f"insert into auth.mfa_factors(user_id, status) values ('{papa['sub']}', 'verified')")
    d.sql("update members set display_name = 'A' where user_id = auth.uid()", sebagai=papa)
    assert nama() == "Papa", "dengan where"
    d.sql("update members set display_name = 'B'", sebagai=papa)
    assert nama() == "Papa", "tanpa where"
    d.sql("update members set display_name = 'C' where user_id = auth.uid()", sebagai=aal2(papa))
    assert nama() == "C"
