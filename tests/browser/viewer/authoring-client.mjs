// Exercise the other production entry against a disposable store.
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium, expect } from '@playwright/test';
import { preview } from 'vite';
import { seedMappingFixture } from '../support/browser-mapping-fixture.mjs';
import { compareWorkspaceFixture } from '../../support/compareWorkspace.ts';
import { WorkspaceRecordStore } from '../../../infrastructure/mapping/persistence/workspace/workspaceRecordStore.ts';

const root = await mkdtemp(path.join(tmpdir(), 'authoring-client-'));
let server, browser;
try {
  const store = path.join(root, '.diagrams');
  await seedMappingFixture(root, { ascii: 'Authoring fixture', nodes: [] });
  const { id } = JSON.parse(await readFile(path.join(store, 'project.json'), 'utf8'));
  await new WorkspaceRecordStore(store).state(id, async () => compareWorkspaceFixture(id));
  process.env.NEW_DIAGRAM_PROJECT_ROOT = root;
  process.env.NEW_DIAGRAMS_DIR = store;
  server = await preview({ preview: { host:'127.0.0.1', port:0 }, logLevel:'error' });
  const origin = 'http://127.0.0.1:' + server.httpServer.address().port;
  browser = await chromium.launch({ executablePath:process.env.CHROME_PATH || undefined });
  const page = await browser.newPage({viewport:{width:1600,height:1000}});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  // A comparison exercises API-backed reads and writes and an authoring-only route.
  await page.goto(origin + '/evals');
  await page.getByRole('button', {name:'New comparison', exact:true}).click();
  await page.getByLabel('View A', {exact:true}).selectOption({label:'CanvasDomain — First view'});
  await page.getByLabel('View B', {exact:true}).selectOption({label:'CanvasDomain — First view'});
  await page.getByRole('button', {name:'Create session', exact:true}).click();
  const pane = page.locator('[data-compare-pane="A"]');
  await expect(pane).toHaveAttribute('data-focus-diagram','grid:overview');
  await page.getByRole('button',{name:'Next',exact:true}).click();
  await expect(pane).toHaveAttribute('data-focus-diagram','grid:relationships');

  await page.goto(origin + '/mapping');
  await expect.poll(async () => {
    const response = await fetch(origin + '/api/mapping/agent/canvases');
    return (await response.json()).some(canvas => canvas.documents.length && canvas.stableWorkspaceId);
  }).toBe(true);
  const menu = page.getByRole('button', {name:'Menu',exact:true});
  const name = page.getByRole('textbox', {name:'Diagram name',exact:true});
  await menu.click();
  await name.fill('Profile verification');
  const save = page.getByRole('button', {name:'Save',exact:true});
  await Promise.all([page.waitForResponse(r => r.url().endsWith('/api/mapping/diagrams/publish') && r.ok()), save.click()]);
  await page.reload();
  await expect(page.locator('[data-grid-box="overview"]').first()).toBeAttached();
  if (!(await name.isVisible())) await menu.click();
  await expect(name).toHaveValue('Profile verification');
  assert.deepEqual(errors, []);
  console.log('PASS authoring profile: comparison creation/navigation, live canvas registration, rename/save/reload');
} finally {
  await browser?.close();
  await server?.close();
  await rm(root, {recursive:true, force:true});
}
