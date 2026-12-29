"""Kasir, tab Booth (29 Des 2026): cetak ulang gratis sekali per foto, kartu cetak saat printer mati, memakai kartu. Database dan printer tiruan. POTRET=folder menyimpan gambar."""
import os, pathlib
s = (pathlib.Path(__file__).resolve().parent / "uji_kasir_ketukan.py").read_text(encoding="utf-8"); exec(s[:s.index("PESANAN =")] + "\ngagal = []\n" + s[s.index("def cek("):s.index("def tengah(")])
P = os.environ.get("POTRET"); FOTO = "[{id:'f1',created_at:new Date().toISOString(),layout:'receipt',theme_name:'Koi',photo_path:'a/1.jpg',ulang:false,kartu:null,kartu_dipakai:false},{id:'f2',created_at:new Date().toISOString(),layout:'receipt',theme_name:'Koi',photo_path:'a/2.jpg',ulang:true,kartu:'K7M2QX',kartu_dipakai:true}]"
BARU = TIRUAN.replace("booth_print_list:()=>[]", f"""booth_print_list:()=>window.__f||(window.__f={FOTO}),booth_kartu_buat:()=>({{code:'AB2CD3',expires_at:'2027-01-05T10:00:00Z'}}),booth_kartu_pakai:a=>a.p_code==='AB2CD3'?{{id:'f9',layout:'receipt',photo_path:'a/9.jpg'}}:{{__galat:'Kartu ini sudah dipakai'}},booth_cetak_ulang_mulai:()=>window.__tolak?{{__galat:'Foto ini sudah dicetak ulang gratis.'}}:null""").replace("rpc:async f=>{", "rpc:async(f,a)=>{(window.__rpc=window.__rpc||[]).push([f,a]);const z=jawab[f]&&jawab[f](a||{});if(z&&z.__galat)return{data:null,error:{message:z.__galat}};").replace("jawab[f]?structuredClone(jawab[f]()):null", "z===undefined?null:structuredClone(z)").replace("upload:async()=>({data:{},error:null})", "upload:async()=>({data:{},error:null}),createSignedUrl:async p=>({data:{signedUrl:'https://uji.invalid/'+p},error:null})")
PRINTER = "window.__cetak=[];BoothCetak.didukung=()=>false;BoothCetak.cetakUlang=async u=>{window.__cetak.push(u);if(window.__macet)throw new Error('Printer tidak menjawab');return 'bt'};0"
def tunggu(pg, js):
    for _ in range(150):
        if pg.evaluate(js): return
        pg.wait_for_timeout(100)
    raise SystemExit('GAGAL menunggu ' + js)
def rpc(pg, f): return pg.evaluate("f=>(window.__rpc||[]).filter(x=>x[0]===f).map(x=>x[1])", f)
with sync_playwright() as p:
    b = p.chromium.launch(channel=os.environ.get("KANAL", "msedge"))
    def buka(isi, gelap=False, w=390):
        c = b.new_context(viewport={"width": w, "height": 844}, service_workers="block", reduced_motion="reduce", color_scheme="dark" if gelap else "light"); c.route("**/*", lambda r: r.continue_() if r.request.url.startswith(dasar) and "/supabase-" not in r.request.url else r.fulfill(body=isi, content_type="application/javascript") if "/supabase-" in r.request.url else r.abort())
        pg = c.new_page(); pg.set_default_timeout(15000); pg.galat = []; pg.on("pageerror", lambda e: pg.galat.append(str(e))); pg.goto(dasar + "kasir/", wait_until="domcontentloaded"); tunggu(pg, "window.KasirApp&&KasirApp.S.screen==='jual'"); pg.evaluate("KasirApp.pindahTab('booth')"); pg.locator("#foto-booth").wait_for(); return pg
    pg = buka(BARU); pg.evaluate(PRINTER); f1 = pg.locator("[data-cetak-foto=f1]"); f1.wait_for()
    cek(pg.locator("[data-cetak-foto=f2]").count() == 0 and "Sudah dicetak ulang" in pg.locator("#foto-booth").inner_text(), "foto yang sudah dicetak ulang: tombolnya hilang")
    pg.evaluate("window.__macet=true"); f1.click(); tunggu(pg, "(window.__rpc||[]).some(x=>x[0]==='booth_cetak_ulang_batal')"); cek(rpc(pg, "booth_cetak_ulang_mulai") == [{"p_id": "f1"}], "printer gagal: jatah gratisnya dikembalikan"); cek(pg.locator("[data-cetak-foto=f1]").is_enabled(), "printer gagal: masih bisa dicoba lagi")
    if P: pg.locator("#foto-booth").screenshot(path=f"{P}/kartu-daftar.png")
    pg.locator("[data-kartu=f1]").click(); pg.locator(".ultah-dialog .kode-ul").wait_for(); t = pg.locator(".ultah-dialog").inner_text(); cek("AB2CD3" in t and "5 Januari" in t and "Fotonya ikut disimpan sampai tanggal itu" in t, "kartu: kode, tanggal, dan masa simpan foto terlihat"); cek(pg.evaluate("document.documentElement.scrollWidth<=innerWidth"), "390: tidak melebar")
    if P: pg.screenshot(path=f"{P}/kartu-dialog.png")
    pg.locator("[data-tutup]").click(); cek(pg.locator("[data-cetak-foto=f1]").count() == 0 and "Lihat kartu" in pg.locator("[data-kartu=f1]").inner_text(), "sudah punya kartu: tombol cetak ulang hilang"); pg.evaluate("window.__macet=false;window.__cetak=[];window.__f=null;KasirApp.render()"); pg.evaluate("KasirApp.S.tab='jual';KasirApp.pindahTab('booth')"); pg.locator("[data-cetak-foto=f1]").click(); pg.locator("[data-cetak-foto=f1]").wait_for(state="detached"); cek(len(pg.evaluate("__cetak")) == 1 and pg.locator("[data-kartu=f1]").count() == 0, "cetak ulang berhasil: tombolnya dan tombol kartunya hilang")
    pg.locator("#kartu-pakai").click(); pg.locator("#kc-kode").fill("zz9zz9"); pg.locator(".ultah-dialog button.btn:not(.ghost)").click(); pg.locator(".ultah-dialog .err").filter(has_text="sudah dipakai").wait_for(); cek(len(pg.evaluate("__cetak")) == 1, "kartu yang sudah dipakai ditolak, tidak ada yang tercetak")
    pg.evaluate("window.__macet=true"); pg.locator("#kc-kode").fill("ab2cd3"); pg.locator(".ultah-dialog button.btn:not(.ghost)").click(); pg.locator(".ultah-dialog .err").filter(has_text="Kartunya belum terpakai").wait_for(); cek(rpc(pg, "booth_kartu_batal") == [{"p_code": "AB2CD3"}], "printer gagal saat memakai kartu: kartunya tetap berlaku")
    pg.evaluate("window.__macet=false"); pg.locator(".ultah-dialog button.btn:not(.ghost)").click(); pg.locator(".ultah-dialog").wait_for(state="detached"); cek("a/9.jpg" in pg.evaluate("__cetak.at(-1)"), "kartu dipakai: foto yang benar tercetak"); cek(not pg.galat, f"tanpa galat {pg.galat}")
    pg = buka(BARU.replace("ulang:false,kartu:null,kartu_dipakai:false", "x:1").replace("ulang:true,kartu:'K7M2QX',kartu_dipakai:true", "x:1")); pg.evaluate(PRINTER); pg.locator("[data-cetak-foto=f1]").click(); tunggu(pg, "__cetak.length===1"); cek(not rpc(pg, "booth_cetak_ulang_mulai") and pg.locator("[data-kartu],#kartu-pakai").count() == 0, "database belum dipasang: cara lama tetap jalan")
    pg = buka(BARU, gelap=True, w=320); pg.locator("[data-kartu=f1]").wait_for(); cek(pg.evaluate("document.documentElement.scrollWidth<=innerWidth"), "320: tidak melebar")
    if P: pg.locator("#foto-booth").screenshot(path=f"{P}/kartu-daftar-gelap.png")
    b.close()
print("SEMUA LOLOS" if not gagal else f"{len(gagal)} GAGAL"); raise SystemExit(1 if gagal else 0)
