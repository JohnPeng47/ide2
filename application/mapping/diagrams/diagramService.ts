import { z } from 'zod';
import { gitCommitSchema } from '../../../domain/core/repositories/repository';
import { projectGroupSchema, repositoryGroupId } from '../../../domain/core/projects/projectGroup';
import { projectGroupGraph } from '../../../domain/mapping/projections/projectGroupGraph';
import type { SaveProjectDiagramInput } from '../../../domain/core/diagrams/projectDiagramCanvas';
import type { BuiltInDomainProfileId } from '../../../domain/core/profiles/domainProfile';
import type { CorpusAccess } from '../../core/corpus/corpusAccess';
import type { DiagramRepository } from '../../core/ports/diagramRepository';
import { assertSafeId } from '../../../domain/core/records/domain';
import { ApplicationError } from '../../core/errors';

export class MappingDiagramService {
  constructor(private readonly projects: Pick<DiagramRepository, 'loadProject' | 'ensureProject' | 'projectCatalogs' | 'saveProjectGroup' | 'repositories'>,
    private readonly corpus: CorpusAccess, private readonly root: string,
    private readonly profile: BuiltInDomainProfileId = 'source-code',
    private readonly checkpoints?: { capture(projectId: string, documentId: string, checkpointId: string, version: number): Promise<import('../../../domain/core/diagrams/checkpointPublication').CapturedCheckpoint> }) { }
  async initialize() {
    const project = await this.projects.loadProject() ?? await this.projects.ensureProject({ checkoutRoot: this.root, repositoryIdentity: "", domainProfileId: this.profile });
    return { project, catalog: await this.projects.projectCatalogs.loadRepresentationCatalog(project.id) };
  }
  async repositoryBranches(repositoryId: string) {
    if (!this.projects.repositories?.listBranches) throw Error('Repository branches unavailable');
    return this.projects.repositories.listBranches(repositoryId);
  }
  async repositoryCommit(repositoryId: string, rawCommit: string) {
    const commit = gitCommitSchema.parse(rawCommit);
    if (!this.projects.repositories) throw Error('Repository unavailable');
    const { head } = await this.projects.repositories.resolveContext({ repositoryId, head: commit });
    if (head !== commit) throw Error('Choose the SHA of a Git commit.');
    return { repositoryId, commit };
  }
  async saveGroup(raw: unknown) {
    const { group, expected } = z.object({ group: projectGroupSchema, expected: projectGroupSchema.nullable() }).parse(raw);
    if (!this.projects.saveProjectGroup) throw Error('Project group storage unavailable');
    return this.projects.saveProjectGroup(group, expected);
  }
  async groupGraph(id: string) {
    const project = await this.projects.loadProject();
    if (!project) return null;
    const catalogs = this.projects.projectCatalogs;
    const index = await (catalogs.loadRepresentationSlice?.(project.id, []) ?? catalogs.loadRepresentationCatalog(project.id, 'current'));
    const canvasProjects = index.canvasProjects ?? {};
    const canvasProject = Object.hasOwn(canvasProjects, id) ? canvasProjects[id] : undefined;
    const group = canvasProject ?? project.projectGroups?.find(g => g.id === id);
    if (!group) return null;
    const members = Object.values(index.representations).filter(r => r.status === 'settled' &&
      (canvasProject ? r.canvasProjectId === id : !r.canvasProjectId && r.type !== 'projection' && r.type !== 'generated' &&
        (r.projectGroupId ?? repositoryGroupId(r.repositoryId)) === id));
    const revisions = catalogs.loadRepresentationSlice && members.length
      ? (await catalogs.loadRepresentationSlice(project.id, members.map(r => r.currentRevisionId))).revisions : index.revisions;
    return projectGroupGraph({ id, name: group.name }, members.map(({ id, name, currentRevisionId }) => {
      const content = revisions[currentRevisionId]?.content;
      if (content?.kind !== 'canvas-history') throw Error('Missing canvas history for ' + currentRevisionId);
      return { id, name, history: content.history };
    }));
  }
  async save(input: SaveProjectDiagramInput) {
    const project = await this.projects.loadProject() ?? await this.projects.ensureProject({ checkoutRoot: this.root, repositoryIdentity: "", domainProfileId: this.profile });
    return { project, ...await this.projects.projectCatalogs.saveMappingDiagram(project.id, input) };
  }
  async publishCheckpoint(input: import('../../../domain/core/diagrams/checkpointPublication').CheckpointPublication) {
    const project = await this.projects.loadProject();
    if (!project || !this.projects.projectCatalogs.publishCheckpoint || !this.checkpoints) throw Error('WORKSPACE_UNAVAILABLE: checkpoint publication unavailable');
    return this.projects.projectCatalogs.publishCheckpoint(project.id, input, () => this.checkpoints!.capture(project.id, input.documentId, input.checkpointId, input.expectedVersion));
  }
  async delete(representationId: string) {
    assertSafeId(representationId);
    const project = await this.projects.loadProject();
    if (!project) throw new ApplicationError('invalid-input', 'Project is not initialized');
    const catalog = await this.projects.projectCatalogs.archiveRepresentation(project.id, representationId);
    return { project, catalog };
  }
}
