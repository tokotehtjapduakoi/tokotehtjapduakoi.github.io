# Admin > Pelanggan > Isi nota: tujuh sakelar, gagal simpan kembali ke keadaan asal, belum terpasang = tidak tampil.
# Memakai server tiruan dari uji_perk_admin.py. Dari akar repo: python _uji/uji_nota_isi_admin.py [folder gambar]
import pathlib
exec((pathlib.Path(__file__).parent / "uji_perk_admin.py").read_text(encoding="utf-8").split("with sync_playwright() as p:")[0])
KUNCI = ["nota_antrean_aktif", "nota_booth_aktif", "nota_ulasan_aktif", "nota_story_aktif", "nota_lagi_aktif", "nota_ramai_aktif", "nota_salah_aktif"]
class TokoNota(Toko):
    def __init__(s, ada=True): super().__init__(); s.isi = dict.fromkeys(KUNCI, 0) if ada else {}; s.tolak = False
    def rpc(s, n, a):
        if n == "kk_pelanggan_atur": return {"program": {"ulasan_aktif": 0}, "ulasan_url": None}
        if n == "kk_corong": return {"minggu": [], "daftar_dari": {}, "tahu_dari": {}}
        if n == "kk_kritik_daftar": return []
        return super().rpc(n, a)
    def jawab(s, r):
        u = r.request.url; h = {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*"}
        if r.request.method != "OPTIONS" and "pos_nota_isi_set" in u:
            if s.tolak: return r.fulfill(status=400, headers=h, content_type="application/json", body='{"message":"Khusus pemilik"}')
            a = json.loads(r.request.post_data); s.isi[a["p_kunci"]] = int(a["p_nyala"]); return r.fulfill(status=204, headers=h)
        if r.request.method != "OPTIONS" and "/kk_program" in u and "nota_" in u: return r.fulfill(status=200, headers=h, content_type="application/json", body=json.dumps([{"key": k, "value": v} for k, v in s.isi.items()]))
        super().jawab(r)
def ke_pelanggan(br, t, *a):
    c, g = buka(br, t, *a); g.evaluate("location.hash='#pelanggan'"); g.reload(); g.wait_for_selector("#pl-url"); g.wait_for_timeout(300); return c, g
with sync_playwright() as p:
    br = p.chromium.launch(channel="msedge")
    for n, l, tm in (("hp", 390, "light"), ("kecil-gelap", 320, "dark")):
        t = TokoNota(); c, g = ke_pelanggan(br, t, l, 844, tm); L = g.locator("[data-nota-isi]")
        cek(L.count() == 7 and g.locator("[data-nota-isi]:checked").count() == 0 and lebih(g) <= 0, f"{n}: tujuh sakelar, semua mati, tidak melebar"); foto(g, "nota-isi-" + n, "#nota-isi")
        cek(g.evaluate("[...document.querySelectorAll('#nota-isi label')].every(e=>e.getBoundingClientRect().height>=44)"), f"{n}: baris minimal 44 px")
        g.locator("#ni-nota_ulasan_aktif").check(); g.locator("#ni-link").wait_for(); cek(t.isi["nota_ulasan_aktif"] == 1 and sum(t.isi.values()) == 1, f"{n}: hanya ulasan menyala, diingatkan link masih kosong")
        # sakelar pelanggan diketuk dulu: sakelar nota dan Simpan angka tetap membaca data yang sama (30 Des 2026)
        g.locator("#pl-misi_aktif").check(); g.wait_for_timeout(300); g.locator("#ni-nota_lagi_aktif").click(); g.wait_for_selector("#ni-nota_lagi_aktif:enabled"); g.wait_for_timeout(200); cek(g.locator("#ni-nota_lagi_aktif").is_checked() and t.isi["nota_lagi_aktif"] == 1, f"{n}: sakelar nota tetap nyala sesudah sakelar pelanggan diketuk")
        g.evaluate("document.querySelectorAll('.card details').forEach(d=>{d.open=true})"); g.evaluate("document.querySelectorAll('[data-pl-angka]').forEach(i=>{i.value='3'})"); g.locator("#pl-simpan").click(); g.wait_for_timeout(500); cek(("kk_pelanggan_set", {"p_key": "sahabat_hari", "p_value": 3}) in t.log, f"{n}: Simpan angka jalan sesudah sakelar diketuk")
        t.tolak = True; g.locator("#ni-nota_story_aktif").click(); g.wait_for_selector("#ni-nota_story_aktif:enabled"); g.wait_for_timeout(300); cek(not g.locator("#ni-nota_story_aktif").is_checked() and t.isi["nota_story_aktif"] == 0, f"{n}: ditolak server, sakelar kembali mati"); cek(not g.galat, f"{n}: tanpa galat {g.galat[:1]}"); c.close()
    c, g = ke_pelanggan(br, TokoNota(False)); cek(g.locator("#nota-isi").count() == 0, "database belum dipasang: kartu tidak tampil"); c.close(); br.close()
print("SEMUA LULUS" if not gagal else f"{gagal} GAGAL"); sys.exit(bool(gagal))
