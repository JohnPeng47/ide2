import type { ProjectRepresentationsSnapshot } from '../../../shared/http/api';
import { loadProjectRevisions } from '../../../shared/http/api';
import { documentPrefix, type WorkspaceDirectory, type WorkspaceDocumentHeader, type WorkspaceIndex } from '../../../../domain/mapping/workspace/workspaceRecords';
import { reconcileWorkspaceDocument } from '../../../../domain/mapping/workspace/reconcileWorkspace';
import { inferRepositoryId } from '../../../../domain/core/repositories/repository';
import type { CanvasDraftSeed } from './canvasWorkspace';
import type { WorkspaceStorage } from './workspaceStorage';
import { canvasLoadOrder, type CanvasListing } from './canvasLoadOrder';

type Revisions = NonNullable<ProjectRepresentationsSnapshot['catalog']>['revisions'];

/** The directory and the open drafts are distinct. Only an explicit open or the preload queue reads a body. */
export class CanvasStartup {
  readonly headers = new Map<string, WorkspaceDocumentHeader>();
  readonly unopened = new Set<string>();
  readonly index?: WorkspaceIndex;
  private readonly aliases = new Map<string, string>();
  private readonly documents = new Map<string, Promise<void>>();
  private readonly staged = new Map<string, ReturnType<WorkspaceStorage['stageDocument']>>();
  private readonly revisions = new Map<string, Promise<Revisions[string]>>();
  constructor(readonly data: ProjectRepresentationsSnapshot, private readonly directory: WorkspaceDirectory,
    private readonly storage: WorkspaceStorage, private readonly install: (id: string, seed: CanvasDraftSeed) => void,
    private readonly addRevisions: (revisions: Revisions) => void) {
    this.index = directory.records.workspace as WorkspaceIndex | undefined;
    if (this.index && this.index.projectId !== data.project?.id) throw Error('Workspace belongs to another project');
    for (const id of this.index?.documentIds ?? []) {
      const header = directory.records[documentPrefix(id) + 'metadata'] as WorkspaceDocumentHeader;
      this.headers.set(id, header);
      this.unopened.add(id);
      if (header.savedRepresentationId) this.aliases.set(header.savedRepresentationId, id);
    }
  }
  documentId(id: string) { return this.headers.has(id) ? id : this.aliases.get(id) ?? id; }
  listed() {
    const items = new Map<string, CanvasListing>();
    for (const rep of Object.values(this.data.catalog?.representations ?? {})) if (rep.status === 'settled') {
      const id = this.documentId(rep.id);
      items.set(id, { ...rep, id });
    }
    for (const [id, header] of this.headers) items.set(id, { ...items.get(id), ...header, id });
    return [...items.values()];
  }
  order(requested?: string) {
    return canvasLoadOrder(this.listed(), requested && this.documentId(requested), this.index?.activeDocumentId, this.data.project!.id);
  }
  async loadRevisions(ids: string[]) {
    const missing = [...new Set(ids)].filter(id => !this.revisions.has(id));
    if (missing.length) {
      const request = loadProjectRevisions(missing).then(revisions => { this.addRevisions(revisions); return revisions; });
      for (const id of missing) this.revisions.set(id, request.then(revisions => revisions[id]).catch(error => { this.revisions.delete(id); throw error; }));
    }
    return Object.fromEntries(await Promise.all(ids.map(async id => [id, await this.revisions.get(id)!]))) as Revisions;
  }
  async preload(id: string, whenIdle: () => Promise<void>) {
    if (!this.unopened.has(id) || this.documents.has(id)) return;
    const read = this.storage.stageDocument(this.data.project!.id, id, this.directory.stamps[id]);
    this.staged.set(id, read);
    try {
      await read;
      await whenIdle();
      await this.prepare(id);
    } finally { this.staged.delete(id); }
  }
  async prepare(id: string) {
    if (this.unopened.has(id)) {
      if (!this.documents.has(id)) this.documents.set(id, this.restore(id).finally(() => this.documents.delete(id)));
      await this.documents.get(id);
    }
  }
  async prepareWorkspace() {
    const ids = [...this.unopened];
    for (let offset = 0; offset < ids.length; offset += 4) await Promise.all(ids.slice(offset, offset + 4).map(id => this.prepare(id)));
  }
  private async restore(id: string) {
    const project = this.data.project!, doc = await this.storage.document(project.id, id, this.directory.stamps[id], this.staged.get(id));
    const catalog = this.data.catalog, rep = catalog?.representations[doc.savedRepresentationId ?? id];
    const changed = rep && rep.currentRevisionId !== doc.revisionId && !this.index?.transfers.some(tx => tx.sourceId === id || tx.destinationId === id);
    const refreshed = changed && catalog ? reconcileWorkspaceDocument(doc, { ...catalog,
      revisions: await this.loadRevisions([rep.currentRevisionId, ...(rep.revisionIds.includes(doc.revisionId) ? [doc.revisionId] : [])]) }) : { document: doc, newerRevision: false };
    const projectGroupId = rep?.projectGroupId ?? doc.projectGroupId;
    this.unopened.delete(id);
    try {
      this.install(id, { ...refreshed.document, restoredHistory: !!doc.history && refreshed.document.history?.snapshots === doc.history.snapshots, newerRevision: refreshed.newerRevision, representationId: doc.savedRepresentationId,
        projectGroupId, repositoryId: doc.repositoryId ?? rep?.repositoryId ?? (!projectGroupId ? inferRepositoryId(doc.document.scene, project.repositories ?? []) : undefined), busy: false });
    } catch (error) { this.unopened.add(id); throw error; }
  }
}
