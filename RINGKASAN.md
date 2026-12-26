# Ringkasan simulasi Kasir Koi

> **DATA SIMULASI, bukan data asli.** Angka di bawah dibuat komputer secara acak (tetapi masuk akal) di database uji,
> bukan dari Supabase toko. Tujuannya hanya untuk melihat bentuk laporan setelah toko jalan beberapa bulan.

Isi simulasi: 1 Oktober 2026 sampai 26 Desember 2026, 2 kasir (Ocha dan Budi, bergantian shift pagi dan sore),
menu Teh/Milo/Matcha/Houjicha Tarik 14 oz dan 22 oz, Bagel, Wrap; bayar Tunai, QRIS, Transfer bank.
Sabtu-Minggu dan tanggal gajian (1 dan 25) dibuat lebih ramai. Uang laci tidak diambil pemilik (modal = hitungan kemarin).

## Bulan lalu (November 2026)

1 November 2026 sampai 30 November 2026 (30 hari)

- Omzet: **Rp27.642.000**
- Jumlah nota: **787**
- Rata-rata per nota: Rp35.123
- Rata-rata per hari: Rp921.400
- Hari terbaik: 15 November 2026, Rp1.687.000

Per metode bayar:
- Tunai: Rp16.315.500 (474 nota)
- QRIS: Rp9.561.400 (267 nota)
- Transfer bank: Rp1.765.100 (46 nota)

Per kasir:
- Ocha: Rp14.109.800 (403 nota)
- Budi: Rp13.532.200 (384 nota)

5 menu terlaris:
1. Teh Tarik 14 oz: 273 porsi, Rp4.095.000
2. Teh Tarik 22 oz: 186 porsi, Rp4.092.000
3. Wrap Biasa: 182 porsi, Rp4.004.000
4. Bagel Biasa: 173 porsi, Rp3.114.000
5. Matcha Tarik 14 oz: 125 porsi, Rp2.500.000

- Nota batal: 11 nota (Rp451.000)
- Diskon: 31 nota (Rp112.000)
- Selisih kas: kurang Rp7.500, di 9 dari 60 shift
- Nota offline: 18
- Kode klaim kartu: 302 dari 787 sudah diklaim

## Seluruh simulasi

1 Oktober 2026 sampai 26 Desember 2026 (87 hari)

- Omzet: **Rp79.153.000**
- Jumlah nota: **2280**
- Rata-rata per nota: Rp34.716
- Rata-rata per hari: Rp909.805
- Hari terbaik: 15 November 2026, Rp1.687.000

Per metode bayar:
- Tunai: Rp47.559.200 (1373 nota)
- QRIS: Rp27.499.700 (788 nota)
- Transfer bank: Rp4.094.100 (119 nota)

Per kasir:
- Ocha: Rp40.244.800 (1172 nota)
- Budi: Rp38.908.200 (1108 nota)

5 menu terlaris:
1. Teh Tarik 14 oz: 762 porsi, Rp11.430.000
2. Bagel Biasa: 562 porsi, Rp10.116.000
3. Wrap Biasa: 506 porsi, Rp11.132.000
4. Teh Tarik 22 oz: 498 porsi, Rp10.956.000
5. Milo Tarik 14 oz: 375 porsi, Rp6.750.000

- Nota batal: 28 nota (Rp1.024.000)
- Diskon: 87 nota (Rp339.000)
- Selisih kas: kurang Rp24.000, di 24 dari 174 shift
- Nota offline: 47 (2 beda harga)
- Kode klaim kartu: 939 dari 2280 sudah diklaim

## Gambar layar

- `01-rentang-bulan.png`: Laporan > Rentang > Bulan lalu (grafik per hari)
- `02-rentang-panjang.png`: seluruh simulasi (grafik per minggu)
- `03-rentang-rincian.png`: per metode bayar, per kasir, menu terlaris, catatan
- `04-harian.png`: Laporan harian hari terbaik bulan lalu (15 November 2026)
- `05-setujui.png`: tab Setujui (1 pengajuan batal menunggu, 1 nota ditahan dari HP yang dicabut)
