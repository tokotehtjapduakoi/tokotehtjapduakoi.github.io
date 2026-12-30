# Admin > Semua sakelar: keadaan Booth, Cek Barang, dan laporan bahan dari jawaban server tiruan. python _uji/uji_sakelar_admin.py [folder potret]
import functools, http.server, os, pathlib, re, sys, threading
from playwright.sync_api import sync_playwright
AKAR = pathlib.Path(__file__).resolve().parent.parent; POTRET = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
class Diam(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
web = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Diam, directory=str(AKAR))); threading.Thread(target=web.serve_forever, daemon=True).start()
gagal = []; KANAL = os.environ.get("KANAL", "msedge")
def cek(ok, p):
    print("ok   " if ok else "GAGAL", p, flush=True)
    if not ok: gagal.append(p)
HAL = """<!doctype html><html lang="id" class="admin"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,">
<link rel="stylesheet" href="../kolam.css"><link rel="stylesheet" href="admin.css"><main class="wrap" id="app"></main><script src="sakelar.js"></script>"""
SERVER = """async ({ mati, putus }) => {
  const dasar = {}; for (const k of ['toko_buka','esb_klaim','antrean_online','nota_antrean_aktif','nota_booth_aktif','nota_ulasan_aktif','nota_story_aktif','nota_lagi_aktif','nota_ramai_aktif','nota_salah_aktif','nota_email','nota_wa','promo_aktif','sahabat_aktif','misi_aktif','sambutan_kartu','ultah_voucher','kritik_aktif','ulasan_aktif','tahu_dari_aktif','kabar_aktif','mahjong','mahjong_hadiah','booth_buka','booth_tiket','booth_qris','booth_poin','booth_video','booth_gif','booth_terang','booth_ultah','esb_kasir','pengumuman','member_kasir','bonus','absen_hp','absen_offline','pengingat_pulang','kontrol','lap_tutup','lap_harian','lap_bulanan']) dasar[k] = true; dasar.keu_tambahan = 3;
  const jawab = { kk_sakelar_semua: dasar, game_tutup_baca: [], isi_baca: { isi: {} }, pos_sakelar: { online: { ditutup: false }, antrean: { antrean_minuman: true, antrean_cetak: true } },
    booth_admin_overview: { settings: { mirror: !mati, saklar: mati ? { tv: false, stiker: false, bingkai: ['ab'] } : {} } }, pos_stok_setelan_hitung: { laporan_buka: true, laporan_tengah: !mati, laporan_tutup: true }, pos_nota_lama_atur: { cari: !mati, layar: true }, pos_masuk_atur: { nyala: !mati }, pos_member_atur: { sebut: !mati, scan: false } };
  const tulis = [], rpc = async (f, a) => { if (f === 'pos_stok_setelan_hitung' && Object.keys(a.p).length) tulis.push(f); if (putus && f !== 'kk_sakelar_semua') throw new Error('belum terpasang'); return jawab[f]; };
  document.getElementById('app').innerHTML = await SakelarAdmin.muat(rpc, async () => { if (putus) throw new Error('putus'); return { nyala: !mati }; });
  return { tulis, baris: Object.fromEntries([...document.querySelectorAll('[data-skl]')].map(a => [a.dataset.skl, [a.querySelector('em').textContent, a.getAttribute('href'), a.querySelector('small').textContent]])) };
}"""
BOOTH = "../../booth/pemilik/#sakelar"
with sync_playwright() as p:
    b = p.chromium.launch(channel=KANAL)
    for lebar, gelap in ((390, False), (390, True), (320, False)):
        w = f"{lebar} {'gelap' if gelap else 'terang'}"; g = b.new_page(viewport={"width": lebar, "height": 844}, color_scheme="dark" if gelap else "light"); galat = []; g.on("pageerror", lambda e: galat.append(str(e)))
        g.route("**/kolam/admin/_uji", lambda r: r.fulfill(body=HAL, content_type="text/html")); g.goto(f"http://127.0.0.1:{web.server_port}/kolam/admin/_uji")
        r = g.evaluate(SERVER, {"mati": True, "putus": False}); B = r["baris"]
        cek({k: B.get(k) for k in ("web:b_tv", "web:b_stiker", "web:b_mirror", "web:b_email", "web:b_bingkai")} == {"web:b_tv": ["Mati", BOOTH, "Booth, Sakelar"], "web:b_stiker": ["Mati", BOOTH, "Booth, Sakelar"], "web:b_mirror": ["Mati", BOOTH, "Booth, Sakelar"], "web:b_email": ["Menyala", BOOTH, "Booth, Sakelar"], "web:b_bingkai": ["Ada yang mati", BOOTH, "Booth, Sakelar"]}, f"{w}: sakelar booth cocok dan menuju layar Sakelar")
        cek(all(B[k][1:] == [BOOTH, "Booth, Sakelar"] for k in ("booth_buka", "booth_video", "booth_gif", "booth_terang")), f"{w}: empat sakelar booth lama pindah ke layar Sakelar")
        cek((B.get("web:cek_barang"), B.get("web:laporan_buka"), B.get("web:laporan_tengah")) == (["Mati", "../../kasir/cek-barang/pemilik.html#jadwal", "Cek Barang, Jadwal"], ["Menyala", "../../kasir/?dari=admin#stok", "Kasir, Stok, Hitung"], ["Mati", "../../kasir/?dari=admin#stok", "Kasir, Stok, Hitung"]), f"{w}: Cek Barang dan laporan bahan cocok")
        cek((B.get("web:nota_lama"), B.get("web:layar_nyala")) == (["Mati", "../../kasir/?dari=admin#atur", "Kasir, Atur, Nota lama dan layar"], ["Menyala", "../../kasir/?dari=admin#atur", "Kasir, Atur, Nota lama dan layar"]), f"{w}: nota lama dan layar Kasir terbaca")
        cek(B.get("web:masuk_acc") == ["Mati", "../../kasir/?dari=admin#atur", "Kasir, Atur, Persetujuan masuk"], f"{w}: persetujuan masuk terbaca")
        cek(B.get("web:member_sebut", [0])[0] == "Mati" and B.get("web:member_scan") == ["Mati", "../../kasir/?dari=admin#atur", "Kasir, Atur, Nota member"], f"{w}: nota member terbaca")
        cek(r["tulis"] == [], f"{w}: laporan bahan hanya dibaca")
        cek(g.evaluate("document.documentElement.scrollWidth <= innerWidth") and g.evaluate("[...document.querySelectorAll('.skl a')].every(a => a.getBoundingClientRect().height >= 44)"), f"{w}: tidak melebar, baris >= 44 px")
        if POTRET: POTRET.mkdir(parents=True, exist_ok=True); g.screenshot(path=str(POTRET / f"sakelar-{lebar}-{'gelap' if gelap else 'terang'}.png"), full_page=True)
        B = g.evaluate(SERVER, {"mati": False, "putus": False})["baris"]; cek([k for k, v in B.items() if v[0] == "Belum terbaca"] == [] and B.get("web:b_bingkai", [""])[0] == "Menyala", f"{w}: semua nyala, semua terbaca")
        B = g.evaluate(SERVER, {"mati": False, "putus": True})["baris"]; ragu = {k for k, v in B.items() if v[0] == "Belum terbaca"}; cek(ragu == {k for k in B if k.startswith("web:")} and len(ragu) > 20, f"{w}: yang tidak bisa dibaca jujur Belum terbaca, sisanya tetap tampil")
        cek(galat == [], f"{w}: tanpa error {galat}"); g.close()
    b.close()
js = (AKAR / "kolam/admin/sakelar.js").read_text(encoding="utf-8"); booth = re.search(r"DI_SAKLAR=\[([^\]]*)\]", (AKAR / "booth/pemilik/pemilik.js").read_text(encoding="utf-8")).group(1)
cek(set(re.findall(r'"web:b_(\w+)"', js)) - {"mirror", "bingkai"} == set(re.findall(r'"(\w+)"', booth)), "nama sakelar booth sama persis dengan layar Booth > Sakelar")
print("SEMUA LULUS" if not gagal else f"{len(gagal)} GAGAL"); sys.exit(bool(gagal))
