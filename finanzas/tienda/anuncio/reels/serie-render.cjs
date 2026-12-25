// node serie-render.cjs <video> <carpeta> <parte> <partes>   |   node serie-render.cjs <video> <carpeta> muestra t1 t2 …   |   node serie-render.cjs <video> info
const { chromium } = require('playwright'), path = require('path');
(async () => { const [v, d, a, ...r] = process.argv.slice(2), b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  p.on('pageerror', e => { console.error(e); process.exit(1) }); await p.goto('file://' + path.join(__dirname, 'serie.html') + '?v=' + v); await p.waitForLoadState('networkidle'); await p.evaluate(() => document.fonts.ready);
  if (d === 'info') { console.log(JSON.stringify(await p.evaluate(() => INFO))); return b.close() }
  const f = async (t, n) => { await p.evaluate(async t => { poner(t); await Promise.all([...document.images].map(i => i.decode())) }, t); await p.screenshot({ path: `${d}/${n}.jpg`, type: 'jpeg', quality: 95 }) };
  if (a === 'muestra') for (const [i, t] of r.entries()) await f(+t, v + '-m' + String(i).padStart(2, 0));
  else { const N = Math.round(await p.evaluate(() => DUR) * 30); for (let i = +a; i < N; i += +r[0]) await f(i / 30, String(i).padStart(4, 0)) }
  await b.close(); })();
