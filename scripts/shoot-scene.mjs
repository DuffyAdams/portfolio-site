// Screenshots of the 3D scene at fixed camera stops. Needs the dev server.
// node scripts/shoot-scene.mjs <outDir> <width>x<height> <stop[,stop...]>   (-1 to 0 is the opening pull-back)
import { chromium } from 'playwright-core';
const [out, size = '1280x720', stops = '-1,0,1,2,3,4,5,6,7,8,9,10,11'] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number);
const browser = await chromium.launch({
  executablePath: process.env.CHROME,
  args: ['--use-gl=angle', `--use-angle=${process.env.ANGLE ?? 'swiftshader'}`, '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
});
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: Number(process.env.DPR ?? 1), hasTouch: width < 700, isMobile: width < 700 });
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !m.text().includes('GPU stall') && console.log(m.type(), m.text().slice(0, 1500)));
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(process.env.URL ?? 'http://localhost:5181/');
await page.waitForFunction(() => window.world, null, { timeout: 120000 });
console.log(await page.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'); const e = g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(e.UNMASKED_RENDERER_WEBGL); }));
await page.evaluate(() => window.world.loaded);
if (process.env.BARE) await page.addStyleTag({ content: 'header, .copy, .sheet, .talk, .credit { visibility: hidden !important }' });
for (const s of stops.split(',')) {
  const [stop, time] = s.split('@').map(Number);
  await page.evaluate(([p, t]) => {
    // Bring the matching text into view, then freeze the camera exactly on the stop.
    const el = document.querySelector(`[data-shot="${Math.max(0, Math.round(p))}"]`);
    if (!el) return window.world.debug(p, t || 12); // a stop the camera only flies through
    const r = el.getBoundingClientRect(); const tall = innerWidth < innerHeight * 0.9; // phones show the view before the card
    window.scrollTo({ top: p <= 0 ? 0 : scrollY + r.top + (tall ? -innerHeight * 0.62 : r.height / 2 - innerHeight / 2), behavior: 'instant' });
    window.world.debug(p, t || 12);
  }, [stop, time]);
  await page.waitForTimeout(150);
  await page.evaluate(([p, t]) => window.world.debug(p, t || 12), [stop, time]);
  await page.screenshot({ path: `${out}/stop${s}.png` });
}
await browser.close();
