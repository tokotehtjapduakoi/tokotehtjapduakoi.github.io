"""Tahap 32: nota otomatis ke WA. Antrean hanya bila sakelar nyala + ada nomor + nota bukan uji; Lunas tidak pernah terhambat;
antrean & nomor hanya untuk service_role; laporan khusus pemilik 2 langkah; batas harian & biaya bulanan; batal-tahap32."""
import json

import pytest

from db import AKAR, Db, SqlError
from test_pos_pesan_online import ANON, t  # noqa: F401  (fixture t)
from test_pos_preorder_wa import lunas, pesan_wa

LAYANAN = {"role": "service_role"}
HP_WA = "6281234567890"


def atur(db, t, **p):
    return json.loads(db.sql(f"select pos_wa_atur($j${json.dumps(p)}$j$::jsonb)", sebagai=t.pemilik)[0][0])


def antrean(db):
    return db.sql("select phone, phone4, kode, sumber, status from pos_wa_queue order by id")


def jual(db, t, kode):
    """Nota jalan kaki (tanpa pesanan online) dengan kode klaim sendiri."""
    return t.checkout(t.payload(code=kode))["id"]


def kirim(db, t, nota, hp=HP_WA, kode="KKKKK23456", siapa=None):
    return db.sql(f"select pos_wa_nota_kirim('{nota}', $h${hp}$h$, $k${kode}$k$)", sebagai=siapa or t.kasir)[0][0]


def ambil(db, n=20):
    return json.loads(db.sql(f"select pos_wa_ambil({n})", sebagai=LAYANAN)[0][0])


def test_sakelar_mati_bawaan_tidak_ada_antrean(db, t):
    k = pesan_wa(db, t, phone=HP_WA, promo=False)
    lunas(db, t, k)
    assert antrean(db) == []
    assert db.sql("select pos_wa_aktif()", sebagai=t.kasir) == [("f",)]
    assert kirim(db, t, jual(db, t, "KKKKK23456")) == "mati"
    assert antrean(db) == []
    assert ambil(db) == {"rows": [], "alasan": "mati"}


def test_pesanan_online_dengan_nomor_masuk_antrean(db, t):
    atur(db, t, wa_auto=True)
    assert db.sql("select pos_wa_aktif()", sebagai=t.kasir) == [("t",)]
    k = pesan_wa(db, t, phone=HP_WA, promo=False)
    lunas(db, t, k)
    kode = db.sql(f"select claim_code from pos_preorders where code = '{k}'")[0][0]
    assert antrean(db) == [(HP_WA, "7890", kode, "online", "antre")]


def test_tanpa_nomor_tidak_antre(db, t):
    atur(db, t, wa_auto=True)
    lunas(db, t, pesan_wa(db, t))
    assert antrean(db) == []
    assert kirim(db, t, jual(db, t, "KKKKK23456"), hp="") == "nomor"
    assert kirim(db, t, db.sql("select id from pos_notas order by received_at desc limit 1")[0][0], hp="0812") == "nomor"
    assert antrean(db) == []


def test_nota_uji_tidak_antre(db, t):
    atur(db, t, wa_auto=True)
    db.sql("select pos_test_mode('dev1', 120)", sebagai=t.pemilik)
    k = pesan_wa(db, t, phone=HP_WA, promo=False)
    lunas(db, t, k, test=True)
    assert antrean(db) == []
    uji = t.checkout(t.payload(code="ZZZZZ23457", test=True))["id"]
    with pytest.raises(SqlError):  # nota uji tidak punya kode kartu: ditolak
        kirim(db, t, uji, kode="ZZZZZ23457")
    assert antrean(db) == []


def test_kasir_kirim_nota_sendiri_dengan_kode_yang_cocok(db, t):
    atur(db, t, wa_auto=True)
    nota = jual(db, t, "KKKKK23456")
    with pytest.raises(SqlError, match="Kode nota tidak cocok"):
        kirim(db, t, nota, kode="QQQQQ23456")
    kasir2 = db.user("kasir2@x.id", peran="kasir")
    with pytest.raises(SqlError, match="Nota tidak ditemukan"):
        kirim(db, t, nota, siapa=kasir2)
    with pytest.raises(SqlError, match="permission denied"):
        kirim(db, t, nota, siapa=ANON)
    assert kirim(db, t, nota, hp="0812 3456 7890", kode="KKKKK-23456") == "antre"
    assert kirim(db, t, nota, hp="081299999999") == "sudah"  # satu WA per nota
    assert antrean(db) == [(HP_WA, "7890", "KKKKK23456", "kasir", "antre")]
    db.sql(f"alter table pos_notas disable trigger pos_nota_lock; update pos_notas set received_at = now() - interval '4 hours' "
           f"where id = '{nota}'; alter table pos_notas enable trigger pos_nota_lock")
    with pytest.raises(SqlError, match="Nota tidak ditemukan"):
        kirim(db, t, nota)


def test_antrean_dan_nomor_hanya_service_role(db, t):
    atur(db, t, wa_auto=True)
    kirim(db, t, jual(db, t, "KKKKK23456"))
    for siapa in (ANON, t.kasir, t.pemilik):
        with pytest.raises(SqlError, match="permission denied"):
            db.sql("select phone from pos_wa_queue", sebagai=siapa)
        for q in ("select pos_wa_ambil(5)", "select pos_wa_hasil(1, true)", "select pos_wa_status('x', 'read')",
                  "select pos__wa_antre(gen_random_uuid(), '6281234567890', 'ABCDE23456', 'kasir')"):
            with pytest.raises(SqlError, match="permission denied"):
                db.sql(q, sebagai=siapa)
    assert db.sql("select count(*) from pos_wa_queue", sebagai=LAYANAN) == [("1",)]


def test_laporan_dan_atur_khusus_pemilik_2_langkah(db, t):
    pemilik_aal1 = db.user("pemilik2@x.id", peran="pemilik")
    for siapa in (ANON, t.kasir, pemilik_aal1):
        with pytest.raises(SqlError):
            db.sql("select pos_wa_laporan()", sebagai=siapa)
        with pytest.raises(SqlError):
            db.sql("""select pos_wa_atur('{"wa_auto": true}')""", sebagai=siapa)
    with pytest.raises(SqlError, match="tidak dikenal"):
        atur(db, t, wa_cost=1)
    with pytest.raises(SqlError):
        atur(db, t, wa_daily_limit=0)
    r = atur(db, t, wa_auto=True, wa_daily_limit=30, wa_monthly_cap=200000)
    assert (r["aktif"], r["batas_harian"], r["batas_bulan"], r["terkirim"], r["biaya"]) == (True, 30, 200000, 0, 0)
    kirim(db, t, jual(db, t, "KKKKK23456"))
    lap = db.sql("select pos_wa_laporan()", sebagai=t.pemilik)[0][0]
    assert HP_WA not in lap and json.loads(lap)["antre"] == 1
    assert db.sql("select count(*) from pos_audit where action = 'wa_nota'") == [("1",)]


def test_ambil_hasil_batas_harian_biaya_dan_ulang(db, t):
    atur(db, t, wa_auto=True, wa_daily_limit=1)
    a, b = jual(db, t, "AAAAA23456"), jual(db, t, "BBBBB23456")
    kirim(db, t, a, kode="AAAAA23456")
    kirim(db, t, b, hp="6289876543210", kode="BBBBB23456")
    r = ambil(db)
    assert len(r["rows"]) == 1 and r["rows"][0]["phone"] == HP_WA and r["rows"][0]["kode"] == "AAAAA23456"
    assert r["rows"][0]["total"] == 30000 and r["rows"][0]["no"].startswith("K")
    assert ambil(db) == {"rows": [], "alasan": "batas_harian"}  # yang sedang dikirim ikut dihitung
    i = r["rows"][0]["id"]
    assert db.sql(f"select pos_wa_hasil({i}, true, 'wamid.A')", sebagai=LAYANAN) == [("terkirim",)]
    assert db.sql(f"select phone, kode, cost_est, wamid from pos_wa_queue where id = {i}") == [(None, None, "357", "wamid.A")]
    assert ambil(db)["alasan"] == "batas_harian"
    # batas biaya bulan: 357 sudah terpakai, sisa < 357 -> berhenti
    atur(db, t, wa_daily_limit=50, wa_monthly_cap=700)
    assert ambil(db) == {"rows": [], "alasan": "batas_bulan"}
    atur(db, t, wa_monthly_cap=100000)
    j = ambil(db)["rows"][0]["id"]
    # gagal sementara: tetap antre, dicoba lagi 2 menit kemudian; 5 kali gagal -> gagal, nomor dibuang
    assert db.sql(f"select pos_wa_hasil({j}, false, null, '503', true)", sebagai=LAYANAN) == [("antre",)]
    assert db.sql(f"select attempts, next_at > now() + interval '1 minute', phone is not null from pos_wa_queue where id = {j}") == [("1", "t", "t")]
    assert ambil(db)["rows"] == []  # belum waktunya
    db.sql(f"update pos_wa_queue set attempts = 4, next_at = now() where id = {j}")
    assert db.sql(f"select pos_wa_hasil({j}, false, null, '503', true)", sebagai=LAYANAN) == [("gagal",)]
    assert db.sql(f"select phone, kode, phone4 from pos_wa_queue where id = {j}") == [(None, None, "3210")]
    # webhook: sampai / gagal
    db.sql("select pos_wa_status('wamid.A', 'delivered')", sebagai=LAYANAN)
    lap = json.loads(db.sql("select pos_wa_laporan()", sebagai=t.pemilik)[0][0])
    assert (lap["terkirim"], lap["sampai"], lap["gagal"], lap["biaya"]) == (1, 1, 1, 357)
    db.sql("select pos_wa_status('wamid.A', 'failed', '131049 x')", sebagai=LAYANAN)
    lap = json.loads(db.sql("select pos_wa_laporan()", sebagai=t.pemilik)[0][0])
    assert (lap["terkirim"], lap["gagal"], lap["biaya"]) == (0, 2, 0)


def test_4xx_langsung_gagal_dan_nota_batal_tidak_dikirim(db, t):
    atur(db, t, wa_auto=True)
    a, b = jual(db, t, "AAAAA23456"), jual(db, t, "BBBBB23456")
    kirim(db, t, a, kode="AAAAA23456")
    kirim(db, t, b, kode="BBBBB23456")
    db.sql(f"update pos_notas set status = 'batal', voided_at = now() where id = '{b}'")
    rows = ambil(db)["rows"]
    assert len(rows) == 1
    assert db.sql(f"select pos_wa_hasil({rows[0]['id']}, false, null, '400 131026', false)", sebagai=LAYANAN) == [("gagal",)]
    assert db.sql("select status, last_error, phone from pos_wa_queue order by id") == [
        ("gagal", "400 131026", None), ("gagal", "nota batal", None)]


def test_antrean_rusak_tidak_menahan_lunas(db, t):
    atur(db, t, wa_auto=True)
    db.sql("alter table pos_wa_queue rename to pos_wa_queue_rusak")
    k = pesan_wa(db, t, phone=HP_WA, promo=False)
    lunas(db, t, k)  # tetap lunas walau antrean WA gagal
    assert db.sql(f"select n.status from pos_preorders p join pos_notas n on n.id = p.nota_id where p.code = '{k}'") == [("lunas",)]


def test_batal_tahap32(db, t):
    atur(db, t, wa_auto=True)
    kirim(db, t, jual(db, t, "KKKKK23456"))
    # urutan batal: tahap terbaru dulu (33 lalu 32)
    Db._psql(db.nama, (AKAR / "kasir" / "batal-tahap33.sql").read_text())
    Db._psql(db.nama, (AKAR / "kasir" / "batal-tahap32.sql").read_text())
    assert db.sql("select count(*) from pg_proc where proname ~ '^pos_{1,2}wa_'") == [("0",)]
    assert db.sql("select to_regclass('public.pos_wa_queue') is null") == [("t",)]
    assert db.sql("select count(*) from information_schema.columns where table_name = 'pos_settings' and column_name like 'wa_%'") == [("0",)]
    lunas(db, t, pesan_wa(db, t, phone=HP_WA, promo=False))  # pesanan online dengan nomor tetap jalan


def test_cek_rahasia_cron_hanya_service_role(db, t):
    for siapa in (ANON, t.kasir, t.pemilik):
        with pytest.raises(SqlError, match="permission denied"):
            db.sql("select pos_wa_cron_cek(repeat('a', 64))", sebagai=siapa)
    # tanpa Vault (uji lokal) atau rahasia salah: selalu false
    for s in ("repeat('a', 64)", "'x'", "null"):
        assert db.sql(f"select pos_wa_cron_cek({s})", sebagai=LAYANAN) == [("f",)]


def test_batal_tahap33_lalu_jalankan_ulang(db):
    db.sql((AKAR / "kasir" / "batal-tahap33.sql").read_text())
    assert db.sql("select count(*) from pg_proc where proname = 'pos_wa_cron_cek'") == [("0",)]
    db.sql((AKAR / "kasir" / "setup.sql").read_text())
    assert db.sql("select count(*) from pg_proc where proname = 'pos_wa_cron_cek'") == [("1",)]
