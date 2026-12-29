-- Membatalkan isi/game-tutup.sql: semua game terbuka lagi. Tabel dan catatannya ditinggal, tertutup untuk semua orang.
drop function if exists public.game_tutup_baca(), public.game_tutup_atur(text, boolean, text), public.game_tutup_riwayat();
