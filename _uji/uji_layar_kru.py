"""Layar kru booth (30 Des 2026): Masuk Kru dan Meja Cetak punya gambar, tombol utama tetap di layar pertama, tulisan kepala terbaca, cubit-perbesar hanya di layar kru. Database tiruan. POTRET=folder menyimpan gambar."""
import asyncio, pathlib
s = (pathlib.Path(__file__).resolve().parent / "uji_sakelar_booth.py").read_text(encoding="utf-8"); exec(s[:s.index("async def pemilik")])  # server, database tiruan, dan buka() yang sama
TANPA_SESI = SB.replace("getSession:async()=>({data:{session:{access_token:'x',user:{id:'11111111-1111-4111-8111-111111111111'}}}})", "getSession:async()=>({data:{session:null}})"); assert TANPA_SESI != SB
DATA = "{jaga:true,cabang_nama:'Karavan',printer:[{no:1,saya:true}],daftar:%s,hari_ini:[]}"
ANTRE = "[{id:'a',nomor:'A-12',status:'menunggu',lembar:1,dibuat:new Date().toISOString(),printer:1}]"
async def layar(b, jalan, sb=None, w=390, h=844, gelap=False, siap=None):
    global SB; asli = SB; SB = sb or asli
    try: p = await buka(b, jalan, w=w, h=h, gelap=gelap)
    finally: SB = asli
    await p.locator(siap).first.wait_for(); await p.wait_for_timeout(500); return p
gambar = "s=>{const g=document.querySelector(s);return !!g&&g.complete&&g.naturalWidth>0&&g.getBoundingClientRect().height>=70}"
async def rapi(p, nama, tombol=None):
    cek(await p.evaluate("document.documentElement.scrollWidth<=innerWidth"), nama + ": tidak melebar")
    if tombol: k = await p.locator(tombol).first.bounding_box(); cek(k["y"] + k["height"] <= p.viewport_size["height"], f"{nama}: tombol utama di layar pertama ({k['y'] + k['height']:.0f} dari {p.viewport_size['height']})")
    cek(not p.galat, f"{nama}: tanpa galat {p.galat}")
    if POTRET: await p.screenshot(path=f"{POTRET}/{nama}.png", full_page=True)
def meja(daftar): return SB.replace("const J={", "const J={booth_antre_meja:" + DATA % daftar + ",")
KECIL = "s=>[...document.querySelectorAll(s)].filter(e=>e.offsetParent&&parseFloat(getComputedStyle(e).fontSize)<14).map(e=>e.className+' '+getComputedStyle(e).fontSize)"
async def utama():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(channel=KANAL, args=["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"])
        for w, h in ((320, 568), (390, 844), (820, 1180), (1180, 820)):
            p = await layar(b, "/booth/", TANPA_SESI, w, h, siap="#fb"); n = f"masuk-kru-{w}"; cek(await p.evaluate(gambar, ".panel-staf .kru-gambar"), n + ": bergambar"); await rapi(p, n, None if h < 700 else "#fb")
            cek(not await p.evaluate(KECIL, ".merek small"), n + ": nama di kepala minimal 14 px"); cek("user-scalable=no" not in await p.get_attribute("meta[name=viewport]", "content"), n + ": bisa dicubit-perbesar"); await p.close()
        for w, h, g in ((320, 568, False), (390, 844, False), (390, 844, True), (1180, 820, False)):
            t = f"{w}{'-gelap' if g else ''}"
            p = await layar(b, "/booth/meja/", TANPA_SESI, w, h, g, "#fb"); cek(await p.evaluate(gambar, ".meja-gambar"), f"meja-masuk-{t}: bergambar"); await rapi(p, f"meja-masuk-{t}", None if h < 700 else "#fb"); await p.close()
            p = await layar(b, "/booth/meja/", meja("[]"), w, h, g, ".kini"); await p.evaluate("BoothCetak.didukung=()=>true;MEJA.jeda=!1;0"); await p.locator("#sambung").wait_for(timeout=9000) if await p.locator("#sambung").count() else None
            cek(await p.evaluate(gambar, ".kini .meja-gambar"), f"meja-sambung-{t}: bergambar"); await rapi(p, f"meja-sambung-{t}"); await p.close()
            p = await layar(b, "/booth/meja/", meja("[]"), w, h, g, ".kini"); await p.evaluate("BoothCetak.tersambung=()=>true;0"); await p.locator("#jeda").wait_for(timeout=9000); await p.wait_for_timeout(400); cek(await p.evaluate(gambar, ".kini .meja-gambar"), f"meja-siap-{t}: bergambar"); cek(await p.locator(".ganti-kertas li").count() == 3, f"meja-siap-{t}: tiga langkah ganti kertas"); await rapi(p, f"meja-siap-{t}", "#jeda"); await p.close()
        p = await layar(b, "/booth/meja/", meja(ANTRE), siap=".kini"); await p.evaluate("MEJA.jeda=true;BoothCetak.tersambung=()=>true;0"); await p.locator("#jeda").wait_for(timeout=9000); cek(await p.locator(".kini .nomor").inner_text() == "A-12" and await p.locator(".kini .meja-gambar").count() == 0, "ada antrean: nomor besar, tanpa gambar"); await rapi(p, "meja-antre", "#jeda"); await p.close()
        # Layar tamu: cubit-perbesar tetap mati, supaya tamu berikutnya tidak mendapat layar yang masih membesar.
        for w, h in ((390, 844), (820, 1180)):
            p = await layar(b, "/booth/", w=w, h=h, siap="#mulai"); cek("user-scalable=no" in await p.get_attribute("meta[name=viewport]", "content"), f"tamu-{w}: ukuran layar terkunci"); await p.get_by_role("button", name="Sentuh untuk mulai").click(); await p.locator(".jejak").first.wait_for(); await p.wait_for_timeout(400)
            cek(not await p.evaluate(KECIL, ".merek small,.jejak li,.jejak .titik"), f"tamu-{w}: tulisan kepala minimal 14 px {await p.evaluate(KECIL, '.merek small,.jejak li,.jejak .titik')}"); await rapi(p, f"tamu-kepala-{w}"); await p.close()
        await b.close()
    print("SEMUA LOLOS" if not gagal else f"{len(gagal)} GAGAL"); raise SystemExit(1 if gagal else 0)
asyncio.run(utama())
