# Uji layar jam main (Catur, Dam, Perang Kapal) di Edge: halaman asli, dua konteks browser terpisah untuk main jauh.
# Supabase diganti tiruan (saluran lewat server lokal), config.js ditimpa: tidak menyentuh database asli. Waktu dipercepat dengan jam tiruan Playwright.
# Dari akar repo: python _uji/uji_jam.py [folder gambar] [1..7]
import http.server, json, pathlib, subprocess, sys, threading, time, urllib.parse
from playwright.sync_api import sync_playwright

AKAR = pathlib.Path(__file__).resolve().parent.parent
GAMBAR = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else AKAR.parent / "gbr-jam"; GAMBAR.mkdir(parents=True, exist_ok=True)
BAGIAN = sys.argv[2] if len(sys.argv) > 2 else "semua"
BUS = []; KUNCI = threading.Lock(); gagal = []; lolos = 0


class Pelayan(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a): super().__init__(*a, directory=str(AKAR))
    def log_message(self, *a): pass
    def do_POST(self):
        d = json.loads(self.rfile.read(int(self.headers["content-length"])))
        with KUNCI: BUS.append(d)
        self.send_response(204); self.end_headers()
    def do_GET(self):
        if not self.path.startswith("/__bus"): return super().do_GET()
        n = int(urllib.parse.parse_qs(self.path.split("?")[1])["n"][0])
        with KUNCI: b = json.dumps([len(BUS) if n < 0 else max(n, len(BUS)), [] if n < 0 else BUS[n:]]).encode()
        self.send_response(200); self.send_header("content-type", "application/json"); self.send_header("cache-control", "no-store"); self.send_header("content-length", str(len(b))); self.end_headers(); self.wfile.write(b)


http.server.ThreadingHTTPServer.request_queue_size = 128
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Pelayan); PORT = srv.server_port; threading.Thread(target=srv.serve_forever, daemon=True).start()
# tiruan supabase-js: hanya saluran siaran; panggilan database selalu gagal dengan sopan
TIRUAN = """(function(){var T=window.__asli||setTimeout.bind(window),nol=function(){return Promise.resolve({data:null,error:{message:'uji'}})};
window.supabase={createClient:function(){return {auth:{getSession:function(){return Promise.resolve({data:{session:null}})},getUser:nol,onAuthStateChange:function(){return {data:{subscription:{unsubscribe:function(){}}}}}},rpc:nol,from:function(){return {select:nol,insert:nol}},
channel:function(nama){var cb,st,n=-1,aku=Math.random(),ok=null,mati=false,c={on:function(a,b,f){cb=f;return c},subscribe:function(f){st=f;putar();return c},send:function(m){fetch('/__bus',{method:'POST',body:JSON.stringify({c:nama,d:aku,p:m.payload})}).catch(function(){})},__tutup:function(){mati=true}};
function putar(){if(mati)return;fetch('/__bus?n='+n,{cache:'no-store'}).then(function(r){return r.json()}).then(function(x){n=x[0];if(ok!==true){ok=true;st('SUBSCRIBED')}x[1].forEach(function(m){if(!mati&&m.c===nama&&m.d!==aku)cb({payload:m.p})})},function(){if(ok!==false){ok=false;st('CHANNEL_ERROR')}}).then(function(){T(putar,40)})}return c},
removeChannel:function(c){c.__tutup()}}}}})();"""


def cek(ok, pesan):
    global lolos
    print(("ok    " if ok else "GAGAL ") + pesan, flush=True); lolos += bool(ok)
    if not ok: gagal.append(pesan)


def buka(br, game, lebar=390, tinggi=844, tema="dark", simpan=None, alamat="", ganti=None, percepat=True, **lain):
    ctx = br.new_context(viewport={"width": lebar, "height": tinggi}, color_scheme=tema, has_touch=True, **lain)
    awal = {"ct-tutor": 1, "dm-tutor": 1, "prk-tutor": 1, "kk-game-bisu": 1, **(simpan or {})}
    ctx.add_init_script("window.__asli=window.__asli||window.setTimeout.bind(window);if(!sessionStorage.uji){sessionStorage.uji=1;const d=" + json.dumps(awal) + ";for(const k in d)localStorage.setItem(k,JSON.stringify(d[k]))}")
    ctx.route("**/*supabase.co/**", lambda r: r.abort()); ctx.route("**/vendor/supabase-*.js", lambda r: r.fulfill(content_type="text/javascript", body=TIRUAN))
    ctx.route("**/kolam/config.js*", lambda r: r.fulfill(content_type="text/javascript", body="window.KOLAM_CONFIG={supabaseUrl:'https://uji.supabase.co',supabaseKey:'uji'};"))
    for pola, isi in (ganti or {}).items(): ctx.route(pola, lambda r, _q, i=isi: r.fulfill(content_type="text/html" if i.lstrip().startswith("<") else "text/javascript", body=i))
    pg = ctx.new_page(); pg.galat = []
    if percepat: pg.clock.install()
    pg.on("console", lambda m: m.type == "error" and "ERR_INTERNET_DISCONNECTED" not in m.text and "uji.supabase" not in m.text and pg.galat.append(m.text)); pg.on("pageerror", lambda e: pg.galat.append("PAGE " + str(e)))
    pg.goto(f"http://127.0.0.1:{PORT}/kolam/{game}/{alamat}"); pg.wait_for_selector(".gm-lobi,.ct-papan,.dm-papan,.prk-papan", state="attached")
    return pg


def maju(detik, *hal, langkah=3):  # semua halaman maju bersama, sedikit-sedikit, supaya kabar antar HP sempat sampai
    while detik > 0:
        time.sleep(.13)
        for h in hal: h.clock.run_for(int(min(langkah, detik) * 1000))
        detik -= langkah
    for h in hal: h.wait_for_timeout(60)


def tunggu(pg, js, detik=20):  # CSP menolak wait_for_function
    t = time.time()
    while not pg.evaluate(js):
        assert time.time() - t < detik, "tidak tercapai: " + js + " | " + pg.inner_text("#app")[:400]
        time.sleep(.05)
    LAMBAT[0] = max(LAMBAT[0], time.time() - t)


def jam(pg, p):  # detik yang terbaca di muka jam pemain p
    a = pg.inner_text(f".jk-kayu .jk-muka[data-p='{p}'] .jk-angka").split(":"); return int(a[0]) * 60 + int(a[1])
LAMBAT = [0]  # jeda nyata terlama (detik) dari ketukan sampai langkahnya terlihat di HP lawan; jauh di atas 3 detik = laptop berat, bukan jamnya
def ct(pg, dari, ke):
    s = lambda x: (8 - int(x[1])) * 8 + "abcdefgh".index(x[0])
    pg.click(f".ct-sel[data-s='{s(dari)}']"); pg.click(f".ct-sel[data-s='{s(ke)}']")
def ket(pg): return pg.inner_text(".jk-ket") if pg.locator(".jk-ket").is_visible() else ""


def rapi(pg, nama, papan=None, batas=0):
    u = pg.evaluate("""()=>({lebar:document.documentElement.scrollWidth-innerWidth,
      tombol:[...document.querySelectorAll('#app button,#app a')].filter(b=>b.getClientRects().length&&!b.closest('.ct-papan,.dm-papan,.prk-papan,.prk-baki')).map(b=>[b.innerText,Math.round(b.getBoundingClientRect().height),b.scrollWidth-b.clientWidth]).filter(x=>x[1]<44||x[2]>1),
      teks:[...document.querySelectorAll('.jk *,.jk-pilihan *')].filter(e=>[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())&&e.getClientRects().length&&parseFloat(getComputedStyle(e).fontSize)<14).map(e=>e.textContent),
      potong:[...document.querySelectorAll('.jk-angka,.jk-nama')].filter(e=>e.scrollWidth>e.clientWidth+1||e.clientHeight>parseFloat(getComputedStyle(e).fontSize)*1.6).map(e=>e.innerText)})""")
    ok = u["lebar"] <= 0 and not (u["tombol"] or u["teks"] or u["potong"]); cek(ok, f"{nama}: tidak melebar, tombol >= 44, teks >= 14, tidak terpotong {'' if ok else u}")
    if papan: b = pg.locator(papan).bounding_box(); cek(b["width"] >= batas, f"{nama}: papan {b['width']:.0f} px (batas {batas})")
    pg.screenshot(path=str(GAMBAR / f"{nama}.png"))
def bersih(*hal):
    for i, h in enumerate(hal): cek(not h.galat, f"HP {i + 1}: 0 galat konsol {h.galat[:3] if h.galat else ''}")


def berdua(br, game, atur, ukuran=((390, 844, "dark"), (390, 844, "dark")), siap=True, **lain):  # dua HP sampai papan terbuka
    a = buka(br, game, *ukuran[0], simpan={f"jk-pilih-{game}": atur}); a.click("[data-aksi=jauh]"); a.click("[data-aksi=buat]")
    kode = a.inner_text("[id$=kode-besar]"); b = buka(br, game, *ukuran[1], alamat="?ruang=" + kode, **lain)
    if atur[0] and siap:
        for h in (a, b): tunggu(h, "()=>!!document.querySelector('[data-jk=siap]')")
        b.click("[data-jk=siap]"); a.click("[data-jk=siap]")
    if siap:
        for h in (a, b): tunggu(h, "()=>!!document.querySelector('.ct-papan,.dm-papan,.prk-papan')")
    return a, b, kode


try:
    with sync_playwright() as p:
        br = p.chromium.launch(channel="msedge")
        if BAGIAN in ("semua", "1"):  # Catur di satu HP: pilihan, jam berjalan, peringatan, habis, muat ulang
            for lebar, tinggi, tema, batas, lain in ((390, 844, "dark", 340, {}), (320, 568, "light", 272, {"reduced_motion": "reduce"}), (740, 360, "dark", 240, {})):
                nm = f"catur-{lebar}"; pg = buka(br, "catur", lebar, tinggi, tema, **lain)
                cek(pg.locator(".jk-pilihan [aria-pressed=true]").inner_text().upper() == "SANTAI", f"{nm}: bawaan Santai"); rapi(pg, nm + "-lobi-santai")
                pg.click(".jk-pilihan >> text=5 menit"); rapi(pg, nm + "-lobi"); pg.click("[data-aksi=komputer][data-level=mudah]"); pg.wait_for_selector(".jk-kayu")
                cek(jam(pg, 1) == 300 and jam(pg, 2) == 300, f"{nm}: 5:00 lawan 5:00"); maju(10, pg); cek(jam(pg, 1) == 290 and jam(pg, 2) == 300, f"{nm}: hanya jam yang jalan yang berkurang")
                rapi(pg, nm + "-main", ".ct-papan", batas - 16); ct(pg, "e2", "e4"); maju(3, pg, langkah=1); cek(302 <= jam(pg, 2) <= 303 and 288 <= jam(pg, 1) <= 293, f"{nm}: tambahan 3 detik masuk, komputer ikut dihitung ({jam(pg, 1)}, {jam(pg, 2)})")
                sisa = jam(pg, 1); pg.reload(); pg.clock.run_for(100); pg.click("[data-aksi=lanjut]"); cek(abs(jam(pg, 1) - sisa) <= 1, f"{nm}: muat ulang melanjutkan jam ({sisa} -> {jam(pg, 1)})")
                maju(jam(pg, 1) - 55, pg, langkah=20); cek(pg.locator(".jk-hangat").count() == 1, f"{nm}: peringatan hangat di menit terakhir"); rapi(pg, nm + "-hangat")
                maju(jam(pg, 1) - 8, pg); cek(pg.locator(".jk-detik").count() == 1, f"{nm}: peringatan 10 detik"); rapi(pg, nm + "-detik")
                maju(12, pg); tunggu(pg, "()=>!document.querySelector('#ct-hasil').hidden"); cek("WAKTU HABIS" in pg.inner_text("#ct-hasil").upper() and "KOMPUTER MENANG" in pg.inner_text("#ct-hasil").upper(), f"{nm}: waktu habis = kalah"); rapi(pg, nm + "-habis")
                cek(pg.evaluate("localStorage.getItem('jk-catur')") is None, f"{nm}: simpanan jam dibersihkan"); bersih(pg); pg.context.close()
            pg = buka(br, "catur", simpan={"jk-pilih-catur": [600, 5]}); pg.click("[data-aksi=berdua]"); maju(5, pg); ct(pg, "e2", "e4"); maju(4, pg, langkah=1); cek(jam(pg, 1) == 600 and jam(pg, 2) == 596, f"berdua 10 menit +5: {jam(pg, 1)} {jam(pg, 2)}")
            pg.click("[data-aksi=urung]"); maju(2, pg, langkah=1); cek(jam(pg, 1) == 598, f"urungkan mengembalikan giliran tanpa menambah waktu ({jam(pg, 1)})"); bersih(pg); pg.context.close()
            pg = buka(br, "catur"); pg.click("[data-aksi=berdua]"); cek(pg.locator(".jk").count() == 0, "Santai di satu HP: tidak ada jam sama sekali"); bersih(pg); pg.context.close()
        if BAGIAN in ("semua", "2"):  # Catur jauh: siap, jam cocok, waktu habis, muat ulang, jam HP digeser
            a, b, kode = berdua(br, "catur", [300, 3], ((390, 844, "dark"), (320, 568, "light")), siap=False)
            for h in (a, b): tunggu(h, "()=>!!document.querySelector('[data-jk=siap]')")
            cek("5 MENIT" in b.inner_text(".jk-sebut").upper() and "+3" in b.inner_text(".jk-sebut"), "tamu melihat waktunya sebelum mulai"); rapi(a, "siap-390"); rapi(b, "siap-320")
            a.click("[data-jk=siap]"); maju(5, a, b); cek(a.locator(".ct-papan").count() == 0 and "sudah siap" in b.inner_text("#jk-tunggu"), "jam belum jalan sebelum keduanya siap"); b.click("[data-jk=siap]")
            for h in (a, b): tunggu(h, "()=>!!document.querySelector('.ct-papan')")
            maju(9, a, b); cek(abs(jam(a, 1) - jam(b, 1)) <= 1 and jam(a, 1) <= 292, f"jam Putih sama di dua HP ({jam(a, 1)}, {jam(b, 1)})")
            ct(a, "e2", "e4"); tunggu(b, "()=>/Giliranmu/.test(document.querySelector('#ct-status').textContent)"); maju(9, a, b); ct(b, "e7", "e5"); maju(6, a, b)
            cek(all(abs(jam(a, q) - jam(b, q)) <= 1 for q in (1, 2)), f"sesudah dua langkah: {jam(a, 1)}/{jam(b, 1)} dan {jam(a, 2)}/{jam(b, 2)}")
            b.clock.set_system_time(time.time() + 7200); maju(6, a, b); cek(all(abs(jam(a, q) - jam(b, q)) <= 1 for q in (1, 2)), "jam HP tamu digeser 2 jam: tidak berpengaruh"); rapi(b, "jauh-320", ".ct-papan", 256)
            ct(a, "g1", "f3"); maju(4, a, b); b.reload(); b.clock.run_for(100); b.click("[data-aksi=lanjut]"); maju(10, a, b); tunggu(b, "()=>!!document.querySelector('.ct-papan')")
            maju(6, a, b); cek(abs(jam(a, 2) - jam(b, 2)) <= 2, f"tamu muat ulang di gilirannya, jam HP masih meleset 2 jam: jamnya ikut hitungan lawan ({jam(a, 2)}, {jam(b, 2)})")
            maju(jam(b, 2) - 8, a, b); rapi(b, "jauh-320-detik"); maju(14, a, b, langkah=2)
            for h, k in ((a, "KAMU MENANG"), (b, "TEMANMU MENANG")): tunggu(h, "()=>!document.querySelector('#ct-hasil').hidden"); cek(k in h.inner_text("#ct-hasil").upper() and "WAKTU HABIS" in h.inner_text("#ct-hasil").upper(), f"waktu habis di dua HP: {k}")
            bersih(a, b); a.context.close(); b.context.close()
        if BAGIAN in ("semua", "3"):  # sinyal putus, kembali, keluar-masuk berulang, ambil kemenangan
            a, b, kode = berdua(br, "catur", [600, 0]); ct(a, "e2", "e4"); maju(6, a, b)
            awal = jam(a, 2); b.context.set_offline(True); maju(24, a, b); cek("Ditunggu" in ket(a) and "terputus" in ket(b), f"dua HP diberi tahu: '{ket(a)}' / '{ket(b)}'"); rapi(a, "putus-390")
            cek(b.locator(".ct-sel[aria-disabled=false]").count() == 0, "HP yang putus tidak bisa jalan diam-diam")
            b.context.set_offline(False); maju(9, a, b); cek(abs(jam(a, 2) - jam(b, 2)) <= 1 and jam(a, 2) <= awal - 30, f"kembali: jam tetap jalan selama putus ({awal} -> {jam(a, 2)}, {jam(b, 2)})"); cek(ket(a) == "" and ket(b) == "", "kabar putus hilang sesudah kembali")
            for k in range(4):  # keluar-masuk: tenggang seluruh permainan, bukan per putus
                b.context.set_offline(True); maju(27, a, b); klaim = a.locator("[data-jk=klaim]").is_visible()
                if klaim: break
                b.context.set_offline(False); maju(6, a, b)
            cek(klaim and k >= 2, f"tenggang 60 detik habis dipakai berulang (putus ke-{k + 2})"); rapi(a, "klaim-390", ".ct-papan", 324)
            a.click("[data-jk=tunggu]"); maju(3, a, b); cek(not a.locator("[data-jk=klaim]").is_visible(), "Tunggu lagi: tombol hilang dulu"); maju(30, a, b); a.click("[data-jk=klaim]"); tunggu(a, "()=>!document.querySelector('#ct-hasil').hidden"); cek("KAMU MENANG" in a.inner_text("#ct-hasil").upper(), "kemenangan diambil"); cek("TIDAK KEMBALI" in a.inner_text("#ct-hasil").upper() and "WAKTU HABIS" not in a.inner_text("#ct-hasil").upper() and jam(a, 2) > 5, "alasannya: teman tidak kembali, bukan waktu habis"); rapi(a, "ditinggal-390")
            b.context.set_offline(False); maju(9, a, b); cek("TEMANMU MENANG" in b.inner_text("#ct-hasil").upper(), "yang pergi lama mendapat hasil yang sama saat kembali"); cek("terlalu lama" in b.inner_text("#ct-hasil"), "yang pergi diberi tahu alasannya"); bersih(a, b); a.context.close(); b.context.close()
            a, b, kode = berdua(br, "catur", [300, 3]); ct(a, "e2", "e4"); maju(5, a, b); ct(b, "e7", "e5"); maju(5, a, b); b.context.set_offline(True); maju(18, a, b)
            cek("Kamu tetap boleh jalan" in ket(a), "lawan putus di giliranku: aku tetap boleh jalan"); ct(a, "g1", "f3"); s1 = jam(a, 1); maju(9, a, b); cek(jam(a, 1) == s1, "jamku berhenti sesudah aku jalan"); b.context.set_offline(False); maju(9, a, b)
            cek("Giliranmu" in b.inner_text("#ct-status") and all(abs(jam(a, q) - jam(b, q)) <= 1 for q in (1, 2)), f"langkah susulan sampai dan jam cocok ({jam(a, 1)}/{jam(b, 1)}, {jam(a, 2)}/{jam(b, 2)})"); bersih(a, b); a.context.close(); b.context.close()
        if BAGIAN in ("semua", "4"):  # Dam: batas giliran, langkah dipilihkan, tiga kali = kalah
            a, b, kode = berdua(br, "dam", [-1, 0], ((390, 844, "dark"), (740, 360, "dark"))); cek(jam(a, 1) == 45, f"dam: mulai 45 detik ({jam(a, 1)})"); rapi(a, "dam-390", ".dm-papan", 324); rapi(b, "dam-740", ".dm-papan", 224)
            maju(60, a, b); cek("Cadangan" in a.inner_text(".jk-aktif .jk-nama") and 70 <= jam(a, 1) <= 76, f"dam: cadangan mulai terpakai ({jam(a, 1)})"); maju(81, a, b); cek("Giliran temanmu" in a.inner_text("#dm-status") and "Giliranmu" in b.inner_text("#dm-status"), "dam: habis semua, langkah dipilihkan dan giliran pindah")
            for k in range(2):
                b.evaluate("()=>{const t=[...document.querySelectorAll('.dm-sel[aria-disabled=false]')];for(const x of t){x.click();const y=document.querySelector('.dm-tuju');if(y){y.click();return}}}"); maju(51, a, b)
            for h, k in ((a, "TEMANMU MENANG"), (b, "KAMU MENANG")): tunggu(h, "()=>!document.querySelector('#dm-hasil').hidden"); cek(k in h.inner_text("#dm-hasil").upper() and "terlalu lama" in h.inner_text("#dm-hasil"), f"dam: tiga kali berturut-turut, {k}")
            rapi(a, "dam-habis"); bersih(a, b); a.context.close(); b.context.close()
            a, b, kode = berdua(br, "dam", [0, 0]); cek(not a.locator(".jk").is_visible(), "dam Santai: langsung mulai, tanpa jam"); maju(100, a, b, langkah=5); b.click("[data-jk=colek]"); maju(5, a, b); cek("mencolek" in ket(a), "Santai: colek sampai"); rapi(a, "dam-colek"); bersih(a, b); a.context.close(); b.context.close()
        if BAGIAN in ("semua", "5"):  # Perang Kapal: menata 2 menit, menembak dipilihkan
            a, b, kode = berdua(br, "perang-kapal", [-1, 0], ((390, 844, "dark"), (320, 568, "light"))); cek(jam(a, 1) == 120 and jam(b, 2) == 120, "kapal: menata 2 menit di dua HP"); rapi(a, "kapal-tata"); a.click("[data-aksi=acak]"); a.click("[data-aksi=siap]"); maju(213, a, b)
            tunggu(b, "()=>!!document.querySelector('#prk-kecil')"); cek("Giliranmu" in a.inner_text("#prk-status"), "kapal: yang belum selesai menata dibantu Acak, permainan mulai"); cek(jam(a, 1) <= 45 and jam(b, 1) <= 45, f"kapal: jatah menembak 45 detik di dua HP ({jam(a, 1)}, {jam(b, 1)})"); rapi(a, "kapal-390"); rapi(b, "kapal-320")
            a.click("#prk-besar .prk-sel[data-i='0']"); a.click("#prk-tembak"); maju(6, a, b); cek("Giliranmu" in b.inner_text("#prk-status"), "kapal: giliran pindah sesudah menembak"); cek(jam(b, 2) <= 45, f"kapal: jam penembak jalan ({jam(b, 2)})")
            for k in range(3):
                maju(141 if k == 0 else 50, a, b)
                if k < 2: a.evaluate("()=>{document.querySelector('#prk-besar .prk-sel[aria-disabled=false]').click();document.querySelector('#prk-tembak').click()}"); maju(6, a, b)
            for h, k in ((a, "KAMU MENANG"), (b, "TEMANMU MENANG")): tunggu(h, "()=>!document.querySelector('#prk-hasil').hidden"); cek(k in h.inner_text("#prk-hasil").upper() and "terlalu lama" in h.inner_text("#prk-hasil"), f"kapal: tiga kali berturut-turut, {k}")
            rapi(a, "kapal-habis"); bersih(a, b); a.context.close(); b.context.close()
        if BAGIAN in ("semua", "6"):  # teman memakai halaman versi lama; Santai jauh tidak berubah; kiriman palsu lewat saluran
            lama = lambda f: subprocess.run(["git", "show", "origin/claude/naik-set-kartu:kolam/" + f], cwd=AKAR, capture_output=True).stdout.decode("utf8")
            G = {"**/kolam/catur/?ruang=*": lama("catur/index.html"), "**/catur/catur.js*": lama("catur/catur.js"), "**/daring.js*": lama("game-bersama/daring.js"), "**/catur/inti.js*": lama("catur/inti.js")}
            a, b, kode = berdua(br, "catur", [0, 0], ganti=G); cek(not a.locator(".jk").is_visible(), "Santai jauh: tanpa jam, tanpa lembar Siap"); ct(a, "e2", "e4"); tunggu(b, "()=>/Giliranmu/.test(document.querySelector('#ct-status').textContent)"); cek(True, "Santai: versi baru dan versi lama tetap bisa main bersama"); bersih(a, b); a.context.close(); b.context.close()
            a, b, kode = berdua(br, "catur", [300, 0], siap=False, ganti=G); tunggu(a, "()=>!!document.querySelector('[data-jk=siap]')"); a.click("[data-jk=siap]"); maju(5, a); cek("versi lama" in a.inner_text("#jk-tunggu"), "5 menit lawan versi lama: diberi tahu, jam tidak jalan"); a.context.close(); b.context.close()
            a, b, kode = berdua(br, "catur", [300, 0]); idb = b.evaluate("k=>localStorage.getItem('kk_daring_catur_'+k)", kode); maju(6, a, b)
            for j in ({"x": 1, "n": 0, "g": 1, "s": [0, 1, 300000], "e": 299000}, {"n": 0, "g": 1, "s": [0, 0, 1e99], "e": 1e99, "a": [0, 0]}, {"s": "<img src=x onerror=alert(1)>", "k": "<b>", "c": 1e9}, "rusak", 7):
                with KUNCI: BUS.append({"c": "game-catur-" + kode, "d": 0, "p": {"t": "dup", "n": 0, "id": idb, "j": j}})
                a.wait_for_timeout(150)
                if j != 7 and isinstance(j, dict) and "x" in j: cek("tidak dihitung" in a.inner_text("#ct-hasil"), "lawan mengaku waktuku habis padahal belum: tidak ada yang kalah")
            bersih(a); a.context.close(); b.context.close()
            a, b, kode = berdua(br, "catur", [300, 0]); idb = b.evaluate("k=>localStorage.getItem('kk_daring_catur_'+k)", kode); maju(6, a, b); awal, t0 = jam(a, 1), a.evaluate("performance.now()")
            for j in ({"n": 0, "g": 1, "s": [0, 0, 1e99], "e": 1e99, "a": [0, 0]}, {"s": "<img src=x>", "k": "<b>", "c": 1e9}, "rusak", 7, None):
                with KUNCI: BUS.append({"c": "game-catur-" + kode, "d": 0, "p": {"t": "dup", "n": 0, "id": idb, "j": j}})
                a.wait_for_timeout(120)
            maju(3, a, b); lewat = (a.evaluate("performance.now()") - t0) / 1000; cek(abs(awal - jam(a, 1) - lewat) <= 1.5 and jam(a, 2) == 300 and not a.locator("#ct-hasil").is_visible(), f"kiriman palsu dan rusak diabaikan ({awal} -> {jam(a, 1)} dalam {lewat:.1f} dtk, {jam(a, 2)})"); bersih(a, b); a.context.close(); b.context.close()
        br.close()
finally:
    print(f"\njeda terlama {LAMBAT[0]:.1f} dtk\n{lolos} lolos, {len(gagal)} gagal"); [print("  -", x) for x in gagal]
sys.exit(1 if gagal else 0)
