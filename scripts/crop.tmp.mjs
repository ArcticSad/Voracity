import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const [src, x, y, w, h, out] = process.argv.slice(2);
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: w * 3, height: h * 3 } });
await p.setContent(`<body style="margin:0;overflow:hidden"><img src="data:image/png;base64,${readFileSync(src).toString('base64')}" style="transform-origin:0 0;transform:scale(3) translate(${-x}px,${-y}px);image-rendering:pixelated">`);
await p.screenshot({ path: out }); await b.close();
