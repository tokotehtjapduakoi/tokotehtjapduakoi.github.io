# Uji layar arena dunia (game-bersama/arena.js) di semua game. Halaman asli, Supabase ditiru kosong, ?capuji=100 membuka semua arena.
# python _uji/uji_arena.py potret <folder> <lebar> <tinggi> <dark|light> <arena,...> [game,...]   satu gambar per game per arena
# python _uji/uji_arena.py cek [game,...]                                                          galat, lebar, ketukan, momen, mode ringan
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
TUTOR = "for(const x of ['dm','es','ct','jd','ld','bk','ll','psg','pk','sl','sd','ut','ck','gp','wk','jm','prk'])localStorage.setItem(x+'-tutor','1');"


def buka(br, game, arena, lebar=390, tinggi=844, tema="dark", siap="", **lain):
    k, mulai, bingkai, _ = GAME[game]
    ctx = br.new_context(viewport={"width": lebar, "height": tinggi}, color_scheme=tema, has_touch=True, **lain)
    ctx.add_init_script(TUTOR + f"localStorage.setItem('{k}-arena',JSON.stringify('{arena}'));localStorage.setItem('kk-game-bisu','1');" + siap)
    ctx.route("**/*supabase.co/**", lambda r: r.fulfill(status=200, content_type="application/json", body="[]", headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*"}))
    pg = ctx.new_page(); pg.galat = []
    pg.on("console", lambda m: m.type == "error" and pg.galat.append(m.text)); pg.on("pageerror", lambda e: pg.galat.append("PAGE " + str(e)))
    pg.goto(f"http://127.0.0.1:{PORT}/kolam/{game}/?capuji=100"); pg.wait_for_selector(".gm-lobi"); pg.wait_for_timeout(400)
    b = pg.locator(f"[data-aksi={mulai}]:visible"); b.first.click(); pg.wait_for_selector(bingkai); pg.wait_for_timeout(300)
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


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[0] == "potret": jalan(lambda br: potret(br, a[1], int(a[2]), int(a[3]), a[4], a[5].split(","), a[6].split(",") if len(a) > 6 else GAME))
