# Kelancaran arena dibanding papan bawaan: python _uji/uji_arena_lancar.py [game] [masuk|layar]. CPU diperlambat 4x, tiap keadaan 3 kali 4 detik bergantian; satu langkah tiap 0,6 detik.
import statistics, sys
import uji_arena as U

UKUR = """async (aktif) => { const t = []; let a = performance.now(), jalan = true; const f = n => { t.push(n - a); a = n; if (jalan) requestAnimationFrame(f); }; requestAnimationFrame(f);
  for (let i = 0; i < 7; i++) { GameRangka.Bunyi.taruh(i); if (i === 4) GameRangka.Bunyi.bagus(); await new Promise(r => setTimeout(r, 600)); } jalan = false; t.shift(); t.sort((x, y) => x - y); return [t.length / 4.2, t[Math.floor(t.length * .95)]]; }"""


MASUK = """([aksi]) => new Promise(ok => { const t = []; let a = performance.now(); const mulai = a; document.querySelector(`[data-aksi=${aksi}]`).click();
  const f = n => { t.push(n - a); a = n; n - mulai < 2500 ? requestAnimationFrame(f) : ok([t.length / 2.5, Math.max(...t)]); }; requestAnimationFrame(f); })"""


def masuk(br, g):
    # 2,5 detik pertama sejak tombol mulai ditekan: arena baru dipasang dan animasi masuk berjalan
    h = {d: [] for d in ["asli"] + U.DUNIA}
    for _ in range(3):
        for d in h:
            pg = U.buka(br, g, d, mulai=False); d != "asli" and pg.wait_for_function("window.GameArena"); pg.wait_for_timeout(600); h[d].append(pg.evaluate(MASUK, [U.GAME[g][1]])); pg.context.close()
    for d, x in h.items(): print(f"{g} masuk {d:8} fps {statistics.median(v[0] for v in x):5.1f} · bingkai terlama {statistics.median(v[1] for v in x):5.0f} ms")


def layar(br, g):
    # bingkai yang benar-benar digambar atau terlewat di layar (jejak devtools), tanpa memaksa utas utama bekerja di tiap bingkai: keadaan sebenarnya saat bermain
    pg = U.buka(br, g, "kolam"); pg.wait_for_function("window.GameArena"); c = pg.context.new_cdp_session(pg); ev = []; usai = []
    c.on("Tracing.dataCollected", lambda e: ev.extend(e["value"])); c.on("Tracing.tracingComplete", lambda e: usai.append(1)); c.send("Emulation.setCPUThrottlingRate", {"rate": 4})
    reaksi = "async () => { for (let i = 0; i < 7; i++) { GameRangka.Bunyi.taruh(i); if (i === 4) GameRangka.Bunyi.bagus(); await new Promise(r => setTimeout(r, 600)); } }"
    h = {d: [] for d in [None] + U.DUNIA}
    for _ in range(3):
        for d in h:
            pg.evaluate("([d,s])=>GameArena.atur(d,s,{})", [d, U.GAME[g][2]]); pg.wait_for_timeout(2800); ev.clear(); usai.clear()
            c.send("Tracing.start", {"categories": "disabled-by-default-devtools.timeline.frame,devtools.timeline.frame", "transferMode": "ReportEvents"}); pg.evaluate(reaksi); c.send("Tracing.end")
            while not usai: pg.wait_for_timeout(50)
            t = sorted(e["ts"] / 1000 for e in ev if e["name"] == "DrawFrame"); s = sorted(b - a for a, b in zip(t, t[1:])); h[d].append((len(t) / 4.2, s[int(len(s) * .95)] if s else 0, sum(x > 34 for x in s), sum(e["name"] == "DroppedFrame" for e in ev)))
    for d, x in h.items(): print(f"{g} layar {d or 'bawaan':8} digambar {statistics.median(v[0] for v in x):5.1f}/detik · 95% jarak {statistics.median(v[1] for v in x):5.1f} ms · jeda di atas 34 ms: {statistics.median(v[2] for v in x):.0f} · terlewat {statistics.median(v[3] for v in x):.0f}")


def main(br):
    if sys.argv[-1] == "layar": return layar(br, sys.argv[1])
    if sys.argv[-1] == "masuk": return masuk(br, sys.argv[1])
    g = sys.argv[1] if len(sys.argv) > 1 else "dam"; pg = U.buka(br, g, "kolam"); pg.wait_for_function("window.GameArena"); c = pg.context.new_cdp_session(pg); c.send("Performance.enable"); c.send("Emulation.setCPUThrottlingRate", {"rate": 4})
    kerja = lambda: {m["name"]: m["value"] for m in c.send("Performance.getMetrics")["metrics"]}
    h = {d: [] for d in [None] + U.DUNIA}
    for _ in range(3):
        for d in h:
            pg.evaluate("([d,s])=>GameArena.atur(d,s,{})", [d, U.GAME[g][2]]); pg.wait_for_timeout(2300); a = kerja(); r = pg.evaluate(UKUR, d); b = kerja()
            h[d].append((*r, (b["TaskDuration"] - a["TaskDuration"]) / 4.2 * 1000))
    for d, x in h.items(): print(f"{g} {d or 'bawaan':8} fps {statistics.median(v[0] for v in x):5.1f} · 95% bingkai {statistics.median(v[1] for v in x):5.1f} ms · kerja per bingkai {statistics.median(v[2] / v[0] for v in x):4.1f} ms (batas 60 Hz = 16,7; CPU 4x)")


if __name__ == "__main__": U.jalan(main)
