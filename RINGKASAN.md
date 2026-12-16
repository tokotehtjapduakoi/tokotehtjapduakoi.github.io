# Ringkasan simulasi Kasir Koi

> **DATA SIMULASI, bukan data asli.** Angka di bawah dibuat komputer secara acak (tetapi masuk akal) di database uji,
> bukan dari Supabase toko. Tujuannya hanya untuk melihat bentuk laporan setelah toko jalan beberapa bulan.

Isi simulasi: 1 Oktober 2026 sampai 15 Desember 2026, 2 kasir (Ocha dan Budi, bergantian shift pagi dan sore),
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
- Kode klaim kartu: 335 dari 787 sudah diklaim

## Seluruh simulasi

1 Oktober 2026 sampai 15 Desember 2026 (76 hari)

- Omzet: **Rp68.470.700**
- Jumlah nota: **1985**
- Rata-rata per nota: Rp34.494
- Rata-rata per hari: Rp900.930
- Hari terbaik: 15 November 2026, Rp1.687.000

Per metode bayar:
- Tunai: Rp41.208.400 (1200 nota)
- QRIS: Rp23.811.200 (683 nota)
- Transfer bank: Rp3.451.100 (102 nota)

Per kasir:
- Ocha: Rp35.024.300 (1025 nota)
- Budi: Rp33.446.400 (960 nota)

5 menu terlaris:
1. Teh Tarik 14 oz: 654 porsi, Rp9.810.000
2. Bagel Biasa: 483 porsi, Rp8.694.000
3. Wrap Biasa: 433 porsi, Rp9.526.000
4. Teh Tarik 22 oz: 430 porsi, Rp9.460.000
5. Milo Tarik 14 oz: 315 porsi, Rp5.670.000

- Nota batal: 24 nota (Rp883.000)
- Diskon: 78 nota (Rp303.300)
- Selisih kas: kurang Rp20.000, di 21 dari 152 shift
- Nota offline: 39 (2 beda harga)
- Kode klaim kartu: 805 dari 1985 sudah diklaim

## Gambar layar

- `01-rentang-bulan.png`: Laporan > Rentang > Bulan lalu (grafik per hari)
- `02-rentang-panjang.png`: seluruh simulasi (grafik per minggu)
- `03-rentang-rincian.png`: per metode bayar, per kasir, menu terlaris, catatan
- `04-harian.png`: Laporan harian hari terbaik bulan lalu (15 November 2026)
- `05-setujui.png`: tab Setujui (1 pengajuan batal menunggu, 1 nota ditahan dari HP yang dicabut)
