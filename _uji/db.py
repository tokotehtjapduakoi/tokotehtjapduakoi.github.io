"""Harness uji: database Postgres sementara yang meniru Supabase (lihat README.md)."""
import json
import os
import pathlib
import shutil
import signal
import subprocess
import sys
import tempfile
import uuid

PG_BIN = "/usr/lib/postgresql/16/bin"
PORT = 54329
FS, RS, NUL = "\x1f", "\x1e", "\x1b<NULL>\x1b"  # pemisah kolom, pemisah baris, penanda NULL
AKAR = pathlib.Path(__file__).resolve().parent.parent


def _postgres(perintah: str):
    return subprocess.run(["su", "postgres", "-c", perintah], capture_output=True, text=True)


def mulai_cluster() -> str:
    """Cluster Postgres sementara (initdb sebagai user postgres, hanya soket Unix). Kembalikan direktorinya."""
    dir_ = tempfile.mkdtemp(prefix="kasir-uji-")
    os.chmod(dir_, 0o755)
    shutil.chown(dir_, user="postgres")
    data = os.path.join(dir_, "data")
    r = _postgres(f"{PG_BIN}/initdb -D {data} -U postgres -A trust")
    if r.returncode != 0:
        raise RuntimeError(r.stderr)
    r = _postgres(f"{PG_BIN}/pg_ctl -D {data} -w -o '-p {PORT} -k {dir_} -c listen_addresses=' "
                  f"-l {dir_}/log start")
    if r.returncode != 0:
        raise RuntimeError(r.stdout + r.stderr)
    return dir_


def henti_cluster(dir_: str):
    _postgres(f"{PG_BIN}/pg_ctl -D {os.path.join(dir_, 'data')} -m immediate stop")
    shutil.rmtree(dir_, ignore_errors=True)


class SqlError(Exception):
    """Eksepsi SQL; str(e) berisi teks pesan Postgres."""


def aal2(klaim: dict) -> dict:
    return {**klaim, "aal": "aal2"}


class Db:
    cluster = None  # direktori cluster sementara; diisi fixture `cluster`
    _templat = None

    def __init__(self, nama: str):
        self.nama = nama

    # ---- psql ----
    @classmethod
    def _psql(cls, nama_db: str, stdin: str):
        r = subprocess.run(
            [f"{PG_BIN}/psql", "-X", "-q", "-v", "ON_ERROR_STOP=1", "-At", "-F", FS, "-R", RS,
             "-P", f"null={NUL}",
             "-h", cls.cluster, "-p", str(PORT), "-U", "postgres", "-d", nama_db, "-f", "-"],
            input=stdin, capture_output=True, text=True)
        if r.returncode != 0:
            pesan = r.stderr.strip()
            for baris in pesan.splitlines():
                if "ERROR:" in baris:
                    pesan = baris.split("ERROR:", 1)[1].strip()
                    break
            raise SqlError(pesan)
        return r.stdout

    @classmethod
    def _buat(cls, nama: str, templat: str | None = None):
        sql = f'create database "{nama}"' + (f' template "{templat}"' if templat else "")
        cls._psql("postgres", sql + ";")

    @classmethod
    def _templat_siap(cls) -> str:
        """Database templat berisi tiruan + kolam (+ kasir bila ada); dibuat sekali per cluster."""
        if cls._templat is None:
            nama = "templat_" + uuid.uuid4().hex[:8]
            cls._buat(nama)
            for f in (AKAR / "_uji" / "supabase_tiruan.sql", AKAR / "kolam" / "setup.sql",
                      AKAR / "kasir" / "setup.sql", AKAR / "_uji" / "bahan_contoh.sql", AKAR / "booth" / "setup.sql", AKAR / "mahjong" / "setup.sql",
                      AKAR / "kasir" / "cek-barang" / "setup.sql", AKAR / "kasir" / "cek-barang" / "setup-2.sql", AKAR / "kasir" / "stok-gelombang-a.sql", AKAR / "kasir" / "stok-gelombang-a2.sql", AKAR / "kasir" / "stok-gelombang-b.sql", AKAR / "kasir" / "stok-gelombang-c.sql", AKAR / "kasir" / "stok-gelombang-e.sql", AKAR / "kasir" / "stok-gelombang-d.sql", AKAR / "kasir" / "stok-gelombang-f.sql", AKAR / "kasir" / "stok-gelombang-g.sql", AKAR / "kasir" / "cabang-c1.sql",
                      AKAR / "kolam" / "sambutan.sql", AKAR / "kolam" / "ultah.sql", AKAR / "kolam" / "cap.sql", AKAR / "kolam" / "cap-putaran1.sql",
                      AKAR / "kolam" / "hub-admin.sql", AKAR / "kolam" / "jabatan.sql", AKAR / "kolam" / "keuangan.sql", AKAR / "kolam" / "keuangan-c.sql", AKAR / "kolam" / "keuangan-d.sql", AKAR / "kolam" / "keuangan-e.sql", AKAR / "kolam" / "keuangan-f.sql", AKAR / "kolam" / "keuangan-g.sql", AKAR / "kolam" / "keuangan-h.sql", AKAR / "_uji" / "kenari_tiruan.sql", AKAR / "kolam" / "pantauan-pemilik.sql", AKAR / "kolam" / "sumber.sql",
                      AKAR / "kolam" / "gacha-per10rb.sql", AKAR / "kolam" / "pelanggan.sql", AKAR / "kolam" / "kabar.sql", AKAR / "kolam" / "promo.sql", AKAR / "kolam" / "nota-hidup.sql", AKAR / "kolam" / "saran-bareng.sql", AKAR / "kasir" / "cabang-c2.sql", AKAR / "kolam" / "cari-member.sql", AKAR / "kasir" / "perpanjang-shift.sql", AKAR / "kolam" / "tiket-main.sql", AKAR / "kolam" / "admin-google.sql", AKAR / "kolam" / "perk.sql", AKAR / "kolam" / "todo.sql", AKAR / "kasir" / "antrean-tv.sql", AKAR / "kasir" / "antrean-online.sql", AKAR / "kasir" / "pesan-online-jam.sql", AKAR / "kasir" / "laci-rahasia.sql", AKAR / "kasir" / "setoran-laci.sql", AKAR / "kolam" / "kontrol-uang.sql", AKAR / "kolam" / "sakelar-semua.sql", AKAR / "kasir" / "menu-mandiri.sql", AKAR / "isi" / "setup.sql", AKAR / "isi" / "game-tutup.sql", AKAR / "kasir" / "nota-isi.sql", AKAR / "kasir" / "uang-kembali.sql", AKAR / "kasir" / "panduan.sql", AKAR / "kasir" / "nota-lama.sql", AKAR / "kasir" / "masuk-acc.sql", AKAR / "kasir" / "nota-member.sql", AKAR / "kolam" / "ajak-hadiah.sql"):
                if f.exists():
                    cls._psql(nama, f.read_text())
            # ganti hari jam 06.00 dimatikan di uji lain (hasil tergantung jam CI jalan); diuji di test_pos_perpanjang.py
            cls._psql(nama, "create or replace function public.pos__jam_ganti() returns interval language sql immutable as "
                            "$$ select interval '0 hours' $$;")
            # pesanan online mengikuti shift: dimatikan di uji lain, diuji di test_pos_pesan_online_jam.py
            cls._psql(nama, "create or replace function public.pos__shift_jalan() returns boolean language sql stable as "
                            "$$ select true $$;")
            # tutup shift otomatis dimatikan di uji (shift uji sengaja dibuka berhari-hari lalu); diuji tersendiri
            cls._psql(nama, "do $$ begin if to_regclass('public.pos_settings') is not null then "
                            "update public.pos_settings set auto_close_hour = null; end if; end $$;")
            # Paket Sambutan & perk mingguan dimatikan di uji (hasil tergantung tanggal/hari); diuji tersendiri
            cls._psql(nama, "do $$ begin if to_regclass('public.kk_perk_daftar') is not null then "
                            "update public.kk_program set value = 0 where key = 'sambutan_sampai'; "
                            "update public.kk_perk_daftar set aktif = false; end if; "
                            "update public.kk_program set value = 0 where key = 'ultah_voucher'; end $$;")
            # Kartu Tjap putaran pertama dimatikan di uji lain (menambah voucher); diuji di test_kolam_cap_putaran1.py
            cls._psql(nama, "update public.kk_program set value = 0 where key = 'cap1_aktif';")
            # Ajak Teman versi kartu pertama (teman baru tanpa es teh, pengajak Struk Kenangan) dimatikan di uji lama:
            # test_kolam_teman.py memakai aturan lama (keduanya es teh); aturan baru diuji di test_kolam_cap_putaran1.py
            cls._psql(nama, "do $$ begin if exists (select 1 from information_schema.columns where table_name = 'kk_settings' "
                            "and column_name = 'ajak_hadiah_teman') then update public.kk_settings set ajak_hadiah_teman = 'Es teh gratis', "
                            "ajak_hadiah_pengajak = 'Es teh gratis' where id = 1; end if; end $$;")
            # Gacha per Rp10.000: uji lain memakai aturan lama (20rb=1 ... 100rb=5, 3%/17%, jaminan 10/40);
            # aturan baru diuji di test_kolam_gacha_per10rb.py
            cls._psql(nama, "do $$ begin if to_regprocedure('public.kk__susun_tiers()') is not null then "
                            "delete from public.kk_tiers; insert into public.kk_tiers values "
                            "(20000,1),(45000,2),(60000,3),(80000,4),(100000,5); "
                            "update public.kk_program set value = case key when 'gacha_ur_permil' then 30 "
                            "when 'gacha_sr_permil' then 170 when 'gacha_pity_sr' then 10 else 40 end "
                            "where key in ('gacha_ur_permil','gacha_sr_permil','gacha_pity_sr','gacha_pity_ur'); end if; end $$;")
            # persetujuan masuk karyawan dimatikan di uji lain (tidak memakai sesi); diuji di test_kasir_masuk.mjs
            cls._psql(nama, "update public.pos_masuk_setelan set nyala = false;")
            cls._templat = nama
        return cls._templat

    @classmethod
    def baru(cls) -> "Db":
        assert cls.cluster, "cluster belum jalan (pakai fixture `cluster`)"
        nama = "uji_" + uuid.uuid4().hex[:10]
        cls._buat(nama, cls._templat_siap())
        return cls(nama)

    # ---- API uji ----
    def sql(self, q: str, *, sebagai: dict | None = None) -> list[tuple]:
        """Batasan: hasil satu baris satu kolom berisi string kosong terbaca sebagai [] (psql tak membedakan)."""
        awal = ""
        if sebagai is not None:
            peran = sebagai.get("role", "authenticated")
            if peran not in ("anon", "authenticated", "service_role"):
                raise ValueError(f"role tidak didukung: {peran!r}")
            awal = (f"set role {peran};\n"
                    f"do $kk$ begin perform set_config('request.jwt.claims', "
                    f"$j${json.dumps(sebagai)}$j$, false); end $kk$;\n")
        out = self._psql(self.nama, awal + q)
        out = out.removesuffix("\n")  # psql menambah satu newline di akhir
        if not out:
            return []
        if out.endswith(RS):
            out = out[:-len(RS)]
        return [tuple(None if k == NUL else k for k in b.split(FS)) for b in out.split(RS)]

    def user(self, email: str, *, peran: str | None = None, phone: str | None = None,
             sandi: str | None = None) -> dict:
        meta = json.dumps({"phone": phone} if phone else {})
        hash_ = f"extensions.crypt($s${sandi}$s$, extensions.gen_salt('bf'))" if sandi else "null"
        (baris,) = self.sql(
            f"insert into auth.users(email, raw_user_meta_data, encrypted_password) "
            f"values ($e${email}$e$, $m${meta}$m$::jsonb, {hash_}) returning id")
        uid = baris[0]
        if peran:
            self.sql(f"insert into kk_staff(user_id, role, name) values ('{uid}', $p${peran}$p$, $n${email}$n$)")
        return {"sub": uid, "role": "authenticated", "aal": "aal1", "email": email}

    def member(self, phone: str) -> dict:
        return self.user(f"{phone}@member.tjapduakoi.id", phone=phone)


# ---- CLI untuk uji e2e (_uji/e2e/bantu.mjs) ----
def isi_contoh(db: Db):
    """Data contoh e2e: pemilik, dua kasir, satu akun bukan staf, menu, metode bayar bawaan (dari setup)."""
    for email, peran, nama in (("pemilik@uji.id", "pemilik", "Pemilik"), ("ocha@uji.id", "kasir", "Ocha"),
                               ("budi@uji.id", "kasir", "Budi"), ("tamu@uji.id", None, None)):
        u = db.user(email, sandi="rahasia1")
        if peran:
            db.sql(f"insert into kk_staff(user_id, role, name) values ('{u['sub']}', '{peran}', '{nama}')")
    db.sql("""
      with t as (insert into pos_items(name, category, sort) values ('Teh Tarik', 'Minuman', 1) returning id)
      insert into pos_variants(item_id, name, price) select id, v.n, v.p from t, (values ('14 oz', 15000), ('22 oz', 22000)) v(n, p);
      with m as (insert into pos_items(name, category, sort) values ('Milo Tarik', 'Minuman', 2) returning id)
      insert into pos_variants(item_id, name, price) select id, '14 oz', 18000 from m;
      insert into pos_price_history(variant_id, price) select id, price from pos_variants;""")


def _buat():
    """Cluster + database baru berisi tiruan, kolam, kasir, dan data contoh.

    Mencetak satu baris JSON {"conninfo": ...} lalu menunggu sampai stdin ditutup atau
    proses dihentikan (SIGTERM/SIGINT); saat itu cluster dihentikan dan dihapus."""
    Db.cluster = mulai_cluster()
    selesai = False

    def tutup(*_):
        nonlocal selesai
        if not selesai:
            selesai = True
            henti_cluster(Db.cluster)
        sys.exit(0)

    signal.signal(signal.SIGTERM, tutup)
    signal.signal(signal.SIGINT, tutup)
    try:
        db = Db.baru()
        # uji layar memakai ganti hari jam 06.00 seperti aslinya (layar kasir juga menghitungnya sendiri)
        db.sql("create or replace function public.pos__jam_ganti() returns interval language sql immutable as $$ select interval '6 hours' $$")
        isi_contoh(db)
        print(json.dumps({"conninfo": f"postgresql://postgres@localhost/{db.nama}?host={Db.cluster}&port={PORT}"}),
              flush=True)
        sys.stdin.read()
    finally:
        tutup()


if __name__ == "__main__":
    if sys.argv[1:] == ["--buat"]:
        _buat()
    else:
        sys.exit("pakai: python3 db.py --buat")
