"""Layar pemilik Kasir di HP: judul tabel tidak patah per huruf, kotak tanggal memakai ukuran kita (bukan bawaan iPhone),
dan jam di atas layar punya alas. Hanya memuat CSS asli dengan isi contoh; tidak menyentuh database."""
import pathlib, sys
from playwright.sync_api import sync_playwright
A = pathlib.Path(__file__).resolve().parent.parent
def css(p): return (A / p).read_text(encoding="utf-8")
JUDUL = ["Nama", "Hadir", "Telat", "Libur", "Sakit", "Tidak masuk", "Kas kurang"]
ISI = [["Contoh Nama Yang Panjang Sekali", "26 hari", "12×", "4 (2 lebih)", "1", "3", "Rp1.250.000"], ["Ani", "0 hari", "0×", "0", "0", "-", "-"]]
tabel = "<div class='tabel-wrap'><table class='selisih-tabel'><thead><tr>" + "".join(f"<th>{j}</th>" for j in JUDUL) + "</tr></thead><tbody>" + \
    "".join("<tr>" + "".join(f"<td>{x}</td>" for x in r) + "</tr>" for r in ISI) + "</tbody></table></div>"
tgl = "<div class='aksi2'><label>Dari<input type='date' value='2026-12-01'></label><label>Sampai<input type='date' value='2026-12-27'></label></div><label>Jam<input type='datetime-local'></label>"
STOK = "<section class='card'><button class='stok-baris nota-baris'><span class='nama'>Teh daun <span class='lencana abu'>olahan</span> <span class='small muted'>belum di resep · hitung 19 Des, 01:43</span></span><b>10.000 g<span class='small muted'> · ≈ 125 bungkus 80 g · gudang 4.000</span></b></button></section>"
KASIR = f"<main class='app'><section class='card'><h3>Karyawan</h3>{tgl}</section><section class='card'><h3>Ringkasan</h3>{tabel}</section>{STOK}</main>"
UKUR = """() => { const patah = [];
  for (const c of document.querySelectorAll('th,td')) for (const n of c.childNodes) { const t = n.textContent; let i = 0;
    for (const k of t.split(' ')) { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + k.length); if (r.getClientRects().length > 1) patah.push(k); i += k.length + 1; } }
  const w = innerWidth, luar = [...document.querySelectorAll('.card input')].filter(e => { const a = e.getBoundingClientRect(), b = e.closest('.card').getBoundingClientRect(); return a.left < b.left || a.right > b.right; }).length;
  const st = document.querySelector('.stok-baris'), k = st && st.getBoundingClientRect(), nm = st && st.querySelector('.nama').getBoundingClientRect(), an = st && st.lastElementChild.getBoundingClientRect(), lb = st && st.querySelector('.lencana').getBoundingClientRect();
  const stok = !st || nm.left - k.left >= 10 && k.right - an.right >= 10 && nm.width >= 90 && lb.top > k.top + 4 && lb.bottom < k.bottom - 4;
  const s = getComputedStyle(document.body, '::before');
  return { stok, patah, luar, lebih: document.documentElement.scrollWidth - w, bawaan: [...document.querySelectorAll('input')].filter(e => getComputedStyle(e).appearance !== 'none').length,
    alas: s.position === 'fixed' && parseFloat(s.top) <= -60 && parseFloat(s.top) + parseFloat(s.height) >= 4 && s.backgroundColor === getComputedStyle(document.body).backgroundColor }; }"""
gagal = 0
with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge")
    for nama, gaya, isi, kelas in (("kasir", ["kasir/kasir.css", "assets/karavan/karavan.css"], KASIR, ""),
                                   ("admin", ["kolam/kolam.css", "kolam/admin/admin.css"], f"<div class='app'><section class='card'>{tgl}</section></div>", "admin")):
        for lebar in (320, 390):
            for tema in ("dark", "light"):
                g = b.new_page(viewport={"width": lebar, "height": 760}, color_scheme=tema, has_touch=True, is_mobile=True)
                g.set_content(f"<!doctype html><html class='{kelas}'><meta name=viewport content='width=device-width,initial-scale=1'><style>{''.join(map(css, gaya))}</style><body class='{kelas}'>{isi}")
                h = g.evaluate(UKUR); ok = h["stok"] and not h["patah"] and not h["luar"] and h["lebih"] <= 0 and not h["bawaan"] and h["alas"]
                gagal += not ok; print("OK   " if ok else "GAGAL", nama, lebar, tema, h)
                if len(sys.argv) > 1: g.screenshot(path=f"{sys.argv[1]}/rapi-{nama}-{lebar}-{tema}.png")
                g.close()
    b.close()
print("SEMUA LULUS" if not gagal else f"{gagal} GAGAL"); sys.exit(bool(gagal))
