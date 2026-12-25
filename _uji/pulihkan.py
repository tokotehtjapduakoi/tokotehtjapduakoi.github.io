"""Memulihkan cadangan Koi (JSON dari pos_backup) ke database KOSONG untuk latihan. Menolak kalau database tujuan sudah punya nota.
Pakai: python _uji/pulihkan.py koi.json > pulih.sql, lalu jalankan pulih.sql di Postgres lokal yang sudah berisi semua berkas SQL (urutan di _uji/db.py).
Akun login (auth.users) dan foto tidak ada di cadangan, jadi keduanya tidak ikut pulih."""
import json
import sys


def sql_pulih(cadangan):
    isi = json.dumps(cadangan["tables"])
    assert "$cadangan$" not in isi
    return """do $pulih$
declare v jsonb := $cadangan$""" + isi + """$cadangan$::jsonb; t text; k text; s record;
begin
  if exists (select 1 from public.pos_notas) then raise exception 'Database tujuan tidak kosong. Pemulihan dibatalkan.'; end if;
  perform set_config('session_replication_role', 'replica', true);  -- pemicu dan kunci asing tidak jalan selama mengisi
  for t in select jsonb_object_keys(v) loop
    if to_regclass(format('public.%I', t)) is null then raise exception 'Tabel % tidak ada di database tujuan', t; end if;
    select string_agg(quote_ident(attname), ', ' order by attnum) into k from pg_attribute
      where attrelid = format('public.%I', t)::regclass and attnum > 0 and not attisdropped and attgenerated = '';
    execute format('delete from public.%I', t);
    execute format('insert into public.%1$I (%2$s) overriding system value select %2$s from jsonb_populate_recordset(null::public.%1$I, $1)', t, k) using v->t;
    for s in select attname, pg_get_serial_sequence(format('public.%I', t), attname) as urut from pg_attribute
        where attrelid = format('public.%I', t)::regclass and attnum > 0 and not attisdropped loop
      if s.urut is not null then
        execute format('select setval(%L, coalesce(max(%I), 0) + 1, false) from public.%I', s.urut, s.attname, t);
      end if;
    end loop;
  end loop;
end $pulih$;"""


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    print(sql_pulih(json.load(open(sys.argv[1], encoding="utf-8"))))
