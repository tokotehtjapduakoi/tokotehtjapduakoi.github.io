/* Jumlah "cap dari belanja" member yang sedang masuk, untuk membuka kosmetik game (arena, bidak, kartu).
   HANYA MEMBACA: menghitung baris milik sendiri di kk_cap_log (aturan baca di database: member_id = auth.uid()).
   Cap bonus member baru tidak punya baris di kk_cap_log, jadi tidak ikut terhitung; nota yang dibatalkan barisnya dihapus server.
   Tidak pernah menulis ke database dan tidak pernah mengirim "aku sudah punya" dari HP.
   shortcut: angka ini hanya untuk tampilan di HP sendiri; kalau kosmetik kelak bernilai (ditukar poin, dipamerkan resmi), pindahkan penentuan hak ke fungsi di server. */
(function (g) {
  "use strict";
  var janji = null, sbKu = null;
  // Satu klien per halaman, dipakai bersama jatah.js (dua klien dengan storageKey sama saling berebut sesi).
  function klien() {
    var C = g.KOLAM_CONFIG || {};
    if (sbKu) return sbKu;
    if (!g.supabase || !C.supabaseUrl || !C.supabaseKey) return null;
    // storageKey sama dengan Kolam Koi supaya sesi masuk member terbaca; halaman game tidak pernah membuat sesi baru
    return sbKu = g.supabase.createClient(C.supabaseUrl, C.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: "kolamkoi-auth" } });
  }
  // member_id disaring di sini juga: aturan baca mengizinkan akun kru melihat baris semua member, jadi tanpa saringan ini akun kru menghitung cap orang lain
  function hitung(sb, uid, sejak) {
    var q = sb.from("kk_cap_log").select("hari", { count: "exact", head: true }).eq("dihitung", true).eq("member_id", uid);
    if (sejak) q = q.gte("hari", sejak);
    return q.then(function (r) { return r.error || typeof r.count !== "number" ? null : r.count; });
  }
  // Mengembalikan Promise<{ total, bulanIni } | null>. null = belum masuk akun, tidak tersambung, atau gagal (kosmetik tetap terkunci).
  function belanja(o) {
    if (janji && !(o && o.ulang)) return janji;
    janji = Promise.resolve().then(function () {
      var sb = (o && o.klien) || klien(); if (!sb) return null;
      return sb.auth.getSession().then(function (s) {
        var uid = s && s.data && s.data.session && s.data.session.user && s.data.session.user.id;
        if (!uid) return null;
        var t = new Date(Date.now() + 8 * 3600e3); // WITA
        var awal = t.toISOString().slice(0, 8) + "01";
        return Promise.all([hitung(sb, uid), hitung(sb, uid, awal)]).then(function (h) { return h[0] == null ? null : { total: h[0], bulanIni: h[1] || 0 }; });
      });
    }).catch(function () { return null; });
    return janji;
  }
  var api = { belanja: belanja, klien: klien };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else g.GameCap = api;
})(typeof window !== "undefined" ? window : globalThis);
