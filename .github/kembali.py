"""Mengembalikan website ke versi yang pernah tayang. Dipakai tombol Actions "Kembali ke versi kemarin".

Yang dikembalikan hanya berkas website. Data (nota, poin, menu, harga) ada di database dan tidak tersentuh.
Hasilnya commit baru di atas main, jadi tidak ada riwayat yang hilang dan selalu bisa dibatalkan.
"""
import json
import os
import subprocess
import sys
import tempfile
from datetime import datetime, timedelta, timezone

WITA = timezone(timedelta(hours=8))
# Tetap memakai yang sekarang: tombol ini sendiri, berkas uji, dan QRIS (gambar lama bisa menuju rekening lama).
TETAP = (".github", "_uji", "menu/qris.png", "booth/aset/qris.png")
TANDA = "Kembali ke versi lama: "
BATAL = "batalkan pengembalian"
HARI = {"kemarin": 0, "tiga hari lalu": 2}


def git(*a, **k):
    return subprocess.run(["git", *a], check=True, capture_output=True, **k).stdout.decode().strip()


def di_main(sha):
    return subprocess.run(["git", "merge-base", "--is-ancestor", sha, "HEAD"], capture_output=True).returncode == 0


def pohon(sha):
    """Isi website versi sha, tanpa menyentuh berkas yang sedang ada."""
    with tempfile.TemporaryDirectory() as d:
        env = {**os.environ, "GIT_INDEX_FILE": os.path.join(d, "index")}
        git("read-tree", sha, env=env)
        git("rm", "-r", "-q", "-f", "--cached", "--ignore-unmatch", "--", *TETAP, env=env)
        tetap = git("ls-tree", "-r", "HEAD", "--", *TETAP)
        if tetap:
            git("update-index", "--index-info", env=env, input=(tetap + "\n").encode())
        return git("write-tree", env=env)


def sama(sha):
    return pohon(sha) == git("rev-parse", "HEAD^{tree}")


def pilih(terbit, versi, kini):
    """terbit = [(commit, waktu)] yang benar-benar pernah tayang, terbaru dulu."""
    kembali = git("log", "-1", "--format=%s").startswith(TANDA)
    if versi == BATAL:
        if not kembali:
            sys.exit("Tidak ada pengembalian yang bisa dibatalkan.")
        return git("rev-parse", "HEAD^")
    if versi == "sebelum pembaruan terakhir":
        if kembali:
            sys.exit(f'Website sudah memakai versi lama. Pilih "{BATAL}" atau versi yang lebih lama.')
        batas = kini
    elif versi in HARI:
        batas = kini.astimezone(WITA).replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(days=HARI[versi])
    else:
        sys.exit("Pilihan tidak dikenal.")
    for sha, waktu in terbit:
        # pembaruan yang tidak mengubah halaman (uji, tombol ini) dilewati
        if waktu < batas and di_main(sha) and (versi in HARI or not sama(sha)):
            return sha
    sys.exit("Tidak ada versi yang cocok. Coba pilihan lain.")


def buat(sha, batal=False):
    """Commit baru berisi website versi sha. Belum mengubah apa pun sebelum dikirim."""
    if sama(sha):
        sys.exit("Website sekarang sudah sama dengan versi itu. Tidak ada yang diubah.")
    pesan = "Batal kembali: memakai versi terbaru lagi" if batal else TANDA + sha[:8]
    return git("commit-tree", pohon(sha), "-p", "HEAD", "-m", pesan)


def utama():
    versi, jalankan = os.environ["VERSI"], os.environ["LANGKAH"] == "Kembalikan sekarang"
    simpul = json.load(open(sys.argv[1], encoding="utf-8"))["data"]["repository"]["deployments"]["nodes"]
    terbit = [(n["commitOid"], datetime.fromisoformat(n["createdAt"].replace("Z", "+00:00")))
              for n in simpul if n["state"] in ("ACTIVE", "INACTIVE")]
    sha = pilih(terbit, versi, datetime.now(timezone.utc))
    baru = buat(sha, versi == BATAL)
    berubah = git("diff", "--name-only", "HEAD", baru).splitlines()
    waktu = next((f"{w.astimezone(WITA):%d-%m-%Y jam %H.%M} WITA" for s, w in terbit if s == sha), "versi terbaru")
    print(f"## {'Website dikembalikan' if jalankan else 'Baru dilihat, belum ada yang berubah'}\n")
    print(f"- Versi: **{waktu}** (`{sha[:8]}`)\n- Berkas yang berbeda: {len(berubah)}")
    print(f"- Bagian: {', '.join(sorted({b.split('/')[0] if '/' in b else 'halaman depan' for b in berubah}))}")
    print("- Data, nota, poin, harga, dan QRIS tidak berubah.\n")
    if jalankan:
        git("push", "origin", f"{baru}:refs/heads/main")
        print(f'Tunggu sekitar 3 menit, lalu buka websitenya. Mau batal? Jalankan lagi, pilih "{BATAL}".')
    else:
        print('Sudah benar? Jalankan lagi, ganti langkah menjadi "Kembalikan sekarang".')


if __name__ == "__main__":
    utama()
