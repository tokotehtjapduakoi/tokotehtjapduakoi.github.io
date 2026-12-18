"""Stok bahan: bahan awal, resep versi C, stok keluar saat checkout/offline, batal mengembalikan, hitung buta kasir,
tutup toko wajib hitung, fungsi pemilik (aal2) dan Claude (service_role), laporan selisih."""
import json
import subprocess
import uuid
from decimal import Decimal

import pytest

from db import AKAR, Db, SqlError, aal2
from test_pos_checkout import Toko
from test_pos_void import ajukan, putuskan

LAYANAN = {"role": "service_role"}
H = "(now() at time zone 'Asia/Makassar')::date"  # hari ini WITA


def kode_acak():
    import secrets
    return "".join(secrets.choice("ABCDEFGHJKMNPQRSTUVWXYZ23456789") for _ in range(10))


def j(db, q, sebagai):
    return json.loads(db.sql(q, sebagai=sebagai)[0][0])


def js(x):
    return "$j$" + json.dumps(x) + "$j$::jsonb"


class Stok(Toko):
    """Toko siap jual + ukuran 22 oz + Milo Tarik 14 oz + menu Bagel tanpa resep."""

    def __init__(self, db):
        super().__init__(db)
        self.item = int(db.sql(f"select item_id from pos_variants where id = {self.vid}")[0][0])
        self.vid22 = int(db.sql(f"select pos_variant_save('{{\"item_id\":{self.item},\"name\":\"22 oz\",\"price\":22000}}')",
                                sebagai=self.pemilik)[0][0])
        milo = db.sql("select pos_item_save('{\"name\":\"Milo Tarik\"}')", sebagai=self.pemilik)[0][0]
        self.milo = int(db.sql(f"select pos_variant_save('{{\"item_id\":{milo},\"name\":\"14 oz\",\"price\":18000}}')",
                               sebagai=self.pemilik)[0][0])
        bagel = db.sql("select pos_item_save('{\"name\":\"Bagel\"}')", sebagai=self.pemilik)[0][0]
        self.bagel = int(db.sql(f"select pos_variant_save('{{\"item_id\":{bagel},\"name\":\"Biasa\",\"price\":20000}}')",
                                sebagai=self.pemilik)[0][0])
        self.n = 0

    def bahan(self, nama):
        return int(self.db.sql(f"select id from pos_ingredients where name = $n${nama}$n$")[0][0])

    def sisa(self, nama):
        return Decimal(self.db.sql(f"select coalesce(sum(qty), 0) from pos_stock_moves where ingredient_id = {self.bahan(nama)}")[0][0])

    def template(self, vid, size="14", powder=None, sebagai=None):
        p = "null" if powder is None else f"'{powder}'"
        return j(self.db, f"select pos_recipe_template_c({vid}, '{size}', {p})", sebagai or self.pemilik)

    def resep(self, vid):
        return {r[0]: Decimal(r[1]) for r in self.db.sql(
            f"select i.name, r.qty from pos_recipes r join pos_ingredients i on i.id = r.ingredient_id where r.variant_id = {vid}")}

    def foto_baru(self, siapa, awal="rak"):
        self.n += 1
        return self.foto(siapa, f"{siapa['sub']}/{awal}-{self.n}.jpg")

    def daftar(self, kasir=None):
        return j(self.db, "select pos_stock_count_list()", kasir or self.kasir)

    def hitung(self, angka, kasir=None, foto=None):
        """angka: {nama bahan: hitungan}; bahan di daftar yang tidak disebut = sisa sekarang (paling kecil 0)."""
        kasir = kasir or self.kasir
        items = [{"ingredient_id": b["id"], "counted": str(angka.get(b["name"], max(self.sisa(b["name"]), 0)))}
                 for b in self.daftar(kasir)]
        foto = foto or self.foto_baru(kasir)
        return j(self.db, f"select pos_stock_count_submit({js(items)}, $f${foto}$f$)", kasir)

    def tutup(self, kasir=None, serah=False):
        kasir = kasir or self.kasir
        foto = self.foto_baru(kasir, "laci")
        return j(self.db, f"select pos_shift_close(0, $f${foto}$f$, {str(serah).lower()})", kasir)

    def jual(self, vid, qty=1, harga=15000, **ubah):
        return self.checkout(self.payload(lines=[{"variant_id": vid, "qty": qty}], total=harga * qty,
                                          cash_received=harga * qty, code=kode_acak(), **ubah))


@pytest.fixture
def stok(db):
    return Stok(db)


# ---------- bahan awal ----------
def test_bahan_awal_dari_sheet(db):
    rows = {r[0]: r[1:] for r in db.sql("select name, unit, buy_unit, buy_qty, cost_per_unit, processed from pos_ingredients")}
    assert len(rows) == 23
    assert rows["SKM Tiga Sapi"] == ("g", "kaleng", "490", str(round(Decimal(13700) / 490 * Decimal("1.08"), 4)), "f")
    assert Decimal(rows["SKM Tiga Sapi"][3]) == Decimal("30.1959")
    assert Decimal(rows["Matcha"][3]) == Decimal("1555.6860")
    assert rows["Es batu 14 oz"][:1] == ("porsi",) and Decimal(rows["Es batu 14 oz"][3]) == 324
    assert Decimal(rows["Es batu 22 oz"][3]) == 540
    assert {n for n, r in rows.items() if r[4] == "t"} == {"Konsentrat teh", "Gula cair"}
    # dijalankan ulang: tidak dobel, harga yang diubah pemilik tidak ditimpa
    db.sql("update pos_ingredients set cost_per_unit = 31 where name = 'SKM Tiga Sapi'")
    db.sql((AKAR / "kasir" / "setup.sql").read_text())
    assert db.sql("select count(*), max(cost_per_unit) filter (where name = 'SKM Tiga Sapi') from pos_ingredients") \
        == [("23", "31")]
    assert db.sql("select count(*) from pos_recipes") == [("0",)]  # resep tidak diisi setup


# ---------- resep versi C ----------
def test_resep_versi_c_14_dan_22(db, stok):
    stok.template(stok.vid, "14")
    assert stok.resep(stok.vid) == {"Konsentrat teh": 110, "SKM Tiga Sapi": 30, "Evaporasi Tiga Sapi": 30,
                                    "Rich milk Diamond": 24, "Gula cair": 10, "Cup 14 oz set": 1, "Es batu 14 oz": 1}
    stok.template(stok.vid22, "22")
    assert stok.resep(stok.vid22) == {"Konsentrat teh": Decimal("176.0"), "SKM Tiga Sapi": 48, "Evaporasi Tiga Sapi": 48,
                                      "Rich milk Diamond": Decimal("38.4"), "Gula cair": 16, "Cup 22 oz set": 1,
                                      "Es batu 22 oz": 1}
    stok.template(stok.milo, "14", "milo")
    assert stok.resep(stok.milo)["Milo"] == 20 and len(stok.resep(stok.milo)) == 8
    stok.template(stok.vid22, "22", "matcha")
    assert stok.resep(stok.vid22)["Matcha"] == Decimal("3.2") and "Cup 14 oz set" not in stok.resep(stok.vid22)
    stok.template(stok.vid22, "22", "houjicha")
    r = stok.resep(stok.vid22)
    assert r["Houjicha"] == Decimal("4.8") and "Matcha" not in r  # mengganti resep lama
    assert db.sql("select count(*) from pos_audit where tbl = 'pos_recipes'") == [("5",)]


def test_resep_versi_c_bahan_hilang_dan_isian(db, stok):
    db.sql("update pos_ingredients set name = 'Matcha lama' where name = 'Matcha'")
    with pytest.raises(SqlError, match="Bahan belum ada: Matcha"):
        stok.template(stok.vid, "14", "matcha")
    with pytest.raises(SqlError, match="Ukuran resep harus 14 atau 22"):
        stok.template(stok.vid, "16")
    with pytest.raises(SqlError, match="Rasa harus"):
        stok.template(stok.vid, "14", "coklat")
    with pytest.raises(SqlError, match="Ukuran menu tidak ada"):
        stok.template(999999, "14")
    assert db.sql("select count(*) from pos_recipes") == [("0",)]


def test_resep_manual(db, stok):
    teh, skm = stok.bahan("Konsentrat teh"), stok.bahan("SKM Tiga Sapi")
    r = j(db, f"select pos_recipe_set({stok.bagel}, {js([{'ingredient_id': teh, 'qty': '5.5'}])})", stok.pemilik)
    assert r == [{"ingredient_id": teh, "qty": 5.5}]
    for items, pesan in (([{"ingredient_id": teh, "qty": "0"}], "Jumlah bahan resep tidak valid"),
                         ([{"ingredient_id": teh, "qty": "-1"}], "Jumlah bahan resep tidak valid"),
                         ([{"ingredient_id": 999999, "qty": "1"}], "Bahan tidak ada"),
                         ([{"ingredient_id": skm, "qty": "1"}, {"ingredient_id": skm, "qty": "2"}], "dua kali")):
        with pytest.raises(SqlError, match=pesan):
            db.sql(f"select pos_recipe_set({stok.bagel}, {js(items)})", sebagai=stok.pemilik)
    assert stok.resep(stok.bagel) == {"Konsentrat teh": Decimal("5.5")}  # gagal = resep lama tetap
    assert j(db, f"select pos_recipe_set({stok.bagel}, '[]'::jsonb)", stok.pemilik) == []


# ---------- stok keluar / kembali ----------
def test_checkout_mengurangi_stok_sesuai_resep(db, stok):
    stok.template(stok.vid, "14")
    stok.template(stok.milo, "14", "milo")
    p = stok.payload(lines=[{"variant_id": stok.vid, "qty": 2}, {"variant_id": stok.milo, "qty": 1},
                            {"variant_id": stok.bagel, "qty": 1}], total=68000, cash_received=70000)
    r = stok.checkout(p)
    assert stok.sisa("Konsentrat teh") == -330 and stok.sisa("Milo") == -20 and stok.sisa("Cup 14 oz set") == -3
    assert stok.sisa("Teh daun") == 0
    assert db.sql("select count(*), count(distinct ingredient_id), bool_and(kind = 'jual' and nota_id = "
                  f"'{r['id']}' and by_user = '{stok.kasir['sub']}') from pos_stock_moves") == [("8", "8", "t")]
    # kiriman ulang (idempoten) tidak mengurangi lagi
    assert stok.checkout(p)["id"] == r["id"]
    assert stok.sisa("Konsentrat teh") == -330


def test_porsi_gratis_voucher_ikut_mengurangi(db, stok):
    from test_pos_checkout import voucher
    stok.template(stok.vid, "14")
    kode = voucher(db)
    stok.checkout(stok.payload(voucher_code=kode, total=15000, cash_received=20000))
    assert db.sql("select count(*) from pos_nota_lines where free") == [("1",)]
    assert stok.sisa("Cup 14 oz set") == -2


def test_nota_offline_mengurangi_saat_diterima(db, stok):
    stok.template(stok.vid22, "22")
    jam = db.sql("select now() - interval '2 hours'")[0][0]
    stok.jual(stok.vid22, 2, 22000, offline=True, client_at=jam)
    assert stok.sisa("Konsentrat teh") == -352 and stok.sisa("Cup 22 oz set") == -2


def test_void_disetujui_mengembalikan_stok(db, stok):
    stok.template(stok.vid, "14")
    n1 = stok.jual(stok.vid, 3)
    n2 = stok.jual(stok.vid, 1)
    putuskan(db, stok, ajukan(db, stok, n2["id"]), False)  # ditolak: stok tetap
    assert stok.sisa("SKM Tiga Sapi") == -120
    putuskan(db, stok, ajukan(db, stok, n1["id"]), True)
    assert stok.sisa("SKM Tiga Sapi") == -30
    assert db.sql(f"select count(*), sum(qty) from pos_stock_moves where kind = 'batal' and nota_id = '{n1['id']}' "
                  "and ingredient_id = (select id from pos_ingredients where name = 'SKM Tiga Sapi')") == [("1", "90")]


# ---------- hitung buta kasir ----------
def test_daftar_hitung_buta(db, stok):
    assert stok.daftar() == []
    stok.template(stok.vid, "14")
    db.sql("update pos_ingredients set active = false where name = 'Es batu 14 oz'")
    d = stok.daftar()
    assert [b["name"] for b in d] == ["Konsentrat teh", "SKM Tiga Sapi", "Evaporasi Tiga Sapi", "Rich milk Diamond",
                                      "Gula cair", "Cup 14 oz set"]
    assert all(set(b) == {"id", "name", "unit"} for b in d)  # tanpa angka stok
    assert d[1]["unit"] == "g"
    with pytest.raises(SqlError, match="Khusus kasir"):
        db.sql("select pos_stock_count_list()", sebagai=db.member("6281200000001"))
    with pytest.raises(SqlError, match="permission denied"):
        db.sql("select pos_stock_count_list()", sebagai={"role": "anon"})


def test_hitung_kasir_selisih_dihitung_server(db, stok):
    stok.template(stok.vid, "14")
    db.sql(f"select pos_stock_in({stok.bahan('SKM Tiga Sapi')}, 980, 27400, 'belanja', null)", sebagai=stok.pemilik)
    stok.jual(stok.vid, 2)  # seharusnya 920
    r = stok.hitung({"SKM Tiga Sapi": "900.5"})
    assert set(r) == {"ok", "count_id"} and r["ok"] is True  # selisih tidak dikembalikan ke kasir
    assert stok.sisa("SKM Tiga Sapi") == Decimal("900.5")
    assert db.sql("select qty, counted, source, by_user = '%s' from pos_stock_moves where kind = 'hitung' and "
                  "ingredient_id = %d" % (stok.kasir["sub"], stok.bahan("SKM Tiga Sapi"))) == [("-19.5", "900.5", "app", "t")]
    assert db.sql(f"select kind, shift_id is not null, photo_path like '{stok.kasir['sub']}/rak-%' from pos_stock_counts") \
        == [("tutup", "t", "t")]
    # hitung lagi angka sama: selisih 0
    stok.hitung({"SKM Tiga Sapi": "900.5"})
    assert db.sql("select qty from pos_stock_moves where kind = 'hitung' and ingredient_id = %d order by id desc limit 1"
                  % stok.bahan("SKM Tiga Sapi")) == [("0.0",)]
    assert db.sql("select count(*) from pos_audit where tbl = 'pos_stock_counts'") == [("2",)]


def test_hitung_kasir_aturan(db, stok):
    stok.template(stok.vid, "14")
    d = stok.daftar()
    semua = [{"ingredient_id": b["id"], "counted": "1"} for b in d]
    kirim = lambda items, foto, siapa=stok.kasir: db.sql(f"select pos_stock_count_submit({js(items)}, $f${foto}$f$)", sebagai=siapa)
    for items, foto, pesan in ((semua, "", "Foto rak wajib"),
                               (semua, f"{stok.kasir['sub']}/belum.jpg", "Foto bukti tidak ditemukan"),
                               (semua[1:], stok.foto_baru(stok.kasir), "Isi hitungan semua bahan"),
                               (semua + [{"ingredient_id": stok.bahan("Teh daun"), "counted": "1"}], stok.foto_baru(stok.kasir),
                                "tidak ada di daftar hitung"),
                               ([{**semua[0], "counted": "-1"}] + semua[1:], stok.foto_baru(stok.kasir), "Hitungan stok tidak valid"),
                               ([{**semua[0], "counted": "abc"}] + semua[1:], stok.foto_baru(stok.kasir), "Hitungan stok tidak valid")):
        with pytest.raises(SqlError, match=pesan):
            kirim(items, foto)
    f = stok.foto_baru(stok.kasir)
    kirim(semua, f)
    with pytest.raises(SqlError, match="Foto bukti sudah dipakai"):
        kirim(semua, f)
    # foto rak tidak bisa dipakai lagi sebagai foto tutup shift
    with pytest.raises(SqlError, match="Foto bukti sudah dipakai"):
        db.sql(f"select pos_shift_close(0, $f${f}$f$, true)", sebagai=stok.kasir)
    # HP dicabut / tanpa shift
    db.sql("select pos_device_decide('dev1', false)", sebagai=stok.pemilik)
    with pytest.raises(SqlError, match="Perangkat belum disetujui"):
        kirim(semua, stok.foto_baru(stok.kasir))
    lain = db.user("lain@x.id", peran="kasir")
    with pytest.raises(SqlError, match="Tidak ada shift terbuka"):
        kirim(semua, stok.foto_baru(lain), lain)
    with pytest.raises(SqlError, match="Khusus kasir"):
        db.sql(f"select pos_stock_count_submit({js(semua)}, 'x')", sebagai=LAYANAN)


# ---------- tutup toko wajib hitung ----------
def test_tutup_toko_tanpa_resep_tidak_diblok(db, stok):
    stok.jual(stok.vid, 1)
    assert stok.tutup()["handover"] is False


def test_tutup_toko_wajib_hitung_bila_ada_resep(db, stok):
    stok.template(stok.vid, "14")
    me = j(db, "select pos_me('dev1')", stok.kasir)
    assert me["shift"]["stock_count"] == {"required": True, "done": False}
    with pytest.raises(SqlError, match="Hitung stok dulu sebelum tutup toko"):
        stok.tutup()
    stok.hitung({})
    assert j(db, "select pos_me('dev1')", stok.kasir)["shift"]["stock_count"]["done"] is True
    stok.jual(stok.vid, 1)  # jual lagi setelah hitung: hitungan basi
    assert j(db, "select pos_me('dev1')", stok.kasir)["shift"]["stock_count"]["done"] is False
    with pytest.raises(SqlError, match="Ada penjualan setelah hitung stok"):
        stok.tutup()
    stok.hitung({})
    assert stok.tutup()["handover"] is False


def test_serah_terima_tidak_wajib_hitung(db, stok):
    stok.template(stok.vid, "14")
    assert stok.tutup(serah=True)["handover"] is True
    # hitungan shift lain tidak berlaku untuk shift penerima
    b = db.user("b@x.id", peran="kasir")
    db.sql("select pos_shift_receive('dev1', 0)", sebagai=b)
    with pytest.raises(SqlError, match="Hitung stok dulu"):
        stok.tutup(b)
    stok.hitung({}, kasir=b)
    stok.tutup(b)


# ---------- fungsi pemilik + Claude ----------
PEMILIK_Q = ["select pos_stock_status()", "select pos_ingredient_save('{\"name\":\"X\",\"unit\":\"g\"}')",
             "select pos_recipe_set(1, '[]')", "select pos_recipe_template_c(1, '14', null)",
             "select pos_stock_in(1, 10, null, null, null)", "select pos_stock_produce(1, 10, '[]', null)",
             "select pos_stock_adjust(1, 1, 'tumpah')", "select pos_stock_count_owner('[]', null)",
             f"select pos_stock_report({H}, {H})"]


@pytest.mark.parametrize("q", PEMILIK_Q)
def test_fungsi_stok_khusus_pemilik_aal2(db, stok, q):
    for siapa in (stok.kasir, {**stok.pemilik, "aal": "aal1"}, db.member("6281200000009")):
        with pytest.raises(SqlError, match="Khusus pemilik"):
            db.sql(q, sebagai=siapa)
    with pytest.raises(SqlError, match="permission denied"):
        db.sql(q, sebagai={"role": "anon"})
    assert db.sql("select count(*) from pos_stock_moves") == [("0",)]


def test_hak_fungsi_eksplisit(db):
    # service_role mendapat hak eksplisit (tidak bergantung pada hak bawaan project)
    db.sql("""do $$ declare f record; begin
      for f in select p.oid::regprocedure as sig from pg_proc p where p.pronamespace = 'public'::regnamespace
               and p.proname like 'pos\\_%' loop
        execute format('revoke execute on function %s from service_role', f.sig);
      end loop; end $$;""")
    db.sql((AKAR / "kasir" / "setup.sql").read_text())
    boleh = {r[0] for r in db.sql("select p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace "
                                  "and p.proname like 'pos%' and has_function_privilege('service_role', p.oid, 'execute')")}
    assert boleh == {"pos_stock_status", "pos_ingredient_save", "pos_recipe_set", "pos_recipe_template_c", "pos_stock_in",
                     "pos_stock_produce", "pos_stock_adjust", "pos_stock_count_owner", "pos_stock_report", "pos_backup", "pos_menu_margin", "pos_expiry_set", "pos_supplier_set",
                     "pos_wa_ambil", "pos_wa_hasil", "pos_wa_status", "pos_wa_cron_cek",
                     "pos_email_ambil", "pos_email_hasil"}  # Tahap 32/34: hanya Edge Function kirim-nota-wa / kirim-nota-email
    for t in ("pos_ingredients", "pos_recipes", "pos_stock_moves", "pos_stock_counts"):
        assert db.sql(f"select relrowsecurity from pg_class where oid = 'public.{t}'::regclass") == [("t",)]
        for peran in ("anon", "authenticated"):
            for hak in ("select", "insert", "update", "delete"):
                assert db.sql(f"select has_table_privilege('{peran}', 'public.{t}', '{hak}')") == [("f",)], (t, peran, hak)
        assert db.sql(f"select has_table_privilege('service_role', 'public.{t}', 'insert')") == [("t",)]


def test_claude_lewat_kunci_service(db, stok):
    skm = stok.bahan("SKM Tiga Sapi")
    r = j(db, f"select pos_stock_in({skm}, 980, 27400, '2 kaleng dari Toko Sinar', null)", LAYANAN)
    assert Decimal(str(r["level"])) == 980
    assert db.sql("select source, by_user, cost, note from pos_stock_moves") == [("claude", None, "27400", "2 kaleng dari Toko Sinar")]
    assert db.sql("select source, by_user from pos_audit where tbl = 'pos_stock_moves'") == [("claude", None)]
    stok.template(stok.vid, "22", sebagai=LAYANAN)
    assert db.sql("select source from pos_audit where tbl = 'pos_recipes'") == [("claude",)]
    j(db, f"select pos_stock_adjust({skm}, -10, 'tumpah')", LAYANAN)
    c = j(db, f"select pos_stock_count_owner({js([{'ingredient_id': skm, 'counted': '960'}])}, null)", LAYANAN)
    assert c["items"] == [{"ingredient_id": skm, "expected": 970, "counted": 960, "selisih": -10}]
    assert db.sql("select kind, source, by_user from pos_stock_counts") == [("pemilik", "claude", None)]
    st = j(db, "select pos_stock_status()", LAYANAN)
    assert [Decimal(str(i["level"])) for i in st["ingredients"] if i["id"] == skm] == [960]
    assert j(db, f"select pos_stock_report({H}, {H})", LAYANAN)["counts"] == 1
    # foto nota belanja dari Claude: berkas apa pun di bucket bukti (Claude tidak punya folder sendiri)
    db.sql("insert into storage.objects(bucket_id, name) values ('bukti', 'claude/nota-belanja-1.jpg')")
    j(db, f"select pos_stock_in({skm}, 490, 13700, null, 'claude/nota-belanja-1.jpg')", LAYANAN)
    j(db, f"select pos_stock_in({stok.bahan('Milo')}, 990, 100700, null, 'claude/nota-belanja-1.jpg')", LAYANAN)  # satu nota
    with pytest.raises(SqlError, match="Foto bukti tidak ditemukan"):
        db.sql(f"select pos_stock_in({skm}, 1, null, null, 'claude/tidak-ada.jpg')", sebagai=LAYANAN)
    # kunci service tetap tidak bisa fungsi pemilik lain
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql("select pos_report()", sebagai=LAYANAN)


def test_pemilik_belanja_produksi_koreksi_hitung(db, stok):
    teh, air, kons = stok.bahan("Teh daun"), stok.bahan("Air konsentrat"), stok.bahan("Konsentrat teh")
    db.sql(f"select pos_ingredient_save('{{\"id\":{teh},\"cost_per_unit\":0.2}}')", sebagai=stok.pemilik)
    f = stok.foto_baru(stok.pemilik, "belanja")
    j(db, f"select pos_stock_in({teh}, 1000, 200000, 'teh 1 kg', $f${f}$f$)", stok.pemilik)
    j(db, f"select pos_stock_in({air}, 19000, null, null, null)", stok.pemilik)
    r = j(db, f"select pos_stock_produce({kons}, 16000, {js([{'ingredient_id': teh, 'qty': '800'}, {'ingredient_id': air, 'qty': '19000'}])}, 'masak pagi')",
          stok.pemilik)
    assert r["cost"] == 160 and Decimal(str(r["level"])) == 16000
    # harga per ml konsentrat = harga bahan mentah / hasil
    assert db.sql(f"select cost_per_unit from pos_ingredients where id = {kons}") == [("0.0100",)]
    gula, cair = stok.bahan("Gula pasir"), stok.bahan("Gula cair")
    j(db, f"select pos_stock_produce({cair}, 1500, {js([{'ingredient_id': gula, 'qty': '1000'}])}, null)", stok.pemilik)
    assert db.sql(f"select cost_per_unit from pos_ingredients where id = {cair}") == [("17.2800",)]  # 25.920 / 1.500
    # bahan mentah tanpa harga: harga olahan tidak diubah
    j(db, f"select pos_stock_produce({cair}, 10, {js([{'ingredient_id': stok.bahan('Saus / sirup'), 'qty': '10'}])}, null)", stok.pemilik)
    assert db.sql(f"select cost_per_unit from pos_ingredients where id = {cair}") == [("17.2800",)]
    assert (stok.sisa("Teh daun"), stok.sisa("Air konsentrat"), stok.sisa("Konsentrat teh")) == (200, 0, 16000)
    for q, pesan in ((f"select pos_stock_produce({kons}, 1, {js([{'ingredient_id': kons, 'qty': '1'}])}, null)", "sendiri"),
                     (f"select pos_stock_produce({kons}, 0, {js([{'ingredient_id': teh, 'qty': '1'}])}, null)", "Jumlah hasil"),
                     (f"select pos_stock_in({teh}, 0, null, null, null)", "Jumlah belanja tidak valid"),
                     (f"select pos_stock_in({teh}, 1, null, null, $f${f}$f$)", None),  # satu nota belanja untuk banyak bahan
                     (f"select pos_stock_adjust({teh}, -5, 'ab')", "minimal 3 huruf"),
                     (f"select pos_stock_adjust({teh}, 0, 'tumpah')", "Jumlah koreksi tidak valid")):
        if pesan is None:
            db.sql(q, sebagai=stok.pemilik)
            continue
        with pytest.raises(SqlError, match=pesan):
            db.sql(q, sebagai=stok.pemilik)
    j(db, f"select pos_stock_adjust({teh}, -21, 'tumpah')", stok.pemilik)
    assert stok.sisa("Teh daun") == 180
    c = j(db, f"select pos_stock_count_owner({js([{'ingredient_id': teh, 'counted': '170'}])}, null)", stok.pemilik)
    assert c["items"][0]["selisih"] == -10
    assert db.sql("select kind, source, by_user is not null from pos_stock_counts") == [("pemilik", "app", "t")]
    # foto nota belanja tidak bisa jadi foto nota jual / hitung
    with pytest.raises(SqlError, match="Foto bukti sudah dipakai"):
        db.sql(f"select pos_stock_count_owner({js([{'ingredient_id': teh, 'counted': '170'}])}, $f${f}$f$)", sebagai=stok.pemilik)
    st = j(db, "select pos_stock_status()", stok.pemilik)
    t = next(i for i in st["ingredients"] if i["id"] == teh)
    assert Decimal(str(t["level"])) == 170 and t["last_count_at"] and t["low"] is False
    db.sql(f"select pos_ingredient_save('{{\"id\":{teh},\"min_qty\":200}}')", sebagai=stok.pemilik)
    assert next(i for i in j(db, "select pos_stock_status()", stok.pemilik)["ingredients"] if i["id"] == teh)["low"] is True


def test_simpan_bahan(db, stok):
    i = int(db.sql("select pos_ingredient_save('{\"name\":\"Boba\",\"unit\":\"g\",\"buy_unit\":\"pack\",\"buy_qty\":1000,"
                   "\"cost_per_unit\":0.05}')", sebagai=stok.pemilik)[0][0])
    assert db.sql(f"select name, unit, buy_unit, buy_qty, cost_per_unit from pos_ingredients where id = {i}") \
        == [("Boba", "g", "pack", "1000", "0.05")]
    for p, pesan in (('{"name":"Boba","unit":"g"}', "Nama bahan sudah ada"), ('{"name":"Y","unit":"kg"}', "Satuan harus"),
                     ('{"name":"Y"}', "Satuan wajib"), ('{"name":"Y","unit":"g","buy_qty":0}', "Isian bahan tidak valid"),
                     (f'{{"id":{i},"buy_qty":"abc"}}', "Isi kemasan harus angka"),
                     (f'{{"id":{i},"cost_per_unit":-1}}', "Harga per satuan harus angka"),
                     (f'{{"id":{i},"min_qty":"1,5"}}', "Batas menipis harus angka"),
                     (f'{{"id":{i},"active":"ya"}}', "Pilihan aktif tidak valid"),
                     (f'{{"id":{i},"processed":1}}', "Pilihan olahan tidak valid"),
                     ('{"id":"abc"}', "Bahan tidak ada"), ('[1]', "Isian bahan tidak valid")):
        with pytest.raises(SqlError, match=pesan):
            db.sql(f"select pos_ingredient_save('{p}')", sebagai=stok.pemilik)
    db.sql(f"select pos_stock_in({i}, 10, null, null, null)", sebagai=stok.pemilik)
    with pytest.raises(SqlError, match="Satuan tidak bisa diubah"):
        db.sql(f"select pos_ingredient_save('{{\"id\":{i},\"unit\":\"ml\"}}')", sebagai=stok.pemilik)
    assert db.sql("select string_agg(action, ',' order by id) from pos_audit where tbl = 'pos_ingredients'") == [("tambah",)]


def test_klaim_service_saja_tidak_cukup(db, stok):
    """Kunci service = klaim JWT role service_role DAN peran database service_role; salah satu saja ditolak."""
    for peran, klaim in (("authenticated", "service_role"), ("service_role", "authenticated")):
        with pytest.raises(SqlError, match="Khusus pemilik"):
            db.sql(f"set role {peran}; select set_config('request.jwt.claims', '{{\"role\":\"{klaim}\"}}', false); "
                   "select pos_stock_status()")
    # audit hanya bersumber claude bila keduanya service_role
    db.sql("set role service_role; select set_config('request.jwt.claims', '{\"role\":\"authenticated\"}', false); "
           "select public.pos__audit('x', '1', 'uji', null, null)")
    assert db.sql("select source from pos_audit where tbl = 'x'") == [("app",)]


def test_void_setelah_hitung_tanpa_kurang_palsu(db, stok):
    """Kasir hitung saat tutup, pemilik menyetujui void malamnya: hitung besok dengan rak sama = selisih 0."""
    stok.template(stok.vid, "14")
    for b in stok.daftar():
        db.sql(f"select pos_stock_in({b['id']}, 1000, null, null, null)", sebagai=stok.pemilik)
    n = stok.jual(stok.vid, 1)
    rak = {b["name"]: str(stok.sisa(b["name"])) for b in stok.daftar()}  # rak utuh (porsi itu memang dibuat)
    stok.hitung(rak)
    putuskan(db, stok, ajukan(db, stok, n["id"]), True)
    assert stok.sisa("SKM Tiga Sapi") == 970  # tidak naik lagi: rak sudah dihitung tanpa porsi itu
    assert db.sql(f"select count(*), sum(qty), bool_and(note like 'penyeimbang void%' and count_id is not null) "
                  f"from pos_stock_moves where kind = 'hitung' and nota_id = '{n['id']}'") == [("7", "-206", "t")]
    stok.hitung(rak)  # besok, rak sama
    assert db.sql("select count(*) from pos_stock_moves where kind = 'hitung' and nota_id is null and qty <> 0") == [("0",)]
    r = j(db, f"select pos_stock_report({H}, {H})", stok.pemilik)
    s = next(x for x in r["rows"] if x["name"] == "SKM Tiga Sapi")
    assert (s["selisih"], s["batal"], s["jual"], s["end"], s["counts"], s["last_counted"]) == (0, 0, -30, 970, 2, 970)
    assert (r["selisih_value"], r["selisih_minus"]) == (0, 0)
    assert j(db, "select pos_report()", stok.pemilik)["stock"]["worst"] == []


def test_void_sebelum_hitung_tetap_dikembalikan(db, stok):
    stok.template(stok.vid, "14")
    stok.hitung({"SKM Tiga Sapi": "500"})  # hitung lama, sebelum nota dijual
    n = stok.jual(stok.vid, 1)
    putuskan(db, stok, ajukan(db, stok, n["id"]), True)
    assert stok.sisa("SKM Tiga Sapi") == 500
    assert db.sql(f"select count(*) from pos_stock_moves where kind = 'hitung' and nota_id = '{n['id']}'") == [("0",)]


def test_selisih_minus_tidak_ditutupi_kelebihan(db, stok):
    skm, milk = stok.bahan("SKM Tiga Sapi"), stok.bahan("Rich milk Diamond")
    for b in (skm, milk):
        db.sql(f"select pos_stock_in({b}, 1000, null, null, null)", sebagai=stok.pemilik)
    j(db, f"select pos_stock_count_owner({js([{'ingredient_id': skm, 'counted': '980'}, {'ingredient_id': milk, 'counted': '1010'}])}, null)",
      stok.pemilik)
    r = j(db, f"select pos_stock_report({H}, {H})", stok.pemilik)
    assert (r["selisih_value"], r["selisih_minus"]) == (-604 + 270, -604)
    for q in ("select pos_report()", f"select pos_report_range({H}, {H})"):
        st = j(db, q, stok.pemilik)["stock"]
        assert (st["selisih_value"], st["selisih_minus"]) == (-334, -604)


# ---------- laporan selisih ----------
def test_laporan_selisih_cup_dan_rupiah(db, stok):
    stok.template(stok.vid, "14")
    skm, kons = stok.bahan("SKM Tiga Sapi"), stok.bahan("Konsentrat teh")
    db.sql(f"select pos_stock_in({skm}, 980, 27400, null, null)", sebagai=stok.pemilik)
    db.sql(f"select pos_stock_in({kons}, 16000, null, null, null)", sebagai=stok.pemilik)
    for b in stok.daftar():
        if b["id"] not in (skm, kons):
            db.sql(f"select pos_stock_in({b['id']}, 1000, null, null, null)", sebagai=stok.pemilik)
    n = stok.jual(stok.vid, 3)
    stok.jual(stok.vid, 2)
    putuskan(db, stok, ajukan(db, stok, n["id"]), True)  # 3 dikembalikan: terjual 2 cup
    # rak: SKM 900 (seharusnya 920 -> −20 g ≈ −0,7 cup), konsentrat 15000 (seharusnya 15780 -> −780 ml ≈ −7,1 cup)
    stok.hitung({"SKM Tiga Sapi": "900", "Konsentrat teh": "15000"})
    r = j(db, f"select pos_stock_report({H}, {H})", stok.pemilik)
    s = next(x for x in r["rows"] if x["ingredient_id"] == skm)
    assert (s["start"], s["masuk"], s["jual"], s["batal"], s["expected_end"], s["last_counted"], s["selisih"], s["end"]) \
        == (0, 980, -150, 90, 920, 900, -20, 900)
    assert s["cups"] == -0.7 and s["value"] == round(-20 * 30.1959) == -604
    k = next(x for x in r["rows"] if x["ingredient_id"] == kons)
    assert (k["selisih"], k["cups"], k["value"]) == (-780, -7.1, 0)
    assert next(x for x in r["rows"] if x["name"] == "Teh daun")["cups"] is None  # tidak di resep C / tidak dihitung
    assert r["counts"] == 1 and r["selisih_value"] == -604
    # laporan harian + rentang memuat ringkasan stok
    for q in ("select pos_report()", f"select pos_report_range({H} - 1, {H})"):
        st = j(db, q, stok.pemilik)["stock"]
        assert st["counts"] == 1 and st["selisih_value"] == -604
        assert [(w["name"], w["selisih"], w["value"]) for w in st["worst"]][:2] == [("SKM Tiga Sapi", -20, -604),
                                                                                  ("Konsentrat teh", -780, 0)]
        assert len(st["worst"]) == 2
    # hari kemarin: belum ada apa pun; awal hari ini = 0, rentang besok mulai dari 900
    besok = j(db, f"select pos_stock_report({H} + 1, {H} + 1)", stok.pemilik)
    s2 = next(x for x in besok["rows"] if x["ingredient_id"] == skm)
    assert (s2["start"], s2["selisih"], s2["last_counted"], s2["cups"]) == (900, 0, None, None)
    with pytest.raises(SqlError, match="Rentang paling panjang 366 hari"):
        db.sql(f"select pos_stock_report({H} - 400, {H})", sebagai=stok.pemilik)


# ---------- dijalankan di atas versi live ----------
def test_setup_di_atas_versi_live_2ff766e(cluster):
    try:
        lama = subprocess.run(["git", "-C", str(AKAR), "show", "2ff766e:kasir/setup.sql"],
                              capture_output=True, text=True, check=True).stdout
    except (subprocess.CalledProcessError, FileNotFoundError):
        pytest.skip("riwayat git 2ff766e tidak tersedia")
    db = Db("live_" + uuid.uuid4().hex[:8])
    Db._buat(db.nama)
    Db._psql(db.nama, (AKAR / "_uji" / "supabase_tiruan.sql").read_text())
    Db._psql(db.nama, (AKAR / "kolam" / "setup.sql").read_text())
    Db._psql(db.nama, lama)
    toko = Toko(db)  # data dari versi lama: nota + shift terbuka
    nota = toko.checkout(toko.payload())
    baru = (AKAR / "kasir" / "setup.sql").read_text()
    Db._psql(db.nama, baru)
    Db._psql(db.nama, baru)
    assert db.sql("select count(*) from pos_ingredients") == [("23",)]
    assert db.sql("select count(*) from pos_stock_moves") == [("0",)]  # nota lama tidak diubah
    j(db, f"select pos_recipe_template_c({toko.vid}, '14', null)", toko.pemilik)
    putuskan(db, toko, ajukan(db, toko, nota["id"]), True)  # nota lama tanpa stok keluar: batal tanpa gerak
    assert db.sql("select count(*) from pos_stock_moves") == [("0",)]
    toko.checkout(toko.payload(code=kode_acak()))
    assert db.sql("select sum(qty) from pos_stock_moves where ingredient_id = (select id from pos_ingredients "
                  "where name = 'Cup 14 oz set')") == [("-2",)]
    with pytest.raises(SqlError, match="Hitung stok dulu"):
        db.sql("select pos_shift_close(0, 'x', false)", sebagai=toko.kasir)
