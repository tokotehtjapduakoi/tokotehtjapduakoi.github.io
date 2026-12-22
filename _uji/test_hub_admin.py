"""Peran admin (kolam/hub-admin.sql): pemilik mencentang modul; server memeriksa modul dari alamat panggilan + kode 2 langkah."""
import json

import pytest

from db import SqlError, aal2


def jalur(p):
    """Seperti PostgREST: alamat panggilan tersedia di request.path."""
    return f"do $kk$ begin perform set_config('request.path', '{p}', false); end $kk$;\n"


SEMUA = ("booth", "cek")  # pemilik 10 Des: Kolam & Mahjong khusus pemilik

# Daftar final KHUSUS PEMILIK (keputusan pemilik 4 Des): admin ditolak walau semua modul dicentang.
KHUSUS_PEMILIK = [
    # laporan keuangan/omzet, HPP & stok bernilai rupiah, ekspor, cadangan
    "pos_report", "pos_report_extra", "pos_report_range", "pos_weekly_report", "pos_menu_margin", "pos_payroll",
    "pos_export_notas", "pos_backup", "pos_stock_status", "pos_stock_report", "pos_stock_in", "pos_ingredient_save",
    # harga menu, diskon, metode bayar
    "pos_item_save", "pos_variant_save", "pos_option_save", "pos_discount_save", "pos_method_save",
    # hadiah/poin/harga/program
    "booth_settings_save", "booth_voucher_create", "mj_admin_set", "mj_gate_set", "mj_code_make", "mj_code_off",
    "kk_set_legacy_claim", "kk_set_kasir_nota_manual",
    # hapus/batal nota & void
    "booth_ticket_cancel", "kk_delete_receipt",
    # Kolam & Mahjong seluruhnya (10 Des)
    "kk_posting_bonus", "kk_voucher_report", "kk_reset_pin", "mj_admin", "mj_block",
    # Kasir lain: antrean lewat kk_is_staff; selain batal nota kecil semuanya khusus pemilik
    "pos_payroll", "pos_waste_record", "pos_selisih_batas_set", "pos_klaim_kasir", "pos_admin_void_max_set",
    # staf, peran, keamanan, perangkat
    "kk_set_staff", "kk_set_peran", "kk_set_jabatan", "kk_peran_log", "pos_staff_remove", "pos_staff_invite_create",
    "pos_security_status", "pos_settings_save", "pos_site_set", "pos_device_decide", "booth_device_decide",
    # kas
    "pos_cash_move", "pos_cash_status", "pos_cash_expense_decide", "pos_kasbon_add", "pos_kasbon_settle",
    "pos_shift_force_close",
]


def pemilik_admin(db, modul=("booth", "cek")):
    bos = aal2(db.user("bos@x.id", peran="pemilik"))
    adm = db.user("adm@x.id", peran="kasir")
    db.sql(f"select kk_set_peran('{adm['sub']}', 'admin', '{json.dumps(list(modul))}')", sebagai=bos)
    return bos, adm


def boleh(db, klaim, p):
    return db.sql(jalur(p) + "select kk_owner_mfa()", sebagai=klaim)[-1][0] == "t"


def test_pemilik_tetap_semua_tanpa_jalur(db):
    bos = aal2(db.user("bos@x.id", peran="pemilik"))
    assert db.sql("select kk_owner_mfa()", sebagai=bos) == [("t",)]
    assert boleh(db, bos, "/rpc/pos_report")


def test_admin_hanya_modul_dicentang(db):
    _, adm = pemilik_admin(db)
    a2 = aal2(adm)
    assert boleh(db, a2, "/rpc/booth_admin_overview")
    assert boleh(db, a2, "/cb_tas")
    assert not boleh(db, a2, "/rpc/pos_report")  # keuangan tidak dicentang
    assert not boleh(db, a2, "/rpc/pos_stock_status")
    assert not boleh(db, a2, "/rpc/mj_admin")
    assert not boleh(db, a2, "/kk_members")
    assert not boleh(db, a2, "")  # tanpa PostgREST (Storage, SQL langsung): ditolak


def test_admin_wajib_kode_2_langkah(db):
    _, adm = pemilik_admin(db)
    assert not boleh(db, adm, "/rpc/booth_admin_overview")  # aal1


def test_urusan_staf_selalu_khusus_pemilik(db):
    _, adm = pemilik_admin(db, SEMUA)
    a2 = aal2(adm)
    for p in ("/rpc/kk_set_staff", "/rpc/kk_set_peran", "/rpc/pos_staff_remove", "/rpc/pos_backup",
              "/rpc/pos_security_status", "/kk_staff"):
        assert not boleh(db, a2, p), p
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql(jalur("/rpc/kk_set_peran") + f"select kk_set_peran('{adm['sub']}', 'kasir', '[]')", sebagai=a2)


def test_fungsi_modul_jalan_untuk_admin(db):
    _, adm = pemilik_admin(db)
    a2 = aal2(adm)
    r = db.sql(jalur("/rpc/cb_ringkas") + "select cb_ringkas() ? 'belum'", sebagai=a2)
    assert r[-1] == ("t",)
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql(jalur("/rpc/pos_report") + "select pos_report()", sebagai=a2)


def test_kasir_biasa_tidak_berubah(db):
    k = aal2(db.user("k@x.id", peran="kasir"))
    assert not boleh(db, k, "/rpc/booth_admin_overview")


def test_set_peran_dicatat_dan_dicabut(db):
    bos, adm = pemilik_admin(db, ("booth",))
    saya = json.loads(db.sql("select kk_peran_saya()", sebagai=aal2(adm))[0][0])
    assert saya["role"] == "admin" and saya["modules"] == ["booth"]
    db.sql(f"select kk_set_peran('{adm['sub']}', 'kasir', '[]')", sebagai=bos)
    assert db.sql(f"select role, modules from kk_staff where user_id = '{adm['sub']}'") == [("kasir", "{}")]
    log = json.loads(db.sql("select kk_peran_log()", sebagai=bos)[0][0])
    assert [x["ke"] for x in log] == ["kasir", "admin"]
    assert db.sql("select count(*) from pos_audit where tbl = 'kk_staff' and action = 'peran'") == [("2",)]


def test_set_peran_aturan(db):
    bos, adm = pemilik_admin(db)
    with pytest.raises(SqlError, match="Modul tidak dikenal"):
        db.sql(f"select kk_set_peran('{adm['sub']}', 'admin', '[\"dompet\"]')", sebagai=bos)
    for m in ("kolam", "mahjong"):  # 10 Des: tidak bisa lagi diberikan ke admin
        with pytest.raises(SqlError, match="Modul tidak dikenal"):
            db.sql(f"select kk_set_peran('{adm['sub']}', 'admin', '[\"{m}\"]')", sebagai=bos)
    db.sql(f"select kk_set_peran('{adm['sub']}', 'admin', '[]')", sebagai=bos)  # admin tanpa modul: hanya batal nota kecil
    with pytest.raises(SqlError, match="sendiri"):
        db.sql(f"select kk_set_peran('{bos['sub']}', 'admin', '[\"booth\"]')", sebagai=bos)
    bos2 = db.user("bos2@x.id", peran="pemilik")
    with pytest.raises(SqlError, match="pemilik tidak diubah"):
        db.sql(f"select kk_set_peran('{bos2['sub']}', 'admin', '[\"booth\"]')", sebagai=bos)
    with pytest.raises(SqlError, match="Khusus pemilik"):  # pemilik tanpa kode 2 langkah
        db.sql(f"select kk_set_peran('{adm['sub']}', 'kasir', '[]')", sebagai={**bos, "aal": "aal1"})


def test_khusus_pemilik_ditolak_walau_semua_modul(db):
    bos, adm = pemilik_admin(db, SEMUA)
    a2 = aal2(adm)
    for fn in KHUSUS_PEMILIK:
        assert not boleh(db, a2, "/rpc/" + fn), fn
        assert boleh(db, bos, "/rpc/" + fn), fn  # pemilik tetap boleh
    # panggilan sungguhan ditolak server
    for q in ("select pos_report()", "select pos_cash_status()", "select booth_settings_save('{}'::jsonb)",
              "select mj_admin_set('{}'::jsonb)", "select kk_set_legacy_claim(true)"):
        fn = q.split("(")[0].split()[-1]
        with pytest.raises(SqlError, match="Khusus pemilik"):
            db.sql(jalur("/rpc/" + fn) + q, sebagai=a2)


def test_modul_kasir_dan_keuangan_tidak_bisa_diberikan(db):
    bos, adm = pemilik_admin(db)
    for m in ("kasir", "keuangan"):
        with pytest.raises(SqlError, match="khusus pemilik"):
            db.sql(f"select kk_set_peran('{adm['sub']}', 'admin', '[\"booth\", \"{m}\"]')", sebagai=bos)


def test_nama_fungsi_di_encode_tetap_khusus_pemilik(db):
    """Audit 8 Des: /rpc/kk_set%5Fstaff tidak boleh lolos sebagai modul kolam."""
    _, adm = pemilik_admin(db, SEMUA)
    a2 = aal2(adm)
    for p in ("/rpc/kk_set%5Fstaff", "/rpc/booth_settings%5Fsave", "/rpc/mj_admin%5Fset", "/kk%5Fstaff", "/rpc/KK_SET_STAFF"):
        assert not boleh(db, a2, p), p
    assert boleh(db, a2, "/rpc/booth_admin_overview")


# ---------- Admin di Kasir: batal nota kecil (pemilik 10 Des) ----------
from test_pos_checkout import Toko  # noqa: E402
from test_pos_stok import kode_acak  # noqa: E402


def ajukan_batal(db, toko, nota):
    return int(db.sql(f"select pos_void_request('{nota['id']}', 'salah input menu')", sebagai=toko.kasir)[0][0])


def test_admin_setujui_batal_kecil_maks_1_per_shift(db):
    toko = Toko(db)
    adm = db.user("adm@x.id", peran="kasir")
    db.sql(f"select kk_set_peran('{adm['sub']}', 'admin', '[]')", sebagai=toko.pemilik)
    a2 = aal2(adm)
    assert boleh(db, a2, "/rpc/pos_void_pending") and boleh(db, a2, "/rpc/pos_void_decide")
    assert not boleh(db, a2, "/rpc/pos_report") and not boleh(db, a2, "/rpc/booth_admin_overview")
    n1, n2 = (toko.checkout(toko.payload(code=kode_acak())) for _ in range(2))
    q1, q2 = ajukan_batal(db, toko, n1), ajukan_batal(db, toko, n2)
    db.sql(jalur("/rpc/pos_void_decide") + f"select pos_void_decide({q1}, true)", sebagai=a2)
    with pytest.raises(SqlError, match="1 batal nota per shift"):
        db.sql(jalur("/rpc/pos_void_decide") + f"select pos_void_decide({q2}, true)", sebagai=a2)
    db.sql(jalur("/rpc/pos_void_decide") + f"select pos_void_decide({q2}, false)", sebagai=a2)  # menolak tetap boleh
    assert db.sql(f"select status from pos_notas where id in ('{n1['id']}', '{n2['id']}') order by status") == [("batal",), ("lunas",)]


def test_admin_batal_di_atas_batas_ditolak_pemilik_bisa_ubah_batas(db):
    toko = Toko(db)
    adm = db.user("adm@x.id", peran="kasir")
    db.sql(f"select kk_set_peran('{adm['sub']}', 'admin', '[\"booth\"]')", sebagai=toko.pemilik)
    a2 = aal2(adm)
    db.sql("select pos_admin_void_max_set(10000)", sebagai=toko.pemilik)  # nota contoh Rp15.000
    q = ajukan_batal(db, toko, toko.checkout(toko.payload(code=kode_acak())))
    with pytest.raises(SqlError, match="sampai Rp10000"):
        db.sql(jalur("/rpc/pos_void_decide") + f"select pos_void_decide({q}, true)", sebagai=a2)
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql(jalur("/rpc/pos_admin_void_max_set") + "select pos_admin_void_max_set(99999)", sebagai=a2)
    db.sql(f"select pos_void_decide({q}, true)", sebagai=toko.pemilik)  # pemilik tanpa batas
