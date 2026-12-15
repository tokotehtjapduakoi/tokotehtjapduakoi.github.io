-- Keuangan pemilik · gelombang (e) + saran 69 · 16 Des 2026 · batalkan: kolam/batal-keuangan-e.sql
-- Titip catat lewat Claude (16) dengan bukti (24), pinjam antar kantong usaha↔pribadi (34, sisi usaha saja),
-- ringkasan angka usaha untuk Claude (69). Buku pribadi (30–33) tetap di Dompet Keluarga: tidak disentuh di sini.
-- Butuh kolam/keuangan.sql, keuangan-c.sql, keuangan-d.sql.
-- PRIVASI: fungsi pemilik = keu__pemilik (pemilik + 2 langkah). Fungsi Claude (keu_draf_tambah, keu_ringkas_claude) HANYA
-- service_role / postgres (PUSAT lewat Supabase MCP): dicabut dari anon & authenticated, jadi tidak bisa dipanggil dari HP siapa pun.

-- ---------- Draf dari Claude: belum mengubah buku sampai pemilik setuju ----------
create table if not exists public.keu_draf(
  id bigserial primary key,
  jenis text not null check (jenis in ('setor','belanja_usaha','belanja_kecil','balik_laci','ambil_pribadi',
                                       'biaya','cadangan_sisih','cadangan_pakai','pinjam_ke_pribadi','pinjam_ke_usaha')),
  jumlah bigint not null check (jumlah > 0 and jumlah <= 1000000000),
  pos text check (pos in ('sewa','listrik_air','internet','gaji','promo','lain')),   -- wajib untuk jenis 'biaya'
  ket text not null default '' check (length(ket) <= 200),
  tanggal date not null,
  bukti text,                                                     -- path foto di bucket 'bukti' (mutasi, nota)
  sumber text not null default 'claude' check (length(sumber) <= 60),
  status text not null default 'menunggu' check (status in ('menunggu','setuju','tolak')),
  at timestamptz not null default now(),
  putus_at timestamptz,
  constraint keu_draf_pos check (jenis <> 'biaya' or pos is not null)
);
create index if not exists keu_draf_menunggu on public.keu_draf(status) where status = 'menunggu';

-- ---------- Pinjam antar kantong (sisi usaha): usaha meminjami pribadi / pribadi menalangi usaha ----------
create table if not exists public.keu_pinjam(
  id bigserial primary key,
  arah text not null check (arah in ('ke_pribadi','ke_usaha')),
  jumlah bigint not null check (jumlah > 0 and jumlah <= 1000000000),
  ket text not null default '',
  tanggal date not null default (now() at time zone 'Asia/Makassar')::date,
  selesai text check (selesai in ('kembali','jadi_bagian_pemilik','jadi_modal')),
  selesai_at timestamptz,
  at timestamptz not null default now()
);

alter table public.keu_draf enable row level security;
alter table public.keu_pinjam enable row level security;
revoke all on public.keu_draf, public.keu_pinjam from public, anon, authenticated;
revoke all on sequence public.keu_draf_id_seq, public.keu_pinjam_id_seq from public, anon, authenticated;

-- ---------- Jalur Claude (service_role saja) ----------
-- Contoh dari PUSAT: select keu_draf_tambah('belanja_kecil', 120000, null, 'es batu (titip pemilik)', current_date, null, 'pusat');
create or replace function public.keu_draf_tambah(p_jenis text, p_jumlah bigint, p_pos text default null, p_ket text default '',
  p_tanggal date default null, p_bukti text default null, p_sumber text default 'claude') returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint; v_tgl date := coalesce(p_tanggal, (now() at time zone 'Asia/Makassar')::date);
begin
  if v_tgl > (now() at time zone 'Asia/Makassar')::date then raise exception 'Tanggal tidak boleh di masa depan'; end if;
  if p_bukti is not null and not exists (select 1 from storage.objects o where o.bucket_id = 'bukti' and o.name = p_bukti)
    then raise exception 'Foto bukti tidak ada di bucket bukti'; end if;
  insert into keu_draf(jenis, jumlah, pos, ket, tanggal, bukti, sumber)
    values (p_jenis, p_jumlah, p_pos, left(trim(coalesce(p_ket, '')), 200), v_tgl, p_bukti, left(coalesce(p_sumber, 'claude'), 60))
    returning id into v_id;
  return v_id;
exception when check_violation then raise exception 'Isi draf tidak sah (jenis, jumlah, atau pos biaya)';
end $$;

-- Ringkasan angka usaha untuk menjawab pertanyaan pemilik dalam bahasa biasa (saran 69). Tanpa data pribadi, tanpa gaji per orang.
create or replace function public.keu_ringkas_claude(p_dari date default null, p_sampai date default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_sampai date := coalesce(p_sampai, (now() at time zone 'Asia/Makassar')::date);
  v_dari date := coalesce(p_dari, date_trunc('month', coalesce(p_sampai, (now() at time zone 'Asia/Makassar')::date))::date);
  v_from timestamptz; v_to timestamptz; v_jual jsonb; v_hpp bigint; v_promo jsonb;
begin
  if v_sampai < v_dari or v_sampai - v_dari > 366 then raise exception 'Rentang 1 sampai 366 hari'; end if;
  v_from := v_dari::timestamp at time zone 'Asia/Makassar'; v_to := (v_sampai + 1)::timestamp at time zone 'Asia/Makassar';
  v_jual := pos__sales(v_from, v_to);
  select coalesce(round(sum(l.qty * pos__hpp_variant(l.variant_id))), 0) into v_hpp from pos_nota_lines l join pos_notas n on n.id = l.nota_id
   where n.status = 'lunas' and n.client_at >= v_from and n.client_at < v_to;
  v_promo := pos__promo(v_from, v_to);
  return jsonb_build_object('dari', v_dari, 'sampai', v_sampai,
    'omzet', (v_jual->>'omzet')::bigint, 'nota', (v_jual->>'notas')::int, 'rata_nota', (v_jual->>'avg')::bigint,
    'per_metode', v_jual->'by_method', 'menu_terlaris', v_jual->'top_items',
    'bahan_hpp', v_hpp, 'untung_kotor', (v_jual->>'omzet')::bigint - v_hpp, 'promo', (v_promo->>'total')::bigint,
    'biaya_bulanan', coalesce((select jsonb_object_agg(pos, t) from (select pos, sum(jumlah)::bigint t from keu_biaya
                                where bulan between date_trunc('month', v_dari)::date and v_sampai group by pos) b), '{}'::jsonb),
    'kas_di_tangan', keu__kas_saldo(),
    'cadangan', coalesce((select sum(case jenis when 'sisih' then jumlah else -jumlah end) from keu_cadangan), 0),
    'tagihan_belum_dibayar', coalesce((select jsonb_agg(jsonb_build_object('nama', r.nama, 'jumlah', r.jumlah, 'tgl', r.hari)) from keu_rutin r
        where r.aktif and not exists (select 1 from keu_rutin_bayar b where b.rutin_id = r.id
                                       and b.bulan = date_trunc('month', now() at time zone 'Asia/Makassar')::date)), '[]'::jsonb),
    'draf_menunggu', (select count(*) from keu_draf where status = 'menunggu'),
    'catatan', 'Gaji kru hanya terlihat di aplikasi (Admin → Keuangan). Angka pribadi ada di Dompet Keluarga, bukan di sini.');
end $$;

revoke execute on function public.keu_draf_tambah(text, bigint, text, text, date, text, text), public.keu_ringkas_claude(date, date)
  from public, anon, authenticated;
grant execute on function public.keu_draf_tambah(text, bigint, text, text, date, text, text), public.keu_ringkas_claude(date, date)
  to service_role;

-- ---------- Pemilik: lihat & putuskan draf ----------
create or replace function public.keu_draf_daftar() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform keu__pemilik();
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'jenis', jenis, 'jumlah', jumlah, 'pos', pos, 'ket', ket,
            'tanggal', tanggal, 'bukti', bukti, 'sumber', sumber) order by at) from keu_draf where status = 'menunggu'), '[]'::jsonb);
end $$;

create or replace function public.keu_draf_putus(p_id bigint, p_setuju boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d keu_draf;
begin
  perform keu__pemilik();
  select * into d from keu_draf where id = p_id for update;
  if not found then raise exception 'Draf tidak ada'; end if;
  if d.status <> 'menunggu' then raise exception 'Draf sudah diputuskan'; end if;
  if p_setuju then
    perform keu__terbuka(d.tanggal);
    if d.jenis in ('setor','belanja_usaha','belanja_kecil','balik_laci','ambil_pribadi') then
      insert into keu_kas(jenis, jumlah, ket, bukti, tanggal) values (d.jenis, d.jumlah, d.ket, d.bukti, d.tanggal);
    elsif d.jenis = 'biaya' then
      insert into keu_biaya(bulan, pos, jumlah, ket) values (date_trunc('month', d.tanggal)::date, d.pos, d.jumlah, d.ket);
    elsif d.jenis in ('cadangan_sisih','cadangan_pakai') then
      perform keu_cadangan_catat(replace(d.jenis, 'cadangan_', ''), d.jumlah, d.ket);   -- cek saldo cadangan cukup
    else
      insert into keu_pinjam(arah, jumlah, ket, tanggal) values (replace(d.jenis, 'pinjam_', ''), d.jumlah, d.ket, d.tanggal);
    end if;
  end if;
  update keu_draf set status = case when p_setuju then 'setuju' else 'tolak' end, putus_at = now() where id = p_id;
  perform pos__audit('keu_draf', p_id::text, case when p_setuju then 'setuju' else 'tolak' end, to_jsonb(d), null);
  return keu_draf_daftar();
end $$;

-- ---------- Pemilik: pinjam antar kantong ----------
create or replace function public.keu_pinjam_daftar() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform keu__pemilik();
  return jsonb_build_object(
    'terbuka', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'arah', arah, 'jumlah', jumlah, 'ket', ket, 'tanggal', tanggal) order by at)
                           from keu_pinjam where selesai is null), '[]'::jsonb),
    'usaha_ke_pribadi', coalesce((select sum(jumlah) from keu_pinjam where selesai is null and arah = 'ke_pribadi'), 0),
    'pribadi_ke_usaha', coalesce((select sum(jumlah) from keu_pinjam where selesai is null and arah = 'ke_usaha'), 0));
end $$;

create or replace function public.keu_pinjam_catat(p_arah text, p_jumlah bigint, p_ket text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform keu__pemilik();
  if p_arah not in ('ke_pribadi','ke_usaha') then raise exception 'Arah pinjam tidak dikenal'; end if;
  if p_jumlah is null or p_jumlah <= 0 or p_jumlah > 1000000000 then raise exception 'Jumlah tidak wajar'; end if;
  insert into keu_pinjam(arah, jumlah, ket) values (p_arah, p_jumlah, left(trim(coalesce(p_ket, '')), 120));
  return keu_pinjam_daftar();
end $$;

-- Selesai: dikembalikan, atau diakui (usaha→pribadi jadi bagian pemilik; pribadi→usaha jadi tambahan modal).
create or replace function public.keu_pinjam_selesai(p_id bigint, p_cara text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v keu_pinjam;
begin
  perform keu__pemilik();
  select * into v from keu_pinjam where id = p_id for update;
  if not found or v.selesai is not null then raise exception 'Pinjaman tidak ada atau sudah selesai'; end if;
  if p_cara not in ('kembali','diakui') then raise exception 'Cara tidak dikenal'; end if;
  update keu_pinjam set selesai = case when p_cara = 'kembali' then 'kembali' when v.arah = 'ke_pribadi' then 'jadi_bagian_pemilik' else 'jadi_modal' end,
    selesai_at = now() where id = p_id;
  return keu_pinjam_daftar();
end $$;

revoke execute on function public.keu_draf_daftar(), public.keu_draf_putus(bigint, boolean), public.keu_pinjam_daftar(),
  public.keu_pinjam_catat(text, bigint, text), public.keu_pinjam_selesai(bigint, text) from public, anon;
grant execute on function public.keu_draf_daftar(), public.keu_draf_putus(bigint, boolean), public.keu_pinjam_daftar(),
  public.keu_pinjam_catat(text, bigint, text), public.keu_pinjam_selesai(bigint, text) to authenticated;
