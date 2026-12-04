-- Membatalkan Cek Barang (Toko Teh) TANPA menghapus data: fitur dimatikan, tabel & foto tetap tersimpan.
-- Hidupkan lagi: jalankan ulang setup.sql di folder ini.
drop policy if exists cb_unggah on storage.objects;
drop policy if exists cb_lihat on storage.objects;
revoke execute on function public.cb_data(), public.cb_mulai(), public.cb_kirim(jsonb), public.cb_ringkas(date) from anon, authenticated;
revoke all on public.cb_tas, public.cb_barang, public.cb_jadwal, public.cb_cek, public.cb_cek_baris from anon, authenticated;
