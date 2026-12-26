// Pasang tepat sesudah <script> supabase-js. Kalau pustaka itu gagal dimuat (sinyal/server putus), tampilkan pesan sinyal + "Coba lagi".
// Config yang kosong tidak ditangani di sini: pustakanya ada, jadi pesan tiap halaman tetap berlaku.
if (!window.supabase) {
  const k = document.createElement("div");
  k.setAttribute("role", "alertdialog"); k.setAttribute("aria-modal", "true"); k.setAttribute("aria-labelledby", "pg-judul"); k.setAttribute("aria-describedby", "pg-isi");
  k.style.cssText = "position:fixed;inset:0;z-index:2147483647;display:grid;place-content:center;justify-items:center;gap:12px;padding:24px;background:#F6EFDF;color:#17221D;text-align:center;font:400 16px/1.5 Inter,system-ui,sans-serif";
  k.innerHTML = '<h1 id="pg-judul">Halaman belum termuat</h1><p id="pg-isi">Internetnya mungkin sedang lemah. Cek sinyal, lalu coba lagi.</p><button type="button">Coba lagi</button>';
  const [h, p, b] = k.children;
  h.style.cssText = "margin:0;text-transform:none;letter-spacing:normal;color:#0E4D32;font:700 26px/1.2 Oswald,'Arial Narrow',system-ui,sans-serif";
  p.style.cssText = "margin:0;max-width:32ch";
  b.style.cssText = "width:auto;text-transform:none;letter-spacing:normal;min-height:48px;margin-top:8px;padding:0 28px;border:0;border-radius:14px;background:#0E4D32;color:#fff;font:600 16px/1 Inter,system-ui,sans-serif;cursor:pointer";
  b.onclick = () => { b.disabled = true; b.textContent = "Memuat…"; location.reload(); };
  document.body.append(k);
  document.addEventListener("DOMContentLoaded", () => { for (const e of document.body.children) if (e !== k) e.inert = true; b.focus(); });
}
