import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir, homedir } from 'node:os';
import path from 'node:path';
import { createServer } from 'node:net';
import { seedMappingFixture } from '../support/browser-mapping-fixture.mjs';
const { withHeadlessBrowser, evaluate, waitFor, waitForSelector, captureScreenshot } = await import(path.join(homedir(), '.codex/skills/front-end/browser-test.mjs'));
const root = path.resolve(new URL('../../..', import.meta.url).pathname);
const fixture = await mkdtemp(path.join(tmpdir(), 'highlight-references-'));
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
    const send = cdp.send.bind(cdp);
    cdp.send = (method, params) => {
      let timer;
      return Promise.race([send(method, params), new Promise((_, reject) => { timer = setTimeout(() => reject(Error(`CDP timeout: ${method} ${params?.expression?.slice(0, 120) ?? ''}`)), 15000); })]).finally(() => clearTimeout(timer));
    };
    await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
    cdp.on('Page.javascriptDialogOpening', () => cdp.send('Page.handleJavaScriptDialog', { accept: true }));
    const errors = [];
    cdp.on('Runtime.exceptionThrown', event => errors.push(event.exceptionDetails.exception?.description || event.exceptionDetails.text));
    const mouse = async (point, modifiers = 0, clickCount = 1) => {
      await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', buttons: 1, clickCount, modifiers });
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', buttons: 0, clickCount, modifiers });
    };
    const click = async selector => {
      await waitForSelector(cdp, selector);
      const scroll = await evaluate(cdp, `(() => { const el=document.querySelector(${JSON.stringify(selector)}), viewport=el?.closest('.agent-chat-timeline'); if(!viewport) return null; const r=el.getBoundingClientRect(), v=viewport.getBoundingClientRect(); return r.top < v.top+4 || r.bottom > v.bottom-4 ? {x:v.x+12,y:v.y+v.height/2,delta:r.y+r.height/2-v.y-v.height/2}:null; })()`);
      if (scroll) {
        await cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: scroll.x, y: scroll.y, deltaX: 0, deltaY: scroll.delta });
        await waitFor(() => evaluate(cdp, `(() => { const el=document.querySelector(${JSON.stringify(selector)}),r=el.getBoundingClientRect(),v=el.closest('.agent-chat-timeline').getBoundingClientRect(); return r.top>=v.top && r.bottom<=v.bottom; })()`));
      }
      const point = await evaluate(cdp, `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el || el.disabled) throw Error('Unavailable: '+${JSON.stringify(selector)}); const r = el.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; })()`);
      await mouse(point);
    };
    const key = async (key, code, windowsVirtualKeyCode, modifiers = 0) => {
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode, modifiers });
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode, modifiers });
    };
    const openChat = async () => {
      await waitForSelector(cdp, '[aria-label="Search diagrams"]'); await click('[aria-label="Search diagrams"]');
      await click('[role="tab"][id$="-chat"]');
      await waitFor(() => evaluate(cdp, `document.querySelector('[aria-label="Message Codex"]')?.isContentEditable === true`));
    };
    const reloadChat = async () => {
      const before = await evaluate(cdp, 'performance.timeOrigin');
      await cdp.send('Page.reload');
      await waitFor(async () => {
        try { return await evaluate(cdp, `performance.timeOrigin !== ${before} && document.readyState === 'complete'`); }
        catch (error) { if (/navigated|context|closed/i.test(String(error))) return false; throw error; }
      });
      await openChat();
    };
    const nodeClick = async label => {
      await waitFor(() => evaluate(cdp, "!document.querySelector('.tl-hit-test-blocker:not(.tl-hit-test-blocker__hidden)')"));
      const point = await evaluate(cdp, `(() => { const el = [...document.querySelectorAll('[data-content-node-id][data-display-node-id]')].find(el => el.textContent.trim() === ${JSON.stringify(label)} && el.getBoundingClientRect().width); if(!el) throw Error('Missing node'); const r = el.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; })()`);
      await mouse(point, 2);
      await mouse(point, 2, 2);
      await waitFor(() => evaluate(cdp, `document.querySelectorAll('.agent-chat-composer .agent-chat-reference').length > 0`));
    };
    const submit = async (text, label) => {
      await click('[aria-label="Message Codex"]'); await key('a', 'KeyA', 65, 2);
      await cdp.send('Input.insertText', { text });
      if (label) { await nodeClick(label); await click('[aria-label="Message Codex"]'); }
      await key('Enter', 'Enter', 13);
      await waitFor(() => evaluate(cdp, `document.querySelector('.agent-chat')?.dataset.chatState === 'idle' && document.querySelector('[aria-label="Message Codex"]').textContent === ''`), { timeoutMs: 20000, message: 'Highlight turn did not complete' });
    };
    const colors = () => evaluate(cdp, `Array.from(document.querySelectorAll('.diagram-content-node[data-highlight-id]')).map(el => ({id:el.dataset.highlightId,text:el.textContent,color:getComputedStyle(el).backgroundColor}))`);
    await click('[aria-label="Explorer mode"] button:last-child');
    const viewsIdle = () => waitFor(() => evaluate(cdp, "document.querySelector('.canvas-view-controls fieldset')?.disabled === false"));
    await click('[aria-label="New view…"]');
    await click('[aria-label="Canvas view name"]');
    await cdp.send('Input.insertText', { text: 'First view' });
    await key('Enter', 'Enter', 13);
    await waitFor(() => evaluate(cdp, "document.querySelector('.canvas-view-current')?.textContent.includes('First view')"));
    await viewsIdle();
    await click('[aria-label="Collapse subtree Service"]');
    await waitForSelector(cdp, '[aria-label="Expand subtree Service"]');
    await click('.canvas-view-base');
    await waitForSelector(cdp, '[aria-label="Collapse subtree Service"]');
    await viewsIdle();
    await click('[aria-label="First view"] > .canvas-view-row');
    await waitForSelector(cdp, '[aria-label="Expand subtree Service"]');
    await viewsIdle();
    await captureScreenshot(cdp, { output: path.join(fixture, 'base-and-first-view.png') });
    await click('.canvas-view-base');
    await waitForSelector(cdp, '[aria-label="Collapse subtree Service"]');
    await openChat();
    await submit('Highlight selected ref blue', 'Service');
    try { await waitFor(() => evaluate(cdp, 'document.querySelectorAll(".diagram-content-node[data-highlight-id]").length >= 1')); }
    catch (error) { console.error(await evaluate(cdp, 'document.querySelector(".agent-chat")?.innerText'), errors); throw error; }
    assert.ok((await colors()).some(item => item.text === 'Service' && item.color === 'rgba(96, 165, 250, 0.333)'));
    const card = '.agent-canvas-edit';
    await click(card + ' button:first-child');
    await waitFor(() => evaluate(cdp, "document.querySelector('.agent-canvas-edit [role=status]')?.textContent === 'Canvas view saved.'"));
    await click(card + ' button:last-child');
    await waitFor(async () => !(await colors()).length);
    await waitFor(() => evaluate(cdp, "document.querySelector('.agent-canvas-edit button:last-child:enabled')?.textContent === 'Restore'"));
    await click(card + ' button:last-child');
    await waitFor(async () => (await colors()).some(item => item.text === 'Service'));
    await mouse({ x: 900, y: 800 }); await key('Escape', 'Escape', 27);
    await submit('Highlight selected ref pink', 'Other');
    assert.ok((await colors()).some(item => item.text === 'Other' && item.color === 'rgba(244, 114, 182, 0.333)'));
    const saved = await colors();
    assert.equal(saved.find(item => item.text === 'Service').id, saved.find(item => item.text === 'Worker').id);
    assert.equal(new Set(saved.map(item => item.id)).size, 2);
    await click('[aria-label="Collapse subtree Service"]');
    await click('.agent-highlight-reference');
    try { await waitFor(() => evaluate(cdp, `JSON.stringify([...document.querySelectorAll('[data-jump-focus]')].map(el => el.textContent)) === JSON.stringify(['Service','Worker'])`), { message: 'Marker did not focus its saved target' }); }
    catch (error) { console.error(await evaluate(cdp, `({focus:document.querySelector('[data-jump-focus]')?.outerHTML, text:document.body.innerText.slice(-4500), links:[...document.querySelectorAll('.agent-highlight-reference')].map(el=>{const r=el.getBoundingClientRect();return {text:el.textContent,html:el.outerHTML,hit:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.outerHTML.slice(0,300)};})})`)); throw error; }
    await captureScreenshot(cdp, { output: path.join(fixture, 'highlight-reference.png') });
    await reloadChat();
    await click('.agent-highlight-reference');
    await waitFor(async () => (await colors()).length === saved.length, { message: 'Highlights did not survive reload' });
    assert.deepEqual(await colors(), saved);
    await waitFor(() => evaluate(cdp, `JSON.stringify([...document.querySelectorAll('[data-jump-focus]')].map(el => el.textContent)) === JSON.stringify(['Service','Worker'])`));
    await mouse({ x: 900, y: 800 }); await key('Escape', 'Escape', 27);
    await submit('Remove current highlights');
    await waitFor(async () => (await colors()).length === 0, { message: 'Removal left rendered highlights' });
    await click('.agent-highlight-reference');
    try { await waitFor(() => evaluate(cdp, `document.body.textContent.includes('This highlight was removed')`), { message: 'Removed marker did not report unavailable target' }); }
    catch (error) { console.error('Removed marker state:', await evaluate(cdp, `({text:document.body.innerText.slice(-5000), errors:[...document.querySelectorAll('[role=alert]')].map(el=>el.textContent), buttons:[...document.querySelectorAll('.agent-highlight-reference')].map(el=>{const r=el.getBoundingClientRect();return {text:el.textContent,x:r.x,y:r.y,hit:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.outerHTML.slice(0,400)};})})`)); throw error; }
    await reloadChat();
    assert.equal((await colors()).length, 0);
    await cdp.send('Network.enable');
    const publications = [];
    cdp.on('Network.requestWillBeSent', event => { if (event.request.url.endsWith('/api/mapping/diagrams/publish')) publications.push(event.request.postData); });
    await submit('Highlight canvas through MCP');
    try { await waitFor(async () => (await colors()).some(item => item.text === 'Root' && item.color === 'rgba(74, 222, 128, 0.333)')); }
    catch (error) { console.error(await evaluate(cdp, 'document.querySelector(".agent-chat")?.innerText'), logs); throw error; }
    const reply = '.agent-message-assistant:has(.agent-canvas-edit)';
    assert.equal(await evaluate(cdp, `document.querySelectorAll('${reply}').length`), 4);
    const lastRow = '[data-transcript-row]:has(.agent-canvas-edit):not(:has(~ [data-transcript-row] .agent-canvas-edit))';
    assert.match(await evaluate(cdp, `document.querySelector('${lastRow} .agent-message-assistant')?.textContent`), /MCP highlight complete/);
    assert.ok((await colors()).some(item => item.text === 'Other'));
    await click(lastRow + ' .agent-canvas-edit button:last-child');
    await waitFor(async () => (await colors()).length === 0, { message: 'One Undo should remove both tool calls' });
    await waitForSelector(cdp, lastRow + ' .agent-canvas-edit button:last-child:enabled');
    await click(lastRow + ' .agent-canvas-edit button:last-child');
    await waitFor(async () => { const rows = await colors(); return ['Root', 'Other'].every(label => rows.some(row => row.text === label)); },
      { message: 'One Restore should reapply both tool calls' });
    await click('[aria-label="Menu"]');
    await click('[aria-label="Diagram name"]');
    await cdp.send('Input.insertText', { text: ' with highlights' });
    // Save with a real pointer event, then verify the publication request is a checkpoint receipt request.
    await waitFor(() => evaluate(cdp, '[...document.querySelectorAll(".mapping-submenu button")].some(b => b.textContent === "Save" && !b.disabled)'));
    const savePoint = await evaluate(cdp, '(() => { const b=[...document.querySelectorAll(".mapping-submenu button")].find(b=>b.textContent==="Save"); const r=b.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; })()');
    await mouse(savePoint);
    await waitFor(() => evaluate(cdp, 'document.querySelector(".mapping-submenu")?.textContent.includes("Saved")'), { message: 'Checkpoint Save did not finish' });
    assert.equal(publications.length, 1);
    assert.ok(Buffer.byteLength(publications[0]) < 2000);
    assert.ok(JSON.parse(publications[0]).checkpointId);
    assert.ok(!publications[0].includes('"history"'));
    await reloadChat();
    await waitFor(async () => (await colors()).some(item => item.text === 'Root'));
    // The existing MCP process must pick up the freshly rebound browser instance on the next turn.
    await submit('Publish canvas through MCP');
    await waitFor(() => evaluate(cdp, 'document.querySelector(".agent-chat")?.textContent.includes("MCP publication complete.")'));
    await waitFor(() => evaluate(cdp, "document.querySelectorAll('.agent-canvas-edit').length === 4"));
    await click('[aria-label="Close Agent Chat"]');
    await click('[aria-label="Explorer mode"] button:last-child');
    assert.equal(await evaluate(cdp, `!!document.querySelector('[aria-label="Generated canvases"]')`), false);
    await click('.canvas-view-base');
    await waitFor(async () => (await colors()).length === 0, { message: 'Base retained child highlights' });
    await reloadChat();
    await waitForSelector(cdp, '.agent-canvas-edit button[aria-label^="Go to "]');
    assert.equal(await evaluate(cdp, "document.querySelector('.agent-canvas-edit button:nth-child(2)').disabled"), true);
    await click('.agent-canvas-edit button[aria-label^="Go to "]');
    await waitFor(async () => (await colors()).some(item => item.text === 'Root'), { message: 'Go to edit view did not restore the saved working copy' });
    assert.deepEqual(errors, []);
    console.log('PASS: native chat tools save multiple colors; markers focus targets; reload preserves annotations; removal persists; removed references report unavailable targets; bound MCP highlights appear without reload; checkpoint Save and MCP publication survive browser rebind.');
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
