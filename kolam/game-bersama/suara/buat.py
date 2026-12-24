# Merangkai suara asli (CC0, lihat SUMBER.txt) jadi satu berkas kecil suara.m4a dan mencetak letaknya untuk ASLI di ../rangka.js.
# python buat.py "<folder ASET GRATIS/game>"
import subprocess, sys, wave, numpy as np
A, S = sys.argv[1].rstrip("/") + "/", 44100
C, I = "kenney_casino-audio/Audio/", "kenney_interfaceSounds/Audio/"
ISI = {"kartu": [(C + f"card-place-{k}.ogg", .4) for k in (1, 2, 4)], "geser": [(C + f"card-slide-{k}.ogg", .28) for k in (1, 2, 3)], "kocok": [(C + "card-shuffle.ogg", 1.2)],
       "keping": [(C + f"chip-lay-{k}.ogg", .25) for k in (1, 2, 3)], "aduk": [(C + "chips-handle-1.ogg", .8)], "guncang": [(C + "dice-shake-1.ogg", .8)],
       "lempar": [(C + f"dice-throw-{k}.ogg", .63) for k in (1, 3)], "bagus": [(I + "confirmation_001.ogg", .4)], "salah": [(I + "error_007.ogg", .3)]}
x, t, letak = [np.zeros(int(.1 * S))], .1, {}
for n, l in ISI.items():
    for f, lama in l:
        b = subprocess.run(["ffmpeg", "-v", "error", "-i", A + f, "-f", "f32le", "-ac", "1", "-ar", str(S), "-"], capture_output=True, check=True).stdout
        y = np.frombuffer(b, np.float32).copy(); y = y[max(0, np.flatnonzero(abs(y) > .02 * abs(y).max())[0] - 60):][:int(lama * S)]
        k = min(len(y), int(.08 * S)); y[-k:] *= np.linspace(1, 0, k); y /= abs(y).max() * 1.1
        letak.setdefault(n, []).append([round(t, 3), round(len(y) / S, 3)]); x += [y, np.zeros(int(.1 * S))]; t += (len(y) + int(.1 * S)) / S
w = wave.open("_s.wav", "wb"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(S); w.writeframes((np.concatenate(x) * 32000).astype("<i2").tobytes()); w.close()
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", "_s.wav", "-c:a", "aac", "-b:a", "64k", "-movflags", "+faststart", "suara.m4a"], check=True)
import os, json; os.remove("_s.wav"); print(json.dumps(letak).replace('"', "").replace(" ", ""))
