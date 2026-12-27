"""Database live dibuat dari setup.sql versi lama: setup.sql terbaru harus bisa dijalankan di atasnya (berisi data)."""
import pathlib
import uuid

from db import AKAR, Db

LAMA = pathlib.Path(__file__).parent / "kasir_lama.sql"  # kasir/setup.sql sebelum 0a6407f (versi live per 30 Nov)


def test_upgrade_dari_versi_lama(cluster):
    nama = "upgrade_" + uuid.uuid4().hex[:8]
    Db._buat(nama)
    for f in (AKAR / "_uji" / "supabase_tiruan.sql", AKAR / "kolam" / "setup.sql", LAMA):
        Db._psql(nama, f.read_text())
    Db._psql(nama, """
      with t as (insert into pos_items(name, category, sort) values ('Teh Tarik', 'Minuman', 1) returning id)
      insert into pos_variants(item_id, name, price) select id, '14 oz', 15000 from t;
      insert into pos_ingredients(name, unit) values ('Susu', 'ml');""")
    # SQL Editor Supabase menjalankan semuanya dalam satu transaksi
    for f in (AKAR / "kolam" / "setup.sql", AKAR / "kasir" / "setup.sql", AKAR / "kasir" / "setup.sql"):
        Db._psql(nama, "begin;\n" + f.read_text() + "\ncommit;\n")
    assert Db(nama).sql("select count(*) from pos_settings") == [("1",)]
    # takaran lama pindah ke tabel tertutup, sekali saja
    assert Db(nama).sql("select count(*), sum(qty) from pos_resep_dasar") == [("8", "205")]
    for peran in ("anon", "authenticated"):
        assert Db(nama).sql(f"select has_table_privilege('{peran}', 'public.pos_resep_dasar', 'select')") == [("f",)]
