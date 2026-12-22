-- Batalkan Kasir Tahap 35: pos_email_ambil kembali ke versi Tahap 34 (email nota tetap terkirim, tanpa bagian kartu).
create or replace function public.pos_email_ambil(p_max int default 20) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s pos_settings; v_hari int; v_sisa int; v_rows jsonb;
  v_awal_hari timestamptz := date_trunc('day', now() at time zone 'Asia/Makassar') at time zone 'Asia/Makassar';
begin
  perform pg_advisory_xact_lock(hashtext('pos_email_ambil'));
  update pos_email_queue q set status = 'gagal', last_error = 'nota batal', email = null, kode = null
    from pos_notas n where n.id = q.nota_id and q.status = 'antre' and n.status <> 'lunas';
  update pos_email_queue set status = 'gagal', last_error = 'kedaluwarsa', email = null, kode = null
   where status = 'antre' and created_at < now() - interval '2 days';
  select * into s from pos_settings where id = 1;
  if not s.email_auto then return jsonb_build_object('rows', '[]'::jsonb, 'alasan', 'mati'); end if;
  select count(*) into v_hari from pos_email_queue
   where sent_at >= v_awal_hari or (status = 'antre' and taken_at > now() - interval '10 minutes');
  v_sisa := least(greatest(coalesce(p_max, 20), 0), 50, s.email_daily_limit - v_hari);
  if v_sisa <= 0 then return jsonb_build_object('rows', '[]'::jsonb, 'alasan', case when coalesce(p_max, 20) > 0 then 'batas_harian' end); end if;
  with x as (select q.id from pos_email_queue q where q.status = 'antre' and q.next_at <= now()
               and (q.taken_at is null or q.taken_at <= now() - interval '10 minutes')
             order by q.id limit v_sisa for update skip locked),
       u as (update pos_email_queue q set taken_at = now() from x where q.id = x.id returning q.*)
  select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'email', u.email, 'kode', u.kode, 'no', n.no, 'total', n.total,
           'at', n.received_at, 'nama', n.customer_name,
           'baris', (select coalesce(jsonb_agg(jsonb_build_object('qty', l.qty, 'item', l.item_name, 'varian', l.variant_name,
                       'opsi', l.options, 'harga', l.price, 'gratis', l.free) order by l.id), '[]'::jsonb)
                       from pos_nota_lines l where l.nota_id = n.id)) order by u.id), '[]'::jsonb)
    into v_rows from u join pos_notas n on n.id = u.nota_id;
  return jsonb_build_object('rows', v_rows, 'alasan', null);
end $$;
revoke execute on function public.pos_email_ambil(int) from public, anon, authenticated;
grant execute on function public.pos_email_ambil(int) to service_role;
