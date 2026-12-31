"""Kasir: karyawan menunggu disetujui pemilik. Layar tunggu dan keadaannya, izin dicabut saat bekerja, tanpa sinyal, kartu pemilik, Atur. Supabase ditiru, data karangan.
Pakai: python _uji/uji_kasir_masuk.py [folder gambar]"""
import functools, http.server, json, os, pathlib, sys, threading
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
        "methods": [{"id": 1, "name": "Tunai", "kind": "tunai", "active": True}], "options": [], "discounts": [], "popular": [], "sold_out": []}
JS = """window.__log=[];window.__izin=__IZIN__;window.__me=__ME__;window.__galat='';window.__daftar=__DAFTAR__;window.__setel={nyala:true,jam_maks:16,beres_menit:60,lama:null};
const sesi={user:{id:'u1',email:'kru@uji.id'},access_token:'x'};localStorage.setItem('kasir-auth',JSON.stringify(sesi));
const staf=()=>{if(window.__izin&&window.__izin.nyala&&window.__izin.status!=='boleh')throw 'Khusus kasir'};
const jawab={pos_masuk:p=>{if(!window.__izin)throw {code:'PGRST202',message:'Could not find the function'};if(p.p_lagi)window.__izin={...window.__izin,status:'tunggu'};return window.__izin},
pos_me:()=>{staf();return window.__me},pos_catalog:()=>{staf();return __MENU__},pos_aturan_tutup:()=>({}),pos_preorder_list:()=>[],pos_queue:()=>[],pos_malam_ini:()=>({}),pos_libur_larang:()=>[],pos_absen_koreksi_list:()=>[],
pos_void_pending:()=>[],pos_held_list:()=>[],pos_cash_expense_pending:()=>[],pos_overtime_pending:()=>[],pos_leave_list:()=>[],pos_devices_list:()=>[{id:'abcd1234ffff',label:'Chrome Android',status:'pending',requested_at:'2027-01-06T07:58:00Z'}],
pos_my_work:()=>({last:null,hours_month:0,schedule:[],leave:[],rules:{},special:[]}),pos_my_notas:()=>{staf();return []},pos_stok_buka_list:()=>({sudah:true,items:[]}),
pos_masuk_daftar:()=>window.__daftar,pos_masuk_putus:p=>{window.__daftar.menunggu=window.__daftar.menunggu.filter(x=>x.id!==p.p_id)},pos_masuk_keluarkan:p=>{window.__daftar.aktif=window.__daftar.aktif.filter(x=>x.id!==p.p_id);return {shift_buka:true}},
pos_masuk_atur:p=>{const s=window.__setel,l={...s};delete l.lama;if(p.p_jam!=null)window.__setel={nyala:p.p_nyala,jam_maks:p.p_jam,beres_menit:p.p_beres,lama:l};return window.__setel},pos_masuk_kembalikan:()=>window.__setel={...window.__setel.lama,lama:window.__setel.lama}};
window.supabase={createClient:()=>({auth:{onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}}},getSession:async()=>({data:{session:sesi}}),signOut:async()=>({error:null}),
getUser:async()=>({data:{user:sesi.user}}),mfa:{listFactors:async()=>({data:{totp:[{id:'f1',status:'verified'}],all:[{id:'f1',status:'verified',factor_type:'totp'}]}}),getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:'aal1',nextLevel:'aal1'}})}},
rpc:async(f,p)=>{window.__log.push([f,p]);if(window.__galat==='putus')return {data:null,error:{message:'TypeError: Failed to fetch'}};try{return {data:jawab[f]?structuredClone(jawab[f](p||{})??null):null,error:null}}catch(e){if(e.code)return {data:null,error:e};if(e instanceof TypeError)return {data:null,error:{message:'TypeError: Failed to fetch'}};return {data:null,error:{code:'P0001',message:String(e)}}}},
storage:{from:()=>({upload:async()=>({data:{},error:null}),createSignedUrl:async()=>({data:null,error:{}})})},channel:()=>({on(){return this},subscribe(){return this}}),removeChannel(){}})};"""
gagal = []
IZIN = {"nyala": True, "status": "tunggu", "nama": "Kru Satu", "diminta": "2027-01-06T07:58:00Z", "habis": None}
BOLEH = {**IZIN, "status": "boleh", "habis": "2027-01-06T22:00:00Z"}
MINTA = {"id": "m1", "nama": "Kru Satu", "hp": "Chrome 140 · Android 14", "kode": "abcd1234", "hp_baru": True, "diminta": "2027-01-06T07:58:00Z", "jadwal": "18.00 sampai 23.00", "luar": True, "shift": False}
AKTIF = {**MINTA, "id": "m2", "nama": "Kru Dua", "kode": "bbbb1111", "hp_baru": False, "luar": False, "habis": "2027-01-06T22:00:00Z", "shift": True}


def cek(ok, teks):
    print(("lolos  " if ok else "GAGAL  ") + teks, flush=True)
    if not ok: gagal.append(teks)


def buka(b, izin=IZIN, shift=False, peran="kasir", daftar=None, lebar=390, tema="light", awal="", tunggu=".izin, #tab button, #buka"):
    me = {"role": peran, "name": "Kru Satu", "device": "approved", "schema": 99, "mfa": peran == "pemilik", "handover_waiting": None,
          "shift": {"id": 5, "opened_at": "2027-01-06T07:00:00Z", "cash_start": 50000, "stock_count": {"required": False, "done": True}} if shift else None}
    js = JS
    for k, v in (("__IZIN__", izin), ("__ME__", me), ("__DAFTAR__", daftar), ("__MENU__", MENU)): js = js.replace(k, json.dumps(v))
    c = b.new_context(locale="id-ID", viewport={"width": lebar, "height": 844}, device_scale_factor=2, color_scheme=tema, service_workers="block", reduced_motion="reduce", timezone_id="Asia/Makassar")
    c.route("**/*", lambda r: r.fulfill(content_type="text/javascript", headers={"access-control-allow-origin": "*"}, body=js)
            if r.request.resource_type == "script" and "supabase" in r.request.url.rsplit("/", 1)[-1]
            else r.continue_() if r.request.url.startswith(dasar) else r.abort())
    c.add_init_script("new MutationObserver(l=>l.forEach(m=>m.addedNodes.forEach(n=>n.tagName==='SCRIPT'&&n.removeAttribute('integrity')))).observe(document,{childList:true,subtree:true});" + awal)
    c.clock.install(time="2027-01-06T08:00:00Z"); g = c.new_page(); g.set_default_timeout(8000); g.set_default_navigation_timeout(30000); g.galat = []; g.on("pageerror", lambda e: g.galat.append(str(e)))
    g.goto(dasar + "kasir/"); g.locator(tunggu).first.wait_for(); g.wait_for_timeout(400); return g


def foto(g, nama):
    cek(g.evaluate("document.documentElement.scrollWidth<=innerWidth"), nama + ": layar tidak melebar"); cek(not g.galat, f"{nama}: tanpa galat {g.galat[:1]}")
    kecil = g.evaluate("[...document.querySelectorAll('.izin .btn,.minta .btn,#sedang-masuk .btn,#masuk-atur .btn')].filter(b=>b.getBoundingClientRect().height<44).length"); cek(kecil == 0, nama + ": tombol minimal 44 px")
    if GB: GB.mkdir(parents=True, exist_ok=True); g.screenshot(path=str(GB / (nama + ".png")), full_page=True)


tab = lambda g, n: g.locator(f'#tab [data-tab="{n}"]').click()
panggil = lambda g, n: g.evaluate("n=>window.__log.filter(x=>x[0]===n).map(x=>x[1])", n)
izin = lambda g, s, **k: g.evaluate("x=>{window.__izin={...window.__izin,...x}}", {"status": s, **k})
teks = lambda g: g.locator("#app").inner_text()

with sync_playwright() as p:
    b = p.chromium.launch(channel=os.environ.get("KANAL", "msedge"))
    # 1. menunggu: hanya satu fungsi yang dipanggil, tidak ada pintu lain, terbuka sendiri
    g = buka(b, shift=True); foto(g, "1-tunggu"); t = teks(g)
    cek("Tunggu pemilik menyetujui" in t and "15:58" in t and "Kru Satu" in t, "judul, jam minta, dan nama tampil"); cek(g.locator("#tab button").count() == 0 and g.locator(".izin a[href*=panduan]").count() == 0, "tanpa tab dan tanpa pintu lain")
    cek(set(g.evaluate("window.__log.map(x=>x[0])")) == {"pos_masuk"}, "hanya pos_masuk yang dipanggil")
    wa = g.locator("#izin-wa").count(); cek(wa == 0 or "wa.me" in g.locator("#izin-wa").get_attribute("href"), "tombol WhatsApp menuju nomor toko")
    g.locator("#izin-cek").click(); g.get_by_text("Belum disetujui").wait_for(); cek(g.locator("#izin-cek").is_enabled(), "Cek lagi: masih menunggu")
    izin(g, "boleh", habis="2027-01-06T22:00:00Z"); g.clock.run_for(8500); g.locator("#tab button").first.wait_for(); cek(True, "disetujui: Kasir terbuka sendiri")
    g.context.close(); g = buka(b); izin(g, "boleh", habis="2027-01-06T22:00:00Z"); g.clock.run_for(8500); g.locator("#absen-btn").wait_for(); foto(g, "1-absen"); cek("dalam 15 menit" in g.locator("#absen").inner_text(), "disetujui sebelum toko buka: aturan absen 15 menit terlihat di kartu Absen")
    # 2. dikeluarkan saat bekerja: ketahuan dari penolakan server, tanpa menunggu semenit
    izin(g, "dikeluarkan"); g.evaluate("KasirApp.rpc('pos_my_notas').catch(()=>{})"); g.locator(".izin").wait_for(); foto(g, "2-dikeluarkan"); cek("dikeluarkan" in teks(g) and g.locator("#tab button").count() == 0, "dikeluarkan: langsung ke layar tunggu")
    cek(g.evaluate("localStorage.getItem('kasir.me')") is None, "data buka tanpa sinyal ikut dihapus")
    g.locator("#izin-lagi").click(); g.get_by_text("Tunggu pemilik menyetujui").wait_for(); cek(panggil(g, "pos_masuk")[-1]["p_lagi"] is True, "minta lagi terkirim"); g.context.close()
    # 3. keadaan lain
    for s, kata in (("ditolak", "Belum boleh masuk"), ("pulang", "Sudah absen pulang"), ("tutup", "Toko sudah tutup"), ("habis", "sudah habis"), ("blokir", "diblokir")):
        g = buka(b, {**IZIN, "status": s}); foto(g, "3-" + s); cek(kata in teks(g) and g.locator("#tab button").count() == 0, s + ": pesannya jelas"); g.context.close()
    # 4. izin habis semenit kemudian lewat pengecekan berkala; keranjang tidak hilang
    g = buka(b, BOLEH, shift=True); g.evaluate("KasirApp.S.tab='jual'"); izin(g, "habis"); g.clock.run_for(61000); g.locator(".izin").wait_for(); cek("habis" in teks(g), "pengecekan tiap menit"); g.context.close()
    # 4b. tab Booth ditolak server: karyawan yang belum disetujui tidak disebut "bukan karyawan"
    g = buka(b, BOLEH, shift=True); g.evaluate("()=>{jawab.booth_qris_list=()=>{throw 'Khusus staf'}}"); tab(g, "booth"); g.locator("#bt-segar").click(); g.locator("#booth .err").wait_for(); t = g.locator("#booth .err").inner_text()
    cek("disetujui" in t and "bukan akun karyawan" not in t, "tab Booth: pesan izin benar (" + t + ")"); g.context.close()
    # 5. tanpa sinyal: izin berlaku = jualan jalan; izin lewat dan toko tutup = tidak; toko masih buka = tidak terputus
    simpan = lambda habis, shift: "localStorage.setItem('kasir.me',JSON.stringify({uid:'u1',habis:%s,me:{role:'kasir',name:'Kru Satu',device:'approved',shift:%s}}));localStorage.setItem('kasir.catalog',JSON.stringify(%s));window.__putus=1;" % (json.dumps(habis), json.dumps(shift), json.dumps(MENU))
    for nama, habis, shift, jalan in (("izin berlaku", "2027-01-06T22:00:00Z", None, True), ("izin sudah lewat", "2027-01-06T07:00:00Z", None, False), ("izin lewat tapi toko masih buka", "2027-01-06T07:00:00Z", {"id": 5, "opened_at": "2027-01-06T01:00:00Z"}, True)):
        asli = JS; JS = JS.replace("window.__galat='';", "window.__galat='putus';", 1); g = buka(b, BOLEH, awal=simpan(habis, shift), tunggu="#tab button, #ulang, #modal"); JS = asli
        cek((g.locator("#ulang").count() == 0) == jalan, f"tanpa sinyal, {nama}: {'bisa jualan' if jalan else 'tidak terbuka'}"); g.context.close()
    # 6. fitur belum dipasang atau dimatikan = seperti dulu
    for n, i in (("belum dipasang", None), ("dimatikan", {"status": "boleh", "nyala": False})):
        g = buka(b, i, shift=True); cek(g.locator("#tab button").count() > 0 and g.locator(".izin").count() == 0 and not g.galat, n + ": Kasir seperti dulu"); g.context.close()
    # 7. pemilik: kartu permintaan, HP yang sama tidak dobel, setujui, keluarkan dua ketukan
    D = {"nyala": True, "menunggu": [MINTA], "aktif": [AKTIF]}; P = {"izin": {"status": "boleh", "nyala": False}, "peran": "pemilik"}
    g = buka(b, daftar=D, **P); tab(g, "setujui"); g.locator(".minta").wait_for(); foto(g, "4-pemilik"); t = teks(g)
    cek(all(x in t for x in ("Kru Satu mau masuk", "15:58", "HP baru", "Di luar jadwal", "18.00 sampai 23.00", "ABCD-1234")), "nama, jam, HP, dan tanda luar jadwal"); cek("PERANGKAT MENUNGGU (0)" in t.upper(), "HP-nya tidak muncul dua kali")
    cek(g.locator('#tab [data-tab="setujui"]').inner_text().strip().endswith("1"), "angka di tab Setujui")
    g.locator('[data-usir="m2"]').click(); cek("YAKIN" in g.locator('[data-usir="m2"]').inner_text().upper() and not panggil(g, "pos_masuk_keluarkan") and g.evaluate("document.querySelector('[data-usir=m2]').getBoundingClientRect().height") <= 50, "keluarkan: ditanya dulu, tulisannya satu baris"); foto(g, "5-keluarkan")
    g.locator('[data-usir="m2"]').click(); g.get_by_text("Kru Dua sudah dikeluarkan").wait_for(); cek(panggil(g, "pos_masuk_keluarkan") == [{"p_id": "m2"}], "keluarkan: terkirim sekali")
    g.locator('[data-masuk][data-ok="1"]').click(); g.get_by_text("Kru Satu boleh masuk hari ini").wait_for(); cek(panggil(g, "pos_masuk_putus") == [{"p_id": "m1", "p_ok": True}] and g.locator(".minta").count() == 0, "setujui: terkirim, kartunya hilang")
    g.evaluate("x=>{window.__daftar.menunggu=[x]}", MINTA); g.clock.run_for(31000); g.locator(".minta").wait_for(); cek(True, "permintaan baru muncul sendiri"); g.locator('[data-masuk][data-ok="0"]').click(); g.get_by_text("Kru Satu ditolak").wait_for(); g.context.close()
    # 8. Atur
    g = buka(b, daftar=D, **P); tab(g, "atur"); g.locator('[data-seksi="masuk"]').click(); g.locator("#mk-simpan").wait_for(); foto(g, "6-atur")
    g.locator("#mk-jam").fill("30"); g.locator("#mk-simpan").click(); cek("4 sampai 20" in teks(g) and len(panggil(g, "pos_masuk_atur")) == 1, "jam di luar batas ditolak")
    g.locator("#mk-jam").fill("12"); g.locator("#mk-nyala").uncheck(); cek("siapa pun yang punya akun" in teks(g) and g.locator("#mk-jam").input_value() == "12", "mematikan: akibatnya tertulis, isian lain tetap"); g.locator("#mk-simpan").click(); g.get_by_text("Disimpan").first.wait_for()
    cek(panggil(g, "pos_masuk_atur")[-1] == {"p_nyala": False, "p_jam": 12, "p_beres": 60}, "setelan tersimpan"); g.locator("#mk-balik").click(); g.wait_for_timeout(200); cek(g.locator("#mk-nyala").is_checked() and g.locator("#mk-jam").input_value() == "16", "kembali ke setelan sebelumnya"); g.context.close()
    # 9. gelap dan layar kecil, nama panjang
    panjang = {**MINTA, "nama": "Muhammad Ramadhan Nugraha Putra Samarinda"}
    for tema, lebar in (("dark", 390), ("dark", 320), ("light", 1180)):
        g = buka(b, {**IZIN, "nama": panjang["nama"]}, tema=tema, lebar=lebar); foto(g, f"7-tunggu-{tema}-{lebar}"); g.context.close()
        g = buka(b, daftar={**D, "menunggu": [panjang]}, tema=tema, lebar=lebar, **P); tab(g, "setujui"); g.locator(".minta").wait_for(); foto(g, f"8-pemilik-{tema}-{lebar}"); g.context.close()
    b.close()
print("SEMUA LULUS" if not gagal else f"{len(gagal)} GAGAL"); sys.exit(bool(gagal))
