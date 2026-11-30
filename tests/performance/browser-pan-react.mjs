// Run against a production build. A pan reveals previously unmeasured text in d5.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { resetFixture } from '../perf/harness/fixture.ts';

function installCommitProbe() {
  let root;
  let renders;
  const shell = new Set();
  let current;
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true,
    inject: () => 1,
    checkDCE() {},
    onCommitFiberUnmount() {},
    onCommitFiberRoot(_renderer, next) {
      root = next;
      if (!renders) return;
      function visit(fiber, content) {
        // An unchanged sibling can retain its flags from a previous commit.
        if (current.has(fiber)) return;
        if (fiber.alternate) current.delete(fiber.alternate);
        current.add(fiber);
        if (fiber.tag === 5) {
          const classes = fiber.stateNode.classList;
          content ||= classes.contains('mapping-native-shape') || classes.contains('mapping-editor-overlay');
        }
        // React 19's PerformedWork bit records a rendered component even when
        // its output is identical. Bailouts share the previous child list.
        if ((content || shell.has(fiber.type)) && (fiber.flags & 1) && typeof fiber.type === 'function') {
          const name = fiber.type.displayName || fiber.type.name;
          renders[name] = (renders[name] ?? 0) + 1;
        }
        if (fiber.child === fiber.alternate?.child) return;
        for (let child = fiber.child; child; child = child.sibling) visit(child, content);
      }
      visit(root.current, false);
    },
  };
  window.panCommits = {
    start() {
      if (!root) throw Error('React commit probe was not attached');
      current = new WeakSet();
      function indexTree(fiber) {
        current.add(fiber);
        if (fiber.tag === 5 && fiber.stateNode.matches('[data-canvas-engine="tldraw"]')) {
          for (let parent = fiber.return; parent; parent = parent.return) {
            if (typeof parent.type === 'function') shell.add(parent.type);
          }
        }
        for (let child = fiber.child; child; child = child.sibling) indexTree(child);
      }
      indexTree(root.current);
      if (!shell.size) throw Error('Canvas shell was not mounted');
      renders = {};
    },
    stop() { const counts = renders; renders = undefined; return counts; },
  };
}

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] });
try {
  for (const mode of ['middle', 'hand', 'wheel']) {
    const fixture = await resetFixture('pan-reveal');
    let page;
    try {
      page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.addInitScript(installCommitProbe);
      await page.goto(fixture.canvasUrl);
      const edge = page.locator('[data-connection-id="d5-d6"]');
      const diagram = page.locator('[data-native-node="grid:d5"] pre');
      await page.waitForFunction(() =>
        document.querySelector('[data-connection-id="d1-d2"]')?.getAttribute('data-geometry-source') === 'measured');
      await page.evaluate(() => document.fonts.ready);
      assert.equal(await diagram.isVisible(), false);
      assert.equal(await edge.getAttribute('data-geometry-source'), 'estimated');
      if (mode === 'hand') await page.getByRole('button', { name: 'Pan', exact: true }).click();
      const frame = () => page.evaluate(() => new Promise(requestAnimationFrame));
      const camera = () => page.locator('.mapping-editor-overlay').evaluate(el => {
        const m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
        return { x: m.e, z: m.a };
      });
      await page.mouse.move(1260, 760);
      const button = mode === 'middle' ? 'middle' : 'left';
      if (mode !== 'wheel') await page.mouse.down({ button });
      const step = async i => {
        if (mode === 'wheel') await page.mouse.wheel(16, 0);
        else await page.mouse.move(1260 - i * 16, 760);
        await frame();
        // Exercise a wheel stream with gaps longer than the SDK's default idle timeout.
        if (mode === 'wheel' && i % 4 === 0) await page.waitForTimeout(85);
      };
      for (let i = 1; i <= 5; i++) await step(i);
      assert.equal(await diagram.isVisible(), false);
      const start = await camera();
      await page.evaluate(() => window.panCommits.start());
      for (let i = 6; i <= 58; i++) await step(i);
      const renders = await page.evaluate(() => {
        const duringPan = window.panCommits.stop();
        window.panCommits.start();
        return duringPan;
      });
      const end = await camera();
      assert.ok(start.x - end.x > 750 && start.z === end.z, mode + ' translated the camera at fixed zoom');
      assert.ok(await diagram.isVisible(), mode + ' exposed the culled diagram');
      assert.deepEqual(renders, {}, mode + ' rendered canvas content or its React shell');
      // Positive control: the newly visible endpoint must become measured, and
      // the same probe must observe the corresponding connection render at rest.
      if (mode !== 'wheel') await page.mouse.up({ button });
      await page.waitForFunction(() =>
        document.querySelector('[data-connection-id="d5-d6"]')?.getAttribute('data-geometry-source') === 'measured');
      assert.ok(Object.keys(await page.evaluate(() => window.panCommits.stop())).length, 'Detected the settled geometry render');
      assert.deepEqual(errors, []);
      console.log(mode + ': zero content renders during pan, measured endpoint at rest');
    } finally {
      try { await page?.close(); } finally { await fixture.remove(); }
    }
  }
} finally { await browser.close(); }
