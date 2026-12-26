"""Kartu hadiah ulang tahun booth di Kolam (26 Des 2026): semua keadaan booth_ultah_saya(), layar lama bila belum dipasang, terang + gelap.
Jalankan: python uji_ultah_booth.py [edge|webkit] [folder-gambar]"""
import json, pathlib, socket, subprocess, sys
from playwright.sync_api import sync_playwright
AKAR = pathlib.Path(__file__).parent.parent; mesin = sys.argv[1] if len(sys.argv) > 1 else "edge"; GBR = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else None
s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
srv = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1", "-d", str(AKAR)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
gagal = []
KONTRAS = """() => { const L = c => { const v = c.match(/[\\d.]+/g).slice(0, 3).map(x => x / 255).map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2] };
  const k = document.querySelector('.kode-booth'), a = L(getComputedStyle(k).color), b = L(getComputedStyle(k.parentElement).backgroundColor); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05) }"""
def cek(ok, t):
    print("OK   " if ok else "GAGAL", t)
    if not ok: gagal.append(t)
ME = {"nickname": "Rina", "phone": "6281234567890", "show_on_board": True, "pity_sr": 6, "pity_ur": 18, "bank": 1, "trx": 7, "spent": 240000, "inv": {}, "ever": [], "exchanged": 0, "ex_month": 0, "skins": [], "vouchers": []}
ISI = {"birthday": "2000-12-26", "tanggal": 26, "bulan": 12, "bonus": 0, "voucher": None, "can_claim": False, "claimed_this_year": False, "syarat": True, "hari": "2026-12-26", "mulai": "2026-12-19", "sampai": "2027-01-01"}
KOSONG = {**ISI, "birthday": None}
LAMA = {**ISI, "voucher": "Teh Lama gratis"}
def booth(status=None, **g):
    v = {"code": "K7M2QX", "status": status, "hari": "2026-12-26", "sampai": "2027-01-02", "min": 27500, "hadiah": "Strip foto + Teh Uji"} if status else None
    return {"aktif": True, "min": 31000, "berlaku": 9, "hadiah": "Struk foto + Es Uji", "voucher": v, **g}
JS = "(()=>{const D=%s,u={id:'1',email:'x@y.id'},k={createClient:()=>({auth:{getSession:async()=>({data:{session:{user:u}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},rpc:async n=>({data:n in D?D[n]:null,error:null}),from:()=>{const q=new Proxy(function(){},{get:(t,k)=>k==='then'?(r=>r({data:[],error:null})):()=>q});return q}})};Object.defineProperty(window,'supabase',{get:()=>k,set(){}})})()"
try:
    with sync_playwright() as p:
        br = p.webkit.launch() if mesin == "webkit" else p.chromium.launch(channel="msedge")
        def buka(nama, ul, bo, gelap=False, lebar=390):
            c = br.new_context(viewport={"width": lebar, "height": 844}, has_touch=True, reduced_motion="reduce", color_scheme="dark" if gelap else "light")
            c.route("**/*", lambda r: r.continue_() if "127.0.0.1" in r.request.url else r.abort())
            c.add_init_script(JS % json.dumps({"kk_me": ME, "kk_ultah": ul, "booth_ultah_saya": bo}))
            g = c.new_page(); galat = []; g.on("pageerror", lambda e: galat.append(str(e)))
            g.goto(f"http://127.0.0.1:{port}/kolam/?channel=palsu", wait_until="load"); g.wait_for_selector(".wallet")
            hasil = []
            for i, layar in ((0, "utama"), (6, "akun")):
                g.locator("nav.tabs button").nth(i).click(); g.wait_for_timeout(400)
                hasil.append(" ".join(g.locator("#app").inner_text().split()))
                cek(g.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), f"{nama} {layar}: tidak melebar")
                k = g.locator(".ultah-booth, .tanya-ultah, #ultah-box > .card").first
                if g.locator(".kode-booth").count(): cek(g.evaluate(KONTRAS) >= 4.5, f"{nama} {layar}: kode terbaca {'gelap' if gelap else 'terang'}")
                if GBR and k.count(): k.scroll_into_view_if_needed(); g.screenshot(path=GBR / f"{mesin}-{nama}-{layar}{'-gelap' if gelap else ''}-{lebar}.png")
            cek(not galat, f"{nama}: tanpa galat {galat}"); c.close(); return hasil
        for gelap, lebar in ((False, 390), (True, 390), (False, 280)):
            u, a = buka("menunggu", ISI, booth("menunggu"), gelap, lebar)
            for n, t in (("utama", u), ("akun", a)):
                cek(all(x in t for x in ("K7M2QX", "Strip foto + Teh Uji", "2 Januari", "27.500", "KTP, kartu pelajar, atau KIA", "tidak difoto")) and "31.000" not in t, f"menunggu {n}: isi dari voucher, bukan setelan sekarang")
            u, a = buka("siap", ISI, booth("siap"), gelap, lebar)
            cek(all("K7M2QX" in t and "Ketik kodenya di iPad booth" in t and "KTP" not in t for t in (u, a)), "siap: ketik di iPad, tanpa syarat lagi")
        u, a = buka("tanpa-min", ISI, booth("menunggu", voucher={**booth("menunggu")["voucher"], "min": 0})); cek("Belanja minimal" not in u.split("Masukkan kode")[0] and "Tunjukkan kode ini ke kasir" in u, "minimal 0: tanpa syarat belanja")
        for st, kata in (("dipakai", "sudah dipakai"), ("ditolak", "sudah tidak berlaku")):
            u, a = buka(st, ISI, booth(st)); cek("K7M2QX" not in u + a and kata in a, f"{st}: kode hilang, Akun menjelaskan")
        u, a = buka("tunggu-hari", ISI, booth()); cek("Selamat ulang tahun" not in u and all(x in a for x in ("Struk foto + Es Uji", "Kodenya datang di hari ulang tahunmu", "9 hari", "31.000")), "belum hari-H: janji di Akun")
        u, a = buka("belum-isi", KOSONG, booth(), True); cek(all("Struk foto + Es Uji" in t and "31.000" in t for t in (u, a)), "ajakan mengisi menyebut hadiah baru")
        for nama, bo in (("belum-dipasang", None), ("mati", booth("menunggu", aktif=False))):
            u, a = buka(nama, LAMA, bo); cek("K7M2QX" not in u + a and "Teh Lama gratis" in a, f"{nama}: layar lama")
            u, a = buka(nama + "-kosong", {**KOSONG, "voucher": "Teh Lama gratis"}, bo); cek("Teh Lama gratis menjelang ulang tahunmu" in u, f"{nama}: ajakan lama")
        u, a = buka("jahat", ISI, booth("menunggu", voucher={**booth("menunggu")["voucher"], "hadiah": "<img src=x>", "code": "<b>1"})); cek("<img src=x>" in u and "<b>1" in u, "nama hadiah tampil sebagai teks")
finally: srv.kill()
print("LULUS" if not gagal else f"{len(gagal)} GAGAL"); sys.exit(bool(gagal))
