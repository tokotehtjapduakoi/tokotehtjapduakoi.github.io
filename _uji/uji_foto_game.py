"""Tab Game (rak bersampul) dan tab Foto Kolam Koi. Supabase dijawab tiruan, akun dan isi karangan.
python _uji/uji_foto_game.py [gelap|terang|sempit|lebar] [--gambar FOLDER] [--akar FOLDER_LAIN (hanya memotret)]"""
import base64, functools, http.server, json, pathlib, sys, threading, time
from playwright.sync_api import sync_playwright
sys.stdout.reconfigure(encoding="utf-8")
A = sys.argv[1:]; ambil = lambda n: pathlib.Path(A[A.index(n) + 1]) if n in A else None
AKAR = ambil("--akar") or pathlib.Path(__file__).resolve().parent.parent; GB = ambil("--gambar"); POTRET = "--akar" in A
KASUS = {"gelap": (393, 852, "dark"), "terang": (393, 852, "light"), "sempit": (320, 568, "dark"), "lebar": (1024, 768, "light")}; PILIH = [a for a in A if a in KASUS] or list(KASUS)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
sv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(H, directory=str(AKAR))); threading.Thread(target=sv.serve_forever, daemon=True).start(); D = f"http://127.0.0.1:{sv.server_port}/kolam/"
ME = {"phone": "081200000001", "nickname": "Rina", "show_on_board": True, "inv": {}, "ever": [], "pity_sr": 0, "pity_ur": 0, "bank": 2, "trx": 3, "spent": 90000, "exchanged": 40, "ex_month": 40, "skins": [], "vouchers": []}
PRODUK = [{"id": i, "name": n, "price": h, "points": p} for i, n, h, p in [(20, "Struk Kenangan 80 mm", 10000, 15), (7, "Struk Kenangan 58 mm", 8000, 10), (16, "Struk Hidup 80 mm", 12000, 20), (21, "Struk Hidup 58 mm", 10000, 15), (26, "Strip Foto Kembar", 28000, 45), (8, "Strip Foto", 18000, 30), (24, "Foto 4R", 28000, 45)]]  # yang termurah sengaja tidak di depan
b64 = lambda o: base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip("="); U = {"id": "00000000-0000-4000-8000-000000000001", "aud": "authenticated", "role": "authenticated", "email": "081200000001@member.tjapduakoi.id", "phone": "", "app_metadata": {}, "user_metadata": {}}
SESI = {"access_token": b64({"alg": "HS256", "typ": "JWT"}) + "." + b64({"sub": U["id"], "role": "authenticated", "aud": "authenticated", "exp": int(time.time()) + 86400}) + ".tiruan", "refresh_token": "r", "token_type": "bearer", "expires_in": 86400, "expires_at": int(time.time()) + 86400, "user": U}
gagal = 0
def cek(ok, t):
    global gagal
    print(("lolos  " if ok else "GAGAL  ") + t, flush=True); gagal += not ok
def buka(b, l, t, tema, tab, produk=PRODUK, masuk=True, booth=200):
    c = b.new_context(viewport={"width": l, "height": t}, color_scheme=tema, has_touch=True, is_mobile=l < 700, device_scale_factor=2 if GB else 1, service_workers="block")
    if masuk: c.add_init_script("localStorage.setItem('kolamkoi-auth'," + json.dumps(json.dumps(SESI)) + ")")
    def jawab(r):
        u = r.request.url; x = "null"; st = 200
        if "/rpc/kk_me" in u: x = json.dumps(ME)
        elif "/rpc/kk_tiket_saya" in u: x = "null"
        elif "/rpc/booth_member" in u: st = booth; x = json.dumps({"bank": 2, "tickets": [], "pay": {"enabled": True, "points": True, "qris": True, "price_points": 8, "price_rupiah": 8000}, "produk": produk}) if st == 200 else '{"message":"x"}'
        elif "/auth/v1/user" in u: x = json.dumps(U)
        r.fulfill(status=st, content_type="application/json", body=x, headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*"})
    c.route("**/*supabase.co/**", jawab); g = c.new_page(); g.galat = []; g.on("pageerror", lambda e: g.galat.append(str(e)[:160]))
    g.goto(f"{D}?tab={tab}"); g.wait_for_selector("#rak-game .rak-kartu" if tab == "game" else ".foto-booth", timeout=15000); g.wait_for_timeout(900); return c, g
UKUR = """()=>{const l=document.documentElement.clientWidth,p=[];document.querySelectorAll('#app *').forEach(e=>{const r=e.getBoundingClientRect();if(!r.width||e.closest('.geser-bingkai,.rak-geser,svg'))return;if(r.right>l+1||r.left<-1)if(!e.closest('.air-hero,.hero,.top,[aria-hidden]'))p.push(e.className||e.tagName);if(e.children.length===0&&e.textContent.trim()&&parseFloat(getComputedStyle(e).fontSize)<13.9&&e.closest('.rak,.jenis-cetak,.rak-bingkai'))p.push('huruf '+e.textContent.slice(0,20))});
return {luber:document.documentElement.scrollWidth-l,p:[...new Set(p)].slice(0,6)}}"""
MUAT = "async()=>{const a=[...document.querySelectorAll('#app img')];a.forEach(i=>i.loading='eager');await Promise.all(a.map(i=>i.decode().catch(()=>0)));return a.filter(i=>!i.naturalWidth).map(i=>i.src)}"
with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge")
    for k in PILIH:
        l, t, tema = KASUS[k]
        for tab in ("game", "foto"):
            c, g = buka(b, l, t, tema, tab); rusak = g.evaluate(MUAT)
            if GB: GB.mkdir(parents=True, exist_ok=True); g.screenshot(path=str(GB / f"{tab}-{k}.png")); g.add_style_tag(content="nav.tabs{display:none!important}"); g.screenshot(path=str(GB / f"{tab}-{k}-utuh.png"), full_page=True)
            if POTRET: c.close(); continue
            u = g.evaluate(UKUR); cek(not rusak and u["luber"] <= 0 and not u["p"] and not g.galat, f"{k} {tab}: gambar rusak {rusak}, luber {u}, error {g.galat}")
            if tab == "game":
                kt = g.evaluate("()=>{const q=s=>document.querySelector(s),b=q('.tiket-tanya'),a=q('#tiket-arti'),r=q('.tiket-main').getBoundingClientRect(),i=q('.rak-pil').getBoundingClientRect().top,awal=a.hidden,y=b.getBoundingClientRect(),z=q('#tiket-kode').getBoundingClientRect();b.click();const buka=!a.hidden&&b.getAttribute('aria-expanded')==='true';b.click();const ki=q('#tiket-kode');ki.value='MWHD-2846';const muat=ki.scrollWidth<=ki.clientWidth;ki.value='';return {muat,tinggi:Math.round(r.height),pil:Math.round(i),awal,buka,tutup:a.hidden,tombol:y.width,isian:Math.round(z.width)}}")
                cek(kt["awal"] and kt["buka"] and kt["tutup"] and kt["tinggi"] < 110 and kt["tombol"] >= 44 and kt["muat"], f"{k} game: tiket satu baris, penjelasan di tanda tanya {kt}")
                h = g.evaluate("()=>({kel:[...document.querySelectorAll('.rak-kel h3')].map(x=>x.textContent),ubin:document.querySelectorAll('.rak-ubin').length,besar:document.querySelectorAll('.rak-besar').length,tanpa:[...document.querySelectorAll('.rak-ubin')].filter(x=>!x.querySelector('.rak-cara').textContent.trim()).length,tinggi:Math.min(...[...document.querySelectorAll('#rak-game a,#rak-game button')].map(x=>x.getBoundingClientRect().height))})")
                cek(h["kel"] == ["Papan", "Teka-teki", "Kartu", "Tebak peran", "Mahjong"] and h["ubin"] == 21 and h["besar"] == 1 and not h["tanpa"] and h["tinggi"] >= 44, f"{k} game: kelompok dan 21 game lengkap, urutan tetap {h}")
                g.locator('[data-rak-pil="Mahjong"]').click(); cek(g.locator(".rak-ubin").evaluate_all("a=>a.map(x=>x.getAttribute('href'))") == ["mahjong/", "mahjong4/"], f"{k} game: saring Mahjong berisi dua pintu")
            else:
                cek(g.locator(".jenis-cetak b").all_inner_texts() == ["Struk Kenangan", "Struk Hidup", "Strip Foto", "Foto 4R"] and [x.replace("Mulai ", "") for x in g.locator(".cetak-harga").all_inner_texts()] == ["Rp8.000 atau 10 poin", "Rp10.000 atau 15 poin", "Rp18.000 atau 30 poin", "Rp28.000 atau 45 poin"], f"{k} foto: empat jenis dengan harga dan poin terendah tiap kelompok")
                cek(g.locator(".geser-bingkai li").count() == 8 and g.locator("[data-ke-booth]").count() == 1 and g.locator('.foto-booth a[href="../booth/bayar/"]').count() == 1, f"{k} foto: rak bingkai ada, dua tombol lama tetap")
            c.close()
    if not POTRET and "gelap" in PILIH:
        c, g = buka(b, 393, 852, "dark", "foto", produk=[dict(x, price=x["price"] + 1000, points=x["points"] + 2) for x in PRODUK]); cek(g.locator(".cetak-harga").all_inner_texts() == ["Mulai Rp9.000 atau 12 poin", "Mulai Rp11.000 atau 17 poin", "Mulai Rp19.000 atau 32 poin", "Mulai Rp29.000 atau 47 poin"], "foto: angka diubah di server, layar ikut berubah"); c.close()
        c, g = buka(b, 393, 852, "dark", "foto", produk=PRODUK[:4]); cek(g.locator(".jenis-cetak b").all_inner_texts() == ["Struk Kenangan", "Struk Hidup"], "foto: yang tidak dijual tidak tampil"); c.close()
        c, g = buka(b, 393, 852, "dark", "foto", booth=500); cek(g.locator(".jenis-cetak li").count() == 4 and "Mulai" not in g.locator(".jenis-cetak").inner_text() and not g.galat, "foto: server gagal, jenis tetap tampil tanpa harga"); c.close()
        c, g = buka(b, 393, 852, "dark", "game", masuk=False); cek(g.locator(".rak-ubin").count() == 19 and "Mahjong" not in g.locator("#rak-game").inner_text(), "game: tamu melihat 19 game, tanpa judul Mahjong kosong"); c.close()
    b.close()
print("SEMUA LULUS" if not gagal else f"{gagal} GAGAL"); sys.exit(bool(gagal))
