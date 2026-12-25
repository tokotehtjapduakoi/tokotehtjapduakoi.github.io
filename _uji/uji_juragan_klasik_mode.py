# Uji layar Juragan Mahakam Klasik tahap 4 sampai 6: bergantian di satu HP, online, jatah, tutor, kasus khusus, ukuran layar.
# Dari akar repo: python _uji/uji_juragan_klasik_mode.py <bagian> [folder potret]
#   bagian = lobi | sulit | bergantian | online | diam | versi | khusus | layar | berat      (tiap bagian sekitar 1 sampai 2 menit)
#            lama (ukur lama main tempo normal, sekitar 20 menit) | rekam (video 20 detik ke folder potret, perlu ffmpeg)
# Lewat antrean laptop: python "C:/1.SEMUA YANG DIBUKA/ALAT/antri.py" python _uji/uji_juragan_klasik_mode.py online
# Perlu playwright + Edge. Supabase dijawab tiruan, config.js ditimpa tanpa alamat, saluran main online = papan pesan lokal /__bus di peladen uji ini.
import functools, http.server, json, pathlib, subprocess, sys, threading, time
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright
AKAR = pathlib.Path(__file__).resolve().parent.parent
BAGIAN = sys.argv[1] if len(sys.argv) > 1 else ""
POTRET = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else None
pesan, kunci = [], threading.Lock()
class Peladen(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self): self.send_header("Cache-Control", "no-store"); super().end_headers()
    def jawab(self, d):
        b = json.dumps(d).encode(); self.send_response(200); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_POST(self):
        d = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        with kunci: pesan.append(d); self.jawab(len(pesan))
    def do_GET(self):
        u = urlparse(self.path)
        if u.path != "/__bus": return super().do_GET()
        s = int(parse_qs(u.query)["s"][0])
        with kunci: self.jawab([len(pesan), pesan[s:] if s >= 0 else []])
http.server.ThreadingHTTPServer.request_queue_size = 256
web = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Peladen, directory=str(AKAR))); threading.Thread(target=web.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{web.server_port}/kolam/juragan-mahakam/"
BUS = """window.BroadcastChannel = class { constructor(n){ this.n=n; this.a=Math.random(); this.s=-1; this.hidup=true;
  const tarik=async()=>{ while(this.hidup){ try{ const r=await (await fetch('/__bus?s='+this.s)).json(); this.s=r[0]; if(!window.__tuli) for(const m of r[1]) if(this.hidup&&m.n===this.n&&m.a!==this.a&&this.onmessage) this.onmessage({data:m.d}); }catch(e){} await new Promise(r=>setTimeout(r,40)); } }; tarik(); }
  postMessage(d){ if(!window.__bisu) fetch('/__bus',{method:'POST',body:JSON.stringify({n:this.n,a:this.a,d})}).catch(()=>{}); } close(){ this.hidup=false; } };"""
# Edge tanpa layar menggambar pelan di detik pertama, lalu gerak.js menyalakan mode ringan (gerak dikurangi). Untuk bagian yang harus bertempo
# normal (lama, berat, rekam), 120 bingkai pertama dijawab dengan pewaktu 8 ms supaya ukuran fps awalnya lolos; sesudah itu bingkai asli.
TEMPO_NORMAL = "(() => { const asli = window.requestAnimationFrame.bind(window); let n = 0; window.requestAnimationFrame = (cb) => n++ < 120 ? setTimeout(() => cb(performance.now()), 8) : asli(cb); })()"
RINGAN = "document.documentElement.classList.contains('gm-ringan')"
gagal = []; galat = []
def cek(ok, p):
    print("ok   " if ok else "GAGAL", p, flush=True)
    if not ok: gagal.append(p)
TEKS_KECIL = """() => {
  const tampak = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && e.getBoundingClientRect().width > 2 && !e.closest('[hidden]');
  const html = [...document.querySelectorAll('#app *, dialog[open] *')].filter(e => !e.closest('svg') && tampak(e) && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 14).map(e => e.className + ':' + e.textContent.trim().slice(0, 24) + ':' + getComputedStyle(e).fontSize);
  const svg = [...document.querySelectorAll('#app svg text, dialog[open] svg text')].filter(e => tampak(e) && parseFloat(getComputedStyle(e).fontSize) * e.getCTM().a < 13.95).map(e => e.textContent + ':' + (parseFloat(getComputedStyle(e).fontSize) * e.getCTM().a).toFixed(1));
  return html.concat(svg);
}"""
TOMBOL_KECIL = """() => [...document.querySelectorAll('#app button, #app a.back, #app input, dialog[open] button')].filter(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[hidden]')).filter(e => { const r = e.getBoundingClientRect(); return r.width < 43.5 || r.height < 43.5; }).map(e => (e.textContent.trim() || e.className || e.id).slice(0, 24) + ':' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height))"""
MELEBAR = "() => document.documentElement.scrollWidth - innerWidth"
KELUAR = """() => [...document.querySelectorAll('#app .jk-kursi, #app .jk-papan, #app .jm-panel, #app .jm-panel .btn, #app .jk-alat .btn, #app .gm-pilih .btn, #app .jk-berita, #app .jm-duduk li')].filter(e => e.getClientRects().length).filter(e => { const r = e.getBoundingClientRect(); return r.left < -9 || r.right > innerWidth + 9 || (e.scrollWidth > e.clientWidth + 1 && !e.matches('.jk-papan')); }).map(e => (e.className + ':' + e.textContent.trim().slice(0, 20)))"""
def ukur(pg, apa):
    pg.wait_for_timeout(420)
    k, t, m, x = pg.evaluate(TEKS_KECIL), pg.evaluate(TOMBOL_KECIL), pg.evaluate(MELEBAR), pg.evaluate(KELUAR)
    cek(not k and not t and m <= 0 and not x, f"{apa}: teks >= 14, tombol >= 44, tidak melebar {'' if not k and not t and m <= 0 and not x else (k, t, m, x)}")
GELAP = dict(viewport={"width": 390, "height": 844}, color_scheme="dark", device_scale_factor=2, has_touch=True)
TERANG = dict(viewport={"width": 320, "height": 568}, color_scheme="light", device_scale_factor=2, has_touch=True)
DATAR = dict(viewport={"width": 740, "height": 360}, color_scheme="dark", device_scale_factor=2, has_touch=True)
# perbesaran halaman 130%: layar 390 menjadi selebar 300 px CSS
BESAR = dict(viewport={"width": 300, "height": 649}, color_scheme="light", device_scale_factor=2.6, has_touch=True)
def konteks(br, simpan=None, tenang=True, tutor=True, **k):
    c = br.new_context(reduced_motion="reduce" if tenang else "no-preference", **k)
    c.route("**/*supabase.co/**", lambda r: r.fulfill(status=200, content_type="application/json", body="[]"))
    c.route("**/kolam/config.js", lambda r: r.fulfill(status=200, content_type="text/javascript", body='window.KOLAM_CONFIG={waNomor:"6280000000000"};'))
    awal = {"jm-tutor": 1, "jm-atur": {"versi": "klasik"}, **({"jm-klasik-tutor": 1} if tutor else {}), **(simpan or {})}
    a = "if(!sessionStorage.getItem('__sekali')){sessionStorage.setItem('__sekali','1');" + "".join("localStorage.setItem(%s,%s);" % (json.dumps(kk), json.dumps(json.dumps(v))) for kk, v in awal.items()) + "}"
    c.add_init_script(a); c.add_init_script(BUS); pg = c.new_page()
    if not tenang: c.add_init_script(TEMPO_NORMAL)
    pg.on("console", lambda m: galat.append(m.text) if m.type == "error" and "vibrate" not in m.text else None); pg.on("pageerror", lambda e: galat.append(str(e)))
    return pg
def buka(pg): pg.goto(URL); pg.wait_for_selector(".gm-lobi"); pg.wait_for_timeout(250)
def tutup_dialog(pg):
    for _ in range(3):
        if not pg.locator("dialog[open]").count(): return
        pg.keyboard.press("Escape"); pg.wait_for_timeout(250)
STATUS = """() => { const q = (s) => document.querySelector(s); if (q('#jk-hasil') && !q('#jk-hasil').hidden) return 'tamat'; if (q('#jk-kartu.jk-buka [data-kl=kartu]')) return 'kartu';
  const p = q('#jk-panel'); return p && !p.classList.contains('jm-diam') && p.querySelector('[data-kl-l]:not(:disabled)') ? 'giliran' : ''; }"""
def status(pg): return pg.evaluate(STATUS)
# satu ketukan kalau ada yang bisa diketuk: kartu ditutup, tombol emas didahulukan (beli, bangun, bayar), pilihan langkah bergantian
TEKAN = """(k) => { const q = document.querySelector('#jk-kartu.jk-buka [data-kl=kartu]'); if (q) { q.click(); return 'kartu'; }
  const p = document.querySelector('#jk-panel'); if (!p || p.hidden || p.classList.contains('jm-diam')) return '';
  const b = [...p.querySelectorAll('[data-kl-l]:not(:disabled)')]; if (!b.length) return ''; const x = b.length < 3 ? b[0] : b[k % b.length]; x.click(); return x.dataset.klL; }"""
def tekan(pg, k=0): return pg.evaluate(TEKAN, k)
def keping(pg): return pg.evaluate("() => [...document.querySelectorAll('.jk-kursi')].map(e => e.querySelector('strong').textContent + ':' + e.querySelector('small').textContent).join(' ')")
def kepala_panel(pg): return pg.inner_text("#jk-panel header b")
def akhiran():
    cek(not galat, "0 galat konsol " + str(galat[:3] if galat else "")); print("SEMUA LULUS" if not gagal else f"GAGAL {len(gagal)}: {gagal}"); raise SystemExit(bool(gagal))
def main_sampai_tamat(pg, batas=420, tiap=None):
    klik = 0; akhir = time.time() + batas
    while time.time() < akhir:
        st = status(pg)
        if st == "tamat": return klik
        if st and tiap: tiap(st, klik)
        if tekan(pg, klik): klik += 1; pg.wait_for_timeout(50)
        else: pg.wait_for_timeout(60)
    return -klik
# panel giliran terlihat seluruhnya, dan atas kartu juragan tidak tergulir keluar (kecuali panelnya memang lebih tinggi dari sisa layar)
MUAT = """() => { const m = document.querySelector('#jk-main').getBoundingClientRect(), k = document.querySelector('.jk-orang').getBoundingClientRect(), p = document.querySelector('#jk-panel').getBoundingClientRect();
  return { atas: Math.round(k.top), bawah: Math.round(p.bottom), tinggi: innerHeight, perlu: Math.round(p.bottom - m.top), panel: Math.round(p.height), atasPanel: Math.round(p.top) }; }"""
def hari_ini(pg): return pg.evaluate("new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10)")

def b_lobi(br):
    for nama, k in (("390 gelap", GELAP), ("320 terang", TERANG)):
        pg = konteks(br, tutor=False, **k); buka(pg)
        d = pg.locator("dialog.gm-tutor[open]"); cek(d.count() == 1 and "langkah 1 dari 4" in d.inner_text().lower(), f"{nama}: tutor Klasik muncul sendiri di kunjungan pertama, 4 langkah")
        judul = []
        for i in range(4):
            judul.append(d.locator("h2").inner_text()); cek(d.locator(".gm-tutor-gambar svg").count() == 1 and pg.evaluate("() => document.querySelector('.gm-tutor-gambar svg').getBBox().width > 100"), f"{nama}: langkah {i + 1} bergambar ({judul[-1]})")
            ukur(pg, f"{nama} tutor langkah {i + 1}")
            if POTRET: pg.screenshot(path=str(POTRET / f"tutor-{i + 1}-{k['viewport']['width']}.png"))
            d.locator(".gm-dialog-aksi .btn").last.click(); pg.wait_for_timeout(200)
        cek(len(set(judul)) == 4 and pg.locator("dialog[open]").count() == 0, f"{nama}: empat judul berbeda, tombol terakhir menutup {judul}")
        pg.reload(); pg.wait_for_selector(".gm-lobi"); pg.wait_for_timeout(300); cek(pg.locator("dialog[open]").count() == 0, f"{nama}: tutor tidak muncul lagi sesudah muat ulang")
        pg.click('[data-kl="cara"]'); cek(pg.locator("dialog.gm-tutor[open]").count() == 1, f"{nama}: tombol Cara main membuka tutor lagi"); tutup_dialog(pg)
        t = pg.inner_text(".gm-lobi")
        cek(pg.locator('[data-kl="mulai"][data-n]').count() == 3 and pg.locator('[data-aksi="online"]').count() == 1 and pg.locator('[data-aksi="tampilan"]').count() == 0 and "bangkrut" not in t.lower(), f"{nama}: lobi Klasik punya online + 2, 3, 4 orang bergantian; Tampilan disembunyikan")
        ukur(pg, f"{nama} lobi Klasik")
        if POTRET: pg.screenshot(path=str(POTRET / f"lobi-{k['viewport']['width']}.png"), full_page=True)
        # tombol bisu
        pg.click("#gm-bisu"); cek(pg.get_attribute("#gm-bisu", "aria-pressed") == "true" and pg.get_attribute("#gm-bisu", "aria-label") == "Nyalakan bunyi", f"{nama}: tombol bisu menyala")
        pg.reload(); pg.wait_for_selector(".gm-lobi"); cek(pg.get_attribute("#gm-bisu", "aria-pressed") == "true", f"{nama}: bisu diingat sesudah muat ulang"); pg.click("#gm-bisu")
        # jatah habis: 3 kali gratis sudah terpakai hari ini
        pg.evaluate("(h) => localStorage.setItem('kk_game_jatah', JSON.stringify({ hari: h, n: { 'juragan-mahakam': 3 } }))", hari_ini(pg))
        for sel, apa in (('[data-kl="mulai"][data-level="mudah"]', "lawan komputer"), ('[data-kl="mulai"][data-n="3"]', "bergantian")):
            pg.click(sel); pg.wait_for_selector("dialog.gm-tanya[open]"); isi = pg.inner_text("dialog.gm-tanya[open]")
            cek("sudah habis" in isi and "Besok terisi lagi" in isi and pg.locator("#jk-main").count() == 0, f"{nama}: jatah habis, {apa} tidak dimulai dan dialognya muncul")
            ukur(pg, f"{nama} dialog jatah habis"); tutup_dialog(pg)
        cek(pg.locator("#jk-main").count() == 0 and pg.evaluate("localStorage.getItem('jm-klasik-simpan')") is None, f"{nama}: sesudah dialog ditutup tetap di lobi, tidak ada permainan terbuat")
        # jatah masih ada: tiap permainan baru memakai satu
        pg.evaluate("(h) => localStorage.setItem('kk_game_jatah', JSON.stringify({ hari: h, n: { 'juragan-mahakam': 1 } }))", hari_ini(pg))
        pg.click('[data-kl="mulai"][data-n="2"]'); pg.wait_for_selector("#jk-panel [data-kl-l]"); cek(pg.evaluate("JSON.parse(localStorage.getItem('kk_game_jatah')).n['juragan-mahakam']") == 2, f"{nama}: permainan bergantian baru memakai 1 jatah")
        pg.context.close()

def b_sulit(br):
    pg = konteks(br, simpan={"jm-klasik-atur": {"lawan": 3, "cepat": 1}}, **GELAP); buka(pg)
    pg.click('[data-kl="mulai"][data-level="sulit"]'); pg.wait_for_selector("#jk-panel [data-kl-l]"); t0 = time.time()
    cek(pg.locator(".jk-kursi").count() == 4 and pg.locator('[data-kl="cepat"]').count() == 1 and pg.locator('[data-kl="ulang"]').count() == 1, "Sulit: 4 kartu juragan, tombol Percepat lawan dan Mulai ulang ada")
    klik = main_sampai_tamat(pg); pg.wait_for_timeout(500)
    cek(klik > 0, f"Sulit: tamat lawan 3 komputer tingkat Sulit sesudah {abs(klik)} ketukan, {time.time() - t0:.0f} detik (gerak dikurangi, lawan dipercepat)")
    isi = pg.inner_text("#jk-hasil").replace("\n", " ")
    cek(pg.locator("#jk-hasil .jk-peringkat li").count() == 4 and pg.locator("#jk-hasil .gm-juara").count() == 0 and "Skor" not in isi and "cap" not in isi.lower(), f"Sulit: layar akhir tanpa skor Papan Juara dan tanpa cap ({isi[:110]})")
    rek = pg.evaluate("JSON.parse(localStorage.getItem('jm-klasik-rekor'))"); cek(rek["sulit"]["main"] == 1, f"Sulit: rekor di HP tercatat {rek}")
    ukur(pg, "Sulit layar akhir")
    if POTRET: pg.screenshot(path=str(POTRET / "akhir-390.png"))
    pg.context.close()

def b_bergantian(br):
    # 2 dan 3 orang: mulai, nama kursi, beberapa giliran
    for n in (2, 3):
        pg = konteks(br, **GELAP); buka(pg); pg.click(f'[data-kl="mulai"][data-n="{n}"]'); pg.wait_for_selector("#jk-panel [data-kl-l]")
        nm = pg.locator(".jk-kursi > b").all_inner_texts(); siapa = set()
        cek(nm == ["DAUN", "TEKO", "CANGKIR", "LAMPION"][:n] or [x.lower() for x in nm] == ["daun", "teko", "cangkir", "lampion"][:n], f"{n} orang bergantian: kartu juragan {nm}, tanpa kursi 'Kamu'")
        cek(pg.locator('[data-kl="cepat"]').count() == 0 and pg.evaluate("JSON.parse(localStorage.getItem('jm-klasik-simpan')).level") is None, f"{n} orang bergantian: tanpa tombol Percepat lawan, simpanan bertanda bergantian")
        for k in range(40):
            if status(pg) == "giliran": siapa.add(kepala_panel(pg))
            tekan(pg, k); pg.wait_for_timeout(90)
        cek(len(siapa) == n and all(x.lower().startswith("giliran ") and "giliranmu" not in x.lower() for x in siapa), f"{n} orang bergantian: panel menyebut giliran tiap orang {sorted(siapa)}")
        pg.context.close()
    # 4 orang di 320x568 sampai tamat
    pg = konteks(br, **TERANG); buka(pg); pg.click('[data-kl="mulai"][data-n="4"]'); pg.wait_for_selector("#jk-panel [data-kl-l]"); t0 = time.time()
    catat = {"keluar": [], "tinggi": 0, "n": 0, "ukur": False, "balik": False, "muat": False, "seru": set()}
    def tiap(st, klik):
        if st != "giliran": return
        m = pg.evaluate(MUAT); catat["n"] += 1
        if m["perlu"] <= m["tinggi"] - 4:
            if m["atas"] < -1 or m["bawah"] > m["tinggi"] + 1: catat["keluar"].append((kepala_panel(pg), pg.inner_text("#jk-panel .jm-teks")[:30], m))
        else:
            catat["tinggi"] += 1
            if (m["bawah"] > m["tinggi"] + 1 or m["atasPanel"] < -1) if m["panel"] <= m["tinggi"] else abs(m["atasPanel"]) > 8: catat["keluar"].append(("panel tinggi tapi tombol terpotong", m))
        if klik > 30 and not catat["ukur"] and pg.locator("#jk-panel [data-kl-l]").count() == 3:
            catat["ukur"] = True; ukur(pg, "4 orang 320x568, memilih langkah")
            if POTRET: pg.wait_for_timeout(300); pg.screenshot(path=str(POTRET / "main-320.png"))
        if klik > 60 and not catat["balik"]:
            catat["balik"] = True; sebelum = keping(pg), kepala_panel(pg)
            pg.click("#kembali"); pg.wait_for_selector(".gm-lobi"); t = pg.inner_text('[data-kl="lanjut"]').replace("\n", " ")
            cek("4 orang bergantian" in t, f"4 orang: tombol kembali di kepala membawa ke lobi, Lanjutkan menulis '{t}'")
            pg.click('[data-kl="lanjut"]'); pg.wait_for_selector("#jk-panel [data-kl-l]:not(:disabled)"); cek((keping(pg), kepala_panel(pg)) == sebelum, "4 orang: lanjut persis di tempat yang sama")
        if klik > 90 and not catat["muat"]:
            catat["muat"] = True; sebelum = keping(pg), kepala_panel(pg); jatah = pg.evaluate("localStorage.getItem('kk_game_jatah')")
            pg.reload(); pg.wait_for_selector(".gm-lobi"); pg.click('[data-kl="lanjut"]'); pg.wait_for_selector("#jk-panel [data-kl-l]:not(:disabled)")
            cek((keping(pg), kepala_panel(pg)) == sebelum and pg.evaluate("localStorage.getItem('kk_game_jatah')") == jatah, "4 orang: muat ulang lalu lanjut, keadaan sama dan jatah tidak terpakai lagi")
            pg.go_back(); pg.wait_for_selector(".gm-lobi"); cek(pg.locator('[data-kl="lanjut"]').count() == 1, "4 orang: tombol kembali HP dari papan membawa ke lobi, permainan tetap tersimpan")
            pg.click('[data-kl="lanjut"]'); pg.wait_for_selector("#jk-panel [data-kl-l]:not(:disabled)")
    klik = main_sampai_tamat(pg, tiap=tiap); pg.wait_for_timeout(500)
    cek(klik > 0, f"4 orang satu HP di 320x568: tamat sesudah {abs(klik)} ketukan, {time.time() - t0:.0f} detik (gerak dikurangi)")
    cek(not catat["keluar"], f"320x568: di {catat['n']} kali giliran, kartu juragan + papan + tombol giliran muat satu layar tanpa menggulir; {catat['tinggi']} kali panelnya terlalu tinggi dan tombolnya yang didahulukan {catat['keluar'][:3] if catat['keluar'] else ''}")
    h = pg.inner_text("#jk-hasil h2"); isi = pg.inner_text("#jk-hasil").replace("\n", " ")
    cek("juragan terkaya" in h.lower() and "kamu" not in h.lower() and pg.locator("#jk-hasil [data-kl=lagi]").is_visible() and "ke pilihan main" in isi.lower() and pg.evaluate("localStorage.getItem('jm-klasik-simpan')") is None, f"4 orang: layar akhir menyebut nama juaranya ({h})")
    cek(pg.evaluate("localStorage.getItem('jm-klasik-rekor')") is None, "4 orang: bergantian tidak mencatat rekor lawan komputer")
    ukur(pg, "4 orang layar akhir")
    if POTRET: pg.screenshot(path=str(POTRET / "akhir-320.png"))
    pg.context.close()

def ruang_baru(br, ka=GELAP, kb=TERANG, tenang=True):
    a = konteks(br, tenang=tenang, **ka); buka(a); a.click('[data-aksi="online"]'); a.wait_for_selector('[data-aksi="buat"]')
    return a, None
def buat_ruang(a):
    a.click('[data-aksi="buat"]'); a.wait_for_selector("#jm-duduk li:not(.jm-kosong)", timeout=15000); return a.inner_text("#jm-kode-besar")
def masuk(b, kode, versi=True): b.goto(URL + "?ruang=" + kode + ("&versi=klasik" if versi else "")); b.wait_for_selector("#jm-duduk li:not(.jm-kosong) >> nth=1", timeout=25000)
def namai(pg, n): pg.fill("#jm-nama", n); pg.click("#jm-ganti-nama button")
def berdua(br, ka=GELAP, kb=TERANG):
    a = konteks(br, **ka); buka(a); a.click('[data-aksi="online"]'); a.wait_for_selector('[data-aksi="buat"]')
    cek("klasik" in a.inner_text(".jm-ruang h2").lower() and a.locator('[data-k="maks"]').count() == 0 and "putaran" in a.inner_text(".jm-ruang .jm-lama"), "online: layar buat ruang menyebut Klasik, tanpa pilihan 6 atau 10 putaran versi Cepat")
    kode = buat_ruang(a); b = konteks(br, **kb); masuk(b, kode); namai(a, "Sari"); namai(b, "Bang Ucup"); a.wait_for_timeout(700)
    return a, b, kode
def sama(S, ms=20000):
    for _ in range(ms // 150):
        if len({keping(pg) for pg in S}) == 1 and all(status(pg) != "" or pg.evaluate("() => !!document.querySelector('#jk-panel.jm-diam')") for pg in S): return True
        S[0].wait_for_timeout(150)
    print([keping(pg) for pg in S]); return False

def b_online(br):
    a, b, kode = berdua(br); S = (a, b)
    cek(all("Klasik" not in pg.inner_text("#jm-lama") and "15 putaran" in pg.inner_text("#jm-lama") for pg in S) and "versi=klasik" in a.url, f"online: lobi ruang menulis lamanya ({a.inner_text('#jm-lama')}), alamat membawa tanda versi")
    ukur(a, "online lobi ruang 390"); ukur(b, "online lobi ruang 320")
    jatah = a.evaluate("localStorage.getItem('kk_game_jatah')")
    a.click("#jm-mulai"); [pg.wait_for_selector("#jk-panel") for pg in S]; t0 = time.time()
    cek(all(pg.locator(".jk-kursi").count() == 2 and pg.locator(".jm-henti").count() == 0 for pg in S), "online: kedua HP membuka papan Klasik 40 petak, bukan papan Cepat")
    cek(a.locator(".jk-kursi > b").all_inner_texts()[1].lower() == "bang ucup" and b.locator(".jk-kursi > b").all_inner_texts() == a.locator(".jk-kursi > b").all_inner_texts()[:1] + ["Kamu"] or [x.lower() for x in b.locator(".jk-kursi > b").all_inner_texts()] == ["sari", "kamu"], f"online: nama pemain di kartu juragan {a.locator('.jk-kursi > b').all_inner_texts()} / {b.locator('.jk-kursi > b').all_inner_texts()}")
    cek(a.evaluate("localStorage.getItem('kk_game_jatah')") == jatah and a.evaluate("localStorage.getItem('jm-klasik-simpan')") is None and a.locator('[data-kl="keluar"]').count() == 1 and a.locator('[data-kl="ulang"], [data-kl="cepat"]').count() == 0, "online: tidak memakai jatah, tidak menimpa simpanan, tombolnya Keluar")
    klik = 0; jam = set(); sudah = {"ukur": False, "tamu": False, "tuan": False}; akhir = time.time() + 400
    while time.time() < akhir:
        st = [status(pg) for pg in S]
        if all(x == "tamat" for x in st): break
        if klik > 24 and not sudah["ukur"] and st[1] == "giliran" and st[0] == "":
            sudah["ukur"] = True; ukur(b, "online tamu 320 saat gilirannya"); ukur(a, "online tuan 390 menunggu"); hb, ha = b.inner_text("#jk-panel header b").lower(), a.inner_text("#jk-panel header b").lower()
            cek(hb == "giliranmu" and ha == "giliran bang ucup" and b.title().startswith("Giliranmu") and not a.title().startswith("Giliranmu") and a.locator("#jk-panel [data-kl-l]:not(:disabled)").count() == 0, f"online: tamu melihat '{hb}' (judul halaman '{b.title()[:12]}'), tuan melihat '{ha}' tanpa tombol yang bisa ditekan")
            if POTRET: a.screenshot(path=str(POTRET / "online-tuan-390.png")); b.screenshot(path=str(POTRET / "online-tamu-320.png"))
        for pg, x in zip(S, st):
            if x == "giliran":
                j = pg.inner_text("#jk-panel .jm-jam")
                if j: jam.add(int(j))
            if x in ("giliran", "kartu") and tekan(pg, klik): klik += 1
        if klik > 40 and not sudah["tamu"]:
            sudah["tamu"] = True; cek(sama(S), "online: sebelum muat ulang kedua HP sama"); dulu = keping(a)
            b.reload(); b.wait_for_selector("#jk-panel", timeout=20000); cek(sama(S) and b.locator(".jk-kursi > b").all_inner_texts()[1] in ("Kamu", "KAMU"), f"online: tamu muat ulang, langsung kembali ke kursinya ({keping(b)})")
        if klik > 60 and not sudah["tuan"]:
            sudah["tuan"] = True; sama(S)
            a.reload(); a.wait_for_selector("#jk-panel", timeout=20000); cek(sama(S) and a.locator(".jk-kursi > b").all_inner_texts()[0] in ("Kamu", "KAMU"), f"online: tuan rumah muat ulang, permainan pulih dan lanjut ({keping(a)})")
        a.wait_for_timeout(120)
    [pg.wait_for_timeout(300) for pg in S]
    cek(all(status(pg) == "tamat" for pg in S), f"online berdua: tamat di kedua HP sesudah {klik} ketukan, {time.time() - t0:.0f} detik (gerak dikurangi)")
    pa, pb = [pg.evaluate("() => [...document.querySelectorAll('#jk-hasil .jk-peringkat strong')].map(e => e.textContent).join()") for pg in S]
    cek(pa == pb and pa, f"online: harta akhir sama di kedua HP ({pa})")
    cek(jam and max(jam) <= 30 and min(jam) < max(jam), f"online: hitung mundur giliran tampil dan berjalan (terlihat {min(jam) if jam else ''} sampai {max(jam) if jam else ''} detik)")
    cek(a.locator("#jk-hasil [data-kl=lagi]").is_visible() and not b.locator("#jk-hasil [data-kl=lagi]").is_visible() and "Tuan rumah" in b.inner_text("#jk-hasil") and a.locator("#jk-hasil .gm-juara").count() == 0, "online: tuan punya Main lagi, tamu diminta menunggu; tidak ada kiriman skor")
    ukur(a, "online layar akhir tuan"); ukur(b, "online layar akhir tamu")
    a.click("#jk-hasil [data-kl=lagi]"); [pg.wait_for_selector("#jm-duduk") for pg in S]; a.wait_for_timeout(600)
    cek(all(pg.locator("#jm-duduk li:not(.jm-kosong)").count() == 2 for pg in S), "online: Main lagi membawa keduanya kembali ke lobi ruang yang sama")
    # pemain keluar: tamu keluar dari lobi, lalu tuan keluar
    b.click('[data-aksi="keluar"]'); b.wait_for_selector(".gm-lobi:not(.jm-ruang)"); a.wait_for_timeout(1200); cek(a.locator("#jm-duduk li:not(.jm-kosong)").count() == 1, "online: tamu keluar dari lobi, kursinya kosong lagi")
    [pg.context.close() for pg in S]

def b_diam(br):
    a, b, kode = berdua(br, kb=GELAP); S = (a, b); a.click("#jm-mulai"); [pg.wait_for_selector("#jk-panel") for pg in S]; t0 = time.time()
    # tamu tidak pernah menekan apa pun; tuan main biasa
    def jalan(detik, tamu=False):
        akhir = time.time() + detik; k = 0
        while time.time() < akhir:
            if tekan(a, k): k += 1
            if tamu and tekan(b, k): k += 1
            a.wait_for_timeout(150)
    def diam(pg): return pg.locator('#jk-berita:not([hidden]) [data-kl="sini"]:not([hidden])').count() == 1
    akhir = time.time() + 110
    while time.time() < akhir and not diam(b): jalan(1)
    lama = time.time() - t0
    cek(diam(b) and 55 < lama < 100, f"diam: sesudah dua giliran tidak menjawab ({lama:.0f} detik) HP tamu menulis '{b.inner_text('#jk-berita span') if diam(b) else ''}' dengan tombol Aku kembali")
    cek(b.evaluate("() => { const r = document.querySelector('#jk-berita').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.height > 40; }"), "diam: kabarnya terlihat di layar tanpa menggulir")
    ukur(b, "diam kabar di HP tamu")
    if POTRET: b.screenshot(path=str(POTRET / "online-diam-390.png"))
    jalan(2); r = a.inner_text("#jk-riwayat")
    cek("sedang pergi" in r and "komputer" in r and a.locator(".jk-kursi >> nth=1 >> .jm-sinyal.jm-h2").count() == 1, f"diam: HP tuan diberi tahu ({r.splitlines()[0] if r else ''})")
    # giliran ketiga dan seterusnya: komputer langsung jalan, tidak menunggu 30 detik lagi
    n0 = a.evaluate("(k) => Object.values(JSON.parse(localStorage.getItem(k)))[0].isi.langkah.length", "kk_ramai_juragan-klasik"); t1 = time.time(); jalan(14)
    n1 = a.evaluate("(k) => Object.values(JSON.parse(localStorage.getItem(k)))[0].isi.langkah.length", "kk_ramai_juragan-klasik")
    cek(n1 - n0 >= 8, f"diam: sesudah diambil komputer permainan jalan terus tanpa menunggu ({n1 - n0} langkah dalam {time.time() - t1:.0f} detik)")
    b.click('[data-kl="sini"]'); b.wait_for_timeout(1500); jalan(1)
    cek(not diam(b) and b.locator("#jk-berita[hidden]").count() == 1 and a.locator(".jk-kursi >> nth=1 >> .jm-sinyal.jm-h2").count() == 0, "diam: Aku kembali mengembalikan kursi ke pemainnya di kedua HP")
    # sinyal putus lalu kembali: HP tamu tuli dan bisu 8 detik
    b.evaluate("() => { window.__tuli = window.__bisu = true; }"); jalan(8); tertinggal = keping(a) != keping(b)
    b.evaluate("() => { window.__tuli = window.__bisu = false; }"); jalan(6, tamu=True)
    cek(sama(S), f"sinyal putus 8 detik lalu kembali: HP tamu menyusul sampai sama (sempat tertinggal: {tertinggal})")
    # pemain keluar di tengah: perahunya dijalankan komputer, tuan tetap bisa main
    b.click('[data-kl="keluar"]'); b.wait_for_selector("dialog.gm-tanya[open]"); cek("dijalankan komputer" in b.inner_text("dialog.gm-tanya[open]"), "keluar di tengah: tamu ditanya dulu"); ukur(b, "dialog keluar")
    b.locator("dialog.gm-tanya[open] .btn").last.click(); b.wait_for_selector(".gm-lobi:not(.jm-ruang)", timeout=8000)
    cek(b.locator('[data-aksi="balik-ruang"][data-klasik]').count() == 1, "keluar di tengah: lobi Klasik tamu menawarkan Kembali ke ruang")
    n0 = n1; jalan(8); n1 = a.evaluate("(k) => Object.values(JSON.parse(localStorage.getItem(k)))[0].isi.langkah.length", "kk_ramai_juragan-klasik")
    cek(n1 > n0 and a.locator(".jk-kursi >> nth=1 >> .jm-sinyal.jm-h2").count() == 1, "keluar di tengah: permainan tuan jalan terus, kursi tamu dijalankan komputer")
    [pg.context.close() for pg in S]

def b_versi(br):
    # kode Klasik diketik di lobi versi Cepat: dicari di versi satunya
    a = konteks(br, **GELAP); buka(a); a.click('[data-aksi="online"]'); kode = buat_ruang(a)
    b = konteks(br, simpan={"jm-atur": {"versi": "cepat"}}, **TERANG); buka(b); b.click('[data-aksi="online"]'); b.fill("#jm-kode", kode.lower()); b.click("#jm-masuk button"); t0 = time.time()
    b.wait_for_selector("#jm-duduk li:not(.jm-kosong) >> nth=1", timeout=30000)
    cek("15 putaran" in b.inner_text("#jm-lama") and "versi=klasik" in b.url, f"kode Klasik diketik dari lobi Cepat: ketemu sesudah {time.time() - t0:.0f} detik, lobi ruang menulis lamanya versi Klasik")
    a.click("#jm-mulai"); [pg.wait_for_selector("#jk-panel") for pg in (a, b)]; cek(True, "keduanya masuk papan Klasik")
    # versi Cepat online tetap jalan dan tidak bertemu ruang Klasik
    c = konteks(br, simpan={"jm-atur": {"versi": "cepat"}}, **GELAP); buka(c); c.click('[data-aksi="online"]'); cek(c.locator('[data-k="maks"]').count() == 2, "Cepat: layar buat ruang masih punya pilihan 6 atau 10 putaran")
    kc = buat_ruang(c); d = konteks(br, simpan={"jm-atur": {"versi": "cepat"}}, **TERANG); masuk(d, kc, versi=False); c.wait_for_timeout(500); c.click("#jm-mulai"); [pg.wait_for_selector("#jm-papan") for pg in (c, d)]
    cek(all(pg.locator(".jm-henti").count() == 24 and pg.locator(".jk-papan").count() == 0 for pg in (c, d)), "Cepat online: dua HP masuk papan 24 petak seperti biasa")
    k = 0
    for _ in range(60):
        for pg in (c, d):
            if pg.evaluate("() => { const b = document.querySelector('.jm-kabar:not(.jm-hilang) .jm-kabar-depan .btn') || document.querySelector('#jm-panel:not(.jm-diam) [data-l]:not([disabled])'); if (b) b.click(); return !!b; }"): k += 1
        c.wait_for_timeout(150)
    cek(k >= 8, f"Cepat online: permainan jalan ({k} ketukan diterima)")
    [pg.context.close() for pg in (a, b, c, d)]

def b_khusus(br):
    simpanan = json.loads(subprocess.run(["node", str(AKAR / "_uji" / "simpanan_juragan_klasik.mjs")], capture_output=True, text=True, check=True).stdout)
    def lanjut(d):
        pg = konteks(br, simpan={"jm-klasik-atur": {"cepat": 1}, "jm-klasik-simpan": d}, **GELAP); buka(pg); pg.click('[data-kl="lanjut"]'); pg.wait_for_selector("#jk-panel [data-kl-l]:not(:disabled)", timeout=15000); return pg
    def tombol(pg): return [x.replace("\n", " / ") for x in pg.locator("#jk-panel [data-kl-l]").all_inner_texts()]
    # kartu Air pasang dipakai pemain
    pg = lanjut(simpanan["airPasang"]); tb = tombol(pg); teks = pg.inner_text("#jk-panel .jm-teks"); kp = keping(pg).split(":")[0]
    pg.click(".jk-kursi >> nth=0"); pg.wait_for_selector("dialog[open]"); punya = pg.inner_text("dialog[open]").replace("\n", " "); tutup_dialog(pg)
    cek("kandas di Air Surut" in teks and any("Air pasang" in x for x in tb) and "Kartu Air pasang" in punya, f"Air pasang: pemain tertahan dan punya kartunya; tombol {tb}")
    ukur(pg, "Air pasang ditawarkan")
    if POTRET: pg.screenshot(path=str(POTRET / "air-pasang-390.png"))
    pg.locator('#jk-panel [data-kl-l="71"]').click(); pg.wait_for_selector('#jk-panel:not(.jm-diam) [data-kl-l="0"]', timeout=8000)
    r = pg.inner_text("#jk-riwayat"); pg.click(".jk-kursi >> nth=0"); pg.wait_for_selector("dialog[open]"); sisa = pg.inner_text("dialog[open]").replace("\n", " "); tutup_dialog(pg)
    cek("memakai kartu Air pasang" in r and "Lempar dua dadu" in pg.inner_text("#jk-panel .jm-teks") and keping(pg).split(":")[0] == kp and "Tertahan" not in keping(pg).split(" ")[0] and "Kartu Air pasang 0" in sisa.replace("\t", " "), f"Air pasang: dipakai, bebas tanpa bayar ({kp} keping tetap), kartunya habis, giliran belum pindah")
    pg.context.close()
    # giliran ketiga di Air Surut wajib bayar
    pg = lanjut(simpanan["wajib"]); tb = tombol(pg); teks = pg.inner_text("#jk-panel .jm-teks"); kp = int(keping(pg).split(":")[0])
    cek("giliran ke-3 dari 3" in teks and "wajib keluar" in teks and len(tb) == 1 and tb[0].startswith("Bayar") and pg.locator('#jk-panel [data-kl-l="0"]').count() == 0, f"giliran ketiga: hanya tombol bayar, tidak ada lempar kembar ({teks} {tb})")
    ukur(pg, "giliran ketiga Air Surut")
    if POTRET: pg.screenshot(path=str(POTRET / "air-surut-wajib-390.png"))
    pg.locator("#jk-panel [data-kl-l]").first.click(); pg.wait_for_selector('#jk-panel:not(.jm-diam) [data-kl-l="0"]', timeout=8000)
    cek(int(keping(pg).split(":")[0]) == kp - 15 and "Lempar dua dadu" in pg.inner_text("#jk-panel .jm-teks"), f"giliran ketiga: bayar 15 ({kp} jadi {kp - 15}), lalu melempar biasa di giliran yang sama")
    pg.context.close()

def b_layar(br):
    for nama, k in (("lanskap 740x360", DATAR), ("perbesaran 130% (lebar 300)", BESAR)):
        pg = konteks(br, simpan={"jm-klasik-atur": {"lawan": 3, "cepat": 1}}, **k); buka(pg); ukur(pg, f"{nama} lobi")
        pg.click('[data-kl="mulai"][data-level="sedang"]'); pg.wait_for_selector("#jk-panel [data-kl-l]"); klik = 0; diukur = 0; akhir = time.time() + 45
        while time.time() < akhir and diukur < 3:
            st = status(pg)
            if st == "giliran" and klik > 3:
                n = pg.locator("#jk-panel [data-kl-l]").count()
                if (diukur == 0 and n == 1) or (diukur == 1 and n == 3) or (diukur == 2 and n == 2):
                    ukur(pg, f"{nama} panel {n} tombol"); diukur += 1
                    m = pg.evaluate(MUAT); cek(m["bawah"] <= m["tinggi"] + 1 or m["perlu"] > m["tinggi"], f"{nama}: tombol giliran terlihat tanpa menggulir {m}")
                    if POTRET and n == 3: pg.screenshot(path=str(POTRET / f"main-{k['viewport']['width']}.png"))
            if tekan(pg, klik): klik += 1
            pg.wait_for_timeout(70)
        cek(diukur == 3, f"{nama}: tiga jenis panel terukur")
        pg.click("#jk-tampil"); ukur(pg, f"{nama} seluruh papan"); pg.click("#jk-tampil")
        pg.click('[data-kl="aturan"]'); pg.wait_for_selector("dialog[open]"); ukur(pg, f"{nama} dialog aturan")
        # tombol kembali HP saat dialog terbuka: kembali ke lobi tanpa dialog tertinggal menutupi layar
        pg.go_back(); pg.wait_for_selector(".gm-lobi"); pg.wait_for_timeout(300)
        cek(pg.locator('[data-kl="lanjut"]').count() == 1 and pg.locator("dialog[open]").count() == 0, f"{nama}: tombol kembali HP saat dialog terbuka = lobi bersih dengan Lanjutkan")
        pg.go_forward(); pg.wait_for_timeout(400); cek(pg.locator(".gm-lobi").count() == 1 or pg.locator("#jk-panel").count() == 1, f"{nama}: tombol maju browser tidak merusak layar")
        pg.context.close()

def b_berat(br):
    # waktu gambar ulang papan per langkah bidak, CPU diperlambat 4x, gerak menyala
    for nama, k in (("390x844", GELAP), ("320x568", TERANG)):
        pg = konteks(br, tenang=False, simpan={"jm-klasik-atur": {"lawan": 3, "cepat": 0}}, **k)
        pg.add_init_script("""window.__g = []; addEventListener('DOMContentLoaded', () => { const G = window.JuraganGambarKlasik; if (!G) return; const asli = G.dekat;
          G.dekat = function () { const t = performance.now(), h = asli.apply(this, arguments), s = performance.now() - t; requestAnimationFrame(() => setTimeout(() => window.__g.push([s, performance.now() - t]), 0)); return h; }; });""")
        buka(pg); cdp = pg.context.new_cdp_session(pg); cdp.send("Emulation.setCPUThrottlingRate", {"rate": 4})
        pg.click('[data-kl="mulai"][data-level="sedang"]'); pg.wait_for_selector("#jk-panel [data-kl-l]"); akhir = time.time() + 50; klik = 0
        while time.time() < akhir:
            if tekan(pg, klik): klik += 1
            pg.wait_for_timeout(120)
        cek(not pg.evaluate(RINGAN), f"{nama}: gerak menyala penuh (bukan mode ringan), bidak melangkah petak demi petak")
        g = pg.evaluate("window.__g"); susun = sorted(x[0] for x in g); bingkai = sorted(x[1] for x in g); n = len(g)
        cek(n > 60 and bingkai[n // 2] < 200, f"{nama} CPU 4x lebih lambat, {n} kali gambar ulang: menyusun gambar median {susun[n // 2]:.1f} ms (terlama {susun[-1]:.1f}); sampai tampil di layar median {bingkai[n // 2]:.1f} ms, 95% di bawah {bingkai[int(n * .95)]:.1f} ms, terlama {bingkai[-1]:.1f} ms")
        pg.context.close()

def b_lama(br):
    # lama satu permainan pada tempo normal (gerak menyala, lawan tidak dipercepat). Pemain mengetuk seketika; waktu berpikir ditambahkan 4 detik per ketukan.
    for lawan in (3, 1):
        pg = konteks(br, tenang=False, simpan={"jm-klasik-atur": {"lawan": lawan, "cepat": 0}}, **GELAP); buka(pg)
        pg.click('[data-kl="mulai"][data-level="sedang"]'); pg.wait_for_selector("#jk-panel [data-kl-l]"); t0 = time.time(); klik = main_sampai_tamat(pg, batas=1500); d = time.time() - t0
        cek(klik > 0, f"LAMA {lawan} lawan Sedang, tempo normal: gerak {d / 60:.1f} menit, {abs(klik)} ketukan pemain; ditambah 4 detik berpikir per ketukan = {(d + 4 * abs(klik)) / 60:.1f} menit; mode ringan {pg.evaluate(RINGAN)}")
        pg.context.close()

def b_rekam(br):
    # video tegak sekitar 20 detik dari permainan sungguhan (lanjutan simpanan putaran 6, lawan 2 komputer Sedang). Hasil: <folder potret>/klasik.mp4
    import shutil
    d = json.loads(subprocess.run(["node", "-e", "const K=require('./kolam/juragan-mahakam/inti-klasik.js');let s=K.mulai(11,3,'putaran');while(s.putaran<6||s.giliran!==0||s.fase!=='lempar')s=K.jalankan(s,K.pikir(s,'sedang')).s;console.log(JSON.stringify({...K.keSimpanan(s),level:'sedang'}))"], capture_output=True, text=True, check=True, cwd=str(AKAR)).stdout)
    vid = POTRET / "vid"; shutil.rmtree(vid, ignore_errors=True); k = {**GELAP, "device_scale_factor": 1}
    pg = konteks(br, tenang=False, simpan={"jm-klasik-atur": {"lawan": 2, "cepat": 0}, "jm-klasik-simpan": d}, record_video_dir=str(vid), record_video_size={"width": 390, "height": 844}, **k); t0 = time.time()
    buka(pg); pg.click('[data-kl="lanjut"]'); pg.wait_for_selector("#jk-panel [data-kl-l]:not(:disabled)"); awal = time.time() - t0; akhir = time.time() + 23; klik = 0
    while time.time() < akhir:
        if status(pg) in ("giliran", "kartu"):
            pg.wait_for_timeout(900)
            if tekan(pg, klik + 2): klik += 1
        pg.wait_for_timeout(120)
    cek(not pg.evaluate(RINGAN), "video direkam dengan gerak penuh (bukan mode ringan)"); jalur = pg.video.path(); pg.context.close()
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", f"{max(0, awal - 0.4):.2f}", "-t", "20", "-i", str(jalur), "-vf", "fps=30,format=yuv420p", "-c:v", "libx264", "-crf", "22", "-movflags", "+faststart", str(POTRET / "klasik.mp4")], check=True)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(POTRET / "klasik.mp4"), "-vf", "fps=1/4,scale=260:-1,tile=5x1", "-frames:v", "1", str(POTRET / "klasik-lembar.png")], check=True)
    cek((POTRET / "klasik.mp4").stat().st_size > 100000, f"video terekam: {klik} ketukan, {(POTRET / 'klasik.mp4').stat().st_size // 1024} KB"); shutil.rmtree(vid, ignore_errors=True)

with sync_playwright() as p:
    br = p.chromium.launch(channel="msedge")
    {"lobi": b_lobi, "sulit": b_sulit, "bergantian": b_bergantian, "online": b_online, "diam": b_diam, "versi": b_versi, "khusus": b_khusus, "layar": b_layar, "berat": b_berat, "lama": b_lama, "rekam": b_rekam}[BAGIAN](br)
    br.close()
akhiran()
