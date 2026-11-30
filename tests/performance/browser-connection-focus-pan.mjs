// Build first. --baseline reports the old implementation's writes without enforcing the regression budget.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { resetFixture } from '../perf/harness/fixture.ts';

const fixture = await resetFixture('focused-connections');
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1800, height: 1100 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
  await page.goto(fixture.canvasUrl);
  const diagram = page.locator('[data-native-node="grid:d1"] pre');
  await diagram.waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.getByRole('button', { name: 'Fit canvas', exact: true }).click();
  const frame = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => resolve())));
  const settle = async () => {
    let last, stable = 0;
    for (let i = 0; i < 180 && stable < 8; i++) {
      await frame();
      const next = await page.locator('.mapping-editor-overlay').evaluate(el => el.style.transform);
      stable = last === next ? stable + 1 : 0;
      last = next;
    }
    assert.equal(stable, 8, 'Camera settled');
  };
  await settle();
  const point = await diagram.evaluate(pre => {
    const r = pre.getBoundingClientRect();
    const labels = [...pre.querySelectorAll('[data-content-node-id]')].map(el => el.getBoundingClientRect());
    for (let y = r.top + 2; y < r.bottom; y += 2) {
      for (let x = r.left + 2; x < r.right; x += 2) {
        if (pre.contains(document.elementFromPoint(x, y)) && !labels.some(l => x >= l.left && x <= l.right && y >= l.top && y <= l.bottom)) return { x, y };
      }
    }
  });
  assert.ok(point, 'Exposed whitespace inside the diagram');
  await page.mouse.dblclick(point.x, point.y);
  await page.waitForFunction(() => document.querySelectorAll('.edge-focus-hint').length === 24);
  // The fixture has five endpoint pairs. The initial preview draws identical
  // paths for each pair until the routing worker assigns separate lanes.
  await page.waitForFunction(() => {
    const edges = [...document.querySelectorAll('[data-connection-id][data-geometry-source="measured"] .diagram-connection-hit')];
    return edges.length === 24 && new Set(edges.map(edge => edge.getAttribute('d'))).size > 5;
  });
  const position = () => page.evaluate(() => {
    const r = document.querySelector('.edge-focus-hint').getBoundingClientRect();
    const m = new DOMMatrixReadOnly(getComputedStyle(document.querySelector('.mapping-editor-overlay')).transform);
    return { x: r.x, y: r.y, tx: m.e, ty: m.f, zoom: m.a };
  });
  const runs = [];
  for (let trial = 0; trial < 6; trial++) {
    await page.mouse.move(1100, 900);
    await page.mouse.down({ button: 'middle' });
    await frame();
    const start = await position();
    const mutationCount = await page.evaluateHandle(() => {
      let writes = 0;
      const observer = new MutationObserver(batch => { writes += batch.length; });
      const overlay = document.querySelector('.edge-focus-overlay');
      observer.observe(overlay, { attributes: true, subtree: true, childList: true, characterData: true });
      return () => {
        writes += observer.takeRecords().length;
        observer.disconnect();
        if (!overlay.isConnected || overlay.querySelectorAll('.edge-focus-hint').length !== 24) throw Error('Focus overlay was replaced or lost hints');
        return writes;
      };
    });
    const before = await metrics();
    const direction = trial % 2 ? -1 : 1;
    for (let i = 1; i <= 30; i++) {
      await page.mouse.move(1100 + direction * i * 2, 900 - direction * i * 2);
      await frame();
    }
    await frame();
    const after = await metrics();
    const writes = await mutationCount.evaluate(read => read());
    await mutationCount.dispose();
    const end = await position();
    assert.ok(Math.abs(end.tx - start.tx) > 50 && Math.abs(end.ty - start.ty) > 50);
    assert.equal(start.zoom, end.zoom);
    assert.ok(Math.abs(end.x - start.x - (end.tx - start.tx)) < 1 && Math.abs(end.y - start.y - (end.ty - start.ty)) < 1, 'Hint follows the camera');
    await page.mouse.up({ button: 'middle' });
    await settle();
    const ms = name => +((after[name] - before[name]) * 1000).toFixed(2);
    runs.push({ writes, scriptMs: ms('ScriptDuration'), mainThreadMs: ms('TaskDuration') });
    if (!process.argv.includes('--baseline')) assert.equal(writes, 0, 'Pan mutated per-connection DOM');
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ browser: browser.version(), edges: 24, moves: 30, warmup: runs[0], trials: runs.slice(1) }, null, 2));
} finally {
  try { await browser?.close(); } finally { await fixture.remove(); }
}
