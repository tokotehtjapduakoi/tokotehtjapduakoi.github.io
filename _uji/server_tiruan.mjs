// Server tiruan Supabase untuk uji e2e (auth, rpc, storage) + web statis repo.
// node server_tiruan.mjs --db <conninfo> --port 8787 --web <akar repo>
// Hak akses meniru harness pytest: tiap permintaan jalan sebagai role anon/authenticated
// dengan request.jwt.claims, jadi RLS dan grant berlaku sama.
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { parseArgs } from "node:util";
import pg from "pg";

const { values: opsi } = parseArgs({ options: { db: { type: "string" }, port: { type: "string", default: "8787" },
  web: { type: "string", default: "." } } });
const WEB = path.resolve(opsi.web);
const RAHASIA = "uji";
const pool = new pg.Pool({ connectionString: opsi.db, max: 4 });

// ---------- JWT HS256 ----------
const b64 = (s) => Buffer.from(s).toString("base64url");
const tandaTangan = (data) => crypto.createHmac("sha256", RAHASIA).update(data).digest("base64url");
function jwt(klaim) {
  const kepala = b64(JSON.stringify({ alg: "HS256", typ: "JWT" })) + "." + b64(JSON.stringify(klaim));
  return kepala + "." + tandaTangan(kepala);
}
function bacaJwt(token) {
  const [h, p, t] = String(token || "").split(".");
  if (!t || tandaTangan(h + "." + p) !== t) return null;
  const klaim = JSON.parse(Buffer.from(p, "base64url").toString());
  return klaim.exp && klaim.exp * 1000 < Date.now() ? null : klaim;
}
const klaimDari = (req) => bacaJwt((req.headers.authorization || "").replace(/^Bearer /i, "")) || { role: "anon" };

// ---------- Bantuan HTTP ----------
function kirim(res, status, isi, tipe = "application/json") {
  const body = isi === undefined ? "" : Buffer.isBuffer(isi) ? isi : JSON.stringify(isi);
  res.writeHead(status, { "content-type": tipe, "access-control-allow-origin": "*" });
  res.end(body);
}
function bacaBody(req) {
  return new Promise((ok, gagal) => {
    const bagian = [];
    req.on("data", (b) => bagian.push(b));
    req.on("end", () => ok(Buffer.concat(bagian)));
    req.on("error", gagal);
  });
}
const json = (buf) => (buf.length ? JSON.parse(buf.toString()) : {});

// Jalankan fn(client) dalam transaksi sebagai role dari klaim (seperti harness pytest).
async function sebagai(klaim, fn, jalur = "") {
  const c = await pool.connect();
  try {
    await c.query("begin");
    await c.query(`set local role ${klaim.role === "authenticated" ? "authenticated" : "anon"}`);
    await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(klaim)]);
    await c.query("select set_config('request.path', $1, true)", [jalur]); // seperti PostgREST: /rpc/nama atau /tabel
    const hasil = await fn(c);
    await c.query("commit");
    return hasil;
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
const galatPg = (res, e) => kirim(res, 400, { message: e.message, code: e.code, details: e.detail ?? null, hint: e.hint ?? null });

// ---------- Auth ----------
const refreshTokens = new Map(); // token -> user id
function pengguna(u) {
  return { id: u.id, aud: "authenticated", role: "authenticated", email: u.email, app_metadata: { provider: "email" },
    user_metadata: u.raw_user_meta_data || {}, created_at: u.created_at, updated_at: u.created_at };
}
function sesi(u, req, ekstra = {}) {
  const aal2 = req.headers["x-uji-aal2"] === "1" || /^pemilik/.test(u.email);
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const refresh_token = crypto.randomBytes(16).toString("hex");
  refreshTokens.set(refresh_token, u.id);
  return { access_token: jwt({ sub: u.id, role: "authenticated", aal: aal2 ? "aal2" : "aal1", email: u.email, exp, session_id: crypto.randomUUID(), ...ekstra }),
    token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token, user: pengguna(u) };
}
const ambilUser = async (where, nilai) =>
  (await pool.query(`select id, email, raw_user_meta_data, created_at from auth.users where ${where}`, nilai)).rows[0];

async function auth(req, res, url) {
  const rute = url.pathname.slice("/auth/v1".length);
  if (rute === "/token" && req.method === "POST") {
    const b = json(await bacaBody(req));
    let u;
    if (url.searchParams.get("grant_type") === "password") {
      u = await ambilUser("email = $1 and encrypted_password = extensions.crypt($2, encrypted_password)",
        [String(b.email || "").toLowerCase(), String(b.password || "")]);
      if (!u) return kirim(res, 400, { error: "invalid_grant", error_description: "Invalid login credentials",
        code: 400, msg: "Invalid login credentials" });
    } else if (url.searchParams.get("grant_type") === "refresh_token") {
      const id = refreshTokens.get(b.refresh_token);
      refreshTokens.delete(b.refresh_token);
      u = id && (await ambilUser("id = $1", [id]));
      if (!u) return kirim(res, 400, { error: "invalid_grant", error_description: "Invalid Refresh Token" });
    } else if (url.searchParams.get("grant_type") === "id_token") { // Google (Tahap 40): identitas -> email sama -> akun baru, seperti Supabase
      const g = JSON.parse(Buffer.from(String(b.id_token || "").split(".")[1] || "e30", "base64url").toString());
      if (b.provider !== "google" || g.aud !== "uji-google" || g.nonce !== crypto.createHash("sha256").update(String(b.nonce || "")).digest("hex"))
        return kirim(res, 400, { error: "invalid_grant", error_description: "Bad ID token", code: 400, msg: "Bad ID token" });
      const { rows: [idn] } = await pool.query("select user_id from auth.identities where provider = 'google' and provider_id = $1", [g.sub]);
      u = idn ? await ambilUser("id = $1", [idn.user_id]) : await ambilUser("email = $1", [g.email]);
      if (!u) u = (await pool.query(`insert into auth.users(email, raw_user_meta_data, raw_app_meta_data, email_confirmed_at) values ($1, $2, '{"provider":"google"}', now())
        returning id, email, raw_user_meta_data, created_at`, [g.email, JSON.stringify({ full_name: g.name })])).rows[0];
      if (!idn) await pool.query("insert into auth.identities(provider_id, user_id, provider, identity_data) values ($1, $2, 'google', $3)", [g.sub, u.id, JSON.stringify(g)]);
      return kirim(res, 200, sesi(u, req, { amr: [{ method: "oauth", timestamp: Math.floor(Date.now() / 1000) }] }));
    } else {
      return kirim(res, 400, { error: "unsupported_grant_type" });
    }
    return kirim(res, 200, sesi(u, req));
  }
  if (rute === "/signup" && req.method === "POST") { // daftar dengan email + sandi; trigger kk_on_signup membuat kk_members
    const b = json(await bacaBody(req));
    const email = String(b.email || "").toLowerCase();
    if (await ambilUser("email = $1", [email])) return kirim(res, 422, { code: 422, error_code: "user_already_exists", msg: "User already registered" });
    try {
      const { rows: [u] } = await pool.query(
        `insert into auth.users(email, raw_user_meta_data, encrypted_password) values ($1, $2::jsonb, extensions.crypt($3, extensions.gen_salt('bf')))
         returning id, email, raw_user_meta_data, created_at`, [email, JSON.stringify(b.data || {}), String(b.password || "")]);
      return kirim(res, 200, sesi(u, req));
    } catch (e) {
      return galatPg(res, e);
    }
  }
  if (rute === "/verify" && req.method === "POST") { // kode email (Tahap 36): sekali pakai, sesi amr otp
    const b = json(await bacaBody(req));
    const email = String(b.email || "").toLowerCase();
    if (!b.token || kodeEmail.get(email) !== String(b.token)) return kirim(res, 403, { code: 403, error_code: "otp_expired", msg: "Token has expired or is invalid" });
    kodeEmail.delete(email);
    const u = await ambilUser("email = $1", [email]);
    return kirim(res, 200, sesi(u, req, { amr: [{ method: "otp", timestamp: Math.floor(Date.now() / 1000) }] }));
  }
  const klaim = klaimDari(req);
  if (rute === "/user" && req.method === "GET") {
    const u = klaim.sub && (await ambilUser("id = $1", [klaim.sub]));
    return u ? kirim(res, 200, pengguna(u)) : kirim(res, 401, { message: "invalid JWT", code: 401 });
  }
  if (rute === "/user" && req.method === "PUT") { // ganti sandi (PIN member)
    const b = json(await bacaBody(req));
    if (!klaim.sub) return kirim(res, 401, { message: "invalid JWT", code: 401 });
    if (b.password) await pool.query("update auth.users set encrypted_password = extensions.crypt($2, extensions.gen_salt('bf')) where id = $1", [klaim.sub, String(b.password)]);
    return kirim(res, 200, pengguna(await ambilUser("id = $1", [klaim.sub])));
  }
  if (rute === "/logout" && req.method === "POST") {
    for (const [t, id] of refreshTokens) if (id === klaim.sub) refreshTokens.delete(t);
    return kirim(res, 204);
  }
  return kirim(res, 404, { message: "tidak ada di server tiruan" });
}

// ---------- Edge Function kode-email tiruan (Tahap 36): logika akun sama dengan supabase/functions/kode-email/inti.ts ----------
const kodeEmail = new Map(); // email -> kode 6 angka; dibaca uji lewat GET /__uji/kode-email?email=
async function fungsiKodeEmail(req, res) {
  const email = String(json(await bacaBody(req)).email || "").trim().toLowerCase();
  const { rows: [{ c }] } = await pool.query("select public.kk_kode_email_catat($1, '127.0.0.1') c", [email]);
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(email)) return kirim(res, 400, { ok: false, galat: "email" });
  if (!c.boleh) return kirim(res, 429, { ok: false, galat: "batas" });
  if (c.uid && !c.member && !c.staf && !c.dari_kode) return kirim(res, 200, { ok: true });
  const app = JSON.stringify({ provider: "email", daftar: "email", daftar_at: Math.floor(Date.now() / 1000) - 1 });
  if (!c.uid) await pool.query("insert into auth.users(email, raw_app_meta_data, email_confirmed_at) values ($1, $2::jsonb, now())", [email, app]);
  else await pool.query(`update auth.users set raw_app_meta_data = $2::jsonb${c.member || c.staf ? "" : ", encrypted_password = null"} where id = $1`, [c.uid, app]);
  kodeEmail.set(email, String(crypto.randomInt(100000, 1000000)));
  return kirim(res, 200, { ok: true });
}

// ---------- RPC ----------
const NAMA = /^[a-z_][a-z0-9_]*$/;
const putusRpc = new Map(); // fn -> sisa panggilan yang jawabannya dibuang (POST /__uji/putus-setelah-rpc {fn, kali})
const lambatRpc = new Map(); // fn -> {ms, kali}: panggilan ditahan ms sebelum dijalankan (POST /__uji/lambat {fn, ms, kali})
async function rpc(req, res, fn) {
  if (!NAMA.test(fn)) return kirim(res, 404, { message: "fungsi tidak ada" });
  const args = json(await bacaBody(req));
  const l = lambatRpc.get(fn);
  if (l && l.kali > 0) { l.kali--; await new Promise((ok) => setTimeout(ok, l.ms)); }
  const nama = Object.keys(args);
  if (!nama.every((n) => NAMA.test(n))) return kirim(res, 400, { message: "nama argumen tidak sah" });
  // seperti PostgREST: larik JSON untuk parameter larik Postgres (int[], text[]) dikirim sebagai larik, bukan jsonb
  const { rows: tipe } = await pool.query(
    "select a.n, t from pg_proc p, unnest(p.proargnames, p.proargtypes::oid[]::regtype[]::text[]) a(n, t) where p.proname = $1 and p.pronamespace = 'public'::regnamespace", [fn]);
  // seperti PostgREST: fungsi yang belum dipasang dijawab 404 PGRST202, bukan galat Postgres 42883
  if (!(await pool.query("select 1 from pg_proc where proname = $1 and pronamespace = 'public'::regnamespace limit 1", [fn])).rowCount)
    return kirim(res, 404, { code: "PGRST202", message: `Could not find the function public.${fn} in the schema cache`, details: null, hint: null });
  const larik = new Set(tipe.filter((x) => x.t?.endsWith("[]")).map((x) => x.n));
  const nilai = nama.map((n) => (args[n] === null ? null : larik.has(n) && Array.isArray(args[n]) ? args[n]
    : typeof args[n] === "object" ? JSON.stringify(args[n]) : String(args[n])));
  const panggil = `public.${fn}(${nama.map((n, i) => `${n} => $${i + 1}`).join(", ")})`;
  try {
    const isi = await sebagai(klaimDari(req), async (c) => {
      const { rows: [f] } = await c.query(
        "select prorettype = 'void'::regtype as kosong, proretset as banyak from pg_proc where proname = $1 and pronamespace = 'public'::regnamespace limit 1", [fn]);
      if (f?.kosong) { await c.query(`select ${panggil}`, nilai); return null; }
      if (f?.banyak) return (await c.query(`select coalesce(jsonb_agg(to_jsonb(t)), '[]') as v from (select * from ${panggil}) t`, nilai)).rows[0].v; // returns table = larik, seperti PostgREST
      return (await c.query(`select to_jsonb(${panggil}) as v`, nilai)).rows[0].v;
    }, `/rpc/${fn}`);
    if (putusRpc.get(fn) > 0) { // uji: perubahan sudah tersimpan tetapi jawaban tidak sampai ke HP
      putusRpc.set(fn, putusRpc.get(fn) - 1);
      // Jawaban dipotong di tengah (bukan sekadar sambungan ditutup, supaya browser tidak mengulang sendiri).
      res.writeHead(200, { "content-type": "application/json", "content-length": 100000, "access-control-allow-origin": "*" });
      res.write("{");
      return setTimeout(() => res.socket.destroy(), 50);
    }
    return kirim(res, 200, isi);
  } catch (e) {
    return galatPg(res, e);
  }
}

// ---------- Tabel (PostgREST mini: hanya GET) ----------
// Cukup untuk halaman Kolam Koi: select kolom (embed dibuang), eq./in./is.null, order, limit, dan Accept object (maybeSingle).
// Jalan sebagai role pemanggil, jadi grant + RLS berlaku seperti di Supabase.
async function tabel(req, res, url, nama) {
  const sel = (url.searchParams.get("select") || "*").split(",").map((x) => x.trim()).filter((x) => x && !x.includes("(") && !x.includes(")"));
  if (!NAMA.test(nama) || !sel.every((x) => x === "*" || NAMA.test(x))) return kirim(res, 400, { message: "kueri tidak didukung" });
  const nilai = [], where = [];
  for (const [k, v] of url.searchParams) {
    if (["select", "order", "limit", "offset"].includes(k)) continue;
    if (!NAMA.test(k)) return kirim(res, 400, { message: "kolom tidak sah" });
    if (v === "is.null") where.push(`t."${k}" is null`);
    else if (v.startsWith("eq.")) { nilai.push(v.slice(3)); where.push(`t."${k}"::text = $${nilai.length}`); }
    else if (v.startsWith("in.(") && v.endsWith(")")) { // in.(a,b): nilai sederhana tanpa koma (cukup untuk kind=in.(hadiah,bonus))
      nilai.push(v.slice(4, -1).split(",").map((x) => x.replace(/^"|"$/g, "")));
      where.push(`t."${k}"::text = any($${nilai.length}::text[])`);
    }
    else return kirim(res, 400, { message: "filter tidak didukung di server tiruan: " + k });
  }
  const order = (url.searchParams.get("order") || "").split(",").filter(Boolean).map((o) => {
    const [kol, arah = "asc"] = o.split(".");
    if (!NAMA.test(kol) || !/^(asc|desc)$/.test(arah)) throw new Error("order tidak sah");
    return `t."${kol}" ${arah}`;
  });
  const batas = url.searchParams.get("limit") ? ` limit ${Number(url.searchParams.get("limit")) | 0}` : "";
  const kolom = sel.includes("*") || !sel.length ? "to_jsonb(t)" : `jsonb_build_object(${sel.map((x) => `'${x}', t."${x}"`).join(", ")})`;
  try {
    const rows = await sebagai(klaimDari(req), async (c) =>
      (await c.query(`select ${kolom} as v from public."${nama}" t${where.length ? " where " + where.join(" and ") : ""}${order.length ? " order by " + order.join(", ") : ""}${batas}`, nilai)).rows.map((r) => r.v), `/${nama}`);
    if (/vnd\.pgrst\.object/.test(req.headers.accept || "")) {
      return rows.length === 1 ? kirim(res, 200, rows[0]) : kirim(res, 406, { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned" });
    }
    return kirim(res, 200, rows);
  } catch (e) {
    return galatPg(res, e);
  }
}

// ---------- Storage ----------
const berkas = new Map(); // "bucket/path" -> {bytes, tipe}
// supabase-js mengirim Blob/File sebagai multipart/form-data (bagian berkas ber-filename); ambil isi aslinya.
function bagianBerkas(body, tipeHeader) {
  const m = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(tipeHeader || "");
  if (!m) return null;
  const batas = Buffer.from("--" + (m[1] || m[2]));
  let mulai = body.indexOf(batas);
  while (mulai >= 0) {
    const awal = mulai + batas.length;
    const berikut = body.indexOf(batas, awal);
    if (berikut < 0) break;
    const bagian = body.subarray(awal + 2, berikut - 2); // buang CRLF di depan dan belakang
    const sela = bagian.indexOf("\r\n\r\n");
    const kepala = bagian.subarray(0, sela).toString();
    if (/filename=/i.test(kepala)) {
      const t = /content-type:\s*([^\r\n]+)/i.exec(kepala);
      return { bytes: bagian.subarray(sela + 4), tipe: t ? t[1].trim() : "application/octet-stream" };
    }
    mulai = berikut;
  }
  return null;
}
async function storage(req, res, url) {
  const rute = decodeURIComponent(url.pathname.slice("/storage/v1/object/".length));
  const klaim = klaimDari(req);
  if (rute.startsWith("public/") && req.method === "GET") { // bucket publik: siapa pun boleh membaca
    const { rows: [k] } = await pool.query("select public from storage.buckets where id = $1", [rute.split("/")[1]]), f = berkas.get(rute.slice(7));
    return k && k.public && f ? kirim(res, 200, f.bytes, f.tipe) : kirim(res, 400, { message: "Object not found" });
  }
  if (rute.startsWith("sign/")) {
    const [bucket, ...p] = rute.slice(5).split("/");
    const nama = p.join("/");
    if (req.method === "GET") {
      const t = bacaJwt(url.searchParams.get("token"));
      const f = berkas.get(`${bucket}/${nama}`);
      if (!t || t.url !== `${bucket}/${nama}` || !f) return kirim(res, 400, { message: "Invalid signature" });
      return kirim(res, 200, f.bytes, f.tipe);
    }
    const { expiresIn = 60 } = json(await bacaBody(req));
    try {
      const ada = await sebagai(klaim, async (c) =>
        (await c.query("select 1 from storage.objects where bucket_id = $1 and name = $2", [bucket, nama])).rowCount > 0);
      if (!ada) return kirim(res, 400, { statusCode: "404", error: "not_found", message: "Object not found" });
      const token = jwt({ url: `${bucket}/${nama}`, exp: Math.floor(Date.now() / 1000) + Number(expiresIn) });
      return kirim(res, 200, { signedURL: `/object/sign/${encodeURI(`${bucket}/${nama}`)}?token=${token}` });
    } catch (e) {
      return galatPg(res, e);
    }
  }
  if (req.method !== "POST") return kirim(res, 404, { message: "tidak ada di server tiruan" });
  const [bucket, ...p] = rute.split("/");
  const nama = p.join("/");
  const mentah = await bacaBody(req);
  const isi = /^multipart\/form-data/i.test(req.headers["content-type"] || "")
    ? bagianBerkas(mentah, req.headers["content-type"]) : null;
  const bytes = isi ? isi.bytes : mentah;
  const tipe = isi ? isi.tipe : req.headers["content-type"] || "application/octet-stream";
  try {
    // Tanpa RETURNING: seperti Storage asli, pengunggah cukup punya izin INSERT (bucket booth-bukti: member boleh
    // mengunggah tapi tidak boleh membaca; RETURNING akan menuntut izin SELECT juga).
    const id = crypto.randomUUID();
    await sebagai(klaim, (c) => c.query(
      "insert into storage.objects(id, bucket_id, name, owner, metadata) values ($1, $2, $3, $4, $5)",
      [id, bucket, nama, klaim.sub ?? null, JSON.stringify({ size: bytes.length, mimetype: tipe })]));
    berkas.set(`${bucket}/${nama}`, { bytes, tipe });
    return kirim(res, 200, { Id: id, Key: `${bucket}/${nama}` });
  } catch (e) {
    return kirim(res, 400, { statusCode: "403", error: "Unauthorized", message: e.message });
  }
}

// ---------- Statis ----------
const TIPE = { ".html": "text/html; charset=utf-8", ".js": "application/javascript", ".mjs": "application/javascript",
  ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg",
  ".ico": "image/x-icon", ".webp": "image/webp", ".woff2": "font/woff2",
  ".webmanifest": "application/manifest+json" };
// config.js asli menunjuk Supabase PRODUKSI. Server ini selalu menyajikan config uji (menunjuk dirinya sendiri),
// karena permintaan dari service worker tidak lewat context.route Playwright: tanpa ini, halaman yang dimuat ulang
// lewat SW memakai config asli dan uji mengirim token palsu ke Supabase produksi.
const CONFIG_UJI = {
  // config beranda dipakai juga oleh Kolam (channel.js): isi asli, tetapi alamat Supabase diarahkan ke server ini.
  // Tanpa ini judul lagu yang sedang diputar di toko ikut masuk ke halaman uji.
  "/config.js": (b) => fs.readFileSync(path.join(WEB, "config.js"), "utf8").replace(/https:\/\/[a-z0-9]+\.supabase\.co/g, b),
  "/kasir/config.js": (b) => `window.KASIR_CONFIG=${JSON.stringify({ supabaseUrl: b, supabaseKey: "uji-anon",
    kolamUrl: "https://koi.dkandco.id/kolam/", waNomor: "6285609299888" })};`,
  "/kolam/config.js": (b) => `window.KOLAM_CONFIG=${JSON.stringify({ supabaseUrl: b, supabaseKey: "uji-anon", waNomor: "6285609299888" })};`,
  "/booth/config.js": (b) => `window.BOOTH_CONFIG=${JSON.stringify({ supabaseUrl: b, supabaseKey: "uji-anon", memoriUrl: b + "/booth/m/" })};`,
};
const tambahanJs = new Map(); // path -> teks yang ditambahkan ke berkas statis (POST /__uji/tambah-js), meniru deploy baru
function statis(req, res, url) {
  const cfg = CONFIG_UJI[url.pathname];
  if (cfg) return kirim(res, 200, Buffer.from(cfg(`http://${req.headers.host}`)), "application/javascript"); // Buffer: kirim() meng-JSON-kan string
  let f = path.join(WEB, decodeURIComponent(url.pathname));
  if (f !== WEB && !f.startsWith(WEB + path.sep)) return kirim(res, 403, { message: "dilarang" });
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html");
  if (!fs.existsSync(f)) return kirim(res, 404, "tidak ada", "text/plain");
  const isi = fs.readFileSync(f), tambah = tambahanJs.get(url.pathname);
  kirim(res, 200, tambah ? Buffer.concat([isi, Buffer.from("\n" + tambah)]) : isi, TIPE[path.extname(f)] || "application/octet-stream");
}

// ---------- Server ----------
let offline = false;
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  try {
    if (url.pathname === "/__uji/offline" && req.method === "POST") {
      offline = Boolean(json(await bacaBody(req)).on);
      return kirim(res, 200, { offline });
    }
    if (url.pathname === "/__uji/berkas" && req.method === "GET") { // isi berkas storage, untuk pemeriksaan uji
      const f = berkas.get(url.searchParams.get("path"));
      return f ? kirim(res, 200, f.bytes, f.tipe) : kirim(res, 404, { message: "tidak ada" });
    }
    if (url.pathname === "/__uji/tambah-js" && req.method === "POST") { // {path, isi}; isi kosong = hapus
      const { path: p, isi = "" } = json(await bacaBody(req));
      if (isi) tambahanJs.set(p, isi); else tambahanJs.delete(p);
      return kirim(res, 200, { path: p });
    }
    if (url.pathname === "/__uji/lambat" && req.method === "POST") {
      const { fn, ms = 0, kali = 1 } = json(await bacaBody(req));
      lambatRpc.set(fn, { ms, kali });
      return kirim(res, 200, { fn, ms, kali });
    }
    if (url.pathname === "/__uji/putus-setelah-rpc" && req.method === "POST") {
      const { fn, kali = 1 } = json(await bacaBody(req));
      putusRpc.set(fn, kali);
      return kirim(res, 200, { fn, kali });
    }
    const api = /^\/(auth|rest|storage)\/v1\//.test(url.pathname);
    if (api && offline) return req.socket.destroy();
    if (req.method === "OPTIONS") {
      res.writeHead(204, { "access-control-allow-origin": "*", "access-control-allow-headers": "*",
        "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS" });
      return res.end();
    }
    if (url.pathname.startsWith("/auth/v1/")) return await auth(req, res, url);
    if (url.pathname === "/functions/v1/kode-email" && req.method === "POST") return await fungsiKodeEmail(req, res);
    if (url.pathname === "/__uji/kode-email" && req.method === "GET") return kirim(res, 200, { kode: kodeEmail.get(url.searchParams.get("email")) ?? null });
    const m = url.pathname.match(/^\/rest\/v1\/rpc\/([^/]+)$/);
    if (m && req.method === "POST") return await rpc(req, res, m[1]);
    const t = url.pathname.match(/^\/rest\/v1\/([^/]+)$/);
    if (t && req.method === "GET") return await tabel(req, res, url, t[1]);
    if (url.pathname.startsWith("/storage/v1/object/")) return await storage(req, res, url);
    if (api) return kirim(res, 404, { message: "tidak ada di server tiruan" });
    if (req.method === "GET" || req.method === "HEAD") return statis(req, res, url);
    kirim(res, 405, { message: "metode tidak didukung" });
  } catch (e) {
    console.error(e);
    if (!res.headersSent) kirim(res, 500, { message: String(e.message || e) });
  }
});
server.listen(Number(opsi.port), "127.0.0.1", () => {
  console.log(`siap http://127.0.0.1:${server.address().port}`);
});
const henti = () => { server.closeAllConnections(); server.close(() => pool.end().then(() => process.exit(0))); };
process.on("SIGTERM", henti);
process.on("SIGINT", henti);
