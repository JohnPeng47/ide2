import { FakeEvalRuntime } from '../evals/evalRuntime';
import { AgentContextEvalRuntime } from '../evals/agentContextEvalRuntime';
import { CodexComparisonRuntime, FakeComparisonRuntime } from '../compare/comparisonRuntime';
import { StdioCodexConnection } from '../agent-chat/codexConnection';
import { FakeDiagramEditRuntime, PiDiagramEditRuntime } from './diagram-edit/diagramEditRuntime';
import { CodexLocalChatRuntime, FakeLocalChatRuntime } from "./chat/localChatRuntime";
import { FakeFileCompactionRuntime, PiFileCompactionRuntime } from "./compaction/fileCompactionRuntime";
import { FakeMappingAgentRuntime, PiMappingAgentRuntime } from "./selection/agentRuntime";
import { PiDiffSessionRuntime } from './diff-session-create/diffSessionRuntime';

import type { AgentContextSources } from '../../../application/core/ports/agentContextSources';
import type { CodexConnection } from '../../../application/mapping/agent-chat/ports';
import type { DiffSessionRuntime } from '../../../application/mapping/changes/diffSessionWorkflow';
import type { LocalChatRuntime } from '../../../application/mapping/chat/agent';
import type { FileCompactionRuntime } from '../../../application/mapping/compaction/agent';
import type { ComparisonRuntime } from '../../../application/mapping/compare/comparisonGenerationService';
import type { EvalRuntime } from '../../../application/mapping/evals/evalRunService';
import type { MappingAgentRuntime } from '../../../application/mapping/selection/agent';
import type { DiagramGenerator } from '../../../domain/core/diagrams/diagramGeneration';

export type CreateAgentRuntimes = (config: {
  projectRoot: string; sourceRoot: string; contextSources: AgentContextSources; enabled: boolean;
}) => {
  chat: LocalChatRuntime;
  selection: MappingAgentRuntime;
  diagramEdit: DiagramGenerator & { dispose(): void };
  compaction: FileCompactionRuntime;
  codex: CodexConnection;
  diffSession: DiffSessionRuntime;
  eval: EvalRuntime;
  comparison: ComparisonRuntime;
};

/** Server entry only. Services use the application ports above. */
export const createAuthoringAgentRuntimes: CreateAgentRuntimes = ({ projectRoot, sourceRoot, contextSources, enabled }) => {
  const fake = process.env.NEW_DIAGRAM_AGENT === 'fake';
  return {
    chat: fake ? new FakeLocalChatRuntime() : new CodexLocalChatRuntime(enabled),
    selection: fake ? new FakeMappingAgentRuntime() : new PiMappingAgentRuntime(enabled),
    diagramEdit: fake ? new FakeDiagramEditRuntime() : new PiDiagramEditRuntime(sourceRoot, enabled, contextSources),
    compaction: fake ? new FakeFileCompactionRuntime() : new PiFileCompactionRuntime(enabled),
    codex: new StdioCodexConnection(sourceRoot, enabled),
    diffSession: new PiDiffSessionRuntime(enabled),
    eval: fake ? new FakeEvalRuntime() : new AgentContextEvalRuntime(projectRoot, enabled),
    comparison: fake ? new FakeComparisonRuntime() : new CodexComparisonRuntime(enabled),
  };
};
