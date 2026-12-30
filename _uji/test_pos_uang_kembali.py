"""kasir/uang-kembali.sql: uang kembali dicatat sekali, manajer menyetujui batal, nota pembatalan, sakelar pemilik."""
import json

import pytest

from db import AKAR, Db, SqlError, aal2
from test_pos_checkout import KODE, Toko


@pytest.fixture
def toko(db):
    t = Toko(db)
    db.sql("select pos_batal_atur(true, null, '')", sebagai=t.pemilik)
    return t


def j(db, q, siapa):
    r = db.sql(f"select {q}", sebagai=siapa)
    return json.loads(r[0][0]) if r and r[0][0] else None


def tolak(db, q, pesan, siapa):
    with pytest.raises(SqlError, match=pesan):
        db.sql(f"select {q}", sebagai=siapa)


def ajukan(db, toko, nota, dibuat=False, alasan="Salah input", kasir=None):
    return int(db.sql(f"select pos_batal_ajukan('{nota}', '{alasan}', {str(dibuat).lower()})", sebagai=kasir or toko.kasir)[0][0])


def batal(db, toko, dibuat=False, **ubah):
    """Jual, ajukan, disetujui pemilik. Kembali: (nota, id pengajuan)."""
    n = toko.checkout(toko.payload(**ubah))
    q = ajukan(db, toko, n["id"], dibuat)
    j(db, f"pos_void_decide({q}, true)", toko.pemilik)
    return n, q


def manajer(db, toko, email="manajer@x.id"):
    m = db.user(email, peran="kasir")
    db.sql(f"select kk_set_jabatan('{m['sub']}', 'manajer')", sebagai=toko.pemilik)
    return aal2(m)


def laci(db, shift=None):
    return int(db.sql(f"select pos_shift_expected({shift or '(select id from pos_shifts where closed_at is null)'})")[0][0])


def tutup(db, toko, kasir=None, serah=False):
    k = kasir or toko.kasir
    s = db.sql(f"select id from pos_shifts where cashier = '{k['sub']}' and closed_at is null")[0][0]
    db.sql(f"update pos_shifts set closed_at = clock_timestamp(), cash_counted = {laci(db, s)}, handover = {str(serah).lower()} where id = {s}")
    return s


def qris(toko):
    return dict(method_id=toko.qris, cash_received=None)


# ---------- uang laci ----------
def test_tunai_berkurang_satu_kali(db, toko):
    _, q = batal(db, toko)
    assert laci(db) == 30000          # uangnya masih di laci sampai diserahkan
    r = j(db, f"pos_uang_kembali({q})", toko.kasir)
    assert r["jumlah"] == 30000 and laci(db) == 0


def test_qris_mengurangi_laci_satu_kali(db, toko):
    toko.checkout(toko.payload(code="ABCDE23457"))
    _, q = batal(db, toko, **qris(toko))
    assert laci(db) == 30000
    j(db, f"pos_uang_kembali({q})", toko.kasir)
    assert laci(db) == 0


def test_bayar_campur(db, toko):
    n = toko.checkout(toko.payload(method_id=toko.qris, cash_received=None, cash_part=10000))
    q = ajukan(db, toko, n["id"])
    j(db, f"pos_void_decide({q}, true)", toko.pemilik)
    assert laci(db) == 10000
    assert j(db, f"pos_uang_kembali({q})", toko.kasir)["jumlah"] == 30000
    assert laci(db) == -20000


def test_tekan_dua_kali_dan_kirim_ulang(db, toko):
    _, q = batal(db, toko, **qris(toko))
    a = j(db, f"pos_uang_kembali({q})", toko.kasir)
    assert j(db, f"pos_uang_kembali({q})", toko.kasir) == a
    assert laci(db) == -30000
    assert db.sql("select count(*) from pos_audit where action = 'uang_kembali'") == [("1",)]
    assert db.sql(f"select kembali_rp, kembali_oleh = '{toko.kasir['sub']}', kembali_at is not null from pos_void_requests") == [("30000", "t", "t")]


def test_shift_asal_sudah_tutup_masuk_shift_yang_menyerahkan(db, toko):
    n = toko.checkout(toko.payload())
    q = ajukan(db, toko, n["id"])
    lama = tutup(db, toko)
    j(db, f"pos_void_decide({q}, true)", toko.pemilik)
    assert laci(db, lama) == 30000    # hitungan yang sudah ditutup tidak berubah
    tolak(db, f"pos_uang_kembali({q})", "Buka toko", toko.kasir)
    budi = db.user("budi@x.id", peran="kasir")
    db.sql("select pos_shift_open('dev1', 100000)", sebagai=budi)
    d = j(db, "pos_batal_data()", budi)["daftar"]
    assert [x["no"] for x in d] == [n["no"]] and d[0]["selesai"] is None and d[0]["jumlah"] == 30000
    j(db, f"pos_uang_kembali({q})", budi)
    assert laci(db) == 70000 and laci(db, lama) == 30000


def test_belum_disetujui_atau_ditolak_tidak_bisa_diserahkan(db, toko):
    n = toko.checkout(toko.payload())
    q = ajukan(db, toko, n["id"])
    tolak(db, f"pos_uang_kembali({q})", "belum disetujui", toko.kasir)
    j(db, f"pos_void_decide({q}, false)", toko.pemilik)
    tolak(db, f"pos_uang_kembali({q})", "belum disetujui", toko.kasir)
    assert laci(db) == 30000


def test_nota_murah_di_hp_tidak_menyisakan_selisih(db, toko):
    """price_mismatch: laci seharusnya memakai harga server; sesudah batal yang dihitung uang yang benar-benar dibayar."""
    n = toko.checkout(toko.payload(offline=True, total=20000, cash_received=20000))
    assert laci(db) == 30000
    q = ajukan(db, toko, n["id"])
    j(db, f"pos_void_decide({q}, true)", toko.pemilik)
    j(db, f"pos_uang_kembali({q})", toko.kasir)
    assert laci(db) == 0


# ---------- siapa boleh menyetujui ----------
def test_manajer_menyetujui(db, toko):
    m = manajer(db, toko)
    n = toko.checkout(toko.payload())
    q = ajukan(db, toko, n["id"])
    p = j(db, "pos_void_pending()", m)
    assert p[0]["id"] == q and p[0]["boleh"] is True and p[0]["dibuat"] is False
    assert j(db, f"pos_void_decide({q}, true)", m)["approved"] is True
    assert db.sql(f"select decided_by = '{m['sub']}' from pos_void_requests") == [("t",)]


def test_manajer_ditolak(db, toko):
    m = manajer(db, toko)
    kru = aal2(db.user("kru@x.id", peran="kasir"))
    n = toko.checkout(toko.payload())
    q = ajukan(db, toko, n["id"])
    for siapa in (toko.kasir, aal2(toko.kasir), kru, {**m, "aal": "aal1"}):
        tolak(db, f"pos_void_decide({q}, true)", "Khusus pemilik", siapa)
        tolak(db, "pos_void_pending()", "Khusus pemilik", siapa)
    db.sql("select pos_batal_atur(false, null, '')", sebagai=toko.pemilik)
    tolak(db, f"pos_void_decide({q}, true)", "Khusus pemilik", m)
    assert db.sql("select status from pos_notas") == [("lunas",)]


def test_pengajuan_sendiri(db, toko):
    m = manajer(db, toko)
    toko.buka_shift(m)
    n = toko.checkout(toko.payload(kasir=m), kasir=m)
    q = ajukan(db, toko, n["id"], kasir=m)
    assert j(db, "pos_void_pending()", m)[0]["boleh"] is False
    for s in ("true", "false"):
        tolak(db, f"pos_void_decide({q}, {s})", "pengajuanmu sendiri", m)
    # pemilik mengajukan untuk nota manajer: manajer tetap tidak boleh memutuskan notanya sendiri
    db.sql(f"update pos_void_requests set requested_by = '{toko.pemilik['sub']}' where id = {q}")
    tolak(db, f"pos_void_decide({q}, true)", "pengajuanmu sendiri", m)
    assert j(db, f"pos_void_decide({q}, true)", toko.pemilik)["approved"] is True


def test_batas_manajer(db, toko):
    m = manajer(db, toko)
    db.sql("select pos_batal_atur(true, 29999, '')", sebagai=toko.pemilik)
    n = toko.checkout(toko.payload())
    q = ajukan(db, toko, n["id"])
    assert j(db, "pos_void_pending()", m)[0]["boleh"] is False
    tolak(db, f"pos_void_decide({q}, true)", "batas manajer", m)
    db.sql("select pos_batal_atur(true, 30000, '')", sebagai=toko.pemilik)
    assert j(db, f"pos_void_decide({q}, true)", m)["approved"] is True


def test_manajer_tidak_melihat_laporan(db, toko):
    m = manajer(db, toko)
    for f in ("pos_report(null)", "pos_batal_setelan()", "pos_cash_status()", "pos_held_list()", "pos_setoran()"):
        tolak(db, f, "Khusus pemilik", m)
    assert db.sql(f"select role, modules from kk_staff where user_id = '{m['sub']}'") == [("kasir", "{}")]


# ---------- stok ----------
def bahan(db, toko):
    i = db.sql("insert into pos_ingredients(name, unit) values ('Bahan uji batal', 'g') returning id")[0][0]
    db.sql(f"insert into pos_recipes(variant_id, ingredient_id, qty) values ({toko.vid}, {i}, 7)")
    return i


def gerak(db, i):
    return {k: float(v) for k, v in db.sql(f"select kind, sum(qty) from pos_stock_moves where ingredient_id = {i} group by 1")}


def test_belum_dibuat_stok_kembali(db, toko):
    i = bahan(db, toko)
    batal(db, toko, dibuat=False)
    assert gerak(db, i) == {"jual": -14, "batal": 14}


def test_sudah_dibuat_bahan_tercatat_terbuang(db, toko):
    i = bahan(db, toko)
    batal(db, toko, dibuat=True)
    assert gerak(db, i) == {"jual": -14, "batal": 14, "waste": -14}


# ---------- sakelar mati = seperti dulu ----------
def test_mati_seperti_dulu(db, toko):
    db.sql("select pos_batal_atur(false, null, '')", sebagai=toko.pemilik)
    i = bahan(db, toko)
    n = toko.checkout(toko.payload())
    q = int(db.sql(f"select pos_void_request('{n['id']}', 'Salah input')", sebagai=toko.kasir)[0][0])
    j(db, f"pos_void_decide({q}, true)", toko.pemilik)
    assert laci(db) == 0 and gerak(db, i) == {"jual": -14, "batal": 14}
    d = j(db, "pos_batal_data()", toko.kasir)
    assert d["aktif"] is False and d["daftar"] == []
    tolak(db, f"pos_uang_kembali({q})", "Tidak ada uang", toko.kasir)
    assert j(db, f"pos_nota_batal('{KODE}')", {"role": "anon"}) is None


def test_dimatikan_saat_masih_ada_yang_menunggu(db, toko):
    _, q = batal(db, toko)
    db.sql("select pos_batal_atur(false, null, '')", sebagai=toko.pemilik)
    assert len(j(db, "pos_batal_data()", toko.kasir)["daftar"]) == 1
    j(db, f"pos_uang_kembali({q})", toko.kasir)
    assert laci(db) == 0


# ---------- nota pembatalan ----------
def test_nota_online(db, toko):
    n, q = batal(db, toko, **qris(toko))
    anon = {"role": "anon"}
    a = j(db, f"pos_nota_batal('{KODE}')", anon)
    assert a["jumlah"] == 30000 and a["diserahkan"] is None
    db.sql("select pos_batal_atur(true, null, 'Maaf ya, kami salah input.')", sebagai=toko.pemilik)
    j(db, f"pos_uang_kembali({q})", toko.kasir)
    a = j(db, f"pos_nota_batal('{KODE}')", anon)
    assert a["diserahkan"] and a["teks"] == "Maaf ya, kami salah input."
    assert set(a) == {"at", "jumlah", "diserahkan", "teks"}    # tanpa nama siapa pun
    assert j(db, "pos_nota_batal('ABCDE23499')", anon) is None


def test_nota_lunas_tidak_punya_nota_batal(db, toko):
    toko.checkout(toko.payload())
    assert j(db, f"pos_nota_batal('{KODE}')", {"role": "anon"}) is None


# ---------- pemilik mandiri ----------
def test_setelan_dan_kembalikan(db, toko):
    p = toko.pemilik
    db.sql("select pos_batal_atur(true, 50000, 'Teks satu')", sebagai=p)
    db.sql("select pos_batal_atur(false, 60000, 'Teks dua')", sebagai=p)
    db.sql("select pos_batal_kembalikan()", sebagai=p)
    d = j(db, "pos_batal_setelan()", p)
    assert (d["aktif"], d["batas"], d["teks"]) == (True, 50000, "Teks satu")
    db.sql("select pos_batal_kembalikan()", sebagai=p)      # kembalikan lagi = maju lagi
    assert j(db, "pos_batal_setelan()", p)["teks"] == "Teks dua"
    for q, pesan in (("pos_batal_atur(true, -1, '')", "Batas"), ("pos_batal_atur(null, 1, '')", "Sakelar"),
                     (f"pos_batal_atur(true, 1, '{'x' * 201}')", "Teks")):
        tolak(db, q, pesan, p)
    for siapa in (toko.kasir, aal2(toko.kasir), {**p, "aal": "aal1"}):
        for q in ("pos_batal_atur(true, 1, '')", "pos_batal_kembalikan()", "pos_batal_setelan()"):
            tolak(db, q, "Khusus pemilik", siapa)


def test_riwayat_untuk_pemilik(db, toko):
    m = manajer(db, toko)
    n = toko.checkout(toko.payload())
    q = ajukan(db, toko, n["id"], dibuat=True)
    j(db, f"pos_void_decide({q}, true)", m)
    j(db, f"pos_uang_kembali({q})", toko.kasir)
    d = j(db, "pos_batal_setelan()", toko.pemilik)
    r = d["riwayat"][0]
    assert (r["no"], r["mengajukan"], r["memutuskan"], r["menyerahkan"], r["jumlah"], r["dibuat"]) \
        == (n["no"], "kasir@x.id", "manajer@x.id", "kasir@x.id", 30000, True)
    assert d["per_orang"] == [{"nama": "kasir@x.id", "n": 1, "total": 30000}]
    assert {(s["nama"], s["manajer"]) for s in d["staf"]} == {("kasir@x.id", False), ("manajer@x.id", True)}


def test_tamu_dan_bukan_staf(db, toko):
    _, q = batal(db, toko)
    tamu = db.member("6281200000009")
    for siapa in ({"role": "anon"}, tamu):
        for f in ("pos_batal_data()", f"pos_uang_kembali({q})", f"pos_batal_ajukan('{'0' * 8}-0000-0000-0000-{'0' * 12}', 'Salah input', true)"):
            tolak(db, f, "permission denied|Khusus kasir", siapa)


def test_pasang_ulang_dan_batal(db):
    pasang = (AKAR / "kasir" / "uang-kembali.sql").read_text(encoding="utf-8")
    nama = ("pos_void_decide(bigint,boolean)", "pos_void_pending()", "pos_shift_expected(bigint)", "kk__jabatan_peta(text)")
    kini = [db.sql(f"select md5(prosrc) from pg_proc where oid = 'public.{f}'::regprocedure") for f in nama]
    Db._psql(db.nama, pasang)
    assert kini == [db.sql(f"select md5(prosrc) from pg_proc where oid = 'public.{f}'::regprocedure") for f in nama]
    Db._psql(db.nama, (AKAR / "kasir" / "batal-uang-kembali.sql").read_text(encoding="utf-8"))
    # sama persis dengan yang berjalan di database asli 30 Des 2026
    assert [db.sql(f"select md5(prosrc) from pg_proc where oid = 'public.{f}'::regprocedure")[0][0] for f in nama] == [
        "3a921d2cb2943a57096bdad52b1e1aae", "ab2b16773120f10039b84f71c755700e", "a750ee99f9219ab66614df3744e2b182",
        "95fefdf1fab984844225d8cd774c093a"]
    assert db.sql("select to_regprocedure('public.pos_uang_kembali(bigint)') is null") == [("t",)]
    Db._psql(db.nama, pasang)
