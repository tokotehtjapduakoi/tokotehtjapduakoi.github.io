"""Kasir: batal nota. Ajukan (alasan + sudah dibuat?), pengingat uang kembali di semua layar, tekan dua kali dan sinyal putus,
nota pembatalan 58/80 mm, tab Setujui untuk manajer, Atur > Batal nota. Supabase ditiru, data karangan.
Pakai: python _uji/uji_kasir_batal.py [folder gambar]"""
import functools, http.server, json, pathlib, sys, threading
from playwright.sync_api import sync_playwright

AKAR = pathlib.Path(__file__).resolve().parent.parent
GB = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None


class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


sv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(H, directory=str(AKAR)))
threading.Thread(target=sv.serve_forever, daemon=True).start()
dasar = f"http://127.0.0.1:{sv.server_port}/"
MENU = {"items": [{"id": 1, "name": "Teh Tarik", "category": "Minuman", "active": True, "has_options": False,
                   "variants": [{"id": 11, "name": "SIZE M", "price": 15000, "active": True}]}],
        "methods": [{"id": 1, "name": "Tunai", "kind": "tunai", "active": True}, {"id": 2, "name": "QRIS", "kind": "qris", "active": True}],
        "options": [], "discounts": [], "popular": [], "sold_out": []}
BARIS = [{"item": "Teh Tarik", "variant": "SIZE M", "qty": 2, "price": 15000, "free": False, "options": "", "note": ""}]
AT = "2027-01-06T12:00:00Z"
NOTA = [{"id": "n1", "no": "K270106-001", "client_at": AT, "received_at": AT, "total": 30000, "method": "QRIS", "status": "lunas", "offline": False, "held": False,
         "photo_path": None, "lines": BARIS, "has_void_request": False}]
UK = {"id": 7, "nota_id": "n1", "no": "K270106-001", "at": AT, "total": 30000, "metode": "QRIS", "jumlah": 30000, "batal_at": AT, "selesai": None, "lines": BARIS}
VOID = {"id": 7, "nota_id": "n1", "no": "K270106-001", "total": 30000, "method": "QRIS", "client_at": AT, "cashier": "Kru Satu", "reason": "Salah input", "photo_path": None,
        "requested_at": AT, "dibuat": True, "boleh": True, "claimed": False, "pulls": 0, "lines": BARIS}
SETELAN = {"aktif": False, "batas": None, "teks": "", "lama": None, "staf": [{"id": "u1", "nama": "Kru Satu", "manajer": False}, {"id": "u2", "nama": "Kru Dua", "manajer": True}],
           "per_orang": [{"nama": "Kru Satu", "n": 3, "total": 72000}],
           "riwayat": [{"no": "K270106-001", "total": 30000, "metode": "QRIS", "alasan": "Salah input", "dibuat": True, "setuju": True, "diajukan": AT, "diputuskan": AT, "jumlah": 30000,
                        "diserahkan": None, "mengajukan": "Kru Satu", "memutuskan": "Kru Dua", "menyerahkan": None}]}
JS = """window.__log=[];window.__putus=0;window.__data=__DATA__;window.__me=__ME__;window.__nota=__NOTA__;window.__void=__VOID__;window.__set=__SET__;
const sesi={user:{id:'u1',email:'kasir@uji.id'},access_token:'x'};
const jawab={pos_me:()=>window.__me,pos_catalog:()=>(__MENU__),pos_aturan_tutup:()=>({}),pos_preorder_list:()=>[],pos_queue:()=>[],pos_malam_ini:()=>({}),pos_libur_larang:()=>[],pos_absen_koreksi_list:()=>[],
pos_my_work:()=>({last:null,hours_month:0,schedule:[],leave:[],rules:{},special:[]}),pos_my_notas:()=>window.__nota,pos_stok_buka_list:()=>({sudah:true,items:[]}),
pos_batal_data:()=>{if(!window.__data)throw 'function tidak ada';return window.__data},
pos_batal_ajukan:()=>{window.__nota[0].has_void_request=true;return 7},pos_void_request:()=>{window.__nota[0].has_void_request=true;return 7},
pos_uang_kembali:p=>{const x=window.__data.daftar.find(y=>y.id===p.p_req);x.selesai=x.selesai||'2027-01-06T12:10:00Z';if(window.__putus>0){window.__putus--;throw new TypeError('Failed to fetch')}return {id:x.id,jumlah:x.jumlah,selesai:x.selesai}},
pos_void_pending:()=>window.__void,pos_void_decide:p=>{window.__void=[];return {approved:p.p_approve,cards_missing:[]}},
pos_batal_setelan:()=>window.__set,pos_batal_atur:p=>{window.__set={...window.__set,lama:{aktif:window.__set.aktif,batas:window.__set.batas,teks:window.__set.teks},aktif:p.p_aktif,batas:p.p_batas,teks:p.p_teks}},
pos_batal_kembalikan:()=>{const l=window.__set.lama;window.__set={...window.__set,...l}},kk_set_jabatan:p=>{window.__set.staf.find(s=>s.id===p.p_user).manajer=p.p_jabatan==='manajer'}};
window.supabase={createClient:()=>({auth:{onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}}},getSession:async()=>({data:{session:sesi}}),
getUser:async()=>({data:{user:sesi.user}}),mfa:{listFactors:async()=>({data:{totp:[{id:'f1',status:'verified'}],all:[{id:'f1',status:'verified',factor_type:'totp'}]}}),getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:'aal1',nextLevel:'aal1'}})}},
rpc:async(f,p)=>{window.__log.push([f,p]);try{return {data:jawab[f]?structuredClone(jawab[f](p||{})??null):null,error:null}}catch(e){if(e instanceof TypeError)return {data:null,error:{message:'TypeError: Failed to fetch'}};return {data:null,error:{code:'P0001',message:String(e)}}}},
storage:{from:()=>({upload:async()=>({data:{},error:null}),createSignedUrl:async()=>({data:null,error:{}})})},channel:()=>({on(){return this},subscribe(){return this}}),removeChannel(){}})};"""
gagal = []


def cek(ok, teks):
    print(("lolos  " if ok else "GAGAL  ") + teks, flush=True)
    if not ok: gagal.append(teks)


def buka(b, daftar=(), aktif=True, shift=True, peran="kasir", manajer=False, mfa=False, serah=None, lebar=390, tema="light", ada=True, besar=False):
    me = {"role": peran, "name": "Kru Satu", "device": "approved", "schema": 99, "mfa": mfa, "handover_waiting": serah,
          "shift": {"id": 5, "opened_at": AT, "cash_start": 50000, "stock_count": {"required": False, "done": True}} if shift else None}
    data = {"aktif": aktif, "teks": "", "manajer": manajer, "daftar": list(daftar)} if ada else None
    js = JS
    for k, v in (("__DATA__", data), ("__ME__", me), ("__NOTA__", NOTA), ("__VOID__", [VOID]), ("__SET__", SETELAN), ("__MENU__", MENU)): js = js.replace(k, json.dumps(v))
    c = b.new_context(viewport={"width": lebar, "height": 844}, device_scale_factor=2, color_scheme=tema, service_workers="block", reduced_motion="reduce", timezone_id="Asia/Makassar")
    c.route("**/*", lambda r: r.fulfill(content_type="text/javascript", headers={"access-control-allow-origin": "*"}, body=js)
            if r.request.resource_type == "script" and "supabase" in r.request.url.rsplit("/", 1)[-1]
            else r.continue_() if r.request.url.startswith(dasar) else r.abort())
    c.add_init_script("new MutationObserver(l=>l.forEach(m=>m.addedNodes.forEach(n=>n.tagName==='SCRIPT'&&n.removeAttribute('integrity')))).observe(document,{childList:true,subtree:true});window.print=()=>{window.__cetak=(document.getElementById('struk-cetak')||{}).innerText};localStorage.setItem('kasir.cetak',JSON.stringify({cara:'browser',mm:58}))" + (";localStorage.setItem('kasir.huruf','besar')" if besar else ""))
    g = c.new_page(); g.set_default_timeout(8000); g.set_default_navigation_timeout(30000); g.galat = []; g.on("pageerror", lambda e: g.galat.append(str(e)))
    g.goto(dasar + "kasir/"); g.locator(".kru").wait_for(); g.wait_for_timeout(500); return g


def foto(g, nama):
    cek(g.evaluate("document.documentElement.scrollWidth<=innerWidth"), nama + ": layar tidak melebar"); cek(not g.galat, f"{nama}: tanpa galat {g.galat[:1]}")
    if GB: GB.mkdir(parents=True, exist_ok=True); g.screenshot(path=str(GB / (nama + ".png")), full_page=True)


def teks(l): return l.inner_text().replace("\u00a0", " ").replace("Rp ", "Rp")


# Gambar hiasan (alt kosong) yang benar-benar termuat di dalam l
def gambar(g, l, n, nama):
    g.wait_for_timeout(150); cek(l.locator("img").evaluate_all("a=>a.filter(i=>i.complete&&i.naturalWidth&&i.alt==='').length") == n, f"{nama}: {n} gambar termuat")


tab = lambda g, n: g.locator(f'#tab [data-tab="{n}"]').click()
panggil = lambda g, n: g.evaluate("n=>window.__log.filter(x=>x[0]===n).map(x=>x[1])", n)
UTAMA = "Uang sudah dikembalikan"
with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge")
    # 1. ajukan
    g = buka(b); tab(g, "nota"); g.locator('[data-n="n1"]').click(); g.locator("#ajukan").click()
    pilihan = g.locator("[data-alasan]").all_inner_texts(); cek(pilihan == ["Salah input", "Salah buat", "Bahan habis", "Bayar dua kali", "Lainnya"] and g.get_by_text("Pembeli berubah pikiran").count() == 1, f"alasan hanya kesalahan kita {pilihan}")
    gambar(g, g.locator(".batal"), 7, "alasan dan minuman"); foto(g, "1-pilih")
    g.get_by_role("button", name="Salah buat").click(); cek(g.locator("#kirim-batal").is_disabled(), "belum menjawab sudah dibuat atau belum: tidak bisa dikirim")
    g.get_by_role("button", name="Sudah dibuat").click(); foto(g, "1-ajukan"); g.locator("#kirim-batal").click(); g.locator("#status-nota", has_text="Menunggu").wait_for()
    cek(panggil(g, "pos_batal_ajukan") == [{"p_nota": "n1", "p_reason": "Salah buat", "p_dibuat": True}] and not panggil(g, "pos_void_request"), "pengajuan membawa alasan dan sudah dibuat"); g.context.close()
    for n, k in (("sakelar mati", {"aktif": False}), ("database belum dipasang", {"ada": False})):
        g = buka(b, **k); tab(g, "nota"); g.locator('[data-n="n1"]').click(); g.locator("#ajukan").click(); g.get_by_role("button", name="Salah input").click()
        cek(g.get_by_text("Minumannya sudah dibuat").count() == 0, n + ": formulir lama"); cek(g.get_by_role("button", name="Pelanggan batal").count() == 0, n + ": tanpa Pelanggan batal"); g.locator("#kirim-batal").click(); g.locator("#status-nota", has_text="Menunggu").wait_for()
        cek(len(panggil(g, "pos_void_request")) == 1 and not panggil(g, "pos_batal_ajukan") and not g.galat, n + ": jalan lama dipakai"); g.context.close()
    # 2. pengingat di semua layar
    g = buka(b, [UK]); kartu = g.locator(".uk")
    for t in ("jual", "nota", "kas"):
        if t != "jual": tab(g, t)
        cek(kartu.count() == 1 and "Rp30.000" in teks(kartu) and "K270106-001" in teks(kartu), f"tab {t}: pengingat tampil dengan jumlah dan nomor nota"); foto(g, "2-" + t)
    for m in ("tutup", "serah"):
        g.locator("#m-" + m).click(); cek(kartu.count() == 1, f"{m}: pengingat tetap tampil"); foto(g, "2-" + m); g.locator("#lk-kembali").click()
    gambar(g, kartu, 1, "pengingat")
    t = kartu.get_by_role("button", name=UTAMA); cek(t.bounding_box()["height"] >= 44, "tombol minimal 44 px"); t.click()
    cek(not panggil(g, "pos_uang_kembali"), "ketukan pertama belum mencatat"); kartu.get_by_role("button", name="Ketuk lagi").click(); g.locator(".uk-beres").wait_for()
    cek(panggil(g, "pos_uang_kembali") == [{"p_req": 7}] and g.locator(".uk:not(.uk-beres)").count() == 0, "tercatat sekali, pengingat hilang"); gambar(g, g.locator(".uk-beres"), 1, "selesai"); foto(g, "3-selesai")
    g.get_by_role("button", name="Cetak nota pembatalan").click(); g.wait_for_timeout(200); s = g.evaluate("window.__cetak") or ""
    cek("BATAL" in s and "Uang kembali tunai" in s and "Rp30.000" in s and "Terima kasih" not in s and "kartu koi" not in s, "nota pembatalan tercetak tanpa ajakan"); g.context.close()
    # 3. sinyal putus sesudah server mencatat: pengingat tetap, dicoba lagi berhasil
    g = buka(b, [UK]); g.evaluate("window.__putus=1"); g.locator(".uk").get_by_role("button", name=UTAMA).click(); g.locator(".uk").get_by_role("button", name="Ketuk lagi").click()
    g.locator(".uk .err", has_text="internet").wait_for(); foto(g, "4-putus"); g.locator(".uk").get_by_role("button", name=UTAMA).click(); g.locator(".uk").get_by_role("button", name="Ketuk lagi").click(); g.locator(".uk-beres").wait_for()
    cek(len(panggil(g, "pos_uang_kembali")) == 2, "sinyal putus: bisa ditekan lagi"); g.context.close()
    # 4. tanpa shift: kasir pengganti melihatnya, tapi laci harus dibuka dulu
    for n, k in (("5-belum-buka", {}), ("5-terima-laci", {"serah": {"is_mine": False, "cashier_name": "Kru Dua"}})):
        g = buka(b, [UK], shift=False, **k); cek(g.locator(".uk").count() == 1 and g.locator(".uk button").count() == 0, n + ": pengingat tampil tanpa tombol"); foto(g, n); g.context.close()
    # 5. manajer
    g = buka(b, manajer=True, shift=False); tab(g, "setujui"); g.locator("#mfa-kode").wait_for(); cek(g.locator(".kartu-void").count() == 0, "manajer tanpa kode: belum melihat pengajuan"); foto(g, "6-kode"); g.context.close()
    g = buka(b, manajer=True, mfa=True, shift=False); nama = ["".join(x.split()) for x in g.locator("#tab button").all_inner_texts()]; cek("Setujui1" in nama and "Laporan" not in nama and "Atur" not in nama, f"manajer: tab Setujui dengan angka {nama}"); tab(g, "setujui"); g.locator(".kartu-void").wait_for()
    isi = teks(g.locator("#app")); cek("Sudah dibuat" in isi and "Perangkat" not in isi and "Perpanjang malam" not in isi, "manajer hanya melihat pengajuan batal"); gambar(g, g.locator(".kartu-void"), 2, "kartu manajer"); foto(g, "6-manajer")
    dilarang = {"pos_held_list", "pos_devices_list", "pos_cash_expense_pending", "pos_report", "pos_setoran", "pos_security_status"}
    cek(not dilarang & set(g.evaluate("window.__log.map(x=>x[0])")), "manajer tidak memanggil fungsi pemilik")
    for n in ("Setujui", "Yakin setujui"): g.locator(".kartu-void").get_by_role("button", name=n).click()
    g.locator(".hasil").wait_for(); cek(panggil(g, "pos_void_decide") == [{"p_req": 7, "p_approve": True}], "manajer menyetujui"); g.context.close()
    g = buka(b, manajer=True, mfa=True); g.evaluate("window.__void[0].boleh=false"); tab(g, "setujui"); g.locator(".kartu-void .warn").wait_for()
    cek(g.locator(".kartu-void button").count() == 0 and "pemilik" in g.locator(".kartu-void").inner_text(), "pengajuan sendiri atau di atas batas: tanpa tombol, tertulis minta pemilik"); foto(g, "6-bukan-hak"); g.context.close()
    g = buka(b); cek(g.locator('#tab [data-tab="setujui"]').count() == 0, "kru biasa tidak punya tab Setujui"); g.context.close()
    # 6. Atur pemilik
    g = buka(b, peran="pemilik", mfa=True); tab(g, "atur"); g.locator('[data-seksi="batal"]').click(); g.locator("#bt-aktif").wait_for(); gambar(g, g.locator("#batal-atur"), 1, "Atur"); foto(g, "7-atur"); cek(all(x.bounding_box()["height"] >= 44 for x in g.locator("#app label.cek").all()), "Atur: baris centang minimal 44 px")
    g.locator("#bt-aktif").check(); g.locator("#bt-batas").fill("50000"); g.locator("#bt-teks").fill("Maaf ya, kami salah input."); g.locator("#bt-simpan").click(); g.get_by_text("Disimpan").first.wait_for()
    cek(panggil(g, "pos_batal_atur") == [{"p_aktif": True, "p_batas": 50000, "p_teks": "Maaf ya, kami salah input."}], "setelan tersimpan")
    g.locator("#bt-balik").click(); g.wait_for_timeout(200); cek(len(panggil(g, "pos_batal_kembalikan")) == 1 and not g.locator("#bt-aktif").is_checked(), "kembali ke setelan sebelumnya")
    g.locator('[data-manajer="u1"]').check(); g.wait_for_timeout(200); cek(panggil(g, "kk_set_jabatan") == [{"p_user": "u1", "p_jabatan": "manajer"}], "menunjuk manajer"); g.context.close()
    # 7. HP kecil, huruf besar, gelap
    g = buka(b, [UK], lebar=320, tema="dark", besar=True); foto(g, "8-kecil-gelap"); g.context.close()
    b.close()
print("SEMUA LULUS" if not gagal else f"{len(gagal)} GAGAL"); sys.exit(bool(gagal))
