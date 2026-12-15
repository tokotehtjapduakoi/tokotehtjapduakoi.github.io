"""Stok gelombang (c): cap waktu per bahan, hitung buka bahan kunci, tengah shift otomatis, pemakaian nyata vs resep,
hitung penuh mingguan, jendela/terlambat, riwayat gerak. Kru tidak menerima angka seharusnya atau rupiah."""
import json
from decimal import Decimal

import pytest

from db import SqlError
from test_pos_checkout import Toko

LAYANAN = {"role": "service_role"}
WITA = "(now() at time zone 'Asia/Makassar')"


def js(x):
    return "$j$" + json.dumps(x) + "$j$::jsonb"


class T(Toko):
    def __init__(self, db):
        super().__init__(db)
        self.teh = self.ing("Teh daun")
        self.skm = self.ing("SKM Tiga Sapi")
        db.sql(f"insert into pos_recipes(variant_id, ingredient_id, qty) values ({self.vid}, {self.teh}, 5), ({self.vid}, {self.skm}, 30)")
        self.shift = int(db.sql("select id from pos_shifts where closed_at is null")[0][0])

    def ing(self, nama):
        return int(self.db.sql(f"select id from pos_ingredients where name = $n${nama}$n$")[0][0])

    def j(self, q, sebagai):
        return json.loads(self.db.sql(q, sebagai=sebagai)[0][0])

    def gerak(self, ing, qty, kind="masuk", menit=0):
        self.db.sql(f"insert into pos_stock_moves(ingredient_id, kind, qty, at) values ({ing}, '{kind}', {qty}, now() - interval '{menit} minutes')")

    def sisa(self, ing):
        return Decimal(self.db.sql(f"select coalesce(sum(qty),0) from pos_stock_moves where ingredient_id = {ing}")[0][0])

    def hitung(self, kind, isi, menit=0):
        cid = int(self.db.sql(f"insert into pos_stock_counts(shift_id, kind, photo_path, at) values ({self.shift}, '{kind}', "
                              f"{'null' if kind == 'buka' else repr(kind + str(menit))}, now() - interval '{menit} minutes') returning id")[0][0])
        items = [{"ingredient_id": i, "counted": str(c), "at": f"{menit}"} for i, c in isi.items()]
        q = (f"select pos__stock_count_apply({cid}, (select jsonb_agg(x || jsonb_build_object('at', now() - interval '{menit} minutes')) "
             f"from jsonb_array_elements({js(items)}) x), array{list(isi)}::bigint[], 'app', null)")
        return json.loads(self.db.sql(q)[0][0])


@pytest.fixture
def t(db):
    return T(db)


def test_cap_waktu_jual_sesudah_hitung_tidak_jadi_selisih(t):
    t.gerak(t.teh, 1000, menit=60)
    t.gerak(t.teh, -100, "jual", menit=5)   # terjual SESUDAH teh ditimbang (10 menit lalu)
    r = t.hitung("tutup", {t.teh: 1000}, menit=10)
    assert Decimal(str(r[0]["selisih"])) == 0  # dibandingkan dengan stok pada jam timbang
    assert t.sisa(t.teh) == 900                # jual sesudahnya tetap terpotong


def test_jam_hitung_terlalu_lama_ditolak(t):
    cid = int(t.db.sql(f"insert into pos_stock_counts(shift_id, kind) values ({t.shift}, 'buka') returning id")[0][0])
    with pytest.raises(SqlError, match="Jam hitung"):
        t.db.sql(f"select pos__stock_count_apply({cid}, {js([{'ingredient_id': t.teh, 'counted': '1', 'at': '2020-01-01T00:00:00Z'}])}, array[{t.teh}]::bigint[], 'app', null)")


def test_hitung_buka_bahan_kunci_sekali_per_shift(t):
    t.db.sql(f"update pos_ingredients set kunci = true where id = {t.teh}")
    L = t.j("select pos_stok_buka_list()", t.kasir)
    assert [x["id"] for x in L["items"]] == [t.teh] and L["sudah"] is False and "level" not in L["items"][0]
    with pytest.raises(SqlError, match="semua bahan"):
        t.db.sql(f"select pos_stok_hitung_buka({js([])})", sebagai=t.kasir)
    r = t.j(f"select pos_stok_hitung_buka({js([{'ingredient_id': t.teh, 'counted': '800'}])})", t.kasir)
    assert r == {"ok": True}
    assert t.j(f"select pos_stok_hitung_buka({js([{'ingredient_id': t.teh, 'counted': '800'}])})", t.kasir)["ulang"] is True
    assert t.db.sql(f"select count(*) from pos_stock_counts where shift_id = {t.shift} and kind = 'buka'") == [("1",)]
    assert t.j("select pos_stok_buka_list()", t.kasir)["sudah"] is True


def test_tengah_shift_otomatis_sekali(t):
    t.db.sql(f"update pos_shifts set opened_at = now() - interval '1 hour' where id = {t.shift}")
    t.db.sql("delete from pos_spot_checks")
    assert t.db.sql("select pos_stok_tengah()", sebagai=t.kasir)[0][0] in (None, "")  # belum pertengahan (8 jam -> jam ke-4)
    t.db.sql(f"update pos_shifts set opened_at = now() - interval '4 hours 5 minutes' where id = {t.shift}")
    p = t.j("select pos_stok_tengah()", t.kasir)
    assert 1 <= len(p["items"]) <= 2 and "expected" not in json.dumps(p)
    t.j("select pos_stok_tengah()", t.kasir)
    assert t.db.sql("select count(*) from pos_spot_checks") == [("1",)]


def test_pemakaian_nyata_vs_resep_hanya_pemilik(t):
    t.gerak(t.teh, 1000, menit=120)
    t.hitung("buka", {t.teh: 1000}, menit=100)
    t.gerak(t.teh, -50, "jual", menit=60)      # resep 50 g
    t.hitung("tutup", {t.teh: 930}, menit=10)  # nyata 70 g -> selisih 20 g (40%)
    r = t.j(f"select pos_stok_pemakaian(({WITA})::date - 6, ({WITA})::date)", t.pemilik)
    x = next(x for x in r if x["nama"] == "Teh daun")
    assert (Decimal(str(x["resep"])), Decimal(str(x["nyata"])), Decimal(str(x["selisih"])), Decimal(str(x["persen"]))) == (50, 70, 20, 40)
    with pytest.raises(SqlError, match="Khusus pemilik"):
        t.db.sql(f"select pos_stok_pemakaian(({WITA})::date, ({WITA})::date)", sebagai=t.kasir)


def test_hitung_penuh_mingguan_dan_urutan(t):
    gula = t.ing("Gula pasir")
    t.db.sql(f"update pos_ingredients set jenis = 'kemasan' where id = {t.skm}")
    ids = [x["id"] for x in t.j("select pos_stock_count_list()", t.kasir)]
    assert ids[:2] == [t.skm, t.teh] and gula not in ids  # kemasan dulu; gula tidak beresep
    t.j(f"select pos_stok_setelan_hitung({js({'hari_hitung_penuh': None})})", t.pemilik)
    t.db.sql(f"update pos_settings set hari_hitung_penuh = extract(dow from {WITA})::int where id = 1")
    assert gula in [x["id"] for x in t.j("select pos_stock_count_list()", t.kasir)]
    with pytest.raises(SqlError, match="Khusus pemilik"):
        t.db.sql(f"select pos_stok_setelan_hitung({js({'shift_jam': '10'})})", sebagai=LAYANAN)


def test_jendela_dan_terlambat(t):
    t.db.sql(f"update pos_settings set open_to = extract(hour from {WITA} - interval '2 hours')::int where id = 1")
    j = t.j("select pos_stok_jendela()", t.kasir)
    assert j["ada"] and j["lewat"] is True
    cid = t.db.sql(f"insert into pos_stock_counts(shift_id, kind, photo_path) values ({t.shift}, 'tutup', 'x/terlambat.jpg') returning terlambat")
    assert cid == [("t",)]


def test_riwayat_gerak_tanpa_rupiah(t):
    t.gerak(t.teh, 500)
    r = t.j(f"select pos_stok_riwayat({t.teh}, 10)", LAYANAN)
    assert r[0]["kind"] == "masuk" and "cost" not in r[0]
    with pytest.raises(SqlError):
        t.db.sql(f"select pos_stok_riwayat({t.teh}, 10)", sebagai=t.kasir)
