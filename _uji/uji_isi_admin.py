# Layar Admin > Isi Website dengan database tiruan di dalam halaman. python _uji/uji_isi_admin.py [folder potret]
import functools, http.server, pathlib, sys, threading
from playwright.sync_api import sync_playwright
AKAR = pathlib.Path(__file__).resolve().parent.parent; POTRET = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
class Diam(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer.request_queue_size = 64  # 21 gambar diminta sekaligus
web = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Diam, directory=str(AKAR))); threading.Thread(target=web.serve_forever, daemon=True).start()
gagal = []
def cek(ok, p):
    print("ok   " if ok else "GAGAL", p, flush=True)
    if not ok: gagal.append(p)
HAL = """<!doctype html><html lang="id" class="admin"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="../kolam.css"><link rel="stylesheet" href="admin.css"><link rel="stylesheet" href="../../assets/isi.css"><link rel="stylesheet" href="isi.css"><link rel="stylesheet" href="../../assets/karavan/layar.css"><body><main class="app" id="app"></main><script src="sakelar.js"></script><script src="isi.js"></script><script>
const S = window.S = { no: +sessionStorage.getItem("no") || 0, isi: {}, terbit: {}, tutup: [], riw: [], gr: [], log: [], putus: false, hpLain: false, n: 0 }, salin = x => JSON.parse(JSON.stringify(x));
window.toastT = ""; const rpc = async (fn, a) => { S.log.push(fn); await new Promise(r => setTimeout(r, 60)); if (S.putus) throw new Error("Sinyal lemah, coba lagi.");
  const beda = () => { const e = new Error("Baru saja diubah di HP lain. Muat ulang dulu."); e.code = "PT409"; throw e; }, catat = (L, u) => L.unshift({ id: ++S.n, pada: new Date(Date.now() + S.n).toISOString(), oleh: "Sari", dikembalikan_dari: null, perubahan: u });
  if (fn === "isi_draf") return { isi: salin(S.isi), no: S.no, versi_terbit: 0, terbit: salin(S.terbit), belum_terbit: [], kolom: sessionStorage.getItem("toko") ? [{ bagian: "toko", kolom: "segera" }] : [] };
  if (fn === "isi_draf_simpan") { if (S.hpLain || a.p_dari !== S.no) beda(); S.isi = salin(a.p_isi); return { no: ++S.no }; }
  if (fn === "isi_terbitkan") { if (a.p_draf !== S.no) beda(); const l = S.terbit.pengumuman || {}, b = S.isi.pengumuman || {}; catat(S.riw, Object.keys(b).filter(k => JSON.stringify(l[k]) !== JSON.stringify(b[k])).map(k => ({ kunci: "pengumuman." + k, nama: k === "nyala" ? "Pengumuman" : "Isian " + k, sebelum: l[k] ?? null, sesudah: b[k] }))); S.terbit = salin(S.isi); return { versi: 1, baru: true }; }
  if (fn === "isi_riwayat") return salin(S.riw).map(r => (r.perubahan.forEach(u => u.sekarang = (S.terbit.pengumuman || {})[u.kunci.split(".")[1]] ?? null), r)); if (fn === "game_tutup_riwayat") return salin(S.gr).map(r => (r.perubahan.forEach(u => { const x = S.tutup.find(y => y.id === u.kunci); u.sekarang = { tutup: !!x, pesan: x ? x.pesan : "" }; }), r)); if (fn === "game_tutup_baca") return salin(S.tutup);
  if (fn === "isi_kembalikan") { const r = S.riw.find(x => x.id === a.p_id); r.perubahan.forEach(u => { const k = u.kunci.split(".")[1]; for (const d of [S.terbit, S.isi]) if (u.sebelum === null) delete d.pengumuman[k]; else d.pengumuman[k] = u.sebelum; }); S.no++; return { versi: 2, baru: true }; }
  if (fn === "game_tutup_atur") { const l = S.tutup.find(x => x.id === a.p_game); catat(S.gr, [{ kunci: a.p_game, nama: a.p_game, sebelum: { tutup: !!l, pesan: l ? l.pesan : "" }, sesudah: { tutup: a.p_tutup, pesan: a.p_pesan } }]); S.tutup = S.tutup.filter(x => x.id !== a.p_game); if (a.p_tutup) S.tutup.push({ id: a.p_game, pesan: a.p_pesan }); return { baru: true }; }
  throw new Error("tidak dikenal " + fn); };
const gambar = async () => { await IsiAdmin.muat(rpc); const el = document.getElementById("app"); el.innerHTML = IsiAdmin.html(); IsiAdmin.ikat(el, { rpc, galat: e => e.message, toast: t => { window.toastT = t; }, gambar }); }; window.gambar = gambar; gambar();
</script></body></html>"""
KECIL = """() => [...document.querySelectorAll('button,input:not([type=hidden]),textarea')].filter(e => e.getClientRects().length && e.getBoundingClientRect().height < 43.9).map(e => e.textContent.trim().slice(0,20))"""
TEKS = """() => [...document.querySelectorAll('#app *,dialog *')].filter(e => e.getClientRects().length && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 14).map(e => e.textContent.slice(0,20))"""
def buka(br, lebar, mode):
    c = br.new_context(viewport={"width": lebar, "height": 844}, color_scheme=mode, device_scale_factor=2, service_workers="block"); c.route("**/kolam/admin/uji-isi.html", lambda r: r.fulfill(status=200, content_type="text/html", body=HAL)); c.route("**/*supabase.co/**", lambda r: r.abort())
    c.route("**/assets/game/*.webp*", lambda r: r.fulfill(path=str(AKAR / "assets" / "game" / r.request.url.split("/")[-1].split("?")[0])))  # langsung dari berkas: di laptop ini satu permintaan kadang dijawab 204 kosong, bukan oleh server uji
    g = c.new_page(); g.galat = []; g.putus = []; g.on("requestfailed", lambda r: g.putus.append(r.url[-40:] + " " + str(r.failure))); g.on("pageerror", lambda e: g.galat.append(str(e)[:200])); g.goto(f"http://127.0.0.1:{web.server_port}/kolam/admin/uji-isi.html"); g.wait_for_selector(".isw-pintu"); return c, g
def ukur(g, apa, n=None):
    try: g.wait_for_function("[...document.images].every(i => i.complete && i.naturalWidth)", timeout=8000)
    except Exception: cek(False, f"{apa}: gambar tidak termuat " + str(g.evaluate("[...document.images].filter(i => !i.naturalWidth).map(i => i.getAttribute('src'))")) + " " + str(g.putus))
    mepet = g.evaluate("[...document.querySelectorAll('.isw-pintu,.isw-pil button,.isw-dua .btn')].filter(e => { const r = e.getBoundingClientRect(), k = e.closest('.isw-dialog,.isw').getBoundingClientRect(); return r.right > k.right - 10 || e.scrollWidth > e.clientWidth; }).map(e => e.textContent.trim().slice(0, 16))"); cek(not mepet, f"{apa}: tombol tidak mepet tepi atau terpotong {mepet or ''}")
    g.wait_for_timeout(250); k, t, x = g.evaluate(KECIL), g.evaluate(TEKS), g.evaluate("document.documentElement.scrollWidth - innerWidth"); cek(not k and not t and x <= 0, f"{apa}: tombol >= 44, teks >= 14, tidak melebar {k or ''}{t or ''}{x if x > 0 else ''}")
    if n and POTRET: POTRET.mkdir(parents=True, exist_ok=True); g.screenshot(path=str(POTRET / f"{n}.png"), full_page=not g.locator("dialog[open]").count())
def main(br, lebar, mode):
    w = f"{lebar} {mode}"; c, g = buka(br, lebar, mode); ukur(g, f"{w} depan", f"{lebar}-1-depan")
    g.click("[data-isw=pengumuman]"); g.wait_for_selector("#isw-judul"); cek(g.locator("#isw-terbit").is_disabled(), f"{w}: belum ada perubahan = tidak bisa terbit")
    g.click("#isw-nyala"); g.focus("#isw-judul"); g.wait_for_timeout(400); cek(g.evaluate("document.activeElement.id") == "isw-judul", f"{w}: mengetuk Judul tepat sesudah sakelar tidak kehilangan kolomnya")
    g.click("[data-jenis=libur]"); cek(g.evaluate("document.activeElement.dataset.jenis") == "libur", f"{w}: fokus tetap di pilihan yang diketuk"); g.click("[data-jenis=gangguan]"); g.click("#isw-terbit"); g.wait_for_timeout(200); cek("judul" in g.inner_text("#isw-galat") and not g.locator("dialog[open]").count(), f"{w}: judul kosong ditolak dengan kalimat jelas")
    g.fill("#isw-judul", "Hari ini kami tutup"); g.fill("#isw-isi", "Hujan deras di Lampion Garden.\nBesok buka lagi jam 16.00."); g.click("[data-jenis=libur]"); g.click('[data-sampai="1"]'); g.click("[data-tempat=menu]"); g.wait_for_timeout(1300)
    cek(g.evaluate("S.isi.pengumuman.judul") == "Hari ini kami tutup" and "\n" not in g.evaluate("S.isi.pengumuman.isi") and g.evaluate("S.isi.pengumuman.tempat.join()") == "beranda,kolam" and g.evaluate("!S.terbit.pengumuman"), f"{w}: draf tersimpan sendiri, pengunjung belum melihatnya")
    cek("Hari ini kami tutup" in g.inner_text("#isw-pita"), f"{w}: contoh tampilan ikut berubah"); ukur(g, f"{w} isian", f"{lebar}-2-isian")
    g.click("#isw-terbit"); g.wait_for_selector("dialog[open]"); cek("Sekarang mati, jadi menyala" in g.inner_text("dialog") and "Hari ini kami tutup" in g.inner_text("dialog"), f"{w}: sebelum terbit tertulis apa yang akan tampil"); ukur(g, f"{w} tanya terbit", f"{lebar}-3-terbit")
    g.click("dialog [data-batal]"); cek(g.evaluate("!S.terbit.pengumuman"), f"{w}: Batal tidak menerbitkan"); g.click("#isw-terbit"); g.click("dialog button[type=submit]"); g.wait_for_function("window.toastT.includes('tampil')"); cek(g.evaluate("S.terbit.pengumuman.nyala") is True, f"{w}: terbit")
    g.wait_for_timeout(300); g.evaluate("S.putus = true"); g.fill("#isw-judul", "Diketik saat sinyal putus"); g.wait_for_timeout(1300); cek("Sinyal lemah" in g.inner_text("#isw-galat") and g.input_value("#isw-judul") == "Diketik saat sinyal putus", f"{w}: sinyal putus, ketikan tetap ada")
    g.evaluate("sessionStorage.setItem('no', S.no)"); g.reload(); g.wait_for_selector(".isw-pintu"); g.click("[data-isw=pengumuman]"); g.wait_for_selector("#isw-judul"); ada = g.input_value("#isw-judul"); cek(ada == "Diketik saat sinyal putus", f"{w}: aplikasi ditutup saat sinyal putus, ketikan kembali ({ada})")
    g.fill("#isw-judul", "Dua HP"); g.evaluate("S.hpLain = true"); g.wait_for_timeout(1300); g.evaluate("gambar()"); g.wait_for_timeout(300); cek("HP lain" in g.inner_text("#isw-galat") and g.input_value("#isw-judul") == "Dua HP" and g.locator("#isw-terbit").is_disabled() and g.locator("#isw-ulang").count() == 1, f"{w}: diubah HP lain, isian tidak dibuang dan tidak bisa menimpa")
    g.evaluate("S.hpLain = false"); g.click("#isw-ulang"); g.wait_for_timeout(300); cek(g.locator("#isw-ulang").count() == 0, f"{w}: muat ulang membuka lagi")
    g.click("[data-isw='']"); g.click("[data-isw=game]"); g.wait_for_selector(".isw-game"); cek(g.locator("[data-game]").count() == 21, f"{w}: 21 game terdaftar"); n0 = g.evaluate("S.log.filter(x => x === 'isi_terbitkan').length")
    g.click("[data-game=juragan-mahakam]"); g.wait_for_selector("dialog[open]"); g.fill("#isw-pesan", "Papannya lagi dicat. Besok main lagi, ya."); ukur(g, f"{w} tanya matikan", f"{lebar}-4-matikan"); g.click("dialog button[type=submit]"); g.wait_for_function("S.tutup.length === 1"); g.wait_for_timeout(300)
    cek(g.locator(".isw-game li").first.inner_text().startswith("Juragan") and g.evaluate("S.log.filter(x => x === 'isi_terbitkan').length") == n0, f"{w}: game mati langsung, draf pengumuman tidak ikut terbit"); ukur(g, f"{w} daftar game", f"{lebar}-5-game")
    g.click("[data-isw='']"); g.wait_for_selector(".isw-pintu.awas"); g.click("[data-isw=riwayat]"); g.wait_for_selector("[data-kembalikan]"); ukur(g, f"{w} riwayat", f"{lebar}-6-riwayat"); g.click("[data-kembalikan] >> nth=0"); g.wait_for_selector("dialog[open]"); t = g.inner_text("dialog"); g.click("dialog button[type=submit]"); g.wait_for_function("S.tutup.length === 0"); cek("Sekarang ditutup" in t and "jadi terbuka" in t, f"{w}: Kembalikan membuka gamenya lagi"); g.click("[data-isw=riwayat]"); g.wait_for_selector(".isw-riwayat"); cek("Isinya sudah kembali" in g.inner_text(".isw-riwayat"), f"{w}: yang sudah kembali tidak bertombol lagi")
    # "Semua sakelar" membaca keadaan yang sama; bagian yang belum dipasang tidak mematikan halamannya
    js = """async pasang => { const d = document.createElement('div'); d.innerHTML = await SakelarAdmin.muat(async f => { if (f === 'kk_sakelar_semua') return {}; if (!pasang) throw 0; return f === 'game_tutup_baca' ? [{ id: 'ludo' }] : { isi: { pengumuman: { nyala: true, judul: 'x', sampai: '2999-01-01' } } }; }, async () => null);
      return ['web:game', 'web:pengumuman'].map(k => { const a = d.querySelector(`[data-skl="${k}"]`); return a.querySelector('em').textContent + ' ' + a.getAttribute('href'); }).join('|'); }"""
    cek(g.evaluate(js, True) == "Ada yang tutup #game-tutup|Menyala #isi:isw-ke-pengumuman" and g.evaluate(js, False).count("Belum terbaca") == 2, f"{w}: Semua sakelar tersambung ke dua tombol ini")
    g.evaluate("""() => { const d = document.createElement('div'); d.id = 'dari'; d.innerHTML = '<a data-skl="x" href="#isi:isw-ke-pengumuman">x</a>'; document.body.append(d); SakelarAdmin.ikat(d, gambar); d.firstChild.click(); }"""); g.wait_for_timeout(300)
    cek(g.evaluate("document.activeElement.id") == "isw-ke-pengumuman", f"{w}: dari Semua sakelar langsung ke tombolnya, walau terakhir membuka Riwayat"); g.evaluate("document.getElementById('dari').remove()")
    cek(g.locator("#isw-ke-game").count() + g.locator("#isw-ke-pengumuman").count() == 2, f"{w}: tujuan sorotannya ada")
    cek(not g.galat, f"{w}: tanpa error {g.galat}"); c.close()
def toko(br, lebar, mode):
    w = f"{lebar} {mode} toko"; c, g = buka(br, lebar, mode); cek(not g.locator("#isw-ke-toko").count(), f"{w}: isiannya belum ada di database = pintunya tidak tampil")
    g.evaluate("sessionStorage.setItem('toko', 1)"); g.reload(); g.wait_for_selector("#isw-ke-toko"); cek("Segera buka" in g.inner_text("#isw-ke-toko"), f"{w}: bawaan Segera buka"); ukur(g, f"{w} depan", f"{lebar}-7-pintu-toko")
    g.click("#isw-ke-toko"); g.wait_for_selector("#isw-toko"); cek(g.get_attribute("#isw-toko", "aria-checked") == "false" and g.locator("#isw-terbit").is_disabled(), f"{w}: mulai dari mati, belum bisa terbit")
    g.click("#isw-toko"); g.wait_for_timeout(1200); cek(g.evaluate("S.isi.toko.segera") is False and g.evaluate("!S.terbit.toko") and "Buka 16.00" in g.inner_text(".isw-toko"), f"{w}: draf tersimpan, pengunjung belum melihat"); ukur(g, f"{w} isian", f"{lebar}-8-toko")
    g.click("#isw-terbit"); g.wait_for_selector("dialog[open]"); t = g.inner_text("dialog"); cek("Halaman depan" in t and "sudah buka" in t and "Pengumuman" not in t, f"{w}: sebelum terbit tertulis perubahannya saja"); ukur(g, f"{w} tanya", f"{lebar}-9-tanya")
    g.click("dialog button[type=submit]"); g.wait_for_function("window.toastT.includes('tampil')"); cek(g.evaluate("S.terbit.toko.segera") is False and not g.galat, f"{w}: terbit {g.galat}")
    g.wait_for_timeout(300); g.click("#isw-toko"); g.click("[data-isw='']"); g.wait_for_selector("#isw-ke-pengumuman"); g.click("#isw-ke-pengumuman"); g.wait_for_selector("#isw-terbit"); g.click("#isw-terbit"); g.wait_for_selector("dialog[open]"); cek("Halaman depan" in g.inner_text("dialog"), f"{w}: menerbitkan dari layar Pengumuman tetap menyebut Toko buka yang ikut terbit"); c.close()
with sync_playwright() as p:
    br = p.chromium.launch(channel="msedge"); main(br, 390, "dark"); main(br, 320, "light"); toko(br, 393, "dark"); toko(br, 320, "light"); br.close()
print("SEMUA LULUS" if not gagal else f"GAGAL {len(gagal)}"); raise SystemExit(bool(gagal))
