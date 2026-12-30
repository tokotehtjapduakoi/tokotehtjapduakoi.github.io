import hashlib
import json
import re
import uuid

import pytest

from db import SqlError, aal2

KODE = "ABCDE23456"


class Toko:
    """Toko siap jual: kasir + HP disetujui + shift terbuka + Teh Tarik 14 oz Rp15.000."""

    def __init__(self, db):
        self.db = db
        self.kasir = db.user("kasir@x.id", peran="kasir")
        self.pemilik = aal2(db.user("pemilik@x.id", peran="pemilik"))
        item = db.sql("select pos_item_save('{\"name\":\"Teh Tarik\"}')", sebagai=self.pemilik)[0][0]
        self.vid = int(db.sql(f"select pos_variant_save('{{\"item_id\":{item},\"name\":\"14 oz\",\"price\":15000}}')",
                              sebagai=self.pemilik)[0][0])
        db.sql("select pos_device_request('dev1','HP Kasir')", sebagai=self.kasir)
        db.sql("select pos_device_decide('dev1', true)", sebagai=self.pemilik)
        self.buka_shift(self.kasir)
        self.tunai = int(db.sql("select id from pos_pay_methods where kind='tunai'")[0][0])
        self.qris = int(db.sql("select id from pos_pay_methods where kind='qris'")[0][0])

    def buka_shift(self, kasir):
        """Buka shift lewat pos_shift_open; shift yang masih terbuka ditutup dulu (satu laci)."""
        self.db.sql("update pos_shifts set closed_at = now(), handover = false where closed_at is null")
        self.db.sql("select pos_shift_open('dev1', 0)", sebagai=kasir)
        # dibuka 5 hari lalu supaya nota offline berjam HP lampau jatuh di dalam shift
        self.db.sql(f"update pos_shifts set opened_at = now() - interval '5 days' where cashier = '{kasir['sub']}' "
                    "and closed_at is null")

    def foto(self, kasir, nama):
        self.db.sql(f"insert into storage.objects(bucket_id, name) values ('bukti', $n${nama}$n$)", sebagai=kasir)
        return nama

    def payload(self, kasir=None, foto=True, **ubah):
        kasir = kasir or self.kasir
        nid = ubah.pop("id", None) or str(uuid.uuid4())
        p = {"id": nid, "device": "dev1", "client_at": "now", "offline": False,
             "lines": [{"variant_id": self.vid, "qty": 2}], "discount_id": None, "voucher_code": None,
             "method_id": self.tunai, "total": 30000, "cash_received": 50000,
             "photo_path": f"{kasir['sub']}/{nid}.jpg", "customer_phone": None, "code": KODE}
        p.update(ubah)
        if foto and p["photo_path"] == f"{kasir['sub']}/{nid}.jpg":
            self.foto(kasir, p["photo_path"])
        return p

    def checkout(self, p, kasir=None):
        if p["client_at"] == "now":
            p = {**p, "client_at": self.db.sql("select now()")[0][0]}
        q = f"select pos_checkout($j${json.dumps(p)}$j$::jsonb)"
        return json.loads(self.db.sql(q, sebagai=kasir or self.kasir)[0][0])

    def ditolak(self, p, pesan, kasir=None):
        with pytest.raises(SqlError, match=pesan):
            self.checkout(p, kasir)


@pytest.fixture
def toko(db):
    return Toko(db)


def kode_hash(k):
    return hashlib.sha256(k.encode()).hexdigest()


def test_checkout_ok(db, toko):
    r = toko.checkout(toko.payload())
    assert r["total"] == 30000 and r["pulls"] == 1 and r["code_status"] == "aktif" and r["change"] == 20000
    assert re.match(r"^K\d{6}-001$", r["no"])
    assert db.sql(f"select change, subtotal, server_total, price_mismatch, held from pos_notas where id='{r['id']}'") \
        == [("20000", "30000", "30000", "f", "f")]
    assert db.sql("select nota, total, code_hash, created_by from kk_receipts") \
        == [(r["no"], "30000", kode_hash(KODE), toko.kasir["sub"])]
    assert db.sql("select item_name, variant_name, qty, price, free from pos_nota_lines") \
        == [("Teh Tarik", "14 oz", "2", "15000", "f")]
    # nomor urut harian
    r2 = toko.checkout(toko.payload(code="ABCDE23457"))
    assert r2["no"] == r["no"][:-3] + "002"


def test_checkout_idempoten(db, toko):
    p = toko.payload()
    a = toko.checkout(p)
    b = toko.checkout(p)
    assert a == b
    assert db.sql("select count(*) from pos_notas") == [("1",)]
    assert db.sql("select count(*) from kk_receipts") == [("1",)]
    # kasir lain tidak bisa memakai id yang sama
    lain = db.user("lain@x.id", peran="kasir")
    toko.buka_shift(lain)  # shift kasir pertama ditutup; id nota tetap milik kasir pertama
    toko.ditolak({**p, "photo_path": toko.foto(lain, f"{lain['sub']}/x.jpg")}, "ID nota sudah dipakai", lain)


def test_harga_dari_klien_diabaikan(db, toko):
    toko.ditolak(toko.payload(total=1000, cash_received=1000), "Harga berubah, muat ulang menu")
    assert db.sql("select count(*) from pos_notas") == [("0",)]


def mundurkan_harga(db, toko):
    """Harga 15.000 berlaku sejak 1 jam lalu; 16.000 berlaku mulai sekarang."""
    db.sql("update pos_price_history set valid_from = now() - interval '1 hour'")
    db.sql(f"select pos_variant_save('{{\"id\":{toko.vid},\"price\":16000}}')", sebagai=toko.pemilik)
    return db.sql("select now() - interval '30 minutes'")[0][0]


def test_offline_harga_lama(db, toko):
    dulu = mundurkan_harga(db, toko)
    r = toko.checkout(toko.payload(offline=True, client_at=dulu, lines=[{"variant_id": toko.vid, "qty": 1}],
                                   total=15000, cash_received=15000))
    assert db.sql(f"select total, server_total, price_mismatch, offline from pos_notas where id='{r['id']}'") \
        == [("15000", "15000", "f", "t")]
    # online memakai harga sekarang
    toko.ditolak(toko.payload(lines=[{"variant_id": toko.vid, "qty": 1}], total=15000, cash_received=15000,
                              code="ABCDE23457"), "Harga berubah")


def test_offline_harga_beda_ditandai(db, toko):
    dulu = mundurkan_harga(db, toko)
    r = toko.checkout(toko.payload(offline=True, client_at=dulu, lines=[{"variant_id": toko.vid, "qty": 1}],
                                   total=14000, cash_received=14000))
    assert r["total"] == 14000 and r["code_status"] == "aktif"
    assert db.sql(f"select total, server_total, price_mismatch from pos_notas where id='{r['id']}'") \
        == [("14000", "15000", "t")]
    assert db.sql("select total from kk_receipts") == [("14000",)]


def test_tanpa_foto_ditolak(db, toko):
    toko.ditolak(toko.payload(photo_path=""), "Foto bukti wajib")
    toko.ditolak(toko.payload(foto=False), "Foto bukti tidak ditemukan")  # path benar, belum diunggah
    toko.ditolak(toko.payload(foto=False, offline=True), "Foto bukti tidak ditemukan")


def test_foto_milik_orang_lain_ditolak(db, toko):
    lain = db.user("lain@x.id", peran="kasir")
    foto_lain = toko.foto(lain, f"{lain['sub']}/a.jpg")
    toko.ditolak(toko.payload(photo_path=foto_lain), "Foto bukti tidak ditemukan")
    # foto yang sudah dipakai nota lain tidak bisa dipakai lagi
    p = toko.payload()
    toko.checkout(p)
    toko.ditolak(toko.payload(photo_path=p["photo_path"], code="ABCDE23457"), "Foto bukti sudah dipakai")


def test_perangkat_belum_disetujui_ditolak(db, toko):
    toko.ditolak(toko.payload(device="baru"), "Perangkat belum disetujui")
    db.sql("select pos_device_request('dev2','HP baru')", sebagai=toko.kasir)
    toko.ditolak(toko.payload(device="dev2"), "Perangkat belum disetujui")
    toko.ditolak(toko.payload(device="dev2", offline=True), "Perangkat belum disetujui")
    # dicabut: online ditolak, offline sesudah dicabut ditolak
    db.sql("select pos_device_decide('dev1', false)", sebagai=toko.pemilik)
    toko.ditolak(toko.payload(), "Perangkat belum disetujui")
    toko.ditolak(toko.payload(offline=True), "Perangkat belum disetujui")


def test_perangkat_dicabut_offline_ditahan(db, toko):
    dulu = db.sql("select now() - interval '10 minutes'")[0][0]
    db.sql("select pos_device_decide('dev1', false)", sebagai=toko.pemilik)
    r = toko.checkout(toko.payload(offline=True, client_at=dulu))
    assert r["code_status"] == "ditahan"
    assert db.sql("select held from kk_receipts") == [("t",)]
    assert db.sql("select held from pos_notas") == [("t",)]
    m = db.member("6281200000001")
    assert db.sql("select kk_claim_code('ABCDE-23456')->>'status'", sebagai=m) == [("pending",)]


def test_tanpa_shift_ditolak(db, toko):
    db.sql("update pos_shifts set closed_at = now()")
    toko.ditolak(toko.payload(), "Buka shift dulu")
    # shift terbuka milik kasir lain tidak dihitung
    lain = db.user("lain@x.id", peran="kasir")
    toko.buka_shift(lain)
    toko.ditolak(toko.payload(), "Buka shift dulu")


def test_kode_terikat_nomor_7_hari(db, toko):
    r = toko.checkout(toko.payload(customer_phone="0812-3456-7890"))
    assert db.sql("select bound_phone, expires_at - (select received_at from pos_notas) from kk_receipts") \
        == [("6281234567890", "7 days")]
    assert db.sql("select customer_phone from pos_notas") == [("6281234567890",)]
    assert r["expires_at"]
    toko.ditolak(toko.payload(customer_phone="12345", code="ABCDE23457"), "Nomor HP pelanggan tidak valid")


def test_kode_tanpa_nomor_24_jam(db, toko):
    toko.checkout(toko.payload())
    assert db.sql("select bound_phone, expires_at - (select received_at from pos_notas) from kk_receipts") \
        == [(None, "1 day")]


def test_kode_klaim_divalidasi(db, toko):
    for k in ("", None, "ABCDE2345", "ABCDE2345O", "ABCDE23451"):
        toko.ditolak(toko.payload(code=k), "Kode klaim tidak valid")
    toko.checkout(toko.payload())
    toko.ditolak(toko.payload(), "Kode bentrok, coba lagi")
    assert db.sql("select count(*) from pos_notas") == [("1",)]
    # kode dari nota POS bisa diklaim member
    m = db.member("6281200000001")
    assert db.sql("select kk_claim_code('ABCDE-23456')->>'status'", sebagai=m) == [("ok",)]


def test_nota_terkunci(db, toko):
    r = toko.checkout(toko.payload())
    for q in ("update pos_notas set total = 1", "update pos_notas set method_id = method_id + 1",
              "delete from pos_notas", "update pos_nota_lines set qty = 9", "delete from pos_nota_lines"):
        with pytest.raises(SqlError, match="Nota terkunci"):
            db.sql(q)
    db.sql("update pos_notas set status = 'batal', voided_at = now(), held = true")  # kolom yang boleh berubah
    db.sql("update pos_notas set held = false")
    for q in ("update pos_notas set status = 'lunas'", "update pos_notas set voided_at = now() - interval '1 day'",
              "update pos_notas set voided_at = null"):
        with pytest.raises(SqlError, match="Nota terkunci"):
            db.sql(q)
    assert db.sql("select total, status, held from pos_notas") == [(str(r["total"]), "batal", "f")]
    for t in ("pos_notas", "pos_nota_lines", "pos_counters", "pos_shifts"):
        with pytest.raises(SqlError, match="permission denied"):
            db.sql(f"update {t} set id = id" if t != "pos_counters" else f"update {t} set seq = 0",
                   sebagai=toko.kasir)
    # tidak ada fungsi pos_* yang bisa dipanggil klien selain daftar yang diketahui
    klien = {r[0] for r in db.sql(
        "select p.proname from pg_proc p where p.pronamespace='public'::regnamespace and p.proname like 'pos%' "
        "and has_function_privilege('authenticated', p.oid, 'execute')")}
    assert klien - {  # stok gelombang (a): pemilik/Claude, dicek di test_stok_gelombang_a.py
        "pos_stok_draf_tambah", "pos_stok_draf_ubah", "pos_stok_draf_list", "pos_stok_draf_setujui",
        "pos_stok_draf_tolak", "pos_stok_draf_tandai_dompet", "pos_stok_cari_bahan", "pos_stok_hpp_cara_set", "pos_stok_po_buat", "pos_stok_draf_bayar",
        "pos_stok_po_tiba", "pos_stok_utang_list", "pos_stok_utang_lunas", "pos_stok_retur",
        "pos_stok_pindah", "pos_stok_hitung_gudang", "pos_stok_jenis_set", "pos_stok_lokasi", "pos_stok_belanja",
        "pos_stok_harga_riwayat", "pos_stok_biaya_promo",
        "pos_stok_jendela", "pos_stok_buka_list", "pos_stok_hitung_buka", "pos_stok_tengah", "pos_stok_pemakaian", "pos_stok_riwayat",
        "pos_stok_setelan_hitung", "pos_stok_batch_tambah", "pos_stok_batch_habis", "pos_stok_batch_list", "pos_stok_perkiraan",
        "pos_stok_peringatan_harga", "pos_stok_nilai", "pos_stok_uji", "pos_stok_tren_waste", "pos_stok_rekap_belanja", "pos_stok_faktor_set", "pos_stok_faktor", "pos_stok_besok_beli", "pos_stok_untuk_kasir", "pos_stok_porsi_menipis_set", "pos_stok_lewati"} == {"pos_device_request", "pos_devices_list", "pos_device_decide", "pos_catalog", "pos_public_menu", "pos_catalog_all", "pos_item_save",
                     "pos_variant_save", "pos_option_save", "pos_method_save", "pos_discount_save", "pos_me", "pos_checkout",
                     "pos_checkout_kirim", "pos_member_email", "pos_my_notas", "pos_attend_offline", "pos_absen_isi", "pos_absen_masih_masuk", "pos_absen_catatan", "pos_gaji_rekap", "pos_gaji_orang_simpan", "pos_gaji_jatah_bulan", "pos_gaji_catat", "pos_gaji_catat_hapus", "pos_gaji_bayar", "pos_pengumuman_set", "pos_pengumuman", "pos_pengumuman_baca", "pos_queue", "pos_queue_mark", "pos_spot_request", "pos_spot_pending", "pos_spot_submit", "pos_spot_list", "pos_cart_event", "pos_report_extra", "pos_photo_request", "pos_expiry_status", "pos_holiday_set", "pos_expiry_set", "pos_public_order_menu", "pos_preorder_create", "pos_preorder_list", "pos_preorder_take", "pos_preorder_reject", "pos_preorder_status", "pos_preorder_paid", "pos_preorder_reload", "pos_preorder_phone", "pos_site_set", "pos_weekly_report", "pos_weekday_targets_set", "pos_waste_record", "pos_selisih_batas_set", "pos_klaim_kasir", "pos_sdm_set", "pos_pattern_save", "pos_special_day_set", "pos_schedule_week", "pos_leave_request", "pos_leave_list", "pos_leave_decide", "pos_overtime_pending", "pos_overtime_decide", "pos_malam_ini", "pos_perpanjang_set", "pos_admin_void_max_set", "pos_promo_report", "pos_promo_set", "pos_waste_request_list", "pos_waste_request_decide", "pos_tester_max_set", "pos_leave_rekap", "pos_libur_jatah_set", "pos_aturan_tutup", "pos_tutup_janggal", "pos_promo_cek", "pos_libur_larang", "pos_absen_pulang_cepat", "pos_absen_koreksi_minta", "pos_absen_koreksi_list", "pos_absen_koreksi_putus", "pos_supplier_set", "pos_shift_practice", "pos_shift_open", "pos_shift_close", "pos_shift_receive",
                         "pos_shift_force_close", "pos_shift_forced_ack", "pos_test_mode", "pos_uji_hitung", "pos_uji_hapus", "pos_wa_aktif", "pos_wa_nota_kirim", "pos_wa_laporan", "pos_wa_atur", "pos_settings_save", "pos_old_photos", "pos_day_note_save", "pos_login_log",
                     "pos_attend", "pos_my_work", "pos_pay_rate_save", "pos_pay_monthly_save", "pos_kasbon_add", "pos_kasbon_settle", "pos_schedule_save", "pos_payroll",
                     "pos_void_request", "pos_void_pending", "pos_void_decide", "pos_report", "pos_report_range", "pos_export_notas",
                     "pos_held_list", "pos_hold_release", "pos_cash_move", "pos_cash_status", "pos_cash_expense", "pos_cash_expense_pending", "pos_cash_expense_decide",
                     "pos_stock_count_list", "pos_stock_count_submit", "pos_stock_status", "pos_ingredient_save",
                     "pos_recipe_set", "pos_recipe_template_c", "pos_stock_in", "pos_stock_produce", "pos_stock_adjust",
                     "pos_stock_count_owner", "pos_stock_report", "pos_backup", "pos_menu_margin",
                     "pos_staff_invite_create", "pos_staff_join", "pos_staff_remove", "pos_security_status",
                         "pos_nota_publik", "pos_setoran_saya", "pos_setoran", "pos_setoran_atur", "pos_setoran_terima",
                     # banyak cabang C1 (KONTRAK.md), dicek di test_cabang_c1.py
                     "pos_cabang_saya", "pos_cabang_publik", "pos_cabang_list", "pos_cabang_save", "pos_device_cabang_set", "pos_staff_cabang_set", "pos_cabang_boleh", "pos_cetak_ulang_catat", "pos_cetak_ulang_laporan",
                     # antrean TV + pesanan online: baca saja, setelan hanya pemilik 2 langkah; dicek di test_antrean_tv.mjs, test_antrean_online.mjs
                     "pos_antrean_tv", "pos_preorder_antrean", "pos_antrean_online_set",
                     # menu mandiri: khusus pemilik 2 langkah, kecuali habis (kru); dicek di test_menu_mandiri.mjs
                     "pos_sakelar", "pos_sakelar_set", "pos_online_tutup_set", "pos_habis_kini", "pos_habis_set", "pos_menu_tambah", "pos_menu_ukuran", "pos_menu_urut", "pos_menu_riwayat", "pos_menu_kembalikan",
                     # isi nota: baca lewat kode acak, tandai ulasan, sakelar pemilik; dicek di test_nota_isi.py
                     "pos_nota_hidup", "pos_nota_ulasan", "pos_nota_isi_set",
                     # batal nota: kru mencatat, manajer/pemilik memutuskan, nota lewat kode acak; dicek di test_pos_uang_kembali.py
                     "pos_batal_ajukan", "pos_batal_data", "pos_uang_kembali", "pos_nota_batal", "pos_batal_setelan", "pos_batal_atur", "pos_batal_kembalikan",
                     # panduan karyawan: baca khusus akun Kasir, atur dan ubah khusus pemilik 2 langkah; dicek di test_pos_panduan.py
                     "pos_nota_lama_data", "pos_nota_lama_cari", "pos_nota_lama_atur", "pos_nota_lama_kembalikan", "pos_panduan_buka", "pos_panduan_atur", "pos_panduan_kembalikan", "pos_panduan_ubah", "pos_panduan_balik",
                     # persetujuan masuk: karyawan meminta, pemilik 2 langkah memutuskan; dicek di test_kasir_masuk.mjs
                     "pos_masuk", "pos_masuk_sisa", "pos_masuk_daftar", "pos_masuk_putus", "pos_masuk_keluarkan", "pos_masuk_atur", "pos_masuk_kembalikan",
                     # nota member: kasir mencari/memindai tanpa melihat email utuh, atur khusus pemilik; dicek di test_nota_member.mjs
                     "pos_member_sakelar", "pos_member_cari", "pos_member_scan", "pos_member_atur", "pos_member_kembalikan",
                     "pos_pesan_online"}  # nota online: baca saja, butuh kode klaim acak


def voucher(db, kode="TK-ABCDE"):
    m = db.member("6281200000002")
    db.sql(f"insert into kk_exchanges(member_id, kind, item, points, code) values "
           f"('{m['sub']}', 'hadiah', '1 minuman SIZE M gratis', 30, '{kode}')")
    return kode


def test_voucher_dipakai_sekali(db, toko):
    v = voucher(db)
    r = toko.checkout(toko.payload(voucher_code=v.lower(), total=15000, cash_received=20000))
    assert r["total"] == 15000 and r["change"] == 5000
    assert db.sql("select qty, price, free from pos_nota_lines order by free") \
        == [("1", "15000", "f"), ("1", "0", "t")]
    assert db.sql("select used_at is not null, used_by from kk_exchanges") == [("t", toko.kasir["sub"])]
    assert db.sql("select voucher_code, subtotal from pos_notas") == [(v, "15000")]
    toko.ditolak(toko.payload(voucher_code=v, total=15000, cash_received=20000, code="ABCDE23457"),
                 "Voucher tidak ada atau sudah dipakai")
    v2 = "TK-FGHJK"
    db.sql(f"insert into kk_exchanges(member_id, kind, item, points, code) select member_id, 'hadiah', 'x', 30, '{v2}' "
           "from kk_exchanges limit 1")
    toko.ditolak(toko.payload(voucher_code=v2, offline=True, total=15000, cash_received=20000, code="ABCDE23458"),
                 "Voucher tidak bisa dipakai saat offline")
    assert db.sql(f"select used_at from kk_exchanges where code='{v2}'") == [(None,)]
    assert db.sql("select count(*) from pos_notas") == [("1",)]


def test_semua_gratis_tanpa_kode(db, toko):
    v = voucher(db)
    r = toko.checkout(toko.payload(voucher_code=v, lines=[{"variant_id": toko.vid, "qty": 1}], total=0,
                                   cash_received=0, code=None))
    assert r["total"] == 0 and r["pulls"] == 0 and r["code_status"] == "tidak_ada" and r["expires_at"] is None
    assert db.sql("select count(*) from kk_receipts") == [("0",)]
    assert db.sql("select free from pos_nota_lines") == [("t",)]
    # total 0 untuk barang berbayar ditolak
    toko.ditolak(toko.payload(offline=True, total=0, cash_received=0), "Total tidak boleh 0")


def test_tunai_kurang_ditolak(db, toko):
    toko.ditolak(toko.payload(cash_received=20000), "Uang diterima kurang")
    toko.ditolak(toko.payload(cash_received=None), "Uang diterima kurang")
    r = toko.checkout(toko.payload(method_id=toko.qris, cash_received=None))
    assert db.sql(f"select cash_received, change from pos_notas where id='{r['id']}'") == [(None, None)]


def test_diskon(db, toko):
    d = db.sql("select pos_discount_save('{\"name\":\"Teman\",\"kind\":\"persen\",\"value\":15}')",
               sebagai=toko.pemilik)[0][0]
    # 3 x 15.000 = 45.000; 15% = 6.750 -> 38.250
    r = toko.checkout(toko.payload(lines=[{"variant_id": toko.vid, "qty": 3}], discount_id=int(d), total=38250))
    assert db.sql(f"select subtotal, discount_amt, server_total from pos_notas where id='{r['id']}'") \
        == [("45000", "6750", "38250")]
    assert db.sql("select new->>'amount' from pos_audit where tbl='pos_notas' and action='diskon'") == [("6750",)]


def test_kasir_saja(db, toko):
    m = db.member("6281200000001")
    with pytest.raises(SqlError, match="Khusus kasir"):
        toko.checkout(toko.payload(), m)
    with pytest.raises(SqlError, match="permission denied"):
        toko.checkout(toko.payload(), {"role": "anon"})


def test_nota_shift_saya(db, toko):
    a = toko.checkout(toko.payload())
    b = toko.checkout(toko.payload(code="ABCDE23457", method_id=toko.qris, cash_received=None))
    rows = json.loads(db.sql("select pos_my_notas()", sebagai=toko.kasir)[0][0])
    assert [x["no"] for x in rows] == [b["no"], a["no"]]
    assert rows[0]["method"] == "QRIS" and rows[0]["total"] == 30000 and rows[0]["status"] == "lunas"
    assert rows[0]["has_void_request"] is False
    # rincian untuk layar Nota kasir: foto bukti dan baris nota
    assert rows[0]["photo_path"] and rows[0]["photo_path"] != rows[1]["photo_path"]
    assert len(rows[0]["lines"]) == 1 and set(rows[0]["lines"][0]) == {"item", "variant", "qty", "price", "free", "options", "note"}
    assert sum(l["qty"] * l["price"] for l in rows[0]["lines"]) == rows[0]["total"]
    # shift berikutnya (kasir lain) hanya melihat notanya sendiri; shift kasir pertama sudah tertutup
    lain = db.user("lain@x.id", peran="kasir")
    toko.buka_shift(lain)
    c = toko.checkout(toko.payload(kasir=lain, code="ABCDE23458"), lain)
    assert [x["no"] for x in json.loads(db.sql("select pos_my_notas()", sebagai=lain)[0][0])] == [c["no"]]
    assert db.sql("select pos_my_notas()", sebagai=toko.kasir) == [("[]",)]


def test_jam_hp_di_masa_depan_ditolak(db, toko):
    nanti = db.sql("select now() + interval '1 hour'")[0][0]
    toko.ditolak(toko.payload(client_at=nanti, offline=True), "Jam HP tidak sesuai")


def test_offline_total_besar_tidak_menambah_tarikan(db, toko):
    # server: 2 x 15.000 = 30.000 (1 tarikan); HP mengaku 150.000 (5 tarikan)
    r = toko.checkout(toko.payload(offline=True, total=150000, cash_received=150000))
    assert r["total"] == 150000 and r["pulls"] == 1 and r["code_status"] == "aktif"
    assert db.sql("select total, server_total, price_mismatch from pos_notas") == [("150000", "30000", "t")]
    assert db.sql("select total from kk_receipts") == [("30000",)]
    m = db.member("6281200000001")
    assert db.sql("select kk_claim_code('ABCDE-23456')->>'pulls'", sebagai=m) == [("1",)]


def test_offline_total_kecil_dipakai(db, toko):
    r = toko.checkout(toko.payload(offline=True, total=25000, cash_received=25000))
    assert r["pulls"] == 1
    assert db.sql("select total from kk_receipts") == [("25000",)]


def test_nota_lebih_3_hari_ditolak(db, toko):
    lama = db.sql("select now() - interval '4 days'")[0][0]
    toko.ditolak(toko.payload(client_at=lama, offline=True), "lebih dari 3 hari")


def test_nota_pos_tidak_bisa_dihapus_atau_ditiru(db, toko):
    r = toko.checkout(toko.payload())
    with pytest.raises(SqlError, match="Nota tidak ada atau sudah diklaim"):
        db.sql(f"select kk_delete_receipt('{r['no']}')", sebagai=toko.pemilik)
    assert db.sql("select count(*) from kk_receipts") == [("1",)]
    # format nomor POS tidak boleh dipakai nota manual (bisa memblokir checkout hari itu)
    besok = r["no"][:-3] + "002"
    with pytest.raises(SqlError, match="khusus POS"):
        db.sql(f"select kk_add_receipt('{besok.lower()}', 30000)", sebagai=toko.pemilik)
    n = db.sql(f"select kk_add_receipts('[{{\"nota\":\"{besok}\",\"total\":30000}},"
               f"{{\"nota\":\" k261125-9 \",\"total\":30000}},{{\"nota\":\"ESB-1\",\"total\":30000}}]'::jsonb)",
               sebagai=toko.pemilik)
    assert n == [("1",)]
    assert db.sql("select nota from kk_receipts order by nota") == [("ESB-1",), (r["no"],)]
    # nota manual biasa masih bisa dihapus
    db.sql("select kk_delete_receipt('ESB-1')", sebagai=toko.pemilik)
    assert toko.checkout(toko.payload(code="ABCDE23457"))["no"] == besok


def test_online_jam_hp_harus_dekat_jam_server(db, toko):
    for selisih in ("10 minutes", "1 day"):
        lalu = db.sql(f"select now() - interval '{selisih}'")[0][0]
        toko.ditolak(toko.payload(client_at=lalu), "Jam HP tidak sesuai")
    nanti = db.sql("select now() + interval '10 minutes'")[0][0]
    toko.ditolak(toko.payload(client_at=nanti), "Jam HP tidak sesuai")
    # dalam 5 menit: diterima; offline boleh lebih lama
    dekat = db.sql("select now() - interval '4 minutes'")[0][0]
    toko.checkout(toko.payload(client_at=dekat))
    lalu = db.sql("select now() - interval '1 day'")[0][0]
    toko.checkout(toko.payload(client_at=lalu, offline=True, code="ABCDE23457"))
    assert db.sql("select count(*) from pos_notas") == [("2",)]


def ditahan(db, toko, **ubah):
    dulu = db.sql("select now() - interval '10 minutes'")[0][0]
    db.sql("update pos_devices set revoked_at = now() where id = 'dev1'")
    r = toko.checkout(toko.payload(offline=True, client_at=dulu, **ubah))
    db.sql("update pos_devices set revoked_at = null where id = 'dev1'")
    assert r["code_status"] == "ditahan"
    return r


def test_lepas_tahanan(db, toko):
    r = ditahan(db, toko, customer_phone="081234567890")
    r2 = ditahan(db, toko, code="ABCDE23457")
    db.sql("update kk_receipts set expires_at = now() - interval '1 hour'")  # sudah lewat saat ditahan
    daftar = json.loads(db.sql("select pos_held_list()", sebagai=toko.pemilik)[0][0])
    assert [(x["no"], x["total"], x["cashier"], x["device_label"]) for x in daftar] == [
        (r["no"], 30000, "kasir@x.id", "HP Kasir"), (r2["no"], 30000, "kasir@x.id", "HP Kasir")]
    assert daftar[0]["lines"] == [{"item": "Teh Tarik", "variant": "14 oz", "qty": 2, "price": 15000, "free": False}]
    for siapa in (toko.kasir, {**toko.pemilik, "aal": "aal1"}):
        for q in (f"select pos_hold_release('{r['id']}')", "select pos_held_list()"):
            with pytest.raises(SqlError, match="Khusus pemilik"):
                db.sql(q, sebagai=siapa)
    out = json.loads(db.sql(f"select pos_hold_release('{r['id']}')", sebagai=toko.pemilik)[0][0])
    assert out["code_status"] == "aktif"
    assert db.sql(f"select held from pos_notas where id = '{r['id']}'") == [("f",)]
    assert db.sql(f"select held, expires_at > now() + interval '6 days 23 hours' from kk_receipts "
                  f"where pos_nota_id = '{r['id']}'") == [("f", "t")]
    json.loads(db.sql(f"select pos_hold_release('{r2['id']}')", sebagai=toko.pemilik)[0][0])
    assert db.sql(f"select expires_at between now() + interval '23 hours 59 minutes' and now() + interval '24 hours' "
                  f"from kk_receipts where pos_nota_id = '{r2['id']}'") == [("t",)]
    assert db.sql("select pos_held_list()", sebagai=toko.pemilik) == [("[]",)]
    assert db.sql("select action, new->>'nota' from pos_audit where action = 'lepas_tahan' order by id") == [
        ("lepas_tahan", r["no"]), ("lepas_tahan", r2["no"])]
    with pytest.raises(SqlError, match="tidak ditahan"):
        db.sql(f"select pos_hold_release('{r['id']}')", sebagai=toko.pemilik)
    m = db.member("6281234567890")
    assert db.sql("select kk_claim_code('ABCDE-23456')->>'status'", sebagai=m) == [("ok",)]


def test_lepas_tahanan_nota_batal_ditolak(db, toko):
    r = ditahan(db, toko)
    db.sql(f"update pos_notas set status = 'batal', voided_at = now() where id = '{r['id']}'")
    with pytest.raises(SqlError, match="sudah batal"):
        db.sql(f"select pos_hold_release('{r['id']}')", sebagai=toko.pemilik)
    assert db.sql("select pos_held_list()", sebagai=toko.pemilik) == [("[]",)]
