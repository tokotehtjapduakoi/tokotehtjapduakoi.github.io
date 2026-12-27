-- =====================================================================
-- Pesanan online mengikuti toko: diterima hanya selama ada shift Kasir yang berjalan (keputusan pemilik 25 Des 2026).
-- Aturan "pesanan terakhir N menit sebelum tutup" di perpanjang-shift.sql tetap berlaku dan tidak diubah.
-- Yang ditolak hanya pesanan BARU; pesanan yang sudah dibuat tetap bisa dibayar, diterima, dan dikirim ulang.
-- Jalankan sesudah kasir/perpanjang-shift.sql dan kasir/cabang-c2.sql. Aman diulang. Batal: kasir/batal-pesan-online-jam.sql
-- =====================================================================
-- Shift yang lupa ditutup sejak hari toko sebelumnya tidak dihitung. Jeda serah terima kas tetap dianggap buka. Shift latihan tidak dihitung.
create or replace function public.pos__shift_jalan() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from pos_shifts s cross join lateral (select
      (now() at time zone 'Asia/Makassar' - pos__jam_ganti())::date as kini,
      (coalesce(s.closed_at, s.opened_at) at time zone 'Asia/Makassar' - pos__jam_ganti())::date as hari) x
    where not s.practice and x.hari = x.kini and (s.closed_at is null or (coalesce(s.handover, false) and s.received_at is null)))
$$;

-- Untuk halaman menu: buka atau tidak, dan sebabnya ('libur', 'belum_buka', 'terakhir').
create or replace function public.pos_pesan_online() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('buka', x.sebab is null, 'sebab', x.sebab, 'libur_sampai', case when x.sebab = 'libur' then x.closed_until end)
    from (select s.closed_until, case when pos__shift_jalan() then case when pos__pesan_ditutup() then 'terakhir' end
                                      when s.closed_until >= (now() at time zone 'Asia/Makassar')::date then 'libur' else 'belum_buka' end as sebab
            from pos_settings s where s.id = 1) x
$$;

create or replace function public.pos__pesan_jam_cek() returns trigger
language plpgsql security definer set search_path = public as $$
declare v text := pos_pesan_online()->>'sebab';
begin
  if v = 'libur' then raise exception 'Toko sedang libur, jadi pesanan online ditutup dulu. Sampai ketemu saat kami buka lagi.'; end if;
  if v = 'belum_buka' then raise exception 'Toko sedang tutup, jadi pesanan online belum bisa diterima. Silakan pesan lagi saat toko buka.'; end if;
  return new;
end $$;
drop trigger if exists pos_preorders_jam on public.pos_preorders;
create trigger pos_preorders_jam before insert on public.pos_preorders for each row execute function public.pos__pesan_jam_cek();

revoke execute on function public.pos__shift_jalan(), public.pos__pesan_jam_cek() from public, anon, authenticated, service_role;
revoke execute on function public.pos_pesan_online() from public, service_role;
grant execute on function public.pos_pesan_online() to anon, authenticated;
