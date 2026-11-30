import { createAuthoringAgentRuntimes, type CreateAgentRuntimes } from '../../../infrastructure/mapping/agents/agentRuntimes';
import { UsageStore } from '../../../infrastructure/core/usage/usageStore';
import { UsageStatisticsService } from '../../../application/core/usage/usageStatisticsService';
import { ExperimentGroupService } from '../../../application/mapping/evals/experimentGroupService';
import type { ExperimentGroup } from '../../../domain/mapping/evals/experimentGroup';
import { ExperimentService, type StoredExperiment } from '../../../application/mapping/evals/experimentService';
import { EvalRunService } from '../../../application/mapping/evals/evalRunService';
import { FileCanvasTimeline } from '../../../infrastructure/mapping/history/fileCanvasTimeline';
import { JudgementService } from '../../../application/mapping/evals/judgementService';
import type { Judgement } from '../../../domain/mapping/evals/judgement';
import { LayoutTemplateService, type LayoutTemplateStore } from '../../../application/mapping/evals/layoutTemplateService';
import { EvalPromptService } from '../../../application/mapping/evals/evalPromptService';
import { EvalReferenceService } from '../../../application/mapping/evals/evalReferenceService';
import type { EvalReference, EvalReferenceGroup } from '../../../domain/mapping/evals/evalReference';
import { GeneratedCanvasCatalog } from '../../../application/mapping/evals/generatedCanvasCatalog';
import { FileRollUpRunStore } from '../../../infrastructure/mapping/rollup/fileRollUpRunStore';
import { JsonDirectoryStore } from '../../../infrastructure/mapping/evals/jsonDirectoryStore';
import { createEvalListVersion } from '../../../infrastructure/mapping/evals/evalListVersion';
import { FileEvalRunStore } from '../../../infrastructure/mapping/evals/fileEvalRunStore';
import type { EvalPrompt } from '../../../domain/mapping/evals/evalPrompt';
import { ComparisonGenerationService } from '../../../application/mapping/compare/comparisonGenerationService';
import { FileComparisonRunStore } from '../../../infrastructure/mapping/compare/fileComparisonRunStore';
import { resolveDiagramSource } from '../../../application/core/source/diagramSource';
import { FileAgentContextSources } from '../../../infrastructure/core/persistence/fileAgentContextSources';
import { AgentContextLibrary } from '../../../application/mapping/agent/agentContextLibrary';
import { FileAgentContextRepository } from '../../../infrastructure/core/persistence/fileAgentContextRepository';
import { GenerationCanvasBridge } from '../../../application/mapping/agent-chat/generationCanvasBridge';
import { CompareSessionService } from '../../../application/mapping/compare/compareSessionService';
import { FileCompareSessionStore } from '../../../infrastructure/mapping/compare/fileCompareSessionStore';
import { WorkspaceRecordStore } from '../../../infrastructure/mapping/persistence/workspace/workspaceRecordStore';
import { MappingChatMcpBinding } from '../../../infrastructure/mapping/agent-chat/chatMcpBinding';
import { FileChatSourceWorkspaces } from '../../../infrastructure/mapping/agent-chat/sourceWorkspace';
import { AgentChatService } from '../../../application/mapping/agent-chat/agentChatService';
import { ReferenceGenerationService } from '../../../application/mapping/evals/referenceGenerationService';
import type { ReferenceGenerationSession } from '../../../domain/mapping/evals/referenceGeneration';
import { ChatDiagramTools } from '../../../application/mapping/agent-chat/chatDiagramTools';
import { FileChatStore } from '../../../infrastructure/mapping/agent-chat/chatStore';
import { PushIntegrationService } from '../../../application/core/integrations/pushIntegrationService';
import { FilePushIntegrationStore } from '../../../infrastructure/core/integrations/pushIntegrationStore';
import { GitPushSource } from '../../../infrastructure/core/integrations/gitPushSource';
import { CanvasApiProjection } from '../../../application/mapping/agent/apiProjection';
import { AgentContextService } from '../../../application/mapping/agent/agentContextService';
import { LiveCanvasService } from '../../../application/mapping/agent/liveCanvasService';

import { CoreApplication } from "../../../application/core/application";
import { AgentDiagrammingSessionService } from '../../../application/mapping/agent/sessionService';
import { ChangeSessionService } from '../../../application/mapping/changes/changeSessionService';
import { FileCompactionService } from "../../../application/mapping/compaction/fileCompactionService";
import type { BuiltInDomainProfileId } from "../../../domain/core/profiles/domainProfile";
import { ProjectLanguageService } from '../../../infrastructure/core/language-services/projectLanguageService';
import { CanvasSessionBridge } from '../../../infrastructure/mapping/agent/canvasSessionBridge';
import { QuickJsAgentRuntime } from '../../../infrastructure/mapping/agent/execRuntime';
import { DiagramChangeSessionStore } from '../../../infrastructure/mapping/changes/diagramChangeSessionStore';

import { DiagramStore } from "../../../infrastructure/core/persistence/store";
import { FileDiagramAgentContextStore } from '../../../infrastructure/core/persistence/fileDiagramAgentContextStore';
import { createCoreRoutes } from "../routes/core/routes";
import { createMappingRoutes } from "../routes/mapping/routes";

import type { CorpusAccess } from '../../../application/core/corpus/corpusAccess';
import type { DiagramRepository } from '../../../application/core/ports/diagramRepository';
import { ProjectCatalogService } from '../../../application/core/representations/projectCatalogService';
import { ProjectSourceService } from '../../../application/core/source/projectSource';
import { LocalChatService } from '../../../application/mapping/chat/chatService';
import type { FileCompactionRuntime } from '../../../application/mapping/compaction/agent';
import { MappingDiagramService } from '../../../application/mapping/diagrams/diagramService';
import { SelectionService } from '../../../application/mapping/selection/selectionService';
import { MappingWorkspaceService } from '../../../application/mapping/workspace/workspaceService';
import { corpusProvider, readCorpusDocumentLines } from '../../../infrastructure/core/corpus/corpus';
import { discoverDomainCorpus } from '../../../infrastructure/core/persistence/store';
import { resolveFileCompactionSettings } from '../../../infrastructure/mapping/agents/compaction/fileCompactionSettings';
import { loadFileCompactionPrompts } from '../../../infrastructure/mapping/agents/compaction/prompts';
import { FileCompactionStore } from '../../../infrastructure/mapping/persistence/compactionStore';
import { MappingWorkspaceStore } from '../../../infrastructure/mapping/persistence/workspace/mappingWorkspaceStore';
import { DiffSessionWorkflowService } from '../../../application/mapping/changes/diffSessionWorkflowService';
import { FileDiffSessionRunStore, loadDiffSessionPrompts, createDiffSessionSourceReader } from '../../../infrastructure/mapping/agents/diff-session-create/diffSessionStorage';

export const corpusAccess: CorpusAccess = {
  provider: corpusProvider, readDocumentLines: readCorpusDocumentLines, discover: discoverDomainCorpus
};

export function createCoreApplication(store: DiagramRepository) {
  return new CoreApplication(store, corpusAccess);
}
export function createFileCompactionService(core: CoreApplication, runtime: FileCompactionRuntime) {
  return new FileCompactionService(core, runtime, new FileCompactionStore(core.store.storeRoot), {
    loadPrompts: loadFileCompactionPrompts, resolveAgent: resolveFileCompactionSettings
  });
}

/** Compose HTTP services using the agent implementations supplied by the server entry. */
export function createBackend(projectRoot: string, diagramsDirectory: string, configuredDomainProfileId: BuiltInDomainProfileId | undefined,
  mappingPocSourceRoot: string, options: { lspEnabled?: boolean; piEnabled?: boolean },
  createAgentRuntimes: CreateAgentRuntimes = createAuthoringAgentRuntimes) {
  const store = new DiagramStore(projectRoot, diagramsDirectory);
  const contextSources = new FileAgentContextSources(store.storeRoot, async sourceId => {
    if (sourceId.startsWith('repo-')) {
      return { kind: 'git-worktree', root: await store.repositories.resolveCheckoutRoot(sourceId) };
    }
    const project = await store.loadProject();
    if (!project) throw Error('AGENT_CONTEXT_SOURCE_UNAVAILABLE: project is not initialized');
    return (await resolveDiagramSource(store, { projectId: project.id, sourceId })).binding().corpus;
  });
  const runtimes = createAgentRuntimes({ projectRoot, sourceRoot: mappingPocSourceRoot, contextSources, enabled: options.piEnabled === true });
  const core = createCoreApplication(store);
  const compactionService = createFileCompactionService(core, runtimes.compaction);
  const languageService = options.lspEnabled === true ? new ProjectLanguageService() : undefined;
  const diagrams = new MappingDiagramService(store, corpusAccess, projectRoot, configuredDomainProfileId, new WorkspaceRecordStore(store.storeRoot));
  const canvasBridge = new GenerationCanvasBridge(new CanvasSessionBridge());
  const contextLibrary = new AgentContextLibrary(new FileAgentContextRepository(store.storeRoot), contextSources);
  const agentContexts = new AgentContextService(undefined, contextLibrary);
  const diagramContextStore = new FileDiagramAgentContextStore(store.storeRoot, contextSources);
  const apiProjection = new CanvasApiProjection();
  const liveCanvas = new LiveCanvasService(() => canvasBridge.list(), async (workspaceInstanceId, documentId) =>
    await canvasBridge.dispatch(workspaceInstanceId, { method: 'context', documentId }) as import('../../../domain/mapping/agent/liveCanvasStatus').LiveCanvasContext, agentContexts, apiProjection,
    async (workspace, documentId, projectionType) => await canvasBridge.dispatch(workspace, { method: 'read', documentId, payload: { projectionType } }) as import('../../../domain/mapping/agent/liveCanvasStatus').ProjectedLiveContext);
  const changes = new ChangeSessionService(new DiagramChangeSessionStore(store.storeRoot, undefined, true), store, canvasBridge);
  const agent = new AgentDiagrammingSessionService(canvasBridge, diagrams, store, new QuickJsAgentRuntime(),
    changes, runtimes.diagramEdit, agentContexts, apiProjection, diagramContextStore);
  const chatWorkspaces = new FileChatSourceWorkspaces(async id => {
    const group = (await store.loadProject())?.projectGroups?.find(item => item.id === id);
    if (!group) throw Error('Unknown AgentChat project group: ' + id);
    return group;
  }, id => store.repositories.resolveCheckoutRoot(id));
  const agentChat = new AgentChatService(runtimes.codex, new FileChatStore(store.storeRoot), mappingPocSourceRoot, liveCanvas, new ChatDiagramTools(agent), new MappingChatMcpBinding(agent, process.cwd()), canvasBridge, contextLibrary, chatWorkspaces);
  const diffSessionWorkflows = new DiffSessionWorkflowService(changes, agent, runtimes.diffSession,
    new FileDiffSessionRunStore(store.storeRoot), { enabled: options.piEnabled === true, sourceRoot: mappingPocSourceRoot,
      loadPrompts: loadDiffSessionPrompts, sourceReader: capture => createDiffSessionSourceReader(store.repositories, capture) });
  const pushIntegrations = new PushIntegrationService(new FilePushIntegrationStore(store.storeRoot),
    new GitPushSource(store.repositories), diffSessionWorkflows, options.piEnabled === true);
  const workspace = new MappingWorkspaceService(store, new MappingWorkspaceStore(store.storeRoot, store.diagramPersistence), diagramContextStore);
  const generatedCanvases = new GeneratedCanvasCatalog(store);
  const compareSessions = new CompareSessionService(workspace, new FileCompareSessionStore(store.storeRoot), generatedCanvases, store);
  const evalReferences = new EvalReferenceService(new JsonDirectoryStore<EvalReference>(store.storeRoot, 'eval-references'), store, new JsonDirectoryStore<EvalReferenceGroup>(store.storeRoot, 'eval-reference-groups'));
  const evalPrompts = new EvalPromptService(new JsonDirectoryStore<EvalPrompt>(store.storeRoot, 'eval-prompts'), store, evalReferences, new JsonDirectoryStore<import('../../../domain/mapping/evals/evalPrompt').PromptProjectSnapshot>(store.storeRoot, 'eval-prompt-snapshots'));
  const evalRunStore = new FileEvalRunStore(store.storeRoot, 'eval-runs');
  const evalRuns = new EvalRunService(compareSessions, workspace, store, contextLibrary, evalPrompts, generatedCanvases,
    evalRunStore, runtimes.eval, new FileRollUpRunStore(store.storeRoot));
  evalRuns.layoutTemplates = new LayoutTemplateService(new JsonDirectoryStore<Awaited<ReturnType<LayoutTemplateStore['list']>>[number]>(store.storeRoot, 'layout-templates'), compareSessions, store);
  evalRuns.histories = new FileCanvasTimeline(store.storeRoot);
  evalRuns.referenceGenerations = new ReferenceGenerationService(new JsonDirectoryStore<ReferenceGenerationSession>(store.storeRoot, 'eval-reference-sessions'), agentChat, evalRuns);
  evalRuns.replayLegacy = (run, requestId) => agentChat.rerunAlternatives(run, requestId);
  evalRuns.cancelLegacy = id => agentChat.cancelGeneration(id);
  evalRuns.readChangeSession = id => changes.get(id);
  void agentChat.observeGenerations((children, parent, historical) => evalRuns.recordLegacy(children, parent, historical)).catch(error => console.error('Generation reconciliation failed', error));
  generatedCanvases.snapshot = (id, checkpoint) => evalRuns.outputSnapshot(id, checkpoint);
  const comparisonRunStore = new FileComparisonRunStore(store.storeRoot);
  const comparisonRuns = new ComparisonGenerationService(compareSessions, comparisonRunStore, runtimes.comparison);
  evalRuns.judgements = new JudgementService(new JsonDirectoryStore<Judgement>(store.storeRoot, 'judgements'), compareSessions, comparisonRunStore, comparisonRuns, evalRunStore);
  evalRuns.experiments = new ExperimentService(new JsonDirectoryStore<StoredExperiment>(store.storeRoot, 'eval-experiments'), evalRuns, store, contextLibrary);
  evalPrompts.experiments = evalRuns.experiments;
  evalRuns.experimentGroups = new ExperimentGroupService(new JsonDirectoryStore<ExperimentGroup>(store.storeRoot, 'eval-experiment-groups'), store, evalRuns.experiments);
  evalRuns.deleteContextComparisons = (id, workflow) => comparisonRuns.deleteContextOutputs(id, workflow);
  const usageStore = new UsageStore();
  const routes = {
    core: createCoreRoutes({
      application: core,
      source: new ProjectSourceService(store, corpusAccess, languageService),
      catalog: new ProjectCatalogService(store)
    }),
    mapping: createMappingRoutes({
      selection: new SelectionService(store, runtimes.selection, mappingPocSourceRoot),
      diagrams, agent, agentChat, liveCanvas, diffSessionWorkflows, pushIntegrations, pushToken: process.env.NEW_DIAGRAM_PUSH_TOKEN,
      workspace, compareSessions, comparisonRuns, evalRuns, evalPrompts, evalReferences, evalListVersion: createEvalListVersion(store.storeRoot), usageStatistics: new UsageStatisticsService(usageStore),
      chat: new LocalChatService(store, corpusAccess, runtimes.chat, mappingPocSourceRoot),
      compactionService
    })
  };
  return {
    routes, liveCanvas, diffSessionWorkflows, pushIntegrations, dispose() {
      usageStore.close();
      comparisonRuns.dispose();
      evalRuns.dispose();
      agentChat.dispose();
      diffSessionWorkflows.dispose();
      agent.dispose(); runtimes.diagramEdit.dispose(); canvasBridge.dispose(); languageService?.dispose(); runtimes.selection.dispose(); runtimes.chat.dispose(); compactionService.dispose();
    }
  };
}
