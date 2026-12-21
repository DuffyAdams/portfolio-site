// Frame cost at each camera stop on the real GPU. Needs the dev server.
// CHROME=... URL=http://127.0.0.1:5181/ node scripts/bench-scene.mjs 1440x810 [stop,...]
import { chromium } from 'playwright-core';
const [size = '1440x810', stops = '0,1,2,3,4,5,6,7,8,9,10,11'] = process.argv.slice(2), [width, height] = size.split('x').map(Number);
const software = process.env.SOFTWARE ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=gl-egl'];
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-gl=angle', ...software, '--ignore-gpu-blocklist', '--disable-gpu-sandbox'] });
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: Number(process.env.DPR ?? 1), hasTouch: width < 700, isMobile: width < 700 });
page.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 500))); page.on('pageerror', (e) => console.log(e.message));
await page.goto(process.env.URL); await page.waitForFunction(() => window.world, null, { timeout: 60000 }); await page.evaluate(() => window.world.loaded);
console.log(await page.evaluate(() => { const g = document.querySelector('canvas').getContext('webgl2'), e = g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(e.UNMASKED_RENDERER_WEBGL); }));
let sum = 0; const list = stops.split(',').map(Number);
for (const p of list) {
  const r = await page.evaluate((p) => {
    const g = document.querySelector('canvas').getContext('webgl2'), px = new Uint8Array(4), sync = () => g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px), N = 40;
    for (let i = 0; i < 8; i++) window.world.debug(p, 12 + i / 60); sync();
    let info, cpu = 0; const t = performance.now(); for (let i = 0; i < N; i++) { const a = performance.now(); info = window.world.debug(p, 12 + i / 60); cpu += performance.now() - a; sync(); }
    return { ms: (performance.now() - t) / N, cpu: cpu / N, ...info };
  }, p);
  sum += r.ms; console.log(`stop ${p}: ${r.ms.toFixed(2)} ms (${r.cpu.toFixed(2)} cpu), ${(r.triangles / 1000) | 0}k triangles, ${r.calls} draws`);
}
console.log('average', (sum / list.length).toFixed(2), 'ms'); await browser.close();
