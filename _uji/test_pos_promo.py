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
