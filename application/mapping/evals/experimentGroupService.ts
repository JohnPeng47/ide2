import { isDeepStrictEqual } from 'node:util';
import { ApplicationError } from '../../core/errors';
import { createExperimentGroupSchema, type ExperimentGroup } from '../../../domain/mapping/evals/experimentGroup';

interface GroupStore {
  list(): Promise<ExperimentGroup[]>;
  read(id: string): Promise<ExperimentGroup | null>;
  create(group: ExperimentGroup): Promise<boolean>;
}

export class ExperimentGroupService {
  constructor(private groups: GroupStore,
    private projects: { loadProject(): Promise<{ id: string } | null> },
    private experiments: { read(id: string): Promise<{ projectId: string }> }) {}

  private async projectId() {
    const project = await this.projects.loadProject();
    if (!project) throw new ApplicationError('invalid-input', 'Open a project first.');
    return project.id;
  }

  async list() {
    const projectId = await this.projectId();
    return (await this.groups.list()).filter(group => group.projectId === projectId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  }

  async read(id: string) {
    const group = await this.groups.read(id);
    if (!group || group.projectId !== await this.projectId()) throw new ApplicationError('invalid-input', 'Experiment group not found.');
    return group;
  }

  async create(raw: unknown) {
    const { requestId: id, name, members } = createExperimentGroupSchema.parse(raw);
    const projectId = await this.projectId();
    for (const member of members) {
      if ((await this.experiments.read(member.experimentId)).projectId !== projectId)
        throw new ApplicationError('invalid-input', 'Experiment not found in this project.');
    }
    const group = { id, projectId, name, members, createdAt: new Date().toISOString() };
    if (await this.groups.create(group)) return group;
    const saved = await this.read(id);
    if (saved.name !== name || !isDeepStrictEqual(saved.members, members))
      throw new ApplicationError('conflict', 'Group UUID already used for different content.');
    return saved;
  }
}
