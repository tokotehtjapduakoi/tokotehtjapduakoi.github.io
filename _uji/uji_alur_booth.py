"""Alur booth lengkap (29 Des 2026): timer memilih, jepret lebih lalu pilih, filter standar, stiker. Database tiruan. POTRET=folder menyimpan gambar. BAGIAN=nama menjalankan satu bagian."""
import asyncio, os, pathlib, sys
s = (pathlib.Path(__file__).resolve().parent / "uji_sakelar_booth.py").read_text(encoding="utf-8"); exec(s[:s.index("async def pemilik")])  # server, database tiruan, dan buka() yang sama
CEPAT = "(()=>{const a=window.setTimeout;window.setTimeout=(f,d,...x)=>a(f,d===1000?60:d,...x)})()"  # hitungan 7 detik jadi sebentar
async def ke_frame(b, saklar=None, w=820, h=1180, jepret=2, **lain):
    p = await buka(b, "/booth/", saklar, w=w, h=h, motion_enabled=False, **{"gif_enabled": False, **lain}); await p.evaluate(CEPAT)
    await p.get_by_role("button", name="Sentuh untuk mulai").click(); await p.locator("#ok").check(); await p.get_by_role("button", name="Lanjut").click(); await p.locator("[data-arah=v]").click(); await p.locator(f"[data-jepret='{jepret}']").click(); await p.locator("[data-struk-pilih]").first.wait_for(); return p
async def pakai(p, j): await p.locator(f"[data-struk-pilih='{j}']").click(); await p.get_by_role("button", name="Pakai yang ini").click(); await p.get_by_role("button", name="Ambil foto").wait_for()
async def jepret(p, n):
    await p.get_by_role("button", name="Ambil foto").click()
    for i in range(n): await p.locator("[data-puas=ya]").click(); await p.wait_for_timeout(150)
S = "BoothApp.S"; lewat = lambda p, k: p.evaluate(f"{S}.batas['{k}']=Date.now()-1")
async def potret(p, n):
    if POTRET: await p.wait_for_timeout(900); await p.screenshot(path=f"{POTRET}/{n}.png")
async def penuh(b):
    p = await ke_frame(b, gif_enabled=True); t = p.locator(".waktu").first; cek(await t.is_visible() and (await t.locator("b").inner_text()).strip() in ("2:00", "1:59", "1:58", "1:57"), "hitungan terlihat sejak awal memilih bingkai: " + (await t.inner_text()).strip())
    await potret(p, "1-bingkai"); semua = await p.locator("[data-struk-pilih]:visible").count(); await p.locator("[data-kelompok=lukisan]").click(); sedikit = await p.locator("[data-struk-pilih]:visible").count(); cek(0 < sedikit < semua, f"kelompok Lukisan menyaring {semua} jadi {sedikit}"); await p.locator("[data-kelompok='']").click()
    await p.locator("#pilihkan").click(); await p.locator(".lihat-frame .waktu").wait_for(); await potret(p, "2-pilihkan"); await p.locator("[data-lain]").click()
    await pakai(p, "kas2"); await p.locator("#ke").filter(has_text="Foto 1").wait_for(); cek("dari 4" in await p.locator("#ke").inner_text(), "sebelum menjepret: hitungannya sudah 4, bukan 2"); await jepret(p, 4); await p.locator("[data-calon]").nth(3).wait_for(); cek(await p.locator("[data-calon]").count() == 4, "isi 2: empat jepretan untuk dipilih"); cek(await p.locator("#pilih-lanjut").is_disabled(), "belum memilih: belum bisa lanjut")
    await p.evaluate(f"window.ASAL={S}.shots.slice()"); await p.locator("[data-calon='3']").click(); await p.locator("[data-calon='1']").click(); await potret(p, "3-pilih-foto"); await p.locator("#pilih-lanjut").click(); await p.locator("#simpan").wait_for()
    cek(await p.evaluate(f"{S}.shots.length===2&&{S}.shots[0]===ASAL[3]&&{S}.shots[1]===ASAL[1]&&ASAL[0].width===0&&ASAL[2].width===0"), "urutan sesuai ketukan, yang tidak dipilih dihapus"); await potret(p, "4-cek")
    await p.locator("#simpan").click(); await p.locator("[data-stiker]").first.wait_for(); cek(await p.locator("[data-filter]").evaluate_all("a=>a.map(x=>x.dataset.filter).join()") == "asli,mono,hangat,sejuk,film", "lima filter standar"); cek(await p.locator("[data-filter][aria-checked=true]").get_attribute("data-filter") == "asli", "bawaan Asli")
    asli = await p.evaluate(f"{S}.shots[0].toDataURL()"); await p.locator("[data-filter=hangat]").click()
    await p.locator("[data-stiker]").nth(0).click(); await p.locator("[data-stiker=mahkota]").click(); await p.locator("[data-stiker=hadeh]").click(); cek(await p.locator(".tempel").count() == 3, "tiga stiker menempel")
    k = await p.locator(".tempel.on").bounding_box(); s0 = await p.evaluate(f"({{...{S}.stiker[2]}})"); await p.mouse.move(k["x"] + k["width"] / 2, k["y"] + k["height"] / 2); await p.mouse.down(); await p.mouse.move(k["x"] + k["width"] / 2 - 90, k["y"] + k["height"] / 2 - 120, steps=5); await p.mouse.up(); s1 = await p.evaluate(f"({{...{S}.stiker[2]}})"); cek(s1["x"] < s0["x"] and s1["y"] < s0["y"], "digeser dengan jari")
    g = await p.locator(".tempel.on .gagang").bounding_box(); await p.mouse.move(g["x"] + 10, g["y"] + 10); await p.mouse.down(); await p.mouse.move(g["x"] + 50, g["y"] + 30, steps=5); await p.mouse.up(); s2 = await p.evaluate(f"({{...{S}.stiker[2]}})"); cek(s2["z"] > s1["z"] and s2["r"] != s1["r"], "gagang membesarkan dan memutar"); await potret(p, "5-hias")
    await p.evaluate(f"(()=>{{const L=BoothApp.tata(),q=[].concat(L.qr)[0],s={S}.stiker[1];s.x=(q.x+q.s/2)/L.w;s.y=(q.y+q.s/2)/L.h}})()")  # paksa satu stiker tepat di QR: gambar akhir harus tetap terbaca
    for i in range(9): await p.locator("[data-stiker=hati]").click(force=True)
    cek(await p.locator(".tempel").count() == 8, "paling banyak 8 stiker"); await p.locator(".tempel.on .buang").click(); cek(await p.locator(".tempel").count() == 7, "tombol silang membuang")
    await p.locator("#simpan").click(); await p.locator("#selesai").wait_for(timeout=40000)
    cek(await p.evaluate(f"{S}.shots[0].toDataURL()") == asli, "foto asli tidak ditimpa filter atau stiker")
    d = await p.evaluate(f"""(async()=>{{const o=BoothApp.opsi(1),R=BoothKomposisi,rata=c=>{{const k=document.createElement('canvas');x=k.getContext('2d'),N=60,m=new Float32Array(N*N*4);k.width=k.height=480;x.drawImage(c,0,0,480,480);const d=x.getImageData(0,0,480,480).data;for(let i=0;i<d.length;i++){{const q=i>>2,X=(q%480)>>3,Y=(q/480|0)>>3;m[(Y*N+X)*4+(i&3)]+=d[i]/64}}return m}},beda=(a,b)=>{{let n=0;for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>60)n++;return n}};
      const tanpa=x=>({{...x,stiker:[]}}),cetak={{...o,cetak:true}};const im=new Image();im.src={S}.fotoUrl;await im.decode();const jpg=rata(im),w=rata(R.rangkai({{...o,ringan:true}}));
      return{{unduh:beda(jpg,rata(R.rangkai(tanpa(o)))),sama:beda(jpg,w),cetak:beda(rata(R.rangkai(cetak)),rata(R.rangkai(tanpa(cetak)))),url:{S}.fotoUrl}}}})()""")
    cek(d["unduh"] > 30 and d["sama"] < 60 and d["cetak"] > 30, f"stiker ada di unduhan, GIF, dan cetakan struk {d}")
    if POTRET:
        import base64
        for n, x in (("6-unduhan", f"BoothApp.S.cv.toDataURL('image/png')"), ("7-struk", "BoothKomposisi.rangkai({...BoothApp.opsi(1),cetak:true}).toDataURL('image/png')")): pathlib.Path(f"{POTRET}/{n}.png").write_bytes(base64.b64decode((await p.evaluate(x)).split(",")[1]))
    try: import zxingcpp, numpy as np, io, base64 as b64; from PIL import Image
    except ImportError: zxingcpp = None  # di CI tidak dipasang; letak stiker terhadap QR dijaga test_booth_stiker.mjs
    if zxingcpp:
        for n, x in (("unduhan", "BoothApp.S.cv"), ("struk", "BoothKomposisi.rangkai({...BoothApp.opsi(1),cetak:true})")): cek(len(zxingcpp.read_barcodes(np.array(Image.open(io.BytesIO(b64.b64decode((await p.evaluate(x + ".toDataURL('image/png')")).split(",")[1]))).convert("RGB")))) > 0, f"QR {n} tetap terbaca walau stiker ditaruh tepat di atasnya")
    cek(not p.galat, f"alur penuh: tanpa galat {p.galat}")
async def habis(b):
    p = await ke_frame(b, w=1180, h=820); await p.evaluate("Math.random=()=>0;0"); await lewat(p, "bingkai"); await p.get_by_role("button", name="Ambil foto").wait_for(); cek(await p.evaluate(f"{S}.sesi!==null&&!RPC.some(x=>x[0]==='booth_session_abandon')"), "waktu bingkai habis: dipilihkan dan lanjut ke kamera, tidak batal")
    await jepret(p, 4); await p.locator("[data-calon='2']").click(); await lewat(p, "pilih"); await p.locator("#simpan").wait_for(); cek(await p.evaluate(f"{S}.shots.length") == 2, "waktu pilih foto habis: sisanya diisikan"); await potret(p, "8-cek-rebahan")
    await lewat(p, "cek"); await p.locator("[data-stiker]").first.click(); k = await p.locator(".tempel").bounding_box(); await potret(p, "9-hias-rebahan"); await p.mouse.move(k["x"] + k["width"] / 2, k["y"] + k["height"] / 2); await p.mouse.down(); await p.mouse.move(k["x"] + k["width"] / 2 + 20, k["y"] + k["height"] / 2 + 20); await lewat(p, "hias"); await p.locator("#selesai").wait_for(timeout=40000); await p.mouse.up(); cek(await p.evaluate(f"{S}.stiker.length") == 1, "waktu hias habis saat menggeser: langsung jadi, stiker ikut"); cek(not p.galat, f"waktu habis: tanpa galat {p.galat}")
async def dialog(b):
    p = await ke_frame(b, w=390, h=844); await potret(p, "10-hp-bingkai"); cek(await p.evaluate("document.documentElement.scrollWidth<=innerWidth"), "HP 390: tidak melebar"); await p.locator("[data-struk-pilih='pos2']").click(); await lewat(p, "bingkai"); await p.get_by_role("button", name="Ambil foto").wait_for(); cek(await p.evaluate(f"{S}.struk") == "pos2", "waktu habis saat satu bingkai terbuka: bingkai itu yang dipakai")
    await jepret(p, 4); await potret(p, "11-hp-pilih"); await lewat(p, "pilih"); await p.locator("#simpan").click(); await p.locator("[data-stiker]").nth(1).click(); await potret(p, "12-hp-hias"); b1 = await p.locator("#simpan").bounding_box(); await p.add_style_tag(content="*{font-family:Verdana,'DejaVu Sans',sans-serif!important}"); b2 = await p.locator("#simpan").bounding_box(); l = await p.evaluate("[document.documentElement.scrollWidth,innerWidth,innerHeight]"); cek(l[0] <= l[1] and all(0 <= z["x"] and z["x"] + z["width"] <= l[1] and z["y"] + z["height"] <= l[2] for z in (b1, b2)), f"HP: tombol utama tetap terlihat, juga dengan huruf cadangan yang lebar {l} {b1} {b2}")
async def mati(b):
    p = await ke_frame(b, {"timer": False, "stiker": False, "filter": False, "lebih": False}); cek(await p.locator(".waktu").count() == 0, "timer mati: tidak ada hitungan"); await pakai(p, "pos2"); await jepret(p, 2); await p.locator("#simpan").wait_for(); await p.locator("#simpan").click(); await p.locator("#selesai").wait_for(timeout=40000); cek(await p.locator("[data-stiker]").count() == 0 and not p.galat, f"semua sakelar mati: alur lama utuh {p.galat}")
async def tambah(b):
    sisa = lambda k: p.evaluate(f"({S}.batas['{k}']-Date.now())/1000")
    p = await ke_frame(b); a = await sisa("bingkai"); await p.locator("[data-tambah-waktu]:visible").click(); z = await sisa("bingkai"); cek(28 < z - a <= 30, f"tambah 30 detik: {a:.0f} jadi {z:.0f}"); cek(await p.locator("[data-tambah-waktu]:visible").count() == 0, "sekali per layar: tombolnya hilang"); await potret(p, "13-sesudah-tambah")
    await p.locator("[data-struk-pilih='pos2']").click(); await p.locator(".lihat-frame .waktu").wait_for(); cek(await p.locator("[data-tambah-waktu]:visible").count() == 0, "membuka bingkai tidak memberi tambahan lagi"); await p.locator("[data-pakai]").click()
    await p.get_by_role("button", name="Ambil foto").click(); await p.locator("[data-puas=ulang]").click(); cek(await p.evaluate("RPC.some(x=>x[0]==='booth_session_event'&&x[1].p_kind==='retake')"), "jepret lebih: tiap foto tetap bisa diulang")
    for i in range(4): await p.locator("[data-puas=ya]").click(); await p.wait_for_timeout(150)
    cek(await p.locator("[data-calon]").count() == 4, "sesudah mengulang: tetap empat jepretan"); a = await sisa("pilih"); await p.locator("[data-calon='0']").click(); await p.locator("[data-tambah-waktu]").click(); cek(await sisa("pilih") - a > 25 and await p.locator("[data-calon][aria-pressed=true]").count() == 1, "layar pilih foto: tambahan sendiri, pilihan tidak hilang"); await p.locator("[data-calon='1']").click(); await p.locator("#pilih-lanjut").click(); await p.locator("#simpan").click(); await p.locator("[data-stiker]").first.click(); a = await sisa("hias"); cek(85 < a <= 90, f"menghias 90 detik: {a:.0f}"); await p.locator("[data-tambah-waktu]").click(); cek(await sisa("hias") > a + 20 and await p.locator(".tempel").count() == 1, "layar hias: waktu bertambah, stiker tetap"); cek(not p.galat, f"tambah waktu: tanpa galat {p.galat}")
    p = await ke_frame(b, {"tambah": False}, w=390, h=844); cek(await p.locator(".waktu").count() == 1 and await p.locator("[data-tambah-waktu]").count() == 0, "sakelar tambah waktu mati: hitungan tetap, tombol hilang")
async def bilah(b):
    p = await buka(b, "/booth/", {"hidup": True}, w=390, h=700, motion_enabled=True, pay_enabled=True, produk=PRODUK); await p.get_by_role("button", name="Sentuh untuk mulai").click(); await p.locator("#ok").check(); await p.get_by_role("button", name="Lanjut").click(); await p.locator(".kisi-produk").wait_for(); await p.get_by_role("button", name="Foto 4R").or_(p.get_by_role("radio", name="Foto 4R")).first.click(); await p.locator(".kipas img.siap").first.wait_for(); await p.wait_for_timeout(900)
    r = await p.evaluate('''()=>{const B=document.querySelector('.layar>.baris'),s=document.scrollingElement;let uji=0,bocor=0;for(let y=0;y<=s.scrollHeight;y+=20){scrollTo(0,y);const b=B.getBoundingClientRect();for(const i of document.querySelectorAll('.kipas img,.contoh img')){i.style.pointerEvents='auto';const r=i.getBoundingClientRect(),t=Math.max(r.top,b.top)+4,u=Math.min(r.bottom,b.bottom);if(u-t<8)continue;uji++;const e=document.elementFromPoint(r.left+r.width/2,t+2);if(!B.contains(e))bocor++}}return{uji,bocor}}''')
    cek(r["uji"] > 0 and r["bocor"] == 0, f"HP: gambar contoh lewat di belakang bilah tombol {r}"); await p.evaluate("scrollTo(0,170)"); await potret(p, "14-hp-bilah")
async def khusus(b):
    async def tiket(isi, **lain):
        p = await buka(b, "/booth/", w=820, h=1180, motion_enabled=False, gif_enabled=False, pay_enabled=True, produk=PRODUK, tiket={"ok": True, "method": "voucher", "layouts": isi, **lain}); await p.evaluate(CEPAT)
        await p.get_by_role("button", name="Sentuh untuk mulai").click(); await p.locator("#ok").check(); await p.get_by_role("button", name="Lanjut").click(); await p.locator(".kisi-produk").wait_for(); await p.locator("#lanjut-paket,#lanjut-foto,[data-produk]").first.click(); await p.locator("#kode").fill("ABCD23"); await p.locator("#tkok").click()
        await p.locator("[data-voucher],[data-arah],[data-bentuk]").first.wait_for()
        if await p.locator("[data-voucher]").count(): await p.locator("[data-voucher]").first.click()
        await p.locator("[data-arah],[data-bentuk]").first.wait_for()
        if await p.locator("[data-bentuk]").count(): await p.locator("[data-bentuk]").first.click()
        await p.locator("[data-arah=v]").click(); await p.locator("[data-jepret='2']").click(); await p.locator("[data-struk-pilih]").first.wait_for(); return p
    async def tutup(p, n, nama):
        await p.locator("#simpan").wait_for(); await p.locator("#simpan").click(); await p.locator("[data-stiker]").first.wait_for(); await p.locator("[data-stiker]").first.click(); await potret(p, f"15-{nama}-hias"); await p.locator("#simpan").click(); await p.locator("#selesai").wait_for(timeout=40000); await potret(p, f"16-{nama}-hasil")
        cek(await p.evaluate(f"{S}.shots.length") == n and not p.galat, f"{nama}: sampai hasil dengan stiker, {n} foto, tanpa galat {p.galat}")
    p = await tiket(["strip2", "strip3", "strip4", "single"], ultah=dict(nama="Rara", gaya=["ulk"])); semua = await p.locator("[data-struk-pilih]").evaluate_all("a=>a.map(x=>x.dataset.strukPilih)"); cek(semua and not any(x.startswith("ul") for x in semua), f"ulang tahun: bingkainya disimpan, jadi memakai bingkai biasa; dulu hanya bingkai ulang tahun {semua}")
    await pakai(p, semua[0]); await jepret(p, 4); await p.locator("[data-calon='0']").click(); await p.locator("[data-calon='2']").click(); await p.locator("#pilih-lanjut").click(); cek(await p.locator("#nama-ultah").input_value() == "Rara", "ulang tahun: nama tetap tertulis sesudah memilih foto"); await tutup(p, 2, "ultah")
    p = await tiket(["single", "jendela"], method="kasir"); j = await p.locator("[data-struk-pilih]").first.get_attribute("data-struk-pilih"); await pakai(p, j); await p.locator("#ke").filter(has_text="Foto 1").wait_for(); cek("dari 2" in await p.locator("#ke").inner_text(), "Jendela Tangan: tanpa jepret lebih, hitungannya jujur");
    for i in range(2):
        await p.locator("#ke").filter(has_text=f"Foto {i+1}").wait_for(); await p.locator("#jcv").wait_for(); await p.wait_for_timeout(700); k = await p.locator("#jcv").bounding_box(); x, y = k["x"] + k["width"] * .3, k["y"] + k["height"] * .3
        await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 180, y + 200, steps=8); await p.mouse.up(); await p.wait_for_timeout(400)
        if i == 0: await potret(p, "17-jendela-kamera")
        if await p.locator("#jepret:visible").count(): await p.locator("#jepret").click()
        await p.locator("[data-puas=ya]").click(timeout=25000)
    cek(await p.locator("[data-calon]").count() == 0, "Jendela Tangan: tidak ada layar pilih foto"); await tutup(p, 2, "jendela")
async def dijual(b):
    async def kode(jual, isi, saklar={"hidup": True}):
        p = await buka(b, "/booth/", saklar, w=820, h=1180, motion_enabled=False, pay_enabled=True, produk=jual, tiket=dict(ok=True, method="voucher", layouts=isi)); await p.get_by_role("button", name="Sentuh untuk mulai").click(); await p.locator("#ok").check(); await p.get_by_role("button", name="Lanjut").click(); await p.locator(".kisi-produk").wait_for(); return p
    async def kirim(p): await p.locator("#lanjut-paket,#lanjut-foto,[data-produk]").first.click(); await p.locator("#kode").fill("ABCD23"); await p.locator("#tkok").click()
    isi = ["receipt", "hidup", "strip2", "strip3", "strip4", "single"]
    p = await kode(PRODUK, isi); await kirim(p); await p.locator("[data-voucher]").first.wait_for(); cek(await p.locator("[data-voucher]").count() == 4, "semua dijual: voucher menawarkan empat pilihan")
    p = await kode(PRODUK[:1], isi); cek("Strip" not in await p.locator("body").inner_text(), "strip tidak dijual: tidak ada di layar beli"); await kirim(p); await p.locator("[data-voucher]").first.wait_for(); cek(await p.locator("[data-voucher]").evaluate_all("a=>a.map(x=>x.dataset.voucher).join()") == "receipt,hidup", "strip dan 4R tidak dijual: hilang dari pilihan voucher")
    p = await kode(PRODUK[:1], isi[2:]); await kirim(p); await p.locator("#tkerr").filter(has_text="Kode kalian masih berlaku").wait_for(); cek(await p.evaluate("!RPC.some(x=>x[0]==='booth_session_start')"), "voucher khusus strip: kodenya tidak terpakai")
async def hidup_mati(b):
    H = [dict(id=60, name="Struk 80", price=10000, active=True, layouts=["receipt", "mm80"]), dict(id=61, name="Struk Hidup 80", price=12000, active=True, layouts=["receipt", "hidup", "mm80"]), dict(id=62, name="Struk 80 Jendela", price=15000, active=True, layouts=["receipt", "mm80", "jendela"])] + [x for x in PRODUK if "receipt" not in x["layouts"]]
    for saklar, ada in ((None, 0), ({"hidup": True}, 1)):
        p = await buka(b, "/booth/", saklar, w=820, h=1180, motion_enabled=False, pay_enabled=True, produk=H, tiket=dict(ok=True, method="voucher", layouts=["receipt", "hidup", "single"])); await p.get_by_role("button", name="Sentuh untuk mulai").click(); await p.locator("#ok").check(); await p.get_by_role("button", name="Lanjut").click(); await p.locator(".kisi-produk").wait_for()
        cek(await p.locator("#tambah").count() == ada and await p.locator("#tambah-jendela").count() == 1, f"cetakan hidup {'nyala' if ada else 'mati'}: tambahannya {'ada' if ada else 'hilang'}, Jendela Tangan tetap dijual"); await potret(p, f"hidup-{ada}-struk")
        await p.locator("#tambah-jendela").click(); cek("15.000" in await p.locator("#lanjut-paket").inner_text(), "harga Jendela Tangan benar"); await p.locator("#tambah-jendela").click(); cek("10.000" in await p.locator("#lanjut-paket").inner_text(), "harga struk biasa benar")
        await p.locator("[data-kertas-jual='4r']").click(); cek(await p.locator(".kartu-produk.hidup").count() == ada, "4R: kartu video ikut sakelar"); await potret(p, f"hidup-{ada}-4r"); await p.locator("#lanjut-foto").click(); await p.locator("#kode").fill("ABCD23"); await p.locator("#tkok").click(); await p.locator("[data-voucher]").first.wait_for()
        cek(await p.locator("[data-voucher=hidup]").count() == ada and not p.galat, f"voucher: pilihan hidup {'ada' if ada else 'hilang'} {p.galat}")
        cek(await p.evaluate(f"(()=>{{const s={S};s.layout='single';s.tiketGaya=['single'];const a=BoothApp.bolehHidup();s.layout='receipt';s.tiketGaya=['receipt','hidup'];return [a,BoothApp.bolehHidup()].join()}})()") == ("true,true" if ada else "false,true"), "yang sudah terlanjur bayar hidup tetap dapat videonya")
async def lembar(b):
    p = await buka(b, "/booth/", {"stiker": False, "filter": False, "lebih": False, "timer": False}, w=820, h=1180, motion_enabled=False, gif_enabled=False, pay_enabled=True, produk=[dict(id=9, name="Tambah cetak strip", price=10000, active=True, layouts=["cetak", "strip2", "strip3", "strip4"])] + PRODUK, tiket=dict(ok=True, method="kasir", layouts=["strip2", "strip3", "strip4"])); await p.evaluate(CEPAT)
    await p.get_by_role("button", name="Sentuh untuk mulai").click(); await p.locator("#ok").check(); await p.get_by_role("button", name="Lanjut").click(); await p.locator("[data-kertas-jual=st]").click(); cek("18.000" in await p.locator("#lanjut-foto").inner_text(), "harga strip tetap harga strip, bukan harga cetak tambahan"); await p.locator("#lanjut-foto").click(); await p.locator("#kode").fill("ABCD23"); await p.locator("#tkok").click()
    await p.locator("[data-arah=v]").click(); await p.locator("[data-jepret='2']").click(); await p.locator("[data-struk-pilih]").first.wait_for(); await pakai(p, "pos2"); await jepret(p, 2); await p.locator("#simpan").click(); await p.locator("#selesai").wait_for(timeout=40000)
    await p.evaluate("window.CETAK=0;BoothCetak.cetakFoto=async()=>{CETAK++;return 'bagikan'};0"); c = p.locator("#cetak-foto"); await c.click(); await p.locator("#cetak-foto").filter(has_text="Tambah").wait_for(); await c.click(); await p.locator(".tambah-cetak").wait_for(); cek("10.000" in await p.locator(".tambah-cetak").inner_text() and await p.evaluate("CETAK") == 1, "cetakan pertama ikut paket, berikutnya Rp10.000")
    await p.locator("#tc-tambah").click(); cek("20.000" in await p.locator("#tc-bayar").inner_text(), "dua kali cetak: Rp20.000"); await p.locator("#tc-bayar").click(); await p.locator(".tambah-cetak").wait_for(state="detached"); await c.click(); await p.wait_for_timeout(300); await c.click(); await p.wait_for_timeout(300); cek(await p.evaluate("CETAK") == 3, "dua lembar yang dibayar tercetak"); await c.click(); await p.locator(".tambah-cetak").wait_for(); cek(await p.evaluate("CETAK") == 3 and not p.galat, f"lembar berikutnya bayar lagi {p.galat}")
async def antre(b):
    p = await ke_frame(b, {"stiker": False, "filter": False, "lebih": False, "timer": False}); await p.evaluate("localStorage.setItem('booth.cetakLewat','antre')"); await pakai(p, "pos2"); await jepret(p, 2); await p.locator("#simpan").click(); await p.locator("#selesai").wait_for(timeout=40000)
    await p.evaluate("window.CETAK=0;BoothCetak.didukung=()=>true;BoothCetak.mulai=()=>{};BoothCetak.cetak=async()=>{CETAK++};0"); await p.locator("#cetak").click(); await p.locator("#cetak-info").filter(has_text="sekali lagi").wait_for(); cek(await p.evaluate("CETAK") == 0, "antrean dimatikan pemilik: tamu diminta mengetuk sekali lagi")
    await p.locator("#cetak").click(); await p.wait_for_timeout(1500); cek(await p.evaluate("CETAK") == 1 and not p.galat, f"ketukan berikutnya mencetak langsung dari iPad {p.galat}")
async def angka(b):
    p = await ke_frame(b, {"detik_bingkai": 60, "jepret_lebih": 1, "stiker_maks": 2}); t = (await p.locator(".waktu b").first.inner_text()).strip(); cek(t in ("1:00", "0:59", "0:58", "0:57"), "angka pemilik dipakai: " + t); await pakai(p, "tv2"); await jepret(p, 3); cek(await p.locator("[data-calon]").count() == 3, "lebih 1 jepretan sesuai setelan pemilik")
async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(channel=KANAL, args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] + ([f"--use-file-for-fake-video-capture={os.environ['KAMERA']}"] if os.environ.get("KAMERA") else []))
        for f in (penuh, habis, dialog, mati, angka, tambah, khusus, dijual, hidup_mati, bilah, lembar, antre):
            if os.environ.get("BAGIAN") and f.__name__ not in os.environ["BAGIAN"]: continue
            try: await f(b)
            except Exception as e:
                cek(False, f.__name__ + ": " + str(e)[:300])
                for c in b.contexts:
                    for p in c.pages: print("  layar:", (await p.locator("body").inner_text())[:160].replace("\n", " "), p.galat, p.catatan[:4])
            for c in b.contexts: await c.close()
        await b.close()
asyncio.run(main()); print("SEMUA LULUS" if not gagal else f"{len(gagal)} GAGAL"); sys.exit(1 if gagal else 0)
