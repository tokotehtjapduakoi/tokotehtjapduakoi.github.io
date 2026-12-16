-- Batal Operasional gelombang 1: cabut fungsi & izin unggah. Tabel dan data TETAP ada (bisa dipasang lagi tanpa kehilangan catatan).
-- Untuk sekadar mematikan fitur tanpa mencabut: update public.op_setelan set aktif = false where id = 1;
drop function if exists public.op_kru(text);
drop function if exists public.op_kru_kirim(jsonb);
drop function if exists public.op_lapor_rusak(jsonb);
drop function if exists public.op_alat_baik(uuid, text);
drop function if exists public.op_ringkas();
drop function if exists public.op__jatuh_tempo(public.op_tugas);
drop function if exists public.op__hari();
drop function if exists public.op__aktif();
drop policy if exists op_unggah on storage.objects;
revoke all on public.op_setelan, public.op_alat, public.op_tugas, public.op_catat from authenticated;
