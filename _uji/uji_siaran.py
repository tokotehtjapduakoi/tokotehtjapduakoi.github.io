# Uji layar Musik Koi (siaran/): album, antrean, siaran, timer, layar TV. Mode contoh, tidak menyentuh database asli.
# Dari akar repo: python _uji/uji_siaran.py [folder-gambar]   (playwright + webkit)
import functools, http.server, pathlib, re, sys, threading
from playwright.sync_api import sync_playwright
sys.stdout.reconfigure(encoding='utf-8')
HAL, OUT = 'siaran', (pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=str(pathlib.Path(__file__).resolve().parents[1])))
threading.Thread(target=srv.serve_forever, daemon=True).start()
gagal = []
def cek(n, ok, ket=''):
    print(('OK    ' if ok else 'GAGAL ') + n + ('' if ok else f'  {ket}'))
    if not ok: gagal.append(n)
def foto(pg, n, penuh=False):
    if OUT: OUT.mkdir(parents=True, exist_ok=True); pg.screenshot(path=str(OUT/f'{HAL}-{n}.png'), full_page=penuh)
with sync_playwright() as p:
    br = p.webkit.launch(); ctx = br.new_context(**p.devices['iPhone 13']); galat = []
    ctx.route('**/kolam/config.js*', lambda r: r.fulfill(content_type='application/javascript', body='window.KOLAM_CONFIG={supabaseUrl:"http://127.0.0.1:1",supabaseKey:"uji"};'))
    # alat uji memakai eval; CSP dilepas di alur panjang ini, lalu diuji utuh di bagian akhir
    def tanpa_csp(r):
        j = r.fetch(); r.fulfill(response=j, body=re.sub(r'<meta http-equiv="Content-Security-Policy"[^>]*>', '', j.text()))
    ctx.route(re.compile(r'/siaran/(tv/)?(\?.*)?$'), tanpa_csp)
    pg = ctx.new_page(); pg.set_default_timeout(6000); pg.on('pageerror', lambda e: galat.append(str(e))); pg.on('dialog', lambda d: d.accept())
    url = f'http://127.0.0.1:{srv.server_port}/{HAL}/?contoh=1'
    pg.goto(url); jumlah = lambda s: pg.locator(s).count(); teks = lambda s: pg.inner_text(s)
    muat = lambda: pg.wait_for_selector('#daftar li[data-path], #daftar li[data-id]')
    lebar = lambda: pg.evaluate('document.documentElement.scrollWidth<=innerWidth')
    kecil = lambda: pg.evaluate("[...document.querySelectorAll('button,select')].filter(b=>b.getClientRects().length&&!b.closest('[hidden]')).filter(b=>{const r=b.getBoundingClientRect();return r.height<35||r.width<35}).map(b=>b.id||b.textContent.trim())")
    muat()
    cek('6 lagu tampil', jumlah('#daftar li') == 6); cek('tidak meluber', lebar()); foto(pg, '1-awal', True)
    pg.locator('#daftar .hati').first.click(); pg.click('[data-lihat=album]'); cek('Lagu Disukai 1 lagu', '1 lagu' in teks('#kartu-album'))
    pg.click('#kartu-album .baru button'); pg.fill('#album-isi-nama', 'Sore <i>santai</i>'); pg.click('#album-simpan'); pg.wait_for_selector('#lembar-pilih[open]')
    pg.locator('#pilih-daftar input').nth(1).check(); pg.locator('#pilih-daftar input').nth(3).check(); pg.locator('#pilih-daftar input').nth(4).check(); foto(pg, '2-pilih'); pg.click('#pilih-simpan')
    pg.wait_for_function("document.querySelectorAll('#daftar li[data-id]').length===3"); cek('nama aman', teks('#album-nama') == 'Sore <i>santai</i>'); foto(pg, '3-album', True)
    nama = pg.locator('#daftar .nama b').all_inner_texts(); pg.click('#album-siar'); pg.wait_for_function("document.querySelector('#putar').textContent==='Jeda'")
    st = lambda: pg.evaluate("JSON.parse(localStorage.getItem('channel-contoh-2')).state.koi"); cek('website memutar lagu pertama album', st()['mode'] == 'siaran' and teks('#judul') == nama[0], st())
    cek('antrean ikut album', pg.locator('#antrean .nama b').all_inner_texts() == nama[1:], pg.locator('#antrean .nama b').all_inner_texts()); foto(pg, '4-siar', True)
    pg.click('[data-lihat=semua]'); pg.locator('#daftar [aria-label^=Atur]').first.click(); pg.wait_for_timeout(300); foto(pg, '5-atur'); pg.click('#lagu-depan'); pg.click('#berikut'); pg.wait_for_function("document.querySelector('#judul').textContent==='Teh Tarik Sore'"); cek('sisipan disiarkan', True)
    pg.wait_for_function("!document.querySelector('#geser').disabled && !document.querySelector('#sebelum').disabled")
    pg.locator('#geser').evaluate("e=>{e.value=500;e.dispatchEvent(new Event('input'));e.dispatchEvent(new Event('change'))}"); pg.wait_for_timeout(400); cek('geser waktu ikut ke website', 9000 <= st()['offset_ms'] <= 11000, st())
    pg.wait_for_function("document.querySelector('#judul').textContent!=='Teh Tarik Sore'", timeout=20000); cek('habis lagu → lanjut otomatis di album', teks('#judul') == nama[1], teks('#judul'))
    pg.select_option('#timer', '60'); cek('timer', 'menit lagi' in teks('#timer-sisa')); pg.click('#susun'); pg.locator('#daftar [aria-label^=Turunkan]').first.click(); pg.wait_for_timeout(1500); pg.reload(); muat(); cek('urutan bawaan tersimpan', pg.locator('#daftar .nama b').first.inner_text() == 'Karavan Malam')
    pg.locator('#daftar [aria-label^=Atur]').nth(2).click(); pg.click('#lagu-sembunyi'); pg.wait_for_function("document.querySelectorAll('#daftar li.sembunyi').length===1"); cek('sembunyikan', True)
    pg.click('#putar'); pg.wait_for_function("document.querySelector('#putar').textContent==='Jeda'"); pg.evaluate('scrollTo(0,9999)'); pg.wait_for_timeout(500); cek('bar kecil tampil', pg.locator('#mini').evaluate("e=>getComputedStyle(e).visibility") == 'visible'); foto(pg, '6-mini')
    pg.evaluate('scrollTo(0,0)'); pg.click('#selesai'); pg.wait_for_timeout(700); cek('selesai → daftar bawaan', st()['mode'] == 'bawaan')
    cek('layar galat tersembunyi', not pg.locator('#gagal').is_visible())
    cek('tidak ada tombol terlalu kecil', not kecil(), kecil()); cek('tidak ada galat', not galat, galat)
    for w, h, n in [(1280, 800, 'laptop'), (320, 640, 'sempit')]: pg.set_viewport_size({'width': w, 'height': h}); pg.wait_for_timeout(300); cek(f'tidak meluber {n}', lebar()); foto(pg, f'9-{n}', n == 'laptop')
    tv = ctx.new_page(); tv.on('pageerror', lambda e: galat.append(str(e))); tv.set_viewport_size({'width': 1280, 'height': 720}); tv.goto(url.replace('siaran/?', 'siaran/tv/?')); tv.wait_for_function("document.querySelector('#dengarkan').disabled===false"); tv.click('#dengarkan'); tv.wait_for_selector('#bisu:not([hidden])'); cek('TV ikut memutar', tv.evaluate("window.__channel.pemutar.sedangMain()")); foto(tv, '10-tv')
    luar = ctx.new_page(); luar.goto(url.replace('?contoh=1', '')); luar.wait_for_selector('#gagal:not([hidden])'); cek('tanpa login: diminta masuk', 'masuk dulu' in luar.inner_text('#gagal').lower() and not luar.locator('#siaran').is_visible()); foto(luar, '11-luar')
    cek('tidak ada galat (TV)', not galat, galat)
    # CSP asli menyala: halaman harus tetap jalan tanpa satu pun yang diblokir
    asli = br.new_context(**p.devices['iPhone 13']); blokir = []
    for u, tombol, hasil in [(url, '#putar', 'Jeda'), (url.replace('siaran/?', 'siaran/tv/?'), '#dengarkan', None)]:
        h = asli.new_page(); h.on('console', lambda m: blokir.append(m.text) if m.type == 'error' else None); h.on('pageerror', lambda e: blokir.append(str(e)))
        h.goto(u); h.wait_for_selector('#daftar li[data-id]' if hasil else '#dengarkan:not([disabled])'); h.click(tombol); h.wait_for_timeout(1500)
        cek(f'CSP asli: {"siaran" if hasil else "TV"} berbunyi', h.inner_text('#putar') == hasil if hasil else h.locator('#bisu').is_visible()); h.close()
    cek('CSP tidak memblokir apa pun', not blokir, blokir); br.close()
print('LULUS' if not gagal else f'GAGAL {len(gagal)}'); sys.exit(bool(gagal))
