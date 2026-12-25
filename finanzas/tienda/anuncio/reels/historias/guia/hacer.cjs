// node hacer.cjs <carpeta de muestras>  → PDF aquí y una imagen por página en la carpeta
const { chromium } = require('playwright'), path = require('path');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1080, height: 1350 } });
  await p.goto('file://' + path.join(__dirname, 'guia.html'));
  await p.evaluate(() => document.fonts.ready);
  console.log(await p.$$eval('section', s => s.map(x => {
    const y = x.getBoundingClientRect().top, f = x.querySelector('.pie');
    const u = [...x.children].filter(e => getComputedStyle(e).position !== 'absolute').at(-1);
    return Math.round((f ? f.getBoundingClientRect().top - y : 1350) - (u.getBoundingClientRect().bottom - y));
  })), 'px libres por página');
  await p.pdf({ path: path.join(__dirname, 'finalegre-guia-en-que-se-te-va-la-plata.pdf'), width: '1080px', height: '1350px', printBackground: true });
  if (process.argv[2]) { const s = await p.$$('section'); for (let i = 0; i < s.length; i++) await s[i].screenshot({ path: path.join(process.argv[2], `pagina-${i + 1}.png`) }); }
  await b.close();
})();
