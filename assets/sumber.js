/* Penghitung sumber kunjungan (kolam/sumber.sql). Halaman dibuka dengan ?dari=cup / poster / meja / standing ...
   -> dicatat SEKALI lewat RPC kk_catat_sumber, tanpa data pribadi: hanya sumber, halaman, dan id acak HP ini
   (di-hash di server). Gagal / tanpa sinyal: diam saja, halaman tidak terganggu. ?dari=admin (Kasir) tidak dicatat. */
(function () {
  try {
    var d = new URLSearchParams(location.search).get("dari");
    if (!d || d === "admin") return;
    var c = window.KOI_CONFIG || window.KOLAM_CONFIG || window.KASIR_CONFIG || {};
    if (!c.supabaseUrl || !c.supabaseKey || !window.fetch) return;
    var id = localStorage.getItem("koi-perangkat");
    if (!id) {
      id = window.crypto && crypto.randomUUID ? crypto.randomUUID() : (Math.random().toString(16).slice(2) + Date.now().toString(16));
      localStorage.setItem("koi-perangkat", id);
    }
    var p = location.pathname, hal = /\/kolam\//.test(p) ? "kolam" : /\/menu\//.test(p) ? "menu" : "beranda";
    fetch(c.supabaseUrl + "/rest/v1/rpc/kk_catat_sumber", {
      method: "POST", keepalive: true,
      headers: { apikey: c.supabaseKey, "Content-Type": "application/json" },
      body: JSON.stringify({ p_sumber: String(d).slice(0, 24).toLowerCase(), p_perangkat: id, p_halaman: hal })
    }).catch(function () {});
  } catch (e) { /* localStorage diblokir / mode privat: tidak dicatat, tidak apa-apa */ }
})();
