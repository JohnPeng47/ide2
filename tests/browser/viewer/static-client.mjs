import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium, expect } from '@playwright/test';
import { build } from 'vite';
import { checkConnectionNavigation } from './connection-navigation.mjs';
import { staticBoundary } from '../../../scripts/client/staticBoundary.ts';
import { buildViewer } from '../../../scripts/viewer/build.ts';

const root = await mkdtemp(path.join(tmpdir(), 'static-client-'));
const site = path.join(root, 'site');
const modules = new Set();
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const report = { status: 'running', files: {}, journeys: [], browserRequests: [], originRequests: [], forbidden: [], controls: [] };
let server, browser;
try {
  const inputDir = path.resolve(process.env.CLIENT_CANVASES || 'viewer/canvases');
  await buildViewer(inputDir, site, modules);
  report.modules = [...modules].sort();
  report.commit = execFileSync('git', ['rev-parse', 'HEAD'], {encoding:'utf8'}).trim();
  assert.deepEqual((await readdir(site)).sort(), ['assets', 'data', 'experiments', 'index.html']);
  const files = new Map();
  for (const name of ['index.html', ...(await readdir(path.join(site, 'assets'))).map(f => 'assets/' + f),
    ...(await readdir(path.join(site, 'data'))).map(f => 'data/' + f),
    ...(await readdir(path.join(site,'experiments'), {recursive:true})).filter(f => f.endsWith('.html')).map(f => 'experiments/' + f)]) {
    const body = await readFile(path.join(site, name));
    files.set('/' + name, body);
    report.files[name] = hash(body);
    if (name.startsWith('data/')) assert.ok(name.endsWith('.' + hash(body) + path.extname(name)));
  }
  report.artifactSha256 = hash(JSON.stringify(Object.entries(report.files).sort(([left], [right]) => left.localeCompare(right))));
  const catalogPath = /name="canvas-catalog" content="([^"]+)"/.exec(files.get('/index.html').toString())[1];
  const catalog = JSON.parse(files.get('/' + catalogPath));
  const expectedSlugs = [];
  for (const group of await readdir(inputDir)) {
    for (const name of await readdir(path.join(inputDir, group))) {
      if (name.endsWith('.json')) expectedSlugs.push(name.slice(0, -5));
    }
  }
  assert.deepEqual(catalog.canvases.map(c => c.slug).sort(), expectedSlugs.sort());
  const base = '/ide2/';
  function fileAt(pathname) {
    if (!pathname.startsWith(base)) return null;
    return pathname === base ? '/index.html' : '/' + pathname.slice(base.length);
  }
  const snapshot = item => JSON.parse(files.get('/' + item.snapshotUrl));
  async function checkConnectors(page, canvas) {
    const edges = canvas.edges.filter(edge => edge.path && edge.target);
    const rendered = page.locator('[data-edge]');
    await expect(rendered).toHaveCount(edges.length);
    const reference = canvas.boxes[0];
    const referenceBox = await page.locator('[data-box=' + JSON.stringify(reference.id) + ']').boundingBox();
    const scale = referenceBox.width / reference.w;
    const tips = await rendered.evaluateAll(groups => groups.map(group => {
      const arrow = group.querySelectorAll('path')[1];
      const tip = arrow.getPointAtLength(arrow.getTotalLength() / 2).matrixTransform(arrow.getScreenCTM());
      return { x: tip.x, y: tip.y };
    }));
    edges.forEach((edge, i) => {
      const x = referenceBox.x + (edge.target.x - reference.x) * scale;
      const y = referenceBox.y + (edge.target.y - reference.y) * scale;
      assert.ok(Math.hypot(tips[i].x - x, tips[i].y - y) < 2, 'Connector aligned with diagram: ' + edge.id);
    });
  }
  let catalogOverride, redirectSnapshot, corruptSnapshot;
  server = createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const file = fileAt(url.pathname);
    report.originRequests.push([req.method, url.pathname]);
    if (req.method !== 'GET' || !files.has(file)) { res.writeHead(404).end(); return; }
    if (file === redirectSnapshot) { res.writeHead(302, {location:'/api/redirect-control'}).end(); return; }
    const mime = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json', '.txt': 'text/plain' };
    res.setHeader('content-type', mime[path.extname(file)] ?? 'application/octet-stream');
    if (file === corruptSnapshot) res.end('{"version":42}');
    else if (file === '/' + catalogPath && catalogOverride) res.end(JSON.stringify(catalogOverride));
    else res.end(files.get(file));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const entryUrl = origin + base;
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  report.browser = browser.version();
  const context = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  let violations = report.forbidden;
  context.on('serviceworker', w => violations.push('service worker ' + w.url()));
  await context.routeWebSocket(/.*/, socket => {
    violations.push('socket ' + socket.url());
    socket.close();
  });
  await context.route(/^https?:/, route => {
    const request = route.request(), url = new URL(request.url());
    report.browserRequests.push([request.method(), url.pathname, request.resourceType()]);
    const file = fileAt(url.pathname);
    if (url.origin !== origin || !files.has(file) || request.method() !== 'GET' ||
        ['eventsource', 'ping'].includes(request.resourceType())) {
      violations.push(request.method() + ' ' + url.href);
      return route.abort();
    }
    return route.continue();
  });
  await context.addInitScript(() => {
    localStorage.setItem('clientProfile', 'authoring');
    window.canvasReactCommits = 0;
    window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
      supportsFiber: true,
      inject: () => 1,
      onCommitFiberRoot: () => { window.canvasReactCommits++; },
    };
  });
  await page.goto(entryUrl + '?profile=authoring&api=1');
  await expect(page.getByRole('complementary', {name:'Project diagram explorer'})).toBeVisible();
  await expect(page.locator('.explorer li a')).toHaveCount(expectedSlugs.length);
  await expect(page.locator('[data-box]').first()).toBeAttached();
  await page.getByRole('link', {name:'Experiments', exact:true}).click();
  await expect(page.getByRole('heading', {level:1})).toHaveText('From a repository tree to a focused canvas');
  const chapters = page.locator('h2 a');
  await expect(chapters).toHaveCount(10);
  for (const href of await chapters.evaluateAll(links => links.map(a => a.href))) {
    await page.goto(href);
    const sample = page.locator('tbody a').first();
    await sample.click();
    await expect(page.locator('pre').first()).toBeVisible();
    await expect(page.locator('script, form, iframe')).toHaveCount(0);
    await page.getByRole('link', {name:'Experiment overview',exact:true}).click();
  }
  await page.getByRole('link', {name:'Canvas',exact:true}).click();
  report.journeys.push('ten experiment chapters and their archived output');
  const entry = catalog.canvases[0], initial = snapshot(entry);
  if (initial.evidence) {
    report.journeys.push(...await checkConnectionNavigation(page, entryUrl + '?canvas=' + entry.slug, initial));
    const unconnected = initial.evidence.ranges.find(r => !initial.edges.some(e => [e.from,e.to].some(t => t?.diagram === r.diagram && t.node === r.node)));
    assert.ok(unconnected, 'A source-mapped label without connections exercises the double-click fallback');
    await page.goto(entryUrl + '?' + new URLSearchParams({canvas:entry.slug, diagram:unconnected.diagram, node:unconnected.node}));
    const label = page.locator('[data-box=' + JSON.stringify(unconnected.diagram) + '] [data-viewer-node=' + JSON.stringify(unconnected.node) + ']').first();
    await label.dblclick();
    await expect(page.locator('.source-reader')).toHaveCount(0);
    await label.click();
    await expect(page.locator('.source-reader')).toBeVisible();
    await page.getByRole('button',{name:'Close source'}).click();
    report.journeys.push('source stays closed on double-click');

    await page.getByRole('button', {name:'Stats',exact:true}).click();
    await expect(page.getByLabel('Source line treemap')).toBeVisible();
    await page.getByLabel('Canvas stat', {exact:true}).selectOption('percent');
    for (const w of initial.evidence.workloads) {
      await page.getByLabel('Test workload').selectOption(w.id);
      await expect(page.locator('.explorer .result-list button').first()).toBeVisible();
    }
    await page.getByLabel('Canvas stat', {exact:true}).selectOption('source');
    async function checkStatLabels() {
      const labels = await page.locator('.node-mark').evaluateAll(marks => marks.map(mark => {
        const walker = document.createTreeWalker(mark, NodeFilter.SHOW_TEXT);
        const first = walker.nextNode();
        if (!first) throw Error('Stat color was drawn independently of its label');
        let last = first, next;
        while ((next = walker.nextNode())) last = next;
        const text = document.createRange();
        text.setStart(first, 0);
        text.setEnd(last, last.length);
        const ink = text.getBoundingClientRect(), shade = mark.getBoundingClientRect();
        const error = Math.max(...['left','right','top','bottom'].map(side => Math.abs(ink[side]-shade[side])));
        return { box: mark.closest('[data-box]').dataset.box, node: mark.dataset.viewerNode, label: text.toString(), error };
      }));
      const measured = new Set(Object.keys(initial.evidence.source));
      const actual = new Map();
      for (const {box, node, label, error} of labels) {
        const key = JSON.stringify([box,node]);
        assert.ok(measured.has(key), 'Colored a node without a measurement');
        assert.ok(error < 1, 'Misaligned stat label: '+label+' ('+error+'px)');
        actual.set(key, [...actual.get(key) ?? [], label]);
      }
      assert.deepEqual(new Set(actual.keys()), measured);
      for (const [key, parts] of actual) {
        const [box, node] = JSON.parse(key);
        assert.equal(parts.join('\n'), initial.boxes.find(b => b.id === box).labels[node]);
      }
    }
    await checkStatLabels();
    const fontOverride = await page.addStyleTag({content:'.published-box pre {font:16px/21px monospace; letter-spacing:.3px}'});
    for (const name of ['Zoom in', 'Zoom out', 'Fit']) {
      await page.getByRole('button', {name, exact:true}).click();
      await checkStatLabels();
    }
    await fontOverride.evaluate(el => el.remove());
    report.journeys.push('Stats colors align with label text across fonts and zooms');
    await page.locator('.explorer .result-list button').first().click();
    await page.getByRole('button', {name:'Source',exact:true}).click();
    await expect(page.locator('.mapped-line').first()).toBeVisible();
    const rangeSelect = page.getByLabel('Mapped source range');
    const rangeOptions = rangeSelect.locator('option:not([disabled])');
    const picked = await rangeOptions.last().getAttribute('value');
    await rangeSelect.selectOption(picked);
    await expect(page.locator('.mapped-line').first()).toBeVisible();
    const filePath = await page.getByLabel('Source file', {exact:true}).inputValue();
    const lineCount = initial.evidence.files.find(f=>f.path===filePath).lines;
    await expect(page.locator('[data-source-line]')).toHaveCount(lineCount);
    await page.getByRole('button', {name:'Close source'}).click();
    await page.getByRole('button', {name:'Source',exact:true}).click();
    await expect(rangeSelect).toHaveValue(picked);
    await page.getByRole('button', {name:'Close source'}).click();
    await page.keyboard.press('Control+f');
    const term = initial.boxes.flatMap(b=>b.rows).find(row=>row.length).map(r=>typeof r==='string'?r:r.text).join('');
    await page.getByLabel('Search diagram text').fill(term);
    await page.locator('.explorer .result-list button').first().click();
    await expect(page.locator('.matched-row')).toBeAttached();
    await page.keyboard.press('Control+Shift+f');
    await expect(page.getByLabel('Search diagram text')).toBeFocused();
    await page.getByRole('button',{name:'Connections',exact:true}).click();
    await page.locator('.explorer .result-list button').first().click();
    await page.getByRole('button',{name:/Focus target node/}).click();
    await expect(page.locator('.selected-box')).toBeAttached();
    const world = page.locator('.published-world');
    const transform = () => world.evaluate(el => el.style.transform);
    const centered = await transform();
    await page.locator('.surface').focus();
    await page.keyboard.press('ArrowDown');
    const panned = await transform();
    assert.notEqual(centered, panned);
    const endpointUrl = page.url();
    await page.goBack();
    await expect.poll(() => page.url()).not.toBe(endpointUrl);
    await page.goForward();
    await expect.poll(() => page.url()).toBe(endpointUrl);
    await expect.poll(transform).toBe(panned);
    report.journeys.push('stats workloads', 'pinned source', 'search to line', 'connection endpoint', 'panned history entry');
  }
  await page.keyboard.press('Control+s');
  await expect(page.getByRole('button', {name:'Save',exact:true})).toHaveCount(0);
  await expect(page.locator('.mapping-poc-shell')).toHaveCount(0);
  report.journeys.push('discovery');
  for (const item of catalog.canvases) {
    const start = report.browserRequests.length;
    await page.goto(entryUrl + '?canvas=' + item.slug);
    await expect(page.getByRole('heading', { name: item.title, exact: true })).toBeVisible();
    await expect(page.locator('[data-box]').first()).toBeAttached();
    await page.getByRole('button', { name:'Fit', exact:true }).click();
    const sample = snapshot(item).boxes.find(b => b.rows.flat().some(run => (typeof run === 'string' ? run : run.text).trim()));
    assert.ok(sample, 'Fixture must contain public diagram text');
    const box = page.locator('[data-box=' + JSON.stringify(sample.id) + ']');
    const line = sample.rows.flat().map(run => typeof run === 'string' ? run : run.text).find(t => t.trim());
    await expect(box).toContainText(line.trim());
    await checkConnectors(page, snapshot(item));
    assert.deepEqual(report.browserRequests.slice(start).filter(([,p]) => p.startsWith(base + 'data/canvas.')).map(([,p]) => p), [base + item.snapshotUrl]);
    report.journeys.push(item.slug);
  }
  // Use a published node link with a known anchor and check the camera in DOM coordinates.
  const linked = catalog.canvases.find(item => snapshot(item).boxes.some(b => b.rows.flat().some(r => r.links?.some(l => l.slug && l.node))));
  const source = linked ?? catalog.canvases[0];
  const from = snapshot(source).boxes.find(b => linked
    ? b.rows.flat().some(r => r.links?.some(l => l.slug && l.node))
    : Object.keys(b.anchors ?? {}).length);
  assert.ok(from, 'Publication has a diagram with a named anchor');
  const target = linked ? from.rows.flat().flatMap(r => r.links ?? []).find(l => l.slug && l.node)
    : { slug: source.slug, diagram: from.id, node: Object.keys(from.anchors)[0] };
  await page.goto(entryUrl + '?' + new URLSearchParams({canvas: source.slug, diagram: from.id}));
  const href = '?' + new URLSearchParams({canvas: target.slug, diagram: target.diagram, node: target.node});
  if (linked) await page.locator('a').filter({visible:true}).and(page.locator('[href=' + JSON.stringify(href) + ']')).first().click();
  else await page.goto(entryUrl + href);
  await page.waitForURL(url => url.searchParams.get('node') === target.node);
  const dest = snapshot(catalog.canvases.find(item => item.slug === target.slug));
  const model = dest.boxes.find(b => b.id === target.diagram);
  const rect = model.anchors[target.node];
  const box = page.locator('[data-box=' + JSON.stringify(target.diagram) + ']');
  const surface = page.locator('.surface');
  const bounds = await surface.boundingBox();
  await expect.poll(async () => {
    const b = await box.boundingBox();
    if (!b || !bounds) return false;
    const scale = b.width / model.w;
    const x = b.x + (rect.x + rect.w / 2) * scale, y = b.y + (rect.y + rect.h / 2) * scale;
    return Math.abs(x - bounds.x - bounds.width / 2) < 5 && Math.abs(y - bounds.y - bounds.height / 2) < 5;
  }).toBe(true);
  const beforeGesture = report.browserRequests.length;
  const commitsBeforeGesture = await page.evaluate(() => window.canvasReactCommits);
  assert.ok(commitsBeforeGesture > 0, 'React commit instrumentation observed the initial mount');
  const before = await box.boundingBox();
  await page.mouse.move(bounds.x + 200, bounds.y + 200);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 300, bounds.y + 260, {steps: 12});
  await page.mouse.up();
  await expect.poll(async () => Math.abs((await box.boundingBox()).x - before.x)).toBeGreaterThan(50);
  await checkConnectors(page, dest);
  await page.getByRole('button', {name:'Zoom in', exact:true}).click();
  await expect.poll(async () => (await box.boundingBox()).width).toBeGreaterThan(before.width + 1);
  await page.getByRole('button', {name:'Fit', exact:true}).click();
  await expect.poll(async () => {
    const b = await box.boundingBox(), scale = b.width / model.w;
    return dest.boxes.every(other => {
      const x = b.x + (other.x - model.x) * scale, y = b.y + (other.y - model.y) * scale;
      return x >= bounds.x - 2 && y >= bounds.y - 2 && x + other.w * scale <= bounds.x + bounds.width + 2 && y + other.h * scale <= bounds.y + bounds.height + 2;
    });
  }).toBe(true);
  // Exercise the browser's autosave/reconnect window without slowing every canvas open.
  await page.clock.install();
  await page.clock.fastForward(60000);
  assert.equal(report.browserRequests.length - beforeGesture, 0);
  assert.equal(await page.evaluate(() => window.canvasReactCommits), commitsBeforeGesture, 'Camera interaction must not commit React updates');
  await page.goBack();
  await expect(page.getByRole('heading', { name: source.title })).toBeVisible();
  await page.goForward(); await page.reload();
  await expect(box).toBeAttached();
  await page.setViewportSize({width: 390, height: 844});
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
  await page.getByRole('button', {name: 'Fit', exact:true}).click();
  const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints});
  const mobileStart = await box.boundingBox();
  await touch('touchStart', [{id:1, x:100, y:220}]);
  await touch('touchMove', [{id:1, x:150, y:250}]);
  await touch('touchEnd', []);
  await expect.poll(async () => (await box.boundingBox()).x - mobileStart.x).toBeGreaterThan(45);
  await touch('touchStart', [{id:1, x:120, y:320}, {id:2, x:200, y:320}]);
  await touch('touchMove', [{id:1, x:80, y:320}, {id:2, x:240, y:320}]);
  await touch('touchEnd', []);
  await expect.poll(async () => (await box.boundingBox()).width / mobileStart.width).toBeGreaterThan(1.8);
  await checkConnectors(page, dest);
  await cdp.detach();
  await page.goto(entryUrl + '?' + new URLSearchParams({canvas: target.slug, diagram: model.id, line: '99999'}));
  await expect(page.getByRole('status')).toHaveText('The linked location is unavailable in this snapshot.');
  await expect(box).toBeInViewport();
  await page.goto(entryUrl + '?canvas=unknown&profile=authoring');
  await expect(page.getByText('Canvas not found', { exact:true })).toBeVisible();
  for (const invalid of ['/api/project', 'https://invalid.example/snapshot', '../data/canvas.json']) {
    catalogOverride = { ...catalog, canvases: [{ ...source, snapshotUrl: invalid }] };
    await page.goto(entryUrl + '?canvas=' + source.slug);
    await expect(page.getByText('Canvas unavailable', {exact:true})).toBeVisible();
  }
  catalogOverride = undefined;
  redirectSnapshot = '/' + source.snapshotUrl;
  await page.goto(entryUrl + '?canvas=' + source.slug);
  await expect(page.getByText('Canvas unavailable', {exact:true})).toBeVisible();
  redirectSnapshot = undefined;
  corruptSnapshot = '/' + source.snapshotUrl;
  await page.reload();
  await expect(page.getByText('Canvas unavailable', {exact:true})).toBeVisible();
  assert.ok(await page.getByRole('link', {name:'Open Canvas Explorer'}).isVisible());
  corruptSnapshot = undefined;
  await page.close();
  assert.ok(report.originRequests.every(([method, file]) => method === 'GET' && files.has(fileAt(file))));
  assert.deepEqual(report.forbidden, []);
  assert.deepEqual(errors, []);
  report.journeys.push('node jump', 'pan', 'zoom', 'fit', 'connector alignment', 'touch pan and pinch', 'Back/Forward/reload', 'missing canvas', 'invalid catalog paths');
  // Negative controls use a disposable page after the clean journeys.
  violations = [];
  const control = await context.newPage();
  await control.goto(entryUrl);
  await control.evaluate(() => Promise.all([
    fetch('/api/control').catch(() => {}),
    new Promise(resolve => { const ws = new WebSocket(location.origin.replace('http:', 'ws:') + '/control'); ws.onclose = resolve; })
  ]));
  assert.equal(violations.length, 2);
  assert.ok(violations.some(v => v.startsWith('socket ')));
  assert.ok(violations.some(v => v.endsWith('/api/control')));
  report.controls.push(...violations);
  // Build a real lazy chunk that reaches an authoring module. The production plugin must reject it.
  const controlEntry = '\0profile-control';
  await assert.rejects(build({configFile:false, logLevel:'silent', plugins:[staticBoundary(process.cwd()), {
    name: 'profile-control', resolveId(id) { if (id === controlEntry) return controlEntry; },
    load(id) { if (id === controlEntry) return 'export const load = () => import(' + JSON.stringify(path.resolve('src/shared/http/http.ts')) + ')'; }
  }], build:{write:false, rollupOptions:{input:controlEntry}}}), /Static client imported an unapproved module: src\/shared\/http\/http.ts/);
  report.controls.push('forbidden lazy import');
  const rawFetchControl = path.resolve('src/viewer/network-control.ts');
  await assert.rejects(build({configFile:false, logLevel:'silent', plugins:[staticBoundary(process.cwd()), {
    name: 'network-control', resolveId(id) { if (id === rawFetchControl) return id; },
    load(id) { if (id === rawFetchControl) return "fetch('/api/control')"; }
  }], build:{write:false, rollupOptions:{input:rawFetchControl}}}), /Static client used fetch in src\/viewer\/network-control.ts/);
  report.controls.push('direct first-party fetch');
  // A published link must resolve before new release files become visible.
  const brokenInput = path.join(root, 'broken');
  await mkdir(path.join(brokenInput, 'control'), {recursive:true});
  if (snapshot(source).evidence) await cp(path.join(inputDir,'_sources'), path.join(brokenInput,'_sources'), {recursive:true});
  const bad = snapshot(source);
  bad.boxes[0].rows = [[{text:'Broken target', links:[{slug:'absent'}]}]];
  await writeFile(path.join(brokenInput, 'control', 'broken.json'), JSON.stringify(bad));
  await assert.rejects(buildViewer(brokenInput, site), /Broken published link/);
  assert.equal(hash(await readFile(path.join(site, 'index.html'))), report.files['index.html']);
  report.controls.push('broken link rejected before publication');
  const privateInput = { ...snapshot(source), promptStages:{draft:'PROFILE_PRIVATE_MARKER'} };
  await writeFile(path.join(brokenInput, 'control', 'broken.json'), JSON.stringify(privateInput));
  await assert.rejects(buildViewer(brokenInput, site), /Invalid publication input/);
  assert.equal(hash(await readFile(path.join(site, 'index.html'))), report.files['index.html']);
  assert.ok([...files.values()].every(bytes => !bytes.includes('PROFILE_PRIVATE_MARKER')));
  report.controls.push('private input rejected before publication');
  report.status = 'passed';
  console.log(JSON.stringify({ status: report.status, browser: report.browser, canvases: expectedSlugs.length,
    forbidden: report.forbidden, journeys: report.journeys, controls: report.controls }, null, 2));
} catch (error) {
  report.error = String(error.stack ?? error);
  throw error;
} finally {
  await browser?.close();
  if (server) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
  if (report.status !== 'passed') report.status = 'failed';
  const reportPath = process.env.CLIENT_PROFILE_REPORT ?? 'tests/browser/viewer/.results/static.json';
  await mkdir(path.dirname(reportPath), { recursive: true });
  await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n');
  await rm(root, {recursive:true, force:true});
}
