import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir, homedir } from 'node:os';
import path from 'node:path';
import { createServer } from 'node:net';
import { seedMappingFixture } from '../support/browser-mapping-fixture.mjs';
const { withHeadlessBrowser, evaluate, waitFor, waitForSelector } = await import(path.join(homedir(), '.codex/skills/front-end/browser-test.mjs'));
const root = path.resolve(new URL('../../..', import.meta.url).pathname);
const fixture = await mkdtemp(path.join(tmpdir(), 'canvas-source-'));
let server;
try {
  await seedMappingFixture(fixture, { ascii: 'Root\n|-- Service\n|   `-- Worker\n`-- Other', nodes: [] });
  const port = await new Promise(resolve => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const port = s.address().port; s.close(() => resolve(port)); }); });
  const base = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, ['scripts/dev/start-server.mjs', 'preview', '--pi', '--http', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    cwd: root, env: { ...process.env, NEW_DIAGRAM_PROJECT_ROOT: fixture, NEW_DIAGRAMS_DIR: path.join(fixture, '.diagrams'), NEW_DIAGRAM_AGENT: 'fake', NEW_DIAGRAM_CODEX_BIN: path.join(root, 'tests/support/codex-app-server.mjs') }, stdio: ['ignore', 'pipe', 'pipe']
  });
  let logs = ''; server.stdout.on('data', data => { logs += data; }); server.stderr.on('data', data => { logs += data; });
  await waitFor(async () => { if (server.exitCode !== null) throw Error(logs); return (await fetch(base).catch(() => null))?.ok; }, { timeoutMs: 20000 });
  await withHeadlessBrowser({ url: `${base}/mapping`, width: 1800, height: 1100, chromePath: process.env.CHROME_PATH,
    arguments: ['--disable-gpu', '--no-sandbox'] }, async ({ cdp }) => {
    await cdp.send('Page.enable');
    const click = async selector => {
      await waitForSelector(cdp, selector);
      const point = await evaluate(cdp, `(() => { const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; })()`);
      for (const type of ['mousePressed', 'mouseReleased']) await cdp.send('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 });
    };

    const key = async (key, code, windowsVirtualKeyCode, modifiers = 0) => {
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode, modifiers });
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode, modifiers });
    };
    await click('[aria-label="Explorer mode"] button:last-child');
    const viewsIdle = () => waitFor(() => evaluate(cdp, "document.querySelector('.canvas-view-controls fieldset')?.disabled === false"));
    const head = () => execFileSync('git', ['-C', fixture, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
    const firstCommit = head();
    const source = '.canvas-source-controls';
    const bind = source + ' button[title]';
    await click(source + ' summary');
    await waitForSelector(cdp, bind + ':enabled');
    assert.equal(await evaluate(cdp, `document.querySelector('${bind}').title`), firstCommit);
    await click(bind);
    await waitFor(() => evaluate(cdp, `document.querySelector('${source} code')?.title === '${firstCommit}'`));
    await viewsIdle();
    await click('[aria-label="New view…"]');
    await click('[aria-label="Canvas view name"]');
    await cdp.send('Input.insertText', { text: 'First view' });
    await key('Enter', 'Enter', 13);
    await waitFor(() => evaluate(cdp, "document.querySelector('.canvas-view-current')?.textContent.includes('First view')"));
    await viewsIdle();
    await click(source + ' summary');
    const preference = source + ' select';
    await waitForSelector(cdp, preference);
    assert.equal(await evaluate(cdp, `document.querySelector('${preference}').value`), 'pinned');
    await click(preference);
    await key('End', 'End', 35); await key('Enter', 'Enter', 13);
    await waitFor(() => evaluate(cdp, `document.querySelector('${source} summary')?.textContent.includes('Follow Base')`));
    await viewsIdle();
    const beforeReload = await evaluate(cdp, 'performance.timeOrigin');
    await cdp.send('Page.reload');
    await waitFor(async () => {
      try { return await evaluate(cdp, `performance.timeOrigin !== ${beforeReload} && document.readyState === 'complete'`); }
      catch (error) { if (/navigated|context|closed/i.test(String(error))) return false; throw error; }
    });
    await waitForSelector(cdp, '[aria-label="Explorer mode"] button:last-child');
    await click('[aria-label="Explorer mode"] button:last-child');
    await waitFor(() => evaluate(cdp, `document.querySelector('${source} summary')?.textContent.includes('Follow Base')`));
    await click(source + ' summary');
    await waitForSelector(cdp, source + ' code');
    assert.equal(await evaluate(cdp, `document.querySelector('${source} code').title`), firstCommit);
    execFileSync('git', ['-C', fixture, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.test', 'commit', '--allow-empty', '-qm', 'Next commit']);
    await click('[aria-label="Collapse subtree Service"]');
    await waitForSelector(cdp, '[aria-label="Expand subtree Service"]');
    await click('.canvas-view-base');
    await waitForSelector(cdp, '[aria-label="Collapse subtree Service"]');
    await viewsIdle();
    await click(source + ' summary');
    await waitForSelector(cdp, bind + ':enabled');
    assert.equal(await evaluate(cdp, `document.querySelector('${source} code').title`), firstCommit);
    await click(bind);
    await waitFor(() => evaluate(cdp, `document.querySelector('${source} code')?.title === '${head()}'`));
    await viewsIdle();
    // Record an older commit explicitly on Base.
    await click(source + ' select:has(option[value="commit"])');
    await key('End', 'End', 35); await key('Enter', 'Enter', 13);
    await click(source + ' input');
    await key('a', 'KeyA', 65, 2);
    await cdp.send('Input.insertText', { text: firstCommit });
    await click(source + ' button:enabled');
    await waitFor(() => evaluate(cdp, `document.querySelector('${source} summary')?.textContent.includes('Pinned') && document.querySelector('${source} code')?.title === '${firstCommit}'`));
    await viewsIdle();
    await click('[aria-label="First view"] > .canvas-view-row');
    await waitFor(() => evaluate(cdp, `document.querySelector('${source} summary')?.textContent.includes('Follow Base')`));
    await click(source + ' summary');
    await waitForSelector(cdp, source + ' code');
    assert.equal(await evaluate(cdp, `document.querySelector('${source} code').title`), firstCommit);
    await waitForSelector(cdp, '[aria-label="Expand subtree Service"]');
    await viewsIdle();
    console.log('PASS: Base tracks a verified branch or historical commit. Saved views preserve their source and tracking preference through reload.');
  });
} finally {
  if (server && server.exitCode === null) {
    const exited = new Promise(resolve => server.once('exit', resolve));
    server.kill('SIGTERM');
    let timer; await Promise.race([exited, new Promise(resolve => { timer = setTimeout(resolve, 2000); })]); clearTimeout(timer);
    if (server.exitCode === null) { server.kill('SIGKILL'); await exited; }
  }
  await rm(fixture, { recursive: true, force: true });
}
