// Profile sustained native camera movement against an isolated copy of saved canvases.
// PAN_STORE is required. PAN_DIAGRAM selects a document; otherwise use the saved active canvas.
// PAN_INPUT is middle (default), hand, or wheel. Set PAN_REPORT to keep traces.
// PAN_MODE=dev profiles source modules, otherwise use npm run build first.
import { cp, mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import assert from 'node:assert/strict';

if (!process.env.PAN_STORE) throw Error('Set PAN_STORE to the saved canvas directory to copy');
const input = process.env.PAN_INPUT ?? 'middle';
assert.ok(['middle', 'hand', 'wheel'].includes(input), 'PAN_INPUT must be middle, hand, or wheel');
const root = await mkdtemp(path.join(tmpdir(), 'mapping-native-pan-'));
const output = process.env.PAN_REPORT ?? path.join(root, 'report');
let server, browser;
try {
  await cp(process.env.PAN_STORE, path.join(root, 'store'), {recursive:true});
  await mkdir(output, {recursive:true});
  const port = await new Promise(resolve => { const socket=createServer(); socket.listen(0,'127.0.0.1',()=>{const port=socket.address().port;socket.close(()=>resolve(port));}); });
  const url=`http://127.0.0.1:${port}`;
  server=spawn(process.execPath,['scripts/dev/start-server.mjs', '--http',...(process.env.PAN_MODE==='dev'?[]:['preview']),'--host','127.0.0.1','--port',String(port),'--strictPort'],
    {env:{...process.env,NEW_DIAGRAM_PROJECT_ROOT:root,NEW_DIAGRAMS_DIR:path.join(root,'store')},stdio:['ignore','ignore','pipe']});
  let serverErrors='';server.stderr.on('data',chunk=>serverErrors+=chunk);
  const deadline = Date.now() + 30_000;
  while (!(await fetch(url).catch(() => null))?.ok) {
    if (server.exitCode !== null || Date.now() >= deadline) throw Error(`Preview unavailable: ${serverErrors}`);
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1800, height: 1100 } });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Runtime.enable');await cdp.send('Network.enable');await cdp.send('Profiler.enable');
  const errors=[],requests=[];
  cdp.on('Runtime.exceptionThrown',e=>errors.push(e.exceptionDetails));
  cdp.on('Network.requestWillBeSent',e=>{if(e.request.url.includes('/api/'))requests.push({url:e.request.url,time:e.timestamp});});
  const canvasUrl = new URL('/mapping', url);
  if (process.env.PAN_DIAGRAM) canvasUrl.searchParams.set('diagram', process.env.PAN_DIAGRAM);
  await page.goto(canvasUrl.href);
  await page.locator('.mapping-document-view:visible [data-native-node^="grid:"] pre').first().waitFor({state: 'attached', timeout: 60_000});
  await page.evaluate(() => document.fonts.ready);
  if (process.env.PAN_FIT) await page.getByRole('button', { name: 'Fit canvas', exact: true }).click();

  if (input === 'hand') await page.getByRole('button', { name: 'Pan', exact: true }).click();
  const button = input === 'middle' ? 'middle' : 'left';
  const buttons = input === 'middle' ? 4 : 1;
  const surface='.mapping-document-view:not([hidden]) .mapping-editor-overlay';
  const read=()=>page.evaluate(`(()=>{const m=new DOMMatrixReadOnly(getComputedStyle(document.querySelector('${surface}')).transform);return{x:m.e,y:m.f,z:m.a}})()`);
  const runs=[];
  for(let trial=0;trial<3;trial++){
    // Let startup/previous autosave finish before the measured interaction.
    await new Promise(resolve=>setTimeout(resolve,1500));
    await cdp.send('Profiler.start');
    await page.evaluate(`(()=>{const p=window.__panPerf={frames:[],tasks:[],last:performance.now(),start:performance.now()};p.observer=new PerformanceObserver(l=>p.tasks.push(...l.getEntries().map(e=>({start:e.startTime-p.start,duration:e.duration}))));p.observer.observe({type:'longtask'});const tick=t=>{p.frames.push({start:t-p.start,dt:t-p.last});p.last=t;p.raf=requestAnimationFrame(tick)};p.raf=requestAnimationFrame(tick)})()`);
    const before=await read(),requestStart=requests.length;
    const mouse=params=>cdp.send('Input.dispatchMouseEvent',params);
    const origin = await page.evaluate(() => {
      for (let x = 800; x < 1500; x += 50) for (let y = 240; y < 700; y += 50) {
        const el = document.elementFromPoint(x, y);
        if (el?.closest('.tl-canvas') && !el.closest('button,input,textarea,[role=button],[data-mapping-static-ui],[data-display-node]')) return { x, y };
      }
    });
    assert.ok(origin,'Unobstructed canvas gesture origin');
    await mouse({type:'mouseMoved',...origin});
    if (input !== 'wheel') await mouse({type:'mousePressed',...origin,button,buttons,clickCount:1});
    const started=performance.now();
    let midpoint, previous = origin;
    for(let i=1;i<=120;i++){
      await new Promise(resolve=>setTimeout(resolve,Math.max(0,started+i*1000/60-performance.now())));
      const angle = i / 120 * Math.PI * 2;
      const next = { x: origin.x + 180 * Math.sin(angle), y: origin.y + 120 * (1 - Math.cos(angle)) };
      if (input === 'wheel') await mouse({type:'mouseWheel', ...origin, deltaX:previous.x-next.x, deltaY:previous.y-next.y});
      else await mouse({type:'mouseMoved', ...next, button, buttons});
      previous = next;
      if(i===60) {
        midpoint=await read();
        assert.equal(midpoint.z, before.z, 'Panning preserves zoom');
      }
    }
    const held=await read();
    assert.ok(Math.abs(midpoint.y-before.y)>100, 'The gesture pans the active canvas');
    if (input !== 'wheel') await mouse({type:'mouseReleased',...origin,button,buttons:0,clickCount:1});
    const observation=await page.evaluate(`(()=>{const p=window.__panPerf;cancelAnimationFrame(p.raf);p.observer.disconnect();return{frames:p.frames,tasks:p.tasks}})()`);
    const durationMs = performance.now() - started;
    const profile=(await cdp.send('Profiler.stop')).profile;
    await writeFile(path.join(output,`pan-${trial}.cpuprofile`),JSON.stringify(profile));
    const summarize=frames=>({count:frames.length,max:Math.max(0,...frames.map(f=>f.dt)),over25:frames.filter(f=>f.dt>25).length,over50:frames.filter(f=>f.dt>50).length});
    const intervals = observation.frames.filter(f => f.dt > 0).map(f => f.dt).sort((a, b) => a - b);
    const p95FrameMs = intervals[Math.ceil(intervals.length * .95) - 1];
    const result={trial,input,before,held,durationMs,p95FrameMs,firstSecond:summarize(observation.frames.filter(f=>f.start<1000)),secondSecond:summarize(observation.frames.filter(f=>f.start>=1000)),...observation,requests:requests.slice(requestStart)};
    runs.push(result);console.log(JSON.stringify({trial,input,durationMs,p95FrameMs,firstSecond:result.firstSecond,secondSecond:result.secondSecond,tasks:observation.tasks}));
  }
  await page.screenshot({ path: path.join(output, 'canvas.png') });
  await writeFile(path.join(output,'results.json'),JSON.stringify({runs,errors},null,2));
  assert.deepEqual(errors,[]);
}finally{
  await browser?.close();
  if (server && server.exitCode === null && server.signalCode === null) {
    const exited = new Promise(resolve => server.once('exit', resolve));
    server.kill('SIGTERM');
    await exited;
  }
  await rm(root,{recursive:true,force:true});
}
