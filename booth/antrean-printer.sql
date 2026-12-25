-- Dua printer atau lebih untuk satu antrean (pemilik 25 Des 2026: "siapkan settingan untuk print ke 2 atau lebih print an").
-- Tiap printer punya nomor (1-4) dan dipegang satu alat; yang sedang kosong mengambil struk berikutnya, jadi terbagi sendiri.
-- Jalankan SETELAH booth/antrean-cetak.sql, SEBELUM halaman meja versi baru naik. Halaman lama tetap jalan sebagai printer 1.
-- Aman diulang. Batal: antrean-printer-batal.sql. Jangan menjalankan antrean-cetak.sql lagi sesudah ini.
begin;
alter table public.booth_meja add column if not exists no int not null default 1 check (no between 1 and 4);
alter table public.booth_meja drop constraint if exists booth_meja_pkey, add primary key (cabang_id, mm, no);
alter table public.booth_antre add column if not exists printer int not null default 1;
drop function if exists public.booth_antre_meja(text, int, int, boolean);

create or replace function public.booth_antre_status(p_device text, p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare t booth_antre;
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  select * into t from booth_antre where id = p_id and device = p_device;
  if t.id is null then raise exception 'Tugas cetak tidak ada'; end if;
  return jsonb_build_object('id', t.id, 'nomor', t.huruf || '-' || t.urut, 'status', t.status, 'lembar', t.lembar,
    'printer', case when t.status in ('diambil', 'cek', 'selesai') and (t.printer > 1 or exists (select 1 from booth_meja m where m.cabang_id = t.cabang_id and m.mm = t.mm and m.no <> t.printer
        and m.dilihat > now() - interval '30 seconds')) then t.printer end, -- tamu diberi tahu hanya kalau printernya lebih dari satu
    'di_depan', case when t.status = 'menunggu' then (select count(*) from booth_antre x where x.cabang_id = t.cabang_id and x.mm = t.mm
        and x.status in ('menunggu', 'diambil') and x.dibuat < t.dibuat) else 0 end,
    'meja', exists (select 1 from booth_meja m where m.cabang_id = t.cabang_id and m.mm = t.mm and m.dilihat > now() - interval '30 seconds'));
end $$;

create or replace function public.booth_antre_meja(p_alat text, p_cabang int, p_mm int, p_rebut boolean, p_no int default 1) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_c int; v_jaga boolean; v_hari date := (now() at time zone 'Asia/Makassar')::date;
begin
  if coalesce(p_alat, '') !~ '^[0-9a-f]{32}$' or p_mm is null or p_mm not in (58, 80) or p_no is null or p_no not between 1 and 4 then raise exception 'Alat tidak sah'; end if;
  if p_cabang is null and kk_is_staff() and (select count(*) from pos_cabang where aktif and pos__cabang_boleh(auth.uid(), id)) > 1 then
    return jsonb_build_object('pilih', (select jsonb_agg(jsonb_build_object('id', id, 'nama', nama) order by urut, id) from pos_cabang where aktif and pos__cabang_boleh(auth.uid(), id)));
  end if;
  v_c := booth__antre_cabang(p_cabang);
  delete from booth_meja where alat = p_alat and (cabang_id, mm, no) is distinct from (v_c, p_mm, p_no); -- satu alat = satu printer
  insert into booth_meja as m(cabang_id, mm, no, alat, oleh) values (v_c, p_mm, p_no, p_alat, auth.uid())
  on conflict (cabang_id, mm, no) do update set alat = excluded.alat, oleh = excluded.oleh, dilihat = now()
     where m.alat = excluded.alat or coalesce(p_rebut, false) or m.dilihat < now() - interval '30 seconds';
  v_jaga := found;
  -- printer lain hilang 2 menit di tengah cetak: kru yang memastikan, tidak pernah dicetak ulang sendiri
  update booth_antre a set status = 'cek' where cabang_id = v_c and mm = p_mm and status = 'diambil' and diambil_pada < now() - interval '2 minutes'
     and not exists (select 1 from booth_meja m where m.cabang_id = v_c and m.mm = p_mm and m.no = a.printer and m.alat = a.alat and m.dilihat > now() - interval '2 minutes');
  return jsonb_build_object('jaga', v_jaga, 'cabang', v_c, 'no', p_no,
    'printer', (select coalesce(jsonb_agg(jsonb_build_object('no', no, 'saya', alat = p_alat) order by no), '[]') from booth_meja where cabang_id = v_c and mm = p_mm and dilihat > now() - interval '30 seconds'),
    'cabang_nama', (select nama from pos_cabang where id = v_c),
    'lain', (select count(*) from booth_antre where cabang_id = v_c and mm <> p_mm and status = 'menunggu'),
    'hari_ini', (select coalesce(jsonb_agg(x order by x->>'huruf'), '[]') from (select jsonb_build_object('huruf', huruf, 'lembar', sum(lembar), 'ulang', sum(ulang),
        'tunggu', round(avg(extract(epoch from selesai_pada - dibuat)))) x from booth_antre where cabang_id = v_c and hari = v_hari and status = 'selesai' group by huruf) y),
    'daftar', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nomor', huruf || '-' || urut, 'status', status, 'lembar', lembar, 'dibuat', dibuat, 'printer', case when status <> 'menunggu' then printer end, 'bisa', bit is not null) order by selesai is not null, selesai desc, dibuat), '[]')
        from ((select a.*, null::timestamptz selesai from booth_antre a where cabang_id = v_c and mm = p_mm and status in ('menunggu', 'diambil', 'cek') order by dibuat limit 60)
        union all (select a.*, a.selesai_pada from booth_antre a where cabang_id = v_c and mm = p_mm and status in ('selesai', 'batal') and hari >= v_hari - 1 order by a.selesai_pada desc nulls last limit 12)) z));
end $$;

create or replace function public.booth_antre_ambil(p_alat text, p_cabang int, p_mm int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_c int := booth__antre_cabang(p_cabang); t booth_antre; v_no int;
begin
  select no into v_no from booth_meja where cabang_id = v_c and mm = p_mm and alat = p_alat for update;
  if not found then raise exception 'Printer sedang dipegang alat lain'; end if;
  update booth_meja set dilihat = now() where cabang_id = v_c and mm = p_mm and no = v_no;
  -- masih 'diambil' padahal meja meminta tugas baru = percobaan sebelumnya terputus
  update booth_antre set status = 'cek' where cabang_id = v_c and mm = p_mm and status = 'diambil' and printer = v_no;
  update booth_antre set status = 'diambil', alat = p_alat, printer = v_no, diambil_pada = now()
   where id = (select id from booth_antre where cabang_id = v_c and mm = p_mm and status = 'menunggu' and bit is not null order by dibuat, id limit 1 for update skip locked)
  returning * into t;
  if t.id is null then return null; end if;
  return jsonb_build_object('id', t.id, 'nomor', t.huruf || '-' || t.urut, 'mm', t.mm, 'tinggi', t.tinggi, 'lembar', t.sisa,
    'bit', replace(encode(t.bit, 'base64'), E'\n', ''));
end $$;

revoke all on function public.booth_antre_status(text, uuid), public.booth_antre_meja(text, int, int, boolean, int), public.booth_antre_ambil(text, int, int) from public, anon;
grant execute on function public.booth_antre_status(text, uuid), public.booth_antre_meja(text, int, int, boolean, int), public.booth_antre_ambil(text, int, int) to authenticated;
notify pgrst, 'reload schema';
commit;
