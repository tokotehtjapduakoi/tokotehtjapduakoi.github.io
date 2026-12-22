"""SOP QR (pemilik 10 Des): laporan persen nota berkode yang diklaim member, per kasir per hari. Tanpa bonus."""
import pytest

from db import SqlError
from test_pos_stok import H, Stok, j


@pytest.fixture
def stok(db):
    return Stok(db)


def test_persen_klaim_per_kasir_dan_hari(db, stok):
    notas = [stok.jual(stok.vid, 1) for _ in range(4)]
    member = db.member("6281200000001")
    db.sql(f"insert into kk_members(user_id, phone, nickname) values ('{member['sub']}', '6281200000001', 'Mem') "
           f"on conflict (user_id) do nothing")
    for n in notas[:3]:  # 3 dari 4 diklaim
        db.sql(f"update kk_receipts set claimed_by = '{member['sub']}', claimed_at = now() where pos_nota_id = '{n['id']}'")
    r = j(db, f"select pos_klaim_kasir({H}, {H})", stok.pemilik)
    assert [(x["issued"], x["claimed"]) for x in r["per_kasir"]] == [(4, 3)]
    assert r["per_kasir"][0]["cashier"] == "kasir@x.id"
    assert [(x["issued"], x["claimed"]) for x in r["per_hari"]] == [(4, 3)]
    # nota batal tidak dihitung
    db.sql(f"update pos_notas set status = 'batal' where id = '{notas[3]['id']}'")
    assert [(x["issued"], x["claimed"]) for x in j(db, f"select pos_klaim_kasir({H} - 30, {H})", stok.pemilik)["per_kasir"]] == [(3, 3)]
    assert j(db, f"select pos_klaim_kasir({H} + 1, {H} + 1)", stok.pemilik) == {"per_kasir": [], "per_hari": [], "staf_sendiri": []}


def test_khusus_pemilik_dan_rentang(db, stok):
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql(f"select pos_klaim_kasir({H}, {H})", sebagai=stok.kasir)
    with pytest.raises(SqlError, match="Rentang paling panjang"):
        db.sql(f"select pos_klaim_kasir({H} - 400, {H})", sebagai=stok.pemilik)
    with pytest.raises(SqlError, match="Pilih tanggal"):
        db.sql(f"select pos_klaim_kasir({H}, {H} - 1)", sebagai=stok.pemilik)
