// Dessine chateau.png (thème de la soirée) à partir de chateau.html : node dessiner.js
const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 900, height: 860 } });
  await p.goto('file://' + __dirname + '/chateau.html'); await p.screenshot({ path: __dirname + '/../chateau.png', omitBackground: true }); await b.close(); })();
