"""Tombol "Kembali ke versi kemarin" (.github/kembali.py), diuji di repo git sementara."""
import importlib.util
import subprocess
from datetime import datetime, timezone
from pathlib import Path

import pytest

BERKAS = Path(__file__).resolve().parent.parent / ".github" / "kembali.py"
KINI = datetime(2026, 12, 29, 7, 0, tzinfo=timezone.utc)  # 15.00 WITA


@pytest.fixture
def k():
    spec = importlib.util.spec_from_file_location("kembali", BERKAS)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


@pytest.fixture
def repo(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    for a, b in (("NAME", "uji"), ("EMAIL", "uji@invalid")):
        monkeypatch.setenv(f"GIT_AUTHOR_{a}", b)
        monkeypatch.setenv(f"GIT_COMMITTER_{a}", b)
    git("init", "-q", "-b", "main")
    return tmp_path


def git(*a):
    return subprocess.run(["git", *a], check=True, capture_output=True, text=True).stdout.strip()


def simpan(**isi):
    for nama, teks in isi.items():
        p = Path({"html": "index.html", "qris": "menu/qris.png", "alur": ".github/workflows/kembali.yml", "baru": "baru/index.html"}[nama])
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(teks)
    git("add", "-A")
    git("commit", "-qm", "ubah")
    return git("rev-parse", "HEAD")


def lihat(commit, berkas):
    return git("show", f"{commit}:{berkas}")


def terbit(*x):
    return [(sha, datetime.fromisoformat(t + "+00:00")) for sha, t in x]


def test_kemarin_dihitung_dari_tengah_malam_wita(k, repo):
    a, b, c = simpan(html="a"), simpan(html="b"), simpan(html="c")
    # b tayang 28 Des 23.30 WITA, c tayang 29 Des 00.30 WITA (masih tanggal 28 di UTC)
    t = terbit((c, "2026-12-28T16:30:00"), (b, "2026-12-28T15:30:00"), (a, "2026-12-25T10:00:00"))
    assert k.pilih(t, "kemarin", KINI) == b
    assert k.pilih(t, "tiga hari lalu", KINI) == a
    assert k.pilih(t, "sebelum pembaruan terakhir", KINI) == b


def test_versi_lama_kembali_tanpa_menyentuh_qris_dan_tombolnya(k, repo):
    lama = simpan(html="bagus", qris="toko lama", alur="tombol lama")
    rusak = simpan(html="rusak", qris="toko baru", alur="tombol baru", baru="halaman baru")
    c = k.buat(lama)
    assert lihat(c, "index.html") == "bagus"
    assert lihat(c, "menu/qris.png") == "toko baru" and lihat(c, ".github/workflows/kembali.yml") == "tombol baru"
    assert "baru/index.html" not in git("ls-tree", "-r", "--name-only", c)
    assert git("rev-parse", f"{c}^") == rusak  # riwayat bertambah, tidak ditimpa
    assert git("rev-parse", "HEAD") == rusak and git("status", "--porcelain") == ""  # belum ada yang berubah sebelum dikirim


def test_batalkan_mengembalikan_versi_terbaru(k, repo):
    lama, baru = simpan(html="lama"), simpan(html="baru")
    git("reset", "-q", "--hard", k.buat(lama))
    t = terbit((git("rev-parse", "HEAD"), "2026-12-29T06:00:00"), (baru, "2026-12-29T05:00:00"), (lama, "2026-12-28T05:00:00"))
    with pytest.raises(SystemExit, match="sudah memakai versi lama"):
        k.pilih(t, "sebelum pembaruan terakhir", KINI)  # ketukan kedua tidak boleh memunculkan versi rusak lagi
    assert k.pilih(t, "batalkan pengembalian", KINI) == baru
    git("reset", "-q", "--hard", k.buat(baru, batal=True))
    assert lihat("HEAD", "index.html") == "baru"
    with pytest.raises(SystemExit, match="Tidak ada pengembalian"):
        k.pilih(t, "batalkan pengembalian", KINI)


def test_pembaruan_gagal_tayang(k, repo):
    baik = simpan(html="baik")
    simpan(html="gagal tayang")
    assert k.pilih(terbit((baik, "2026-12-29T05:00:00")), "sebelum pembaruan terakhir", KINI) == baik


def test_pembaruan_yang_tidak_mengubah_halaman_dilewati(k, repo):
    lama = simpan(html="lama")
    baru = simpan(html="baru")
    alur = simpan(alur="tombol diperbaiki")
    Path("_uji").mkdir()
    Path("_uji/test_x.py").write_text("uji baru")
    kepala = simpan(html="baru")
    t = terbit((kepala, "2026-12-29T06:00:00"), (alur, "2026-12-29T05:30:00"), (baru, "2026-12-29T05:00:00"), (lama, "2026-12-29T04:00:00"))
    assert k.pilih(t, "sebelum pembaruan terakhir", KINI) == lama


def test_tidak_ada_yang_bisa_dikembalikan(k, repo):
    a = simpan(html="a")
    with pytest.raises(SystemExit, match="sudah sama"):
        k.buat(a)
    with pytest.raises(SystemExit, match="Tidak ada versi"):
        k.pilih(terbit((a, "2026-12-29T05:00:00")), "tiga hari lalu", KINI)
    with pytest.raises(SystemExit, match="Tidak ada versi"):
        k.pilih(terbit(("0" * 40, "2026-12-25T05:00:00")), "tiga hari lalu", KINI)  # commit tidak ada di main
    with pytest.raises(SystemExit, match="Pilihan tidak dikenal"):
        k.pilih([], "$(rm -rf /)", KINI)
