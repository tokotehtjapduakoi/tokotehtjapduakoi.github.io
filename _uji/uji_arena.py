# Uji layar arena dunia (game-bersama/arena.js) di semua game. Halaman asli, Supabase ditiru kosong, ?capuji=100 membuka semua arena.
# python _uji/uji_arena.py potret <folder> <lebar> <tinggi> <dark|light> <arena,...> [game,...]   satu gambar per game per arena
# python _uji/uji_arena.py cek [game,...] [lebar tinggi tema]                                                     galat, lebar, ketukan, momen, mode ringan
import json, pathlib, subprocess, sys, time
from playwright.sync_api import sync_playwright

AKAR = pathlib.Path(__file__).resolve().parent.parent
PORT = 8870 + int(time.time() * 10) % 90
# game: (kunci arena, tombol mulai, bingkai, isi yang harus bisa diketuk)
GAME = {"dam": ("dm", "komputer", ".dm-bingkai", ".dm-sel"), "catur": ("ct", "komputer", ".ct-bingkai", ".ct-sel"), "balik-kartu": ("bk", "komputer", ".bk-bingkai", ".bk-sel"),
        "empat-sejajar": ("es", "komputer", ".es-bingkai", ".es-kol"), "lima-lampion": ("ll", "komputer", ".ll-bingkai", ".ll-sel"), "petak-kolam": ("pk", "komputer", ".pk-bingkai", ".pk-garis"),
        "congklak": ("ck", "komputer", ".ck-papan", ".ck-lubang"), "pasangan": ("psg", "mulai", ".psg-papan", ".psg-papan button"), "ular-tangga": ("ut", "komputer", ".ut-papan", ""),
        "ludo": ("ld", "komputer", ".ld-papan", ""), "sudoku": ("sd", "mulai", ".sd-bingkai", ".sd-bingkai button"), "perang-kapal": ("prk", "komputer", ".prk-bingkai", ".prk-bingkai button"),
        "juragan-mahakam": ("jm", "mulai", ".jm-bingkai", ".jm-bingkai button"), "solitaire": ("sl", "mulai", ".sl-bingkai", ".sl-bingkai button"), "cangkulan": ("ck", "mulai", ".ck-bingkai", ".ck-bingkai button"),
        "gaple": ("gp", "mulai", ".gp-bingkai", ".gp-bingkai button"), "jendral": ("jd", "mulai", ".jd-bingkai", ".jd-bingkai button"), "warna-kedai": ("wk", "mulai", ".wk-bingkai", ".wk-bingkai button")}
TUTOR = "for(const x of ['dm','es','ct','jd','ld','bk','ll','psg','pk','sl','sd','ut','ck','gp','wk','jm','prk'])localStorage.setItem(x+'-tutor','1');localStorage.setItem('jm-papan','\"datar\"');"  # Juragan: arena hanya ada di papan datar


def buka(br, game, arena, lebar=390, tinggi=844, tema="dark", siap="", mulai=True, **lain):
    k, tombol, bingkai, _ = GAME[game]
    ctx = br.new_context(viewport={"width": lebar, "height": tinggi}, color_scheme=tema, has_touch=True, **lain)
    ctx.add_init_script(TUTOR + f"localStorage.setItem('{k}-arena',JSON.stringify('{arena}'));localStorage.setItem('kk-game-bisu','1');" + siap)
    ctx.route("**/*supabase.co/**", lambda r: r.fulfill(status=200, content_type="application/json", body="[]", headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*"}))
    pg = ctx.new_page(); pg.galat = []
    pg.on("console", lambda m: m.type == "error" and pg.galat.append(m.text)); pg.on("pageerror", lambda e: pg.galat.append("PAGE " + str(e)))
    pg.goto(f"http://127.0.0.1:{PORT}/kolam/{game}/?capuji=100"); pg.wait_for_selector(".gm-lobi"); pg.wait_for_timeout(400)
    pg.evaluate("Gerak.ringan=()=>false;document.documentElement.classList.toggle('gm-ringan',GameRangka.ringan())")  # laptop sibuk bisa memicu mode ringan otomatis: yang diuji di sini mode penuh
    if not mulai: return pg
    b = pg.locator(f"[data-aksi={tombol}]:visible"); b.first.click(); pg.wait_for_selector(bingkai); pg.wait_for_timeout(300)
    return pg


def potret(br, folder, lebar, tinggi, tema, arena, game):
    f = pathlib.Path(folder); f.mkdir(parents=True, exist_ok=True)
    for g in game:
        for a in arena:
            pg = buka(br, g, a, lebar, tinggi, tema); pg.wait_for_timeout(1900); pg.screenshot(path=str(f / f"{g}-{a}.png"))
            if pg.galat: print("GALAT", g, a, pg.galat[:2])
            pg.context.close()


def jalan(kerja):
    web = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "--bind", "127.0.0.1"], cwd=AKAR, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        time.sleep(1)
        with sync_playwright() as p:
            br = p.chromium.launch(channel="msedge"); kerja(br); br.close()
    finally: web.kill()


DUNIA = ["kolam", "lampion", "daun", "riak", "emas"]
# Ketukan: di tengah tiap tombol papan, elemen teratas harus tombol itu sendiri atau isi game, bukan hiasan arena.
PERIKSA = """async ([sel, dunia]) => {
  const B = GameRangka.Bunyi, tidur = ms => new Promise(r => setTimeout(r, ms)), h = [], w = () => document.querySelector(sel);
  const tombol = () => [...w().querySelectorAll('button,[role=button],[role=gridcell]')].filter(b => b.getClientRects().length && getComputedStyle(b).visibility !== 'hidden');
  const lebar = () => tombol().map(b => [b.offsetWidth, b.offsetHeight]);
  GameArena.atur(null); await tidur(60); const l0 = lebar(), kotak0 = w().getBoundingClientRect().width;
  for (const d of dunia) {
    GameArena.atur(d, sel, {}); await tidur(2600);
    const o = { d, pasang: w().dataset.dunia === d, geser: document.documentElement.scrollWidth - innerWidth, kecil: 0, tutup: 0, n: 0 };
    lebar().forEach((x, i) => { if (l0[i] && (x[0] < l0[i][0] - .6 || x[1] < l0[i][1] - .6)) o.kecil++; }); o.kotak = Math.round(w().getBoundingClientRect().width - kotak0);
    w().scrollIntoView({ block: 'center' });
    for (const b of tombol()) { const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; if (y < 0 || y > innerHeight || x < 0 || x > innerWidth) continue; o.n++; const e = document.elementFromPoint(x, y); if (e && e.closest('.dn')) o.tutup++; }
    const P = () => document.querySelectorAll('.dn-p').length; o.kalah = -P(); B.kalah(); o.kalah += P(); o.detik = -P(); B.taruh(1, "detik"); o.detik += P(); B.taruh(1); o.langkah = P() + document.querySelectorAll('.dn-on').length; B.bagus(); o.besar = P(); B.menang(); o.menang = P(); o.geser = Math.max(o.geser, document.documentElement.scrollWidth - innerWidth);
    for (let i = 0; i < 40; i++) B.taruh(i), B.bagus(); o.puncak = P(); h.push(o);
    if (d === dunia[0]) { await tidur(700); const g = w(), k = g.cloneNode(true); k.querySelectorAll('.dn').forEach(x => x.remove()); k.removeAttribute('data-dunia'); g.replaceWith(k); await tidur(60); o.ulang = w() === k && k.dataset.dunia === d && k.querySelectorAll(':scope>.dn').length === 2; k.replaceWith(g); await tidur(60); o.ulang = o.ulang && g.querySelectorAll(':scope>.dn').length === 2; }
  }
  await tidur(5200); const sisa = document.querySelectorAll('.dn-p').length;
  document.documentElement.classList.add('gm-ringan'); await tidur(60); const gerak = [...document.querySelectorAll('.dn')].flatMap(e => e.getAnimations({ subtree: true })).filter(a => a.playState === 'running' && !(a instanceof CSSTransition)).length;
  document.documentElement.classList.remove('gm-ringan'); GameArena.atur(null); return { h, sisa, gerak, lepas: !document.querySelector('.dn,[data-dunia]') };
}"""


def cek(br, game, lebar=390, tinggi=844, tema="dark"):
    gagal = 0
    for g in game:
        pg = buka(br, g, "kolam", lebar, tinggi, tema); pg.wait_for_function("window.GameArena"); r = pg.evaluate(PERIKSA, [GAME[g][2], DUNIA]); salah = []
        for o in r["h"]:
            if not o["pasang"] or o["geser"] > 0 or o["kecil"] or o["tutup"] or o["kotak"] or o["kalah"] or o["detik"] or not o["langkah"] or not o["besar"] or not o["menang"] or o["puncak"] > 34 or o.get("ulang") is False: salah.append(o)
        if r["sisa"] or r["gerak"] or not r["lepas"]: salah.append({k: r[k] for k in ("sisa", "gerak", "lepas")})
        if pg.galat: salah.append(pg.galat[:3])
        gagal += bool(salah); print("GAGAL" if salah else "ok   ", g, lebar, tema, "tombol diperiksa", sum(o["n"] for o in r["h"]), salah or "", flush=True); pg.context.close()
        pg = buka(br, g, "emas", lebar, tinggi, tema, reduced_motion="reduce"); pg.wait_for_function("window.GameArena"); pg.wait_for_timeout(300)
        n = pg.evaluate("GameRangka.Bunyi.taruh(1);GameRangka.Bunyi.menang();[document.querySelectorAll('.dn-p').length,document.querySelectorAll('.dn').length,[...document.querySelectorAll('.dn')].flatMap(e=>e.getAnimations({subtree:true})).length]")
        if n[0] or n[1] != 2 or n[2] or pg.galat: gagal += 1; print("GAGAL", g, "kurangi gerakan", n, pg.galat[:2], flush=True)
        pg.context.close()
    print("SEMUA LULUS" if not gagal else f"{gagal} GAGAL"); return gagal


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[0] == "potret": jalan(lambda br: potret(br, a[1], int(a[2]), int(a[3]), a[4], a[5].split(","), a[6].split(",") if len(a) > 6 else GAME))
    if a[0] == "cek": jalan(lambda br: cek(br, a[1].split(",") if len(a) > 1 else GAME, *([int(a[2]), int(a[3]), a[4]] if len(a) > 4 else [])))
