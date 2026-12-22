// Read-only local production browser probe. Emits timings and counts, never response bodies.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const base = process.env.BENCH_BASE_URL || 'http://127.0.0.1:3100';
const state = path.join(__dirname, '..', 'playwright', '.auth', 'user.json');
const routes = (process.env.BENCH_ROUTES || '/login,/register,/forgot-password').split(',');

async function main() {
  const browser = await chromium.launch({ headless: true });
  const output = { environment: 'local production build', base, samples: [], startedAt: new Date().toISOString() };
  for (const route of routes) {
    const context = await browser.newContext({ storageState: fs.existsSync(state) ? state : undefined, viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    for (let i = 0; i < 5; i++) {
      const reqs = [];
      const responses = [];
      const onRequest = r => { if (r.url().startsWith(base) && new URL(r.url()).pathname.startsWith('/api/')) reqs.push({ method: r.method(), path: new URL(r.url()).pathname }); };
      const onResponse = async r => {
        if (!r.url().startsWith(base)) return;
        const u = new URL(r.url());
        const h = await r.allHeaders().catch(() => ({}));
        responses.push({ path: u.pathname, status: r.status(), bytes: Number(h['content-length']) || null });
      };
      page.on('request', onRequest); page.on('response', onResponse);
      const start = performance.now();
      let error = null;
      try { await page.goto(base + route, { waitUntil: 'load', timeout: 30000 }); await page.waitForTimeout(1200); } catch (e) { error = e.name; }
      const elapsedMs = Math.round(performance.now() - start);
      const metrics = await page.evaluate(() => {
        const n = performance.getEntriesByType('navigation').at(-1);
        const p = performance.getEntriesByType('paint');
        const l = performance.getEntriesByType('largest-contentful-paint').at(-1);
        const cls = performance.getEntriesByType('layout-shift').filter(x => !x.hadRecentInput).reduce((a,x) => a+x.value,0);
        const resources = performance.getEntriesByType('resource');
        const js = resources.filter(x => new URL(x.name).pathname.endsWith('.js'));
        return { domContentLoadedMs: n?.domContentLoadedEventEnd ?? null, loadMs: n?.loadEventEnd ?? null, transferBytes: n?.transferSize ?? null, resourceTransferBytes: resources.reduce((a,x)=>a+x.transferSize,0), jsTransferBytes: js.reduce((a,x)=>a+x.transferSize,0), jsCount: js.length, fcpMs: p.find(x => x.name === 'first-contentful-paint')?.startTime ?? null, lcpMs: l?.startTime ?? null, cls };
      }).catch(() => ({}));
      output.samples.push({ route, run: i+1, elapsedMs, finalPath: new URL(page.url()).pathname, apiCount: reqs.length, api: reqs, apiStatuses: responses.filter(r => r.path.startsWith('/api/')), metrics, error });
      page.off('request', onRequest); page.off('response', onResponse);
    }
    await context.close();
    process.stdout.write(`${route} complete\n`);
  }
  await browser.close();
  const out = path.join(__dirname, '..', '..', 'docs', 'performance', 'phase-1b-local-raw.json');
  fs.writeFileSync(out, JSON.stringify(output, null, 2));
  process.stdout.write(`Saved ${out}\n`);
}
main().catch(e => { process.stderr.write(`${e.name}: ${e.message}\n`); process.exitCode = 1; });
