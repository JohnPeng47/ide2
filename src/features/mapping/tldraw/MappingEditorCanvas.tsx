import { useTheme } from '../../../shared/theme/theme';
import { mappingTools, selectionTools } from './SelectionTools';
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Tldraw, react, unsafe__withoutCapture, useEditor, useQuickReactor, useValue, type Editor, type TLComponents } from 'tldraw';
import type { CanvasTransform, DiagramFocus } from '../../../../domain/core/diagrams/diagramCanvas';
import type { CanvasSession } from '../workspace/canvasSession';
import { restoreMappingCamera, saveMappingCamera } from './cameraCompatibility';
import { MappingShapeUtil } from './MappingShapeUtil';
import { MappingEditorRuntime } from './MappingEditorRuntime';
import { CanvasRuntime, CanvasRuntimeContext } from './CanvasRuntimeContext';
import { mappingShapeId } from './shapeProjection';
import { ConnectionFocusController } from './ConnectionFocusController';
import { PageLayer } from '../canvas/PageLayer';
import { ConnectionFocus } from '../canvas/ConnectionFocus';
import 'tldraw/tldraw.css';
import './mappingEditor.css';

const ContentContext = createContext<ReactNode>(null);
const shapeUtils = [MappingShapeUtil];
/** Existing application overlays share the editor's page coordinate system.
 * Camera updates touch this transform only, never application React state. */
function ApplicationOverlay() {
  const editor = useEditor(), ref = useRef<HTMLDivElement>(null);
  const children = useContext(ContentContext);
  useQuickReactor('mapping overlay camera', () => {
    const { x, y, z } = editor.getCamera();
    if (ref.current) ref.current.style.transform = `scale(${z}) translate(${x}px, ${y}px)`;
  }, [editor]);
  return <div ref={ref} className="mapping-editor-overlay diagram-canvas__surface">{children}</div>;
}
const components: TLComponents = { InFrontOfTheCanvas: ApplicationOverlay };
function MappingPageLayer({ editor, target, focus }: { editor: Editor; target: HTMLElement; focus: ConnectionFocusController }) {
  const scale = useValue('page layer scale', () => editor.getZoomLevel(), [editor]);
  const edges = useValue(focus.edges), currentNode = useValue(focus.currentNode);
  return <PageLayer target={target} scale={scale}>
    <ConnectionFocus edges={edges} currentNode={currentNode} centerEndpoint={(id, end) => focus.pan({ id, end })} />
  </PageLayer>;
}

function ToolButtons({ editor, runtime }: { editor?: Editor; runtime: CanvasRuntime }) {
  const tool = useValue('active mapping tool', () => editor?.getCurrentToolId() ?? 'select', [editor]);
  const selectTool = (id: 'select' | 'hand') => {
    runtime.gestures.cancel?.();
    editor?.setCurrentTool(id);
  };
  return <>
    <button type="button" aria-pressed={tool === 'select'} onClick={() => selectTool('select')}>Select</button>
    <button type="button" aria-pressed={tool === 'hand'} onClick={() => selectTool('hand')}>Pan</button>
  </>;
}

export function MappingEditorCanvas(props: {
  session: CanvasSession; children: ReactNode; enabled: boolean; className?: string;
  focusBox?: DiagramFocus; initialTransform?: CanvasTransform; onTransformChange?: (value: CanvasTransform) => void;
  /** Open with the content centered at full size. Content larger than the pane starts at its top-left, so its beginning is on screen. */
  centerContent?: boolean; onReady?: () => void;
}) {
  const canvasRuntime = useMemo(() => new CanvasRuntime(props.session), [props.session]);
  useLayoutEffect(() => canvasRuntime.connect(), [canvasRuntime]);
  const theme = useTheme();
  const [editor, setEditor] = useState<Editor>();
  const [pageMount, setPageMount] = useState<HTMLDivElement | null>(null);
  const connectionFocus = useMemo(() => new ConnectionFocusController(canvasRuntime), [canvasRuntime]);
  const canUndo = useValue('canvas undo available', () => canvasRuntime.canUndo.get(), [canvasRuntime]);
  const canEscape = useValue('canvas escape available', () => canvasRuntime.canEscape.get(), [canvasRuntime]);
  const transformCallback = useRef(props.onTransformChange); transformCallback.current = props.onTransformChange;
  const initial = useRef(props.initialTransform);
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!editor) return;
    canvasRuntime.editor = editor;
    const fontsChanged = () => canvasRuntime.anchors.invalidate();
    document.fonts.addEventListener('loadingdone', fontsChanged);
    editor.setCameraOptions({ zoomSteps: [.25, .5, 1, 2, 4] });
    selectionTools.set(editor, canvasRuntime.gestures);
    const runtime = new MappingEditorRuntime(editor, props.session.controller, canvasRuntime.gestures.ownership);
    // Existing application interactions own buttons, text inputs and pane bodies.
    const stopUiPointer = (event: PointerEvent) => {
      const target = event.target as Element;
      const directLabel = event.pointerType !== 'mouse' && target.closest('[data-diagram-jump-id]');
      if (!directLabel && !target.closest('[data-diagram-move-handle]') && target.closest('button,input,textarea,select,a,[contenteditable=true],[data-display-node],.window-panel')) editor.markEventAsHandled(event);
      else editor.focus();
    };
    const element = root.current!;
    element.addEventListener('pointerdown', stopUiPointer, true);
    const saved = initial.current;
    const content = props.centerContent ? editor.getCurrentPageBounds() : undefined;
    if (content) {
      const pane = element.getBoundingClientRect(), margin = 48;
      const start = (available: number, size: number) => size + margin * 2 > available ? margin : (available - size) / 2;
      editor.setCamera({ x: start(pane.width, content.w) - content.x, y: start(pane.height, content.h) - content.y, z: 1 });
    } else if (saved) editor.setCamera(restoreMappingCamera(saved));
    else {
      editor.setCamera({ x: 360, y: 100, z: 1 });
    }
    let checkpoint = props.session.controller.getSnapshot().canvasRevisionId;
    const unsubscribeCamera = props.session.controller.subscribe(() => {
      const state = props.session.controller.getSnapshot();
      if (state.canvasRevisionId === checkpoint) return;
      checkpoint = state.canvasRevisionId;
      if (state.canvas.viewport) {
        props.session.controller.captureViewCamera(state.canvas.viewport);
        editor.setCamera(restoreMappingCamera(state.canvas.viewport));
      }
    });
    const stopCamera = react('capture mapping camera', () => {
      const camera = saveMappingCamera(editor.getCamera());
      unsafe__withoutCapture(() => {
        props.session.controller.captureViewCamera(camera);
        transformCallback.current?.(camera);
      });
    });
    props.onReady?.();
    return () => { unsubscribeCamera(); document.fonts.removeEventListener('loadingdone', fontsChanged); element.removeEventListener('pointerdown', stopUiPointer, true); runtime.dispose(); selectionTools.delete(editor); stopCamera(); canvasRuntime.editor = undefined; };
  }, [editor, props.session, canvasRuntime, props.onReady]);
  useEffect(() => {
    if (!editor || !props.enabled) { canvasRuntime.clearConnectionFocus(); return; }
    return connectionFocus.listen(root.current!, editor);
  }, [connectionFocus, canvasRuntime, editor, props.enabled]);
  useEffect(() => {
    if (editor && !props.enabled) editor.blur({ blurContainer: false });
  }, [editor, props.enabled]);
  useEffect(() => {
    if (!editor || !props.enabled || !props.focusBox) return;
    let inner = 0;
    const frame = requestAnimationFrame(() => { inner = requestAnimationFrame(() => {
      const focus = props.focusBox!;
      root.current?.querySelectorAll('[data-jump-focus]').forEach(element => element.removeAttribute('data-jump-focus'));
      const targetIds = new Set(focus.contentNodeIds ?? (focus.contentNodeId ? [focus.contentNodeId] : []));
      const labels = [...root.current!.querySelectorAll<HTMLElement>('[data-content-node-id]')]
        .filter(element => targetIds.has(element.dataset.contentNodeId!) && element.dataset.displayNodeId === `grid:${focus.id}`);
      labels.forEach(label => label.setAttribute('data-jump-focus', ''));
      const search = focus.search && [...root.current!.querySelectorAll<HTMLElement>('[data-search-focus]')]
        .find(element => element.dataset.searchBox === focus.id && element.dataset.searchFocus === String(focus.serial));
      const rects = (search ? [search] : labels).map(element => element.getBoundingClientRect()).filter(rect => rect.width && rect.height);
      const rect = rects.length ? {
        x: Math.min(...rects.map(rect => rect.left)), y: Math.min(...rects.map(rect => rect.top)),
        right: Math.max(...rects.map(rect => rect.right)), bottom: Math.max(...rects.map(rect => rect.bottom))
      } : undefined;
      const bounds = editor.getShapePageBounds(mappingShapeId(`grid:${focus.id}`));
      const point = rect ? editor.screenToPage({ x: (rect.x + rect.right) / 2, y: (rect.y + rect.bottom) / 2 })
        : bounds?.center;
      if (point) {
        const viewport = root.current!.getBoundingClientRect();
        const tools = [...root.current?.closest('.mapping-viewport')?.querySelectorAll('.window-panel-tabbed, .canvas-treemap-window') ?? []]
          .map(element => element.getBoundingClientRect()).filter(rect => rect.width > 0).sort((a, b) => a.left - b.left)[0];
        // Center in the canvas space beside the visible tools; keep the explorer margin otherwise.
        const explorer = root.current?.closest('.mapping-viewport')?.querySelector('.mapping-floating-pane')?.getBoundingClientRect();
        const offset = tools?.width ? ((explorer?.right ?? viewport.left) + tools.left) / 2 - (viewport.left + viewport.width / 2) : 170;
        editor.centerOnPoint({ x: point.x - offset / editor.getZoomLevel(), y: point.y });
      }
    }); });
    return () => { cancelAnimationFrame(frame); cancelAnimationFrame(inner); };
  }, [editor, props.enabled, props.focusBox]);
  return <div ref={root} className={`${props.className ?? ''} mapping-editor-canvas`} data-diagram-canvas data-canvas-engine="tldraw"
    onWheelCapture={event => {
      if (!props.enabled || !editor) return;
      const target = event.target as Element;
      if (!target.closest('.tl-canvas') || target.closest('button,input,textarea,select,[contenteditable=true],.mapping-native-projection,.mapping-native-conversation,.mapping-native-detail')) return;
      // The SDK ignores wheels until focused. Activate before its bubble listener
      // handles this first scroll, keeping keyboard focus and panel scrolling intact.
      editor.focus({ focusContainer: false });
    }}
    onPasteCapture={event => {
      // Diagram insertion uses the application's ASCII/source-aware paste command.
      if (!(event.target as Element).closest('input,textarea,[contenteditable=true]')) event.stopPropagation();
    }}
    onDropCapture={event => {
      if (!(event.target as Element).closest('input,textarea,[contenteditable=true]')) { event.preventDefault(); event.stopPropagation(); }
    }}
    onKeyDownCapture={event => {
      const target = event.target as HTMLElement;
      if (target.closest('input,textarea,select,[contenteditable=true]')) return;
      // Let application Escape handling remove one selection instead of the SDK clearing every shape.
      if (event.key === 'Escape' && editor?.getPath().endsWith('.idle')
        && props.session.controller.getSnapshot().canvas.selection.items.length) {
        editor.markEventAsHandled(event.nativeEvent);
      }
      if ((event.ctrlKey || event.metaKey) && ['z', 'y'].includes(event.key.toLowerCase())) return;
      // Keep semantic delete cleanup and workspace transfer undo in application commands.
      if (event.key === 'Delete' || event.key === 'Backspace') {
        const nodeIds = props.session.controller.getSnapshot().canvas.selection.items.filter(item => !item.region).map(item => item.displayNodeId);
        if (nodeIds.length) {
          event.preventDefault(); event.stopPropagation();
          props.session.controller.applyUpdate(props.session.controller.getSnapshot().version, [{ method: 'delete-diagrams', nodeIds }]);
        }
      }
    }}>
    <CanvasRuntimeContext.Provider value={canvasRuntime}><ContentContext.Provider value={<>{props.children}<div ref={setPageMount} /></>}>
      <Tldraw colorScheme={theme} licenseKey={import.meta.env.VITE_TLDRAW_LICENSE_KEY} shapeUtils={shapeUtils} tools={mappingTools} components={components} hideUi onMount={setEditor} overrides={{ tools: (_editor, tools) => ({ select: tools.select, hand: tools.hand }), actions: () => ({}) }}
        // Trackpad packets can arrive more than 64 ms apart. Keep pending edge geometry
        // deferred across those gaps until the wheel gesture has settled.
        options={{ cameraMovingTimeoutMs: 250, maxShapesPerPage: 10000, createTextOnCanvasDoubleClick: false }} autoFocus={false} />
    </ContentContext.Provider></CanvasRuntimeContext.Provider>
    {pageMount && editor && props.enabled && <MappingPageLayer target={pageMount} editor={editor} focus={connectionFocus} />}
    <div className="diagram-canvas__controls" data-diagram-canvas-static-ui>
      <ToolButtons editor={editor} runtime={canvasRuntime} />
      <button type="button" disabled={!props.enabled || !canUndo} title="Undo (Ctrl+Z)" aria-keyshortcuts="Control+Z"
        onClick={() => { canvasRuntime.gestures.cancel?.(); canvasRuntime.actions?.undo(); }}>Undo</button>
      <button type="button" disabled={!props.enabled || !canEscape} title="Cancel or deselect (Esc)" aria-keyshortcuts="Escape"
        onClick={() => canvasRuntime.actions?.escape()}>Esc</button>
      <button type="button" title="Reset zoom and center diagram" onClick={() => { const bounds = editor?.getCurrentPageBounds(); if (bounds) editor?.zoomToBounds(bounds.clone().expandBy(100), { animation: { duration: 150 } }); }}>Fit canvas</button>
    </div>
  </div>;
}
