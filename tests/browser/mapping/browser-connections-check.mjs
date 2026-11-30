// npm run build && node --import tsx tests/browser/mapping/browser-connections-check.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, readFile, writeFile } from 'node:fs/promises';
import { tmpdir, homedir } from 'node:os';
import { createServer } from 'node:net';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { seedMappingFixture } from '../support/browser-mapping-fixture.mjs';
import { canvasSaveFixture } from '../../support/mappingDiagram.ts';
import { revisionFixture } from '../../support/diagramRevisions.ts';
import { connectionContentNodes, defaultArrowAppearance } from '../../../domain/core/diagrams/diagramConnection.ts';
import { singleDiagramScene } from '../../../domain/core/diagrams/projectDiagramCanvas.ts';
const { evaluate, waitFor, waitForSelector, withHeadlessBrowser, captureScreenshot } = await import(pathToFileURL(path.join(homedir(), '.codex/skills/front-end/browser-test.mjs')).href);
async function checkConnections(nodeFocus) {
const root = await mkdtemp(path.join(tmpdir(), 'edge-focus-'));
let server;
try {
  const ascii = 'Root\n|-- Branch\n|   `-- Leaf\n`-- Footer';
  await seedMappingFixture(root, { ascii, nodes: [] });
  const catalogPath = path.join(root, '.diagrams/representations/catalog.json');
  const catalog = JSON.parse(await readFile(catalogPath, 'utf8')), scene = singleDiagramScene(ascii);
  scene.contents.overview = revisionFixture().create({ id: 'overview', revision: 0, ascii, structureKind: 'tree' }).diagram;
  scene.root.children[0].position = { column: 8, row: 8 };
  scene.root.children.push({ ...scene.root.children[0], id: 'second', position: { column: 65, row: 16 } });
  const content = scene.contents.overview.content;
  const leaf = connectionContentNodes(content).find(n => n.label === 'Leaf');
  const anchor = (box, side) => ({kind:'content-node',displayNodeId:`grid:${box}`,contentNodeId:leaf.id,revisionId:content.revisionId,side});
  const edge = {id:'route',source:anchor('overview','right'),target:anchor('second','left'),appearance:{...defaultArrowAppearance,label:'Uses'}};
  const incoming = { ...edge, id: 'incoming', source: { ...anchor('second', 'left'), contentNodeId: connectionContentNodes(content).find(n => n.label === 'Branch').id }, target: anchor('overview', 'right') };
  const outgoing = { ...edge, id: 'outgoing', target: { ...anchor('second', 'left'), contentNodeId: connectionContentNodes(content).find(n => n.label === 'Footer').id } };
  const branch = connectionContentNodes(content).find(n => n.label === 'Branch');
  const childEdge = { ...edge, id: 'branch-route', source: { ...edge.source, contentNodeId: branch.id } };
  const boxEdge = { ...incoming, id: 'whole-diagram', target: { kind: 'box', displayNodeId: 'grid:overview', side: 'right' } };
  catalog.revisions['revision-overview'].content = {kind:'canvas-history',history:canvasSaveFixture({name:'Fixture',scene,edges:nodeFocus ? [edge,incoming,outgoing,childEdge,boxEdge] : [edge]}).history};
  const original = JSON.stringify(catalog); await writeFile(catalogPath, original);
  const port = await new Promise(resolve=>{const s=createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});
  const url=`http://127.0.0.1:${port}`;
  server=spawn(process.execPath,['scripts/dev/start-server.mjs', '--http','preview','--host','127.0.0.1','--port',String(port),'--strictPort'],{env:{...process.env,NEW_DIAGRAM_PROJECT_ROOT:root,NEW_DIAGRAMS_DIR:path.join(root,'.diagrams'),NEW_DIAGRAM_AGENT:'fake'},stdio:['ignore','ignore','pipe']});
  let logs='';server.stderr.on('data',chunk=>logs+=chunk);
  await waitFor(async()=>(await fetch(url).catch(()=>null))?.ok,{timeoutMs:20000}).catch(e=>{throw Error(`${e}\n${logs}`)});
  await withHeadlessBrowser({url:`${url}/mapping?diagram=representation-overview`,width:1800,height:1100,chromePath:process.env.CHROME_PATH,arguments:['--disable-gpu','--no-sandbox']},async({cdp})=>{
    const errors=[]; await cdp.send('Runtime.enable'); await cdp.send('Page.enable');
    cdp.on('Runtime.exceptionThrown',event=>errors.push(event.exceptionDetails.exception?.description??event.exceptionDetails.text));
    cdp.on('Page.javascriptDialogOpening',()=>void cdp.send('Page.handleJavaScriptDialog',{accept:true}));
    const read=expression=>evaluate(cdp,expression);
    const key=async(key,code,value)=>{await cdp.send('Input.dispatchKeyEvent',{type:'keyDown',key,code,windowsVirtualKeyCode:value,...(key.length===1?{text:key}:{})});await cdp.send('Input.dispatchKeyEvent',{type:'keyUp',key,code,windowsVirtualKeyCode:value});};
    const clickAt = async (point, count = 1) => {
      for (let clickCount = 1; clickCount <= count; clickCount++) {
        await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', buttons: 1, clickCount });
        await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', buttons: 0, clickCount });
      }
    };
    const click=async (selector, count=1)=>clickAt(await read(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`), count);
    const camera=()=>read('document.querySelector(".diagram-canvas__surface").style.transform');
    const stableCamera=async()=>{let previous;await waitFor(async()=>{const value=await camera(),same=value===previous;previous=value;return same;});};
    const settle=()=>read('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
    const edgePoint=orientation=>read(`(()=>{const p=document.querySelector('[data-connection-id=route] .diagram-connection-hit'),m=p.getScreenCTM();const points=[...p.getAttribute('d').matchAll(/[ML]([^ML]+)/g)].map(v=>{const [x,y]=v[1].trim().split(/\\s+/).map(Number);return{x,y}});return points.slice(1).map((b,i)=>({a:points[i],b})).filter(({a,b})=>Math.hypot(a.x-b.x,a.y-b.y)>15&&(${JSON.stringify(orientation)}==='horizontal'?a.y===b.y:a.x===b.x)).sort((a,b)=>Math.hypot(b.a.x-b.b.x,b.a.y-b.b.y)-Math.hypot(a.a.x-a.b.x,a.a.y-a.b.y)).map(({a,b})=>new DOMPoint((a.x+b.x)/2,(a.y+b.y)/2).matrixTransform(m)).filter(q=>document.elementFromPoint(q.x,q.y)===p).map(q=>({x:q.x,y:q.y}))[0]})()`);
    const focused=()=>read('!!document.querySelector("[data-edge-focused=true]")');
    const highlighted = (box, line) => read(`(() => {
      const markers = document.querySelectorAll('.connection-current-node');
      if (markers.length !== 1) return false;
      const marker = markers[0], style = getComputedStyle(marker), r = marker.getBoundingClientRect();
      const label = document.querySelector('[data-native-node="grid:${box}"] [data-content-node-id][data-source-line="${line}"]').getBoundingClientRect();
      return style.fill !== 'none' && Number(style.fillOpacity) > 0 &&
        ['left', 'top', 'right', 'bottom'].every(side => Math.abs(r[side] - label[side]) < 2);
    })()`);
    const centered=(box,line=3)=>read(`(()=>{const n=document.querySelector('[data-native-node="grid:${box}"] [data-content-node-id][data-source-line="${line}"]').getBoundingClientRect(),v=document.querySelector('.mapping-editor-canvas').getBoundingClientRect();return Math.abs(n.x+n.width/2-v.x-v.width/2)<2&&Math.abs(n.y+n.height/2-v.y-v.height/2)<2})()`);
    await waitForSelector(cdp,'.diagram-connection-hit');
    await click('[title="Reset zoom and center diagram"]');
    await stableCamera();
    if (!nodeFocus) await waitFor(async()=>!!await edgePoint('horizontal'));
    assert.ok(await read(`(()=>{
      const edge=document.querySelector('.diagram-connection-hit').closest('.tl-shape');
      const diagrams=[...document.querySelectorAll('.mapping-native-diagram')].map(node=>node.closest('.tl-shape'));
      return diagrams.length>0&&diagrams.every(node=>Number(getComputedStyle(edge).zIndex)>Number(getComputedStyle(node).zIndex));
    })()`),'Edges must render above diagram shapes');
    assert.equal(await read('!!document.querySelector(".diagram-connections-panel")||[...document.querySelectorAll(".mapping-grid-tools button")].some(b=>b.textContent.startsWith("Connections"))'),false);
    if (!nodeFocus) {
    const before=await camera();await key('ArrowLeft','ArrowLeft',37);await settle();assert.equal(await camera(),before,'Unfocused arrows moved the canvas');
    const horizontal=await edgePoint('horizontal');assert.ok(horizontal);await clickAt(horizontal);await settle();
    assert.equal(await focused(), false, 'Single-clicking an edge entered jumping mode');
    await clickAt(horizontal, 2);
    await waitFor(focused);await waitForSelector(cdp,'.edge-focus-hint');
    assert.equal(await read('document.querySelectorAll("[data-edge-endpoint]").length'),2);
    assert.equal(await read('document.querySelector("[aria-keyshortcuts=ArrowLeft]")?.getAttribute("aria-keyshortcuts")'), 'ArrowLeft');
    assert.equal(await read('document.querySelector("[aria-keyshortcuts=ArrowRight]")?.getAttribute("aria-keyshortcuts")'), 'ArrowRight');
    assert.equal(await read('document.querySelector(".edge-focus-hint").textContent'), '←→');
    const beforeBrackets = await camera();
    await key('[','BracketLeft',219); await key(']','BracketRight',221); await settle();
    assert.equal(await camera(), beforeBrackets, 'Old bracket shortcuts still navigate');
    assert.equal(await read('document.querySelector(".edge-focus-hint").dataset.orientation'),'horizontal');
    await waitFor(async()=>await read(`(()=>{const r=document.querySelector('.edge-focus-hint').getBoundingClientRect();return r.bottom<${horizontal.y}&&Math.abs(r.x+r.width/2-${horizontal.x})<2})()`));
    if(process.env.EDGE_SCREENSHOT)await captureScreenshot(cdp,{output:process.env.EDGE_SCREENSHOT});
    const assertFocus = async () => {
      assert.equal(await focused(),true,'Panning cleared edge focus');
      assert.equal(await read('document.querySelectorAll("[data-edge-endpoint]").length'),2,'Panning cleared endpoint highlights');
      assert.equal(await read('document.querySelectorAll(".edge-focus-hint").length'),1);
    };
    const dragPan = async (button, point) => {
      const before = await camera(), buttons = button === 'middle' ? 4 : 1;
      await cdp.send('Input.dispatchMouseEvent',{type:'mousePressed',...point,button,buttons,clickCount:1});
      await assertFocus();
      for(let step=1;step<=5;step++)await cdp.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:point.x+step*12,y:point.y+step*5,button,buttons});
      await waitFor(async()=>await camera()!==before);
      await assertFocus();
      await cdp.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:point.x+60,y:point.y+25,button,buttons:0,clickCount:1});
      await stableCamera();await assertFocus();
    };
    const wheelBefore = await camera();
    await cdp.send('Input.dispatchMouseEvent',{type:'mouseWheel',x:1400,y:800,deltaX:60,deltaY:40});
    await waitFor(async()=>await camera()!==wheelBefore);await stableCamera();await assertFocus();
    await dragPan('middle',{x:1400,y:800});
    await cdp.send('Input.dispatchKeyEvent',{type:'keyDown',key:' ',code:'Space',windowsVirtualKeyCode:32});
    await assertFocus();
    await dragPan('left',await edgePoint('horizontal'));
    await cdp.send('Input.dispatchKeyEvent',{type:'keyUp',key:' ',code:'Space',windowsVirtualKeyCode:32});
    await click('.diagram-canvas__controls button:nth-child(2)');await assertFocus();
    await dragPan('left',{x:1400,y:800});
    await click('.diagram-canvas__controls button:first-child');await assertFocus();
    if(process.env.EDGE_SCREENSHOT)await captureScreenshot(cdp,{output:process.env.EDGE_SCREENSHOT.replace('.png','-panned.png')});
    const zoom=await read('document.querySelector(".diagram-connection-hit").getScreenCTM().a');
    await key('ArrowLeft','ArrowLeft',37);await waitFor(()=>centered('overview'));
    await waitFor(()=>highlighted('overview', 3));
    await key('ArrowRight','ArrowRight',39);await waitFor(()=>centered('second'));
    await waitFor(()=>highlighted('second', 3));
    assert.equal(await read('document.querySelector(".diagram-connection-hit").getScreenCTM().a'),zoom,'Endpoint navigation changed zoom');
    assert.equal(await focused(),true);
    await stableCamera();
    const hintSize = () => read(`(() => { const r = document.querySelector('.edge-focus-hint').getBoundingClientRect(); return [r.width, r.height]; })()`);
    const sizeBeforeZoom = await hintSize();
    await cdp.send('Input.dispatchMouseEvent',{type:'mouseWheel',x:900,y:550,deltaX:0,deltaY:-50,modifiers:2});
    await waitFor(async()=>await read('document.querySelector(".diagram-connection-hit").getScreenCTM().a') !== zoom);
    await stableCamera();
    const sizeAfterZoom = await hintSize();
    assert.ok(sizeAfterZoom.every((v,i) => Math.abs(v-sizeBeforeZoom[i]) < 1), 'Endpoint controls keep their pixel size on zoom');
    await waitFor(()=>highlighted('second', 3));
    await key('Escape','Escape',27);await waitFor(async()=>!await focused());
    assert.equal(await read('document.querySelectorAll(".edge-focus-hint,[data-edge-endpoint]").length'),0,'Escape left edge focus UI behind');
    const afterEscape=await camera();await key('ArrowLeft','ArrowLeft',37);await settle();assert.equal(await camera(),afterEscape);
    // Reset through the public canvas control before clicking another segment of the same edge.
    await click('[title="Reset zoom and center diagram"]');
    await waitFor(async()=>!!await edgePoint('vertical'));
    // Let the fit animation finish by observing stable geometry.
    await stableCamera();
    const vertical=await edgePoint('vertical');assert.ok(vertical);await clickAt(vertical, 2);await waitFor(focused);
    assert.equal(await read('document.querySelector(".edge-focus-hint").dataset.orientation'),'vertical');
    assert.ok(await read(`(()=>{const r=document.querySelector('.edge-focus-hint').getBoundingClientRect();return r.left>${vertical.x}&&Math.abs(r.y+r.height/2-${vertical.y})<2})()`),'Vertical hint must sit to the right');
    if(process.env.EDGE_SCREENSHOT)await captureScreenshot(cdp,{output:process.env.EDGE_SCREENSHOT.replace('.png','-vertical.png')});
    await clickAt(vertical, 2);await waitFor(async()=>!await focused());
    assert.equal(await read('document.querySelectorAll(".edge-focus-hint,[data-edge-endpoint]").length'),0);
    await key('Enter','Enter',13);await waitFor(focused);
    await key('Enter','Enter',13);await waitFor(async()=>!await focused());
    await clickAt(vertical, 2);await waitFor(focused);
    await click('[aria-label="Filter diagrams"]');await waitFor(async()=>!await focused());
    const beforeTyping=await camera();await key('[','BracketLeft',219);await key(']','BracketRight',221);
    await key('ArrowLeft','ArrowLeft',37);await key('ArrowRight','ArrowRight',39);await settle();
    assert.equal(await camera(),beforeTyping,'Arrow keys in a text input moved the canvas');
    assert.ok(await read(`document.querySelector('[aria-label="Filter diagrams"]').value.includes('[]')`));

    await click('[title="Reset zoom and center diagram"]');
    await stableCamera();
    await clickAt(await edgePoint('horizontal'), 2);
    await waitFor(focused);
    const boxCorner = await read(`(() => { const r = document.querySelector('[data-grid-box="overview"]').getBoundingClientRect();
      return { x: r.right - 3, y: r.bottom - 4 }; })()`);
    const sourceMarker = () => read(`(() => { const r = document.querySelector('[data-edge-endpoint="source"]')?.getBoundingClientRect();
      const label = document.querySelector('[data-native-node="grid:overview"] [data-content-node-id][data-source-line="3"]').getBoundingClientRect();
      return { marker: r?.left, label: label.left }; })()`);
    const initial = await sourceMarker();
    await cdp.send('Input.dispatchMouseEvent', { type:'mouseMoved', ...boxCorner });
    await cdp.send('Input.dispatchMouseEvent', { type:'mousePressed', ...boxCorner, button:'left', buttons:1, clickCount:1 });
    for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchMouseEvent', {
      type:'mouseMoved', x:boxCorner.x + 8*i, y:boxCorner.y + 3*i, button:'left', buttons:1,
    });
    await waitFor(async () => {
      const moved = await sourceMarker();
      return Math.abs(moved.label - initial.label) > 40 && Math.abs(moved.marker + 3 - moved.label) < 1;
    }, { message: 'Focused endpoint follows the live shape during a drag' });
    await cdp.send('Input.dispatchMouseEvent', { type:'mouseReleased', x:boxCorner.x + 80, y:boxCorner.y + 30, button:'left', buttons:0, clickCount:1 });
    }
    if (nodeFocus) {
    const leafSelector = '[data-native-node="grid:overview"] [data-content-node-id][data-source-line="3"]';
    await click(leafSelector);await settle();
    assert.equal(await focused(), false, 'Single-clicking a node entered jumping mode');
    await click(leafSelector, 2);
    await waitFor(async()=>await read('document.querySelectorAll("[data-edge-focused=true]").length')===3);
    await waitFor(()=>highlighted('overview', 3));
    assert.equal(await read('document.querySelectorAll(".edge-focus-hint").length'),3,'Node click must expose all connected edge controls');
    assert.ok(await read(`(()=>{const hints=[...document.querySelectorAll('.edge-focus-hint')].map(node=>node.getBoundingClientRect());
      return hints.every((a,i)=>hints.slice(i+1).every(b=>a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top));})()`),
      'Connected edge controls must not overlap');
    if(process.env.EDGE_SCREENSHOT)await captureScreenshot(cdp,{output:process.env.EDGE_SCREENSHOT.replace('.png','-node.png')});
    const nodeZoom=await read('document.querySelector(".diagram-connection-hit").getScreenCTM().a');
    const step = async (direction, box, line) => {
      const right = direction === 'right';
      await key(right ? 'ArrowRight' : 'ArrowLeft', right ? 'ArrowRight' : 'ArrowLeft', right ? 39 : 37);
      await waitFor(() => centered(box, line), { message: `Expected ${direction} to center ${box} line ${line}` });
      await waitFor(() => highlighted(box, line), { message: `Expected one highlight on ${box} line ${line}` });
    };
    const stroke = id => read(`getComputedStyle(document.querySelector('[data-connection-id="${id}"] g path')).stroke`);
    const incomingColor = await stroke('incoming'), outgoingColor = await stroke('outgoing');
    assert.equal(incomingColor, 'rgb(177, 99, 206)');
    assert.equal(outgoingColor, 'rgb(223, 136, 53)');
    assert.equal(await stroke('route'), outgoingColor);
    for (const line of [3, 2, 4]) {
      await step('right', 'second', line);
      await step('right', 'overview', 3);
    }
    await step('right', 'second', 3);
    await step('left', 'overview', 3);
    await step('left', 'second', 4);
    assert.equal(await read('document.querySelector(".diagram-connection-hit").getScreenCTM().a'),nodeZoom);
    await click('[data-focused-edge="route"] [aria-label="Focus source node"]');await waitFor(()=>centered('overview'));
    await waitFor(()=>highlighted('overview', 3));
    await key('Enter','Enter',13);
    await waitFor(async()=>await read('document.querySelectorAll("[data-edge-focused=true]").length')===5);
    await step('left', 'second', 3);
    await step('right', 'overview', 3);
    await stableCamera();
    await click(leafSelector, 2);await waitFor(focused);
    // Clicking another label with no connections clears the previous highlights.
    await click('[data-native-node="grid:overview"] [data-content-node-id][data-source-line="4"]');
    await waitFor(async()=>!await focused());
    await click(leafSelector, 2);await waitFor(focused);
    await key('Escape','Escape',27);await waitFor(async()=>!await focused());
    assert.equal(await read('document.querySelectorAll(".connection-current-node,.edge-focus-hint,[data-edge-endpoint]").length'),0);

    // Find exposed diagram whitespace, avoiding routed paths covering the root row.
    const diagramPoint = await read(`(() => {
      const pre = document.querySelector('[data-native-node="grid:overview"] pre');
      const r = pre.getBoundingClientRect();
      const labels = [...pre.querySelectorAll('[data-content-node-id]')].map(el => el.getBoundingClientRect());
      for (let y = r.top + 3; y < r.bottom; y += 4) {
        for (let x = r.left + 3; x < r.right; x += 4) {
          const hit = document.elementFromPoint(x, y);
          if (pre.contains(hit) && !labels.some(l => x >= l.left && x <= l.right && y >= l.top && y <= l.bottom)) return { x, y };
        }
      }
    })()`);
    assert.ok(diagramPoint, 'Expected clickable whitespace inside the diagram');
    await clickAt(diagramPoint);await settle();
    assert.equal(await focused(), false, 'Single-clicking a diagram entered jumping mode');
    await clickAt(diagramPoint, 2);
    await waitFor(async()=>await read('document.querySelectorAll("[data-edge-focused=true]").length')===5);
    assert.equal(await stroke('whole-diagram'), incomingColor);
    assert.equal(await stroke('branch-route'), outgoingColor);
    // The external overview visits Leaf, Branch and Footer exactly once.
    for (const line of [3, 2, 4]) await step('right', 'second', line);
    // Branch precedes Leaf in diagram order despite its later edge creation.
    await step('right', 'second', 3);
    await step('right', 'overview', 2);
    for (const line of [3, 2, 4]) {
      await step('right', 'second', line);
      await step('right', 'overview', 3);
    }
    await step('right', 'second', 3);
    await step('left', 'overview', 3);
    // Enter on the remote Leaf adopts the second diagram. It is the same content
    // revision as overview, so reversing the colors also verifies instance identity.
    await step('right', 'second', 3);
    await key('Enter','Enter',13);
    await waitFor(async()=>await stroke('route')===incomingColor && await stroke('incoming')===outgoingColor);
    assert.ok(await centered('second', 3));
    const origin = () => read(`[...document.querySelectorAll('.diagram-content-node[aria-current=location]')].map(el=>[el.dataset.displayNodeId,el.dataset.sourceLine])`);
    assert.deepEqual(await origin(), [['grid:second', '3']]);
    await step('right', 'overview', 2);
    assert.deepEqual(await origin(), [['grid:second', '3']]);
    if (process.env.EDGE_SCREENSHOT) await captureScreenshot(cdp, { output: process.env.EDGE_SCREENSHOT.replace('.png', '-current.png') });
    await step('left', 'second', 3);
    await step('left', 'overview', 3);
    // The reverse handoff resumes at the local half of the same route in overview.
    await key('Enter','Enter',13);
    await waitFor(async()=>await stroke('route')===outgoingColor);
    assert.deepEqual(await origin(), [['grid:overview', '3']]);
    await step('right', 'second', 2);
    await key('Enter','Enter',13);
    await waitFor(async()=>await stroke('route')===incomingColor);
    await step('right', 'overview', 1);
    // A box target renders on Root, but Enter centers the diagram and starts at its first stop.
    await key('Enter','Enter',13);
    await waitFor(async()=>await stroke('route')===outgoingColor);
    assert.deepEqual(await origin(), []);
    assert.equal(await read('document.querySelectorAll(".connection-current-node").length'),0);
    await waitFor(()=>read(`(() => {
      const box = document.querySelector('[data-grid-box="overview"]').getBoundingClientRect();
      const viewport = document.querySelector('.mapping-editor-canvas').getBoundingClientRect();
      return Math.abs(box.x + box.width/2 - viewport.x - viewport.width/2) < 2 &&
        Math.abs(box.y + box.height/2 - viewport.y - viewport.height/2) < 2;
    })()`));
    await step('right', 'second', 3);
    assert.equal(await read('document.querySelector(".diagram-connection-hit").getScreenCTM().a'),nodeZoom);
    await key('Escape','Escape',27);await waitFor(async()=>!await focused());

    // A freshly clicked node can also be the stationary starting point in its parent.
    await click('[data-native-node="grid:second"] [data-content-node-id][data-source-line="3"]', 2);
    await waitFor(async()=>await read('document.querySelectorAll("[data-edge-focused=true]").length')===2);
    await key('Enter','Enter',13);
    await waitFor(async()=>await read('document.querySelectorAll("[data-edge-focused=true]").length')===5);
    await step('left', 'overview', 3);
    }
    assert.equal(await readFile(catalogPath,'utf8'),original,'Edge focus changed the saved diagram');
    assert.deepEqual(errors,[]);
    console.log(nodeFocus ? 'PASS: diagram and node double-clicks start traversal, and one highlight follows the current node through jumps and perspective changes.' : 'PASS: edge toggle, endpoint hints, panning, arrow navigation, text input and unchanged diagram.');
  });
}finally{if(server&&server.exitCode===null){server.kill('SIGTERM');await new Promise(resolve=>server.once('exit',resolve));}await rm(root,{recursive:true,force:true});}

}
await checkConnections(false);
await checkConnections(true);
