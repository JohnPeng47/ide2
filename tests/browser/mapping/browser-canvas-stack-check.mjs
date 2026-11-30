// Run against the production app after npm run build.
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium, expect } from '@playwright/test';
import { preview } from 'vite';
import { WorkspaceRecordStore } from '../../../infrastructure/mapping/persistence/workspace/workspaceRecordStore.ts';
import { compareWorkspaceFixture } from '../../support/compareWorkspace.ts';
import { seedMappingFixture } from '../support/browser-mapping-fixture.mjs';

const root = await mkdtemp(path.join(tmpdir(), 'mapping-stack-'));
let server, browser;
try {
  await seedMappingFixture(root, { ascii: 'Published diagram', nodes: [] });
  const store = path.join(root, '.diagrams');
  const { id } = JSON.parse(await readFile(path.join(store, 'project.json'), 'utf8'));
  await new WorkspaceRecordStore(store).state(id, async () => {
    const workspace = compareWorkspaceFixture(id);
    workspace.activeDocumentId = 'draft-domain';
    workspace.documents[0].representationId = workspace.activeDocumentId;
    return workspace;
  });
  process.env.NEW_DIAGRAM_PROJECT_ROOT = root;
  process.env.NEW_DIAGRAMS_DIR = store;
  server = await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  // Hold the renderer download so the very first frames must come from the live editor.
  let release;
  const downloading = new Promise(resolve => { release = resolve; });
  await page.route(/\/assets\/CanvasStackView-[^/]+\.js$/, async route => {
    await downloading;
    await route.continue();
  });
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/mapping?diagram=draft-domain');
  const editor = page.locator('.mapping-document-view:visible');
  await expect(editor.locator('[data-grid-box="relationships"]').first()).toBeAttached();
  await editor.locator('.tl-container').click({ position: { x: 700, y: 400 } });
  await page.evaluate(() => {
    const source = document.querySelector('.mapping-document-view:not([hidden])');
    const scales = new Set(), opacities = new Set(), positions = new Set();
    function sample() {
      const viewer = document.querySelector('.canvas-stack-viewer');
      if (!viewer) {
        const matrix = getComputedStyle(source).transform;
        const scale = matrix === 'none' ? 1 : new DOMMatrix(matrix).a;
        if (scale > .92 && scale < 1) scales.add(scale);
      } else {
        const opacity = Number(getComputedStyle(viewer).opacity);
        if (opacity > 0 && opacity < 1) opacities.add(opacity);
        const label = viewer.querySelector('.canvas-stack-label:not([hidden])');
        if (label?.style.transform) positions.add(label.style.transform);
        if (viewer.querySelector('.canvas-stack-label.level')?.style.opacity === '1') {
          window.stackMotion = { scales: scales.size, opacities: opacities.size, positions: positions.size };
          return;
        }
      }
      requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  });
  await page.keyboard.press('Alt+3');
  try {
    await expect.poll(() => editor.evaluate(el => new DOMMatrix(getComputedStyle(el).transform).a)).toBeCloseTo(.92, 3);
  } finally { release(); }
  const stack = page.getByRole('region', { name: 'Canvas stack' });
  await expect(stack.locator('.canvas-stack-scene canvas')).toBeVisible();
  await expect(stack.locator('.canvas-stack-label').filter({ hasText: 'CanvasDomain' })).toBeVisible();
  const motion = await (await page.waitForFunction(() => window.stackMotion)).jsonValue();
  assert.ok(motion.scales >= 2, 'live editor animates during the cold load');
  assert.ok(motion.opacities >= 2, 'the rendered stack blends into view over multiple frames');
  assert.ok(motion.positions >= 3, 'the camera travels through intermediate positions');
  await page.keyboard.press('Escape');
  await expect(stack).toHaveCount(0);
  await expect(editor.locator('[data-grid-box="relationships"]').first()).toBeAttached();
  await expect.poll(() => editor.evaluate(el => getComputedStyle(el).transform)).toBe('none');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.keyboard.press('Alt+3');
  await expect(stack.locator('.canvas-stack-label.level')).toHaveCSS('opacity', '1');
  await page.keyboard.press('Escape');
  await expect(stack).toHaveCount(0);
  assert.deepEqual(errors, []);
  console.log('PASS Alt+3 opens the active workspace draft and Escape returns to Mapping');
} finally {
  await browser?.close();
  await server?.close();
  await rm(root, { recursive: true, force: true });
}
