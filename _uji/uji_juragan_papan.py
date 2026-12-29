# Uji layar kelompok tampilan "Papan" Juragan Mahakam (kotak, sungai, maket, pasar malam, buku pop-up) di Edge. Halaman asli.
# Supabase ditiru di sini (config.js ditimpa, semua panggilan dijawab kosong, main online lewat saluran tiruan di server lokal): tidak menyentuh database asli.
# Waktu dipercepat dengan jam tiruan Playwright. Dari akar repo, satu bagian sekali jalan (tiap bagian sekitar 1 menit):
#   python _uji/uji_juragan_papan.py kunci                      terkunci bagi tamu, coba sekali, terbuka dengan ?capuji
#   python _uji/uji_juragan_papan.py main <kotak|maket|pasar|buku>    satu permainan lawan komputer sampai tamat di 390x844 gelap dan 320x568 terang
#   python _uji/uji_juragan_papan.py online                     dua HP main online, masing-masing dengan papannya sendiri
#   python _uji/uji_juragan_papan.py potret <folder> [papan,..] [lebar tinggi tema]   gambar saat main + layar pilih tampilan
#   python _uji/uji_juragan_papan.py rekam <folder> <papan>     video pendek permainan sungguhan (jam asli)
import http.server, json, pathlib, random, sys, threading, time, urllib.parse
from playwright.sync_api import sync_playwright

AKAR = pathlib.Path(__file__).resolve().parent.parent
BAGIAN = sys.argv[1] if len(sys.argv) > 1 else "kunci"
PAPAN = {"kotak": "Kotak", "sungai": "Sungai", "maket": "Maket", "pasar": "Pasar malam", "buku": "Buku pop-up"}
UKURAN = ((390, 844, "dark"), (320, 568, "light"))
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
# tiruan supabase-js untuk main online (sama dengan _uji/uji_jam.py): hanya saluran siaran, panggilan database selalu gagal dengan sopan
TIRUAN = """(function(){var T=window.__asli||setTimeout.bind(window),nol=function(){return Promise.resolve({data:null,error:{message:'uji'}})};
window.supabase={createClient:function(){return {auth:{getSession:function(){return Promise.resolve({data:{session:null}})},getUser:nol,onAuthStateChange:function(){return {data:{subscription:{unsubscribe:function(){}}}}}},rpc:nol,from:function(){return {select:nol,insert:nol}},
channel:function(nama){var cb,st,n=-1,aku=Math.random(),ok=null,mati=false,c={on:function(a,b,f){cb=f;return c},subscribe:function(f){st=f;putar();return c},send:function(m){fetch('/__bus',{method:'POST',body:JSON.stringify({c:nama,d:aku,p:m.payload})}).catch(function(){})},__tutup:function(){mati=true}};
function putar(){if(mati)return;fetch('/__bus?n='+n,{cache:'no-store'}).then(function(r){return r.json()}).then(function(x){n=x[0];if(ok!==true){ok=true;st('SUBSCRIBED')}x[1].forEach(function(m){if(!mati&&m.c===nama&&m.d!==aku)cb({payload:m.p})})},function(){if(ok!==false){ok=false;st('CHANNEL_ERROR')}}).then(function(){T(putar,40)})}return c},
removeChannel:function(c){c.__tutup()}}}}})();"""


def cek(ok, pesan):
    global lolos
    print(("ok    " if ok else "GAGAL ") + pesan, flush=True); lolos += bool(ok)
    if not ok: gagal.append(pesan)


# simpan = isi localStorage awal. cap = None (tamu, tanpa ?capuji) atau angka. jam = jam tiruan. online = supabase-js diganti saluran tiruan.
def buka(br, lebar=390, tinggi=844, tema="dark", simpan=None, cap=None, alamat="", jam=True, online=False, **lain):
    ctx = br.new_context(viewport={"width": lebar, "height": tinggi}, color_scheme=tema, has_touch=True, **lain)
    awal = {"jm-tutor": 1, "jm-atur": {"versi": "cepat"}, "kk-game-bisu": 1, **(simpan or {})}
    ctx.add_init_script("window.__asli=window.__asli||window.setTimeout.bind(window);if(!sessionStorage.uji){sessionStorage.uji=1;const d=" + json.dumps(awal) + ";for(const k in d)localStorage.setItem(k,JSON.stringify(d[k]))}")
    ctx.route("**/kolam/config.js*", lambda r: r.fulfill(content_type="text/javascript", body="window.KOLAM_CONFIG={supabaseUrl:'https://uji.supabase.co',supabaseKey:'uji'};"))
    if online: ctx.route("**/*supabase.co/**", lambda r: r.abort()); ctx.route("**/vendor/supabase-*.js", lambda r: r.fulfill(content_type="text/javascript", body=TIRUAN))
    else: ctx.route("**/*supabase.co/**", lambda r: r.fulfill(status=200, content_type="application/json", body="[]", headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*"}))
    pg = ctx.new_page(); pg.galat = []
    if jam: pg.clock.install()
    pg.on("console", lambda m: m.type == "error" and "uji.supabase" not in m.text and "ERR_FAILED" not in m.text and pg.galat.append(m.text)); pg.on("pageerror", lambda e: pg.galat.append("PAGE " + str(e)))
    q = [x for x in ([] if cap is None else ["capuji=%d" % cap]) + ([alamat] if alamat else [])]
    pg.goto(f"http://127.0.0.1:{PORT}/kolam/juragan-mahakam/" + ("?" + "&".join(q) if q else "")); pg.wait_for_selector(".gm-lobi", state="attached")
    pg.evaluate("Gerak.ringan=()=>false;document.documentElement.classList.toggle('gm-ringan',GameRangka.ringan())")  # laptop sibuk bisa memicu mode ringan otomatis
    return pg


def maju(detik, *hal, langkah=1.0):
    while detik > 0:
        if len(hal) > 1: time.sleep(.13)
        for h in hal: h.clock.run_for(int(min(langkah, detik) * 1000))
        detik -= langkah


def tunggu(pg, js, detik=15, jalan=True):  # CSP menolak wait_for_function
    t = time.time()
    while not pg.evaluate(js):
        assert time.time() - t < detik, "tidak tercapai: " + js + " | " + pg.inner_text("#app")[:300]
        if jalan: pg.clock.run_for(200)
        time.sleep(.03)


def mulai(pg, jalan=True):  # dari lobi ke papan, lawan komputer Mudah
    pg.click("[data-aksi=mulai][data-level=mudah]"); tunggu(pg, "()=>!!document.querySelector('#jm-papan')", jalan=jalan)


def papan_kini(pg): return pg.evaluate("()=>{const e=document.querySelector('#jm-papan');return !e?null:(['maket','pasar','buku','kotak'].find(x=>e.classList.contains('jm-2d-'+x)&&e.querySelector('.jm-lapis2d svg'+(x==='kotak'?'.jk-kotak':'.jd-'+x)))||'sungai')}")


# Ukuran tinta sungguhan: angka diukur dari hurufnya (bukan kotak baris), bidak dari bentuk yang tergambar.
UKUR = """async () => {
  const dua = document.querySelector('.jm-lapis2d'), svg = dua && dua.querySelector('svg'), h = { ada: !!svg, tumpang: [], lencana: [], tertutup: [], luar: [], kecil: [], terkecil: 99, angka: 0, bidak: 0 }; if (!svg) return h;
  const P = document.querySelector('#jm-papan'); P.scrollIntoView({ block: 'center' }); // kartu hasil menggulir layar: titik di luar layar tidak bisa diperiksa
  await Promise.race([Promise.all(svg.getAnimations({ subtree: true }).map(a => a.finished.catch(() => 0))), new Promise(r => (window.__asli || setTimeout)(r, 1500))]); // benda yang sedang muncul diukur sesudah diam
  const pr = P.getBoundingClientRect(), petak = t => { const k = (P.classList.contains('jm-2d-kotak') ? JuraganPapanKotak : JuraganPapan2D).kotak(+t); return { l: pr.left + pr.width * k[0] / 100, t: pr.top + pr.height * k[1] / 100, r: pr.left + pr.width * (k[0] + k[2]) / 100, b: pr.top + pr.height * (k[1] + k[3]) / 100 }; };
  const cv = document.createElement('canvas').getContext('2d'), kena = (a, b) => a.l < b.r - .5 && b.l < a.r - .5 && a.t < b.b - .5 && b.t < a.b - .5;
  const tinta = t => { const m = t.getScreenCTM(), x0 = +t.getAttribute('x'), y0 = +t.getAttribute('y'), px = parseFloat(t.getAttribute('font-size')) * Math.hypot(m.a, m.b), x = m.a * x0 + m.c * y0 + m.e, y = m.b * x0 + m.d * y0 + m.f;
    cv.font = (t.getAttribute('font-weight') || 400) + ' ' + px + 'px ' + (t.getAttribute('font-family') || 'Oswald'); const u = cv.measureText(t.textContent), w = t.hasAttribute('textLength') ? Math.min(u.width, +t.getAttribute('textLength') * m.a) : u.width;
    return { px, l: x - w / 2, r: x + w / 2, t: y - u.actualBoundingBoxAscent, b: y + u.actualBoundingBoxDescent, s: t.textContent, e: t }; };
  const kotak = e => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; };
  const gabung = a => a.reduce((x, y) => ({ l: Math.min(x.l, y.l), r: Math.max(x.r, y.r), t: Math.min(x.t, y.t), b: Math.max(x.b, y.b) }));
  const semua = [...svg.querySelectorAll('text')].map(tinta), harga = semua.filter(a => a.e.classList.contains('jd-harga'));
  semua.forEach(a => { h.terkecil = Math.min(h.terkecil, Math.round(a.px * 10) / 10); if (a.px < 12) h.kecil.push(a.s + ':' + a.px.toFixed(1)); });
  const bidak = [...document.querySelectorAll('.jm-perahu svg')].map((s, p) => Object.assign(gabung([...s.querySelectorAll('ellipse,path,circle')].map(kotak)), { p }));
  const lencana = [...document.querySelectorAll('.jm-angka')].map(kotak);
  h.angka = harga.length; h.bidak = bidak.length; dua.style.pointerEvents = 'auto';
  harga.forEach(a => {
    bidak.forEach(b => { if (kena(a, b)) h.tumpang.push('bidak ' + b.p + ' di atas ' + a.s + ' (petak ' + a.e.dataset.t + ')'); });
    lencana.forEach(b => { if (kena(a, b)) h.lencana.push('angka langkah di atas ' + a.s + ' (petak ' + a.e.dataset.t + ')'); });
    const k = petak(a.e.dataset.t); if (a.l < k.l - .5 || a.r > k.r + .5 || a.t < k.t - .5 || a.b > k.b + .5) h.luar.push(a.s + ' keluar petak ' + a.e.dataset.t);
    [[.5, .5], [.2, .3], [.8, .3], [.2, .7], [.8, .7]].forEach(q => { const x = a.l + (a.r - a.l) * q[0], y = a.t + (a.b - a.t) * q[1], atas = document.elementsFromPoint(x, y).filter(e => svg.contains(e) && e !== svg)[0]; if (atas !== a.e) h.tertutup.push(a.s + ' petak ' + a.e.dataset.t + ' tertutup ' + (atas ? atas.tagName + ' ' + (atas.getAttribute('fill') || '') : 'kosong')); });
  });
  dua.style.pointerEvents = ''; return h;
}"""
RAPI = """()=>({lebar:document.documentElement.scrollWidth-innerWidth,luber:[...document.querySelectorAll('#jm-papan .jm-henti')].filter(e=>{const r=e.getBoundingClientRect(),p=document.querySelector('#jm-papan').getBoundingClientRect();return r.left<p.left-1||r.right>p.right+1||r.top<p.top-1||r.bottom>p.bottom+1}).length})"""
KEADAAN = """()=>{const k=document.querySelector('.jm-kabar:not(.jm-henti) .btn'),h=document.querySelector('#jm-hasil'),p=document.querySelector('#jm-panel');
  const t=p&&!p.classList.contains('jm-diam')?[...p.querySelectorAll('[data-l]:not([disabled])')]:[];
  return {tamat:!!h&&!h.hidden,lagi:!!h&&!!h.querySelector('[data-aksi=lagi]'),kabar:!!k,tombol:t.map(b=>b.classList.contains('gold')?1:0),putaran:p?(/Putaran (\\d+)/.exec(p.textContent)||[0,0])[1]|0:0,tuju:document.querySelectorAll('.jm-tuju').length,lapak:document.querySelectorAll('.jm-lapak').length}}"""


# Menjalankan giliran manusia: tombol emas (buka lapak, naik, jual yang dicari) lebih sering dipilih supaya papan terisi. henti(k) = berhenti lebih awal.
def mainkan(pg, acak, henti=None, tiap=None, batas=6000, lompat=700, nyata=False):
    for i in range(batas):
        if nyata: pg.wait_for_timeout(120)
        else: pg.clock.run_for(lompat)
        k = pg.evaluate(KEADAAN)
        if k["tamat"] and k["lagi"]: return k
        if henti and henti(k): return k
        if k["kabar"]: pg.evaluate("()=>document.querySelector('.jm-kabar:not(.jm-henti) .btn').click()")
        elif k["tombol"]:
            if tiap: tiap(k)
            emas = [j for j, e in enumerate(k["tombol"]) if e]; j = acak.choice(emas) if emas and acak.random() < .8 else acak.randrange(len(k["tombol"]))
            pg.evaluate("j=>{const p=document.querySelector('#jm-panel');[...p.querySelectorAll('[data-l]:not([disabled])')][j].click()}", j)
    raise AssertionError("permainan tidak tamat dalam batas langkah uji")


def bagian_lobi(br):
    # Bug 25 Des 2026: kelas lapisan papan bernama sama dengan pilihan putaran di lobi, dua tombol jadi setinggi layar dan tidak bisa diketuk.
    js = """()=>{const l=document.querySelector('.gm-lobi'),H=innerHeight,W=innerWidth,h={tombol:0,tinggi:[],mati:[],tutup:[]};
      l.querySelectorAll('button').forEach(b=>{const r=b.getBoundingClientRect();if(!r.width)return;h.tombol++;if(r.height>H*(b.closest('.jm-versi')?.5:.3))h.tinggi.push(b.textContent.trim().slice(0,20)+' '+Math.round(r.height));if(getComputedStyle(b).pointerEvents==='none')h.mati.push(b.textContent.trim().slice(0,20))});
      l.querySelectorAll('*').forEach(e=>{const c=getComputedStyle(e),r=e.getBoundingClientRect();if((c.position==='absolute'||c.position==='fixed')&&r.width*r.height>W*H*.4)h.tutup.push(e.className)});return h}"""
    for lebar, tinggi, tema in UKURAN:
        pg = buka(br, lebar, tinggi, tema); pg.wait_for_selector(".gm-lobi", state="attached"); h = pg.evaluate(js); nm = f"lobi {lebar}"
        cek(h["tombol"] >= 6, f"{nm}: tombol lobi ada ({h['tombol']})"); cek(not h["tinggi"], f"{nm}: tidak ada tombol setinggi layar {h['tinggi']}")
        cek(not h["mati"], f"{nm}: semua tombol bisa diketuk {h['mati']}"); cek(not h["tutup"], f"{nm}: tidak ada lapisan menutup lobi {h['tutup']}")
        pg.close()
    # belum pernah memilih versi: Klasik, kecuali permainan Cepat masih tersimpan (tombol Lanjutkan-nya ada di lobi Cepat)
    for simpan, mau in (({}, "klasik"), ({"jm-simpan": {"x": 1}}, "cepat"), ({"jm-simpan": {"x": 1}, "jm-atur": {"versi": "klasik"}}, "klasik")):
        pg = buka(br, simpan={"jm-klasik-tutor": 1, "jm-atur": {"lawan": 2}, **simpan}); pg.wait_for_selector(".gm-lobi", state="attached")
        cek(pg.get_attribute('[data-aksi="versi"][aria-pressed="true"]', "data-v") == mau, f"lobi dengan {sorted(simpan)}: terbuka di {mau}"); pg.close()


def bagian_kunci(br):
    for lebar, tinggi, tema in UKURAN:
        nm = f"{lebar} {tema}"
        pg = buka(br, lebar, tinggi, tema); pg.click("[data-aksi=tampilan]"); pg.wait_for_selector("dialog.gm-kos")
        d = pg.evaluate("""()=>{const D=document.querySelector('dialog.gm-kos'),h3=[...D.querySelectorAll('h3')].map(x=>x.textContent),l=D.querySelector('.gm-kos-daftar');
          return {h3,butir:[...l.querySelectorAll('[data-kos]')].map(b=>[b.dataset.kos,b.querySelector('b').textContent,b.getAttribute('aria-pressed'),b.getAttribute('aria-disabled'),!!b.querySelector('.gm-kos-gembok'),b.querySelector('.gm-kos-ket').textContent,!!b.querySelector('.gm-kos-contoh svg')]),
            coba:[...l.querySelectorAll('.gm-kos-coba')].map(b=>b.getAttribute('aria-label')),lebar:D.scrollWidth-D.clientWidth,kecil:[...l.querySelectorAll('*')].filter(e=>[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())&&!e.closest('svg')&&parseFloat(getComputedStyle(e).fontSize)<14).map(e=>e.textContent)}}""")
        cek(d["h3"][0] == "Papan" and [b[1] for b in d["butir"]] == list(PAPAN.values()), f"{nm}: kelompok Papan berisi Kotak, Sungai, Maket, Pasar malam, Buku pop-up {d['h3']} {[b[1] for b in d['butir']]}")
        cek(not any("papan" in b[1].lower() for b in d["butir"]), f"{nm}: nama butir tanpa kata Papan")
        cek(d["butir"][0][2] == "true" and "Gratis" not in d["butir"][0][5] and all(b[3] == "true" and b[4] for b in d["butir"][2:]) and d["butir"][1][3] != "true", f"{nm}: tamu = Kotak dipakai, Sungai gratis, tiga lainnya terkunci dan bergembok")
        cek([b[5].split(".")[0] for b in d["butir"][2:]] == ["Butuh 2 cap belanja", "Butuh 10 cap belanja", "Butuh 25 cap belanja"], f"{nm}: syarat 2, 10, 25 cap {[b[5] for b in d['butir'][1:]]}")
        cek(len(d["coba"]) == 3 and all(c.startswith("Coba Papan ") for c in d["coba"]), f"{nm}: tiga tombol coba {d['coba']}")
        cek(d["lebar"] <= 0 and not d["kecil"] and all(b[6] for b in d["butir"]), f"{nm}: dialog tidak melebar, teks >= 14, tiap butir bergambar {d['kecil']}")
        pg.evaluate("document.querySelector('dialog.gm-kos [data-kos=pasar]').click()"); cek(pg.evaluate("document.body.classList.contains('jm-pp-pasar')") is False, f"{nm}: mengetuk yang terkunci tidak memasangnya")
        cek(not pg.galat, f"{nm}: dialog tanpa galat konsol {pg.galat[:2]}"); pg.context.close()
        for pid in ("maket", "pasar", "buku"):
            pg = buka(br, lebar, tinggi, tema); pg.click("[data-aksi=tampilan]"); pg.click(f"dialog.gm-kos [aria-label='Coba Papan {PAPAN[pid]} untuk 1 permainan']")
            cek("Dicoba untuk 1 permainan" in pg.inner_text(f"dialog.gm-kos [data-kos={pid}]"), f"{nm} {pid}: coba sekali terpasang"); pg.click("dialog.gm-kos .gm-dialog-aksi .btn")
            mulai(pg); tunggu(pg, "()=>!!document.querySelector('.jm-lapis2d svg')"); cek(papan_kini(pg) == pid, f"{nm} {pid}: papan percobaan tampil saat main ({papan_kini(pg)})")
            u = pg.evaluate(RAPI); cek(u["lebar"] <= 0 and not u["luber"], f"{nm} {pid}: layar tidak melebar, petak di dalam papan {u}")
            pg.evaluate("history.back()"); tunggu(pg, "()=>!!document.querySelector('.gm-lobi')"); pg.click("[data-aksi=tampilan]")
            t = pg.inner_text(f"dialog.gm-kos [data-kos={pid}]"); n = pg.locator(f"dialog.gm-kos [aria-label='Coba Papan {PAPAN[pid]} untuk 1 permainan']").count(); pg.click("dialog.gm-kos .gm-dialog-aksi .btn")
            pg.click("[data-aksi=mulai][data-level=mudah]"); pg.click("dialog[open] .btn.gold, dialog[open] .btn:not(.ghost)"); tunggu(pg, "()=>!!document.querySelector('#jm-papan')")  # permainan kedua: percobaan sudah habis
            maju(1, pg); cek(papan_kini(pg) == "kotak", f"{nm} {pid}: permainan berikutnya kembali ke Kotak ({papan_kini(pg)})")
            pg.evaluate("history.back()"); tunggu(pg, "()=>!!document.querySelector('.gm-lobi')"); pg.click("[data-aksi=tampilan]")
            t2 = pg.inner_text(f"dialog.gm-kos [data-kos={pid}]"); n2 = pg.locator(f"dialog.gm-kos [aria-label='Coba Papan {PAPAN[pid]} untuk 1 permainan']").count()
            cek(n == 0 and n2 == 0 and "Sudah pernah dicoba" in t2, f"{nm} {pid}: tidak bisa dicoba dua kali ('{t2.splitlines()[-1]}')"); cek(not pg.galat, f"{nm} {pid}: tanpa galat konsol {pg.galat[:2]}"); pg.context.close()
        for cap, buka_, kunci_ in ((2, ["maket"], ["pasar", "buku"]), (10, ["maket", "pasar"], ["buku"]), (25, ["maket", "pasar", "buku"], [])):
            pg = buka(br, lebar, tinggi, tema, cap=cap); pg.click("[data-aksi=tampilan]")
            s = pg.evaluate("()=>Object.fromEntries([...document.querySelector('dialog.gm-kos .gm-kos-daftar').querySelectorAll('[data-kos]')].map(b=>[b.dataset.kos,b.getAttribute('aria-disabled')==='true']))")
            cek(all(not s[x] for x in buka_) and all(s[x] for x in kunci_), f"{nm}: capuji={cap} membuka {buka_}, mengunci {kunci_}")
            pid = buka_[-1]; pg.click(f"dialog.gm-kos [data-kos={pid}]"); cek(pg.get_attribute(f"dialog.gm-kos [data-kos={pid}]", "aria-pressed") == "true", f"{nm}: capuji={cap} {pid} bisa dipakai"); pg.click("dialog.gm-kos .gm-dialog-aksi .btn")
            mulai(pg); tunggu(pg, "()=>!!document.querySelector('.jm-lapis2d svg')"); cek(papan_kini(pg) == pid, f"{nm}: capuji={cap} papan {pid} tampil saat main"); cek(not pg.galat, f"{nm}: capuji={cap} tanpa galat {pg.galat[:2]}"); pg.context.close()
    # pilihan tersimpan tanpa hak (cap turun, atau ?capuji di host bukan lokal tidak berlaku) = kembali ke Kotak
    pg = buka(br, simpan={"jm-papan": "buku"}); mulai(pg); maju(1, pg); cek(papan_kini(pg) == "kotak", "pilihan tersimpan tanpa cap: tetap Kotak"); pg.context.close()


def bagian_main(br, pid):
    for (lebar, tinggi, tema), lawan, lain in zip(UKURAN, (3, 1), ({}, {"reduced_motion": "reduce"})):
        nm = f"{pid} {lebar} {tema}"; acak = random.Random(lebar + len(pid)); catat = {"cek": 0, "tumpang": [], "lencana": [], "tertutup": [], "luar": [], "kecil": [], "terkecil": 99, "tuju": 0, "angka": 0}
        pg = buka(br, lebar, tinggi, tema, cap=25, simpan={"jm-papan": pid, "jm-atur": {"versi": "cepat", "lawan": lawan, "maks": 6, "cepat": 1}}, **lain); mulai(pg); tunggu(pg, "()=>!!document.querySelector('.jm-lapis2d svg')")
        cek(papan_kini(pg) == pid, f"{nm}: papan terpasang"); u = pg.evaluate(RAPI); cek(u["lebar"] <= 0 and not u["luber"], f"{nm}: layar tidak melebar, 24 petak di dalam papan {u}")

        def ukur(k):
            h = pg.evaluate(UKUR); catat["cek"] += 1; catat["tuju"] += k["tuju"]; catat["angka"] = max(catat["angka"], h["angka"]); catat["terkecil"] = min(catat["terkecil"], h["terkecil"])
            for x in ("tumpang", "lencana", "tertutup", "luar", "kecil"): catat[x] += [y for y in h[x] if y not in catat[x]]
        t0 = time.time(); k = mainkan(pg, acak, tiap=ukur); ukur(k)
        cek(k["tamat"], f"{nm}: satu permainan lawan {lawan} komputer sampai tamat ({time.time() - t0:.0f} dtk nyata, {catat['cek']} kali diukur)")
        cek(not catat["tumpang"], f"{nm}: tidak ada bidak menimpa angka harga {catat['tumpang'][:4]}")
        cek(not catat["lencana"], f"{nm}: angka langkah tidak menimpa angka harga {catat['lencana'][:4]}")
        cek(not catat["tertutup"], f"{nm}: tidak ada bangunan atau hiasan di atas angka harga {catat['tertutup'][:4]}")
        cek(not catat["luar"], f"{nm}: angka harga muat di petaknya {catat['luar'][:4]}")
        cek(not catat["kecil"] and catat["angka"] >= 12, f"{nm}: semua tulisan papan >= 12 px (terkecil {catat['terkecil']} px, {catat['angka']} angka harga) {catat['kecil'][:4]}")
        cek(catat["tuju"] > 0, f"{nm}: petak tujuan ditandai saat memilih arus")
        cek(pg.evaluate("localStorage.getItem('jm-simpan')") is None and "juragan" in pg.inner_text("#jm-hasil").lower(), f"{nm}: kartu hasil tampil, simpanan dibersihkan")
        cek(not pg.galat, f"{nm}: 0 galat konsol {pg.galat[:3]}"); pg.context.close()
    # simpan lalu lanjut: papan dan letak bidak sama sesudah halaman dimuat ulang
    pg = buka(br, cap=25, simpan={"jm-papan": pid, "jm-atur": {"versi": "cepat", "lawan": 2, "maks": 6, "cepat": 1}}); mulai(pg); mainkan(pg, random.Random(3), henti=lambda k: k["putaran"] >= 2 and k["tombol"])
    pos = "()=>[...document.querySelectorAll('.jm-perahu')].map(e=>e.style.transform).join('|')+'#'+document.querySelectorAll('.jd-benda').length"
    a = pg.evaluate(pos); pg.reload(); pg.wait_for_selector(".gm-lobi", state="attached"); pg.click("[data-aksi=lanjut]"); tunggu(pg, "()=>!!document.querySelector('.jm-lapis2d svg')"); maju(1, pg)
    cek(pg.evaluate(pos) == a and papan_kini(pg) == pid, f"{pid}: simpan lalu lanjut, papan dan letak bidak sama"); cek(not pg.galat, f"{pid}: lanjut tanpa galat {pg.galat[:2]}"); pg.context.close()


def bagian_online(br):
    a = buka(br, 390, 844, "dark", cap=25, simpan={"jm-papan": "maket"}, online=True); a.click("[data-aksi=online]"); a.click("[data-aksi=buat]"); tunggu(a, "()=>!!document.querySelector('#jm-kode-besar')")
    kode = a.inner_text("#jm-kode-besar").strip(); b = buka(br, 320, 568, "light", cap=25, simpan={"jm-papan": "buku"}, alamat="ruang=" + kode, online=True)
    for _ in range(60):
        maju(1, a, b)
        if a.evaluate("()=>{const m=document.querySelector('#jm-mulai');return !!m&&m.getAttribute('aria-disabled')==='false'}"): break
    cek(a.locator("#jm-duduk li:not(.jm-kosong)").count() == 2, f"online: dua HP duduk di ruang {kode}"); a.click("#jm-mulai")
    for _ in range(80):
        maju(1, a, b)
        if all(h.evaluate("()=>!!document.querySelector('.jm-lapis2d svg')") for h in (a, b)): break
    cek(papan_kini(a) == "maket" and papan_kini(b) == "buku", f"online: permainan mulai, tiap HP memakai papannya sendiri ({papan_kini(a)}, {papan_kini(b)})")
    jalan = 0
    for _ in range(140):  # beberapa giliran: siapa pun yang gilirannya mengetuk tombol pertamanya
        maju(1, a, b)
        for h in (a, b):
            if h.evaluate("()=>{const p=document.querySelector('#jm-panel'),k=document.querySelector('.jm-kabar:not(.jm-henti) .btn');if(k){k.click();return 0}const t=p&&!p.classList.contains('jm-diam')?p.querySelector('[data-l]:not([disabled])'):null;if(t){t.click();return 1}return 0}"): jalan += 1
        if jalan >= 12: break
    maju(6, a, b); pos = "()=>[...document.querySelectorAll('.jm-kursi .jm-keping b')].map(e=>e.textContent).join()"
    for _ in range(30):
        if a.evaluate(pos) == b.evaluate(pos): break
        maju(1, a, b)
    cek(jalan >= 12 and a.evaluate(pos) == b.evaluate(pos), f"online: {jalan} langkah diketuk, keping di dua HP sama ({a.evaluate(pos)} / {b.evaluate(pos)})")
    for h, n in ((a, "maket 390"), (b, "buku 320")):
        u = h.evaluate(UKUR); cek(u["ada"] and not (u["tumpang"] or u["tertutup"] or u["luar"] or u["kecil"]), f"online {n}: angka harga bersih {u['tumpang'][:2]} {u['tertutup'][:2]} {u['luar'][:2]} {u['kecil'][:2]}"); cek(not h.galat, f"online {n}: 0 galat konsol {h.galat[:3]}")
    a.context.close(); b.context.close()


def bagian_potret(br, folder, daftar, ukuran):
    f = pathlib.Path(folder); f.mkdir(parents=True, exist_ok=True)
    for lebar, tinggi, tema in ukuran:
        for pid in daftar:
            pg = buka(br, lebar, tinggi, tema, cap=25, simpan={"jm-papan": pid, "jm-atur": {"versi": "cepat", "lawan": 2, "maks": 6, "cepat": 1}}, device_scale_factor=3); mulai(pg)
            mainkan(pg, random.Random(11), henti=lambda k: k["putaran"] >= 4 and k["tuju"] >= 2 and k["tombol"]); maju(2, pg); pg.wait_for_timeout(2600); pg.evaluate("document.fonts.ready"); pg.screenshot(path=str(f / f"{pid}-{lebar}.png"))
            b = pg.locator("#jm-bingkai").bounding_box(); pg.screenshot(path=str(f / f"{pid}-{lebar}-papan.png"), clip={"x": max(0, b["x"]), "y": b["y"], "width": min(lebar, b["width"]), "height": b["height"]})
            print(pid, lebar, tema, "galat", pg.galat[:2], pg.evaluate(UKUR) if pid != "sungai" else "", flush=True); pg.context.close()
        pg = buka(br, lebar, tinggi, tema, device_scale_factor=3); pg.click("[data-aksi=tampilan]"); pg.wait_for_selector("dialog.gm-kos"); pg.wait_for_timeout(700); pg.screenshot(path=str(f / f"pilih-tampilan-terkunci-{lebar}.png")); pg.context.close()


def bagian_rekam(br, folder, pid):  # jam asli: gerak sungguhan terekam
    f = pathlib.Path(folder); f.mkdir(parents=True, exist_ok=True)
    pg = buka(br, 390, 844, "dark", cap=25, simpan={"jm-papan": pid, "jm-atur": {"versi": "cepat", "lawan": 2, "maks": 6, "cepat": 1}}); mulai(pg); mainkan(pg, random.Random(5), henti=lambda k: k["putaran"] >= 2 and k["tombol"])
    simpan = json.loads(pg.evaluate("localStorage.getItem('jm-simpan')")); pg.context.close()
    pg = buka(br, 390, 844, "dark", cap=25, jam=False, simpan={"jm-papan": pid, "jm-simpan": simpan, "jm-atur": {"versi": "cepat", "lawan": 2, "maks": 6, "cepat": 1}}, record_video_dir=str(f / ("mentah-" + pid)), record_video_size={"width": 390, "height": 844})
    pg.click("[data-aksi=lanjut]"); pg.wait_for_selector(".jm-lapis2d svg"); t = time.time()
    try: mainkan(pg, random.Random(5), henti=lambda k: time.time() - t > 13, nyata=True, batas=400)
    except AssertionError: pass
    v = pg.video.path(); pg.context.close(); print(pid, "video", v, "galat", pg.galat[:2], flush=True)


try:
    with sync_playwright() as p:
        br = p.chromium.launch(channel="msedge"); a = sys.argv[2:]
        if BAGIAN == "kunci": bagian_kunci(br)
        elif BAGIAN == "lobi": bagian_lobi(br)
        elif BAGIAN == "main": bagian_main(br, a[0])
        elif BAGIAN == "online": bagian_online(br)
        elif BAGIAN == "potret": bagian_potret(br, a[0], a[1].split(",") if len(a) > 1 else list(PAPAN), ((int(a[2]), int(a[3]), a[4]),) if len(a) > 4 else UKURAN)
        elif BAGIAN == "rekam": bagian_rekam(br, a[0], a[1])
        else: raise SystemExit("bagian tidak dikenal: " + BAGIAN)
        br.close()
finally:
    print(f"\n{lolos} lolos, {len(gagal)} gagal"); [print("  -", x) for x in gagal]
sys.exit(1 if gagal else 0)
