import type { ChatCanvasEdit } from '../../../../domain/mapping/agent-chat/agentChat';
import { isChatCanvasWrite, type CanvasCommand } from '../../../../domain/mapping/agent/contracts';
import type { MappingDocumentController } from '../../../../domain/mapping/workspace/mappingDocumentController';
import { DiagramRevisionReceiver } from '../agent/diagramRevisionReceiver';
import { CanvasViewReceiver } from '../canvas-views/canvasViewReceiver';

export interface CanvasCommandReceivers {
  requests: Map<string, unknown>;
  revisions: DiagramRevisionReceiver;
  views: CanvasViewReceiver;
}
export function canvasCommandReceivers(): CanvasCommandReceivers {
  return { requests: new Map(), revisions: new DiagramRevisionReceiver(), views: new CanvasViewReceiver() };
}
interface Stage {
  controller: MappingDocumentController;
  base: { version: number; contextId: string; canvasRevisionId: string };
  initialScene: ReturnType<MappingDocumentController['getSnapshot']>['document']['scene'];
  viewId?: string;
  receivers: CanvasCommandReceivers;
  labels: Set<string>;
  changedViews: boolean;
}

export class ChatCanvasEditReceiver {
  private stages = new Map<string, Stage>();
  private completed = new Map<string, { edit: ChatCanvasEdit | null; persist: boolean }>();

  async run(command: CanvasCommand, live: MappingDocumentController,
    apply: (controller: MappingDocumentController, staged?: CanvasCommandReceivers) => Promise<unknown>, persist: () => Promise<void>) {
    const id = command.chatTransactionId;
    if (!id) return apply(live);
    let stage = this.stages.get(id);
    if (command.method === 'finish-chat-edit') {
      if (!(command.payload as { commit: boolean }).commit) { this.stages.delete(id); return null; }
      if (!this.completed.has(id)) {
        if (!stage) throw Error('Canvas edits expired before the response completed.');
        this.stages.delete(id);
        let edit: ChatCanvasEdit | null = null;
        stage.controller.finishChatLayout(stage.initialScene);
        const changed = !stage.controller.atCanvasCheckpoint(stage.base.canvasRevisionId);
        if (changed || stage.changedViews) live.commitChatEdit(stage.controller, stage.base, stage.viewId, changed, stage.changedViews);
        if (changed) {
          edit = { before: stage.base.canvasRevisionId, after: live.getSnapshot().canvasRevisionId, contextId: stage.base.contextId,
            documentId: command.documentId!, viewId: stage.viewId, label: [...stage.labels].join(', ').slice(0, 120) || 'Canvas edit' };
        }
        this.completed.set(id, { edit, persist: changed || stage.changedViews });
        if (this.completed.size > 200) this.completed.delete(this.completed.keys().next().value!);
      }
      const receipt = this.completed.get(id)!;
      if (receipt.persist) {
        try { await persist(); }
        catch (error) { return { edit: receipt.edit, error: `The canvas changed, but saving failed. ${String(error)}` }; }
      }
      return { edit: receipt.edit };
    }
    if (this.completed.has(id)) throw Error('This canvas edit has already finished.');
    const write = isChatCanvasWrite(command);
    if (!stage && write) {
      live.settlePendingGesture();
      const { version, contextId, canvasRevisionId } = live.getSnapshot();
      stage = { controller: live.stageChatEdit(), initialScene: live.getSnapshot().document.scene, base: { version, contextId, canvasRevisionId }, viewId: live.canvasViews().activeViewId,
        receivers: canvasCommandReceivers(), labels: new Set(), changedViews: false };
      this.stages.set(id, stage);
    }
    if (!stage) return apply(live);
    const input = command.payload as { operation?: string; operations?: { method: string; nodeId?: string; collapsed?: boolean }[] } | undefined;
    if (!write && !['context', 'document-state', 'identity', 'snapshot', 'read'].includes(command.method)
      && command.method !== 'canvas-view') {
      throw Error('Finish this canvas edit response before publishing or copying its result.');
    }
    const before = stage.controller.getSnapshot().canvasRevisionId;
    const value = await apply(stage.controller, stage.receivers);
    if (command.method === 'canvas-view' && !['read', 'list'].includes(input?.operation ?? '')) stage.changedViews = true;
    if (write && stage.controller.getSnapshot().canvasRevisionId !== before) {
      const operations = input?.operations?.map(op => op.method === 'collapse'
        ? `${op.collapsed ? 'Collapse' : 'Expand'} ${op.nodeId?.replace(/^grid:/, '') ?? 'diagram'}` : op.method);
      for (const label of operations ?? [input?.operation ?? 'Edit diagrams']) stage.labels.add(label);
    }
    return value;
  }
}
