-- Antrean cetak struk: satu printer untuk beberapa iPad (pemilik 25 Des 2026: "satu printer bisa beberapa ipad").
-- iPad mengirim gambar struk siap cetak; SATU alat (halaman /booth/meja/) memegang printer dan mencetak berurutan.
-- Jalankan SETELAH booth/tambah-cetak.sql dan kasir/cabang-c1.sql. Aman diulang. Batal: antrean-cetak-batal.sql
-- Tugas yang putus di tengah menjadi 'cek' dan menunggu jawaban kru: printer tidak bisa memastikan kertasnya sudah keluar.
begin;
create table if not exists public.booth_antre(
  id uuid primary key default gen_random_uuid(),
  kunci text not null unique,             -- sesi:<id> atau tiket:<id>; ketuk dua kali = tugas yang sama
  cabang_id int not null references public.pos_cabang(id),
  device text not null,
  session_id uuid references public.booth_sessions(id) on delete set null,
  hari date not null,                     -- hari WITA, nomor mulai dari 1 tiap hari
  huruf text not null, urut int not null,
  mm int not null check (mm in (58, 80)),
  lembar int not null check (lembar between 1 and 5),
  sisa int not null,                      -- lembar untuk percobaan ini
  tinggi int not null,
  bit bytea,                              -- raster 1 bit, dihapus 2 jam sesudah selesai
  status text not null default 'menunggu' check (status in ('menunggu', 'diambil', 'selesai', 'cek', 'batal')),
  ulang int not null default 0,
  alat text,
  dibuat timestamptz not null default clock_timestamp(),
  diambil_pada timestamptz,
  selesai_pada timestamptz,
  unique (cabang_id, hari, huruf, urut)
);
create index if not exists booth_antre_tunggu on public.booth_antre(cabang_id, mm, dibuat) where status in ('menunggu', 'diambil', 'cek');
create table if not exists public.booth_meja(
  cabang_id int not null references public.pos_cabang(id), mm int not null check (mm in (58, 80)),
  alat text not null, oleh uuid not null, dilihat timestamptz not null default now(), primary key (cabang_id, mm)
);
alter table public.booth_antre enable row level security;
alter table public.booth_meja enable row level security;
revoke all on public.booth_antre, public.booth_meja from public, anon, authenticated;

-- Cabang untuk staf yang masuk. Tanpa pilihan: hanya bila cabangnya pasti satu.
create or replace function public.booth__antre_cabang(p_cabang int) returns int
language plpgsql stable security definer set search_path = public as $$
declare v int[];
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  select array_agg(id order by id) into v from pos_cabang where aktif and pos__cabang_boleh(auth.uid(), id) and (p_cabang is null or id = p_cabang);
  if v is null then raise exception 'Akun ini tidak bertugas di cabang itu'; end if;
  if array_length(v, 1) > 1 then raise exception 'Pilih cabang dulu'; end if;
  return v[1];
end $$;

create or replace function public.booth_antre_status(p_device text, p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare t booth_antre;
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  select * into t from booth_antre where id = p_id and device = p_device;
  if t.id is null then raise exception 'Tugas cetak tidak ada'; end if;
  return jsonb_build_object('id', t.id, 'nomor', t.huruf || '-' || t.urut, 'status', t.status, 'lembar', t.lembar,
    'di_depan', case when t.status = 'menunggu' then (select count(*) from booth_antre x where x.cabang_id = t.cabang_id and x.mm = t.mm
        and x.status in ('menunggu', 'diambil') and x.dibuat < t.dibuat) else 0 end,
    'meja', exists (select 1 from booth_meja m where m.cabang_id = t.cabang_id and m.mm = t.mm and m.dilihat > now() - interval '30 seconds'));
end $$;

create or replace function public.booth_antre_kirim(p_device text, p_sesi uuid, p_tiket uuid, p_mm int, p_tinggi int, p_bit text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s booth_sessions; v_cabang int; v_kunci text; v_id uuid; v_n int; v_bit bytea; v_huruf text; v_hari date := (now() at time zone 'Asia/Makassar')::date;
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  if booth__device_status(p_device) <> 'approved' then raise exception 'Perangkat belum disetujui pemilik'; end if;
  select * into s from booth_sessions where id = p_sesi and device = p_device and started_by = auth.uid() and layout = 'receipt'
     and status = 'done' and finished_at > now() - interval '1 hour';
  if s.id is null then raise exception 'Sesi foto tidak ada atau sudah lama selesai'; end if;
  if p_tiket is null then
    v_kunci := 'sesi:' || p_sesi;
    select greatest(1, least(2, coalesce((print->>'salinan')::int, 1))) into v_n from booth_settings where id = 1;
  else
    v_kunci := 'tiket:' || p_tiket;
    select cetak into v_n from booth_tickets where id = p_tiket and method = 'qris' and status = 'dipakai' and cetak > 0 and kiosk_device = p_device;
    if v_n is null then raise exception 'Tambah cetak ini belum lunas'; end if;
  end if;
  select id into v_id from booth_antre where kunci = v_kunci and device = p_device;
  if v_id is not null then return booth_antre_status(p_device, v_id); end if;
  if p_mm is null or p_mm not in (58, 80) or p_tinggi is null or p_tinggi not between 1 and 8000 or length(coalesce(p_bit, '')) > 800000 then
    raise exception 'Gambar struk tidak sah'; end if;
  begin v_bit := decode(p_bit, 'base64'); exception when others then raise exception 'Gambar struk tidak sah'; end;
  if octet_length(v_bit) <> (case p_mm when 80 then 72 else 48 end) * p_tinggi then raise exception 'Gambar struk tidak sah'; end if;
  select cabang_id into v_cabang from booth_devices where id = p_device;
  perform pg_advisory_xact_lock(hashtextextended('booth-antre:' || v_cabang, 0));
  -- buang gambar yang tidak dibutuhkan lagi supaya database tetap kecil dan foto tamu tidak menumpuk
  update booth_antre set bit = null where bit is not null
     and (dibuat < now() - interval '24 hours' or (status in ('selesai', 'batal') and coalesce(selesai_pada, dibuat) < now() - interval '2 hours'));
  update booth_antre set status = 'batal', selesai_pada = now() where status in ('menunggu', 'diambil', 'cek') and bit is null;
  -- huruf = urutan iPad disetujui di cabang ini (A, B, C); lebih dari 26 iPad memakai Z bersama, nomornya tetap unik
  select chr(65 + least(25, count(*)::int)) into v_huruf from booth_devices d join booth_devices ini on ini.id = p_device
   where d.cabang_id = v_cabang and d.approved_at is not null and d.revoked_at is null and (d.approved_at, d.id) < (ini.approved_at, ini.id);
  insert into booth_antre(kunci, cabang_id, device, session_id, hari, huruf, urut, mm, lembar, sisa, tinggi, bit)
  values (v_kunci, v_cabang, p_device, p_sesi, v_hari, v_huruf,
          (select coalesce(max(urut), 0) + 1 from booth_antre where cabang_id = v_cabang and hari = v_hari and huruf = v_huruf), p_mm, v_n, v_n, p_tinggi, v_bit)
  on conflict (kunci) do nothing returning id into v_id;
  if v_id is null then select id into v_id from booth_antre where kunci = v_kunci; end if;
  return booth_antre_status(p_device, v_id);
end $$;

-- Meja cetak lapor tiap beberapa detik. Satu cabang + ukuran kertas = satu alat; alat lain boleh masuk bila yang lama diam 30 detik atau diambil alih.
create or replace function public.booth_antre_meja(p_alat text, p_cabang int, p_mm int, p_rebut boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_c int; v_jaga boolean; v_hari date := (now() at time zone 'Asia/Makassar')::date;
begin
  if coalesce(p_alat, '') !~ '^[0-9a-f]{32}$' or p_mm is null or p_mm not in (58, 80) then raise exception 'Alat tidak sah'; end if;
  if p_cabang is null and kk_is_staff() and (select count(*) from pos_cabang where aktif and pos__cabang_boleh(auth.uid(), id)) > 1 then
    return jsonb_build_object('pilih', (select jsonb_agg(jsonb_build_object('id', id, 'nama', nama) order by urut, id) from pos_cabang where aktif and pos__cabang_boleh(auth.uid(), id)));
  end if;
  v_c := booth__antre_cabang(p_cabang);
  insert into booth_meja as m(cabang_id, mm, alat, oleh) values (v_c, p_mm, p_alat, auth.uid())
  on conflict (cabang_id, mm) do update set alat = excluded.alat, oleh = excluded.oleh, dilihat = now()
     where m.alat = excluded.alat or coalesce(p_rebut, false) or m.dilihat < now() - interval '30 seconds';
  v_jaga := found;
  return jsonb_build_object('jaga', v_jaga, 'cabang', v_c, 'cabang_nama', (select nama from pos_cabang where id = v_c),
    'lain', (select count(*) from booth_antre where cabang_id = v_c and mm <> p_mm and status = 'menunggu'),
    'hari_ini', (select coalesce(jsonb_agg(x order by x->>'huruf'), '[]') from (select jsonb_build_object('huruf', huruf, 'lembar', sum(lembar), 'ulang', sum(ulang),
        'tunggu', round(avg(extract(epoch from selesai_pada - dibuat)))) x from booth_antre where cabang_id = v_c and hari = v_hari and status = 'selesai' group by huruf) y),
    'daftar', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nomor', huruf || '-' || urut, 'status', status, 'lembar', lembar, 'dibuat', dibuat, 'bisa', bit is not null) order by selesai is not null, selesai desc, dibuat), '[]')
        from ((select a.*, null::timestamptz selesai from booth_antre a where cabang_id = v_c and mm = p_mm and status in ('menunggu', 'diambil', 'cek') order by dibuat limit 60)
        union all (select a.*, a.selesai_pada from booth_antre a where cabang_id = v_c and mm = p_mm and status in ('selesai', 'batal') and hari >= v_hari - 1 order by a.selesai_pada desc nulls last limit 12)) z));
end $$;

create or replace function public.booth_antre_ambil(p_alat text, p_cabang int, p_mm int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_c int := booth__antre_cabang(p_cabang); t booth_antre;
begin
  perform 1 from booth_meja where cabang_id = v_c and mm = p_mm and alat = p_alat for update;
  if not found then raise exception 'Printer sedang dipegang alat lain'; end if;
  update booth_meja set dilihat = now() where cabang_id = v_c and mm = p_mm;
  -- masih 'diambil' padahal meja meminta tugas baru = percobaan sebelumnya terputus
  update booth_antre set status = 'cek' where cabang_id = v_c and mm = p_mm and status = 'diambil';
  update booth_antre set status = 'diambil', alat = p_alat, diambil_pada = now()
   where id = (select id from booth_antre where cabang_id = v_c and mm = p_mm and status = 'menunggu' and bit is not null order by dibuat, id limit 1 for update skip locked)
  returning * into t;
  if t.id is null then return null; end if;
  return jsonb_build_object('id', t.id, 'nomor', t.huruf || '-' || t.urut, 'mm', t.mm, 'tinggi', t.tinggi, 'lembar', t.sisa,
    'bit', replace(encode(t.bit, 'base64'), E'\n', ''));
end $$;

create or replace function public.booth_antre_tandai(p_alat text, p_id uuid, p_hasil text, p_lembar int default null) returns text
language plpgsql security definer set search_path = public as $$
declare t booth_antre;
begin
  if not kk_is_staff() then raise exception 'Khusus staf'; end if;
  select * into t from booth_antre where id = p_id for update;
  if t.id is null or not pos__cabang_boleh(auth.uid(), t.cabang_id) then raise exception 'Tugas cetak tidak ada'; end if;
  if p_hasil = 'selesai' then
    if t.status in ('diambil', 'cek') then update booth_antre set status = 'selesai', selesai_pada = now() where id = p_id; end if;
  elsif p_hasil = 'cek' then
    if t.status = 'diambil' and t.alat = p_alat then update booth_antre set status = 'cek' where id = p_id; end if;
  elsif p_hasil = 'batal' then
    if t.status in ('menunggu', 'cek') then update booth_antre set status = 'batal', selesai_pada = now() where id = p_id; end if;
  elsif p_hasil = 'ulang' then
    if t.status in ('cek', 'selesai', 'batal') then
      if t.bit is null then raise exception 'Gambarnya sudah dihapus. Cetak ulang lewat Kasir, tab Booth'; end if;
      if coalesce(p_lembar, t.lembar) not between 1 and t.lembar then raise exception 'Jumlah lembar tidak sah'; end if;
      update booth_antre set status = 'menunggu', sisa = coalesce(p_lembar, lembar), ulang = ulang + 1, selesai_pada = null where id = p_id;
      perform pos__audit('booth_antre', p_id::text, 'cetak ulang', jsonb_build_object('status', t.status),
        jsonb_build_object('nomor', t.huruf || '-' || t.urut, 'lembar', coalesce(p_lembar, t.lembar)));
    end if;
  else raise exception 'Hasil tidak dikenal'; end if;
  return (select status from booth_antre where id = p_id);
end $$;

revoke all on function public.booth__antre_cabang(int) from public, anon, authenticated;
revoke all on function public.booth_antre_kirim(text, uuid, uuid, int, int, text), public.booth_antre_status(text, uuid), public.booth_antre_meja(text, int, int, boolean),
  public.booth_antre_ambil(text, int, int), public.booth_antre_tandai(text, uuid, text, int) from public, anon;
grant execute on function public.booth_antre_kirim(text, uuid, uuid, int, int, text), public.booth_antre_status(text, uuid), public.booth_antre_meja(text, int, int, boolean),
  public.booth_antre_ambil(text, int, int), public.booth_antre_tandai(text, uuid, text, int) to authenticated;
commit;
