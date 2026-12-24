"""Sistem huruf A: huruf dari situs sendiri, satu huruf isi, tak ada sisa Google Fonts, tak melebar.
Pakai: python _uji/uji_huruf.py [folder gambar]. Supabase diputus."""
import atexit, pathlib, re, socket, subprocess, sys, time
from playwright.sync_api import sync_playwright
AKAR = pathlib.Path(__file__).parent.parent; GB = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
with socket.socket() as s: s.bind(("127.0.0.1", 0)); PORT = s.getsockname()[1]
srv = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "--bind", "127.0.0.1", "--directory", str(AKAR)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
atexit.register(srv.kill); time.sleep(1.5)
H = sorted(p.relative_to(AKAR).as_posix() for p in [AKAR/"index.html", AKAR/"404.html", *AKAR.glob("menu/index.html"), *AKAR.glob("privasi/index.html"), *AKAR.glob("nota/index.html"), *AKAR.glob("booth/m/index.html"), *AKAR.glob("booth/bayar/index.html"), *AKAR.glob("kolam/**/*.html")] if "assets/huruf/huruf.css" in p.read_text(encoding="utf-8"))
JS = """()=>{const F=new Set();for(const e of document.querySelectorAll('body *')){if(!e.getClientRects().length||e.closest('svg')||![...e.childNodes].some(n=>n.nodeType==3&&n.textContent.trim()))continue;F.add(getComputedStyle(e).fontFamily.split(',')[0].replace(/"/g,''))}
const h=document.querySelector('h1');return{huruf:[...F],h1:h&&getComputedStyle(h).fontFamily.split(',')[0].replace(/"/g,''),muat:[...document.fonts].filter(f=>f.status=='loaded').map(f=>f.family.replace(/"/g,'')),gagal:[...document.fonts].filter(f=>f.status=='error'&&!f.family.includes('Cadangan')).map(f=>f.family),lebih:document.documentElement.scrollWidth-innerWidth}}"""
BOLEH = {"Oswald", "Atkinson Hyperlegible Next", "Cinzel", "Kaushan Script", "Caveat", "Shippori Mincho", "Noto Serif CJK SC"}  # dua terakhir: hanya stempel 茶
g_ = 0
with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge")
    for w, h in ((320, 640), (393, 852)):
        c = b.new_context(viewport={"width": w, "height": h}, reduced_motion="reduce"); c.route("**/*supabase.co/**", lambda r: r.abort())
        for u in H:
            q = c.new_page(); luar = []; q.on("request", lambda r: luar.append(r.url) if re.search("googleapis|gstatic", r.url) else None)
            q.goto(f"http://127.0.0.1:{PORT}/{u}", wait_until="load", timeout=20000); q.wait_for_timeout(700); r = q.evaluate(JS)
            asing = set(r["huruf"]) - BOLEH; ok = not (asing or luar or r["gagal"] or r["lebih"] > 0 or r["h1"] == "Cinzel") and "Atkinson Hyperlegible Next" in r["muat"]
            g_ += not ok; print("LULUS" if ok else "GAGAL", w, u, "" if ok else (asing, luar[:1], r))
            if GB and w == 393: q.screenshot(path=str(GB/(u.replace("/", "_")+".png")))
            q.close()
        c.close()
    b.close()
print(len(H), "halaman, gagal:", g_); sys.exit(1 if g_ else 0)
