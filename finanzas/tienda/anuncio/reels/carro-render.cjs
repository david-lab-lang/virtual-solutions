// node carro-render.cjs <carpeta> <cuadro inicial> <cuadro final>   |   node carro-render.cjs <carpeta> muestra t1 t2 …
const { chromium } = require('playwright'), path = require('path');
(async () => { const [d, a, ...r] = process.argv.slice(2), b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  p.on('pageerror', e => { console.error(e); process.exit(1) }); await p.goto('file://' + path.join(__dirname, 'carro.html')); await p.evaluate(() => document.fonts.ready);
  const f = async (t, n) => { await p.evaluate(t => poner(t), t); await p.screenshot({ path: `${d}/${n}.jpg`, type: 'jpeg', quality: 96 }) };
  if (a === 'muestra') for (const t of r) await f(+t, 'm' + String(r.indexOf(t) + 1).padStart(2, 0)); else for (let i = +a; i < +r[0]; i++) await f(i / 30, String(i).padStart(4, 0));
  await b.close(); })();
