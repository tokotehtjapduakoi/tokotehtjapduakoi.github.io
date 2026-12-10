"""Tahap 20: biaya promo = HPP minuman gratis (voucher TK- ditukar di Kasir) + tester + tiket booth gratis, dibanding anggaran."""
from decimal import Decimal

import pytest

from db import AKAR, Db, SqlError
from test_pos_stok import H, Stok, j, kode_acak


@pytest.fixture
def stok(db):
    s = Stok(db)
    s.template(s.vid, "14")
    for b in s.daftar():
        db.sql(f"select pos_stock_in({b['id']}, 1000, 30000, null, null)", sebagai=s.pemilik)
    m = db.member("6281200000077")
    db.sql(f"insert into kk_members(user_id, phone, nickname) values ('{m['sub']}', '6281200000077', 'Mem') on conflict (user_id) do nothing")
    s.mem = m
    return s


def voucher(db, stok, item, kind="bonus"):
    if kind == "bonus":
        return db.sql(f"select kk__give_bonus('{stok.mem['sub']}', $i${item}$i$)")[0][0]
    return db.sql(f"insert into kk_exchanges(member_id, kind, item, points, cards, code) values ('{stok.mem['sub']}', 'hadiah', "
                  f"$i${item}$i$, 30, '{{}}'::jsonb, kk__voucher_code()) returning code")[0][0]


def jual_voucher(stok, kode, qty=2):
    return stok.checkout(stok.payload(lines=[{"variant_id": stok.vid, "qty": qty}], total=15000 * (qty - 1),
                                      cash_received=15000 * (qty - 1), code=kode_acak(), voucher_code=kode))


def hpp(db, stok):
    return Decimal(db.sql(f"select pos__hpp_variant({stok.vid})")[0][0])


def lap(db, stok, dari=H, sampai=H):
    return j(db, f"select pos_promo_report({dari}, {sampai})", stok.pemilik)


def test_voucher_per_sumber_dan_tester(db, stok):
    jual_voucher(stok, voucher(db, stok, "Teh Tarik Tjap Dua Koi SIZE M gratis · kartu cap"))
    jual_voucher(stok, voucher(db, stok, "Es teh gratis · ajak Budi"))
    jual_voucher(stok, voucher(db, stok, "1 minuman SIZE M gratis", kind="hadiah"))
    jual_voucher(stok, voucher(db, stok, "Es teh gratis · Mahjong Koi"))
    skm = stok.bahan("SKM Tiga Sapi")
    foto = stok.foto_baru(stok.kasir, "waste")
    db.sql(f"select pos_waste_record(null, {skm}, 20, 'tester', null, '{foto}')", sebagai=stok.kasir)
    r = lap(db, stok)
    per = {x["sumber"]: (x["n"], x["value"]) for x in r["sumber"]}
    satu = round(hpp(db, stok))
    assert per["cap"] == per["ajak"] == per["tukar_poin"] == per["mahjong"] == (1, satu)
    c = Decimal(db.sql(f"select cost_per_unit from pos_ingredients where id = {skm}")[0][0])
    assert per["tester"] == (1, round(20 * c))
    assert r["total"] == sum(v for _, v in per.values()) and r["omzet"] == 4 * 15000
    assert (Decimal(str(r["budget_pct"])), r["budget"]) == (4, 2400)
    assert r["status"] == ("merah" if r["total"] > 2400 else "kuning" if r["total"] >= 1920 else "ok")
    assert r["pct_omzet"] == pytest.approx(round(r["total"] * 100 / 60000, 1))


def test_penjualan_biasa_bukan_promo(db, stok):
    stok.jual(stok.vid, 3)
    r = lap(db, stok)
    assert (r["total"], r["sumber"], r["status"]) == (0, [], "ok") and r["omzet"] == 45000


def test_anggaran_bisa_diubah_dan_status(db, stok):
    jual_voucher(stok, voucher(db, stok, "Es teh gratis · bonus posting"), qty=11)  # omzet 150.000
    db.sql("select pos_promo_set(50, 1500)", sebagai=stok.pemilik)
    r = lap(db, stok)
    assert (r["budget"], r["struk_hpp"], r["status"]) == (75000, 1500, "ok")
    assert r["sumber"][0]["sumber"] == "posting"
    db.sql("select pos_promo_set(0, 0)", sebagai=stok.pemilik)
    assert lap(db, stok)["status"] == "merah"  # ada biaya promo tapi anggaran 0
    with pytest.raises(SqlError, match="0 sampai 50 persen"):
        db.sql("select pos_promo_set(60, 0)", sebagai=stok.pemilik)
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql(f"select pos_promo_report({H}, {H})", sebagai=stok.kasir)


def test_tiket_booth_gratis_dihitung_per_struk(db, stok):
    db.sql("select pos_promo_set(4, 2000)", sebagai=stok.pemilik)
    db.sql("insert into booth_tickets(code, method, status, used_at) values ('ABCDEF', 'voucher', 'dipakai', now()), "
           "('ABCDEG', 'voucher', 'siap', null), ('ABCDEH', 'qris', 'dipakai', now())")
    per = {x["sumber"]: (x["n"], x["value"]) for x in lap(db, stok)["sumber"]}
    assert per == {"booth_voucher": (1, 2000)}


def test_batal_lalu_jalankan_ulang(db, stok):
    Db._psql(db.nama, (AKAR / "kasir" / "batal-tahap20.sql").read_text())
    with pytest.raises(SqlError):
        db.sql(f"select pos_promo_report({H}, {H})", sebagai=stok.pemilik)
    Db._psql(db.nama, (AKAR / "kasir" / "setup.sql").read_text())
    assert lap(db, stok)["total"] == 0


# ---------- Tahap 21 ----------
def es_teh(db):
    return int(db.sql("select v.id from pos_variants v join pos_items i on i.id = v.item_id where i.name = 'Es teh (hadiah)'")[0][0])


def test_es_teh_hadiah_hanya_lewat_voucher_dan_tersembunyi(db, stok):
    v = es_teh(db)
    assert db.sql(f"select count(*) from pos_recipes where variant_id = {v}") == [("0",)]  # belum ada bahan menu lain
    Db._psql(db.nama, (AKAR / "kasir" / "setup.sql").read_text())  # seperti produksi: resep teh tarik sudah ada
    assert {r[0] for r in db.sql(f"select i.name from pos_recipes r join pos_ingredients i on i.id = r.ingredient_id where r.variant_id = {v}")}         == {"Konsentrat teh", "Gula cair", "Es batu 14 oz", "Cup 14 oz set"}  # resep perkiraan, tanpa bahan baru
    menu = j(db, "select pos_public_menu()", {"role": "anon"})
    assert all(i["category"] != "Hadiah" for i in menu["items"])
    assert all(i["category"] != "Hadiah" for i in j(db, "select pos_public_order_menu()", {"role": "anon"}))
    kode = voucher(db, stok, "Es teh gratis · ajak Budi")
    stok.checkout(stok.payload(lines=[{"variant_id": v, "qty": 1}, {"variant_id": stok.vid, "qty": 1}], total=15000,
                               cash_received=15000, code=kode_acak(), voucher_code=kode))
    per = {x["sumber"]: (x["n"], x["value"]) for x in lap(db, stok)["sumber"]}
    assert per["ajak"] == (1, round(Decimal(db.sql(f"select pos__hpp_variant({v})")[0][0])))
    with pytest.raises(SqlError, match="hanya untuk voucher"):
        stok.checkout(stok.payload(lines=[{"variant_id": v, "qty": 1}], total=5000, cash_received=5000, code=kode_acak()))


def tester(db, stok, siapa=None):
    siapa = siapa or stok.kasir
    skm = stok.bahan("SKM Tiga Sapi")
    return j(db, f"select pos_waste_record(null, {skm}, 5, 'tester', null, '{stok.foto_baru(siapa, 'tester')}')", siapa)


def test_tester_maks_5_per_shift_lalu_persetujuan(db, stok):
    sisa0 = stok.sisa("SKM Tiga Sapi")
    for _ in range(5):
        assert "pending" not in tester(db, stok)
    r = tester(db, stok)
    assert r["pending"] is True and stok.sisa("SKM Tiga Sapi") == sisa0 - 25  # ke-6 belum memotong stok
    assert tester(db, stok)["pending"] is True
    q = j(db, "select pos_waste_request_list()", stok.pemilik)
    assert len(q) == 2 and q[0]["items"][0]["qty"] == 5
    db.sql(f"select pos_waste_request_decide({q[0]['id']}, true)", sebagai=stok.pemilik)
    db.sql(f"select pos_waste_request_decide({q[1]['id']}, false)", sebagai=stok.pemilik)
    assert stok.sisa("SKM Tiga Sapi") == sisa0 - 30
    assert j(db, "select pos_waste_request_list()", stok.pemilik) == []
    assert "pending" not in tester(db, stok, stok.pemilik)  # pemilik tanpa batas
    db.sql("select pos_tester_max_set(10)", sebagai=stok.pemilik)
    assert "pending" not in tester(db, stok)
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql("select pos_waste_request_list()", sebagai=stok.kasir)


def test_struk_booth_bawaan_250_perkiraan(db, stok):
    r = lap(db, stok)
    assert (r["struk_hpp"], r["struk_perkiraan"], r["tester_max_shift"]) == (250, True, 5)
    db.sql("select pos_promo_set(4, 250)", sebagai=stok.pemilik)
    assert lap(db, stok)["struk_perkiraan"] is True  # angka sama: masih perkiraan
    db.sql("select pos_promo_set(4, 180)", sebagai=stok.pemilik)
    r = lap(db, stok)
    assert (r["struk_hpp"], r["struk_perkiraan"]) == (180, False)


def test_batal_tahap21(db, stok):
    Db._psql(db.nama, (AKAR / "kasir" / "batal-tahap21.sql").read_text())
    assert "struk_perkiraan" not in lap(db, stok)
    assert db.sql("select active from pos_items where name = 'Es teh (hadiah)'") == [("f",)]
    Db._psql(db.nama, (AKAR / "kasir" / "setup.sql").read_text())
    assert lap(db, stok)["struk_perkiraan"] is True
