"""Kolam: "Tunjukkan ke kasir" (QR + kode 2 menit) dan nota hasil scan yang menunggu ditarik. Supabase ditiru, data karangan.
Pakai: python _uji/uji_kolam_kartu.py [folder gambar]"""
import json, pathlib, socket, subprocess, sys
from playwright.sync_api import sync_playwright
AKAR = pathlib.Path(__file__).resolve().parent.parent; GB = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
mem = (AKAR / "_uji/uji_poles_member.py").read_text(encoding="utf8"); ns = {}; exec("import json\n" + mem[mem.index("INV = "):mem.index("def tepi")], ns)
s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
srv = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1", "-d", str(AKAR)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
gagal = []
def cek(ok, t):
    print("lolos " if ok else "GAGAL ", t, flush=True)
    if not ok: gagal.append(t)
KODE = "ABCDE23456"; TOKEN = "KOI:" + "9f3a71c2d85e4b06" * 2
# jawaban bisa diganti di tengah uji lewat window.__J; __L = nama yang dipanggil
SISIP = "window.__L=[];window.__J={};(()=>{const c=window.supabase.createClient;window.supabase.createClient=(...a)=>{const k=c(...a),r=k.rpc;k.rpc=async(n,p)=>{window.__L.push([n,p]);if(n in window.__J){const v=window.__J[n];return v&&v.galat?{data:null,error:{message:v.galat}}:{data:v,error:null}}return r(n,p)};return k}})();"
try:
    with sync_playwright() as p:
        b = p.chromium.launch(channel="msedge")
        def buka(menunggu, lebar=390, tinggi=844, hadiah=None):
            d = ns["data"](nickname="Rina", ref_code="RINA-7KQ", can_use_ref=True) if hadiah else ns["data"](nickname="Rina"); d["kk_nota_menunggu"] = menunggu; d["kk_kartu_buat"] = {"token": TOKEN, "kode": "7KQ4MD", "detik": 120}
            c = b.new_context(viewport={"width": lebar, "height": tinggi}, device_scale_factor=2, has_touch=True, reduced_motion="reduce"); c.route("**/*", lambda r: r.continue_() if "127.0.0.1" in r.request.url else r.abort()); c.add_init_script((ns["JS"] % json.dumps(d)).replace("from:()=>", "from:tb=>").replace("data:[]", "data:tb==='kk_settings'?" + json.dumps(hadiah) + ":[]") + ";" + SISIP)
            g = c.new_page(); g.clock.install(); g.set_default_timeout(9000); g.galat = []; g.on("pageerror", lambda e: g.galat.append(str(e))); g.goto(f"http://127.0.0.1:{port}/kolam/?channel=palsu", wait_until="load"); g.wait_for_selector(".wallet"); return g
        def akun(g): g.locator("nav.tabs button").nth(6).click(); g.wait_for_timeout(400)
        def foto(g, n):
            cek(g.evaluate("document.documentElement.scrollWidth<=innerWidth"), n + ": tidak melebar"); cek(not g.galat, f"{n}: tanpa galat {g.galat[:1]}")
            if GB: GB.mkdir(parents=True, exist_ok=True); g.screenshot(path=str(GB / (n + ".png")))
        n = lambda g, f: g.evaluate("f=>window.__L.filter(x=>x[0]===f).length", f)
        for mati in (None, {"nyala": False, "nota": []}):
            g = buka(mati); akun(g); cek(g.locator("#mk-buka").count() == 0 and g.locator(".km").count() == 1, "mati atau belum dipasang: tanpa tombol"); g.context.close()
        for lebar, tinggi in ((390, 844), (360, 640)):
            g = buka({"nyala": True, "nota": []}, lebar, tinggi); akun(g); cek(g.locator(".nota-scan").count() == 0, "tanpa nota: tanpa kartu nota"); g.locator("#mk-buka").scroll_into_view_if_needed(); foto(g, f"akun-{lebar}"); g.locator("#mk-buka").click(); g.locator(".mk-qr svg").wait_for()
            cek(g.locator(".mk-kode").inner_text() == "7KQ 4MD", "kode pendek terbaca"); g.wait_for_timeout(300); foto(g, f"kartu-{lebar}"); x = g.locator(".mk-qr").bounding_box(); cek(g.evaluate("(()=>{const k=document.querySelector('.mk-penuh .km'),t=k.querySelector('.km-lagi').getBoundingClientRect(),r=k.getBoundingClientRect();return t.bottom<=r.bottom&&k.scrollHeight<=k.clientHeight+1})()"), "tulisan bawah kartu utuh"); cek(x["width"] >= 200 and x["y"] >= 0 and x["y"] + x["height"] <= tinggi, "QR utuh di layar")
            try: import cv2, numpy, zxingcpp; q = [t.text for t in zxingcpp.read_barcodes(cv2.imdecode(numpy.frombuffer(g.locator(".mk-qr").screenshot(), numpy.uint8), 1))]; cek(q == [TOKEN], "QR terbaca pemindai")
            except ImportError: print("dilewati: pembaca QR tidak ada di sini")
            cek(n(g, "kk_kartu_buat") == 1, "satu kartu"); g.clock.run_for(60000); cek(n(g, "kk_kartu_buat") == 1 and 40 < float(g.locator(".mk-penuh .km-sungai").evaluate("e=>e.style.getPropertyValue('--p')")) < 60, "separuh waktu: koi di tengah"); g.clock.run_for(60000); g.wait_for_timeout(200); cek(n(g, "kk_kartu_buat") == 2, "ganti sendiri sebelum habis")
            g.evaluate("window.__J.kk_kartu_buat={galat:'TypeError: Failed to fetch'}"); g.clock.run_for(119000); g.wait_for_timeout(200); cek("Tidak ada sinyal" in g.locator(".mk-penuh").inner_text() and g.locator(".mk-qr svg").count() == 0, "tanpa sinyal: QR lama tidak dibiarkan"); g.evaluate("delete window.__J.kk_kartu_buat"); g.clock.run_for(9000); g.wait_for_timeout(200); cek(g.locator(".mk-qr svg").count() == 1, "sinyal kembali: QR kembali")
            g.keyboard.press("Escape"); g.wait_for_timeout(200); cek(g.locator("dialog").count() == 0 and g.evaluate("document.activeElement.id") == "mk-buka", "Escape menutup, fokus kembali"); k = n(g, "kk_kartu_buat"); g.clock.run_for(5000); cek(n(g, "kk_kartu_buat") == k, "sesudah ditutup berhenti membuat kartu")
            g.evaluate("k=>window.__J.kk_nota_menunggu={nyala:true,nota:[{kode:k,total:35000}]}", KODE); g.clock.run_for(11000); g.wait_for_timeout(300); cek("35.000" in g.locator(".nota-scan").inner_text(), "nota masuk: pindah ke Tarik"); g.evaluate("scrollTo(0,0)"); foto(g, f"nota-{lebar}")
            g.evaluate("window.__J.kk_claim_code={status:'used',mine:true};window.__J.kk_nota_menunggu={nyala:true,nota:[]}"); g.locator("[data-ns]").click(); g.wait_for_timeout(500); cek(g.evaluate("window.__L.filter(x=>x[0]==='kk_claim_code').map(x=>x[1].p_code)") == ["ABCDE-23456"], "Tarik memakai pintu klaim yang sama"); cek(g.locator(".nota-scan").count() == 0, "sesudah ditarik kartunya hilang"); cek(not g.galat, f"tanpa galat {g.galat[:1]}"); g.context.close()
        # Ajak Teman: nama hadiah mengikuti kk_settings (dulu "es teh" dan "Struk Kenangan" tertulis tetap di kartu dan pesan WhatsApp)
        from urllib.parse import unquote
        for teman in ("Mochi hijau", ""):
            g = buka(None, hadiah={"ajak_hadiah_teman": teman, "ajak_hadiah_pengajak": "Gantungan <koi>"})
            L = g.locator(".dapat").all_inner_texts(); W = unquote(g.locator("#rwa").get_attribute("href"))
            cek(len(L) == 2 and all("Gantungan <koi>" in x and ("Mochi hijau" in x) == bool(teman) for x in L) and ("Mochi hijau" in W) == bool(teman) and "es teh" not in W.lower(), f"hadiah ajak ikut pengaturan (teman: {teman or 'kosong'})")
            g.context.close()
        b.close()
finally: srv.kill()
print("SEMUA LULUS" if not gagal else f"{len(gagal)} GAGAL: {gagal}"); sys.exit(bool(gagal))
