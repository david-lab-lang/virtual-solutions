"""Música original del anuncio, generada por código (sin derechos de terceros).

Uso: python3 musica.py salida.wav <segundo del cambio triste→optimista> <segundo del cierre> <duración> [semitonos]
Necesita numpy.
"""
import sys
import wave
import numpy as np

SR = 44100
salida, cambio, cierre, dur = sys.argv[1], *map(float, sys.argv[2:5])
TONO = int(sys.argv[5]) if len(sys.argv) > 5 else 0
N = int(dur * SR)
mezcla = np.zeros((N + SR * 4, 2))
rng = np.random.default_rng(7)


def hz(midi):
    return 440 * 2 ** ((midi + TONO - 69) / 12)


def poner(onda, t, vol, pan=0.0):
    i = int(t * SR)
    if i >= len(mezcla):
        return
    onda = onda[: len(mezcla) - i]
    mezcla[i:i + len(onda), 0] += onda * vol * np.sqrt((1 - pan) / 2)
    mezcla[i:i + len(onda), 1] += onda * vol * np.sqrt((1 + pan) / 2)


def piano(midi, largo=2.6):
    t = np.arange(int(largo * SR)) / SR
    f, y = hz(midi), 0
    for k in range(1, 7):  # armónicos que se apagan antes cuanto más agudos
        y = y + np.sin(2 * np.pi * f * k * (1 + .0003 * k * k) * t) * np.exp(-t * (1.1 + .75 * k)) / k ** 1.7
    return y * np.minimum(1, t / .006) * np.minimum(1, (largo - t) / .1)


def colchon(midi, largo):
    t = np.arange(int(largo * SR)) / SR
    f = hz(midi)
    y = sum(np.sin(2 * np.pi * f * d * t + j) for j, d in enumerate((.997, 1, 1.003))) / 3
    return y * np.minimum(1, t / .7) * np.minimum(1, np.maximum(0, largo - t) / .7)


def bombo():
    t = np.arange(int(.32 * SR)) / SR
    return np.sin(2 * np.pi * (48 * t + 5 * (1 - np.exp(-t * 28)))) * np.exp(-t * 13)


# Primera parte, triste: La m, Fa, Re m, Mi. Piano lento y espaciado.
tristes = [(45, 57, 60, 64), (41, 57, 60, 65), (38, 57, 62, 65), (40, 56, 59, 64)]
n = max(2, min(4, round(cambio / 4)))
paso = cambio / n
for i in range(n):
    a, t0 = (tristes if n == 4 else [tristes[0], tristes[3]] if n == 2 else [tristes[0], tristes[1], tristes[3]])[i], i * paso
    for m in a:
        poner(colchon(m, paso + .6), t0, .05)
    poner(piano(a[0], 3.5), t0, .30)
    for j, m in enumerate((a[1], a[2], a[3], a[2])):
        poner(piano(m + 12), t0 + j * paso / 4, .15, (-.3, .3, -.15, .15)[j])

# Segunda parte, optimista: Do, Sol, La m, Fa. Arpegio más rápido y pulso.
alegres = [(48, 60, 64, 67), (43, 59, 62, 67), (45, 60, 64, 69), (41, 60, 65, 69)]
tramo = cierre - cambio
if tramo > 1:
    n = max(1, round(tramo / 2.4))
    paso = tramo / n
    for i in range(n):
        a, t0 = alegres[i % 4], cambio + i * paso
        fuerza = .8 + .4 * i / n
        for m in a:
            poner(colchon(m, paso + .6), t0, .055 * fuerza)
        poner(piano(a[0], 2.6), t0, .30)
        for j in range(8):
            m = (a[1], a[2], a[3], a[1] + 12, a[3], a[2], a[3], a[1] + 12)[j]
            poner(piano(m + 12, 1.6), t0 + j * paso / 8, .12 * fuerza, .35 * (-1) ** j)
        for j in range(4):
            poner(bombo(), t0 + j * paso / 4, .20 if j % 2 == 0 else .11)

# Cierre: acorde de Do que queda sonando.
for j, m in enumerate((36, 48, 60, 64, 67, 72, 76)):
    poner(piano(m, 5), cierre + j * .07, .24 if m < 60 else .17, (-.3, .3)[j % 2])
    if 48 <= m <= 67:
        poner(colchon(m, max(1.5, dur - cierre)), cierre, .11)

# Reverberación suave
t = np.arange(int(1.8 * SR)) / SR
largo = 1 << int(np.ceil(np.log2(len(mezcla) + len(t))))
for c in range(2):
    ir = rng.standard_normal(len(t)) * np.exp(-t * 3.6)
    ir = np.convolve(ir, np.ones(12) / 12, "same")
    ir /= np.sqrt((ir ** 2).sum())
    eco = np.fft.irfft(np.fft.rfft(mezcla[:, c], largo) * np.fft.rfft(ir, largo), largo)[: len(mezcla)]
    mezcla[:, c] += .28 * eco

y = mezcla[:N]
fin = int(1.2 * SR)
y[-fin:] *= np.linspace(1, 0, fin)[:, None] ** 1.5
y = y / np.abs(y).max() * .7
with wave.open(salida, "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((y * 32767).astype("<i2").tobytes())
