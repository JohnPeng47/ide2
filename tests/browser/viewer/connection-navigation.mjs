import assert from 'node:assert/strict';
import { expect } from '@playwright/test';

export async function checkConnectionNavigation(page, url, canvas) {
  const surface = page.getByRole('region', {name: 'Canvas', exact: true});
  const controls = page.getByRole('group', {name: 'Connection navigation'});
  const locator = attribute => value => '[' + attribute + '=' + JSON.stringify(value) + ']';
  const box = locator('data-box'), node = locator('data-viewer-node');
  const transform = () => page.locator('.published-world').evaluate(el => el.style.transform);
  const same = (a, b) => a?.diagram === b.diagram && a.node === b.node;
  async function centered(endpoint) {
    const b = canvas.boxes.find(b => b.id === endpoint.diagram);
    const a = b.anchors?.[endpoint.node] ?? {x: 0, y: 0, w: b.w, h: b.h};
    await expect.poll(async () => {
      const frame = await surface.boundingBox(), rect = await page.locator(box(b.id)).boundingBox();
      const scale = rect.width / b.w;
      return Math.hypot(rect.x + (a.x + a.w / 2) * scale - frame.x - frame.width / 2,
        rect.y + (a.y + a.h / 2) * scale - frame.y - frame.height / 2);
    }).toBeLessThan(2);
  }
  await page.goto(url);
  await page.getByRole('button', {name: 'Fit', exact: true}).click();
  // Hit the actual painted connector at overview zoom using browser hit testing.
  const hit = await page.locator('.edge-hit').evaluateAll(paths => {
    for (const path of paths) {
      for (let i = 1; i < 20; ++i) {
        const pt = path.getPointAtLength(path.getTotalLength() * i / 20).matrixTransform(path.getScreenCTM());
        const x = Math.round(pt.x), y = Math.round(pt.y), group = path.closest('[data-edge]');
        if (document.elementFromPoint(x, y)?.closest('[data-edge]') === group) return {x, y, id: group.dataset.edge};
      }
    }
  });
  assert.ok(hit, 'Published overview has a clickable edge');
  const edge = canvas.edges.find(e => e.id === hit.id);
  await page.mouse.dblclick(hit.x, hit.y);
  await expect(controls).toBeVisible();
  await expect(surface).toBeFocused();
  const commits = await page.evaluate(() => window.canvasReactCommits);
  const frame = await surface.boundingBox();
  await page.mouse.move(frame.x + 20, frame.y + 25);
  await page.mouse.down();
  await page.mouse.move(frame.x + 85, frame.y + 75, {steps: 10});
  await page.mouse.up();
  await expect(controls).toBeVisible();
  if (commits !== undefined) assert.equal(await page.evaluate(() => window.canvasReactCommits), commits, 'Panning in connection mode must not commit React updates');
  await page.keyboard.press('ArrowRight');
  await centered(edge.to);
  await page.keyboard.press('ArrowLeft');
  await centered(edge.from);
  await page.keyboard.press('Enter');
  await expect(controls.getByRole('button', {name: 'Next →'})).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(controls).toHaveCount(0);
  const start = await transform();
  await page.keyboard.press('ArrowRight');
  assert.notEqual(await transform(), start);

  // Pick a node with multiple distinct neighbours so a hard-coded endpoint toggle cannot pass.
  const endpoints = canvas.edges.flatMap(e => [e.from, e.to]).filter(t => t?.node);
  const neighbours = owner => canvas.edges.filter(e => same(e.from, owner) || same(e.to, owner))
    .map(e => same(e.to, owner) ? e.from : e.to)
    .filter((t, i, all) => all.findIndex(other => same(t, other)) === i);
  const owner = endpoints.find(t => neighbours(t).length >= 2);
  assert.ok(owner, 'Publication contains a branched connection');
  const dest = new URL(url);
  dest.searchParams.set('diagram', owner.diagram);
  dest.searchParams.set('node', owner.node);
  await page.goto(dest.href);
  const label = page.locator(box(owner.diagram)).locator(node(owner.node)).first();
  await label.dblclick();
  await expect(controls).toBeVisible();
  const adjacent = neighbours(owner);
  for (const endpoint of [adjacent[0], owner, adjacent[1]]) {
    await page.keyboard.press('ArrowRight');
    await centered(endpoint);
  }
  await page.keyboard.press('ArrowLeft');
  await centered(owner);
  await expect(page.locator('.source-reader')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(controls).toHaveCount(0);
  const diagramBody = page.locator(box(owner.diagram));
  await page.goto(dest.origin + dest.pathname + '?' + new URLSearchParams({canvas: dest.searchParams.get('canvas'), diagram: owner.diagram}));
  const blank = await diagramBody.evaluate(el => {
    const r = el.getBoundingClientRect();
    for (let y = r.top + 2; y < r.bottom; y += 4) for (let x = r.left + 2; x < r.right; x += 6) {
      const t = document.elementFromPoint(x, y);
      if (el.contains(t) && !t.closest('[data-viewer-node],a,summary')) return {x,y};
    }
  });
  assert.ok(blank, 'Whole diagram can be focused from its background');
  await page.mouse.dblclick(blank.x, blank.y);
  await expect(controls).toBeVisible();
  const external = canvas.edges.find(e => (e.from.diagram === owner.diagram) !== (e.to.diagram === owner.diagram));
  await page.keyboard.press('ArrowRight');
  await centered(external.from.diagram === owner.diagram ? external.to : external.from);
  await page.keyboard.press('Escape');
  await expect(controls).toHaveCount(0);
  await page.goto(dest.href);
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
    const r = await label.boundingBox();
    for (let i = 0; i < 2; i++) {
      await cdp.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x: r.x + r.width / 2, y: r.y + r.height / 2, id: 1}]});
      await cdp.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
    }
    await expect(controls).toBeVisible();
    await controls.getByRole('button', {name: 'Next →'}).click();
    await centered(adjacent[0]);
    await controls.getByRole('button', {name: 'Exit (Esc)'}).click();
  } finally {
    await cdp.send('Emulation.setTouchEmulationEnabled', {enabled: false});
    await cdp.detach();
  }
  return ['double-tap node and follow connection', 'double-click edge and traverse source/target', 'Enter diagram and Escape to pan', 'cycle branched node in both directions', 'cycle whole diagram'];
}
