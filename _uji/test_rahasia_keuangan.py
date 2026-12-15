"""16 Des 2026: karyawan tidak boleh melihat keuangan pemilik. Kasir hanya membaca nota (dan totalnya) yang dia buat sendiri."""


def test_kasir_hanya_lihat_nota_sendiri(db):
    p = db.user("pemilik@x.id", peran="pemilik")
    a = db.user("a@x.id", peran="kasir")
    b = db.user("b@x.id", peran="kasir")
    db.sql(f"insert into kk_receipts(nota, total, created_by) values ('N-A', 10000, '{a['sub']}'), ('N-B', 20000, '{b['sub']}')")
    assert [r[0] for r in db.sql("select nota from kk_receipts order by 1", sebagai=a)] == ["N-A"]
    assert db.sql("select coalesce(sum(total), 0) from kk_receipts", sebagai=b)[0][0] == "20000"
    assert len(db.sql("select nota from kk_receipts", sebagai=p)) == 2
