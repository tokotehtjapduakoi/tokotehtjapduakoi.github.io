"""Yang utama terlihat dulu: Menu di beranda, janji pesan online = sakelar, ajakan Pasang tidak menutup apa pun, kotak kode di layar pertama Kolam.
Server dijawab tiruan, akun karangan.   python _uji/uji_ux_depan.py [--akar FOLDER_LAIN]"""
import json, pathlib, sys
A = sys.argv[1:]; akar = pathlib.Path(A[A.index("--akar") + 1]).resolve() if "--akar" in A else pathlib.Path(__file__).resolve().parent.parent
s = (pathlib.Path(__file__).resolve().parent / "uji_foto_game.py").read_text(encoding="utf-8"); sys.argv = ["x"]
exec(s[:s.index("with sync_playwright() as p:")].replace("pathlib.Path(__file__).resolve().parent.parent", "akar"))
B = D.replace("/kolam/", "/"); IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1"
CAP = {"aktif": True, "cap": 4, "kartu": 0, "target": 10, "min": 20000, "hadiah": "Teh Tarik SIZE M gratis"}
KOTAK = "s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return {atas:Math.round(r.top),bawah:Math.round(r.bottom),layar:innerHeight}}"
with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge")
    def layar(l, t, online, masuk=False, gerak="reduce"):
        c = b.new_context(viewport={"width": l, "height": t}, has_touch=True, is_mobile=True, service_workers="block", user_agent=IOS, reduced_motion=gerak)
        c.add_init_script("if(window.DeviceOrientationEvent)DeviceOrientationEvent.requestPermission=()=>Promise.resolve('denied')")
        if masuk: c.add_init_script("localStorage.setItem('kolamkoi-auth'," + json.dumps(json.dumps(SESI)) + ")")
        def jawab(r):
            u = r.request.url; x = None; st = 200
            if "/rpc/pos_pesan_online" in u: x = online; st = 500 if online == "gagal" else 200
            elif "/rpc/isi_baca" in u: x = {"isi": {"toko": {"segera": isinstance(online, dict) and online.get("segera", False)}}}  # toko sudah buka: ajakan pesan dan libur berlaku lagi
            elif masuk and "/rpc/kk_me" in u: x = ME
            elif masuk and "/rpc/kk_cap_saya" in u: x = CAP
            elif "/auth/v1/user" in u: x = U
            r.fulfill(status=st, content_type="application/json", body=json.dumps(x), headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*"})
        c.route("**/*", lambda r: r.continue_() if r.request.url.startswith((B, "data:", "blob:")) else r.abort()); c.route("**/*supabase.co/**", jawab)
        g = c.new_page(); g.galat = []; g.on("pageerror", lambda e: g.galat.append(str(e)[:160])); g.clock.install(time="2026-12-29T19:30:00+08:00"); return c, g
    for (l, t), online, teks in (((320, 568), {"buka": True}, "Pesan & bayar QRIS dari HP"), ((393, 660), {"buka": False, "sebab": "ditutup"}, "Lihat menu, pesan di karavan"), ((820, 1180), {"buka": False, "sebab": "libur", "libur_sampai": "2027-01-02"}, "Lihat menu dan harga"), ((393, 760), {"buka": False, "sebab": "libur", "libur_sampai": "2027-01-02", "segera": True}, "Lihat menu dan harga"), ((393, 760), {"buka": True, "segera": True}, "Lihat menu dan harga"), ((1180, 820), "gagal", "Lihat menu dan harga")):
        c, g = layar(l, t, online); g.goto(B); g.clock.run_for(3000); g.wait_for_timeout(700)
        m = g.evaluate(KOTAK, ".card--utama"); sub = g.locator(".card--utama .card__sub").inner_text(); jam = g.locator(".jam-hidup").inner_text()
        urut = g.evaluate("()=>{const y=s=>{const e=document.querySelector(s);return e?e.getBoundingClientRect().top:1e6};return y('.card--utama')<Math.min(y('.lokasi-atas'),y('.tombol-miring'),y('.papan-kapur'))||innerWidth>=1000}")
        cek(m["bawah"] <= m["layar"] and urut, f"beranda {l}x{t}: Menu & pesan utuh di layar pertama, sebelum lokasi, papan, dan efek miring {m}")
        cek(sub == teks and (jam == "Libur sampai 2 Januari") == (isinstance(online, dict) and online.get("sebab") == "libur"), f"beranda {l}x{t}: janji sama dengan sakelar ({sub!r}, {jam!r})")
        cek(g.evaluate("document.documentElement.scrollWidth<=innerWidth") and not g.galat, f"beranda {l}x{t}: tidak luber, tanpa error {g.galat}"); c.close()
    c, g = layar(393, 760, {"buka": True}, gerak="no-preference"); g.goto(B); g.clock.run_for(3000); g.wait_for_timeout(700)
    m = g.evaluate(KOTAK, ".card--utama"); g.locator(".tombol-miring").scroll_into_view_if_needed(); g.clock.run_for(2000); g.wait_for_timeout(1200)  # sapaan selesai muncul dulu
    q = [g.evaluate(KOTAK, x) for x in (".sapa", ".tombol-miring")]; cek(q[1] and q[1]["atas"] >= q[0]["bawah"] and q[1]["bawah"] - q[1]["atas"] >= 44, f"beranda iPhone: tombol efek miring ada, di bawah sapaan {q}")
    cek(m["bawah"] <= m["layar"], f"beranda iPhone, efek penuh: Menu & pesan utuh {m}"); c.close()
    # Kaki: warna body (dipakai Safari iPhone di belakang bilah bawah) krem di atas halaman, sewarna air saat kolam kaki terlihat.
    c, g = layar(393, 760, {"buka": True}); g.goto(B); g.clock.run_for(3000); g.wait_for_timeout(700); W = "getComputedStyle(document.body).backgroundColor"; w = [g.evaluate(W)]
    for y in (1e6, 1e6, 0): g.evaluate("y=>scrollTo({top:y,behavior:'instant'})", y); g.wait_for_timeout(600); w.append(g.evaluate(W))
    cek(w[0] == w[3] == "rgb(246, 239, 223)" and w[2] == "rgb(8, 44, 30)", f"beranda: ruang di belakang bilah bawah menyatu dengan air kaki {w}")
    cek(g.evaluate("[...document.querySelectorAll('.kaki a,.kaki button')].every(x=>{const r=x.getBoundingClientRect();return r.width>=44&&r.height>=44})"), "beranda: tautan dan tombol di kaki minimal 44 px"); c.close()
    for (l, t), masuk in (((320, 568), False), ((320, 568), True), ((393, 760), True), ((820, 1180), True)):
        c, g = layar(l, t, None, masuk); g.goto(D); g.wait_for_selector("#go" if masuk else "#app .hero, #app h1", timeout=15000); g.clock.run_for(4000); g.wait_for_timeout(500)
        g.wait_for_selector("#pasang-app", state="attached", timeout=5000)
        if masuk: k, n = g.evaluate(KOTAK, "#go"), g.evaluate(KOTAK, "#tabs"); cek(k["bawah"] <= n["atas"], f"kolam {l}x{t}: tombol kode terlihat di atas bilah tab {k}")
        cek(g.evaluate("()=>{const a=document.getElementById('app').getBoundingClientRect(),p=document.getElementById('pasang-app').getBoundingClientRect();return p.top>=a.bottom-1}"), f"kolam {l}x{t}: ajakan Pasang di bawah isi, tidak menutup judul")
        g.evaluate("scrollTo(0,document.documentElement.scrollHeight)"); g.wait_for_timeout(300)
        r = g.evaluate("()=>{const p=document.getElementById('pasang-app').getBoundingClientRect(),t=document.getElementById('tabs'),a=t.hidden?innerHeight:t.getBoundingClientRect().top;return [Math.round(p.bottom),Math.round(a)]}")
        cek(r[0] <= r[1], f"kolam {l}x{t}: ajakan Pasang tidak tertutup bilah tab {r}")
        g.locator("#pasang-app [data-nanti]").click(); cek(g.locator("#pasang-app").count() == 0 and not g.galat, f"kolam {l}x{t}: bisa ditutup, tanpa error {g.galat}"); c.close()
    b.close()
print("SEMUA LULUS" if not gagal else f"{gagal} GAGAL"); sys.exit(bool(gagal))
