"""Mahjong 4 Pemain (bagian mh_* di mahjong/setup.sql): aturan Hong Kong, room, kredit, tangan tersembunyi, waktu habis."""
import json

import pytest

from db import SqlError, aal2


def j(db, q, siapa=None):
    return json.loads(db.sql(q, sebagai=siapa)[0][0])


def pa(arr):
    return "array[" + ",".join(f"'{x}'" for x in arr) + "]::text[]"


def menang(db, tiles, melds="[]", self_=False, flowers=(), seat_wind=1, round_wind=1, min_faan=0):
    """Panggil mh__win lewat room tiruan satu kursi."""
    db.sql("delete from mh_rooms")
    if not hasattr(db, "_uji_m4"):
        db._uji_m4 = [db.member(f"62812999900{i}") for i in range(4)]
    ms = db._uji_m4
    rid = db.sql(f"insert into mh_rooms(code, host, dealer, round_wind, min_faan) values ('R-T', '{ms[0]['sub']}', 0, {round_wind}, {min_faan}) returning id")[0][0]
    for s in range(seat_wind):  # kursi 0 = bandar = Timur; kursi seat_wind-1 berangin seat_wind
        db.sql(f"insert into mh_seats(room_id, seat, member_id) values ('{rid}', {s}, '{ms[s]['sub']}')")
    seat = seat_wind - 1
    db.sql(f"insert into mh_hands(room_id, wall, draw_pos, back_pos, phase) values ('{rid}', '{{}}', 1, 10, 'buang')")
    db.sql(f"insert into mh_hand_seats(room_id, seat, melds, flowers) values ('{rid}', {seat}, '{melds}'::jsonb, {pa(flowers) if flowers else chr(39)+'{}'+chr(39)})")
    r = db.sql(f"select mh__win('{rid}', {seat}::smallint, {pa(tiles)}, {str(self_).lower()}, false)")[0][0]
    return json.loads(r) if r else None


def nama(res):
    return {n for n, _ in res["items"]}


# ---------- aturan menang & faan ----------
def test_tangan_biasa_dan_bukan_menang(db):
    biasa = ["k1", "k2", "k3", "b4", "b5", "b6", "d7", "d8", "d9", "k5", "k6", "k7", "w3", "w3"]
    r = menang(db, biasa)
    assert r and "Semua chow" in nama(r) and "Tangan tertutup" in nama(r)
    assert menang(db, biasa[:-1] + ["w4"]) is None
    assert menang(db, biasa[:13]) is None  # jumlah ubin salah


def test_semua_pung_satu_jenis_dan_naga(db):
    r = menang(db, ["b1"] * 3 + ["b5"] * 3 + ["b9"] * 3 + ["n1"] * 3 + ["b7"] * 2, self_=True)
    assert {"Semua pung", "Satu jenis campur", "Pung naga", "Menang sendiri"} <= nama(r)
    r = menang(db, ["d1", "d2", "d3", "d4", "d5", "d6", "d7", "d8", "d9", "d2", "d3", "d4", "d9", "d9"])
    assert "Satu jenis murni" in nama(r) and r["faan"] >= 7


def test_tiga_belas_yatim_dan_batas_13(db):
    t = ["k1", "k9", "b1", "b9", "d1", "d9", "w1", "w2", "w3", "w4", "n1", "n2", "n3", "n3"]
    assert menang(db, t)["faan"] == 13
    r = menang(db, ["n1"] * 3 + ["n2"] * 3 + ["n3"] * 3 + ["w1"] * 3 + ["w2"] * 2, self_=True)
    assert r["faan"] == 13 and "Tiga naga besar" in nama(r)


def test_pilih_susunan_terbaik_dan_set_terbuka(db):
    # 111 222 333 bisa tiga pung atau tiga chow: pilih yang faan-nya lebih besar
    t = ["k1"] * 3 + ["k2"] * 3 + ["k3"] * 3 + ["k7"] * 3 + ["k9"] * 2
    assert "Semua pung" in nama(menang(db, t))
    melds = json.dumps([{"t": "P", "k": "w1", "o": True}])
    r = menang(db, ["k1", "k2", "k3", "b4", "b5", "b6", "d7", "d8", "d9", "n2", "n2"], melds=melds)
    assert "Angin kursi" in nama(r) and "Angin ronde" in nama(r) and "Tangan tertutup" not in nama(r)


def test_bunga_dan_faan_minimal(db):
    t = ["k1", "k2", "k3", "b4", "b5", "b6", "d7", "d8", "d9", "k5", "k6", "k7", "w3", "w3"]
    assert "Bunga kursi" in nama(menang(db, t, flowers=["f1", "f5"]))
    assert "Tanpa bunga" in nama(menang(db, t))
    assert menang(db, ["k1", "k2", "k3", "b4", "b5", "b6", "d7", "d8", "d9", "k5", "k6", "k7", "w3", "w3"],
                  flowers=["f2"], min_faan=3) is None


# ---------- room ----------
def buka_gratis(db):
    db.sql("update mj_gates set locked = false where game = 'mahjong4'")


def room(db, n=4, tangan=4):
    ms = [db.member(f"62812000001{i}") for i in range(n)]
    v = j(db, f"select mh_room_create({tangan}, 0)", ms[0])
    for m in ms[1:]:
        j(db, f"select mh_room_join('{v['room']['code'].lower()}')", m)
    return ms, v["room"]["id"]


def state(db, rid, m):
    return j(db, f"select mh_state('{rid}', 0)", m)


def act(db, rid, m, a, t=None, versi=None):
    v = versi if versi is not None else state(db, rid, m)["room"]["version"]
    p = {"a": a} if t is None else {"a": a, "t": t}
    return j(db, f"select mh_act('{rid}', {v}, $p${json.dumps(p)}$p$::jsonb)", m)


TEMBOK = {2: 116, 3: 116, 4: 144}


def total_ubin(db, rid):
    (n,) = db.sql(f"""select (select coalesce(sum(cardinality(concealed) + cardinality(flowers) + cardinality(discards)), 0)
                                + coalesce(sum((select coalesce(sum(case when m->>'t' = 'K' then 4 else 3 end), 0)
                                                from jsonb_array_elements(melds) m)), 0) from mh_hand_seats where room_id = '{rid}')
                             + (select back_pos - draw_pos + 1 from mh_hands where room_id = '{rid}')""")[0]
    return int(n)


def test_kredit_wajib_lalu_bagi_ubin(db):
    ms, rid = room(db)
    with pytest.raises(SqlError, match="kredit"):
        db.sql(f"select mh_room_start('{rid}')", sebagai=ms[0])
    with pytest.raises(SqlError, match="tuan rumah"):
        db.sql(f"select mh_room_start('{rid}')", sebagai=ms[1])
    p = aal2(db.user("pemilik@x.id", peran="pemilik"))
    k = j(db, "select mj_code_make('mahjong4', '{}'::jsonb)", p)
    assert j(db, f"select mj_code_use('{k['code']}')", ms[0])["open"] is True
    v = j(db, f"select mh_room_start('{rid}')", ms[0])
    assert v["room"]["status"] == "main" and v["hand"]["turn"] == 0 and v["hand"]["phase"] == "buang"
    counts = {s["seat"]: s["count"] for s in v["seats"]}
    assert counts == {0: 14, 1: 13, 2: 13, 3: 13}
    assert total_ubin(db, rid) == TEMBOK[len(ms)]
    assert j(db, "select mh_me()", ms[0])["credit"]["open"] is False   # kredit terpakai
    assert all(not t.startswith("f") for t in v["mine"])


def test_tangan_lawan_tersembunyi(db):
    buka_gratis(db)
    ms, rid = room(db, n=2)
    j(db, f"select mh_room_start('{rid}')", ms[0])
    v = state(db, rid, ms[1])
    teks = json.dumps(v)
    lawan = db.sql(f"select concealed from mh_hand_seats where room_id = '{rid}' and seat = 0")[0][0]
    assert v["me"] == 1 and len(v["mine"]) == 13 and '"wall"' not in teks
    assert v["actions"] == []
    assert "mine" in v and v["seats"][0]["count"] == 14 and "concealed" not in teks
    with pytest.raises(SqlError, match="tidak ada di room"):
        state(db, rid, db.member("6281277777777"))
    assert lawan


def test_buang_klaim_pung_dan_giliran(db):
    buka_gratis(db)
    ms, rid = room(db, n=3)
    j(db, f"select mh_room_start('{rid}')", ms[0])
    # atur tangan: kursi 2 punya sepasang k5, kursi 0 membuang k5
    db.sql(f"update mh_hand_seats set concealed = array['k5','k1','k2','k3','b1','b2','b3','d1','d2','d3','w1','w1','w2','n1'] where room_id = '{rid}' and seat = 0")
    db.sql(f"update mh_hand_seats set concealed = array['b9','b9','d9','d9','k9','k9','w4','w4','n3','n3','b7','b8','d5'] where room_id = '{rid}' and seat = 1")
    db.sql(f"update mh_hand_seats set concealed = array['k5','k5','b4','b5','b6','d4','d5','d6','w3','w3','n2','n2','b2'] where room_id = '{rid}' and seat = 2")
    db.sql(f"update mh_hands set last_draw = 'n1' where room_id = '{rid}'")
    with pytest.raises(SqlError, match="Bukan giliranmu"):
        act(db, rid, ms[1], "buang", "b9")
    v = act(db, rid, ms[0], "buang", "k5")
    assert v["hand"]["phase"] == "klaim" and v["hand"]["discard"] == "k5"
    v2 = state(db, rid, ms[2])
    assert {"a": "pung"} in v2["actions"] and {"a": "lewat"} in v2["actions"]
    assert state(db, rid, ms[1])["actions"] == []          # kursi 1 tidak punya pilihan
    v = act(db, rid, ms[2], "pung")
    assert v["hand"]["turn"] == 2 and v["hand"]["phase"] == "buang"
    me2 = [s for s in v["seats"] if s["seat"] == 2][0]
    assert me2["melds"] == [{"t": "P", "k": "k5", "o": True}] and me2["count"] == 11
    assert [s for s in v["seats"] if s["seat"] == 0][0]["discards"] == []
    assert {"a": "menang"} not in v["actions"]               # sesudah pung belum boleh menang sendiri
    assert total_ubin(db, rid) == TEMBOK[len(ms)]


def test_chow_hanya_kursi_berikutnya_dan_menang_dari_buangan(db):
    buka_gratis(db)
    ms, rid = room(db, n=4)
    j(db, f"select mh_room_start('{rid}')", ms[0])
    # kursi 3 diisi SETELAH mulai (mulai membagi ubin acak): tangan acak bisa punya pung/menang k3 dan ikut ditunggu
    db.sql(f"update mh_hand_seats set concealed = array['b9','b9','d9','d9','k9','w4','w4','n3','n3','b7','d5','d6','d1'] where room_id = '{rid}' and seat = 3")
    db.sql(f"update mh_hand_seats set concealed = array['k3','k1','k1','b1','b2','b3','d1','d2','d3','w1','w1','w2','w2','n1'] where room_id = '{rid}' and seat = 0")
    db.sql(f"update mh_hand_seats set concealed = array['k4','k5','b9','b9','d9','d9','k9','w4','w4','n3','n3','b7','d5'] where room_id = '{rid}' and seat = 1")
    # kursi 2 tinggal menunggu k3 (k1 k2 + k3)
    db.sql(f"update mh_hand_seats set concealed = array['k1','k2','b4','b5','b6','d4','d5','d6','b7','b8','b9','n2','n2'] where room_id = '{rid}' and seat = 2")
    db.sql(f"update mh_hands set last_draw = 'n1' where room_id = '{rid}'")
    act(db, rid, ms[0], "buang", "k3")
    assert {"a": "chow", "t": "k3"} in state(db, rid, ms[1])["actions"]
    assert {"a": "menang"} in state(db, rid, ms[2])["actions"]
    assert not any(x["a"] == "chow" for x in state(db, rid, ms[2])["actions"])
    act(db, rid, ms[1], "chow", "k3")
    v = act(db, rid, ms[2], "menang")                         # menang mengalahkan chow
    r = v["hand"]["result"]
    assert v["hand"]["phase"] == "selesai" and r["winner"] == 2 and r["from"] == 0 and r["self"] is False
    skor = {s["seat"]: s["score"] for s in v["seats"]}
    assert skor[2] == r["points"] * 3 and skor[0] == -r["points"] * 3 and skor[1] == 0 and skor[3] == 0
    assert sum(skor.values()) == 0


def test_waktu_habis_buang_otomatis_dan_lewati_klaim(db):
    buka_gratis(db)
    ms, rid = room(db, n=2)
    j(db, f"select mh_room_start('{rid}')", ms[0])
    db.sql(f"update mh_hands set deadline = now() - interval '1 second' where room_id = '{rid}'")
    v = state(db, rid, ms[1])
    seat0 = [s for s in v["seats"] if s["seat"] == 0][0]
    assert len(seat0["discards"]) == 1 and seat0["count"] == 13
    if v["hand"]["phase"] == "klaim":
        db.sql(f"update mh_hands set deadline = now() - interval '1 second' where room_id = '{rid}'")
        v = state(db, rid, ms[0])
    assert v["hand"]["phase"] == "buang" and v["hand"]["turn"] == 1
    assert total_ubin(db, rid) == TEMBOK[len(ms)]


def test_versi_lama_tidak_mengubah_apa_pun(db):
    buka_gratis(db)
    ms, rid = room(db, n=2)
    v = j(db, f"select mh_room_start('{rid}')", ms[0])
    t = v["mine"][0]
    r = act(db, rid, ms[0], "buang", t, versi=v["room"]["version"] - 1)
    assert r.get("stale") is True and r["hand"]["phase"] == "buang"
    assert j(db, f"select mh_state('{rid}', {r['room']['version']})", ms[0])["same"] is True


def test_room_penuh_satu_room_dan_keluar(db):
    ms, rid = room(db, n=4)
    with pytest.raises(SqlError, match="penuh"):
        db.sql("select mh_room_join('" + j(db, "select mh_me()", ms[0])["room"]["code"] + "')", sebagai=db.member("6281266666666"))
    with pytest.raises(SqlError, match="room lain"):
        db.sql("select mh_room_create(4, 0)", sebagai=ms[1])
    db.sql(f"select mh_room_leave('{rid}')", sebagai=ms[1])
    assert j(db, "select mh_me()", ms[1])["room"] is None
    db.sql(f"select mh_room_leave('{rid}')", sebagai=ms[0])     # tuan rumah keluar: room batal
    assert state(db, rid, ms[2])["room"]["status"] == "batal"
    assert j(db, "select mh_me()", ms[2])["room"] is None


def test_tangan_berikutnya_dan_room_selesai(db):
    buka_gratis(db)
    ms, rid = room(db, n=2, tangan=4)
    j(db, f"select mh_room_start('{rid}')", ms[0])
    db.sql(f"update mh_hands set draw_pos = back_pos + 1 where room_id = '{rid}'")   # tembok habis
    db.sql(f"update mh_hands set deadline = now() - interval '1 second' where room_id = '{rid}'")
    v = state(db, rid, ms[0])
    if v["hand"]["phase"] == "klaim":
        db.sql(f"update mh_hands set deadline = now() - interval '1 second' where room_id = '{rid}'")
        v = state(db, rid, ms[0])
    assert v["hand"]["phase"] == "selesai" and v["hand"]["result"]["seri"] is True
    db.sql(f"update mh_rooms set hand_no = 4 where id = '{rid}'")
    db.sql(f"update mh_hands set deadline = now() - interval '1 second' where room_id = '{rid}'")
    assert state(db, rid, ms[0])["room"]["status"] == "selesai"
    assert j(db, "select mh_me()", ms[0])["room"] is None


def test_hak_akses_mh(db):
    rows = db.sql("select p.proname, has_function_privilege('anon', p.oid, 'execute'), "
                  "has_function_privilege('authenticated', p.oid, 'execute') from pg_proc p "
                  "where p.pronamespace = 'public'::regnamespace and p.proname like 'mh\\_%'")
    assert all(anon == "f" for _, anon, _a in rows), rows
    assert {n for n, _, a in rows if a == "t"} == {"mh_me", "mh_room_create", "mh_room_join", "mh_room_leave",
                                                   "mh_room_start", "mh_state", "mh_act", "mh_room_bot"}
    m = db.member("6281200000001")
    for t in ("mh_rooms", "mh_seats", "mh_hands", "mh_hand_seats", "mh_results"):
        with pytest.raises(SqlError, match="permission denied"):
            db.sql(f"select count(*) from {t}", sebagai=m)


def test_dua_tiga_pemain_aturan_sanma(db):
    buka_gratis(db)
    ms, rid = room(db, n=3)
    j(db, f"select mh_room_start('{rid}')", ms[0])
    (w,) = db.sql(f"select array_to_string(wall, ',') from mh_hands where room_id = '{rid}'")[0]
    ubin = w.split(",")
    assert len(ubin) == 116 and not any(t in ubin for t in ("k2", "k5", "k8")) and ubin.count("k1") == 4
    assert total_ubin(db, rid) == 116
    # tanpa chow: kursi berikutnya punya k... urutan bambu tapi tidak dapat pilihan chow
    db.sql(f"update mh_hand_seats set concealed = array['b3','b1','b1','d1','d2','d3','d4','d5','d6','w1','w1','w2','w2','n1'] where room_id = '{rid}' and seat = 0")
    db.sql(f"update mh_hand_seats set concealed = array['b4','b5','b9','d9','d9','k9','w4','w4','n3','n3','b7','d7','d8'] where room_id = '{rid}' and seat = 1")
    db.sql(f"update mh_hands set last_draw = 'n1' where room_id = '{rid}'")
    act(db, rid, ms[0], "buang", "b3")
    assert not any(x["a"] == "chow" for x in state(db, rid, ms[1])["actions"])
