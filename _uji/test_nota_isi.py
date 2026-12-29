"""kasir/nota-isi.sql: keadaan pesanan untuk pemegang kode nota, ajakan ulasan sekali per member, sakelar hanya pemilik."""
import json

import pytest

from db import AKAR, SqlError
from test_pos_checkout import KODE, toko  # noqa: F401

ANON = {"role": "anon"}
SEMUA = ("antrean", "booth", "ulasan", "story", "lagi", "ramai", "salah")
K2, K3 = "BCDEF23456", "CDEFG23456"


def nyala(db, *k):
    db.sql("alter table pos_notas disable trigger pos_nota_lock")  # uji memundurkan jam nota; aslinya nota terkunci
    db.sql(f"update kk_program set value = 1 where key = any(array{[f'nota_{x}_aktif' for x in k]})")


def hidup(db, kode=KODE, siapa=ANON):
    v = db.sql(f"select pos_nota_hidup($k${kode}$k$)", sebagai=siapa)[0][0]
    return json.loads(v) if v else None


def jual(toko, kode=KODE, menit=0, **k):
    r = toko.checkout(toko.payload(code=kode, **k))
    if menit:
        toko.db.sql(f"update pos_notas set client_at = client_at - interval '{menit} minutes' where id = '{r['id']}'")
    return r["id"]


def tandai(db, nota, state):
    db.sql(f"insert into pos_order_states(nota_id, state) values ('{nota}', '{state}') on conflict (nota_id) do update set state = excluded.state")


def klaim(db, nota, m, *kartu):
    db.sql(f"update kk_receipts set claimed_by = '{m['sub']}', claimed_at = now() where pos_nota_id = '{nota}'")
    for c in kartu:
        db.sql(f"insert into kk_pulls(member_id, nota, card_id, tier) select '{m['sub']}', r.nota, c.id, c.tier from kk_receipts r, kk_cards c "
               f"where r.pos_nota_id = '{nota}' and c.id = '{c}'")


def test_bawaan_mati_dan_kode_salah_tanpa_petunjuk(db, toko):
    jual(toko)
    assert hidup(db) == {"aktif": False, "salah": False}
    nyala(db, *SEMUA)
    for salah in ("ZZZZZ99999", "", "' or 1=1 --", "ABCDE-2345"):
        assert hidup(db, salah) is None
    assert db.sql("select pos_nota_hidup(null)", sebagai=ANON) == [(None,)]


def test_antre_siap_diambil_dan_hitungan_di_depan(db, toko):
    nyala(db, *SEMUA)
    a, b, c = jual(toko, K2, 6), jual(toko, K3, 5), jual(toko)
    h = hidup(db)
    assert (h["keadaan"], h["depan"], h["lama"]) == ("dibuat", 2, False)
    no = db.sql(f"select no from pos_notas where id = '{c}'")[0][0]
    assert h["nomor"] == int(no.split("-")[1])
    tandai(db, a, "siap")
    assert hidup(db)["depan"] == 1 and hidup(db, K2)["keadaan"] == "siap"
    tandai(db, c, "diambil")
    h = hidup(db)
    assert (h["keadaan"], h["nomor"], h["depan"]) == ("diambil", None, None)
    # jawaban tidak memuat apa pun tentang orang lain
    assert set(h) == {"aktif", "keadaan", "nomor", "depan", "lama", "booth", "ulasan", "story", "story_min", "kartu", "lagi", "ramai", "salah"}
    assert b


def test_lupa_ditandai_dan_lewat_empat_jam(db, toko):
    nyala(db, "antrean")
    x = jual(toko, menit=40)
    assert hidup(db)["lama"] is True
    db.sql(f"update pos_notas set client_at = now() - interval '5 hours' where id = '{x}'")
    h = hidup(db)
    assert (h["keadaan"], h["nomor"], h["lama"]) == ("lewat", None, False)


def test_nota_booth_saja_dan_nota_batal(db, toko):
    nyala(db, *SEMUA)
    lama = jual(toko, K2, 3)
    x = jual(toko)
    db.sql("update pos_items set category = 'Booth'")
    h = hidup(db)
    assert (h["keadaan"], h["nomor"]) == ("tanpa_minum", None)
    db.sql("update pos_items set category = 'Minuman'")
    assert hidup(db)["depan"] == 1 and lama
    db.sql(f"update pos_notas set status = 'batal' where id = '{x}'")
    assert hidup(db) is None


def test_booth_tutup_tidak_diajak(db, toko):
    nyala(db, "antrean", "booth")
    jual(toko)
    assert hidup(db)["booth"] is True
    db.sql("update booth_settings set maintenance = true")
    assert hidup(db)["booth"] is False


def test_kartu_terbaik_milik_pengklaim_saja(db, toko):
    nyala(db, *SEMUA)
    m, lain = db.member("6281700000001"), db.member("6281700000002")
    x = jual(toko)
    assert hidup(db)["kartu"] is None
    klaim(db, x, lain, "tjap")
    klaim(db, x, m, "sanke", "api", "kohaku")
    assert hidup(db)["kartu"] == {"id": "api", "nama": "Koi Api"}
    db.sql("delete from kk_pulls where card_id = 'api'")
    assert hidup(db)["kartu"] == {"id": "sanke", "nama": "Koi Sanke"}


def test_ulasan_sekali_per_member(db, toko):
    nyala(db, *SEMUA)
    url = "https://g.page/r/contoh/review"
    db.sql(f"insert into kk_teks values ('ulasan_url', '{url}')")
    m = db.member("6281700000001")
    a, b = jual(toko, K2), jual(toko)
    assert hidup(db)["ulasan"] is None  # belum diklaim: belum tahu siapa
    klaim(db, a, m), klaim(db, b, m)
    assert hidup(db)["ulasan"] == url
    db.sql(f"select pos_nota_ulasan('{KODE}', false)", sebagai=ANON)
    assert hidup(db)["ulasan"] == url and hidup(db, K2)["ulasan"] is None  # tetap di nota itu, tidak di nota lain
    db.sql(f"select pos_nota_ulasan('{K2}', true)", sebagai=ANON)  # nota lain tidak mengubah apa pun
    assert hidup(db)["ulasan"] == url
    db.sql(f"select pos_nota_ulasan('{KODE}', true)", sebagai=ANON)
    assert hidup(db)["ulasan"] is None
    assert db.sql("select ulasan_at is not null from kk_members") == [("t",)]  # Kolam juga tidak bertanya lagi


def test_ulasan_mati_tidak_menandai_member(db, toko):
    nyala(db, "antrean")
    m = db.member("6281700000001")
    klaim(db, jual(toko), m)
    db.sql(f"select pos_nota_ulasan('{KODE}', true)", sebagai=ANON)
    db.sql("select pos_nota_ulasan('ZZZZZ99999', true)", sebagai=ANON)
    assert db.sql("select count(*) from kk_members where ulasan_at is not null") == [("0",)]


def test_sakelar_hanya_pemilik_dua_langkah(db, toko):
    for siapa in (toko.kasir, {**toko.pemilik, "aal": "aal1"}, db.member("6281700000001"), ANON):
        with pytest.raises(SqlError):
            db.sql("select pos_nota_isi_set('nota_story_aktif', true)", sebagai=siapa)
    db.sql("select pos_nota_isi_set('nota_story_aktif', true)", sebagai=toko.pemilik)
    assert db.sql("select value from kk_program where key = 'nota_story_aktif'") == [("1",)]
    for k in ("'promo_aktif', true", "'nota_story_aktif', null", "null, true"):
        with pytest.raises(SqlError, match="tidak dikenal"):
            db.sql(f"select pos_nota_isi_set({k})", sebagai=toko.pemilik)
    for f in ("pos__nota_dari_kode('x')", "pos__nota_booth_saja(null)"):
        with pytest.raises(SqlError, match="permission denied"):
            db.sql(f"select {f}", sebagai=ANON)


def test_pasang_ulang_dan_batal(db, toko):
    nyala(db, "antrean")
    jual(toko)
    sql = (AKAR / "kasir" / "nota-isi.sql").read_text(encoding="utf-8")
    db._psql(db.nama, sql)
    assert hidup(db)["aktif"] is True  # dipasang ulang: sakelar pemilik tidak kembali mati
    db._psql(db.nama, (AKAR / "kasir" / "batal-nota-isi.sql").read_text(encoding="utf-8"))
    with pytest.raises(SqlError):
        hidup(db)
    db._psql(db.nama, sql)
