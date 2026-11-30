import type { StorageChange } from '../../../../domain/core/storage/storageService';
import type { MappingDocumentSnapshot, MappingWorkspaceSnapshot } from '../../../../domain/mapping/workspace/mappingWorkspace';
import { documentRecords, documentPrefix, type WorkspaceDirectory, type WorkspaceDocumentHeader, type WorkspaceIndex, type WorkspaceRecordState } from '../../../../domain/mapping/workspace/workspaceRecords';
import { RecordStorage } from './recordStorage';

type DocumentRead = { state: WorkspaceRecordState; document: MappingDocumentSnapshot };

/** One worker per opened workspace; no worker construction in a store() call. */
export class WorkspaceStorage {
  records?: RecordStorage;
  private worker?: Worker;
  private id = 0;
  private requests = new Map<number, { resolve(value: unknown): void; reject(error: Error): void }>();
  private endpoint = `${import.meta.env.BASE_URL.replace(/\/$/, '')}/api/mapping/workspace/records`;
  private ready?: Promise<MappingWorkspaceSnapshot | null>;
  private ensureWorker() {
    if (this.worker) return this.worker;
    const worker = this.worker = new Worker(new URL('./workspaceStorage.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      const request = this.requests.get(data.id); if (!request) return;
      this.requests.delete(data.id);
      if (data.error) request.reject(Error(data.error)); else request.resolve(data.result);
    };
    const fail = () => {
      this.requests.forEach(r => r.reject(Error('Workspace worker stopped; reload to reconnect'))); this.requests.clear();
      worker.terminate(); this.worker = undefined;
    };
    worker.onerror = fail; worker.onmessageerror = fail;
    return worker;
  }
  private request<T>(input: Record<string, unknown>): Promise<T> {
    return new Promise((resolve, reject) => {
      const id = ++this.id;
      this.requests.set(id, { resolve: value => resolve(value as T), reject });
      try { this.ensureWorker().postMessage({ ...input, id, endpoint: new URL(this.endpoint, location.href).href }); }
      catch (e) { this.requests.delete(id); reject(e); }
    });
  }
  async directory() {
    const state = await this.request<WorkspaceDirectory>({ type: 'index' });
    this.records = new RecordStorage(state, { write: batch => this.request({ type: 'write', batch }) });
    return state;
  }
  /** Remove archived documents and unlink their paired undo checkpoints in one transaction. */
  async pruneArchived(directory: WorkspaceDirectory, projectId: string | undefined, settled: ReadonlySet<string>) {
    const index = directory.records.workspace as WorkspaceIndex | undefined;
    if (!index) return directory;
    if (index.projectId !== projectId) throw Error('Workspace belongs to another project');
    const removed = new Set(index.documentIds.filter(id => {
      const header = directory.records[documentPrefix(id) + 'metadata'] as WorkspaceDocumentHeader;
      const saved = header.savedRepresentationId ?? (id.startsWith('draft-') ? undefined : id);
      return saved && !settled.has(saved);
    }));
    if (!removed.size) return directory;
    const retired = index.transfers.filter(tx => removed.has(tx.sourceId) || removed.has(tx.destinationId));
    const retiredIds = new Set(retired.map(tx => tx.id));
    const changes: StorageChange[] = [];
    for (const id of new Set([...removed, ...retired.flatMap(tx => [tx.sourceId, tx.destinationId])])) {
      const state = await this.request<WorkspaceRecordState>({ type: 'records', documentId: id, stamp: directory.stamps[id] });
      this.records!.hydrate(state.records);
      for (const [key, value] of Object.entries(state.records)) {
        if (removed.has(id)) changes.push({ key, delete: true });
        else if (key.startsWith(documentPrefix(id) + 'checkpoint/')) {
          const { transactionId, ...checkpoint } = value as { transactionId?: string };
          if (transactionId && retiredIds.has(transactionId)) changes.push({ key, value: checkpoint });
        }
      }
    }
    const documentIds = index.documentIds.filter(id => !removed.has(id));
    changes.push({ key: 'workspace', value: { ...index, documentIds,
      activeDocumentId: index.activeDocumentId && !removed.has(index.activeDocumentId) ? index.activeDocumentId : undefined,
      transfers: index.transfers.filter(tx => !retiredIds.has(tx.id)) } satisfies WorkspaceIndex });
    await this.records!.commit(changes);
    this.records!.dispose();
    return this.directory();
  }
  stageDocument(projectId: string, documentId: string, stamp: string) {
    return this.request<MessagePort>({ type: 'stage-document', projectId, documentId, stamp }).then(port =>
      new Promise<MessageEvent<DocumentRead>>((resolve, reject) => {
        port.onmessage = event => { port.close(); resolve(event); };
        port.onmessageerror = () => { port.close(); reject(Error('Could not read staged workspace document')); };
      }));
  }
  async document(projectId: string, documentId: string, stamp: string, staged?: Promise<MessageEvent<DocumentRead>>) {
    const { state, document } = staged ? (await staged).data
      : await this.request<DocumentRead>({ type: 'document', projectId, documentId, stamp });
    this.records!.hydrate(state.records);
    return document;
  }
  load() {
    return this.ready ??= this.request<{ state: WorkspaceRecordState; workspace: MappingWorkspaceSnapshot | null }>({ type: 'load' }).then(({ state, workspace }) => {
      this.records = new RecordStorage(state, { write: batch => this.request({ type: 'write', batch }) }); return workspace;
    }).catch(error => { this.ready = undefined; throw error; });
  }
  async project(snapshot: MappingWorkspaceSnapshot) { return this.request<StorageChange[]>({ type: 'project', snapshot }); }
  async save(snapshot: MappingWorkspaceSnapshot) {
    if (!this.records) await this.load();
    await this.records!.flush();
    const changes = await this.project(snapshot);
    await this.records!.commit(changes);
  }

  /** Publish one canvas atomically without exporting/revalidating unrelated histories. */
  async saveDocument(document: MappingDocumentSnapshot, index: WorkspaceIndex, create = false) {
    if (!this.records) await this.load();
    await this.records!.flush();
    if (create && this.records!.get(documentPrefix(document.representationId) + 'metadata')) throw Error('Canvas already exists');
    await this.records!.commit([
      ...Object.entries(documentRecords(document)).map(([key, value]) => ({ key, value })),
      { key: 'workspace', value: index }
    ]);
  }

  async restore() {
    await this.records?.flush();
    this.records?.dispose(); this.ready = undefined;
    return this.load();
  }
  async flush() {
    if (!this.records) await this.load();
    await this.records!.flush();
  }
  dispose() {
    this.records?.dispose(); this.worker?.terminate(); this.worker = undefined;
    this.requests.forEach(r => r.reject(Error('Storage closed'))); this.requests.clear();
  }
}
