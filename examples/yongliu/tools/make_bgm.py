"""古筝风 BGM 合成: 五声音阶拨弦 + 垫音 + 梳状回声,导出 WAV。
用法: python make_bgm.py <out.wav>
"""
import numpy as np, wave, sys

SR = 44100
OUT = sys.argv[1] if len(sys.argv) > 1 else "bgm.wav"
BEAT = 0.82  # 秒/拍 (~73bpm)

NOTE = {"D3": 146.83, "A3": 220.00, "D4": 293.66, "E4": 329.63, "F#4": 369.99,
        "G4": 392.00, "A4": 440.00, "C5": 523.25, "D5": 587.33, "E5": 659.26,
        "F#5": 739.99, "A5": 880.00}

def pluck(f, dur, amp=1.0):
    """加谐波音: 高次谐波衰减更快 + 指数包络,模拟拨弦。"""
    n = int(dur * SR)
    t = np.arange(n) / SR
    y = np.zeros(n)
    for k in range(1, 11):
        fk = f * k * (1 + 0.0004 * k * k)
        if fk > SR * 0.45: break
        a = 1.0 / k ** 1.25
        d = 2.0 + k * 1.7
        y += a * np.sin(2 * np.pi * fk * t + k * 0.7) * np.exp(-d * t)
    y *= (1 - np.exp(-t * 400))  # 起音
    return y * amp / 3.0

def add(buf, sig, at):
    i = int(at * SR)
    j = min(len(buf), i + len(sig))
    buf[i:j] += sig[: j - i]

total_beats = 32
N = int((total_beats * BEAT + 2.2) * SR)
mel = np.zeros(N)
acc = np.zeros(N)

# ---- 旋律(五声音阶 D 宫) ----
MELODY = [
    (0, "D4", 2), (2, "E4", 1), (3, "F#4", 1), (4, "A4", 2), (6, "F#4", 1), (7, "E4", 1),
    (8, "D4", 2), (10, "F#4", 1), (11, "G4", 1), (12, "E4", 2), (14, "D4", 2),
    (16, "A4", 1.5), (17.5, "C5", 0.5), (18, "D5", 2), (20, "C5", 1), (21, "A4", 1),
    (22, "F#5", 1.5), (23.5, "D5", 0.5), (24, "A4", 2), (26, "F#4", 1), (27, "E4", 1),
    (28, "D4", 4),
]
for b, note, dur in MELODY:
    add(mel, pluck(NOTE[note], dur * BEAT + 1.6, 0.9), b * BEAT)

# ---- 琶音伴奏(每小节分解和弦) ----
CHORDS = [["D3", "A3", "D4", "A3"], ["D3", "A3", "F#4", "A3"],
          ["D3", "A3", "D4", "F#4"], ["G3" if "G3" in NOTE else "A3", "D4", "E4", "D4"]]
for bar in range(8):
    ch = CHORDS[min(3, bar // 2)] if bar < 8 else CHORDS[0]
    if bar >= 6: ch = CHORDS[0]
    for k in range(4):
        add(acc, pluck(NOTE[ch[k % len(ch)]] , 1.4, 0.30), (bar * 4 + k) * BEAT)

# ---- 垫音 ----
t = np.arange(N) / SR
pad = 0.055 * (np.sin(2 * np.pi * NOTE["D3"] * t) + 0.7 * np.sin(2 * np.pi * NOTE["A3"] * t))
pad *= 0.7 + 0.3 * np.sin(2 * np.pi * 0.11 * t)
pad *= np.minimum(1, t / 3.0) * np.minimum(1, (N / SR - t) / 2.0)

dry = mel + acc + pad

# ---- 梳状回声(多抽头指数衰减) ----
rev = np.zeros(N)
d = int(0.19 * SR)
for m in range(1, 7):
    g = 0.5 ** m
    rev[d * m:] += g * dry[: N - d * m]

# ---- 立体声: 干声居中,回声偏置 ----
sd = int(0.011 * SR)
L = dry + rev
R = np.roll(dry, sd) * 0.92 + np.roll(rev, int(0.017 * SR))
st = np.stack([L, R], 1)
st /= max(1e-9, np.abs(st).max()) / 0.85
# 首尾轻淡入淡出,避免循环爆音
f = int(0.05 * SR)
st[:f] *= np.linspace(0, 1, f)[:, None]
st[-f:] *= np.linspace(1, 0, f)[:, None]

pcm = (st * 32767).astype("<i2")
with wave.open(OUT, "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print(f"BGM_DONE {OUT} {N/SR:.1f}s")