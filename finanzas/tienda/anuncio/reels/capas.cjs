// Dibuja las capas (PNG) que se ponen encima de los videos: gancho, marca, tapados y cierre.
// Uso: node capas.cjs <carpeta de trabajo>   (necesita Playwright y fondo.png en esa carpeta)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const T = process.argv[2], F = path.join(__dirname, '../../..');
const b64 = (f, m) => `data:${m};base64,` + fs.readFileSync(f).toString('base64');
const logo = b64(F + '/tienda/logo/finalegre-perfil.png', 'image/png'), fondo = b64(T + '/fondo.png', 'image/png');
const local = n => `;background-image:url(${b64(`${T}/fondo${n}.png`, 'image/png')})`;
const app = n => b64(`${F}/tienda/anuncio/${n}.png`, 'image/png');
const css = `@font-face{font-family:Fr;src:url(${b64(F + '/fuentes/fraunces.woff2', 'font/woff2')});font-weight:100 900}
@font-face{font-family:In;src:url(${b64(F + '/fuentes/inter.woff2', 'font/woff2')});font-weight:100 900}
*{box-sizing:border-box;margin:0}body{width:1080px;height:1920px;position:relative;overflow:hidden;background:transparent;font-family:In;color:#fff;text-align:center}
.a{position:absolute;left:0;right:0}.g{left:50px;width:980px;top:240px;height:192px;background:#fff;color:#0a1830;border-radius:22px;font-weight:850;font-size:66px;line-height:78px;letter-spacing:-2px;display:grid;place-content:center}
.m{top:1496px;display:flex;justify-content:center;align-items:center;gap:16px;font:600 40px Fr}.m img{width:60px;border-radius:15px}
.fr,.m,div{font-optical-sizing:none}.fr{font-family:Fr;font-weight:600}.f{position:absolute;inset:0;background:url(${fondo})}
.bt{display:inline-block;background:#ffc53d;color:#0a1830;font-weight:800;border-radius:99px}`;
const mascara = (a, b, x = '', bg = '') => `<div class="f" style="-webkit-mask-image:linear-gradient(transparent ${a - 14}px,#000 ${a}px,#000 ${b}px,transparent ${b + 14}px)${x};-webkit-mask-composite:source-in${bg}"></div>`;
const lados = (a, b) => `,linear-gradient(90deg,transparent ${a - 14}px,#000 ${a}px,#000 ${b}px,transparent ${b + 14}px)`;
const ganchos = { '01': 'Dormían en un carro<br>y no querían un empleo', '02': 'Ganar más<br>no te hace rico', '03': '3 señales de que solo<br>trabajas para el dinero', '04': '¿Empleado o dueño?<br>Mira qué letra eres', '05': 'Ganan lo mismo.<br>Terminan distinto.' };
const cierres = { '01': ['Para empezar de cero, mira primero<br><i>en qué se te va</i>', '1-inicio'], '02': ['Tu plata tiene la respuesta.<br><i>Mírala clara aquí</i>', '7-torta'], '03': ['El primer paso:<br><i>saber en qué se te va</i>', '2-diagnostico'], '04': ['Seas la letra que seas,<br><i>que te alcance</i>', '1-inicio'], '05': ['Decide distinto:<br><i>mira en qué se te va</i>', '7-torta'] };
const c = {
  marca: `<div class="a m"><img src="${logo}">Finalegre</div>`,
  sol: mascara(960, 1150, '', local('01')), solt: `<div class="a fr" style="top:1010px;font-size:80px;line-height:1.1">Tal vez vas<br>por buen camino</div>`,
  sigue: mascara(-40, 1330),
  siguet: `<img src="${logo}" style="position:absolute;top:500px;left:430px;width:220px;border-radius:52px"><div class="a fr" style="top:764px;font-size:96px">Sigue a Finalegre</div><div class="a" style="top:915px;font-size:46px;line-height:1.35;color:#c4d2ec">Cada día, una historia real<br>de alguien que empezó desde cero</div><div class="a" style="top:1100px"><span class="bt" style="font-size:52px;padding:22px 80px">Seguir</span></div>`,
  siguet05: `<img src="${logo}" style="position:absolute;top:500px;left:430px;width:220px;border-radius:52px"><div class="a fr" style="top:764px;font-size:96px">Sigue a Finalegre</div><div class="a" style="top:930px;font-size:52px;color:#c4d2ec">Etiqueta a tu Camilo</div><div class="a" style="top:1070px"><span class="bt" style="font-size:52px;padding:22px 80px">Seguir</span></div>`,
  tapa: mascara(400, 445),
  luna: mascara(710, 912, lados(330, 750), local('03')),
  lunat: `<svg style="position:absolute;left:400px;top:706px" width="300" height="200" viewBox="0 0 300 200"><path d="M150 22a78 78 0 1 0 72 108A64 64 0 0 1 150 22z" fill="#fff"/><g fill="#ffc53d"><path d="M236 20l7 19 19 7-19 7-7 19-7-19-19-7 19-7z"/><path d="M40 40l5 13 13 5-13 5-5 13-5-13-13-5 13-5z"/><path d="M262 104l5 13 13 5-13 5-5 13-5-13-13-5 13-5z"/></g></svg>`,
  sueldo: mascara(900, 1040, lados(180, 900), local('05')), sueldot: `<div class="a fr" style="top:918px;font-size:92px">Mismo sueldo</div>`,
  pesos: `<div class="a" style="top:733px;font-size:44px;font-weight:850;color:#0a1830;letter-spacing:6px"><span style="position:absolute;left:97px;width:372px">$ $ $</span><span style="position:absolute;left:611px;width:372px">$ $ $</span></div>`,
  riesgo: `<div class="a" style="top:1262px;font-size:36px;font-weight:500;color:#c4d2ec">Toda inversión tiene riesgo: también se puede perder.</div>`,
  ejemplo: `<div class="a" style="top:1302px;font-size:34px;font-weight:500;color:#c4d2ec">Ejemplo ilustrativo</div>`,
  'fondo-cierre': `<div class="f"></div>` };
for (const n in ganchos) { c['gancho' + n] = `<div class="a g"${n === '03' || n === '01' ? ' style="top:222px;height:188px"' : ''}>${ganchos[n]}</div>`; const [t, p] = cierres[n];
  c['cierre' + n] = `<style>i{font-style:normal;color:#ffc53d}</style><div class="a fr" style="top:250px;font-size:${n === '01' ? 58 : 70}px;line-height:1.18">${t}</div>
  <div style="position:absolute;left:225px;top:455px;width:630px;height:770px;border:14px solid #04091a;border-bottom:0;border-radius:64px 64px 0 0;overflow:hidden;box-shadow:0 0 90px #2f7cf699;-webkit-mask-image:linear-gradient(#000 88%,transparent)"><img src="${app(p)}" style="width:100%;display:block"></div>
  <div class="a" style="top:1236px;display:flex;justify-content:center;align-items:center;gap:24px;font:600 84px Fr"><img src="${logo}" style="width:112px;border-radius:27px">Finalegre</div>
  <div class="a" style="top:1378px"><span class="bt" style="font-size:52px;padding:22px 64px">Empieza hoy →</span></div>`; }
(async () => { const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  for (const k in c) { await p.setContent(`<style>${css}</style>${c[k]}`); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(60); await p.screenshot({ path: `${T}/${k}.png`, omitBackground: true }); }
  await b.close(); })();
