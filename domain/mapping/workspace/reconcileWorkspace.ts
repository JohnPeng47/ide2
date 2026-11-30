import { stateKey } from '../../core/diagrams/canvasHistory';
import { documentFromRevision, historyFromRevision } from '../../core/diagrams/projectDiagramCanvas';
import type { ProjectRepresentationCatalogRecord } from '../../core/representations/projectCatalog';
import type { MappingDocumentSnapshot } from './mappingWorkspace';

/** Only advance unchanged drafts. Never mix a newer document with older history. */
export function reconcileWorkspaceDocument(doc: MappingDocumentSnapshot, catalog: ProjectRepresentationCatalogRecord) {
  const representation = catalog.representations[doc.savedRepresentationId ?? doc.representationId];
  const latest = representation && catalog.revisions[representation.currentRevisionId];
  if (!latest || representation.status !== 'settled' || latest.id === doc.revisionId) return { document: doc, newerRevision: false };
  const previous = catalog.revisions[doc.revisionId];
  const dirty = doc.name !== doc.savedName
    || stateKey(doc.document.scene) !== stateKey(JSON.parse(doc.savedScene))
    || stateKey(doc.document.edges) !== stateKey(JSON.parse(doc.savedEdges ?? '[]'))
    || stateKey(doc.document.sections) !== stateKey(previous ? documentFromRevision(previous).sections : {});
  if (dirty) return { document: doc, newerRevision: true };
  const document = documentFromRevision(latest), published = historyFromRevision(latest), local = doc.history;
  let history = published;
  // A publication can pin an existing checkpoint as a standalone root. Its omitted
  // parents are still part of the editing session's immutable undo graph.
  if (local?.contextId === published.contextId && local.snapshots[published.headId]
    && Object.keys(published.snapshots).length === 1 && !published.canvasViews) {
    const timeline = [...local.past, local.headId, ...local.future.slice().reverse()];
    const at = timeline.indexOf(published.headId);
    history = local.headId === published.headId ? local : { ...local, headId: published.headId, baselineId: published.baselineId,
      past: at < 0 ? [] : timeline.slice(0, at), future: at < 0 ? [] : timeline.slice(at + 1).reverse() };
  }
  return { newerRevision: false, document: { ...doc, document, history,
    type: representation.type ?? doc.type, projectGroupId: representation.projectGroupId, repositoryId: representation.repositoryId, name: representation.name, savedName: representation.name, revisionId: latest.id,
    savedScene: JSON.stringify(document.scene), savedEdges: JSON.stringify(document.edges) } };
}
