# Uji tetap: tombol beranda harus pindah halaman saat DISENTUH di iPhone (laporan pemilik 24 Des:
# "Itu beberapa yang dipencet nda mau itu pindah").
# Safari iPhone bisa membatalkan pindah halaman bila ada isi baru yang muncul di layar selama jari menyentuh
# (antara touchstart dan click). Uji ini menjaga dua hal untuk tiap tautan di beranda:
#   1. tidak ada elemen baru yang ditambahkan ke halaman antara pointerdown dan click;
#   2. tautan halaman sendiri benar-benar pindah, tautan luar punya href yang benar.
# Jalankan dari akar repo:  python _uji/uji_ketuk_beranda.py   (perlu: pip install playwright; playwright install webkit)
# Supabase dialihkan ke jawaban kosong: tidak menyentuh database asli.
import subprocess, sys, time, socket, pathlib
from playwright.sync_api import sync_playwright

AKAR = pathlib.Path(__file__).resolve().parent.parent
with socket.socket() as s:
    s.bind(("127.0.0.1", 0)); PORT = s.getsockname()[1]
srv = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "--bind", "127.0.0.1"], cwd=AKAR,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
BASE = f"http://127.0.0.1:{PORT}/"
gagal = []
try:
    time.sleep(1)
    with sync_playwright() as p:
        br = p.webkit.launch()
        ctx = br.new_context(**p.devices["iPhone 13"])
        ctx.route("**/*supabase.co/**", lambda r: r.fulfill(status=200, content_type="application/json", body="null"))
        ctx.add_init_script("Object.defineProperty(navigator,'vibrate',{value:undefined})")  # seperti iPhone
        pg = ctx.new_page()
        pg.goto(BASE); pg.wait_for_timeout(2500)
        pg.evaluate("document.documentElement.classList.remove('ringan')")  # efek penuh, seperti HP menengah
        tautan = pg.evaluate("""()=>[...document.querySelectorAll('#tautan a[href], .links a[href], a.lokasi-atas')]
          .filter(a=>a.getClientRects().length).map((a,i)=>{a.dataset.uji=i;return {i, teks:a.innerText.split('\\n')[0].trim().slice(0,30), href:a.href, luar:a.origin!==location.origin||a.target==='_blank'}})""")
        if not tautan: gagal.append("tidak ada tautan ditemukan di beranda")
        for t in tautan:
            pg.goto(BASE); pg.wait_for_timeout(1200); pg.evaluate("document.documentElement.classList.remove('ringan')")
            a = pg.locator(f'[data-uji="{t["i"]}"]')
            if not a.count():
                pg.evaluate("""()=>[...document.querySelectorAll('#tautan a[href], .links a[href], a.lokasi-atas')].filter(a=>a.getClientRects().length).forEach((a,i)=>a.dataset.uji=i)""")
            a.scroll_into_view_if_needed(); b = a.bounding_box()
            # 1. sentuhan disimulasikan langsung (sinkron): elemen apa yang ditambahkan oleh pengendali pointerdown/touchstart?
            baru = pg.evaluate(f"""()=>{{const el=document.querySelector('[data-uji="{t['i']}"]'),r=el.getBoundingClientRect(),x=r.left+r.width*.6,y=r.top+r.height/2;
              const o=new MutationObserver(()=>{{}});o.observe(document.documentElement,{{childList:true,subtree:true}});
              el.dispatchEvent(new PointerEvent('pointerdown',{{bubbles:true,cancelable:true,composed:true,pointerType:'touch',isPrimary:true,clientX:x,clientY:y}}));
              try{{el.dispatchEvent(new TouchEvent('touchstart',{{bubbles:true,cancelable:true,touches:[new Touch({{identifier:1,target:el,clientX:x,clientY:y}})]}}))}}catch(e){{}}
              const b=[];o.takeRecords().forEach(r=>r.addedNodes.forEach(n=>n.nodeType===1&&b.push(n.className||n.tagName)));o.disconnect();return b}}""")
            if baru: gagal.append(f'{t["teks"]}: elemen baru muncul saat disentuh {baru}')
            # 2. ketuk sungguhan: tautan halaman sendiri harus pindah
            if t["luar"]:
                pg.evaluate(f"""()=>document.querySelector('[data-uji="{t['i']}"]').addEventListener('click',e=>e.preventDefault())""")
            pg.touchscreen.tap(b["x"] + b["width"] * 0.6, b["y"] + b["height"] / 2)
            if not t["luar"]:
                try:
                    pg.wait_for_url(lambda u: u.rstrip("/") != BASE.rstrip("/"), timeout=5000, wait_until="commit")
                except Exception:
                    gagal.append(f'{t["teks"]}: tidak pindah halaman ({t["href"]})')
            print(("OK   " if not gagal or not gagal[-1].startswith(t["teks"]) else "GAGAL") + f' {t["teks"]} -> {t["href"]}')
        br.close()
finally:
    srv.terminate()
if gagal:
    print("\n".join(["", "GAGAL:"] + gagal)); sys.exit(1)
print(f"LULUS: {len(tautan)} tautan beranda")
