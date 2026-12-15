/* Service worker Kolam Koi: HANYA notif "pesanan siap" (Web Push). Tidak menyimpan cache halaman. */
self.addEventListener("push", e => {
  let d = { title: "Tjap Dua Koi", body: "Ada kabar dari karavan.", url: "/kolam/" };
  try { d = Object.assign(d, e.data ? e.data.json() : {}); } catch (x) {}
  e.waitUntil(self.registration.showNotification(d.title, { body: d.body, icon: "/kolam/ikon-192.png", badge: "/kolam/ikon-192.png", tag: "pesanan", data: { url: d.url } }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "/kolam/";
  e.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then(L => {
    for (const c of L) if (c.url.includes("/kolam/") && "focus" in c) return c.focus();
    return clients.openWindow(url);
  }));
});
