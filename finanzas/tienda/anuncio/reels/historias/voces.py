"""Corta la grabación de las seis voces, mezcla cada una con música original suave y anota los tiempos medidos.
Uso: python3 voces.py <grabacion.wav mono 48 kHz> <carpeta de salida>   → h1.wav … h6.wav y tiempos.js
F: por frase, tramos [inicio, fin, palabras] medidos en la grabación (palabras None = las que falten)."""
import json, os, re, subprocess, sys, wave
import numpy as np
AQUI = os.path.dirname(os.path.abspath(__file__)); SR = 48000
LEER = lambda f: (lambda w: np.frombuffer(w.readframes(w.getnframes()), np.int16).reshape(-1, w.getnchannels()) / 32768)(wave.open(f))
N = None
F = {
 'h1': [[[0, 2.0, N]], [[2.43, 3.99, N]], [[5.05, 7.44, N]], [[7.92, 10.97, N]], [[11.54, 14.13, N]], [[14.59, 16.6, N]], [[17.17, 18.54, N]], [[18.94, 21.93, 10], [22.23, 23.41, 3], [23.63, 24.28, N]], [[24.85, 26.71, 6], [26.99, 28.28, N]], [[28.81, 30.98, N]]],
 'h2': [[[31.94, 35.0, N]], [[35.03, 37.01, N]], [[37.6, 38.13, 1], [38.48, 40.24, N]], [[40.63, 43.62, N]], [[43.95, 45.97, N]], [[46.51, 47.11, 1], [47.43, 48.2, N]], [[48.59, 51.78, N]], [[51.82, 53.24, N]], [[53.79, 54.42, 2], [54.69, 55.8, 3], [56.11, 57.02, N]], [[57.4, 58.4, 3], [58.59, 60.75, N]], [[61.0, 62.98, N]], [[63.6, 64.84, N]]],
 'h3': [[[66.01, 70.28, N]], [[70.83, 71.57, 2], [71.9, 73.48, N]], [[74.0, 74.63, 2], [74.96, 76.17, N]], [[76.72, 77.41, 2], [77.74, 79.23, N]], [[79.8, 80.53, 2], [80.88, 83.6, N]], [[84.18, 84.94, 2], [85.26, 87.31, N]], [[87.87, 88.64, 2], [88.99, 90.78, N]], [[91.32, 92.08, 2], [92.42, 94.67, N]], [[95.31, 96.65, N]], [[96.93, 99.84, N]]],
 'h4': [[[100.76, 102.44, N]], [[102.73, 104.38, N]]],
 'h5': [[[104.82, 106.83, N]], [[107.13, 109.25, N]]],
 'h6': [[[109.89, 114.28, N]], [[114.65, 117.5, N]], [[117.52, 119.58, N]], [[119.95, 121.1, 4], [121.36, 122.25, N]], [[122.68, 124.26, N]], [[124.6, 127.55, N]], [[127.95, 129.55, N]], [[129.91, 132.94, N]], [[133.23, 136.86, N]], [[137.12, 140.03, N]], [[140.5, 146.17, N]], [[146.57, 150.13, N]]],
}
# dónde suena cada pedazo: (desde, hasta, segundo del video). En h1 se quita un ruido de 0,25 s que había en 4,28.
P = {'h1': [(0, 4.12, .15), (4.74, 31.25, .15 + 4.12)], 'h2': [(31.85, 65.1, .1)], 'h3': [(65.92, 100.1, .1)],
     'h4': [(100.67, 104.6, 17.2)], 'h5': [(104.73, 107.0, .15), (107.04, 109.5, 3.0)], 'h6': [(109.8, 150.36, .1)]}
CIERRE = {'h1': 3.5, 'h2': 3.5, 'h3': 3.5, 'h4': 3.8, 'h5': 1, 'h6': 3.5}
QUIETO = {'h4': [[.05, 4.1], [4.3, 8.4], [8.6, 12.6], [12.8, 16.9]]}
TONO = {'h1': 0, 'h2': -2, 'h3': 2, 'h4': 1, 'h5': 3, 'h6': -1}
voz, sal = LEER(sys.argv[1])[:, 0], sys.argv[2]
def lufs(x, f='/tmp/_l.wav'):
    guardar(f, x); o = subprocess.run(['ffmpeg', '-hide_banner', '-i', f, '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', o)[-1])
def guardar(f, x):
    x = x if x.ndim == 2 else np.stack([x, x], 1); w = wave.open(f, 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes()); w.close()
t = {}
for h, frases in F.items():
    en = lambda s: next(round(d + s - a, 2) for a, b, d in P[h] if a - .01 <= s <= b)
    t[h] = QUIETO.get(h, []) + [[en(f[0][0]), en(f[-1][1]), [[en(a), en(b), n] for a, b, n in f]] for f in frases]
    cie = 11 if h == 'h5' else t[h][-1][1] + .3; dur = round((cie + CIERRE[h]) * 30) / 30; n = int(dur * SR); v = np.zeros(n)
    for a, b, d in P[h]:
        x = voz[int(a * SR):int(b * SR)].copy(); r = int(.012 * SR); x[:r] *= np.linspace(0, 1, r); x[-r:] *= np.linspace(1, 0, r); i = int(d * SR); x = x[:n - i]; v[i:i + len(x)] += x
    v *= 10 ** ((-15.5 - lufs(np.concatenate([voz[int(a * SR):int(b * SR)] for a, b, _ in P[h]]))) / 20)
    subprocess.run(['python3', AQUI + '/../../musica.py', f'{sal}/m.wav', str(cie * .3), str(cie), str(dur), str(TONO[h])], check=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{sal}/m.wav', '-ar', str(SR), f'{sal}/m48.wav'], check=True)
    m = LEER(f'{sal}/m48.wav')[:n]; m = np.concatenate([m, np.zeros((n - len(m), 2))]); m *= 10 ** ((-19 - lufs(m)) / 20)   # sola: -19 LUFS
    baja = np.zeros(n)                                                      # con voz baja otros 15 dB
    for f in t[h][len(QUIETO.get(h, [])):]: baja[int(max(0, f[0] - .3) * SR):int((f[1] + .6) * SR)] = 1
    k = int(.35 * SR); c = np.cumsum(np.concatenate([np.full(k, baja[0]), baja, np.full(k, baja[-1])])); baja = ((c[k:] - c[:-k]) / k)[k // 2:k // 2 + n]
    x = v[:, None] + m * (10 ** (-15 * baja / 20))[:, None]; pico = 10 ** (-1.5 / 20); guardar('/tmp/_m.wav', x * .5)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/_m.wav', '-af', f'volume=2:precision=float,alimiter=limit={pico:.3f}:level=0:attack=3:release=60', '-ar', str(SR), f'{sal}/{h}.wav'], check=True)
    print(h, dur, lufs(LEER(f'{sal}/{h}.wav')))
open(AQUI + '/tiempos.js', 'w').write('// Tiempos medidos en la voz (voces.py): { h1: [[inicio, fin, [[inicio, fin, palabras], …]], …] }. Vacío = calculados.\nwindow.TIEMPOS = ' + json.dumps(t) + ';\n')
