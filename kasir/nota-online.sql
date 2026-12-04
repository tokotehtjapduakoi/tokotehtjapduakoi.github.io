-- Nota online (permintaan pemilik 4 Des 2026). Jalankan SEKALI di SQL Editor Supabase Kolam Koi. Aman diulang.
-- Isinya sama dengan bagian akhir kasir/setup.sql. Hanya menambah 1 fungsi baca; tidak mengubah tabel.

-- ---------- Nota online (/nota/?kode=) ----------
-- Pemegang kode klaim nota (QR di layar Lunas / nota cetak / pesan WA) melihat rincian nota ITU SAJA.
-- Kode 10 huruf acak (31^10), di server hanya hash-nya. Tidak memuat nama/HP pelanggan, catatan, foto, atau data kasir.
-- Nota uji dan nota tanpa kode (total Rp0) tidak punya halaman online.
create or replace function public.pos_nota_publik(p_kode text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_code text := upper(regexp_replace(coalesce(p_kode, ''), '[^A-Za-z0-9]', '', 'g')); r kk_receipts; n pos_notas;
begin
  if v_code !~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$' then return null; end if;
  select * into r from kk_receipts where code_hash = encode(extensions.digest(v_code, 'sha256'), 'hex');
  if not found or r.pos_nota_id is null then return null; end if;
  select * into n from pos_notas where id = r.pos_nota_id;
  if not found then return null; end if;
  return jsonb_build_object('no', n.no, 'at', n.client_at, 'subtotal', n.subtotal, 'diskon', n.discount_amt, 'total', n.total,
    'metode', (select name from pos_pay_methods where id = n.method_id), 'tunai', n.cash_received, 'kembali', n.change,
    'status', n.status,
    'klaim', case when r.voided_at is not null or n.status <> 'lunas' then 'batal' when r.held then 'ditahan'
                  when r.claimed_by is not null then 'dipakai' when r.expires_at is not null and r.expires_at < now() then 'kedaluwarsa'
                  else 'siap' end,
    'lines', coalesce((select jsonb_agg(jsonb_build_object('item', l.item_name, 'variant', l.variant_name, 'qty', l.qty,
               'price', l.price, 'free', l.free, 'options', l.options) order by l.id)
               from pos_nota_lines l where l.nota_id = n.id), '[]'::jsonb));
end $$;
revoke execute on function public.pos_nota_publik(text) from public;
grant execute on function public.pos_nota_publik(text) to anon, authenticated;
