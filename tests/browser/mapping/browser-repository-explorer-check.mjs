// npm run build && node --import tsx tests/browser/mapping/browser-repository-explorer-check.mjs
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, realpath, rm } from 'node:fs/promises';
import { tmpdir, homedir } from 'node:os';
import { createServer } from 'node:net';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { seedMappingFixture } from '../support/browser-mapping-fixture.mjs';
import { DiagramStore } from '../../../infrastructure/core/persistence/store.ts';
import { DiagramChangeSessionStore } from '../../../infrastructure/mapping/changes/diagramChangeSessionStore.ts';
import { ChangeSessionService } from '../../../application/mapping/changes/changeSessionService.ts';
import { canvasSaveFixture } from '../../support/mappingDiagram.ts';
import { singleDiagramScene } from '../../../domain/core/diagrams/projectDiagramCanvas.ts';
const { evaluate, waitFor, waitForSelector, withHeadlessBrowser, captureScreenshot } = await import(pathToFileURL(path.join(homedir(), '.codex/skills/front-end/browser-test.mjs')).href);
const root = await mkdtemp(path.join(tmpdir(), 'repository-browser-'));
let server, chatDirectory;
try {
  const alphaRoot = path.join(root, 'alpha'), betaRoot = path.join(root, 'beta');
  await mkdir(alphaRoot); await mkdir(betaRoot);
  await seedMappingFixture(alphaRoot, { ascii: 'Alpha diagram\n`-- Original', nodes: [] });
  execFileSync('git', ['init', '-q', betaRoot]);
  execFileSync('git', ['-C', betaRoot, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.test', 'commit', '--allow-empty', '-qm', 'Beta baseline']);
  const store = new DiagramStore(alphaRoot), project = await store.loadProject();
  const alpha = project.repositories[0];
  // Backfill the legacy canvas before introducing an additional repository.
  await store.projectCatalogs.loadRepresentationCatalog(project.id);
  const beta = await store.repositories.register({ path: betaRoot, name: 'Beta repository' });
  const saved = await store.projectCatalogs.saveMappingDiagram(project.id, { ...canvasSaveFixture({ name: 'Beta canvas', scene: singleDiagramScene('Beta diagram') }), repositoryId: beta.id });
  const changes = new ChangeSessionService(new DiagramChangeSessionStore(store.storeRoot), store, { list: () => [] });
  const proposals = [];
  for (const repository of [alpha, beta]) {
    const proposal = await changes.create({ title: `${repository.name} proposal`, repositoryId: repository.id, commits: ['HEAD'], requestId: `create-${repository.id}` });
    const documentId = proposal.documents[0].documentId;
    await changes.apply(proposal.changeSessionId, documentId, 0, [{ method: 'patchDiagram', nodeId: 'grid:overview', start: 1, end: 1, patch: `${repository.name} updated` }], `edit-${repository.id}`);
    proposals.push(proposal);
  }
  const port = await new Promise(resolve => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); }); });
  const url = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, ['scripts/dev/start-server.mjs', '--http', '--pi', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    env: { ...process.env, NEW_DIAGRAM_PROJECT_ROOT: alphaRoot, NEW_DIAGRAMS_DIR: store.storeRoot, NEW_DIAGRAM_AGENT: 'fake', NEW_DIAGRAM_CODEX_BIN: path.resolve('tests/support/codex-app-server.mjs') }, stdio: ['ignore', 'ignore', 'pipe'] });
  let logs = ''; server.stderr.on('data', data => logs += data);
  await waitFor(async () => (await fetch(url).catch(() => null))?.ok, { timeoutMs: 20000 }).catch(error => { throw Error(`${error}\n${logs}`); });
  await withHeadlessBrowser({ url: `${url}/mapping`, width: 1600, height: 1000, chromePath: process.env.CHROME_PATH, arguments: ['--disable-gpu'] }, async ({ cdp }) => {
    const send = cdp.send.bind(cdp);
    cdp.send = async (method, params) => {
      let timer;
      try { return await Promise.race([send(method, params), new Promise((_, reject) => { timer = setTimeout(() => reject(Error(`CDP timed out: ${method}`)), 20000); })]); }
      finally { clearTimeout(timer); }
    };
    await cdp.send('Page.enable');
    cdp.on('Page.javascriptDialogOpening', () => void cdp.send('Page.handleJavaScriptDialog', { accept: true }));
    const errors = []; await cdp.send('Runtime.enable'); cdp.on('Runtime.exceptionThrown', e => errors.push(e.exceptionDetails.text));
    const click = async (selector, text) => {
      let point;
      await waitFor(async () => {
        point = await evaluate(cdp, `(()=>{const e=[...document.querySelectorAll(${JSON.stringify(selector)})].find(e=>!e.disabled&&e.getClientRects().length&&(!${JSON.stringify(text ?? '')}||e.textContent.trim()===${JSON.stringify(text ?? '')}));if(!e)return null;e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2};})()`);
        return !!point;
      });
      await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', buttons: 1, clickCount: 1 });
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', buttons: 0, clickCount: 1 });
    };
    const key = async (key, modifiers = 0) => {
      const windowsVirtualKeyCode = { a: 65, Home: 36, ArrowDown: 40, Enter: 13, Backspace: 8 }[key];
      const params = { key, code: key === 'a' ? 'KeyA' : key, modifiers, windowsVirtualKeyCode };
      await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...params });
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...params });
    };
    const fill = async (selector, value) => { await click(selector); await key('a', 2); await key('Backspace'); if (value) await cdp.send('Input.insertText', { text: value }); };
    const group = id => `[data-project-group="group-${id}"]`;
    await waitForSelector(cdp, `nav[aria-label="Project diagrams"] ${group(beta.id)}`);
    console.log('Checking migrated project groups and filtering');
    assert.deepEqual(await evaluate(cdp, `[...document.querySelectorAll('nav[aria-label="Project diagrams"] [data-project-group]')].map(e=>({id:e.dataset.projectGroup,canvases:[...e.querySelectorAll('[data-project-diagram]')].map(b=>b.dataset.projectDiagram)}))`), [
      { id: 'group-' + alpha.id, canvases: ['representation-overview'] }, { id: 'group-' + beta.id, canvases: [saved.representation.id] }]);
    await click(`${group(beta.id)} > details > summary`);
    assert.equal(await evaluate(cdp, `document.querySelector('${group(beta.id)} > details').open`), false);
    await click(`${group(beta.id)} > details > summary`);
    await fill('[aria-label="Filter diagrams"]', 'Beta repository');
    assert.equal(await evaluate(cdp, 'document.querySelectorAll("[data-project-diagram]").length'), 1);
    await fill('[aria-label="Filter diagrams"]', '');
    await click(`[data-project-diagram="${saved.representation.id}"]`);
    await waitFor(async () => await evaluate(cdp, 'document.querySelector(".mapping-document-view:not([hidden])")?.textContent.includes("Beta diagram")'));
    await click('button', 'Manage project groups');
    await click('.project-group-editor select'); await key('Home'); await key('ArrowDown'); await key('Enter');
    await click('button', 'Add folder');
    await fill('[placeholder="/path/to/folder"]', betaRoot);
    await fill('.project-group-editor fieldset fieldset:last-of-type label:last-of-type input', 'other_folder');
    await click('button', 'Save group');
    await waitFor(async () => !(await evaluate(cdp, "!!document.querySelector('.project-group-editor')"))).catch(async error => {
      throw Error(String(error) + ' ' + await evaluate(cdp, "JSON.stringify([...document.querySelectorAll('.project-group-editor input')].map(el => el.value)) + document.querySelector('.project-group-editor').innerText"));
    });
    const editedGroup = (await store.loadProject()).projectGroups.find(g => g.id === 'group-' + alpha.id);
    assert.deepEqual(editedGroup.sources.at(-1), { kind: 'folder', target: betaRoot, mountPath: 'other_folder' });
    // Create in the other repository using the public form and real keyboard input.
    await click('[aria-label="Menu"]');
    await click('button', 'New');
    console.log('Creating a canvas in another repository');
    await fill('[aria-label="New diagram name"]', 'Cross repository canvas');
    await click('[aria-label="Canvas project group"]'); await key('Home'); await key('Enter');
    assert.equal(await evaluate(cdp, `document.querySelector('[aria-label="Canvas project group"]').value`), 'group-' + alpha.id);
    await fill('[aria-label="Initial diagram content"]', 'Created through UI');
    await click('.mapping-create-dialog button[type=submit]');
    await waitFor(async () => await evaluate(cdp, `document.querySelector('${group(alpha.id)}')?.textContent.includes('Cross repository canvas')`)).catch(async error => {
      throw Error(`${error}\n${await evaluate(cdp, 'document.body.innerText')}`);
    });
    const catalog = await store.projectCatalogs.loadRepresentationCatalog(project.id);
    const created = Object.values(catalog.representations).find(r => r.name === 'Cross repository canvas');
    assert.equal(created.repositoryId, alpha.id);
    assert.equal(created.projectGroupId, 'group-' + alpha.id);
    await waitFor(async () => JSON.stringify(await fetch(`${url}/api/mapping/workspace`).then(response => response.json())).includes(created.id));
    const beforeReload = await evaluate(cdp, 'performance.timeOrigin');
    await cdp.send('Page.reload');
    console.log('Reloading saved ownership');
    await waitFor(async () => await evaluate(cdp, 'performance.timeOrigin').catch(() => beforeReload) !== beforeReload);
    await waitForSelector(cdp, `[data-project-diagram="${created.id}"]`);
    assert.equal(await evaluate(cdp, `document.querySelector('[data-project-diagram="${created.id}"]').closest('[data-project-group]').dataset.projectGroup`), 'group-' + alpha.id);
    // Launch through the normal API using the canvas binding, with a fixture Codex server.
    let live;
    await waitFor(async () => {
      const canvases = await fetch(`${url}/api/mapping/agent/canvases`).then(response => response.json());
      live = canvases.find(canvas => canvas.documents.some(doc => doc.representationId === created.id || doc.documentId === created.id));
      return !!live;
    });
    const documentId = live.documents.find(doc => doc.representationId === created.id || doc.documentId === created.id).documentId;
    const response = await fetch(`${url}/api/mapping/agent-chat/sessions`, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ canvas: { workspaceInstanceId: live.canvasId, documentId } }) });
    const chat = await response.json();
    assert.ok(response.ok, JSON.stringify(chat));
    assert.equal(chat.sourceWorkspace.groupId, editedGroup.id);
    assert.equal(path.dirname(chat.cwd), tmpdir());
    assert.match(path.basename(chat.cwd), /^mapping-chat-[A-Za-z0-9]{6}$/);
    chatDirectory = chat.cwd;
    assert.equal(await realpath(path.join(chat.cwd, editedGroup.sources[0].mountPath)), await realpath(alphaRoot));
    assert.equal(await realpath(path.join(chat.cwd, 'other_folder')), await realpath(betaRoot));
    await click('[role=tab]', 'Changes');
    console.log('Opening repository-scoped proposal');
    await waitForSelector(cdp, '[data-change-session-summary]');
    for (const [index, repository] of [alpha, beta].entries()) {
      assert.equal(await evaluate(cdp, `document.querySelector('[data-change-session-summary="${proposals[index].changeSessionId}"]').closest('[data-repository-group]').dataset.repositoryGroup`), repository.id);
    }
    await click(`[data-change-session-summary="${proposals[0].changeSessionId}"]`);
    assert.ok(await evaluate(cdp, `document.querySelector('[data-repository-group="${alpha.id}"] .change-repository-context').textContent.includes('HEAD ${proposals[0].head.slice(0, 12)} · 1 commits')`));
    await click(`[data-repository-group="${alpha.id}"] [data-change-id]`);
    await waitForSelector(cdp, '[data-diff-status="modified"]');
    if (process.env.REPOSITORY_SCREENSHOT) await captureScreenshot(cdp, { output: process.env.REPOSITORY_SCREENSHOT });
    assert.deepEqual(errors, []);
  });
  console.log('PASS: project group migration, folder configuration, collapse/filter, canvas selection, group choice on create, saved membership after reload, grouped ChangeSessions and pinned context preview.');
} finally {
  if (server && server.exitCode === null) { server.kill('SIGTERM'); await new Promise(resolve => server.once('exit', resolve)); }
  if (chatDirectory) await rm(chatDirectory, { recursive: true, force: true });
  await rm(root, { recursive: true, force: true });
}
