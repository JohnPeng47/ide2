import { createContext, useContext, useRef, useState, useSyncExternalStore } from 'react';
import { canvasEditViewId } from '../../../../domain/core/diagrams/canvasView';
import type { ChatCanvasEdit } from '../../../../domain/mapping/agent-chat/agentChat';
import type { MappingDocumentController } from '../../../../domain/mapping/workspace/mappingDocumentController';

export const ChatCanvasEdits = createContext<{
  controller?: MappingDocumentController; documentId?: string; persist: () => Promise<void>; openView: (id?: string) => Promise<unknown>; busy: boolean;
} | undefined>(undefined);
const noSubscription = () => () => {};

export function ChatCanvasEditActions({ edit }: { edit: ChatCanvasEdit }) {
  const canvas = useContext(ChatCanvasEdits);
  const controller = canvas?.controller;
  const snapshot = useSyncExternalStore(controller?.subscribe ?? noSubscription, () => controller?.getSnapshot());
  const sameCanvas = canvas?.documentId === edit.documentId && snapshot?.contextId === edit.contextId;
  const views = sameCanvas ? controller?.canvasViews() : undefined;
  const child = views?.saved[canvasEditViewId(edit.after)];
  const target = child?.id ?? edit.viewId;
  const elsewhere = !!views && views.activeViewId !== target;
  const targetName = target ? views?.saved[target]?.name : 'Base view';
  const undone = sameCanvas && !elsewhere && snapshot.canvasRevisionId !== edit.after && controller?.atCanvasCheckpoint(edit.before);
  const [message, setMessage] = useState(''), [error, setError] = useState(''), [pending, setPending] = useState(false);
  const saving = useRef(false);
  async function run(action: 'save' | 'undo' | 'restore' | 'open') {
    if (saving.current) return;
    saving.current = true;
    setPending(true); setMessage(''); setError('');
    try {
      if (!canvas || !controller || canvas.documentId !== edit.documentId) throw Error('Open the canvas view where this edit was made.');
      if (canvas.busy) throw Error('The canvas is busy. Try again when the current operation finishes.');
      if (action === 'open') { await canvas.openView(target); return; }
      controller.actOnCanvasEdit(edit, action);
      await canvas.persist();
      setMessage(action === 'save' ? 'Canvas view saved.' : action === 'undo' ? 'Edit undone.' : 'Edit restored.');
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setPending(false); saving.current = false; }
  }
  return <section className="agent-canvas-edit" aria-label="Canvas edit">
    <strong>{edit.label}</strong>
    <div><button type="button" disabled={pending || !!child} onClick={() => void run('save')}>{child ? 'Canvas View Saved' : 'Save Canvas View'}</button>
      <button type="button" disabled={pending || elsewhere || !!child?.archivedAt} title={elsewhere ? `Open ${targetName ?? 'the edit view'} to use Undo or Restore` : undefined} onClick={() => void run(undone ? 'restore' : 'undo')}>{undone ? 'Restore' : 'Undo'}</button>
      {elsewhere && targetName && !(target && views?.saved[target]?.archivedAt) && <button type="button" disabled={pending}
        aria-label={`Go to ${targetName}`} title={`Open ${targetName}`} onClick={() => void run('open')}>Go to {target ? 'edit view' : 'Base view'}</button>}</div>
    {error && <p role="alert">{error}</p>}{message && <small role="status">{message}</small>}
  </section>;
}
