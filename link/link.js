/* /link/ digabung ke halaman utama: alihkan tanpa menambah riwayat. */
location.replace(new URL("../", location.href).href + location.hash);
