// Tahap 40: modul masuk Google (kolam/masuk-google.js): state/nonce, alamat kembali, browser dalam aplikasi.
import assert from "node:assert/strict";
import { createHash, webcrypto } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const KODE = readFileSync(new URL("../kolam/masuk-google.js", import.meta.url), "utf8");
function muat(url, simpan = {}) {
  const u = new URL(url), pergi = [];
  const window = { location: { origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash, href: u.href, assign: (x) => pergi.push(x), replace: (x) => pergi.push(x) } };
  const ctx = { window, location: window.location, URL, URLSearchParams, TextEncoder, crypto: webcrypto, Uint8Array, Date, JSON, Array,
    sessionStorage: { getItem: (k) => simpan[k] ?? null, setItem: (k, v) => { simpan[k] = String(v); }, removeItem: (k) => { delete simpan[k]; } },
    history: { replaceState: (a, b, x) => { const n = new URL(x, u.origin); Object.assign(window.location, { pathname: n.pathname, search: n.search, hash: n.hash, href: n.href }); } } };
  vm.runInNewContext(KODE, ctx);
  return { M: window.MasukGoogle, L: window.location, simpan, pergi };
}
const D = "https://koi.dkandco.id/kolam/";

test("alamat Google: hanya id_token, izin nama + email, alamat kembali tetap, nonce disidik", async () => {
  const { M, pergi, simpan } = muat(D + "?ref=ABC");
  await M.mulai("klien-uji", "masuk");
  const u = new URL(pergi[0]), q = u.searchParams, s = JSON.parse(simpan["kolam.google"]);
  assert.equal(u.origin + u.pathname, "https://accounts.google.com/o/oauth2/v2/auth");
  assert.equal(q.get("redirect_uri"), D);
  assert.equal(q.get("response_type"), "id_token");
  assert.equal(q.get("scope"), "openid email profile");
  assert.equal(q.get("state"), s.state);
  assert.match(s.state, /^[0-9a-f]{64}$/);
  assert.notEqual(s.state, s.nonce);
  assert.equal(q.get("nonce"), createHash("sha256").update(s.nonce).digest("hex"));
  assert.ok(!pergi[0].includes(s.nonce), "nonce asli tidak keluar dari HP");
});

test("jawaban Google: state wajib cocok, sekali pakai, alamat dibersihkan, kode ajak kembali", () => {
  const isi = (t = Date.now()) => ({ "kolam.google": JSON.stringify({ state: "s1", nonce: "n1", mode: "masuk", cari: "?ref=ABC", t }) });
  const ok = muat(D + "#state=s1&id_token=T", isi());
  assert.deepEqual({ ...ok.M.hasil }, { mode: "masuk", bawa: null, token: "T", nonce: "n1" });
  assert.equal(ok.L.search + ok.L.hash, "?ref=ABC");
  assert.equal(ok.simpan["kolam.google"], undefined);
  for (const [url, s] of [["#state=lain&id_token=T", isi()], ["#state=s1&id_token=T", {}], ["#state=s1&id_token=T", isi(Date.now() - 11 * 60e3)]]) {
    const r = muat(D + url, s);
    assert.ok(r.M.hasil.galat && !r.M.hasil.token, url);
    assert.equal(r.L.hash, "", "token tidak tertinggal di alamat");
  }
  assert.match(muat(D + "#state=s1&error=access_denied", isi()).M.hasil.galat, /dibatalkan/);
  assert.equal(muat(D + "#access_token=curian&refresh_token=x").M.hasil, null);
});

test("halaman asal: hanya game & booth milik kita, dipakai sekali", () => {
  for (const p of ["/kolam/mahjong/", "/kolam/warna-kedai/?ruang=AB12", "/booth/bayar/"]) {
    const { M, L } = muat(D + "?daftar=1&kembali=" + encodeURIComponent(p));
    assert.equal(L.search, "?daftar=1");
    assert.equal(M.asal(), p);
    assert.equal(M.asal(), "");
  }
  for (const p of ["https://jahat.com/", "//jahat.com/", "/\\jahat.com/", "/kolam/../dompet/", "/kolam//jahat.com/", "javascript:alert(1)", "/kasir/", "/kolam/admin", "/kolam/x/#a", "/kolam/x/?a=%2f%2fb", "/kolam/x/\n"])
    assert.equal(muat(D + "?kembali=" + encodeURIComponent(p)).M.asal(), "", p);
});

test("browser di dalam aplikasi dikenali, browser biasa tidak", () => {
  const { M } = muat(D);
  for (const ua of ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22A Instagram 350.0",
    "Mozilla/5.0 (Linux; Android 14; SM-A155F; wv) AppleWebKit/537.36 Version/4.0 Chrome/130 Mobile Safari/537.36", "Mozilla/5.0 (iPhone) AppleWebKit Mobile/22A musical_ly_36 BytedanceWebview",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22A"]) assert.equal(M.dalamAplikasi(ua), true, ua);
  for (const ua of ["Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0 Mobile/15E148 Safari/604.1"]) assert.equal(M.dalamAplikasi(ua), false, ua);
});

test("alamat kembali: tiap halaman kembali ke dirinya, halaman lain ke Kolam", async () => {
  for (const [dari, ke] of [["/kolam/admin/", "/kolam/admin/"], ["/dompet/", "/dompet/"], ["/kolam/", "/kolam/"], ["/kolam/admin-palsu/", "/kolam/"]]) {
    const { M, pergi } = muat("https://koi.dkandco.id" + dari);
    await M.mulai("klien-uji", "masuk");
    assert.equal(new URL(pergi[0]).searchParams.get("redirect_uri"), "https://koi.dkandco.id" + ke);
  }
});

test("layar karyawan: Google kembali ke /kolam/, lalu diteruskan ke halaman asal saja", async () => {
  const A = "https://koi.dkandco.id";
  for (const dari of ["/kasir/", "/kasir/index.html", "/booth/", "/booth/meja/", "/booth/pemilik/"]) {
    const { M, pergi, simpan } = muat(A + dari + "?dari=admin");
    await M.mulai("klien-uji", "masuk", { baru: true, kode: "12345678" });
    assert.equal(new URL(pergi[0]).searchParams.get("redirect_uri"), D);
    assert.ok(!pergi[0].includes("12345678"), "kode undangan tidak ikut ke Google");
    const hash = "#state=" + JSON.parse(simpan["kolam.google"]).state + "&id_token=T", asal = dari.replace("index.html", "");
    const lewat = muat(D + hash, simpan);
    assert.deepEqual(lewat.pergi, [asal + "?dari=admin"], "bukti tidak ikut di alamat");
    assert.equal(lewat.M.hasil, null, "Kolam tidak memakai bukti milik karyawan");
    const tiba = muat(A + lewat.pergi[0], simpan);
    assert.equal(tiba.M.hasil.token, "T"); assert.equal(tiba.M.hasil.bawa.kode, "12345678");
    assert.equal(tiba.L.search + tiba.L.hash, "?dari=admin"); assert.equal(tiba.simpan["kolam.google"], undefined);
    const basi = { "kolam.google": JSON.stringify({ state: "s", nonce: "n", mode: "masuk", balik: asal, t: Date.now(), titip: { token: "T", t: Date.now() - 3 * 60e3 } }) };
    const telat = muat(A + asal, basi); assert.ok(telat.M.hasil.galat && !telat.M.hasil.token); assert.equal(telat.simpan["kolam.google"], undefined);
  }
});

test("penerusan tidak bisa dibelokkan", () => {
  const s = (balik, state = "s1") => ({ "kolam.google": JSON.stringify({ state, nonce: "n", mode: "masuk", cari: "", balik, t: Date.now() }) });
  for (const b of ["https://jahat.com/", "//jahat.com/", "/kolam/x/", "/booth", "javascript:alert(1)", null]) assert.deepEqual(muat(D + "#state=s1&id_token=T", s(b)).pergi, [], String(b));
  const r = muat(D + "#state=s1&id_token=T", s("/kasir/", "lain")); assert.deepEqual(r.pergi, []); assert.ok(r.M.hasil.galat && !r.M.hasil.token);
});
