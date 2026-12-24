-- Batal Tahap 39: kembalikan pos_shift_expected / pos_shift_open / pos_shift_receive versi sebelum 24 Des, hapus catatan cetak ulang.
drop function if exists public.pos_cetak_ulang_laporan(date);
drop function if exists public.pos_cetak_ulang_catat(uuid, text);
drop table if exists public.pos_cetak_ulang;
create or replace function public.pos_shift_expected(p_shift bigint) returns integer
language sql stable security definer set search_path = public as $$
  select s.cash_start + coalesce((
    select sum(n.total) from pos_notas n join pos_pay_methods m on m.id = n.method_id
     where n.shift_id = s.id and n.status = 'lunas' and m.kind = 'tunai'), 0)::int
    + coalesce((select sum(n.cash_part) from pos_notas n
     where n.shift_id = s.id and n.status = 'lunas' and n.cash_part > 0), 0)::int
    + coalesce((select sum(case when c.kind = 'tambah' then c.amount else -c.amount end)
                  from pos_cash_moves c where c.shift_id = s.id and not c.after_close and c.status <> 'ditolak'), 0)::int
    from pos_shifts s where s.id = p_shift
$$;
-- pos_shift_open / pos_shift_receive: cukup lepas pemeriksaan pemilik
create or replace function public.pos__pemilik_tanpa_mfa() returns boolean
language sql stable security definer set search_path = public as $$ select false $$;
revoke execute on function public.pos__pemilik_tanpa_mfa() from public, anon, authenticated;
