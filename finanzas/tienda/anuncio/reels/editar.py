"""Pasa los videos originales al estilo Finalegre.
Uso: python3 editar.py <carpeta con v01.mp4 … v05.mp4> <carpeta de salida> [números]
Colores: tabla LUT (café→azul marino, naranja→dorado; rojo donde algo es negativo). Voz original intacta."""
import subprocess as sp, sys, os, wave, numpy as np
T, OUT = map(os.path.abspath, sys.argv[1:3]); cuales = sys.argv[3:] or ['02', '03', '04', '05']
AQUI = os.path.dirname(os.path.abspath(__file__)); os.chdir(T)

def lut(nombre, acento, n=97):
    v = np.linspace(0, 1, n); B, G, R = np.meshgrid(v, v, v, indexing='ij')
    L = .2126 * R + .7152 * G + .0722 * B; c = np.clip(R - B, 0, 1)
    px = [0, .066, .11, .18, .7, 1]
    base = np.stack([np.interp(L, px, [x / 255 for x in k]) for k in ([5, 8, 13, 34, 190, 255], [11, 17, 27, 50, 200, 255], [26, 38, 58, 86, 220, 255])], -1)
    brillo = np.clip(c / (22 / 255), 0, 1) * np.clip((L - .05) / .06, 0, 1)
    base += brillo[..., None] * np.array([3, 24, 62]) / 255 * (L < .3)[..., None]
    w = np.clip((c * 255 - 30) / 92, 0, 1)[..., None]; claro = np.clip((L - .45) / .15, 0, 1)[..., None]
    ac = np.array(acento[0]) / 255 * (1 - claro) + np.array(acento[1]) / 255 * claro
    o = np.clip(base * (1 - w) + ac * w, 0, 1).reshape(-1, 3)
    with open(nombre, 'w') as f: f.write(f'LUT_3D_SIZE {n}\n'); np.savetxt(f, o, '%.5f')

lut('oro.cube', ((255, 197, 61), (255, 210, 105))); lut('rojo.cube', ((255, 92, 108), (255, 110, 124)))
COL = 'format=gbrp10le,lut3d=%s:interp=tetrahedral'
# fondo limpio: el mínimo de varias escenas del 01 borra los textos claros
sp.run(['ffmpeg', '-y', '-v', 'error', *sum([['-ss', x, '-i', 'v01.mp4'] for x in ('4', '12', '14.9', '21.5')], []), '-filter_complex',
        '[0][1]blend=all_mode=darken[a];[a][2]blend=all_mode=darken[b];[b][3]blend=all_mode=darken,' + COL % 'oro.cube' + ',gblur=14', '-frames:v', '1', 'fondo.png'], check=True)
# fondos locales, tomados del propio video justo antes de que salga el texto que se tapa
for v, t, extra in (('05', '1.13', ',delogo=x=528:y=860:w=26:h=220'), ('03', '15.27', ''), ('01', '36.37', '')):
    sp.run(['ffmpeg', '-y', '-v', 'error', '-ss', t, '-i', f'v{v}.mp4', '-frames:v', '1', '-vf', COL % 'oro.cube' + extra, f'fondo{v}.png'], check=True)
sp.run(['node', AQUI + '/capas.cjs', T], check=True)

# segundo en que entra el cierre, y capas (nombre, desde, hasta, fundido)
CIERRE = 3.6
V = {'01': (42.97, [('tapa', 0, 2.95, 0), ('sol', 36.1, 37.97, 0), ('solt', 36.45, 37.97, .2), ('sigue', 37.97, 99, 0), ('siguet', 37.97, 99, .2)]),
     '02': (30.37, []),
     '03': (32.57, [('luna', 15.5, 21.17, 0), ('lunat', 15.55, 21.17, .2)]),
     '04': (35.57, [('riesgo', 22.6, 25.9, .2)]),
     '05': (27.67, [('sueldo', 1.2, 2.57, 0), ('sueldot', 1.24, 2.57, .2), ('pesos', .45, 2.57, .2), ('ejemplo', 16.2, 21.8, .2), ('sigue', 25.97, 99, 0), ('siguet05', 25.97, 99, .2)])}
ROJO = {'02': [(3.33, 4.47, 0, 0, 1080, 1920), (19.17, 22.92, 60, 850, 470, 200)]}

def acorde(archivo, dur):  # cierre musical propio, sin derechos de terceros
    sr = 48000; t = np.arange(int(dur * sr)) / sr; x = np.zeros_like(t)
    for i, m in enumerate([57, 64, 69, 73, 76, 81]):
        d = t - i * .09; f = 440 * 2 ** ((m - 69) / 12)
        x += (d > 0) * np.exp(-np.maximum(d, 0) * 1.5) * (np.sin(2 * np.pi * f * d) + .3 * np.sin(4 * np.pi * f * d))
    x *= np.minimum(1, (dur - t) / .8) / abs(x).max() * .4
    w = wave.open(archivo, 'w'); w.setparams((1, 2, sr, 0, 'NONE', '')); w.writeframes((x * 32767).astype('<i2').tobytes()); w.close()

def hacer(n):
    fin, capas = V[n]; tot = fin + CIERRE; acorde(f'ac{n}.wav', CIERRE)
    ent = ['-i', f'v{n}.mp4']; fc = f'[0:v]trim=0:{fin - .1},setpts=PTS-STARTPTS,tpad=stop_mode=clone:stop_duration={CIERRE + .3},'
    r = ROJO.get(n, [])
    fc += f'split={len(r) + 1}[o]' + ''.join(f'[r{i}]' for i in range(len(r))) + f';[o]{COL % "oro.cube"},deband=1thr=0.012:2thr=0.012:3thr=0.012:range=28,format=gbrp[b0];'; k = 0
    for i, (a, b, x, y, w, h) in enumerate(r):
        fc += f"[r{i}]crop={w}:{h}:{x}:{y},{COL % 'rojo.cube'}[q{i}];[b{k}][q{i}]overlay={x}:{y}:format=gbrp:enable='gte(t,{a})*lt(t,{b})'[b{k + 1}];"; k += 1
    todas = capas + [('gancho' + n, 0, 3.1, 0),  # solo al principio: sirve de portada
              ('marca', 0, fin, 0), ('fondo-cierre', fin, tot + 1, .15), ('cierre' + n, fin + .1, tot + 1, .3)]
    for j, (c, a, b, f) in enumerate(todas):
        ent += ['-i', c + '.png']
        fd = f',fade=in:st={a}:d={f}:alpha=1' if f else ',fade=out:st=2.85:d=0.25:alpha=1' if c.startswith('gancho') else ''
        y = f"'if(lt(t,{a + .45}),60*pow(1-(t-{a})/.45,3),0)'" if c.startswith('cierre') else '0'
        fc += f"[{j + 1}:v]format=gbrap,loop=-1:1,setpts=N/30/TB,fps=30{fd}[c{j}];[b{k}][c{j}]overlay=0:{y}:eof_action=repeat:format=gbrp:enable='gte(t,{a})*lt(t,{b})'[b{k + 1}];"; k += 1
    ia = len(todas) + 1; ent += ['-i', f'ac{n}.wav']; ms = int(fin * 1000)
    fc += f'[b{k}]noise=alls=3:allf=t,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[v];[0:a]aresample=48000,apad[a0];[{ia}:a]adelay={ms}|{ms},apad[a1];[a0][a1]amix=2:normalize=0,atrim=0:{tot},volume={{g}}dB,alimiter=limit=0.84:level=0[a]'
    med = sp.run(['ffmpeg', '-hide_banner', '-nostats', '-i', f'v{n}.mp4', '-vn', '-af', 'loudnorm=print_format=summary', '-f', 'null', '-'], capture_output=True, text=True).stderr
    g = -14 - float(med.split('Input Integrated:')[1].split()[0])
    sal = f'{OUT}/finalegre-{NOM[n]}.mp4'
    sp.run(['ffmpeg', '-y', '-v', 'error', *ent, '-filter_complex', fc.replace('{g}', f'{g:.2f}'), '-map', '[v]', '-map', '[a]', '-t', str(tot), '-r', '30', '-c:v', 'libx264', '-preset', 'fast', '-crf', '19', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:a', 'aac', '-b:a', '192k', '-map_metadata', '-1', '-movflags', '+faststart', sal], check=True); print(sal, round(tot, 2), f'{g:+.1f} dB')

NOM = {'01': '01-dormian-en-un-carro', '02': '02-ganar-mas-no-te-hace-rico', '03': '03-tres-senales', '04': '04-que-letra-eres', '05': '05-mismo-sueldo'}
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); list(__import__('concurrent.futures').futures.ThreadPoolExecutor(2).map(hacer, cuales))
