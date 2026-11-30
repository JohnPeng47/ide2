// npm run build && node --import tsx tests/browser/mapping/browser-eval-markdown-output-check.mjs
// Disposable saved results only; no model calls.
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir, homedir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { chromium } from '@playwright/test';
import { seedMappingFixture } from '../support/browser-mapping-fixture.mjs';
import { MappingDocumentController } from '../../../domain/mapping/workspace/mappingDocumentController.ts';
import { evalOutputFixture } from '../../support/evalOutputResult.ts';
import { captureChangeSessionOutput, summarizeEvalOutput } from '../../../domain/mapping/evals/evalOutputResult.ts';
import { JsonDirectoryStore } from '../../../infrastructure/mapping/evals/jsonDirectoryStore.ts';
import { judgeDiagramChangeTrees } from '../../../domain/mapping/evals/diagramChangeTree.ts';

const { evaluate, waitFor, waitForSelector, withHeadlessBrowser, captureScreenshot } = await import(
  pathToFileURL(path.join(homedir(), '.codex/skills/front-end/browser-test.mjs')).href);
const root = await mkdtemp(path.join(tmpdir(), 'eval-markdown-browser-'));
let server;
try {
  await seedMappingFixture(root, { ascii: 'Fixture\n`-- Source', nodes: [] });
  const storeRoot = path.join(root, '.diagrams');
  const { id: projectId } = JSON.parse(await readFile(path.join(storeRoot, 'project.json'), 'utf8'));
  const { run, session } = evalOutputFixture(projectId);
  const longLine = '`-- Second implementation: persist the pending changes and acknowledge the delivery frontier';
  const target = session.documents.find(canvas => canvas.id === 'new-canvas').proposed;
  const editor = new MappingDocumentController(target.document, target.canvas);
  editor.applyUpdate(0, [{ method: 'replace', nodeId: 'grid:overview',
    ascii: ['Domain', '|-- Shared feature', longLine].join('\n'), structureKind: 'tree' }]);
  Object.assign(target, { document: editor.getSnapshot().document, canvas: editor.getSnapshot().canvas });
  const result = captureChangeSessionOutput(session), canvasKey = run.cells[0].key;
  run.cells[0].status = 'finished'; delete run.cells[0].error;
  run.cells[0].output = summarizeEvalOutput(result); run.outputResults = { [canvasKey]: result };
  run.prompts = [{ promptId: 'fixture', name: 'Pinned prompt', version: 1,
    stages: { proposal: 'Context\nCompare shared components.\nExplain the difference.\nEnd' } }];
  Object.assign(run.cells[0], { promptId: 'fixture', promptVersion: 1 });
  run.cells.push({ key: 'report', stage: 'report', pass: 1, status: 'failed' });
  run.cells.unshift({ key: 'plan', stage: 'plan', pass: 1, status: 'failed' });
  run.status = 'partial';
  await new JsonDirectoryStore(storeRoot, 'eval-runs').save(run);
  const experiment = { schemaVersion: 1, id: 'markdown-experiment', projectId, revision: 1,
    createdAt: run.createdAt, updatedAt: run.createdAt, name: 'Plan and execution', description: '',
    workflow: { id: 'plan-execute', name: 'Plan and execute', version: 1,
      stages: [{ id: 'plan', name: 'Plan', dependsOn: [] }, { id: 'execute', name: 'Execute', dependsOn: ['plan'] }] },
    cases: [{ id: 'source', name: 'Pinned source', agentContextId: run.agentContextId }],
    conditions: [{ id: 'baseline', name: 'Baseline', description: '' }],
    samples: [{ id: 'sample', caseId: 'source', conditionId: 'baseline', number: 1, attempt: 1,
      outputs: [{ stageId: 'plan', runId: run.id, cellKey: 'plan' }, { stageId: 'execute', runId: run.id, cellKey: canvasKey }] }],
    comparisons: [], lastRequest: { id: 'fixture', hash: 'fixture' } };
  await new JsonDirectoryStore(storeRoot, 'eval-experiments').save(experiment);
  const judgements = new JsonDirectoryStore(storeRoot, 'judgements');
  const judgement = { schemaVersion: 1, projectId, createdAt: run.createdAt, updatedAt: run.createdAt, runIds: [run.id], subjects: [],
    evaluator: { kind: 'manual' }, status: 'finished', canvases: [], source: { kind: 'experiment', id: experiment.id, fingerprint: 'fixture' } };
  await judgements.save({ ...judgement, id: 'text-report', title: 'Text report', kind: 'comparison-report',
    data: { pages: [{ id: 'summary', title: 'Judge summary', blocks: [{ kind: 'text', text: '## Findings\n\nSaved judge feedback.' }] }] } });
  await judgements.save({ ...judgement, id: 'tree-report', title: 'Tree report', kind: 'diagram-change-tree', data: judgeDiagramChangeTrees([]) });
  await judgements.save({ ...judgement, id: 'progress-report', title: 'Progress report', kind: 'few-shot-progress',
    data: { targetTitle: 'Progress target', targetAscii: 'Target', initialReferences: [], rounds: [] } });
  const port = await new Promise(resolve => { const socket = createServer(); socket.listen(0, '127.0.0.1', () => { const port = socket.address().port; socket.close(() => resolve(port)); }); });
  const base = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, ['scripts/dev/start-server.mjs', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    env: { ...process.env, NEW_DIAGRAM_PROJECT_ROOT: root, NEW_DIAGRAMS_DIR: storeRoot, NEW_DIAGRAM_AGENT: 'fake' }, stdio: 'ignore' });
  await waitFor(async () => (await fetch(base).catch(() => null))?.ok, { timeoutMs: 30000 });
  const markdown = '# Saved plan\n\n1. Preserve the source.\n2. Execute the batches.\n\n| Step | Verdict |\n| --- | --- |\n| Review | **Pass** |\n\n```text\nRoot\n  child\n```\n\n```typescript\nconst ready = true;\n```\n\n'
    + Array.from({ length: 30 }, (_, i) => `## Detail ${i + 1}\n\nRecorded evidence for this step.\n`).join('\n');
  const endpoint = `${base}/api/mapping/evals/runs/${run.id}/output-result`;
  const body = JSON.stringify({ cellKey: 'plan', format: 'markdown', markdown });
  const saved = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body });
  assert.equal(saved.status, 200, await saved.clone().text());
  assert.deepEqual(await saved.json(), { format: 'markdown', canvases: [] });
  const citation = new URLSearchParams({ run: run.id, output: canvasKey });
  const single = `<diagram src="?${citation}&canvas=new-canvas" diagram-id="grid:overview" lines="1,3" />`;
  const left = `<diagram src="?${citation}&canvas=existing-canvas" diagram-id="grid:detail" lines="2-3" />`;
  const right = `<diagram src="?${citation}&canvas=new-canvas" diagram-id="grid:overview" lines="3" />`;
  const pair = `<diagram-compare>\n${left}\n${right}\n</diagram-compare>`;
  const report = ['## Comparison', `[Prompt passage](?${citation}&promptLines=2-3) and [Canvas section](?${citation}&canvas=new-canvas&focus=grid%3Aoverview)`,
    single, pair, '```markdown\n' + single + '\n```',
    ...Array.from({ length: 55 }, (_, i) => `Paragraph ${i + 1} of the comparison report.`),
    `[Canvas evidence](?${citation}&canvas=new-canvas&focus=grid%3Aoverview)`,
    ...Array.from({ length: 20 }, (_, i) => `Closing observation ${i + 1}.`)].join('\n\n');
  await judgements.save({ ...judgement, id: 'linked-report', title: 'Linked report', kind: 'comparison-report',
    data: { pages: [{ id: 'comparison', title: 'Comparison', blocks: [{ kind: 'compare-markdown', spec: { id: 'finding', title: 'Evidence', markdown: report } }] }] } });
  const saveReport = format => fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ cellKey: 'report', format, markdown: report }) });
  assert.equal((await saveReport('comparison-report')).status, 200);
  assert.equal((await saveReport('comparison-report')).status, 200);
  assert.ok(!(await saveReport('markdown')).ok, 'A different format cannot overwrite a saved report');
  const diagramRequest = new URL(`/api/mapping/evals/runs/${run.id}/report-diagram`, base);
  diagramRequest.search = new URLSearchParams({ cell: canvasKey, canvas: 'new-canvas', focus: 'grid:overview' });
  const complete = await (await fetch(diagramRequest)).json();
  assert.deepEqual(complete.slices.map(({ startLine, endLine }) => [startLine, endLine]), [[1, 3]]);
  for (const invalid of ['0', '3-1', '2-4', '1-2,2-3']) {
    diagramRequest.searchParams.set('lines', invalid);
    assert.equal((await fetch(diagramRequest)).status, 400);
  }
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || chromium.executablePath(), args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1000 } });
    await page.goto(`${base}/evals?run=${run.id}&output=report`);
    await page.locator('.window-panel .agent-markdown h2').waitFor();
    const singleDiagram = page.getByRole('figure', { name: 'Diagram', exact: true });
    const comparison = page.getByRole('figure', { name: 'Diagram comparison' });
    const documents = comparison.locator('.report-diagram pre');
    await documents.nth(1).waitFor();
    assert.deepEqual(await singleDiagram.locator('pre').allTextContents(), ['Domain', longLine]);
    assert.deepEqual(await documents.allTextContents(), ['|-- Domain model\n`-- Storage', longLine]);
    await comparison.locator('[data-syntax-kind]').first().waitFor();
    const leftBounds = await documents.first().boundingBox(), rightBounds = await documents.nth(1).boundingBox();
    assert.ok(leftBounds.x + leftBounds.width <= rightBounds.x && Math.abs(leftBounds.y - rightBounds.y) < 2);
    const prose = await page.locator('.window-panel .agent-markdown h2').boundingBox();
    const pairBounds = await comparison.boundingBox();
    assert.ok(pairBounds.x < prose.x && pairBounds.width > prose.width, 'A wide pair uses both prose margins');
    assert.ok(Math.abs(pairBounds.x + pairBounds.width / 2 - prose.x - prose.width / 2) < 1, 'The pair stays centered on the prose');
    assert.ok(await documents.nth(1).evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'The long line fits the expanded card');
    await page.screenshot({ path: path.join(root, 'wide-centered-diagrams.png') });
    assert.equal(await page.locator('figure.report-diagrams').count(), 2, 'Code examples stay literal');
    await page.getByRole('link', { name: 'Prompt passage' }).click();
    await page.getByRole('tab', { name: 'Generation prompt', selected: true }).waitFor();
    assert.equal(await page.locator('.window-panel mark').innerText(), 'Compare shared components.\nExplain the difference.');
    const promptPane = await page.getByRole('tabpanel', { name: 'Generation prompt' }).boundingBox();
    const reportPane = await page.getByRole('tabpanel', { name: 'Report' }).boundingBox();
    assert.ok(promptPane.x + promptPane.width <= reportPane.x);
    const splitPair = await comparison.boundingBox();
    assert.ok(splitPair.x >= reportPane.x && splitPair.x + splitPair.width <= reportPane.x + reportPane.width);
    assert.ok(await documents.nth(1).evaluate(el => el.scrollWidth > el.clientWidth), 'Long lines scroll inside narrow cards');
    assert.notEqual(await page.locator('.cited-generation-prompt mark').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(255, 255, 0)');
    await page.screenshot({ path: path.join(root, 'report-citation-split.png') });
    const reportScroll = page.locator('.experiment-output-scroll:has(.agent-markdown)');
    const splitScroll = await reportScroll.evaluate(el => el.scrollTop);
    await page.getByRole('tab', { name: 'Report' }).click();
    const [promptPage] = await Promise.all([page.context().waitForEvent('page'), page.getByRole('link', { name: 'Prompt passage' }).click({ modifiers: ['Control'] })]);
    const mark = promptPage.locator('.window-panel mark');
    await mark.waitFor();
    assert.equal(await mark.innerText(), 'Compare shared components.\nExplain the difference.');
    await promptPage.reload();
    assert.equal(await mark.innerText(), 'Compare shared components.\nExplain the difference.');
    await promptPage.close();
    const evidence = page.getByRole('link', { name: 'Canvas evidence' });
    await evidence.scrollIntoViewIfNeeded();
    const departure = await reportScroll.evaluate(el => el.scrollTop);
    assert.ok(departure > 500, 'Follow a citation well below the first screen');
    await evidence.click();
    await page.locator('[aria-label="New subsystem · Result"]').waitFor();
    assert.equal(await page.getByRole('combobox', { name: 'Output canvas' }).inputValue(), 'new-canvas');
    await page.locator('[data-focus-diagram="grid:overview"]').waitFor();
    await page.goBack();
    const atReportOffset = top => page.waitForFunction(expected => {
      const pane = document.querySelector('.experiment-output-scroll:has(.agent-markdown)');
      return pane && Math.abs(pane.scrollTop - expected) <= 1;
    }, top);
    await atReportOffset(departure);
    await documents.nth(1).waitFor();
    await atReportOffset(departure);
    await reportScroll.hover();
    await page.mouse.wheel(0, -280);
    await page.waitForFunction(previous => document.querySelector('.experiment-output-scroll:has(.agent-markdown)').scrollTop < previous - 100, departure);
    const revised = await reportScroll.evaluate(el => el.scrollTop);
    await page.goForward();
    await page.locator('[aria-label="New subsystem · Result"]').waitFor();
    await page.goBack();
    await atReportOffset(revised);
    await page.goBack();
    await page.getByRole('tab', { name: 'Generation prompt', selected: true }).waitFor();
    await atReportOffset(splitScroll);
    await page.goForward();
    await atReportOffset(revised);
    await page.reload();
    await atReportOffset(revised);
  } finally { await browser.close(); }
  const savedFile = path.join(storeRoot, 'eval-runs', `${run.id}.json`), before = await readFile(savedFile, 'utf8');

  await withHeadlessBrowser({ url: `${base}/evals?experiment=${experiment.id}`, width: 1440, height: 900,
    chromePath: process.env.CHROME_PATH || chromium.executablePath(), arguments: ['--no-sandbox'] }, async ({ cdp }) => {
    const errors = [];
    await cdp.send('Runtime.enable'); cdp.on('Runtime.exceptionThrown', event => errors.push(event.exceptionDetails.text));
    const click = async (selector, index = 0) => {
      await waitForSelector(cdp, selector);
      const point = await evaluate(cdp, `(() => { const r = document.querySelectorAll(${JSON.stringify(selector)})[${index}].getBoundingClientRect(); return {x: r.x + r.width / 2, y: r.y + r.height / 2}; })()`);
      await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', clickCount: 1 });
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 });
    };
    await waitFor(async () => await evaluate(cdp, "document.body?.innerText.includes('2/2 outputs') ?? false"));
    await click('[aria-label="Expand phase/plan/variant/baseline/outputs"]');
    assert.match(await evaluate(cdp, 'document.body.innerText'), /Markdown/);
    await click('.experiment-ascii-content > span + .experiment-ascii-status + .experiment-ascii-action');
    const region = '[aria-label="Markdown output"]';
    await waitForSelector(cdp, `${region} h1`);
    assert.equal(await evaluate(cdp, `document.querySelector('${region} h1').textContent`), '# Saved plan');
    await waitForSelector(cdp, `${region}.window-panel [data-rendered-markdown] .terminal-code-block .shiki`);
    assert.equal(await evaluate(cdp, `document.querySelectorAll('${region} ol li').length`), 2);
    assert.equal(await evaluate(cdp, `document.querySelector('${region} td strong').textContent`), 'Pass');
    assert.equal(await evaluate(cdp, `document.querySelector('${region} pre code').textContent`), 'Root\n  child\n');
    assert.equal(await evaluate(cdp, 'document.querySelectorAll(".output-result-canvas, .output-result-toolbar").length'), 0);
    await click('select[aria-label="Phase"]');
    for (const key of ['Home', 'Enter']) {
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key, windowsVirtualKeyCode: key === 'Home' ? 36 : 13 });
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key, windowsVirtualKeyCode: key === 'Home' ? 36 : 13 });
    }
    assert.match(await evaluate(cdp, `document.querySelector('[aria-label="Experiment navigation"]').textContent`), /1 \/ 2/);
    const panelWidth = () => evaluate(cdp, `document.querySelector('${region}').getBoundingClientRect().width`);
    const originalWidth = await panelWidth();
    const resize = await evaluate(cdp, `(() => { const r = document.querySelector('${region} [aria-label="Resize window width"]').getBoundingClientRect(); return {x: r.x + r.width / 2, y: r.y + r.height / 2}; })()`);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...resize, button: 'left', buttons: 1, clickCount: 1 });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: resize.x + 120, y: resize.y, button: 'left', buttons: 1 });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: resize.x + 120, y: resize.y, button: 'left', buttons: 0, clickCount: 1 });
    await waitFor(async () => await panelWidth() < originalWidth - 80);
    const resizedWidth = await panelWidth();
    await click('[aria-label="Close Markdown output"]');
    await waitForSelector(cdp, '.experiment-output-reopen');
    await click('.experiment-output-reopen');
    await waitForSelector(cdp, `${region} h1`);
    assert.ok(Math.abs(await panelWidth() - resizedWidth) < 2, 'Reopening retains the panel size');
    await captureScreenshot(cdp, { output: path.join(root, 'markdown-output.png') });
    await click('[aria-label="Experiment navigation"] button[aria-keyshortcuts="ArrowRight"]');
    await waitForSelector(cdp, '[aria-label="Output canvas"]');
    assert.equal(await evaluate(cdp, 'document.querySelectorAll(".experiment-output-panel").length'), 0);
    assert.equal(await evaluate(cdp, `document.querySelector('[aria-label="Output canvas"]').value`), 'existing-canvas');
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowLeft', code: 'ArrowLeft', windowsVirtualKeyCode: 37 });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowLeft', code: 'ArrowLeft', windowsVirtualKeyCode: 37 });
    await waitForSelector(cdp, `${region} h1`);
    assert.ok(Math.abs(await panelWidth() - resizedWidth) < 2, 'Navigation restores the panel size');
    await cdp.send('Page.enable');
    let reloaded = false;
    const offLoad = cdp.on('Page.loadEventFired', () => { reloaded = true; });
    await cdp.send('Page.reload');
    await waitFor(() => reloaded); offLoad();
    await waitForSelector(cdp, `${region} h1`);
    assert.ok(Math.abs(await panelWidth() - resizedWidth) < 2, 'Reload restores the panel size');
    const point = await evaluate(cdp, `(() => { const r = document.querySelector('${region}').getBoundingClientRect(); return {x: r.x + r.width / 2, y: r.y + r.height / 2}; })()`);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', ...point, deltaX: 0, deltaY: 600 });
    await waitFor(async () => await evaluate(cdp, `document.querySelector('${region} .experiment-output-scroll').scrollTop > 0`));
    for (const [id, selector] of [['linked-report', '.agent-markdown a'], ['text-report', '.output-markdown[data-rendered-markdown] h2'], ['tree-report', '.diagram-change-judgement table'], ['progress-report', '.few-shot-progress h2']]) {
      await cdp.send('Page.navigate', { url: `${base}/evals?judgements=&judgement=${id}` });
      await waitForSelector(cdp, `.judgements-pane .window-panel ${selector}`);
      assert.equal(await evaluate(cdp, 'document.querySelectorAll(".output-result-canvas").length'), 0);
    }
    assert.deepEqual(errors, []);
  });
  assert.equal(await readFile(savedFile, 'utf8'), before, 'Viewing must not change saved results');
  assert.equal((await (await fetch(`${endpoint}?cell=plan`)).json()).markdown, markdown);
  console.log('PASS: linked reports, pinned prompt ranges, focused canvas links, saved Markdown, shared renderer/highlighting, WindowPanel resize/close/reopen/reload, mixed output navigation, scrolling, text/structured judgement panels, immutable evidence.');
} finally {
  if (server && server.exitCode === null) { const closed = new Promise(resolve => server.once('exit', resolve)); server.kill('SIGTERM'); await closed; }
  await rm(root, { recursive: true, force: true });
}
