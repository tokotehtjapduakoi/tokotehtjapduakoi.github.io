"""Backup: semua tabel public sebagai JSON, hanya pemilik (aal2) atau kunci service; tercatat untuk pengingat."""
import json

import pytest

from db import SqlError
from pulihkan import sql_pulih
from test_pos_checkout import Toko

LAYANAN = {"role": "service_role"}


@pytest.fixture
def toko(db):
    return Toko(db)


def test_backup_isi_dan_tercatat(db, toko):
    toko.checkout(toko.payload())
    lap = json.loads(db.sql("select pos_report()", sebagai=toko.pemilik)[0][0])
    assert lap["last_backup_at"] is None
    b = json.loads(db.sql("select pos_backup()", sebagai=toko.pemilik)[0][0])
    assert {"pos_notas", "pos_nota_lines", "pos_shifts", "kk_receipts", "kk_staff"} <= set(b["tables"])
    assert len(b["tables"]["pos_notas"]) == 1 and b["rows"] > 0
    lap = json.loads(db.sql("select pos_report()", sebagai=toko.pemilik)[0][0])
    assert lap["last_backup_at"] is not None
    # kunci service (GitHub Actions) juga boleh
    assert json.loads(db.sql("select pos_backup()", sebagai=LAYANAN)[0][0])["rows"] > 0


def test_backup_hanya_pemilik(db, toko):
    for siapa in (toko.kasir, {**toko.pemilik, "aal": "aal1"}):
        with pytest.raises(SqlError, match="Khusus pemilik"):
            db.sql("select pos_backup()", sebagai=siapa)


def test_backup_semua_tabel_dan_bisa_dibaca_balik(db, toko):
    """Tabel baru apa pun ikut tersimpan, dan isi cadangannya bisa dibentuk lagi menjadi baris tabel yang sama."""
    toko.checkout(toko.payload())
    db.sql("insert into keu_settings default values on conflict do nothing")
    tabel = json.loads(db.sql("select pos_backup()", sebagai=toko.pemilik)[0][0])["tables"]
    ada = {b[0] for b in db.sql("select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'")}
    assert set(tabel) == ada
    assert {"keu_settings", "booth_sessions", "cb_barang", "mj_settings"} <= ada
    for t in ("keu_settings", "pos_notas", "pos_nota_lines", "pos_items", "cb_barang", "kk_staff"):
        isi = json.dumps(tabel[t]).replace("$bk$", "")
        beda = db.sql(f"""select count(*) from (select to_jsonb(a) from public.{t} a except
            select to_jsonb(b) from jsonb_populate_recordset(null::public.{t}, $bk${isi}$bk$::jsonb) b) x""")[0][0]
        assert tabel[t] and int(beda) == 0, t


def test_cadangan_bisa_dipulihkan(db, toko):
    """Latihan pulih: data -> cadangan -> database dikosongkan -> dipulihkan -> isinya sama persis dan kasir bisa jualan lagi."""
    toko.checkout(toko.payload())
    asal = json.loads(db.sql("select pos_backup()", sebagai=toko.pemilik)[0][0])
    with pytest.raises(SqlError, match="tidak kosong"):
        db.sql(sql_pulih(asal))
    db.sql("do $$ declare d text; begin select string_agg(format('public.%I', relname), ', ') into d from pg_class"
           " where relnamespace = 'public'::regnamespace and relkind = 'r'; execute 'truncate ' || d || ' cascade'; end $$")
    db.sql(sql_pulih(asal))
    hasil = json.loads(db.sql("select pos_backup()", sebagai=toko.pemilik)[0][0])
    urut = lambda baris: sorted(json.dumps(b, sort_keys=True) for b in baris)
    assert [t for t in asal["tables"] if urut(asal["tables"][t]) != urut(hasil["tables"].get(t, []))] == []
    toko.checkout(toko.payload(code="ABCDE23457"))
    assert db.sql("select count(*) from pos_notas")[0][0] in (2, "2")
