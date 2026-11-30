import { deserializeWorkspace } from '../../../../domain/mapping/workspace/mappingWorkspaceCodec';
import { normalizeRecord, recordDocument, recordsWorkspace, workspaceRecords, type WorkspaceBatch, type WorkspaceRecordState } from '../../../../domain/mapping/workspace/workspaceRecords';
import type { MappingWorkspaceSnapshot } from '../../../../domain/mapping/workspace/mappingWorkspace';

let endpoint = '';
const bodies = new Map<string, string>();
const known = new Map<string, string>();
let initialized = false;
async function fetchRecords(query: string) {
  const response = await fetch(endpoint + '?' + query, { cache: 'no-store' });
  const value = await response.json(); if (!response.ok) throw Error(value.error ?? 'Could not load storage');
  return value as WorkspaceRecordState;
}
async function readState(): Promise<WorkspaceRecordState> {
  const state = await fetchRecords('history=current');
  known.clear(); for (const [key, record] of Object.entries(state.records)) known.set(key, JSON.stringify(record));
  initialized = true;
  return state;
}
async function readDocument(projectId: string, id: string, stamp: string) {
  const state = await fetchRecords(new URLSearchParams({ document: id, stamp }).toString());
  const document = recordDocument(state.records, id);
  return { state, document: deserializeWorkspace({ schemaVersion: 3, projectId, documents: [document] }, 'current').documents[0] };
}
self.onmessage = async ({ data }: MessageEvent<{ id: number; type: string; endpoint?: string; batch?: WorkspaceBatch; documentId?: string; projectId?: string; stamp?: string; snapshot?: MappingWorkspaceSnapshot }>) => {
  try {
    endpoint = data.endpoint ?? endpoint;
    let result: unknown;
    if (data.type === 'index') {
      result = await fetchRecords('index=1');
    } else if (data.type === 'records') {
      result = await fetchRecords(new URLSearchParams({ document: data.documentId!, stamp: data.stamp! }).toString());
    } else if (data.type === 'stage-document' || data.type === 'document') {
      const { projectId, documentId, stamp } = data;
      result = await readDocument(projectId!, documentId!, stamp!);
      if (data.type === 'stage-document') {
        // Queue the complete structured clone before reporting readiness. The UI
        // can keep the message unread through a drag, or open it immediately.
        const { port1, port2 } = new MessageChannel();
        port1.postMessage(result);
        port1.close();
        self.postMessage({ id: data.id, result: port2 }, { transfer: [port2] });
        return;
      }
    } else if (data.type === 'load') {
      endpoint = data.endpoint!;
      const state = await readState();
      const workspace = recordsWorkspace(state.records);
      result = { state, workspace: workspace ? deserializeWorkspace(workspace, 'current') : null };
    } else if (data.type === 'project') {
      // A restarted worker can retry in-flight writes immediately, but must know
      // the complete key set before diffing an explicit workspace replacement.
      if (!initialized) await readState();
      const records = workspaceRecords(deserializeWorkspace(data.snapshot));
      result = [...Object.entries(records).filter(([key, value]) => JSON.stringify(value) !== known.get(key)).map(([key, value]) => ({ key, value })),
        ...[...known.keys()].filter(key => !Object.hasOwn(records, key)).map(key => ({ key, delete: true }))];
    } else {
      const batch = data.batch!;
      let body = bodies.get(batch.requestId);
      if (!body) {
        body = JSON.stringify({ ...batch, changes: batch.changes.map(c => 'value' in c ? { ...c, value: normalizeRecord(c.key, c.value) } : c) });
        bodies.set(batch.requestId, body);
      }
      const response = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body });
      result = await response.json();
      if (!response.ok) {
        // A server/transport failure can happen after publication. Only a client
        // rejection proves the transaction was not accepted.
        const rejected = response.status >= 400 && response.status < 500;
        if (rejected) bodies.delete(batch.requestId);
        throw Error((rejected ? 'REJECTED: ' : 'Write uncertain: ') + ((result as { error?: string }).error ?? 'Could not save storage'));
      }
      const submitted = JSON.parse(body) as WorkspaceBatch;
      for (const change of submitted.changes) { if ('delete' in change) known.delete(change.key); else known.set(change.key, JSON.stringify(change.value)); }
      bodies.delete(batch.requestId);
    }
    self.postMessage({ id: data.id, result });
  } catch (error) { self.postMessage({ id: data.id, error: error instanceof Error ? error.message : String(error) }); }
};
