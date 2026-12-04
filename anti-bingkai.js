// Keamanan: halaman staf/member tidak boleh tampil di dalam bingkai (iframe) situs lain, supaya tidak bisa dijebak klik (clickjacking).
// GitHub Pages tidak bisa mengirim header X-Frame-Options, jadi dijaga di sini. Bingkai dari situs sendiri tetap boleh.
try { if (top !== self && top.location.origin !== location.origin) throw 0; } catch (e) { document.documentElement.style.display = 'none'; }
