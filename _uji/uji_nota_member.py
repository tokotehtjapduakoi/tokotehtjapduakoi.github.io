"""Kasir: nota cepat untuk member. Sebut 4 huruf email, scan kartu, kalau gagal, dan Atur pemilik. Supabase ditiru, data karangan.
Pakai: python _uji/uji_nota_member.py [folder gambar]"""
import functools, http.server, json, os, pathlib, sys, threading
from playwright.sync_api import sync_playwright

AKAR = pathlib.Path(__file__).resolve().parent.parent
GB = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1] != "-" else None
BAG = sys.argv[2] if len(sys.argv) > 2 else "123"  # bagian: 1 sebut, 2 scan, 3 Atur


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
pos_member_sakelar:()=>{if(window.__sak==='takada')throw {code:'PGRST202',message:'Could not find the function'};return window.__sak||{sebut:true,scan:true}},
pos_member_cari:p=>{if(window.__batas)throw 'Terlalu banyak cari member. Ketik emailnya lengkap.';const t=p.p_awal;if(t.startsWith('budi'))return t.length<5?{banyak:true,hasil:[]}:{banyak:false,hasil:[{tiket:'t9',nama:'Budi S.',samar:'budi••••1@contoh.id'}]};
return {banyak:false,hasil:t.startsWith('rina')?[{tiket:'t1',nama:'Rina W.',samar:'rina••••7@contoh.id'},{tiket:'t2',nama:window.__mirip?'Rina W.':'Rina A.',samar:'rina••••s@contoh.id'}]:[]}},
pos_member_scan:p=>p.p_kode.replace(/ /g,'').toUpperCase()==='7KQ4MD'||p.p_kode.startsWith('KOI:')?{ok:true,tiket:'t3',nama:'Rina W.',samar:window.__tanpaEmail?null:'rina••••7@contoh.id'}:{ok:false},pos_member_email:()=>null,
pos_checkout_kirim:p=>({id:p.id,no:'K270106-007',total:p.total,change:0,pulls:1,code_status:'aktif',kirim:window.__kirim||'email:antre',...(p.member_tiket?{member:'Rina W.'}:{})}),r2_x:()=>null,
pos_member_atur:p=>{const s=window.__mset=window.__mset||{sebut:false,scan:false,maks_jam:60,lama:null},l={...s};delete l.lama;if(p.p_maks!=null)window.__mset={sebut:p.p_sebut,scan:p.p_scan,maks_jam:p.p_maks,lama:l};return {...window.__mset,hari_ini:[{nama:'Kru Satu',cari:12}]}},
pos_member_kembalikan:()=>({...(window.__mset={...window.__mset.lama,lama:null}),hari_ini:[]}),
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


def buka(b, izin=BOLEH, shift=True, peran="kasir", daftar=None, lebar=390, tema="light", awal="", tunggu=".izin, #tab button, #buka"):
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
    if GB: GB.mkdir(parents=True, exist_ok=True); g.screenshot(path=str(GB / (nama + ".png")))


def bayar(b, **k):
    g = buka(b, **k); g.locator("[data-item]").first.click(); g.locator(".sheet button", has_text="SIZE M").first.click(); g.wait_for_timeout(300)
    g.locator("#app button:text-is('Bayar')").click(); g.locator("#wa-wajib").wait_for(); return g


def panggil(g, f): return [p for n, p in g.evaluate("window.__log") if n == f]
def ketik(g, t): g.fill("#email-bayar", t); g.clock.run_for(900); g.wait_for_timeout(150)
def panel(g): return g.locator("#wa-wajib").inner_text()


KAMERA = """window.BarcodeDetector=class{static async getSupportedFormats(){return ['qr_code']}async detect(){return window.__qr?[{rawValue:window.__qr}]:[]}};
const kv=document.createElement('canvas');kv.width=640;kv.height=480;const kx=kv.getContext('2d');kx.fillStyle='#543';kx.fillRect(0,0,640,480);window.kx=kx;window.__henti=0;
Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async()=>{if(window.__tolak)throw new DOMException('x','NotAllowedError');const s=kv.captureStream(5);s.getTracks().forEach(t=>{const h=t.stop.bind(t);t.stop=()=>{window.__henti++;h()}});return s}}});"""
with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge")
    if "1" in BAG:
        # sakelar mati atau belum dipasang = layar persis seperti sekarang
        for sak in ("window.__sak={sebut:false,scan:false};", "window.__sak='takada';"):
            g = bayar(b, awal=sak); t = panel(g); cek("Scan saja" in t and "Scan kartu" not in t and "mis. rina" not in g.locator("#email-bayar").get_attribute("placeholder"), "mati: layar tetap"); ketik(g, "rina"); cek(not panggil(g, "pos_member_cari"), "mati: tidak mencari"); g.context.close()
        # sebut email
        for lebar, tema in ((390, "light"), (360, "dark")):
            g = bayar(b, lebar=lebar, tema=tema); t = panel(g); cek("Scan nota" in t and "Emailnya apa?" in t, "pertanyaan dan nama tombol baru")
            ketik(g, "rin"); cek(not panggil(g, "pos_member_cari"), "3 huruf belum mencari"); ketik(g, "rina"); cek([x["p_awal"] for x in panggil(g, "pos_member_cari")] == ["rina"], "4 huruf mencari sekali")
            cek(g.locator("#mc-hasil button").count() == 2 and "belum benar" not in panel(g), "dua nama, tanpa tulisan salah"); foto(g, f"sebut-{lebar}-{tema}"); ketik(g, "rina.w"); cek(len(panggil(g, "pos_member_cari")) == 1 and g.locator("#mc-hasil button").count() == 2, "lanjut mengetik tidak mencari lagi")
            cek(all(x >= 44 for x in g.evaluate("[...document.querySelectorAll('#wa-wajib button')].map(x=>x.getBoundingClientRect().height)")), "semua tombol cukup besar")
            g.locator("#mc-hasil button").first.click(); t = panel(g); cek("Rina W." in t and "Nota dikirim ke emailnya sesudah Lunas" in t and g.locator("#email-bayar").count() == 0, "member terpilih"); cek(g.evaluate("document.activeElement.id") == "mc-ganti", "fokus ke Ganti"); foto(g, f"terpilih-{lebar}-{tema}")
            g.locator("#mc-ganti").click(); cek(g.locator("#email-bayar").input_value() == "", "Ganti mengosongkan"); cek(g.evaluate("document.activeElement.id") == "email-bayar", "fokus kembali ke email " + g.evaluate("document.activeElement.outerHTML.slice(0,80)")); g.context.close()
        g = bayar(b); ketik(g, "zaki"); cek("Belum ada member" in panel(g), "tidak ketemu"); ketik(g, "zakiyah"); cek(len(panggil(g, "pos_member_cari")) == 1, "yang tidak ketemu tidak dicari lagi"); foto(g, "kosong"); ketik(g, "zakiyah@gmail.com"); cek(not g.locator("#mc-hasil").inner_text() and len(panggil(g, "pos_member_email")) == 1, "email lengkap tetap jalan")
        ketik(g, "budi"); cek("satu huruf lagi" in panel(g), "terlalu banyak yang mirip"); ketik(g, "budis"); cek(g.locator("#mc-hasil button").count() == 1, "satu huruf lagi langsung ketemu")
        g.evaluate("window.__batas=1"); ketik(g, ""); ketik(g, "rina"); cek("Terlalu banyak cari member" in panel(g), "batas pencarian dijelaskan"); g.context.close()
        g = bayar(b, awal="window.__mirip=1;"); ketik(g, "rina"); cek("Namanya mirip" in panel(g), "nama mirip: ditanya huruf terakhir"); foto(g, "mirip"); g.evaluate("window.__galat='putus'"); ketik(g, "sari"); cek("Tidak ada sinyal" in panel(g), "tanpa sinyal"); foto(g, "putus"); g.context.close()
    if "2" in BAG:
        # scan tanpa kamera: ketik kode
        g = bayar(b, awal="Object.defineProperty(navigator,'mediaDevices',{value:undefined});"); g.locator("#mc-scan").click(); d = g.locator("dialog[open]"); d.wait_for(); cek(d.locator("video").count() == 0 and g.evaluate("document.activeElement.id") == "mc-kode", "tanpa kamera langsung ke kolom kode"); foto(g, "kode")
        g.fill("#mc-kode", "aaa aaa"); d.locator("button:text-is('Pakai kode ini')").click(); g.wait_for_timeout(200); cek("tidak cocok" in d.locator("[role=alert]").inner_text(), "kode salah dijelaskan"); g.keyboard.press("Escape"); cek(g.locator("dialog").count() == 0, "Escape menutup")
        g.locator("#mc-scan").click(); g.fill("#mc-kode", "7kq 4md"); g.keyboard.press("Enter"); g.wait_for_timeout(300); cek(g.locator("dialog").count() == 0 and "menunggu di Kolamnya" in panel(g), "kode benar: member terpilih"); foto(g, "scan-terpilih"); g.context.close()
        # kamera
        for lebar in (390, 360):
            g = bayar(b, awal=KAMERA, lebar=lebar); g.locator("#mc-scan").click(); g.locator("dialog video").wait_for(); g.wait_for_timeout(300); foto(g, f"kamera-{lebar}"); cek(g.evaluate("document.activeElement.tagName") == "H2", "papan ketik tidak menutupi kamera"); g.evaluate("window.__qr='https://contoh.id'"); g.clock.run_for(1500); g.wait_for_timeout(200); cek(not panggil(g, "pos_member_scan"), "QR lain diabaikan")
            g.evaluate("window.__qr='KOI:'+'a'.repeat(32)"); g.clock.run_for(1500); g.wait_for_timeout(400); cek(len(panggil(g, "pos_member_scan")) == 1 and g.locator("dialog").count() == 0, "QR kartu terbaca sekali"); cek(g.evaluate("window.__henti") == 1, "kamera dimatikan"); g.context.close()
        # iPhone: tanpa pembaca bawaan, jsQR membaca QR kartu Koi yang asli (agak miring, latar gelap)
        TOKEN = "KOI:" + "9f3a71c2d85e4b06" * 2
        g = bayar(b, awal=KAMERA + "delete window.BarcodeDetector;"); cek(not g.evaluate("!!window.jsQR"), "pembaca belum dimuat sebelum perlu"); g.locator("#mc-scan").click(); g.locator("dialog video").wait_for(); [g.wait_for_timeout(100) for _ in range(80) if not g.evaluate("!!window.jsQR")]; g.add_script_tag(url=dasar + "assets/qr-koi.js")
        g.evaluate("""async t=>{const i=new Image();i.src='data:image/svg+xml,'+encodeURIComponent(qrKoi(t).replace('<svg ','<svg width="300" height="300" '));await i.decode();kx.translate(320,240);kx.rotate(.12);kx.drawImage(i,-150,-150,300,300)}""", TOKEN)
        for _ in range(12):
            g.evaluate("kx.fillRect(400,400,1,1)"); g.clock.run_for(300); g.wait_for_timeout(120)
            if panggil(g, "pos_member_scan"): break
        cek([x["p_kode"] for x in panggil(g, "pos_member_scan")] == [TOKEN] and g.locator("dialog").count() == 0, "iPhone: QR kartu Koi terbaca"); cek(g.evaluate("window.__henti") == 1, "iPhone: kamera dimatikan"); g.context.close()
        g = bayar(b, awal=KAMERA + "delete window.BarcodeDetector;"); g.route("**/jsqr-*", lambda r: r.abort()); g.locator("#mc-scan").click(); g.locator("dialog .mc-kabar").wait_for(); cek("Ketik saja kode" in g.locator("dialog").inner_text() and g.evaluate("window.__henti") == 1, "pembaca gagal dimuat: ketik kode, kamera mati"); g.context.close()
        g = bayar(b, awal=KAMERA + "window.__tolak=1;"); g.locator("#mc-scan").click(); g.wait_for_timeout(400); cek("Kamera belum diizinkan" in g.locator("dialog").inner_text() and g.locator("dialog video").count() == 0, "kamera ditolak"); foto(g, "ditolak"); g.context.close()
    if "3" in BAG:
        import base64; JPG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==")
        for jawab, cara, mau, tak in (("email:antre", "sebut", "dikirim otomatis ke email Rina W.", "Kolam"), ("email:antre", "scan", "menunggu di Kolam", "kedaluwarsa"), ("kartu", "scan", "Nota menunggu di Kolam Rina W.", "email"), ("member_habis", "sebut", "sudah kedaluwarsa", "otomatis")):
            g = bayar(b, awal=f"window.__kirim={jawab!r};window.__tanpaEmail={'true' if jawab == 'kartu' else 'false'};")
            if cara == "sebut": ketik(g, "rina"); g.locator("#mc-hasil button").first.click()
            else: g.locator("#mc-scan").click(); g.fill("#mc-kode", "7KQ4MD"); g.keyboard.press("Enter"); g.locator("#mc-ganti").wait_for()
            g.fill("#nama-gelas", "Rina"); g.fill("#uang", "15000")
            with g.expect_file_chooser() as f: g.locator("#foto").click()
            f.value.set_files({"name": "a.png", "mimeType": "image/png", "buffer": JPG}); g.locator("img.prat").wait_for(); cek(g.locator("#lunas").is_enabled(), f"{jawab} {cara}: Lunas menyala"); g.locator("#lunas").click(); g.locator("#wa-status").wait_for(); g.wait_for_timeout(300)
            k = panggil(g, "pos_checkout_kirim")[-1]; k = k.get("p", k); cek(k.get("member_tiket") == ("t1" if cara == "sebut" else "t3") and not k.get("email"), f"{jawab} {cara}: tiket terkirim, tanpa email"); t = g.locator("#wa-status").inner_text(); cek(mau in t and tak not in t, f"{jawab} {cara}: {t}"); cek("••" not in g.evaluate("JSON.stringify(localStorage)"), "email tersamar tidak ditinggal di HP") if jawab == "email:antre" else None
            if cara == "sebut": foto(g, "lunas-" + jawab.split(":")[0])
            g.context.close()
        # Atur pemilik
        g = buka(b, peran="pemilik", shift=False, daftar={"menunggu": [], "aktif": []}, tunggu="nav"); g.locator("nav button", has_text="Atur").click(); g.locator("[data-seksi=member]").click(); g.locator("#mb-simpan").wait_for(); foto(g, "atur"); cek(not g.locator("#mb-sebut").is_checked() and "Kru Satu" in g.locator("#app").inner_text(), "bawaan mati, jumlah cari terlihat")
        g.locator("#mb-sebut").check(); g.fill("#mb-maks", "5"); g.locator("#mb-simpan").click(); g.wait_for_timeout(200); cek("10 sampai 300" in g.locator("#app").inner_text() and g.locator("#mb-sebut").is_checked(), "angka salah ditolak, isian tetap"); g.fill("#mb-maks", "80"); g.locator("#mb-simpan").click(); g.wait_for_timeout(300)
        cek(panggil(g, "pos_member_atur")[-1] == {"p_sebut": True, "p_scan": False, "p_maks": 80}, "tersimpan"); g.locator("#mb-balik").click(); g.wait_for_timeout(300); cek(not g.locator("#mb-sebut").is_checked(), "kembali ke sebelumnya"); g.context.close()
    b.close()
print("SEMUA LULUS" if not gagal else f"{len(gagal)} GAGAL: {gagal}"); sys.exit(bool(gagal))
