"""Terang otomatis di iPadBooth: satu sesi penuh dengan kamera palsu malam, pekat, dan siang. Supabase ditiru.
Jalankan: python uji_terang_booth.py   (POTRET=folder untuk menyimpan gambar)"""
import asyncio, functools, http.server, os, pathlib, sys, tempfile, threading
from playwright.async_api import async_playwright
AKAR = pathlib.Path(__file__).resolve().parent.parent; POTRET = os.environ.get("POTRET"); gagal = []
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer.request_queue_size = 256
http.server.ThreadingHTTPServer.request_queue_size = 128  # antrean bawaan 5 menolak gambar bingkai yang diminta serentak
sv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(H, directory=str(AKAR))); threading.Thread(target=sv.serve_forever, daemon=True).start(); O = f"http://127.0.0.1:{sv.server_port}"
def cek(ok, t):
    print("ok   " if ok else "GAGAL", t)
    if not ok: gagal.append(t)
def kamera(f, orang, latar):
    """Video palsu 640x480: 'orang' (terang) di tengah, latar di sekelilingnya."""
    W, T = 640, 480; Y = bytearray()
    for y in range(T): Y += bytes([latar]) * 200 + bytes([orang if y > 110 else latar]) * 240 + bytes([latar]) * 200
    b = bytes(Y) + bytes([120]) * (W * T // 4) + bytes([138]) * (W * T // 4)
    with open(f, "wb") as o:
        o.write(b"YUV4MPEG2 W640 H480 F10:1 Ip A1:1 C420jpeg\n")
        for _ in range(10): o.write(b"FRAME\n" + b)
SB = """window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:{access_token:'x',user:{id:'11111111-1111-4111-8111-111111111111'}}}}),signOut:async()=>({})},
storage:{from:()=>({upload:async(n,f)=>{(window.UNGGAH=window.UNGGAH||{})[n.split('/').pop()]=f;return{error:null}},createSignedUrl:async()=>({data:{signedUrl:'https://uji.invalid/a?token=eyJ.a.b'},error:null})})},
rpc:async(f,a)=>{const D={booth_kiosk:{device:'approved',settings:{saklar:{timer:false,lebih:false,stiker:false,filter:false},retention_days:7,idle_seconds:90,motion_enabled:false,gif_enabled:false,mirror:true,maintenance:false,pay_enabled:false,print:{}%s},produk:[],themes:[{id:'koi-klasik',name:'Koi Klasik',config:{}}]},booth_session_start:'22222222-2222-4222-8222-222222222222',booth_finish:{token:a&&a.p&&a.p.token,expires_at:new Date(Date.now()+6e8).toISOString()}};return{data:f in D?D[f]:null,error:null}}})}"""
CFG = "window.BOOTH_CONFIG={supabaseUrl:'https://uji.invalid',supabaseKey:'uji',memoriUrl:'https://uji.invalid/m/',kertasMm:80}"
TENGAH = "c=>{const k=document.createElement('canvas');k.width=k.height=9;const x=k.getContext('2d');x.drawImage(c,c.width*.45,c.height*.5,c.width*.1,c.height*.1,0,0,9,9);const d=x.getImageData(4,4,1,1).data;return Math.round(d[0]*.299+d[1]*.587+d[2]*.114)}"
async def halaman(b, setelan=""):
    c = await b.new_context(viewport={"width": 820, "height": 1180}, permissions=["camera"], service_workers="block", reduced_motion="reduce")
    async def rute(r):
        u = r.request.url
        if not u.startswith(O): return await r.abort()
        if "/booth/config.js" in u: return await r.fulfill(body=CFG, content_type="application/javascript")
        if "/supabase-" in u: return await r.fulfill(body=SB % setelan, content_type="application/javascript")
        await r.continue_()
    await c.route("**/*", rute); p = await c.new_page(); p.set_default_timeout(25000); p.galat = []; p.catatan = []; p.on("console", lambda m: p.catatan.append(m.text[:160]) if m.type in ("error", "warning") else None); p.on("pageerror", lambda e: p.galat.append(str(e)[:200])); await p.goto(O + "/booth/")
    try: await p.locator("#logo-staf").wait_for()
    except Exception: raise RuntimeError("layar depan tidak muncul: " + (await p.locator("body").inner_text())[:200] + str(p.galat + p.catatan)[:900])
    return p
async def tunggu(p, syarat):  # CSP halaman melarang wait_for_function
    for _ in range(120):
        if await p.evaluate(syarat): return
        await asyncio.sleep(.25)
    raise TimeoutError(syarat)
async def sesi(b, nama, setelan="", ketuk=0):
    p = await halaman(b, setelan); await p.get_by_role("button", name="Sentuh untuk mulai").click(); await p.locator("#ok").check(); await p.get_by_role("button", name="Lanjut").click()
    await p.locator("[data-arah=v]").click(); await p.locator("[data-jepret='1']").click(); await p.locator("[data-struk-pilih]").first.click(); await p.get_by_role("button", name="Pakai yang ini").click()
    await p.get_by_role("button", name="Ambil foto").click(); await p.locator(".puas").wait_for()
    sakelar = p.locator(".puas #terang"); ada = await sakelar.count()
    for _ in range(ketuk): await sakelar.click()
    asli = await p.evaluate(f"({TENGAH})(BoothApp.S.shots[0])"); layar = await p.evaluate(f"({TENGAH})(document.getElementById('beku'))"); kata = await p.locator(".puas").inner_text()
    if POTRET: await p.screenshot(path=f"{POTRET}/sesi-{nama}.png")
    await p.get_by_role("button", name="Udah puas").click(); await p.locator("#simpan").click(); await tunggu(p, "!!(window.UNGGAH&&UNGGAH['photo.jpg'])")
    foto = await p.evaluate("""async()=>{const im=await createImageBitmap(UNGGAH['photo.jpg']),q=StrukBingkai.tata(BoothApp.S.struk,BoothApp.S.arah,BoothApp.S.strukMm).slots[0],L=StrukBingkai.tata(BoothApp.S.struk,BoothApp.S.arah,BoothApp.S.strukMm),s=im.width/L.w,k=document.createElement('canvas');k.width=k.height=9;const x=k.getContext('2d');
      x.drawImage(im,(q.x+q.w*.45)*s,(q.y+q.h*.5)*s,q.w*.1*s,q.h*.1*s,0,0,9,9);const d=x.getImageData(4,4,1,1).data;return Math.round(d[0]*.299+d[1]*.587+d[2]*.114)}""")
    print(f"     {nama}: kamera {asli}, layar {layar}, unduhan {foto}"); cek(not p.galat, f"{nama}: tanpa galat {p.galat}"); await p.context.close(); return asli, layar, foto, kata, ada
async def kru(b, nama, setelan=""):
    p = await halaman(b, setelan); await p.locator('#logo-staf').wait_for(); await p.evaluate("document.getElementById('logo-staf').dispatchEvent(new PointerEvent('pointerdown'))"); await p.locator("#cek-cahaya").click(); await p.locator("#cahaya-hasil canvas").nth(1).wait_for()
    t = await p.locator("#kamera-ket").inner_text(); ab = await p.evaluate(f"[...document.querySelectorAll('#cahaya-hasil canvas')].map({TENGAH})")
    if POTRET: await p.screenshot(path=f"{POTRET}/kru-{nama}.png")
    cek(not p.galat, f"kru {nama}: tanpa galat {p.galat}"); await p.context.close(); return t, ab
GELAP = "Terlalu gelap"
async def main():
    with tempfile.TemporaryDirectory() as td:
        async with async_playwright() as pw:
            async def jalan(nama, orang, latar):
                f = f"{td}/{nama}.y4m"; kamera(f, orang, latar)
                b = await pw.chromium.launch(channel=os.environ.get("KANAL", "msedge"), args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", f"--use-file-for-fake-video-capture={f}"])
                try:
                    if nama == "malam":
                        (a, l, u, k, ada), (a0, l0, u0, _, ada0), (a1, l1, u1, _, _), (_, l2, _, _, _), (t, ab) = await asyncio.gather(sesi(b, "malam"), sesi(b, "malam-mati", ",auto_bright:false"), sesi(b, "malam-tamu-mati", "", 1), sesi(b, "malam-dua-ketuk", "", 2), kru(b, "malam"))
                        cek(l > a * 1.6 and abs(u - l) < 14, "malam: layar dan unduhan sama-sama diterangkan"); cek(GELAP not in k, "malam: masih bisa ditolong, tidak ada peringatan")
                        cek(abs(l0 - a0) < 5 and abs(u0 - a0) < 8, "dimatikan pemilik: foto asli"); cek(ada == 1 and ada0 == 0, "sakelar tamu ada saat foto diterangkan, hilang kalau pemilik mematikannya"); cek(abs(l1 - a1) < 5 and abs(u1 - a1) < 8 and l2 > a1 * 1.6, "tamu mematikan: layar dan unduhan foto asli; dinyalakan lagi: terang"); cek("diterangkan otomatis" in t and ab[1] > ab[0] * 1.6, f"kru malam: {t} {ab}")
                    elif nama == "pekat":
                        (_, _, _, k, _), (t, _) = await asyncio.gather(sesi(b, "pekat"), kru(b, "pekat")); cek(GELAP in k, "pekat: tamu dan kru diberi tahu di layar foto"); cek("Terlalu gelap, nyalakan lampu booth" in t, f"kru pekat: {t}")
                    else:
                        (a, l, u, k, ada), (t, ab) = await asyncio.gather(sesi(b, "siang"), kru(b, "siang")); cek(abs(l - a) < 4 and abs(u - a) < 7 and GELAP not in k and not ada, "siang: foto tidak disentuh, sakelar tidak muncul"); cek("cukup" in t and abs(ab[1] - ab[0]) < 3, f"kru siang: {t} {ab}")
                finally: await b.close()
            for r in await asyncio.gather(jalan("malam", 48, 18), jalan("pekat", 19, 16), jalan("siang", 170, 140), return_exceptions=True):
                if isinstance(r, Exception): cek(False, str(r)[:1200])
asyncio.run(main()); print("SEMUA LULUS" if not gagal else f"{len(gagal)} GAGAL"); sys.exit(bool(gagal))
