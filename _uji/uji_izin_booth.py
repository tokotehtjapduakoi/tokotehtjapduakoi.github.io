"""Izin masuk karyawan di iPad booth (31 Des 2026). Database tiruan: IZIN mengatur jawaban pos_masuk, dan selama belum "boleh" fungsi booth menolak seperti server
("Khusus staf"). POTRET=folder menyimpan gambar."""
import asyncio, pathlib, sys
s = (pathlib.Path(__file__).resolve().parent / "uji_sakelar_booth.py").read_text(encoding="utf-8"); exec(s[:s.index("async def pemilik")])
TOLAK = "['booth_kiosk','booth_device_request','booth_session_start','booth_ticket_check','booth_kiosk_qris']"
# status None = fungsi pos_masuk belum ada di database (keadaan sekarang)
TIRUAN = """(()=>{window.RPC=window.RPC||[];window.IZIN={status:%s,alat:%s};const a=supabase.createClient;supabase.createClient=(...x)=>{const c=a(...x),r=c.rpc;c.auth.signOut=async o=>{window.KELUAR=o||{};return{}};
c.auth.signInWithPassword=async()=>({data:{user:{id:'33333333-3333-4333-8333-333333333333',email:'rina@uji.id'}},error:null});if(%s)c.auth.getSession=async()=>({data:{session:null}});
c.rpc=async(f,p)=>{const I=window.IZIN,no=m=>({data:null,error:{message:m}});
if(f==='pos_masuk'){window.RPC.push([f,p]);if(I.status===null)return{data:null,error:{code:'PGRST202',message:'Could not find the function public.pos_masuk in the schema cache'}};if(I.sinyal)return no('Failed to fetch');if(I.galat||I.status==='bukan')return no(I.galat||'Khusus kasir');if(p.p_lagi)I.status='tunggu';
return{data:I.status==='mati'?{status:'boleh',nyala:false}:{status:I.status,nyala:true,nama:'Rina',diminta:'2026-12-31T07:05:00Z',habis:null},error:null}}
if(![null,'boleh','mati'].includes(I.status)&&%s.includes(f)){window.RPC.push([f,p]);return no('Khusus staf')}
if(f==='booth_kiosk_qris_cancel'&&I.status!=='boleh'){window.RPC.push([f,p]);return no('Khusus staf')}if(f==='booth_kiosk_qris_status'&&I.qris)return{data:{status:I.qris,code:'QR2345',layouts:['receipt']},error:null};if(f==='booth_kiosk'&&I.alat!=='approved'){window.RPC.push([f,p]);return{data:{device:I.alat},error:null}}if(f==='booth_device_request')I.alat='pending';return r(f,p)};return c}})();"""
async def halaman(b, status, masuk=False, alat="approved", **lain):
    global SB; asli = SB; j = lambda v: "null" if v is None else repr(v)
    SB = asli + ";" + TIRUAN % (j(status), j(alat), "true" if masuk else "false", TOLAK)
    try: return await buka(b, "/booth/", w=lain.pop("w", 820), h=lain.pop("h", 1180), motion_enabled=False, gif_enabled=False, **lain)
    finally: SB = asli
S = "BoothApp.S"; layar = lambda p, n, **k: p.locator(f"#app[data-layar={n}]").wait_for(state="attached", **k); teks = lambda p: p.locator("#app").text_content()  # bukan inner_text: judulnya dibuat huruf besar oleh CSS
panggil = lambda n: f"RPC.filter(x=>x[0]==='{n}').length"
async def potret(p, n):
    if POTRET: await p.wait_for_timeout(700); await p.screenshot(path=f"{POTRET}/{n}.png")
async def lama(b):
    for st in (None, "mati", "boleh"):
        p = await halaman(b, st); await layar(p, "sambut"); cek(not p.galat, f"pos_masuk {st}: booth terbuka seperti biasa {p.galat}")
async def tunggu(b):
    p = await halaman(b, "tunggu"); await layar(p, "izin"); t = await teks(p); cek("Tunggu pemilik menyetujui" in t and "Rina" in t and "15.05" in t, "menunggu: judul, nama, dan jam minta (WITA)"); await potret(p, "1-tunggu")
    cek(await p.evaluate(panggil("booth_kiosk")) == 0, "belum diizinkan: data booth tidak diminta"); cek("Khusus staf" not in t, "tidak ada pesan galat mentah")
    await p.evaluate("IZIN.status='boleh';0"); await p.locator("#izin-cek").click(); await layar(p, "sambut"); cek(True, "disetujui: booth terbuka tanpa masuk ulang")
    p = await halaman(b, "tunggu"); await layar(p, "izin"); await p.evaluate("IZIN.status='boleh';0"); await layar(p, "sambut", timeout=12000); cek(True, "disetujui: layar terbuka sendiri")
async def keadaan(b):
    for st, kata, tombol in (("ditolak", "Belum boleh dipakai", "#izin-lagi"), ("dikeluarkan", "dikeluarkan pemilik", "#izin-lagi"), ("pulang", "sudah absen pulang", "#izin-ganti"), ("tutup", "Toko sudah tutup", "#izin-lagi"), ("habis", "Izin hari ini sudah habis", "#izin-lagi"), ("blokir", "diblokir pemilik", "#izin-cek"), ("entah", "Tunggu pemilik", "#izin-cek")):
        p = await halaman(b, st); await layar(p, "izin"); t = await teks(p); cek(kata in t and await p.locator(tombol).count() == 1 and await p.locator("#izin-ganti").count() == 1, f"{st}: kalimat dan tombolnya cocok"); await potret(p, f"2-{st}")
    p = await halaman(b, "habis"); await layar(p, "izin"); await p.locator("#izin-lagi").click(); await p.get_by_text("Tunggu pemilik menyetujui").wait_for(); cek(await p.evaluate("RPC.filter(x=>x[0]==='pos_masuk').at(-1)[1].p_lagi") is True, "minta lagi mengirim p_lagi")
    p = await halaman(b, "pulang"); await layar(p, "izin"); await p.locator("#izin-ganti").click(); await layar(p, "masuk"); cek(await p.evaluate("KELUAR.scope") == "local", "ganti akun hanya keluar di iPad ini, HP kru tidak ikut keluar")
    p = await halaman(b, "tunggu"); await layar(p, "izin"); await p.evaluate("IZIN.sinyal=true;0"); await p.locator("#izin-cek").click(); await p.get_by_text("Koneksi internet bermasalah").wait_for(); cek(await p.evaluate(f"{S}.screen") == "izin", "sinyal putus: tetap di layar izin dengan pesannya")
async def masuk_baru(b):
    p = await halaman(b, "tunggu", masuk=True, alat="unknown"); await layar(p, "masuk"); await p.locator("#em").fill("rina@uji.id"); await p.locator("#pw").fill("contoh-uji"); await p.locator("#nm").fill("iPad Lampion"); await p.locator("#fb").click(); await layar(p, "izin")
    cek(await p.evaluate("RPC.find(x=>x[0]==='pos_masuk')[1].p_label") == "iPadBooth · iPad Lampion", "pemilik melihat nama alatnya"); cek("Khusus staf" not in await teks(p), "masuk pertama: langsung ke layar izin")
    await p.evaluate("IZIN.status='boleh';0"); await p.locator("#izin-cek").click(); await layar(p, "tunggu"); cek(await p.evaluate("RPC.find(x=>x[0]==='booth_device_request')[1].p_label") == "iPadBooth · iPad Lampion", "sesudah diizinkan: alat baru didaftarkan dengan namanya")
async def bukan_kru(b):
    p = await halaman(b, "tunggu", masuk=True); await layar(p, "masuk"); await p.evaluate("IZIN.galat='Khusus kasir';0"); await p.locator("#em").fill("x@uji.id"); await p.locator("#pw").fill("contoh-uji"); await p.locator("#fb").click(); await p.locator(".err").wait_for(); t = await teks(p); cek("Akun ini bukan akun kru" in t and "Khusus staf" not in t and await p.evaluate(f"{S}.screen") == "masuk", "akun yang bukan karyawan: dijelaskan di layar Masuk kru")
    p = await halaman(b, "bukan"); await layar(p, "masuk"); cek("Akun ini bukan akun kru" in await teks(p), "iPad dibuka dengan akun yang sudah bukan karyawan: ke layar Masuk kru, bukan layar galat")
async def meja(b):
    global SB; asli = SB; SB = asli.replace("const J={", "if(f==='booth_antre_meja'&&!window.MASUK)return{data:null,error:{message:'Khusus staf'}};const J={booth_antre_meja:{jaga:true,cabang:1,cabang_nama:'Lampion',tugas:[],lain:0,lain_foto:0,printer:[],hari_ini:[]},")
    try: p = await buka(b, "/booth/meja/")
    finally: SB = asli
    await p.locator(".err.penuh").wait_for(); t = await p.locator(".err.penuh").text_content(); cek("Tunggu disetujui dulu" in t and "bukan akun kru" not in t, "Meja Cetak, belum disetujui: " + t.strip()[:90]); cek(await p.locator(".err.penuh a").evaluate("a=>new URL(a.href).pathname") == "/kasir/", "Meja Cetak: tautan ke Kasir"); await potret(p, "6-meja")
    cek((await p.locator(".err.penuh a").bounding_box())["height"] >= 44, "Meja Cetak: tautan mudah ditekan"); await p.evaluate("window.MASUK=1;0"); await p.locator(".err.penuh").wait_for(state="detached", timeout=30000); cek(not p.galat, f"Meja Cetak: sesudah disetujui pesannya hilang sendiri {p.galat}")
async def ke_tiket(b, **lain):
    p = await halaman(b, "boleh", pay_enabled=True, produk=PRODUK, tiket=dict(ok=True, method="kasir", layouts=["receipt"]), **lain); await layar(p, "sambut"); await p.get_by_role("button", name="Sentuh untuk mulai").click(); await p.locator("#ok").check(); await p.get_by_role("button", name="Lanjut").click(); await p.locator(".kisi-produk").wait_for(); await p.locator("#lanjut-paket,#lanjut-foto,[data-produk]").first.click(); await p.locator("#kode").wait_for(); return p
async def ke_bingkai(p):
    await p.locator("[data-arah=v]").click(); await p.locator("[data-jepret='2']").click(); await p.locator("[data-struk-pilih]").first.click(); await p.get_by_role("button", name="Pakai yang ini").click()
async def tamu(b):
    p = await ke_tiket(b); await p.evaluate("IZIN.status='habis';0"); await p.locator("#kode").fill("ABCD23"); await p.locator("#tkok").click(); await layar(p, "panggil"); t = await teks(p)
    cek("ABCD23" in t and "Khusus staf" not in t, "kode tertolak karena izin: tamu melihat Panggil kru dan kodenya"); await potret(p, "3-panggil")
    await p.locator("#panggil-kru").click(); await layar(p, "izin"); await p.locator("#izin-lagi").click(); await p.get_by_text("Tunggu pemilik menyetujui").wait_for(); await p.evaluate("IZIN.status='boleh';0"); await p.locator("#izin-cek").click(); await p.locator("[data-arah]").first.wait_for(); cek(await p.evaluate(f"{S}.tiket") == "ABCD23", "sesudah diizinkan: tamu lanjut sendiri dengan kode yang sama")
    await p.evaluate("IZIN.status='pulang';0"); await ke_bingkai(p); await layar(p, "panggil"); cek("ABCD23" in await teks(p) and await p.evaluate(f"{S}.tiket") == "ABCD23", "sesi ditolak sesudah memilih bingkai: tiket tetap disimpan")
    await p.locator("#panggil-kru").click(); await layar(p, "izin"); await p.locator("#izin-ganti").click(); await layar(p, "masuk"); await p.evaluate("IZIN.status='boleh';0"); await p.locator("#em").fill("budi@uji.id"); await p.locator("#pw").fill("contoh-uji"); await p.locator("#fb").click(); await layar(p, "kamera"); cek(await p.evaluate(f"RPC.filter(x=>x[0]==='booth_session_start').at(-1)[1].p_ticket") == "ABCD23", "ganti akun: tamu yang sama lanjut ke kamera dengan tiketnya")
async def qris(b):
    p = await ke_tiket(b); await p.evaluate("IZIN.status='habis';0"); await p.locator("#qris-sini").click(); await layar(p, "panggil"); t = await teks(p); cek("Belum ada yang dibayar" in t, "QRIS baru ditolak: tamu tahu belum ada yang dibayar"); await potret(p, "4-panggil-belum-bayar")
    await p.locator("#panggil-batal").click(); await p.locator("#app[data-layar=sambut],#app[data-layar=izin]").wait_for(state="attached"); cek(await p.evaluate(f"{S}.tiket===null"), "batal: kembali ke depan, bersih")
    await layar(p, "izin"); cek(True, "halaman depan memeriksa izin begitu tamu selesai")
async def qris_jalan(b):
    async def bayar():
        p = await ke_tiket(b); await p.evaluate("IZIN.qris='menunggu';0"); await p.locator("#qris-sini").click(); await layar(p, "qris"); await p.evaluate("IZIN.status='habis';0"); return p
    p = await bayar(); await p.evaluate("IZIN.qris='siap';0"); await p.locator("[data-arah]").first.wait_for(timeout=15000); cek(await p.evaluate(f"{S}.tiket") == "QR2345", "izin habis saat tamu membayar QRIS: begitu lunas tetap lanjut ke bingkai")
    p = await bayar(); await p.evaluate("BoothApp.S.qris&&0"); await p.locator("#app button", has_text="Batal").first.click(); await p.wait_for_timeout(800); cek("Khusus staf" not in await teks(p) and not p.galat, f"batal QRIS yang ditolak server: tanpa pesan galat {p.galat}")
async def sudah_boleh(b):
    p = await ke_tiket(b); await p.evaluate("IZIN.status='habis';0"); await p.locator("#qris-sini").click(); await layar(p, "panggil"); await p.evaluate("IZIN.status='boleh';IZIN.qris='menunggu';0"); await p.locator("#panggil-kru").click(); await layar(p, "qris", timeout=6000); cek(True, "izin sudah turun sebelum kru mengetuk: QRIS langsung diteruskan")
async def pasif(b):
    p = await ke_tiket(b); await p.evaluate("IZIN.status='habis';0"); n = await p.evaluate(panggil("pos_masuk")); await p.wait_for_timeout(1500); cek(await p.evaluate(f"{S}.screen") == "tiket" and await p.evaluate(panggil("pos_masuk")) == n, "tamu sedang memilih: layarnya tidak direbut layar izin")
async def kecil(b):
    for w, h in ((390, 844), (1180, 820)):
        p = await halaman(b, "tunggu", w=w, h=h); await layar(p, "izin"); await potret(p, f"5-tunggu-{w}"); cek(await p.evaluate("document.documentElement.scrollWidth<=innerWidth"), f"{w}: tidak melebar"); r = await p.evaluate("[...document.querySelectorAll('.panel-staf button')].map(x=>Math.round(x.getBoundingClientRect().height))"); cek(min(r) >= 44, f"{w}: tombol mudah ditekan {r}")
async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(channel=KANAL if KANAL != "chromium" else None, args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"])
        for f in (lama, tunggu, keadaan, masuk_baru, bukan_kru, meja, tamu, qris, qris_jalan, sudah_boleh, pasif, kecil):
            if os.environ.get("BAGIAN") not in (None, f.__name__): continue
            try: await f(b)
            except Exception as e:
                cek(False, f.__name__ + ": " + str(e)[:300])
                for c in b.contexts:
                    for p in c.pages: print("  layar:", (await p.locator("body").inner_text())[:160].replace("\n", " "), p.galat, p.catatan[:4])
            for c in b.contexts: await c.close()
        await b.close()
asyncio.run(main()); print("SEMUA LULUS" if not gagal else f"{len(gagal)} GAGAL"); sys.exit(1 if gagal else 0)
