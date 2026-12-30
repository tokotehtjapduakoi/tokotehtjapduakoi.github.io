// Karyawan harus disetujui pemilik sebelum bisa apa-apa (kasir/masuk-acc.sql). Semua SQL dipasang di PGlite dengan urutan _uji/db.py; database asli tidak disentuh.
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync, existsSync } from "node:fs";
import { test, before } from "node:test";
import assert from "node:assert/strict";

const akar = new URL("../", import.meta.url), baca = (f) => readFileSync(new URL(f, akar), "utf8");
const BERKAS = [...baca("_uji/db.py").matchAll(/AKAR((?: \/ "[^"]+")+)/g)].map((m) => [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]).join("/")).filter((f) => f.endsWith(".sql"));
let db, bos, bos2, ani, budi, tamu;
const HP = "a".repeat(32), HP2 = "b".repeat(32), SESI = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const klaim = (id, sesi, aal = "aal1") => ({ sub: id, role: "authenticated", aal, ...(sesi ? { session_id: SESI(sesi) } : {}) });
async function jalan(tx, k, q, p) {
  await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(k)]);
  await tx.exec("set local role " + (k.role || "authenticated")); return (await tx.query(q, p)).rows;
}
const sbg = (k, q, ...p) => db.transaction((tx) => jalan(tx, k, q, p));
const satu = async (k, q, ...p) => Object.values((await sbg(k, q, ...p))[0])[0];
const kala = (jam) => new Date(Date.now() + jam * 36e5).toISOString();
const orang = async (nama, peran) => { const id = (await db.query("insert into auth.users(email) values ($1) returning id", [nama + "@uji.id"])).rows[0].id;
  if (peran) await db.query("insert into kk_staff(user_id, role, name) values ($1, $2, $3)", [id, peran, nama]); return id; };
const masuk = (k, hp = HP, lagi = false) => satu(k, "select pos_masuk($1, 'HP Uji', $2)", hp, lagi);
const daftar = () => satu(klaim(bos, 9, "aal2"), "select pos_masuk_daftar()");
const putus = async (ok, siapa = klaim(bos, 9, "aal2")) => satu(siapa, "select pos_masuk_putus($1, $2)", (await daftar()).menunggu[0].id, ok);
const setuju = async (k, hp = HP) => { await masuk(k, hp, true); await putus(true); };
const boleh = (k) => satu(k, "select kk_is_staff()");
const bersih = () => db.exec("delete from pos_masuk; delete from pos_attendance; truncate pos_shifts cascade; update pos_masuk_setelan set nyala = true; update pos_devices set revoked_at = null");
const buka = (k) => satu(k, "select pos_shift_open($1, 0)", HP);
const tutupLangsung = (u, serah = false) => db.query("update pos_shifts set closed_at = now(), handover = $2 where cashier = $1 and closed_at is null", [u, serah]);

before(async () => {
  db = new PGlite({ extensions: { pgcrypto } });
  assert.ok(BERKAS.includes("kasir/masuk-acc.sql"), "masuk-acc.sql terdaftar di db.py");
  for (const f of BERKAS) if (existsSync(new URL(f, akar))) try { await db.exec(baca(f)); } catch (e) { throw new Error(f + ": " + e.message); }
  for (const f of ["kolam/juara.sql", "booth/tv.sql", "booth/r2.sql", "booth/antrean-cetak.sql", "booth/antrean-printer.sql", "booth/email-kenangan.sql"]) try { await db.exec(baca(f)); } catch (e) { throw new Error(f + ": " + e.message); }
  await db.exec(baca("kasir/masuk-acc.sql")); // aman diulang
  await db.exec("create or replace function pos__shift_jalan() returns boolean language sql stable as 'select true'; update pos_settings set auto_close_hour = null");
  bos = await orang("Bos", "pemilik"); bos2 = await orang("Bosdua", "pemilik"); ani = await orang("Ani", "kasir"); budi = await orang("Budi", "kasir"); tamu = await orang("Tamu");
  // data supaya kebocoran terlihat, bukan kebetulan kosong
  await db.exec(`insert into pos_items(name, category, sort) values ('Teh Uji', 'Minuman', 1); insert into pos_variants(item_id, name, price) select id, 'SIZE M', 15000 from pos_items where name = 'Teh Uji'`);
});

// Semua fungsi yang boleh dipanggil akun masuk, dipanggil dengan isian kosong. Galat atau hasilnya dibandingkan antar akun.
async function sidik(k) {
  const f = (await db.query(`select p.oid::regprocedure::text as sig, p.proname as nama, p.pronargs as n, p.proretset as rs, array(select format_type(t, null) from unnest(p.proargtypes::oid[]) t) as t
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.prorettype <> 'trigger'::regtype and has_function_privilege('authenticated', p.oid, 'execute') order by 1`)).rows;
  const h = new Map();
  for (const x of f) {
    let v; try { await db.transaction(async (tx) => { const r = await jalan(tx, k, `select ${x.nama}(${x.t.map((t) => `null::${t}`).join(", ")}) as v`, []); v = "isi:" + JSON.stringify(r); throw new Error("__batal__"); }); }
    catch (e) { if (e.message !== "__batal__") v = "galat:" + e.message; }
    h.set(x.sig, v.replace(/\d{4}-\d\d-\d\dT[^"]+|\d+\.\d+/g, "T").replaceAll(k.sub, "SAYA"));
  }
  return h;
}
// Boleh berbeda dari orang luar: hanya menyebut peran/nama sendiri, atau justru melarang staf ikut program pelanggan.
const BEDA_WAJAR = /^(pos_masuk|kk_peran_saya|booth_me|pos_staff_join|kk_claim_code|kk_daftar_email|kk_sambung_selesai|kk_juara_catat|kk_juara_papan|keu_hak_saya)\(/;

test("belum disetujui = sama dengan orang luar di SEMUA fungsi, tabel, dan berkas", async () => {
  await bersih(); const k = klaim(ani, 1); assert.equal((await masuk(k)).status, "tunggu");
  const a = await sidik(k), t = await sidik(klaim(tamu, 2)), bocor = [...a].filter(([s, v]) => v !== t.get(s) && !BEDA_WAJAR.test(s));
  assert.deepEqual(bocor, []); assert.ok(a.size > 400, "jumlah fungsi " + a.size);
  // uji ini memang bisa melihat kebocoran: sesudah disetujui, puluhan fungsi berubah
  await putus(true); const b = await sidik(k), terbuka = [...b].filter(([s, v]) => v !== t.get(s)).map((x) => x[0]);
  console.log(`# ${a.size} fungsi diperiksa, ${terbuka.length} terbuka sesudah disetujui`);
  assert.ok(terbuka.length > 70, "terbuka " + terbuka.length);
  for (const n of ["pos_catalog", "pos_my_notas", "pos_preorder_list", "pos_attend", "cb_data", "pos_checkout", "pos_panduan_buka", "pos_void_request", "booth_qris_list", "kk_check_voucher"]) assert.ok(terbuka.some((s) => s.startsWith(n + "(")), n);
  // yang memakai penjaga staf di badannya semuanya ikut tertutup, tanpa kecuali
  const jaga = (await db.query("select oid::regprocedure::text s from pg_proc where pronamespace = 'public'::regnamespace and prosrc ~ 'not (public\\.)?kk_is_staff\\(\\)' and has_function_privilege('authenticated', oid, 'execute')")).rows.map((r) => r.s);
  assert.ok(jaga.length > 60); for (const s of jaga) if (!/^pos_waste_record/.test(s)) assert.match(a.get(s), /^galat:/, s);
});

test("tabel dan berkas foto juga tertutup", async () => {
  await bersih(); const k = klaim(ani, 1); await masuk(k);
  const foto = (q) => sbg(q, "insert into storage.objects(bucket_id, name) values ('bukti', $1)", `${q.sub}/x${Math.random()}.jpg`);
  await assert.rejects(foto(k)); await db.query("insert into storage.objects(bucket_id, name) values ('bukti', 'rahasia/a.jpg')");
  assert.equal((await sbg(k, "select 1 from storage.objects where bucket_id = 'bukti'")).length, 0);
  for (const t of ["pos_masuk", "pos_masuk_sesi", "pos_masuk_setelan", "pos_masuk_kabar"]) await assert.rejects(sbg(k, "select * from " + t), t);
  await putus(true); await foto(k); assert.ok((await sbg(k, "select 1 from storage.objects where bucket_id = 'bukti'")).length > 0);
});

test("izin milik orang + HP + sesi itu saja; sesi baru di HP yang sama tersambung sendiri", async () => {
  await bersih(); await setuju(klaim(ani, 1));
  assert.equal(await boleh(klaim(ani, 1)), true); assert.equal(await boleh(klaim(budi, 1)), false, "orang lain");
  assert.equal(await boleh(klaim(ani, 2)), false, "sesi lain"); assert.equal(await boleh(klaim(ani, null)), false, "tanpa sesi");
  assert.equal((await masuk(klaim(ani, 3), HP2)).status, "tunggu", "HP lain minta lagi"); assert.equal(await boleh(klaim(ani, 3)), false);
  assert.equal((await masuk(klaim(ani, 4))).status, "boleh", "keluar otomatis lalu masuk lagi"); assert.equal(await boleh(klaim(ani, 4)), true);
  assert.equal((await db.query("select count(*)::int n from pos_masuk where user_id = $1 and device = $2", [ani, HP])).rows[0].n, 1);
});

test("hanya pemilik dengan 2 langkah yang memutuskan dan mengatur", async () => {
  await bersih(); await setuju(klaim(budi, 5)); await masuk(klaim(ani, 1)); const id = (await daftar()).menunggu[0].id;
  for (const k of [klaim(ani, 1), klaim(budi, 5), klaim(budi, 5, "aal2"), klaim(tamu, 6, "aal2"), klaim(bos, 9), { role: "anon" }]) {
    await assert.rejects(sbg(k, "select pos_masuk_putus($1, true)", id)); await assert.rejects(sbg(k, "select pos_masuk_daftar()"));
    await assert.rejects(sbg(k, "select pos_masuk_atur(false, 16, 60)")); await assert.rejects(sbg(k, "select pos_masuk_kembalikan()")); await assert.rejects(sbg(k, "select pos_masuk_keluarkan($1)", id)); }
  await satu(klaim(bos2, 8, "aal2"), "select pos_masuk_putus($1, true)", id); assert.equal(await boleh(klaim(ani, 1)), true, "pemilik kedua juga bisa");
  await assert.rejects(satu(klaim(bos, 9, "aal2"), "select pos_masuk_putus($1, false)", id), /Sudah diputuskan/);
  assert.equal(await boleh(klaim(bos, 9)), true, "pemilik tidak pernah tertahan"); assert.equal((await masuk(klaim(bos, 9))).status, "boleh");
  await assert.rejects(masuk(klaim(tamu, 6)), /Khusus kasir/);
});

test("ditolak: tetap tertutup, minta lagi dibatasi", async () => {
  await bersih(); const k = klaim(ani, 1); await masuk(k); await putus(false);
  assert.equal((await masuk(k)).status, "ditolak"); assert.equal(await boleh(k), false); assert.equal((await daftar()).menunggu.length, 0);
  assert.equal((await masuk(k, HP, true)).status, "tunggu"); assert.equal((await daftar()).menunggu.length, 1);
  for (let i = 0; i < 4; i++) { await putus(false); await masuk(k, HP, true); }
  await putus(false); await assert.rejects(masuk(k, HP, true), /Terlalu sering/);
});

test("dikeluarkan: tertutup saat itu juga, juga di sesi baru; HP diblokir ikut menutup", async () => {
  await bersih(); const k = klaim(ani, 1); await setuju(k); await buka(k); const id = (await daftar()).aktif[0].id;
  assert.equal((await satu(klaim(bos, 9, "aal2"), "select pos_masuk_keluarkan($1)", id)).shift_buka, true);
  assert.equal(await boleh(k), false, "shift terbuka pun tidak menahan"); await assert.rejects(sbg(k, "select pos_catalog()"), /Khusus kasir/);
  assert.equal((await masuk(klaim(ani, 2))).status, "dikeluarkan"); assert.equal(await boleh(klaim(ani, 2)), false);
  await bersih(); await setuju(k); await satu(klaim(bos, 9, "aal2"), "select pos_device_decide($1, false)", HP);
  assert.equal(await boleh(k), false); assert.equal((await masuk(k)).status, "blokir");
});

test("izin habis: toko yang buka tidak terputus, sesudah tutup ada waktu beres-beres", async () => {
  await bersih(); const k = klaim(ani, 1); await setuju(k);
  await db.query("update pos_masuk set habis = $1", [kala(-0.1)]); assert.equal(await boleh(k), false); assert.equal((await masuk(k)).status, "habis");
  await bersih(); await setuju(k); await setuju(klaim(budi, 2), HP2); await buka(k);
  await db.query("update pos_masuk set habis = now() where user_id = $1", [ani]); await db.exec("update pos_masuk set diputus = now() - interval '2 hours'; update pos_shifts set opened_at = now() - interval '1 hour'");
  assert.equal(await boleh(k), true, "shift terbuka"); assert.equal((await masuk(klaim(ani, 3))).status, "boleh");
  await db.query("update pos_masuk set habis = $1 where user_id = $2", [kala(5), budi]); // jam 05-06 pagi sisa izin Budi kurang dari 60 menit karena ganti hari
  await tutupLangsung(ani); assert.equal(await boleh(k), true, "beres-beres");
  const sisa = (await db.query("select extract(epoch from habis - now())::int s from pos_masuk")).rows.map((r) => r.s); assert.ok(sisa.length === 2 && sisa.every((s) => s > 3500 && s <= 3600), "semua kru 60 menit " + sisa);
  await db.query("update pos_masuk set habis = $1", [kala(-0.1)]); assert.equal(await boleh(k), false); assert.equal((await masuk(k)).status, "tutup");
});

test("serah terima: yang menyerahkan masih bisa absen pulang, kru lain tidak terganggu", async () => {
  await bersih(); const k = klaim(ani, 1); await setuju(k); await setuju(klaim(budi, 2), HP2); await buka(k); await db.exec("update pos_masuk set diputus = now() - interval '2 hours'; update pos_shifts set opened_at = now() - interval '1 hour'");
  await db.query("update pos_masuk set habis = now() where user_id = $1", [ani]); await tutupLangsung(ani, true);
  assert.equal(await boleh(k), true); const s = (await db.query("select extract(epoch from habis - now())::int s from pos_masuk where user_id = $1", [budi])).rows[0].s; assert.ok(s > 3700 || s > 0); assert.equal((await db.query("select akhir from pos_masuk where user_id = $1", [budi])).rows[0].akhir, null);
});

const absen = async (k, jenis) => { const f = `${k.sub}/${jenis}${Math.random()}.jpg`; await sbg(k, "insert into storage.objects(bucket_id, name) values ('bukti', $1)", f); return satu(k, "select pos_attend($1, $2, null, null, $3)", jenis, f, HP); };
test("jam minta dipakai untuk absen masuk; absen pulang menutup izin", async () => {
  await bersih(); const k = klaim(ani, 1); await masuk(k); await db.query("update pos_masuk set diminta = $1", [kala(-0.5)]); await putus(true); await absen(k, "masuk");
  const a = (await db.query("select extract(epoch from now() - at)::int s, at_asli is not null asli from pos_attendance")).rows[0]; assert.ok(Math.abs(a.s - 1800) < 20, "mundur " + a.s); assert.equal(a.asli, true);
  await absen(k, "pulang"); assert.equal(await boleh(k), false); assert.equal((await masuk(k)).status, "pulang");
  assert.equal((await masuk(k, HP, true)).status, "tunggu", "kembali kerja: minta lagi");
  // lewat 15 menit sesudah disetujui: jam asli, tidak bisa dipakai untuk menutupi telat
  await bersih(); await masuk(k); await db.query("update pos_masuk set diminta = $1", [kala(-1)]); await putus(true); await db.query("update pos_masuk set diputus = $1", [kala(-0.4)]); await absen(k, "masuk");
  assert.ok((await db.query("select extract(epoch from now() - at)::int s from pos_attendance")).rows[0].s < 20);
});

const nota = (dibuat, lain = {}) => ({ id: crypto.randomUUID(), device: HP, offline: true, client_at: dibuat, total: 15000, ...lain });
test("nota offline: diterima sesudah izin habis; sesudah dikeluarkan ditahan; tanpa izin ditolak", async () => {
  await bersih(); const k = klaim(ani, 1), kirim = (n, s = k) => sbg(s, "select pos_checkout($1)", JSON.stringify(n)).then(() => "ok", (e) => e.message);
  await masuk(k); assert.equal(await kirim(nota(kala(-0.01))), "Khusus kasir");
  await putus(true); await buka(k); await db.query("update pos_masuk set diputus = $1", [kala(-2)]); await db.query("update pos_shifts set opened_at = $1", [kala(-1.9)]);
  await tutupLangsung(ani); await db.query("update pos_masuk set habis = $1", [kala(-0.01)]); assert.equal(await boleh(k), false);
  const lolos = async (n, s) => { const m = await kirim(n, s); assert.notEqual(m, "Khusus kasir", m); return m; }; // galat berikutnya soal isi nota, bukan izin
  await lolos(nota(kala(-0.5))); await lolos(nota(kala(-0.5)), klaim(ani, 7)); await sbg(k, "insert into storage.objects(bucket_id, name) values ('bukti', $1)", `${ani}/n1.jpg`);
  assert.equal(await kirim(nota(kala(-0.5), { offline: false })), "Khusus kasir", "nota online tidak"); assert.equal(await kirim(nota(kala(-3))), "Khusus kasir", "sebelum disetujui");
  assert.equal(await kirim(nota(kala(-0.5), { device: HP2 })), "Khusus kasir", "HP lain"); assert.equal(await kirim(nota(kala(-0.5)), klaim(budi, 2)), "Khusus kasir", "orang lain");
  // nota utuh: benar-benar masuk, dan yang dari orang yang dikeluarkan ditandai ditahan
  const v = (await db.query("select v.id from pos_variants v join pos_items i on i.id = v.item_id where i.name = 'Teh Uji'")).rows[0].id, m = (await db.query("select id from pos_pay_methods where kind = 'tunai' limit 1")).rows[0].id;
  const utuh = async (n) => { const f = `${ani}/${n.id}.jpg`; await sbg(k, "insert into storage.objects(bucket_id, name) values ('bukti', $1)", f); return { ...n, photo_path: f, method_id: Number(m), cash_received: 15000, code: "K" + n.id.replace(/[^2-9]/g, "").padEnd(9, "7").slice(0, 9), lines: [{ variant_id: Number(v), qty: 1, price: 15000 }] }; };
  const n1 = await utuh(nota(kala(-0.5))); let r = await kirim(n1); if (r !== "ok") console.log("# nota utuh:", r); assert.equal(r, "ok");
  await db.exec("update pos_masuk set akhir = 'dikeluarkan', berhenti = now() - interval '15 minutes'");
  const n2 = await utuh(nota(kala(-0.4))); assert.equal(await kirim(n2), "ok"); assert.equal(await kirim(nota(kala(-0.1))), "Khusus kasir", "dibuat sesudah dikeluarkan");
  assert.deepEqual((await db.query("select id, held from pos_notas where id = any($1) order by client_at", [[n1.id, n2.id]])).rows.map((x) => x.held), [false, true]);
});

test("admin dan manajer juga menunggu persetujuan", async () => {
  await bersih(); const id = await orang("Adi", "kasir"), k = klaim(id, 11, "aal2"); await db.query("update kk_staff set role = 'admin', modules = '{booth}' where user_id = $1", [id]);
  const pem = () => db.transaction(async (tx) => { await tx.query("select set_config('request.path', '/rpc/booth_admin_overview', true)"); return Object.values((await jalan(tx, k, "select kk_is_owner()", []))[0])[0]; });
  assert.equal(await pem(), false); await setuju(k); assert.equal(await pem(), true);
  await db.query("update kk_staff set role = 'kasir', modules = '{}', jabatan = 'manajer' where user_id = $1", [id]); await db.exec("update pos_settings set batal_aktif = true");
  assert.equal((await satu(k, "select pos_batal_data()")).manajer, true); await db.exec("update pos_masuk set akhir = 'dikeluarkan'"); await assert.rejects(sbg(k, "select pos_void_pending()"));
  await db.exec("update pos_settings set batal_aktif = false");
  // supervisor dengan hak keuangan: jalur di luar kk_is_staff (papan juara, keuangan) ikut tertutup
  await db.query("update kk_staff set role = 'admin', modules = '{booth,cek}', jabatan = 'supervisor', keu_tingkat = 3, keu_sampai = now() + interval '1 day' where user_id = $1", [id]);
  await bersih(); await masuk(k); const a = await sidik(k), t = await sidik(klaim(tamu, 2, "aal2"));
  assert.deepEqual([...a].filter(([s, v]) => v !== t.get(s) && !BEDA_WAJAR.test(s)), []);
  await putus(true); const b = await sidik(k); assert.ok([...b].some(([s, v]) => s.startsWith("kk_juara_hadiah_baca(") && v !== t.get(s)), "supervisor yang disetujui bisa lagi");
});

test("booth: sesi foto yang sudah mulai boleh selesai sesudah izin berakhir, sesi baru dan data lain tetap tertutup", async () => {
  await bersih(); const k = klaim(ani, 1), id = crypto.randomUUID(), lain = crypto.randomUUID(), pesan = (s, q, ...p) => sbg(s, q, ...p).then(() => "ok", (e) => e.message);
  await setuju(k); const buat = (i, u, umur) => db.query("insert into booth_sessions(id, device, started_by, layout, lang, status, created_at) values ($1, $2, $3, 'strip2', 'id', 'open', now() - $4::interval)", [i, HP, u, umur]);
  await buat(id, ani, "5 minutes"); await buat(lain, budi, "5 minutes");
  const sandi = (u, i) => `${u}/${i}/photo.jpg`, unggah = (s, n) => pesan(s, "insert into storage.objects(bucket_id, name) values ('booth', $1)", n), selesai = (s, i) => pesan(s, "select booth_finish($1)", JSON.stringify({ session: i, photo_path: sandi(s.sub, i), photo_sig: "r2" }));
  await db.exec("update pos_masuk set akhir = 'dikeluarkan', habis = now(), berhenti = now()"); assert.equal(await boleh(k), false);
  assert.equal(await satu(k, "select booth__r2_unggah_ok($1)", sandi(ani, id)), true); assert.equal(await unggah(k, sandi(ani, id)), "ok"); assert.equal(await pesan(k, "select booth_session_event($1, 'retake')", id), "ok");
  assert.notEqual(await unggah(k, sandi(budi, lain)), "ok", "folder orang lain"); assert.notEqual(await pesan(k, "select booth_session_event($1, 'retake')", lain), "ok", "sesi orang lain");
  for (const q of ["select booth_session_start('x', 'strip', 'x', 'id', null)", "select booth_kiosk('x')", "select booth_qris_list()", "select booth_print_list()", "select booth_ticket_check('x', 'y')"]) assert.equal(await pesan(k, q), "Khusus staf", q);
  assert.notEqual(await selesai(k, id), "Khusus staf"); assert.equal(await pesan(klaim(budi, 2), "select booth_izin($1, true, true)", id), "ok"); // budi punya sesi sendiri: lolos pintu, tidak menyentuh foto orang lain
  await db.exec("update booth_sessions set status = 'abandoned', created_at = now() - interval '3 hours', finished_at = now() - interval '2 hours'");
  assert.equal(await pesan(k, "select booth_session_event($1, 'retake')", id), "Khusus staf", "sudah lama selesai"); assert.equal(await selesai(k, id), "Khusus staf"); await db.exec("delete from booth_sessions");
});

test("booth: QRIS yang dibuat sebelum izin berakhir boleh dipantau dan dipakai sekali, tiket lain tetap ditolak", async () => {
  await bersih(); const k = klaim(ani, 1), pesan = (s, q, ...p) => sbg(s, q, ...p).then((r) => Object.values(r[0])[0], (e) => e.message);
  await db.query("insert into booth_devices(id, approved_at) values ($1, now()), ($2, now()) on conflict (id) do update set approved_at = now(), revoked_at = null", [HP, HP2]);
  await db.exec("update booth_settings set pay_enabled = true, pay_qris = true, maintenance = false where id = 1"); const tema = (await db.query("select id from booth_themes where active order by sort limit 1")).rows[0].id;
  const tiket = async (kode, oleh, alat, status = "menunggu", umur = "5 minutes") => (await db.query("insert into booth_tickets(code, method, status, amount, kiosk_device, created_by, created_at) values ($1, 'qris', $2, 35000, $3, $4, now() - $5::interval) returning id", [kode, status, alat, oleh, umur])).rows[0].id;
  const status = (s, id, alat = HP) => pesan(s, "select booth_kiosk_qris_status($1, $2)", alat, id), cek = (s, kode, alat = HP) => pesan(s, "select booth_ticket_check($1, $2)", alat, kode), mulai = (s, kode, alat = HP) => pesan(s, "select booth_session_start($1, 'strip2', $2, 'id', $3)", alat, tema, kode);
  await setuju(k); const milik = await tiket("AAAAA2", ani, HP), orang = await tiket("BBBBB2", budi, HP), lama = await tiket("CCCCC2", ani, HP, "siap", "3 hours"); await tiket("DDDDD2", null, null, "siap");
  await db.exec("update pos_masuk set akhir = 'dikeluarkan', habis = now(), berhenti = now()"); assert.equal(await boleh(k), false);
  assert.equal((await status(k, milik)).status, "menunggu", "pembayaran berjalan tetap terpantau"); assert.equal(await mulai(k, "AAAAA2"), "Khusus staf", "belum lunas");
  await db.query("update booth_tickets set status = 'siap' where id = $1", [milik]); assert.equal((await status(k, milik)).status, "siap"); assert.equal((await cek(k, "aaaaa2")).ok, true);
  for (const [nama, hasil] of [["status orang lain", await status(k, orang)], ["status tiket lama", await status(k, lama)], ["status di alat lain", await status(k, milik, HP2)], ["cek tiket orang", await cek(k, "BBBBB2")], ["cek tiket kasir", await cek(k, "DDDDD2")], ["mulai tiket lama", await mulai(k, "CCCCC2")], ["mulai di alat lain", await mulai(k, "AAAAA2", HP2)],
    ["mulai tiket kasir", await mulai(k, "DDDDD2")], ["mulai tanpa tiket", await mulai(k, null)], ["QRIS baru", await pesan(k, "select booth_kiosk_qris($1, 1)", HP)]]) assert.equal(hasil, "Khusus staf", nama);
  await db.exec("update booth_settings set pay_enabled = false where id = 1"); assert.equal(await mulai(k, "AAAAA2"), "Khusus staf", "bayar dimatikan: tiket tidak terpakai, jadi pintunya tutup"); await db.exec("update booth_settings set pay_enabled = true where id = 1");
  const sesi = await mulai(k, "AAAAA2"); assert.match(sesi, /^[0-9a-f-]{36}$/); assert.equal(await pesan(k, "select booth_session_event($1, 'retake')", sesi), "", "sesinya bisa diteruskan");
  assert.equal(await mulai(k, "AAAAA2"), "Khusus staf", "hanya sekali"); assert.equal((await status(k, milik)).status, "dipakai");
  await db.exec("delete from booth_sessions; delete from booth_tickets; update booth_settings set pay_enabled = false where id = 1");
});

test("penjaga dinyalakan saat toko buka: kasir yang bertugas tidak terputus, yang lain menunggu", async () => {
  await bersih(); const k = klaim(ani, 1), l = klaim(budi, 2), atur = (v) => satu(klaim(bos, 9, "aal2"), "select pos_masuk_atur($1)", v);
  await atur(false); await buka(k); await atur(true);
  assert.equal((await masuk(k)).status, "boleh"); assert.equal(await boleh(k), true); assert.equal((await masuk(l)).status, "tunggu");
  // yang sudah dikeluarkan tidak hidup lagi karena sakelar dimatikan lalu dinyalakan
  await satu(klaim(bos, 9, "aal2"), "select pos_masuk_keluarkan($1)", (await daftar()).aktif[0].id); await atur(false); await atur(true); assert.equal((await masuk(k)).status, "dikeluarkan");
});

test("sakelar mati = seperti dulu; kembalikan; setelan hilang = tertutup", async () => {
  await bersih(); const k = klaim(ani, 1), atur = (q) => satu(klaim(bos, 9, "aal2"), q);
  assert.equal((await atur("select pos_masuk_atur(false, 12, 30)")).nyala, false); assert.equal(await boleh(k), true); assert.equal((await masuk(k)).status, "boleh");
  const b = await atur("select pos_masuk_kembalikan()"); assert.deepEqual([b.nyala, b.jam_maks, b.beres_menit], [true, 16, 60]); assert.equal(await boleh(k), false);
  await assert.rejects(atur("select pos_masuk_atur(true, 99, 60)")); await assert.rejects(atur("select pos_masuk_atur(true, 16, 1)"));
  await db.exec("create table simpan_s as select * from pos_masuk_setelan; delete from pos_masuk_setelan"); assert.equal(await boleh(k), false, "gagal = tertutup");
  await db.exec("insert into pos_masuk_setelan select * from simpan_s; drop table simpan_s");
});

test("daftar pemilik: HP baru, di luar jadwal, dan kabar email untuk kedua pemilik sekali saja", async () => {
  await bersih(); await db.exec("delete from pos_schedule; delete from pos_devices"); const k = klaim(ani, 1); await masuk(k); await masuk(k); await masuk(klaim(ani, 2));
  let d = (await daftar()).menunggu; assert.equal(d.length, 1); assert.equal(d[0].hp_baru, true); assert.equal(d[0].jadwal, null); assert.equal(d[0].luar, false); assert.equal(d[0].nama, "Ani");
  // jam minta 16.00; jadwal dicoba beberapa macam
  await db.exec("update pos_masuk set diminta = (hari + time '16:00') at time zone 'Asia/Makassar'");
  const jadwal = async (a, z, off = false) => { await db.query("insert into pos_schedule(day, user_id, start_time, end_time, off) select hari, user_id, $1::time, $2::time, $3 from pos_masuk on conflict (day, user_id) do update set start_time = $1::time, end_time = $2::time, off = $3", [a, z, off]); const x = (await daftar()).menunggu[0]; return [x.jadwal, x.luar]; };
  assert.deepEqual(await jadwal("15:00", "22:00"), ["15.00 sampai 22.00", false]); assert.deepEqual(await jadwal("17:00", "01:00"), ["17.00 sampai 01.00", false], "datang 1 jam lebih awal, tutup lewat tengah malam");
  assert.deepEqual(await jadwal("18:00", "22:00"), ["18.00 sampai 22.00", true]); assert.deepEqual(await jadwal("08:00", "15:00"), ["08.00 sampai 15.00", true]); assert.deepEqual(await jadwal("00:00", "00:00", true), ["libur", true]);
  await db.exec("update pos_masuk set diminta = now()");
  await db.exec("update auth.users set email_confirmed_at = now()"); const ambil = () => satu({ role: "service_role" }, "select pos_masuk_kabar_ambil(5)"); const s = await ambil();
  assert.equal(s.length, 2); assert.deepEqual(Object.keys(s[0].isi).sort(), ["hp", "hp_baru", "jam", "luar", "nama"]); assert.equal((await ambil()).length, 0, "tidak dobel");
  for (const x of s) await satu({ role: "service_role" }, "select pos_masuk_kabar_hasil($1, true)", x.id); await assert.rejects(sbg(klaim(ani, 1), "select pos_masuk_kabar_ambil(5)"));
});

test("dibatalkan: berkas batal mengembalikan pemeriksaan lama", async () => {
  await db.exec(baca("kasir/batal-masuk-acc.sql")); assert.equal(await boleh(klaim(ani, 77)), true); assert.equal(await boleh(klaim(tamu, 2)), false);
  assert.equal((await db.query("select count(*)::int n from pg_proc where prosrc like '%pos__masuk%'")).rows[0].n, 0); await satu(klaim(ani, 77), "select pos_catalog()");
  await db.exec(baca("kasir/masuk-acc.sql")); assert.equal(await boleh(klaim(ani, 77)), false);
});
