import { z } from 'zod';

const memberSchema = z.object({
  experimentId: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$/),
  sectionPath: z.array(z.string().trim().min(1).max(160)).max(12).optional(),
  description: z.string().max(10000).default(''),
}).strict();

export const createExperimentGroupSchema = z.object({
  requestId: z.string().uuid(),
  name: z.string().trim().min(1).max(160),
  members: z.array(memberSchema).min(1).max(500).refine(
    members => new Set(members.map(member => member.experimentId)).size === members.length,
    'An experiment may appear only once in a group.',
  ),
}).strict();

export type ExperimentGroup = Omit<z.infer<typeof createExperimentGroupSchema>, 'requestId'> & {
  id: string;
  projectId: string;
  createdAt: string;
};
