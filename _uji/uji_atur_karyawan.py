"""Atur dan Karyawan di Kasir (pemilik): menu berkelompok, kotak cari, satu pintu karyawan, tombol Kembali. Data karangan, semua RPC ditiru.
Jalankan: python _uji/uji_atur_karyawan.py"""
import collections, functools, http.server, pathlib, re, sys, threading
from playwright.sync_api import sync_playwright
sys.stdout.reconfigure(encoding="utf-8")
AKAR = pathlib.Path(__file__).resolve().parent.parent
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
sv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(H, directory=str(AKAR)))
threading.Thread(target=sv.serve_forever, daemon=True).start()
D = f"http://127.0.0.1:{sv.server_port}/kasir/"
T=r"""
const H=n=>new Date(Date.now()+2*36e5+n*864e5).toISOString().slice(0,10),lalu=m=>new Date(Date.now()-m*6e4).toISOString();const PANJANG=__P__,KOSONG=__K__;
window.__rpc=[];const jd=(off0)=>[0,1,2,3,4,5,6].map(i=>i===1&&off0!==1?{day:H(i),start:"16:00",end:"23:00",off:true}:{day:H(i),start:off0===2?"00:01":"16:00",end:"23:00",off:i===0&&off0===1});
const o=(id,name,x)=>({user_id:id,name,role:"kasir",hourly:null,monthly:1000000,hours:150,worked_hours:152,ot_hours:2,ot_pay:10000,ot_pending:0,late:1,base:1000000,bonus:0,libur_lebih:[],potong_libur:0,mangkir:0,hadir:22,libur:4,sakit:0,gross:1010000,claims:{issued:40,claimed:22},kas_kurang:0,waste:12000,last:null,schedule:jd(0),...x});
const SARI=PANJANG?"Maria Sari Wulandari Kusumaningrum Putri":"Sari";
const kru=KOSONG?[]:[o("u-sari",SARI,{last:{kind:"masuk",at:lalu(60)}}),o("u-bima","Bima",{hadir:20,late:3,libur:5,sakit:1,mangkir:1,kas_kurang:-5000,monthly:null,hourly:10000,schedule:jd(2),ot_pending:1}),o("u-dewi","Dewi",{hadir:21,late:0,schedule:jd(1)})];
const bos=o("u1","Pemilik Uji",{role:"pemilik",monthly:null,hadir:0,late:0,libur:0,schedule:[],gross:0,hours:0,worked_hours:0});
const staf=[{user_id:"u1",name:"Pemilik Uji",role:"pemilik",me:true,phone:"0811",last_seen:lalu(5),open_shift:false,mfa:true},...kru.map((k,i)=>({user_id:k.user_id,name:k.name,role:"kasir",me:false,phone:i===2?null:"0812",last_seen:lalu(60),open_shift:i===0,mfa:false}))];
const sdm={lembur_rate:5000,lembur_jam_normal:8,telat_menit:10,min_kru:2,bonus_on:false,bonus_mode:"lompat",bonus_t1:1000000,bonus_p1:1,bonus_t2:2000000,bonus_p2:2,libur_h_biasa:3,libur_h_ramai:7,libur_maks:1,libur_bulan:4,libur_potong:0,libur_bulan_sakit:false,libur_bawa_sisa:false,open_from:15,open_to:23};
const gk=(orang,nama,user_id)=>({orang,nama,user_id,gaji:1000000,pokok:1000000,hari_kerja:31,hari_bulan:31,lembur:0,lembur_jam:0,bonus:0,tambahan:0,tip:0,potong:0,ambil:0,total:1000000,bayar:1000000,sisa:1000000,libur:[],libur_lebih:0,jatah:4,catatan:[],dibayar_at:null,jatah_bulan:null});
let undangan=[];const atur={foto_tunai:false,tutup_menit:30,pesan_terakhir_menit:15,member_di_kasir:true,absen_hp_terdaftar:true,absen_offline:true,pengingat_pulang:false,pengumuman_on:false};
const jawab={pos_stock_status:()=>({ingredients:[{id:1,name:'SKM Uji',unit:'g',active:true,stock:0,min_qty:0,cost_per_unit:10,buy_unit:'kaleng',buy_qty:490},...[14,22].map(n=>({id:n,name:`Cup ${n} uji`,unit:'pcs',active:true,level:0,min_qty:n,cost_per_unit:n,buy_unit:'dus',buy_qty:n*10}))],recipes:[]}),pos_stok_lokasi:()=>[14,22].map(id=>({id,jenis:'kemasan',etalase:false,karavan:0,gudang:0,kunci:false,urut:id})),pos_stok_setelan_hitung:()=>({shift_jam:8}),pos_me:()=>({role:"pemilik",name:"Pemilik Uji",device:"approved",mfa:true,shift:null}),pos_catalog:()=>(C),pos_catalog_all:()=>(C),pos_devices_list:()=>[{id:"hp1abcdef",label:"iPad karavan",status:"approved"},{id:"hp2abcdef",label:"HP Rafi",status:"pending"}],
 pos_cabang_list:()=>[{id:1,nama:"Karavan Samarinda",kode:"K",aktif:true,jam_buka:15,jam_tutup:23,perangkat:[],staf:[]}],
 pos_payroll:()=>({from:H(-20),to:H(0),settings:sdm,bonus_days:[],staff:[bos,...kru]}),pos_schedule_week:p=>({from:p.p_from,settings:sdm,staff:kru.map(k=>({user_id:k.user_id,name:k.name,pattern:k.user_id==="u-dewi"?[]:[2,3,4,5,6,7].map(d=>({dow:d,start:"16:00",end:"23:00"}))})),
  days:[0,1,2,3,4,5,6].map(i=>({day:H(i),ramai:i>4,special:i===3?"Malam tahun baru":null,rows:kru.map((k,n)=>({user_id:k.user_id,start:"16:00",end:"23:00",off:n===i%3,auto:true,note:""})),leave:[]}))}),
 pos_leave_rekap:p=>({bulan:p.p_bulan.slice(0,7),maks:4,sakit_dihitung:false,bawa_sisa:false,potong:0,staff:kru.map(k=>({user_id:k.user_id,name:k.name,terpakai:k.libur,jatah:4,jatah_khusus:null,sisa:0,sakit:0,ok:k.libur,menunggu:0,lebih:0,hari:[5,12,19,26].map(d=>({day:p.p_bulan.slice(0,8)+String(d).padStart(2,"0"),kind:"libur",status:"ok"}))}))}),
 pos_absen_pulang_cepat:()=>[],pos_libur_larang:()=>[],pos_absen_catatan:()=>({telat:kru.length?[{name:"Bima",at:lalu(3000),menit:14},{name:SARI,at:lalu(6000),menit:11}]:[],offline:[],diisi_pemilik:[],belum_pulang:[]}),pos_pengumuman:()=>KOSONG?null:({id:1,isi:"Besok buka jam 14, bawa seragam baru.",at:lalu(300),baca:[{name:"Sari"}],belum:["Bima","Dewi"]}),
 pos_gaji_rekap:p=>({bulan:p.p_bulan.slice(0,7),kru:KOSONG?[]:[gk("g1",SARI,"u-sari"),gk("g2","Bima","u-bima"),gk("g3","Dewi","u-dewi"),gk("g4","Rafi",null)],tarif_lembur:5000,bonus_on:false,akun:[],berhenti:[]}),
 pos_security_status:()=>({staff:staf,kasir_count:kru.length,owner_open_shift:false,owner_notas_7d:0,old_open_shift:false,devices:1,invites:undangan,missing:KOSONG?["lokasi","batas_laci"]:["batas_laci"]}),
 pos_staff_invite_create:p=>{undangan.push({name:p.p_name,expires_at:lalu(-1440)});return {code:"12345678",name:p.p_name,expires_at:lalu(-1440)}},pos_staff_remove:()=>({name:"Bima",shifts:0,devices:1}),
 pos_leave_list:()=>KOSONG?[]:[{id:1,name:"Bima",day:H(6),kind:"libur",status:"menunggu"}],pos_cash_status:()=>({target:{shift_id:1,open:true,cashier:"Sari",expected:350000},moves:[],auto_close_hour:null,daily_target:null,drawer_limit:null,open_from:15,open_to:23}),pos_aturan_tutup:p=>{if(p&&p.p)Object.assign(atur,p.p);return {...atur}},
 pos_wa_laporan:()=>({aktif:false,batas_harian:100,batas_bulan:50000,terkirim:0,sampai:0,gagal:0,antre:0,biaya:0,biaya_per_pesan:357}),pos_expiry_status:()=>({soon:[],ingredients:[],closed_until:null}),pos_login_log:()=>[{name:"Sari",device:"iPad karavan",at:lalu(60)}],pos_weekly_report:()=>[],
 pos_setoran:()=>({tinggal:null,kurang:0,menunggu:[]}),pos_void_pending:()=>[],pos_held_list:()=>[],pos_cash_expense_pending:()=>[],pos_overtime_pending:()=>[],pos_waste_request_list:()=>[],pos_absen_koreksi_list:()=>({menunggu:[]}),pos_preorder_list:()=>[],pos_queue:()=>[],pos_stok_buka_list:()=>({sudah:true,items:[]}),booth_qris_list:()=>[],booth_print_list:()=>[],pos_malam_ini:()=>({}),pos_stok_untuk_kasir:()=>({low_stock:[],recipes:{}})};
const C={items:["Teh Tarik","Kopi Tarik","Sepasang","Milo","Lemon Tea","Matcha","Thai Tea"].map((n,i)=>({id:i+1,name:n,category:"Minuman",active:i!==3,has_options:false,variants:[{id:i*2+11,name:"SIZE M",price:15000,active:true},{id:i*2+12,name:"SIZE L",price:18000,active:true}]})),methods:[{id:1,name:"Tunai",kind:"tunai",active:true},{id:2,name:"QRIS",kind:"qris",active:true}],options:[],discounts:[],popular:[],sold_out:[]};
const sesi={user:{id:"u1",email:"bos@uji.id"},access_token:"x"};
window.supabase={createClient:()=>({auth:{onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}}},getSession:async()=>({data:{session:sesi}}),getUser:async()=>({data:{user:sesi.user}}),mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:"aal2",nextLevel:"aal2"}}),listFactors:async()=>({data:{totp:[]}})}},
rpc:async(f,p)=>{window.__rpc.push([f,p]);if((window.__tahan||{})[f])await new Promise(ok=>((window.__antre=window.__antre||{})[f]=window.__antre[f]||[]).push(ok));if(!jawab[f]){(window.__tak=window.__tak||new Set()).add(f);return {data:null,error:null}}return {data:structuredClone(jawab[f](p||{})),error:null}},storage:{from:()=>({upload:async()=>({data:{},error:null}),createSignedUrl:async()=>({data:null,error:null})})},channel:()=>({on(){return this},subscribe(){return this}}),removeChannel(){}})};
"""
def buka(b,lebar=390,tinggi=844,tema="dark",panjang=False,kosong=False,skala=1):
    cx=b.new_context(viewport={"width":lebar,"height":tinggi},device_scale_factor=skala,color_scheme=tema,service_workers="block",has_touch=lebar<760,locale="id-ID",timezone_id="Asia/Makassar")
    g=cx.new_page(); g.galat=[]; g.on("pageerror",lambda e:g.galat.append(str(e))); g.on("console",lambda m:g.galat.append(m.text) if m.type=="error" and "Failed to load" not in m.text else None)
    js=T.replace("__P__","true" if panjang else "false").replace("__K__","true" if kosong else "false")
    g.route("**/*",lambda r:r.fulfill(status=200,content_type="text/javascript",body=js) if "supabase" in r.request.url and r.request.url.split("?")[0].endswith(".js") else (r.continue_() if "127.0.0.1" in r.request.url or "fonts." in r.request.url else r.abort()))
    g.goto(D); g.locator('#tab [data-tab="atur"]').click(); g.locator("#cari-apa").wait_for(); g.wait_for_timeout(900); return g

gagal = []
def cek(ok, t):
    print(("lolos  " if ok else "GAGAL  ") + t, flush=True)
    if not ok: gagal.append(t)
def judul(g): return g.locator(".at-bl h2").inner_text().split("\n")[0].strip().lower() if g.locator(".at-bl").count() else "atur"
def seksi(g, n): g.locator(f'[data-seksi="{n}"]').click()
def ke(g, k): g.locator(f'[data-ke="{k}"]').first.click()
def balik(g): g.locator("#atur-balik").click()
def rpc(g, f): return g.evaluate("f=>window.__rpc.filter(x=>x[0]===f).map(x=>x[1])", f)
def tunggu(g, js): g.wait_for_function(js, timeout=8000)
def lebar(g): return g.evaluate("document.documentElement.scrollWidth<=innerWidth")

def utama(b):
    g = buka(b); g.on("dialog", lambda d: d.accept())
    cek(g.locator(".at-kl > h2").all_inner_texts()[:4] and [x.lower() for x in g.locator(".at-kl > h2").all_inner_texts()] == ["karyawan", "jualan", "toko", "alat"], "Atur: empat kelompok")
    cek("staf" not in g.locator("#app").inner_text().lower(), "kata Staf tidak ada di Atur")
    cek("1 orang sedang masuk" in g.locator(".at-mlm").inner_text(), "pita menyebut siapa yang masuk")
    # kotak cari memakai kata sehari-hari
    for q, h in [("daftar pegawai", "Daftarkan karyawan baru"), ("gaji", "Gaji"), ("libur", "Jam buka dan libur"), ("struk", "Printer"), ("naik gaji", "Ubah upah"), ("pecat", "Keluarkan karyawan")]:
        g.fill("#cari-apa", q); cek(h in g.locator("#atur-isi .at-tx b").all_inner_texts(), f"cari '{q}' menemukan {h}")
    g.fill("#cari-apa", "zzz"); cek("Tidak ada yang cocok" in g.locator("#atur-isi").inner_text(), "cari kosong memberi saran")
    g.fill("#cari-apa", "ubah upah"); g.locator("#atur-isi .at-br").first.click()
    cek("upah siapa" in g.locator("#staf-daftar h2").first.inner_text().lower(), "cari upah: tinggal pilih orangnya")
    g.locator('[data-orang="u-bima"]').click(); cek(judul(g) == "upah" and g.locator("#up-u-bima").input_value() == "10000", "pilih Bima langsung ke upahnya")
    g.fill("#up-u-bima", "12.000"); g.locator('[data-upah="u-bima"]').click(); tunggu(g, "window.__rpc.some(x=>x[0]==='pos_pay_rate_save')")
    cek(rpc(g, "pos_pay_rate_save") == [{"p_user": "u-bima", "p_hourly": 12000}], "upah terkirim untuk orang yang benar")
    # tombol Kembali di layar dan di HP mundur satu langkah
    balik(g); cek(judul(g) == "karyawan", "Kembali di layar: ke daftar"); g.locator('[data-orang="u-dewi"]').click(); g.wait_for_timeout(200)
    g.go_back(); g.wait_for_timeout(300); cek(judul(g) == "karyawan", "Kembali di HP: satu langkah"); g.go_back(); g.wait_for_timeout(300)
    cek(judul(g) == "atur" and g.locator('#tab [data-tab="atur"]').get_attribute("aria-current") == "page", "Kembali di HP: pulang ke Atur")
    g.fill("#cari-apa", "")
    # tiga tugas dari pemilik, paling banyak dua ketukan sampai terlihat
    ke(g, "karyawan||baru"); cek(g.locator("#staf-nama").is_visible(), "daftarkan karyawan baru: satu ketukan")
    g.locator("#staf-buat").click(); g.wait_for_timeout(200); cek(not rpc(g, "pos_staff_invite_create"), "nama kosong tidak membuat kode")
    g.fill("#staf-nama", "Contoh Nia"); g.locator("#staf-buat").click(); g.locator("#staf-kode").wait_for()
    cek(rpc(g, "pos_staff_invite_create") == [{"p_name": "Contoh Nia"}] and "12345678" in g.locator("#staf-undang a").get_attribute("href"), "kode dibuat dan siap dikirim lewat WA")
    cek("panduan%2F" in g.locator("#staf-undang a").get_attribute("href") and g.locator('a[href*="sop.html"]').count() == 0, "undangan menuju panduan terkunci, bukan SOP lama")
    g.locator('#tab [data-tab="atur"]').click(); g.wait_for_timeout(200); cek(judul(g) == "atur", "ketuk tab Atur lagi: pulang ke depan")
    seksi(g, "karyawan"); g.locator('[data-orang="u-sari"]').click()
    r = g.locator(".at-br b").all_inner_texts(); cek({"Upah", "Jadwal", "Jatah libur", "Absen", "Slip gaji", "Keluarkan dari Kasir"} <= set(r), "ketuk nama: upah, jadwal, libur terlihat")
    ke(g, "karyawan|u-sari|jadwal"); cek(g.locator("#pl-m-u-sari-2").input_value() == "16:00" and g.locator("#jd-h-u-sari").count() == 1, "jadwal mingguan dan satu hari")
    g.fill("#pl-m-u-sari-2", "15:00"); g.locator('[data-pola="u-sari"]').click(); tunggu(g, "window.__rpc.some(x=>x[0].startsWith('pos_')&&JSON.stringify(x[1]||{}).includes('15:00'))")
    x = g.evaluate("window.__rpc.filter(x=>JSON.stringify(x[1]||{}).includes('15:00'))"); cek(len(x) == 1 and x[0][1]["p_user"] == "u-sari", f"jadwal mingguan tersimpan sekali untuk orang yang benar ({x[0][0]})")
    g.wait_for_timeout(400); g.fill("#jd-h-u-sari", "2027-01-05"); g.fill("#jd-m-u-sari", "17:00"); g.fill("#jd-s-u-sari", "22:00"); g.get_by_role("button", name="Ubah hari itu").click(); tunggu(g, "window.__rpc.some(x=>x[0]==='pos_schedule_save')")
    cek(rpc(g, "pos_schedule_save") == [{"p_day": "2027-01-05", "p_user": "u-sari", "p_start": "17:00", "p_end": "22:00", "p_note": ""}], "jadwal satu hari tersimpan untuk tanggal yang dipilih")
    balik(g); ke(g, "karyawan|u-sari|jatah"); g.fill("#jt-u-sari", "5"); g.locator('[data-jatah="u-sari"]').click(); tunggu(g, "window.__rpc.some(x=>x[0]==='pos_libur_jatah_set')")
    cek(rpc(g, "pos_libur_jatah_set") == [{"p_user": "u-sari", "p_jatah": 5}], "jatah libur tersimpan")
    balik(g); ke(g, "karyawan|u-sari|absen"); g.locator("#isi-absen summary").first.click(); g.fill("#ia-jam", g.locator("#ia-jam").get_attribute("max")); g.locator("#ia-simpan").click(); tunggu(g, "window.__rpc.some(x=>x[0]==='pos_absen_isi')")
    cek(rpc(g, "pos_absen_isi")[0]["p_user"] == "u-sari", "betulkan absen untuk orang yang benar")
    # belum terdaftar: nama sudah terisi
    g.locator('#tab [data-tab="atur"]').click(); seksi(g, "karyawan"); g.locator('[data-belum="g4"]').click(); cek(g.locator("#staf-nama").input_value() == "Rafi", "Daftarkan Rafi: namanya sudah terisi"); balik(g)
    ke(g, "karyawan||minggu"); cek(g.locator(".mg-hari").count() == 7, "jadwal 7 hari semua karyawan tampil"); balik(g)
    g.locator('[data-orang="u-bima"]').click(); ke(g, "karyawan|u-bima|keluar"); g.fill("#kel-alasan", "contoh"); g.locator("[data-keluarkan]").click(); tunggu(g, "window.__rpc.some(x=>x[0]==='pos_staff_remove')")
    x = rpc(g, "pos_staff_remove")[0]; g.wait_for_timeout(400); cek(x["p_user"] == "u-bima" and x["p_block_devices"] is True and judul(g) == "karyawan", "keluarkan, lalu kembali ke daftar")
    cek(not g.galat, f"tanpa galat JavaScript {g.galat[:2]}"); g.context.close()

def toko(b):
    g = buka(b, tema="light")
    seksi(g, "jam"); g.locator("#oto-buka").wait_for(); g.fill("#oto-buka", "14"); g.locator("#oto-simpan").click(); tunggu(g, "window.__rpc.some(x=>x[0]==='pos_settings_save')")
    cek(rpc(g, "pos_settings_save") == [{"p": {"open_from": 14, "open_to": 23}}], "simpan jam tidak menyentuh target dan batas laci")
    g.fill("#libur-tgl", "2027-01-02"); g.locator("#libur-simpan").click(); tunggu(g, "window.__rpc.some(x=>x[0]==='pos_holiday_set')"); cek(rpc(g, "pos_holiday_set") == [{"p_until": "2027-01-02"}], "libur sementara tersimpan"); balik(g)
    seksi(g, "laci"); g.locator("#oto-target").wait_for(); g.fill("#oto-target", "900000"); g.locator("#oto-simpan").click(); tunggu(g, "window.__rpc.filter(x=>x[0]==='pos_settings_save').length===2")
    cek(rpc(g, "pos_settings_save")[1] == {"p": {"auto_close_hour": None, "daily_target": 900000, "drawer_limit": None}}, "simpan laci tidak menyentuh jam buka"); balik(g)
    seksi(g, "umum"); g.locator("#pg-nyala").click(); g.locator("#pg-mati").wait_for(); cek({"p": {"pengumuman_on": True}} in rpc(g, "pos_aturan_tutup"), "pengumuman bisa dinyalakan di tempatnya"); balik(g)
    seksi(g, "metode"); g.locator('[data-aturan="foto_tunai"]').check(); tunggu(g, "window.__rpc.some(x=>x[0]==='pos_aturan_tutup'&&x[1].p&&x[1].p.foto_tunai===true)"); cek(lebar(g), "foto bukti untuk tunai: tersimpan saat diketuk"); balik(g)
    seksi(g, "karyawan"); g.locator("#aturan-absen summary").first.click(); g.locator('[data-aturan="pengingat_pulang"]').check(); tunggu(g, "window.__rpc.some(x=>x[0]==='pos_aturan_tutup'&&x[1].p&&x[1].p.pengingat_pulang)"); cek(True, "aturan absen tersimpan saat diketuk"); balik(g)
    seksi(g, "gaji"); g.locator("#gj-bonus").click(); g.locator("#sdm-bonus_on").wait_for(); cek(True, "Atur bonus omzet membuka aturannya"); balik(g); cek(judul(g) == "gaji", "Kembali dari bonus: ke Gaji")
    cek(not g.galat, f"tanpa galat JavaScript {g.galat[:2]}"); g.context.close()

def lambat(b):
    # Muatan latar tiba SESUDAH pemilik mengetik: ketikan tidak boleh kembali ke angka lama.
    g = buka(b, tema="light")
    def tahan(*f): g.evaluate("f=>{window.__tahan=Object.fromEntries(f.map(x=>[x,true]))}", list(f))
    def lepas(f):
        tunggu(g, f"((window.__antre||{{}}).{f}||[]).length>0")
        g.evaluate("f=>{delete window.__tahan[f];window.__antre[f].splice(0).forEach(x=>x())}", f); g.wait_for_timeout(250)
    def uji(nama, sec, rpcs, isian, lepas2=None):
        tahan(*rpcs); seksi(g, sec)
        for i, v in isian.items(): g.locator("#" + i).wait_for(); g.fill("#" + i, v)
        for f in rpcs: lepas(f)
        dapat = {i: g.locator("#" + i).input_value() for i in isian}
        cek(dapat == isian, f"{nama}: ketikan bertahan saat muatan latar tiba {dapat if dapat != isian else ''}")
    uji("jam", "jam", ["pos_aturan_tutup"], {"oto-buka": "14", "oto-pt": "25"})
    g.locator("#oto-simpan").click(); tunggu(g, "window.__rpc.some(x=>x[0]==='pos_settings_save')")
    cek(rpc(g, "pos_settings_save")[0] == {"p": {"open_from": 14, "open_to": 23}}, "jam yang tersimpan = jam yang diketik"); g.wait_for_timeout(300)
    cek(g.locator("#oto-buka").input_value() == "15", "sesudah disimpan, isian mengikuti jawaban server"); balik(g)
    uji("laci", "laci", ["pos_cash_status"], {"oto-target": "900000", "oto-batas": "750000", "oto-tm": "45", "tinggal-isi": "300.000"})
    g.locator("#tinggal-simpan").click(); tunggu(g, "window.__rpc.some(x=>x[0]==='pos_setoran_atur')"); g.wait_for_timeout(300)
    cek(g.locator("#oto-batas").input_value() == "750000", "laci: menyimpan satu kartu tidak menghapus ketikan di kartu lain"); balik(g)
    seksi(g, "menu"); g.locator('[data-menu="1"]').click(); g.fill("#hrg-11", "17000"); g.fill("#vn-baru", "Botol"); g.fill("#vh-baru", "9000"); g.locator("#uk-tambah").click(); tunggu(g, "window.__rpc.some(x=>x[0]==='pos_menu_ukuran')"); g.wait_for_timeout(400)
    cek(g.locator("#vn-baru").input_value() == "", "ukuran baru: isian kosong lagi sesudah tersimpan")
    cek(g.locator("#hrg-11").input_value() == "17000", "harga yang sedang diketik tidak hilang saat ukuran lain disimpan"); balik(g); balik(g)
    g.fill("#cari-apa", "ubah upah"); g.locator("#atur-isi .at-br").first.click(); g.locator('[data-orang="u-bima"]').click()
    g.fill("#up-u-bima", "12000"); g.evaluate("KasirApp.render(true)"); cek(g.locator("#up-u-bima").input_value() == "12000", "upah: ketikan bertahan saat digambar ulang"); balik(g); balik(g)
    g.fill("#cari-apa", ""); seksi(g, "karyawan"); ke(g, "karyawan||minggu")
    awal = g.locator("#hk-tgl").input_value(); g.fill("#hk-tgl", "2030-01-05"); g.evaluate("KasirApp.render(true)")
    cek(g.locator("#hk-tgl").input_value() == "2030-01-05", "hari khusus: tanggal pilihan bertahan di minggu yang sama")
    g.locator('[data-mg="7"]').click(); g.wait_for_timeout(300); cek(g.locator("#hk-tgl").input_value() not in ("2030-01-05", awal), "pindah minggu: tanggal pilihan lama tidak terbawa")
    cek(not g.galat, f"tanpa galat JavaScript {g.galat[:2]}"); g.context.close()

def jari(b):
    # Muatan latar tiba TEPAT saat tombol sedang ditekan: tombolnya tidak boleh diganti, ketukannya harus sampai.
    def tekan(tab, tombol, f, sampai):
        g = buka(b); g.evaluate("f=>{window.__tahan={[f]:true}}", f)
        g.evaluate("t=>{KasirPemilik.reset();KasirApp.S.tab=t;KasirPemilik.masuk(t);KasirApp.render()}", tab)
        tunggu(g, f"((window.__antre||{{}}).{f}||[]).length>0")
        t = g.locator(tombol).first; t.scroll_into_view_if_needed(); k = t.bounding_box()
        g.mouse.move(k["x"] + k["width"] / 2, k["y"] + k["height"] / 2); g.mouse.down()
        g.evaluate("f=>{delete window.__tahan[f];window.__antre[f].splice(0).forEach(x=>x())}", f); g.wait_for_timeout(300)
        g.mouse.up(); g.wait_for_timeout(400)
        cek(sampai(g), f"{tab}: ketukan sampai walau {f} tiba saat tombol ditekan"); return g
    for f in ("pos_payroll", "pos_catalog_all"):
        g = tekan("atur", '[data-seksi="menu"]', f, lambda g: judul(g) == "menu")
        cek(g.locator('[data-nama-menu="Teh Tarik"]').count() == 1, f"{f}: daftar menu terisi sesudah jari diangkat"); g.context.close()
    g = tekan("stok", '[data-stok-seksi="belanja"]', "pos_stock_status", lambda g: g.evaluate("document.querySelector('[data-stok-seksi=\"belanja\"]').getAttribute('aria-pressed')") == "true"); g.context.close()
    # Stok: muatan yang selesai belakangan tidak boleh mengembalikan nama lama yang sedang diganti.
    g = buka(b); g.locator('#tab [data-tab="stok"]').click(); g.locator('[data-edit="1"]').wait_for(); g.wait_for_timeout(300)
    g.evaluate("window.__tahan={pos_stok_faktor:true}"); g.locator("#stok-muat").click(); tunggu(g, "((window.__antre||{}).pos_stok_faktor||[]).length>0")
    g.locator('[data-edit="1"]').click(); g.fill("#ed-nama", "SKM Uji 490 g")
    g.evaluate("()=>{window.__tahan={};window.__antre.pos_stok_faktor.splice(0).forEach(x=>x())}"); g.wait_for_timeout(400)
    cek(g.locator("#ed-nama").input_value() == "SKM Uji 490 g", "stok: nama yang sedang diketik bertahan saat muatan selesai")
    g.locator("#ed-simpan").click(); tunggu(g, "window.__rpc.some(x=>x[0]==='pos_ingredient_save')"); g.wait_for_timeout(300)
    cek(rpc(g, "pos_ingredient_save")[0]["p"]["name"] == "SKM Uji 490 g" and g.locator("#ed-nama").input_value() == "SKM Uji", "stok: yang tersimpan = yang diketik, lalu isian mengikuti server")
    cek(not g.galat, f"stok: tanpa galat JavaScript {g.galat[:2]}"); g.context.close()
    # Stok: isian bahan pertama tidak boleh terbawa ke bahan lain, walau namanya hanya beda angka (hitungan gudang bisa tersimpan di bahan yang salah).
    g = buka(b); g.locator('#tab [data-tab="stok"]').click(); g.locator('[data-edit="22"]').wait_for(); g.wait_for_timeout(300)
    isian = lambda: {i: g.locator("#" + i).input_value() for i in ("ed-nama", "ed-min", "ed-harga", "ed-kemasan", "ed-isi", "ed-urut", "pin-qty", "gud-hitung")}
    g.locator('[data-edit="22"]').click(); asli = isian(); g.locator('[data-edit="14"]').click()
    for i in asli: g.fill("#" + i, "7")
    g.locator('[data-edit="22"]').click(); g.wait_for_timeout(150); g.evaluate("KasirApp.render(true)"); d = isian()
    cek(d == asli, f"stok: ketikan bahan pertama tidak terbawa ke bahan kedua { {k: v for k, v in d.items() if v != asli[k]} }")
    g.locator('[data-edit="14"]').click(); cek(g.locator("#gud-hitung").input_value() == "7", "stok: kembali ke bahan pertama, hitungan gudangnya masih ada"); g.context.close()
    # Gambar ulang yang ditahan harus tetap jalan walau ketukannya tidak jadi: layar tidak boleh beku dengan data lama.
    for nama, akhir in {"digeser keluar tombol": None, "sentuhan dibatalkan": "document.body.dispatchEvent(new PointerEvent('pointercancel',{bubbles:true,pointerId:1}))",
                        "pindah aplikasi": "window.dispatchEvent(new Event('blur'))"}.items():
        g = buka(b); g.evaluate("window.__tahan={pos_payroll:true}")
        g.evaluate("()=>{KasirPemilik.reset();KasirPemilik.masuk('atur');KasirApp.render()}"); tunggu(g, "((window.__antre||{}).pos_payroll||[]).length>0")
        k = g.locator('[data-seksi="menu"]').bounding_box(); g.mouse.move(k["x"] + 20, k["y"] + 20); g.mouse.down()
        g.evaluate("()=>{window.__tahan={};window.__antre.pos_payroll.splice(0).forEach(x=>x())}"); g.wait_for_timeout(300)
        diam = "sedang masuk" not in g.locator(".at-mlm").inner_text()
        if akhir: g.evaluate(akhir)
        else: g.mouse.move(2, 2); g.mouse.up()
        g.wait_for_timeout(400); cek(diam and "1 orang sedang masuk" in g.locator(".at-mlm").inner_text(), f"{nama}: layar menyusul dengan data baru"); g.context.close()

def sempit(b):
    for l, tema, pj, ks in [(320, "light", True, False), (390, "dark", False, True), (1180, "light", False, False)]:
        g = buka(b, l, 800, tema, pj, ks); jelek = [] if lebar(g) else ["atur"]
        for s in ["karyawan", "gaji", "umum", "menu", "metode", "diskon", "jam", "laci", "cabang", "printer", "perangkat", "wa", "backup"]:
            seksi(g, s); g.wait_for_timeout(180)
            if not lebar(g) or not g.locator("#app .card, #app .tulang").count(): jelek.append(s)
            balik(g)
        seksi(g, "karyawan")
        for u in ([] if ks else ["|u-sari|"]) + ["||baru", "||minggu", "||libur", "||catatan", "||rapor", "||login"]:
            ke(g, "karyawan" + u); g.wait_for_timeout(150)
            if not lebar(g) or not g.locator("#app .card").count(): jelek.append(u)
            balik(g)
        cek(not jelek and not g.galat, f"lebar {l}{' kosong' if ks else ''}: semua bagian terisi dan muat {jelek} {g.galat[:2]}"); g.context.close()

ganda = {f.name: [k for k, v in collections.Counter(re.findall(r"^(?:async )?function (\w+)\(", f.read_text(encoding="utf-8"), re.M)).items() if v > 1] for f in (AKAR / "kasir").glob("*.js")}
cek(not any(ganda.values()), f"tidak ada fungsi bernama sama di satu berkas {({k: v for k, v in ganda.items() if v})}")
with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge")
    for f in (utama, toko, lambat, jari, sempit):
        if len(sys.argv) < 2 or f.__name__ in sys.argv[1:]: f(b)
    b.close()
sys.exit(1 if gagal else 0)
