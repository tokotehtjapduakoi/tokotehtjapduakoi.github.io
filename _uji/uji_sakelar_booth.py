"""Sakelar pemilik booth (29 Des 2026): dari layar Pemilik Booth sampai iPad dan halaman foto tamu. Database tiruan, tidak ada yang keluar.
POTRET=folder menyimpan gambar layar."""
import asyncio, functools, http.server, json, os, pathlib, sys, tempfile, threading
from playwright.async_api import async_playwright
AKAR = pathlib.Path(__file__).resolve().parent.parent; KANAL = os.environ.get("KANAL", "msedge"); POTRET = os.environ.get("POTRET"); gagal = []; HALAMAN = []
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer.request_queue_size = 128  # antrean bawaan 5 menolak gambar bingkai yang diminta serentak
sv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(H, directory=str(AKAR))); threading.Thread(target=sv.serve_forever, daemon=True).start(); O = f"http://127.0.0.1:{sv.server_port}"
def cek(ok, t):
    print("ok   " if ok else "GAGAL", t, flush=True)
    if not ok: gagal.append(t)
SETELAN = dict(retention_days=7, idle_seconds=90, motion_enabled=True, gif_enabled=True, auto_bright=True, mirror=True, maintenance=False, maintenance_note="", max_sessions_10min=20, card_rates={}, pay_enabled=False, pay_points=True, pay_qris=True, price_points=10, price_rupiah=10000, proof_days=30, print={}, saklar={})
SB = """(()=>{const D=JSON.parse(%s);window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:{access_token:'x',user:{id:'11111111-1111-4111-8111-111111111111'}}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:async()=>({}),mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:'aal2',nextLevel:'aal2'}}),listFactors:async()=>({data:{totp:[{id:'f',status:'verified'}],all:[]}})}},
functions:{invoke:async(n,o)=>{(window.EMAIL=window.EMAIL||[]).push(n);return{data:{ok:true}}}},
storage:{from:()=>({upload:async()=>({error:null}),createSignedUrl:async()=>({data:{signedUrl:'https://uji.invalid/a?token=eyJ.a.b'},error:null})})},
rpc:async(f,a)=>{(window.RPC=window.RPC||[]).push([f,a]);if(f==='booth_settings_save'){if(window.TOLAK)return{data:null,error:{message:'Failed to fetch'}};const p=a.p;for(const k in p)D.st[k]=k==='saklar'?{...D.st.saklar,...p.saklar}:p[k];return{data:structuredClone(D.st),error:null}}
if(f==='booth_antre_kirim')return{data:null,error:{message:'Antrean cetak sedang dimatikan pemilik'}};const J={booth_me:D.st.peran||'pemilik',kk_peran_saya:'pemilik',booth_admin_overview:{settings:structuredClone(D.st),totals:{sessions:0},memories:{active:0,views:0},storage_bytes:0,daily:[],by_theme:[],by_layout:[]},booth_admin_produk:D.st.produk||[],booth_ticket_check:D.st.tiket||null,booth_kiosk_qris:{id:'t1',code:'AB12CD',amount:10000*((a&&a.p_cetak)||1),name:'x'},booth_kiosk_qris_status:{status:'dipakai'},booth_cetak_gratis:{ulang:3,gagal:4,kartu:2,terpakai:1},booth_admin_tickets:{summary:{},tickets:[],daftar:[],items:[]},booth_kiosk:{device:'approved',settings:D.st,produk:D.st.produk||[],themes:[{id:'koi-klasik',name:'Koi Klasik',config:{}}]},booth_session_start:'22222222-2222-4222-8222-222222222222',booth_finish:{token:a&&a.p&&a.p.token,expires_at:new Date(Date.now()+6e8).toISOString()},booth_memory:D.memori};return{data:f in J?J[f]:null,error:null}}})}})()"""
CFG = "window.BOOTH_CONFIG=window.KOLAM_CONFIG={supabaseUrl:'https://uji.invalid',supabaseKey:'uji',memoriUrl:'https://uji.invalid/m/',kertasMm:80}"
async def buka(b, jalan, saklar=None, memori=None, w=390, h=844, gelap=False, **lain):
    c = await b.new_context(viewport={"width": w, "height": h}, permissions=["camera"], service_workers="block", reduced_motion="reduce", color_scheme="dark" if gelap else "light")
    isi = json.dumps(json.dumps({"st": {**SETELAN, **lain, "saklar": saklar or {}}, "memori": memori}))
    async def rute(r):
        u = r.request.url
        if not u.startswith(O): return await r.abort()
        if "/config.js" in u: return await r.fulfill(body=CFG, content_type="application/javascript")
        if "/supabase-" in u: return await r.fulfill(body=SB.replace("%s", isi), content_type="application/javascript")
        await r.continue_()
    await c.route("**/*", rute); p = await c.new_page(); p.set_default_timeout(20000); HALAMAN.append(p); p.galat = []; p.catatan = []; p.on("console", lambda m: p.catatan.append(m.text[:300]) if m.type == "error" and "ERR_FAILED" not in m.text else None); p.on("pageerror", lambda e: p.galat.append(str(e)[:200])); await p.goto(O + jalan, wait_until="domcontentloaded", timeout=40000); return p
simpanan = "RPC.filter(x=>x[0]==='booth_settings_save').map(x=>x[1].p)"
PRODUK = [dict(id=1, name="Struk Hidup 80 mm", price=12000, active=True, layouts=["receipt", "hidup", "mm80"]), dict(id=2, name="Strip", price=18000, active=True, layouts=["strip2", "strip3", "strip4"]), dict(id=3, name="Foto 4R", price=28000, active=True, layouts=["single"])]
async def pemilik(b):
    p = await buka(b, "/booth/pemilik/"); await p.locator("[data-tab=sakelar]").click(); s = lambda n: p.locator(f'[data-sakelar="{n}"]'); await s("email").wait_for()
    cek(await s("email").get_attribute("aria-checked") == "true", "bawaan: email menyala")
    if POTRET: await p.screenshot(path=f"{POTRET}/sakelar-terang.png")
    await s("email").click(); await p.locator('[data-sakelar="email"][aria-checked="false"]').wait_for(); cek((await p.evaluate(simpanan))[-1] == {"saklar": {"email": False}}, "satu ketukan mematikan email dan langsung tersimpan")
    tanya = []; jawab = [False]
    async def dialog(d): tanya.append(d.message); await (d.accept() if jawab[0] else d.dismiss())
    p.on("dialog", dialog); n = len(await p.evaluate(simpanan)); await s("foto").click(); await p.wait_for_timeout(200)
    cek(len(tanya) == 1 and len(await p.evaluate(simpanan)) == n and await s("foto").get_attribute("aria-checked") == "true", f"tutup semua foto bertanya dulu; batal = tidak berubah {tanya}")
    jawab[0] = True; await s("foto").click(); await p.locator('[data-sakelar="foto"][aria-checked="false"]').wait_for(); cek((await p.evaluate(simpanan))[-1] == {"saklar": {"foto": False}}, "setuju: semua foto ditutup")
    await s("gif_enabled").click(); await p.locator('[data-sakelar="gif_enabled"][aria-checked="false"]').wait_for(); cek((await p.evaluate(simpanan))[-1] == {"gif_enabled": False}, "sakelar lama (GIF) memakai tempat simpan yang sama")
    cek(await p.locator("[data-konsep]").count() == 25, "25 konsep bingkai terdaftar"); await p.locator('[data-konsep="mus"]').click(); await p.locator('[data-konsep="mus"][aria-checked="false"]').wait_for(); cek((await p.evaluate(simpanan))[-1] == {"saklar": {"bingkai": ["mus"]}}, "satu bingkai mati")
    await p.evaluate("window.TOLAK=1"); await s("tv").click(); await p.wait_for_timeout(500); cek(await s("tv").get_attribute("aria-checked") == "true" and await s("tv").is_enabled(), "sinyal putus: sakelar tetap di posisi aslinya dan bisa dicoba lagi"); await p.evaluate("window.TOLAK=0")
    if POTRET: await p.wait_for_timeout(4500); await p.evaluate("scrollTo(0,0)"); await p.screenshot(path=f"{POTRET}/sakelar-atas.png"); await p.locator(".kisi-konsep").evaluate("e=>scrollTo(0,e.getBoundingClientRect().top+scrollY-190)"); await p.wait_for_timeout(1200); await p.screenshot(path=f"{POTRET}/sakelar-bingkai.png")
    await p.locator("#nyala-semua").click(); await p.locator('[data-sakelar="foto"][aria-checked="true"]').wait_for(); akhir = (await p.evaluate(simpanan))[-1]
    cek(akhir["saklar"] == {"email": True, "foto": True, "bingkai": []} and akhir["gif_enabled"] is True and await p.locator("#nyala-semua").count() == 0, f"Nyalakan semua lagi: hanya yang mati {akhir}")
    await s("timer").wait_for(); k = p.locator('[data-angka="detik_bingkai"]'); cek((await k.locator("b").inner_text()).strip() == "2:00", "waktu memilih bingkai bawaan 2:00"); await k.locator("[data-tambah]").click(); await p.wait_for_function("RPC.at(-1)[1].p.saklar&&RPC.at(-1)[1].p.saklar.detik_bingkai"); cek((await p.evaluate(simpanan))[-1] == {"saklar": {"detik_bingkai": 150}} and (await k.locator("b").inner_text()).strip() == "2:30", "tambah: 2:30 dan langsung tersimpan")
    cek((await p.locator('[data-angka="kartu_hari"] b').inner_text()).strip() == "7 hari", "kartu cetak: berlaku 7 hari, bisa diubah"); cek("3 cetak ulang, 4 gagal cetak, 2 kartu dibuat, 1 terpakai" in await p.locator("#gratis").inner_text(), "jumlah cetak gratis terlihat")
    await s("timer").click(); await p.locator('[data-sakelar="timer"][aria-checked="false"]').wait_for(); cek(await k.count() == 0, "timer mati: angkanya ikut disembunyikan")
    if POTRET: await p.locator("[data-sakelar=timer]").evaluate("e=>scrollTo(0,e.getBoundingClientRect().top+scrollY-150)"); await s("timer").click(); await k.wait_for(); await p.wait_for_timeout(2500); await p.screenshot(path=f"{POTRET}/sakelar-alur.png")
    cek(not p.galat, f"pemilik: tanpa galat {p.galat}")
async def tautan(b): # dibuka dari Admin > Semua sakelar
    p = await buka(b, "/booth/pemilik/#sakelar"); await p.locator('[data-sakelar="email"]').wait_for(); await p.locator("#gratis").wait_for(); cek(await p.locator("[data-konsep]").count() == 25 and not p.galat, f"#sakelar membuka Sakelar beserta isinya {p.galat}")
    for hash, lain in (("#entah", {}), ("#constructor", {}), ("#sakelar", {"peran": "admin"})):
        p = await buka(b, "/booth/pemilik/" + hash, **lain); await p.get_by_role("heading", name="Ringkasan").first.wait_for(); await p.wait_for_timeout(300); cek(await p.locator("[data-sakelar]").count() == 0 and not p.galat, f"{hash} {lain}: tetap Ringkasan {p.galat}")
async def terakhir(b):
    p = await buka(b, "/booth/pemilik/", {"bingkai": []}); await p.locator("[data-tab=sakelar]").click(); ids = await p.locator("[data-konsep]").evaluate_all("a=>a.map(x=>x.dataset.konsep)")
    await p.context.close(); p = await buka(b, "/booth/pemilik/", {"bingkai": [i for i in ids if i not in ("cat", "mah")]}, gelap=True, w=320); await p.locator("[data-tab=sakelar]").click(); await p.locator('[data-konsep="cat"]').click(); await p.locator('[data-konsep="cat"][aria-checked="false"]').wait_for(); n = len(await p.evaluate(simpanan)); await p.locator('[data-konsep="mah"]').click(); await p.wait_for_timeout(300)
    cek(len(await p.evaluate(simpanan)) == n and await p.locator('[data-konsep="mah"]').get_attribute("aria-checked") == "true", "bingkai terakhir tidak bisa dimatikan"); cek(await p.evaluate("document.documentElement.scrollWidth<=innerWidth"), "320 px: tidak melebar")
    if POTRET: await p.wait_for_timeout(1500); await p.screenshot(path=f"{POTRET}/sakelar-gelap.png")
    p = await buka(b, "/booth/pemilik/", produk=[PRODUK[0], {**PRODUK[1], "active": False}, PRODUK[2]]); await p.locator("[data-tab=tiket]").click(); await p.locator("[name=v-jenis][value=struk]").wait_for(); cek([await p.locator(f"[name=v-jenis][value='{k}']").is_disabled() for k in ("struk", "strip", "4r")] == [False, True, False], "voucher baru: strip yang tidak dijual tidak bisa dicentang")
async def ipad(b, mati):
    s = {k: False for k in ("email", "lensa", "tulisan", "flash", "inggris", "stiker", "filter", "lebih", "timer")} | {"bingkai": ["mus", "kar"]} if mati else {}
    s = s or {k: False for k in ("stiker", "filter", "lebih")}; p = await buka(b, "/booth/", s, w=820, h=1180, motion_enabled=False, gif_enabled=False); await p.get_by_role("button", name="Sentuh untuk mulai").wait_for(); bahasa = await p.locator("[data-lang]").count()
    await p.get_by_role("button", name="Sentuh untuk mulai").click(); await p.locator("#ok").check(); await p.get_by_role("button", name="Lanjut").click(); await p.locator("[data-arah=v]").click(); await p.locator("[data-jepret='1']").click(); await p.locator("[data-struk-pilih]").first.wait_for()
    ids = await p.locator("[data-struk-pilih]").evaluate_all("a=>a.map(x=>x.dataset.strukPilih)"); await p.locator("[data-struk-pilih]").first.click(); await p.get_by_role("button", name="Pakai yang ini").click(); await p.get_by_role("button", name="Ambil foto").wait_for()
    flash = await p.locator("#flash").is_visible(); lensa = await p.locator("[data-lensa]").count(); await p.get_by_role("button", name="Ambil foto").click(); await p.locator("[data-puas=ya]").click(); await p.locator("#simpan").wait_for(); tulis = await p.locator("#teks").count(); lensa += await p.locator("[data-lensa]").count()
    await p.locator("#simpan").click(); await p.locator("#selesai").wait_for(timeout=40000); email = await p.locator("#ke-email").count(); hasil = (bahasa, len(ids), any(i[:3] in ("mus", "kar") for i in ids), flash, lensa > 0, tulis, email)
    cek(hasil == ((0, 23, False, False, False, 0, 0) if mati else (2, 25, True, True, True, 1, 1)), f"iPad {'semua fitur mati' if mati else 'bawaan'}: bahasa, bingkai, bingkai mati terlihat, flash, lensa, tulisan, email = {hasil}"); cek(not p.galat, f"iPad: tanpa galat {p.galat}")
async def tamu(b):
    T = "/booth/m/#" + "ab" * 16; p = await buka(b, T, memori={"status": "tutup"}); await p.get_by_text("ditutup sebentar").wait_for(); t = await p.locator("#app").inner_text(); cek("ditarik" not in t, "halaman foto tamu: pesan ditutup sebentar, bukan ditarik toko")
    if POTRET: await p.screenshot(path=f"{POTRET}/tamu-tutup.png")
    ok = dict(status="ok", photo_path="a/photo.jpg", photo_sig="x" * 20, motion_path=None, motion_sig=None, mirror=False, theme_name="Museum Koi", layout="receipt", created_at="2026-12-29T01:00:00Z", expires_at="2099-01-01T00:00:00Z", photo_expired=False, motion_expires_at=None, card=None)
    ada = []
    for e in ({}, {"email": True}, {"email": False}): q = await buka(b, T, memori={**ok, **e}); await q.locator("h1").first.wait_for(); await q.wait_for_timeout(600); ada.append(await q.locator("form#ke-email").count())
    cek(ada == [1, 1, 0], f"kotak email di HP tamu: database lama, menyala, mati = {ada}")
async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(channel=KANAL, args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"])
        for kelompok in ((lambda: pemilik(b), lambda: ipad(b, True)), (lambda: tautan(b),), (lambda: tamu(b), lambda: terakhir(b), lambda: ipad(b, False))): # bergiliran: laptop yang sibuk pernah membuat lima halaman sekaligus kehabisan waktu
            for r in await asyncio.gather(*(k() for k in kelompok), return_exceptions=True):
                if r:
                    cek(False, str(r)[:300])
                    for p in HALAMAN[-3:]:
                        try: print("  layar:", p.url[-20:], (await p.locator("body").inner_text())[:160].replace("\n", " "), p.galat, p.catatan[:4])
                        except Exception: pass
        await b.close()
asyncio.run(main()); print("SEMUA LULUS" if not gagal else f"{len(gagal)} GAGAL"); sys.exit(1 if gagal else 0)
