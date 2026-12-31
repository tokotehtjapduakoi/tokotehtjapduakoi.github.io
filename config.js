/* =====================================================================
   PENGATURAN WEBSITE TOKO TEH TJAP DUA KOI
   ---------------------------------------------------------------------
   Ini SATU-SATUNYA file yang perlu diubah untuk mengganti link,
   nomor WhatsApp, pesan otomatis WA, dan daftar cabang.

   Aturan aman saat mengedit:
   - Ubah hanya teks di antara tanda kutip "...".
   - Jangan hapus tanda koma (,) di akhir baris.
   - Simpan (Commit changes), tunggu 1-2 menit, lalu buka ulang website.
   ===================================================================== */

window.KOI_CONFIG = {

  /* ---------- WhatsApp ---------- */
  whatsapp: {
    // Nomor dengan kode negara 62, tanpa +, spasi, atau angka 0 di depan.
    nomor: "6285609299888",
    // Cara nomor ditampilkan di website.
    tampil: "0856 0929 9888",
    // Pesan yang otomatis terisi saat chat WA terbuka.
    pesanEvent: "Halo Toko Teh Tjap Dua Koi! Aku mau tanya untuk event: ",
    pesanUmum: "Halo Toko Teh Tjap Dua Koi! "
  },

  /* ---------- Jam buka (tampil di bawah slogan) ----------
     Kosongkan ("") untuk menyembunyikan. */
  jamBuka: "16.00–24.00",
  /* true = belum resmi buka: semua tulisan jam di halaman depan menjadi "Segera buka".
     Sakelarnya di Admin > Isi Website > Toko buka; nilai di sini hanya dipakai selama sakelar itu belum pernah diterbitkan. */
  segera: true,

  /* Makanan yang dijual (kalimat perkenalan beranda). Pemilik 22 Des: "sementara kita chinese meat bread". */
  makanan: "", // pemilik 24 Des: beef ditunda, ayam belum dijual; isi lagi saat sudah dijual

  /* Hiasan pita ruko beranda (assets/beranda-tambah.js), orang lidi tetap jalan.
     E = daun teh tertiup angin, F = gerobak es teh lewat, G = lampion kecil naik, H = gelas teh tarik meluncur.
     Kosongkan ("") untuk mematikan. Pemilik 15 Des: "gas naikin" E+F+G+H. */
  hiasan: "EFGH",
  /* Gaya papan kapur di beranda: "kayu3" = papan kayu dibagusin (bingkai kayu, huruf kapur, plakat kuningan, lampu sorot malam,
     tanggal, digantung di paku). Pilihan lain: "kayu", "kayu2", "kalender", "struk", "neon", "tempel", "lampion". Pemilik 15 Des: "boleh deh naik". */
  papanGaya: "kayu3",

  /* ---------- Foto cup di bagian atas ----------
     Unggah foto ke folder assets/ (mis. assets/foto-cup.jpg, sebaiknya tegak 4:5,
     di bawah 300 KB), lalu tulis namanya di sini. Kosong = tidak tampil. */
  fotoHero: "",
  fotoHeroAlt: "Es teh tarik Toko Teh Tjap Dua Koi dalam cup berlogo",

  /* ---------- Teman Tarik (ajak teman) ----------
     Tombol "Ikut Teman Tarik" membuka Kolam Koi (kode ajak).
     Aturan (minimal belanja, batas per bulan, bonus posting) diatur di
     Supabase > Table Editor > kk_program, bukan di sini. */
  temanTarik: "kolam/",

  /* ---------- Media sosial ---------- */
  instagram: {
    username: "tokoteh.tjapduakoi",
    link: "https://instagram.com/tokoteh.tjapduakoi"
  },
  tiktok: {
    username: "tokoteh.tjapduakoi",
    link: "https://www.tiktok.com/@tokoteh.tjapduakoi"
  },

  /* ---------- Pesan antar ----------
     Kosongkan ("") selama belum ada: tombolnya tidak ditampilkan sama sekali.
     Begitu ada link toko di GoFood/GrabFood, tempel di sini dan tombol langsung aktif. */
  pesanAntar: {
    gofood: "",
    grabfood: ""
  },

  /* ---------- Musik ----------
     tampil : true = tombol musik muncul di pojok kanan bawah, false = disembunyikan.
     file   : lagu yang diputar. Bawaan: lagu orisinal "Teh Tarik Sore" (bebas hak cipta).
              Mau ganti lagu sendiri yang BOLEH dipakai? Unggah file MP3-nya ke folder
              assets/ lalu tulis namanya, misalnya "assets/lagu-saya.mp3".
              Usahakan file kecil (di bawah 1 MB) supaya cepat diputar di sinyal lemah.
     judul  : nama lagu (muncul di tombol dan di layar kunci HP). */
  /* ---------- Channel Koi (lagu yang sedang diputar di karavan) ----------
     tampil : true = chip "Sedang diputar di Koi" muncul di beranda & Kolam (hanya bila ada lagu).
              false = chip mati, tombol musik lama tampil seperti biasa.
     Lagu diatur pemilik di koi.dkandco.id/siaran/ (menu Musik di Admin Koi).
     supabaseKey di bawah adalah kunci publik (sama dengan kolam/config.js), bukan kunci rahasia. */
  channel: {
    tampil: true,
    station: "koi",
    stationKolam: "koi",   // pemilik 23 Des: Kolam pakai lagu yang sama dengan beranda
    supabaseUrl: "https://trqjrhgtvvfviwcdhccp.supabase.co",
    supabaseKey: "sb_publishable_u1ddXj_2pbs27cqPpJi9Zg_Q78So7lr"
  },

  musik: {
    tampil: true,
    file: "assets/musik-teh-tarik-sore.mp3",
    judul: "Teh Tarik Sore"
  },

  /* ---------- Cabang ----------
     Untuk menambah cabang: salin satu blok { ... } beserta komanya,
     tempel di bawahnya, lalu ganti isinya.
     - nama   : nama tempat / cabang
     - alamat : alamat atau patokan singkat
     - kota   : kota
     - jam    : jam buka (boleh dikosongkan "")
     - maps   : link Google Maps (boleh dikosongkan "")
     - status : "buka" atau "segera" (cabang yang akan dibuka) */
  cabang: [
    {
      nama: "Mahakam Lampion Garden",
      alamat: "Caravan Toko Teh di area Mahakam Lampion Garden",
      kota: "Samarinda",
      jam: "16.00–24.00",
      maps: "https://www.google.com/maps/search/?api=1&query=Mahakam+Lampion+Garden+Samarinda",
      status: "buka"
    }
    // ,{
    //   nama: "Nama cabang baru",
    //   alamat: "Alamat / patokan",
    //   kota: "Samarinda",
    //   jam: "16.00 - 23.00",
    //   maps: "",
    //   status: "segera"
    // }
  ]
};
