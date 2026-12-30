// Join screenshots into one: node scripts/sheet.mjs out.png cols x,y,w,h a.png b.png ... (crop in source pixels)
import { chromium } from 'playwright'; import fs from 'node:fs';
const [out, cols, crop, ...files] = process.argv.slice(2), [x, y, w, h] = crop.split(',').map(Number), W = 760, k = W / w;
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: W * cols, height: Math.ceil(files.length / cols) * Math.round(h * k) } });
await p.setContent(`<body style="margin:0;display:flex;flex-wrap:wrap;background:#000">${files.map((f) => `<div style="width:${W}px;height:${Math.round(h * k)}px;overflow:hidden;position:relative"><img style="position:absolute;left:${-x * k}px;top:${-y * k}px;zoom:1;transform-origin:0 0;transform:scale(${k})" src="data:image/png;base64,${fs.readFileSync(f, 'base64')}"></div>`).join('')}`);
await p.screenshot({ path: out }); await b.close();
