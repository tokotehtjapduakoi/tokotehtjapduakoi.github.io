"""koi_saran_bareng (kolam/saran-bareng.sql): hanya nama, ambang 5 nota, mati bawaan, publik."""
from test_pos_shift import Laci


def isi(db, laci, n, items):
    sh = laci.buka(laci.a, 0)["id"] if not hasattr(laci, "sh") else laci.sh
    laci.sh = sh
    for _ in range(n):
        laci.jual(laci.a, sh, 30000)
        nid = db.sql(f"select id from pos_notas where no = 'T{laci.n}'")[0][0]
        for it in items:
            db.sql(f"insert into pos_nota_lines(nota_id, variant_id, item_name, variant_name, qty, price) values ('{nid}', {laci.vid}, '{it}', 'M', 1, 15000)")
        db.sql(f"update pos_notas set status = 'lunas' where id = '{nid}'")


def saran(db, items):
    arr = "array[" + ",".join(f"'{x}'" for x in items) + "]::text[]"
    return [r[0] for r in db.sql(f"select nama from koi_saran_bareng({arr})", sebagai={"role": "anon"})]


def test_mati_ambang_dan_hanya_nama(db):
    laci = Laci(db)
    isi(db, laci, 5, ["Teh Tarik", "Roti beef"])
    isi(db, laci, 4, ["Teh Tarik", "Roti ayam"])
    assert saran(db, ["Teh Tarik"]) == []          # mati bawaan
    db.sql("update kk_program set value = 1 where key = 'saran_bareng_aktif'")
    assert saran(db, ["Teh Tarik"]) == ["Roti beef"]  # Roti ayam baru 4 nota
    assert saran(db, ["Teh Tarik"] * 21) == []       # terlalu banyak isi
