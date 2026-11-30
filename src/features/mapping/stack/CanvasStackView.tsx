import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { buildCanvasStack, type StackInput, type CanvasStack, type StackCanvas, type StackJump } from '../../../../domain/mapping/stack/canvasStack';
import { documentFromHistory } from '../../../../domain/core/diagrams/canvasHistory';
import { repositoryGroupId } from '../../../../domain/core/projects/projectGroup';
import type { ProjectRepresentationCatalogRecord, ProjectRepresentationRecord } from '../../../../domain/core/representations/projectCatalog';
import { DEFAULT_CELL } from '../tldraw/shapeProjection';
import './canvasStack.css';

/** World units per page pixel: a 2D canvas page pixel maps 1:1 onto its plane, scaled down for the 3D scene. */
const UNIT = 1 / 100;
const CANVAS_GAP = 6, PAD = 24;
const TRANSITION_MS = 1100;
type Camera2D = { x: number; y: number; z: number };
type Pose = { position: THREE.Vector3; target: THREE.Vector3; up: THREE.Vector3 };

type Revisions = ProjectRepresentationCatalogRecord['revisions'];
type ViewProps = {
  focusId: string; camera?: Camera2D;
  /** Measured character cell of the active 2D canvas. */
  cell?: { width: number; height: number };
  onClose: () => void; onOpen: (representationId: string) => void;
};

function groupOf(canvas: Pick<ProjectRepresentationRecord, 'repositoryId' | 'projectGroupId'>) {
  return canvas.projectGroupId ?? repositoryGroupId(canvas.repositoryId);
}

export function CanvasStackView({ catalog, focus, projectGroupId, repositoryId, loadRevisions, ...props }: Omit<ViewProps, 'focusId'> & {
  catalog?: ProjectRepresentationCatalogRecord | null;
  focus: StackInput;
  projectGroupId?: string; repositoryId?: string;
  loadRevisions: (ids: string[]) => Promise<Revisions>;
}) {
  const [inputs, setInputs] = useState<StackInput[]>();
  const [error, setError] = useState('');
  useEffect(() => {
    let cancelled = false;
    async function load() {
      const saved = catalog?.representations[focus.id];
      const peers = Object.values(catalog?.representations ?? {}).filter(r => r.id !== focus.id && r.status === 'settled'
        && r.canvasProjectId === saved?.canvasProjectId && (r.canvasProjectId || groupOf(r) === groupOf(saved ?? { projectGroupId, repositoryId })));
      const revisions = { ...catalog?.revisions };
      const missing = peers.map(r => r.currentRevisionId).filter(id => !revisions[id]);
      for (let i = 0; i < missing.length; i += 16) {
        Object.assign(revisions, await loadRevisions(missing.slice(i, i + 16)));
        if (cancelled) return;
      }
      setInputs([focus, ...peers.flatMap(r => {
        const revision = revisions[r.currentRevisionId];
        try { return revision?.content?.kind === 'canvas-history' ? [{ id: r.id, name: r.name, document: documentFromHistory(revision.content.history) }] : []; } catch { return []; }
      })]);
    }
    load().catch(reason => { if (!cancelled) setError(String(reason)); });
    return () => { cancelled = true; };
  }, [catalog, focus, projectGroupId, repositoryId, loadRevisions]);
  useEffect(() => {
    if (inputs) return;
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') props.onClose(); };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [inputs, props.onClose]);
  if (inputs) return <StackViewer {...props} focusId={focus.id} inputs={inputs} />;
  return <section className="canvas-stack canvas-stack-loading" aria-label="Canvas stack">
    <header className="canvas-stack-bar"><button type="button" onClick={props.onClose}>← Canvas</button></header>
    <p className="canvas-stack-empty" role="status">{error || 'Loading canvas stack…'}</p>
  </section>;
}

function StackViewer(props: ViewProps & { inputs: StackInput[] }) {
  const stack = useMemo(() => buildCanvasStack(props.inputs, props.focusId), [props.inputs, props.focusId]);
  const host = useRef<HTMLDivElement>(null), labelLayer = useRef<HTMLDivElement>(null);
  const api = useRef<{ view: (name: string) => void; exit: () => void } | undefined>(undefined);
  const [renderError, setRenderError] = useState('');
  const [inspect, setInspect] = useState<InspectState>();
  const close = useRef(props.onClose); close.current = props.onClose;
  const open = useRef(props.onOpen); open.current = props.onOpen;

  useEffect(() => {
    const el = host.current!, labelsEl = labelLayer.current!;
    if (!stack.canvases.some(c => c.id === props.focusId)) return;
    let scene3d: StackScene | undefined;
    const frame = requestAnimationFrame(() => {
      try {
        scene3d = new StackScene(el, labelsEl, stack, props.focusId, props.camera, props.cell?.width ? props.cell : DEFAULT_CELL, {
          inspect: setInspect, exit: () => close.current(), open: id => open.current(id) });
        api.current = scene3d;
      } catch (error) {
        setRenderError(error instanceof Error ? error.message : String(error));
      }
    });
    return () => { cancelAnimationFrame(frame); scene3d?.dispose(); api.current = undefined; };
  // The scene is rebuilt only when the stack itself changes; the 2D camera is read once, at entry.
  }, [stack, props.focusId]);

  const exit = () => { if (api.current) api.current.exit(); else close.current(); };
  useEffect(() => {
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.preventDefault(); exit(); } };
    addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  }, []);

  const levels = Array.from({ length: stack.levels }, (_, i) => i + 1);
  const focus = stack.canvases.find(c => c.id === props.focusId);
  return <section className="canvas-stack canvas-stack-viewer" style={renderError || !focus ? { opacity: 1 } : undefined} aria-label="Canvas stack">
    <div ref={host} className="canvas-stack-scene" />
    <div ref={labelLayer} className="canvas-stack-labels" aria-hidden="true" />
    <header className="canvas-stack-bar">
      <button type="button" onClick={exit} title="Back to canvas (Esc)">← Canvas</button>
      <strong>{stack.canvases.length} canvases · {stack.levels} levels · {stack.jumps.length} jumps</strong>
      <div className="canvas-stack-views" role="group" aria-label="Camera">
        {['Overview', 'Top', ...levels.map(l => 'L' + l)].map(name => <button key={name} type="button" onClick={() => api.current?.view(name)}>{name}</button>)}
      </div>
    </header>
    {renderError && <p className="canvas-stack-empty" role="alert">{renderError}</p>}
    {!focus && <p className="canvas-stack-empty">This canvas has no saved revision in the catalog yet. Save it to see its stack.</p>}
    <aside className="canvas-stack-panel" aria-live="polite">
      <Inspector state={inspect} stack={stack} />
      <dl className="canvas-stack-key">
        <dt><span className="swatch ramp" /></dt><dd>Diagram fill: jumps that start or land in it.</dd>
        <dt><span className="swatch down" /></dt><dd>Jump to a deeper level; underlined where it starts, barred where it lands.</dd>
        <dt><span className="swatch side" /></dt><dd>Jump within a level or back up.</dd>
        <dt><span className="swatch edge" /></dt><dd>Edge inside one canvas.</dd>
      </dl>
      <p className="canvas-stack-hint">Levels follow jumps from the canvases nothing jumps into. Double-click a canvas to open it.</p>
    </aside>
  </section>;
}

type InspectState = { kind: 'canvas'; canvasId: string; boxId?: string; line?: number } | { kind: 'jump'; jump: StackJump };
function Inspector({ state, stack }: { state?: InspectState; stack: CanvasStack }) {
  const byId = new Map(stack.canvases.map(c => [c.id, c]));
  if (!state) return <p className="canvas-stack-muted">Hover a line or a jump.</p>;
  if (state.kind === 'jump') {
    const { source, target } = state.jump, s = byId.get(source.canvasId)!, t = byId.get(target.canvasId)!;
    const text = (c: StackCanvas, box?: string, line?: number) => c.diagrams.find(d => d.boxId === box)?.lines[(line ?? 1) - 1]?.trim() ?? '';
    return <div><b>{s.name} → {t.name}</b>
      <pre>{text(s, source.boxId, source.line)}{'\n→ '}{text(t, target.boxId, target.line) || t.name}</pre></div>;
  }
  const c = byId.get(state.canvasId)!, d = c.diagrams.find(x => x.boxId === state.boxId);
  const jumpsOut = stack.jumps.filter(j => j.source.canvasId === c.id).length, jumpsIn = stack.jumps.filter(j => j.target.canvasId === c.id).length;
  return <div><b>{c.name}</b> <span className="canvas-stack-muted">L{c.level} · {c.diagrams.length} diagrams · {jumpsOut} out · {jumpsIn} in</span>
    {d && state.line && <pre>{d.lines[state.line - 1]?.trim() || '(blank)'}</pre>}</div>;
}

// ---- Three.js scene ---------------------------------------------------------------------------

const ease = (t: number) => t * t * (3 - 2 * t);

/** Resolves theme tokens through the DOM so composite values (hsl with calc) become plain colors. */
function tokenReader(el: HTMLElement) {
  const probe = document.createElement('span'); probe.style.display = 'none'; el.appendChild(probe);
  const read = (token: string) => { probe.style.color = `var(${token})`; return getComputedStyle(probe).color; };
  return { read, dispose: () => probe.remove() };
}

class StackScene {
  private renderer: THREE.WebGLRenderer; private scene = new THREE.Scene(); private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls; private frame = 0; private disposed = false;
  private labels: { el: HTMLElement; at: THREE.Vector3; fade: boolean }[] = [];
  private texturePlanes: { mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; pixels: number;
    draw: (pixels: number) => THREE.CanvasTexture; maxPixels: number }[] = [];
  private lastDetailCheck = 0;
  private needsRender = true;
  private fade = 0;
  private fading: THREE.Material[] = []; private pick: THREE.Object3D[] = [];
  private origin = new Map<string, THREE.Vector3>(); private overview: Pose; private entry: Pose;
  private tween?: { from: Pose; to: Pose; duration: number; elapsed: number; lastFrame?: number; fadeFrom: number; fadeTo: number; done?: () => void };
  private touch = new Map<string, number>();

  constructor(private host: HTMLElement, private labelsEl: HTMLElement, private stack: CanvasStack, private focusId: string,
    camera2d: Camera2D | undefined, private cell: { width: number; height: number }, private events: { inspect: (s?: InspectState) => void; exit: () => void; open: (id: string) => void }) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    host.appendChild(this.renderer.domElement);
    const tokens = tokenReader(host);
    this.renderer.setClearColor(new THREE.Color(tokens.read('--surface-app')));
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.05, 2000);
    for (const j of stack.jumps) for (const k of [`${j.source.canvasId}/${j.source.boxId}`, `${j.target.canvasId}/${j.target.boxId}`]) this.touch.set(k, (this.touch.get(k) ?? 0) + 1);
    this.layout(); this.build(tokens.read); tokens.dispose();
    this.resize();
    this.overview = this.overviewPose();
    this.entry = this.topDownPose(camera2d);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true; this.controls.enabled = false;
    this.apply(this.entry); this.setFade(0);
    this.animate(this.entry, this.overview, 0, 1);
    this.listen(); this.frame = requestAnimationFrame(this.loop);
  }

  // Levels stack downward; canvases on one level sit side by side, centred.
  /** Levels sit far enough apart that, from the overview angle, one level's canvases clear the next. */
  private levelGap = 14;
  private layout() {
    this.levelGap = Math.max(14, Math.max(...this.stack.canvases.map(c => this.size(c).y)) * .75);
    for (let level = 1; level <= this.stack.levels; level++) {
      const row = this.stack.canvases.filter(c => c.level === level);
      const width = row.reduce((a, c) => a + this.size(c).x, 0) + CANVAS_GAP * (row.length - 1);
      let x = -width / 2;
      for (const c of row) { const s = this.size(c); this.origin.set(c.id, new THREE.Vector3(x, -(level - 1) * this.levelGap, -s.y / 2)); x += s.x + CANVAS_GAP; }
    }
  }
  private size(c: StackCanvas) { return new THREE.Vector2(c.columns * this.cell.width * UNIT, c.rows * this.cell.height * UNIT); }
  /** Page pixels on a canvas to world coordinates on its plane. */
  private world(canvasId: string, px: number, py: number) { const o = this.origin.get(canvasId)!; return new THREE.Vector3(o.x + px * UNIT, o.y + 0.01, o.z + py * UNIT); }
  private linePoint(canvasId: string, boxId: string | undefined, line: number | undefined, column?: number) {
    const c = this.stack.canvases.find(x => x.id === canvasId)!, d = c.diagrams.find(x => x.boxId === boxId) ?? c.diagrams[0];
    if (!d) return this.world(canvasId, 0, 0);
    return this.world(canvasId, (d.column + (column ?? 0)) * this.cell.width, (d.row + (line ?? 1) - .5) * this.cell.height);
  }

  private build(read: (token: string) => string) {
    const max = Math.max(1, ...this.touch.values());
    const colors = { canvas: read('--surface-canvas'), raised: read('--surface-raised'), text: read('--text-primary'), muted: read('--text-muted'),
      border: read('--border-subtle'), edge: read('--border-strong'), down: read('--accent-primary'), side: read('--accent-secondary'),
      low: read('--treemap-loc-low'), high: read('--treemap-loc-high'), font: getComputedStyle(this.host).getPropertyValue('--font-mono') || 'monospace' };
    const maxTexture = this.renderer.capabilities.maxTextureSize, levelOf = new Map(this.stack.canvases.map(c => [c.id, c.level]));
    for (const c of this.stack.canvases) {
      const w = c.columns * this.cell.width + PAD * 2, h = c.rows * this.cell.height + PAD * 2;
      const focus = c.id === this.focusId;
      const maxPixels = Math.min(Math.ceil(1.5 * Math.max(w, h)), maxTexture, 4096);
      const draw = (pixels: number) => {
        const canvas = drawCanvas(c, this.stack.jumps, levelOf, this.touch, max, colors, pixels / Math.max(w, h), this.cell);
        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        return texture;
      };
      // A stack overview needs thumbnails. Rasterize at reading resolution only when a plane fills the viewport.
      const pixels = Math.min(maxPixels, focus ? 1024 : 512);
      const material = new THREE.MeshBasicMaterial({ map: draw(pixels), transparent: !focus, side: THREE.DoubleSide });
      material.forceSinglePass = true;
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(w * UNIT, h * UNIT), material);
      this.texturePlanes.push({ mesh: plane, pixels, draw, maxPixels });
      const o = this.origin.get(c.id)!;
      plane.rotation.x = -Math.PI / 2; plane.position.set(o.x + (w / 2 - PAD) * UNIT, o.y, o.z + (h / 2 - PAD) * UNIT);
      plane.userData = { canvasId: c.id }; this.scene.add(plane); this.pick.push(plane);
      if (!focus) this.fading.push(material);
      this.label(`${c.name}`, `L${c.level} · ${c.diagrams.length} diagrams`, new THREE.Vector3(o.x + (w / 2 - PAD) * UNIT, o.y + .3, o.z - PAD * UNIT), !focus);
    }
    const left = Math.min(...[...this.origin.values()].map(v => v.x));
    for (let l = 1; l <= this.stack.levels; l++) this.label('L' + l, '', new THREE.Vector3(left - 3, -(l - 1) * this.levelGap, 0), true, 'level');
    for (const j of this.stack.jumps) {
      const a = this.linePoint(j.source.canvasId, j.source.boxId, j.source.line, (j.source.startColumn + j.source.endColumn) / 2);
      const b = this.linePoint(j.target.canvasId, j.target.boxId, j.target.line, 0);
      const down = levelOf.get(j.target.canvasId)! > levelOf.get(j.source.canvasId)!;
      const mid = a.clone().add(b).multiplyScalar(.5); mid.y += down ? 1.5 : 4;
      const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(down ? colors.down : colors.side), transparent: true });
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 48, .05, 6, false), material);
      tube.userData = { jump: j }; this.scene.add(tube); this.pick.push(tube); this.fading.push(material);
      for (const [p, r] of [[a, .1], [b, .14]] as const) {
        const dot = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), material); dot.position.copy(p); this.scene.add(dot);
      }
    }
  }
  private refineVisibleTexture() {
    // Project the corners so an oblique or offscreen canvas does not allocate a full-size texture.
    const { clientWidth: w, clientHeight: h } = this.host;
    for (const plane of this.texturePlanes) {
      if (plane.pixels >= plane.maxPixels) continue;
      const { width, height } = plane.mesh.geometry.parameters;
      const corners = [[-1,-1], [1,-1], [-1,1], [1,1]].map(([x,y]) =>
        plane.mesh.localToWorld(new THREE.Vector3(x * width / 2, y * height / 2, 0)).project(this.camera));
      const bounds = new THREE.Box3().setFromPoints(corners);
      if (bounds.max.z < -1 || bounds.min.z > 1 || bounds.max.x < -1 || bounds.min.x > 1 || bounds.max.y < -1 || bounds.min.y > 1) continue;
      const needed = Math.max((bounds.max.x - bounds.min.x) * w, (bounds.max.y - bounds.min.y) * h) / 2 * this.renderer.getPixelRatio();
      if (needed <= plane.pixels * 1.4) continue;
      const pixels = Math.min(plane.maxPixels, 2 ** Math.ceil(Math.log2(needed)));
      const old = plane.mesh.material.map;
      plane.mesh.material.map = plane.draw(pixels);
      plane.pixels = pixels;
      old?.dispose();
      this.needsRender = true;
      break;
    }
  }
  private label(title: string, meta: string, at: THREE.Vector3, fade: boolean, kind = '') {
    const el = document.createElement('div'); el.className = 'canvas-stack-label ' + kind;
    el.innerHTML = ''; el.append(title); if (meta) { const m = document.createElement('small'); m.textContent = meta; el.append(m); }
    this.labelsEl.appendChild(el); this.labels.push({ el, at, fade });
  }

  // Camera poses ----------------------------------------------------------------------------------
  private overviewPose(): Pose {
    const box = new THREE.Box3(); for (const o of this.pick) if (o.userData.canvasId) box.expandByObject(o);
    const center = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const d = Math.max(size.x, size.z * 1.4, size.y * 1.6) * 1.05;
    return { position: center.clone().add(new THREE.Vector3(d * .5, d * .38, d * .95)), target: center, up: new THREE.Vector3(0, 1, 0) };
  }
  /** Straight down onto the focus plane, framing exactly the page rectangle the 2D canvas was showing. */
  private topDownPose(camera2d?: Camera2D): Pose {
    const { clientWidth: w, clientHeight: h } = this.host, cam = camera2d ?? { x: 0, y: 0, z: 1 };
    const center = this.world(this.focusId, -cam.x + w / (2 * cam.z), -cam.y + h / (2 * cam.z));
    const entryScale = Number(getComputedStyle(this.host).getPropertyValue('--stack-entry-scale')) || 1;
    const height = (h / (cam.z * entryScale) * UNIT) / 2 / Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2);
    return { position: center.clone().add(new THREE.Vector3(0, height, 0)), target: center, up: new THREE.Vector3(0, 0, -1) };
  }
  private levelPose(level: number): Pose {
    const box = new THREE.Box3(); for (const o of this.pick) if (o.userData.canvasId && this.stack.canvases.find(c => c.id === o.userData.canvasId)?.level === level) box.expandByObject(o);
    const center = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()), d = Math.max(size.x, size.z * 1.6) * .95;
    return { position: center.clone().add(new THREE.Vector3(0, d * .8, d * .55)), target: center, up: new THREE.Vector3(0, 1, 0) };
  }
  private current(): Pose { return { position: this.camera.position.clone(), target: this.controls.target.clone(), up: this.camera.up.clone() }; }
  private apply(p: Pose) { this.camera.position.copy(p.position); this.camera.up.copy(p.up).normalize(); this.camera.lookAt(p.target); this.controls?.target.copy(p.target); }
  private animate(from: Pose, to: Pose, fadeFrom: number, fadeTo: number, done?: () => void) {
    const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : TRANSITION_MS;
    this.controls.enabled = false; this.tween = { from, to, duration, elapsed: 0, fadeFrom, fadeTo, done };
    this.resize();
  }
  private setFade(f: number) {
    this.fade = f;
    this.host.parentElement!.style.opacity = String(Math.min(1, f * 5));
    for (const m of this.fading) { m.opacity = f; m.visible = f > 0; }
    for (const l of this.labels) if (l.fade) l.el.style.opacity = String(f);
  }
  view(name: string) {
    if (this.tween) return;
    const to = name === 'Overview' ? this.overview : name === 'Top' ? { ...this.overview, position: this.overview.target.clone().add(new THREE.Vector3(0, this.overview.position.distanceTo(this.overview.target) * 1.2, .01)) }
      : this.levelPose(Number(name.slice(1)));
    this.animate(this.current(), to, 1, 1);
  }
  exit() {
    if (this.tween?.done) return;
    if (!this.fade) { this.events.exit(); return; }
    this.tween = undefined;
    this.animate(this.current(), this.entry, this.fade, 0, () => this.events.exit());
  }

  // Loop and input ------------------------------------------------------------------------------
  private loop = (now: number) => {
    if (this.disposed) return;
    this.frame = requestAnimationFrame(this.loop);
    if (this.tween) {
      const tween = this.tween;
      // Start on a rendered frame. A shader upload or a stalled tab must not skip the camera flight.
      tween.elapsed += Math.min(50, now - (tween.lastFrame ?? now));
      tween.lastFrame = now;
      const t = tween.duration ? Math.min(1, tween.elapsed / tween.duration) : 1;
      const k = ease(t), { from, to } = tween;
      const a = from.position.clone().sub(from.target), b = to.position.clone().sub(to.target);
      const near = a.length(), far = b.length(), distance = near * Math.pow(far / near, k);
      // Move the target in proportion to the area in view as the camera pulls back.
      const travel = Math.abs(far - near) < .001 ? k : (distance - near) / (far - near);
      const target = from.target.clone().lerp(to.target, travel);
      const rotation = new THREE.Quaternion().setFromUnitVectors(a.normalize(), b.normalize());
      const offset = a.applyQuaternion(new THREE.Quaternion().slerp(rotation, k)).multiplyScalar(distance);
      this.apply({ position: target.clone().add(offset), target, up: from.up.clone().lerp(to.up, k) });
      this.setFade(this.tween.fadeFrom + (this.tween.fadeTo - this.tween.fadeFrom) * k);
      if (t === 1) {
        this.tween = undefined;
        if (tween.done) { tween.done(); return; }
        this.camera.up.set(0, 1, 0);
        this.controls.enabled = true; this.controls.update();
        this.resize();
      }
    } else {
      this.controls.update();
      if (now - this.lastDetailCheck > 250) {
        this.lastDetailCheck = now;
        this.refineVisibleTexture();
      }
      if (!this.needsRender) return;
    }
    this.needsRender = false;
    this.renderer.render(this.scene, this.camera);
    const v = new THREE.Vector3(), { clientWidth: w, clientHeight: h } = this.host;
    for (const l of this.labels) {
      v.copy(l.at).project(this.camera);
      const visible = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1; l.el.hidden = !visible;
      if (visible) l.el.style.transform = `translate(${(v.x + 1) / 2 * w}px, ${(1 - v.y) / 2 * h}px) translate(-50%, -100%)`;
    }
  };
  private ray = new THREE.Raycaster(); private pointer = new THREE.Vector2();
  private hit(event: PointerEvent | MouseEvent) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set((event.clientX - r.left) / r.width * 2 - 1, -(event.clientY - r.top) / r.height * 2 + 1);
    this.ray.setFromCamera(this.pointer, this.camera);
    return this.ray.intersectObjects(this.pick)[0];
  }
  private onMove = (event: PointerEvent) => {
    if (this.tween) return;
    const hit = this.hit(event); if (!hit) return;
    if (hit.object.userData.jump) return this.events.inspect({ kind: 'jump', jump: hit.object.userData.jump });
    const c = this.stack.canvases.find(x => x.id === hit.object.userData.canvasId)!, uv = hit.uv!;
    const px = uv.x * (c.columns * this.cell.width + PAD * 2) - PAD, py = (1 - uv.y) * (c.rows * this.cell.height + PAD * 2) - PAD;
    const col = px / this.cell.width, row = py / this.cell.height;
    const d = c.diagrams.find(x => col >= x.column && col < x.column + x.columns && row >= x.row && row < x.row + x.rows);
    this.events.inspect({ kind: 'canvas', canvasId: c.id, boxId: d?.boxId, line: d ? Math.floor(row - d.row) + 1 : undefined });
  };
  private onDouble = (event: MouseEvent) => { const id = this.hit(event)?.object.userData.canvasId; if (id && !this.tween) this.events.open(id); };
  private invalidate = () => {
    this.needsRender = true;
    this.lastDetailCheck = performance.now();
  };
  private resize = () => {
    const { clientWidth: w, clientHeight: h } = this.host; if (!w || !h) return;
    // Limit fill cost during flight, then restore display resolution for inspection.
    const ratio = this.tween ? Math.min(devicePixelRatio, 1, 1024 / Math.max(w, h)) : Math.min(devicePixelRatio, 2);
    this.renderer.setDrawingBufferSize(w, h, ratio);
    this.invalidate(); this.renderer.domElement.style.width = '100%'; this.renderer.domElement.style.height = '100%';
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  };
  private observer = new ResizeObserver(this.resize);
  private listen() {
    this.renderer.domElement.addEventListener('pointermove', this.onMove);
    this.renderer.domElement.addEventListener('dblclick', this.onDouble);
    this.controls.addEventListener('change', this.invalidate);
    this.observer.observe(this.host);
  }
  dispose() {
    this.disposed = true; cancelAnimationFrame(this.frame); this.observer.disconnect();
    this.controls.removeEventListener('change', this.invalidate); this.controls.dispose();
    this.scene.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); const m = o.material as THREE.MeshBasicMaterial; m.map?.dispose(); m.dispose(); } });
    this.renderer.dispose(); this.renderer.forceContextLoss(); this.renderer.domElement.remove(); this.labels.forEach(l => l.el.remove());
  }
}

/** Draw one canvas's ASCII at its page positions, with edges, jump spans and the jump-count fill. */
function drawCanvas(c: StackCanvas, jumps: readonly StackJump[], levelOf: Map<string, number>, touch: Map<string, number>, max: number,
  colors: Record<'canvas' | 'raised' | 'text' | 'muted' | 'border' | 'edge' | 'down' | 'side' | 'low' | 'high' | 'font', string>, scale: number,
  cell: { width: number; height: number }) {
  const { width: cw, height: ch } = cell, w = c.columns * cw + PAD * 2, h = c.rows * ch + PAD * 2;
  const el = document.createElement('canvas'); el.width = Math.ceil(w * scale); el.height = Math.ceil(h * scale);
  const g = el.getContext('2d')!; g.scale(scale, scale); g.translate(PAD, PAD);
  g.fillStyle = colors.canvas; g.fillRect(-PAD, -PAD, w, h);
  g.strokeStyle = colors.border; g.lineWidth = 2; g.strokeRect(-PAD + 1, -PAD + 1, w - 2, h - 2);
  const low = new THREE.Color(colors.low), high = new THREE.Color(colors.high);
  for (const d of c.diagrams) {
    const n = touch.get(`${c.id}/${d.boxId}`) ?? 0;
    g.fillStyle = n ? new THREE.Color().lerpColors(low, high, Math.sqrt(n / max)).getStyle() : colors.raised;
    g.globalAlpha = n ? .3 : .6; g.fillRect(d.column * cw - 6, d.row * ch - 4, d.columns * cw + 12, d.rows * ch + 8); g.globalAlpha = 1;
  }
  g.strokeStyle = colors.edge; g.globalAlpha = .6; g.lineWidth = 1.5;
  for (const e of c.edges) {
    const a = c.diagrams.find(d => d.boxId === e.source.boxId), b = c.diagrams.find(d => d.boxId === e.target.boxId); if (!a || !b) continue;
    const ax = (a.column + a.columns) * cw, ay = (a.row + (e.source.line ?? a.rows / 2) - .5) * ch, bx = b.column * cw, by = (b.row + (e.target.line ?? 1) - .5) * ch;
    g.beginPath(); g.moveTo(ax, ay); g.bezierCurveTo((ax + bx) / 2, ay, (ax + bx) / 2, by, bx, by); g.stroke();
  }
  g.globalAlpha = 1; g.textBaseline = 'middle';
  g.font = `100px ${colors.font}`; const size = 100 * cw / g.measureText('M').width;
  for (const d of c.diagrams) d.lines.forEach((line, i) => {
    g.font = `${i === 0 ? '600 ' : ''}${size}px ${colors.font}`; g.fillStyle = i === 0 ? colors.text : colors.muted;
    g.fillText(line, d.column * cw, (d.row + i + .5) * ch);
  });
  for (const j of jumps) {
    if (j.source.canvasId === c.id) { const d = c.diagrams.find(x => x.boxId === j.source.boxId); if (d) {
      g.fillStyle = levelOf.get(j.target.canvasId)! > levelOf.get(j.source.canvasId)! ? colors.down : colors.side;
      g.fillRect((d.column + j.source.startColumn - 1) * cw, (d.row + j.source.line) * ch - 3, (j.source.endColumn - j.source.startColumn + 1) * cw, 2); } }
    if (j.target.canvasId === c.id && j.target.line) { const d = c.diagrams.find(x => x.boxId === j.target.boxId); if (d) {
      g.fillStyle = colors.down; g.fillRect(d.column * cw - 10, (d.row + j.target.line - 1) * ch + 2, 4, ch - 4); } }
  }
  return el;
}
