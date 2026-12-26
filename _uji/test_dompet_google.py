"""Dompet migrasi-6: hanya sesi Google anggota yang membuka data; sandi, tautan email, dan orang asing ditolak."""
import uuid

import pytest

from db import AKAR, Db, SqlError, aal2

LIHAT = "select (select count(*) from transactions), (select count(*) from households), (select count(*) from members)"


def lewat(klaim, *cara):
    return {**klaim, "amr": [{"method": c, "timestamp": 1} for c in cara]}


def sql(d, nama):
    Db._psql(d.nama, (AKAR / "dompet" / nama).read_text(encoding="utf-8"))


def sesi(d, siapa, cara):
    d.sql(f"with s as (insert into auth.sessions(user_id) values ('{siapa['sub']}') returning id) "
          f"insert into auth.mfa_amr_claims(session_id, authentication_method) select id, '{cara}' from s")


@pytest.fixture
def rumah(cluster):
    nama = "dompet_" + uuid.uuid4().hex[:8]
    Db._buat(nama)
    Db._psql(nama, "create publication supabase_realtime")
    for f in ("_uji/supabase_tiruan.sql", "dompet/schema.sql", "dompet/migrasi-2.sql", "dompet/migrasi-3.sql",
              "dompet/migrasi-4.sql", "dompet/migrasi-5.sql"):
        Db._psql(nama, (AKAR / f).read_text(encoding="utf-8"))
    Db._psql(nama, "create table if not exists auth.sessions(id uuid primary key default gen_random_uuid(), user_id uuid);"
                   "create table if not exists auth.mfa_amr_claims(session_id uuid, authentication_method text)")
    d = Db(nama)
    papa, mama = d.user("papa@uji.id"), d.user("mama@uji.id")
    hh = d.sql("select create_household('Rumah', 'Papa')", sebagai=papa)[0][0]
    d.sql(f"insert into transactions(household_id, book, kind, amount, category) values ('{hh}', 'keluarga', 'keluar', 1000, 'Makan')", sebagai=papa)
    return d, papa, mama, hh


def gabung(d, mama, hh):
    kode = d.sql(f"select invite_code from households where id = '{hh}'")[0][0]
    d.sql(f"select join_household('{kode}', 'Mama')", sebagai=lewat(mama, "oauth"))


def test_menolak_dipasang_terlalu_cepat(rumah):
    d, papa, mama, hh = rumah
    sesi(d, papa, "oauth")
    with pytest.raises(SqlError, match="Pasangan belum gabung"):
        sql(d, "migrasi-6.sql")
    gabung(d, mama, hh)
    sesi(d, mama, "password")
    with pytest.raises(SqlError, match="belum masuk lewat Google"):
        sql(d, "migrasi-6.sql")
    assert int(d.sql(LIHAT, sebagai=lewat(papa, "password"))[0][0]) == 1, "gagal memasang tidak boleh mengunci siapa pun"


def test_hanya_google_anggota(rumah):
    d, papa, mama, hh = rumah
    gabung(d, mama, hh)
    sesi(d, papa, "oauth"), sesi(d, mama, "oauth")
    sql(d, "migrasi-6.sql")
    angka = lambda k: [int(x) for x in d.sql(LIHAT, sebagai=k)[0]]
    for siapa in (papa, mama):
        assert angka(lewat(siapa, "oauth")) == [1, 1, 2], "catatan lama yang sama, bukan akun baru yang kosong"
        for cara in ("password", "otp", "recovery", "magiclink", "invite"):
            assert angka(lewat(siapa, cara)) == [0, 0, 0], cara
        assert angka(siapa) == [0, 0, 0], "tanpa amr"
        # tahu sandi lalu memasang kode 2 langkah sendiri: tetap tertutup
        assert angka(aal2(lewat(siapa, "password", "totp"))) == [0, 0, 0]
    tulis = f"insert into transactions(household_id, book, kind, amount, category) values ('{hh}', 'keluarga', 'keluar', 5, 'x')"
    with pytest.raises(SqlError, match="row-level security"):
        d.sql(tulis, sebagai=lewat(papa, "password"))
    d.sql(tulis, sebagai=lewat(papa, "oauth"))
    # 2 langkah tetap berlaku kalau dipasang
    d.sql(f"insert into auth.mfa_factors(user_id, status) values ('{papa['sub']}', 'verified')")
    assert angka(lewat(papa, "oauth"))[0] == 0
    assert angka(aal2(lewat(papa, "oauth", "totp")))[0] == 2


def test_orang_asing_dengan_google(rumah):
    d, papa, mama, hh = rumah
    gabung(d, mama, hh)
    sesi(d, papa, "oauth"), sesi(d, mama, "oauth")
    sql(d, "migrasi-6.sql")
    asing = lewat(d.user("asing@uji.id"), "oauth")
    assert [int(x) for x in d.sql(LIHAT, sebagai=asing)[0]] == [0, 0, 0]
    assert not d.sql("select join_household('SALAH1', 'X')", sebagai=asing)[0][0]
    with pytest.raises(SqlError, match="permission denied"):
        d.sql("select create_household('Baru', 'X')", sebagai=asing)
    assert [int(x) for x in d.sql(LIHAT, sebagai=asing)[0]] == [0, 0, 0]


def test_pembatal(rumah):
    d, papa, mama, hh = rumah
    awal = d.sql("select pg_get_functiondef('public.sudah_2_langkah()'::regprocedure)")
    gabung(d, mama, hh)
    sesi(d, papa, "oauth"), sesi(d, mama, "oauth")
    sql(d, "migrasi-6.sql")
    sql(d, "batal-migrasi-6.sql")
    assert d.sql("select pg_get_functiondef('public.sudah_2_langkah()'::regprocedure)") == awal
    assert int(d.sql(LIHAT, sebagai=lewat(papa, "password"))[0][0]) == 1
