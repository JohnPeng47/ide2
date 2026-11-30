import { queryProjection } from '../../../../domain/mapping/projections/projectionType';
import { projectCanvas } from '../../../../domain/mapping/projections/canvasProjection';
import type { UsageStatisticsService } from '../../../../application/core/usage/usageStatisticsService';
import type { EvalRunService } from '../../../../application/mapping/evals/evalRunService';
import type { EvalPromptService } from '../../../../application/mapping/evals/evalPromptService';
import type { EvalReferenceService } from '../../../../application/mapping/evals/evalReferenceService';
import { handleEvalRoutes, handleGeneratedCanvasRoutes } from './evals/evalRoutes';
import type { ComparisonGenerationService } from '../../../../application/mapping/compare/comparisonGenerationService';
import { handleComparisonGenerationRoutes } from './compare/comparisonGenerationRoutes';
import type { AgentChatService } from '../../../../application/mapping/agent-chat/agentChatService';
import type { CompareSessionService } from '../../../../application/mapping/compare/compareSessionService';
import { handleCompareRoutes } from './compare/compareRoutes';
import { handleAgentChat } from './agent-chat/agentChatRoutes';
import type { PushIntegrationService } from '../../../../application/core/integrations/pushIntegrationService';
import { handlePushIntegration } from './integrations/pushIntegrationRoutes';
import type { LiveCanvasService } from '../../../../application/mapping/agent/liveCanvasService';
import { readLiveSelection, readShortContext } from './liveCanvasRoutes';
import type { WorkspaceBatch } from '../../../../domain/mapping/workspace/workspaceRecords';
import type { AgentDiagrammingSessionService } from '../../../../application/mapping/agent/sessionService';
import { handleAgentRoutes } from './agentRoutes';

import type { ServerResponse } from 'node:http';
import type { Connect } from 'vite';
import type { LocalChatService } from '../../../../application/mapping/chat/chatService';
import type { FileCompactionService } from '../../../../application/mapping/compaction/fileCompactionService';
import type { MappingDiagramService } from '../../../../application/mapping/diagrams/diagramService';
import type { SelectionService } from '../../../../application/mapping/selection/selectionService';
import type { MappingWorkspaceService } from '../../../../application/mapping/workspace/workspaceService';
import type { SaveProjectDiagramInput } from '../../../../domain/core/diagrams/projectDiagramCanvas';
import { readBody, sendEvent, sendJson } from '../../http/http';
import { handleLocalChat } from './chat/localChatRoutes';
import { handleFileCompaction } from './compaction/fileCompactionRoutes';
import type { DiffSessionWorkflowService } from '../../../../application/mapping/changes/diffSessionWorkflowService';
import { handleDiffSessionWorkflow } from './changes/diffSessionWorkflowRoutes';

export function createMappingRoutes({ selection, diagrams, workspace, chat, compactionService, agent, agentChat, liveCanvas, diffSessionWorkflows, pushIntegrations, pushToken, compareSessions, comparisonRuns, evalRuns, evalPrompts, evalReferences, evalListVersion, usageStatistics }: {
  evalListVersion?: () => Promise<string>;
  usageStatistics?: UsageStatisticsService;
  evalRuns?: EvalRunService; evalPrompts?: EvalPromptService; evalReferences?: EvalReferenceService;
  compareSessions?: CompareSessionService;
  comparisonRuns?: ComparisonGenerationService;
  agentChat?: AgentChatService;
  diffSessionWorkflows?: DiffSessionWorkflowService;
  pushIntegrations?: PushIntegrationService; pushToken?: string;
  agent?: AgentDiagrammingSessionService; liveCanvas?: LiveCanvasService;
  selection: SelectionService; diagrams: MappingDiagramService; workspace: MappingWorkspaceService;
  chat: LocalChatService; compactionService: FileCompactionService;
}) {
  return async (request: Connect.IncomingMessage, response: ServerResponse, url: URL): Promise<void> => {
    if ((url.pathname === '/api/mapping/generated-canvases' || url.pathname.startsWith('/api/mapping/generated-canvases/')) && evalRuns)
      return handleGeneratedCanvasRoutes(request, response, url, evalRuns);
    if (url.pathname === '/api/mapping/evals/cost-statistics' && request.method === 'GET' && usageStatistics) return sendJson(response, 200, usageStatistics.read());
    if (url.pathname.startsWith('/api/mapping/evals/') && evalRuns && evalPrompts && evalReferences) return handleEvalRoutes(request, response, url, evalPrompts, evalRuns, evalReferences, evalListVersion);
    if ((url.pathname === '/api/mapping/comparison-runs' || url.pathname.startsWith('/api/mapping/comparison-runs/')) && comparisonRuns)
      return handleComparisonGenerationRoutes(request, response, url, comparisonRuns);
    if ((url.pathname === '/api/mapping/compare-sessions' || url.pathname.startsWith('/api/mapping/compare-sessions/')) && compareSessions)
      return handleCompareRoutes(request, response, url, compareSessions);
    if (url.pathname.startsWith('/api/mapping/agent-chat/') && agentChat) return handleAgentChat(request, response, url, agentChat);
    if (url.pathname.startsWith('/api/mapping/integrations/') && pushIntegrations)
      return handlePushIntegration(request, response, url, pushIntegrations, pushToken);
    if (url.pathname.startsWith('/api/mapping/workflows/diff-session-create') && diffSessionWorkflows)
      return handleDiffSessionWorkflow(request, response, url, diffSessionWorkflows);
    if (url.pathname === '/api/mapping/live/context/short' && liveCanvas) return readShortContext(request, response, url, liveCanvas);
    const selectionRead = url.pathname.match(/^\/api\/mapping\/live\/connections\/([^/]+)\/selection$/);
    if (selectionRead && liveCanvas) return readLiveSelection(request, response, decodeURIComponent(selectionRead[1]), liveCanvas);
    if (url.pathname.startsWith('/api/mapping/agent/') && agent) return handleAgentRoutes(request, response, url, agent, agentChat);
    if (url.pathname === '/api/mapping/compactions' || url.pathname.startsWith('/api/mapping/compactions/')) {
      return handleFileCompaction(request, response, url, compactionService);
    }
    const commit = url.pathname.match(/^\/api\/mapping\/repositories\/([^/]+)\/commits\/([^/]+)$/);
    if (commit && request.method === 'GET') return sendJson(response, 200, await diagrams.repositoryCommit(decodeURIComponent(commit[1]), commit[2]));
    const branches = url.pathname.match(/^\/api\/mapping\/repositories\/([^/]+)\/branches$/);
    if (branches && request.method === 'GET') return sendJson(response, 200, await diagrams.repositoryBranches(decodeURIComponent(branches[1])));
    if (url.pathname === '/api/mapping/workspace/records') {
      if (request.method === 'GET') return sendJson(response, 200, await workspace.loadRecords(url.searchParams.get('history') === 'current' ? 'current' : 'all',
        url.searchParams.has('index') ? {} : url.searchParams.has('document') ? { documentId: url.searchParams.get('document')!, stamp: url.searchParams.get('stamp') ?? undefined } : undefined));
      if (request.method === 'POST') return sendJson(response, 200, await workspace.applyBatch(await readBody(request, 64 * 1024 * 1024) as WorkspaceBatch));
      return sendJson(response, 405, { error: 'method not allowed' });
    }
    if (url.pathname === '/api/mapping/workspace/export') {
      if (request.method !== 'POST') return sendJson(response, 405, { error: 'method not allowed' });
      return sendJson(response, 200, await workspace.portableExport(await readBody(request, 64 * 1024 * 1024)));
    }
    if (url.pathname === '/api/mapping/workspace/import-contexts') {
      if (request.method !== 'POST') return sendJson(response, 405, { error: 'method not allowed' });
      return sendJson(response, 200, await workspace.prepareImport(await readBody(request, 64 * 1024 * 1024)));
    }
    if (url.pathname === '/api/mapping/workspace') {
      if (request.method === 'GET') {
        const type = queryProjection(url), state = await workspace.load();
        return sendJson(response, 200, state && type ? { projectId: state.projectId, activeDocumentId: state.activeDocumentId,
          documents: state.documents.map(doc => ({ id: doc.representationId, name: doc.name, projectionType: type,
            canvas: projectCanvas(doc.document, type, doc.history?.diagramRevisions) })) } : state);
      }
      if (request.method !== 'PUT') return sendJson(response, 405, { error: 'method not allowed' });
      // Workspace saves include revision histories and captured source evidence.
      return sendJson(response, 200, await workspace.save(await readBody(request, 64 * 1024 * 1024)));
    }
    if (url.pathname === '/api/mapping/chat') return handleLocalChat(request, response, chat);
    const groupGraph = url.pathname.match(/^\/api\/mapping\/project-groups\/([^/]+)\/graph$/);
    if (groupGraph) {
      if (request.method !== 'GET') return sendJson(response, 405, { error: 'method not allowed' });
      const graph = await diagrams.groupGraph(decodeURIComponent(groupGraph[1]));
      return graph ? sendJson(response, 200, graph) : sendJson(response, 404, { error: 'Unknown project group' });
    }
    if (url.pathname === '/api/mapping/project-groups' && request.method === 'POST')
      return sendJson(response, 200, await diagrams.saveGroup(await readBody(request)));
    if (url.pathname === '/api/mapping/diagrams/publish' && request.method === 'POST')
      return sendJson(response, 200, await diagrams.publishCheckpoint(await readBody(request) as import('../../../../domain/core/diagrams/checkpointPublication').CheckpointPublication));
    if (url.pathname === '/api/mapping/diagrams') {
      if (request.method !== 'POST') return sendJson(response, 405, { error: 'method not allowed' });
      return sendJson(response, 200, await diagrams.save(await readBody(request) as SaveProjectDiagramInput));
    }
    const diagram = url.pathname.match(/^\/api\/mapping\/diagrams\/([^/]+)$/);
    if (diagram) {
      if (request.method !== 'DELETE') return sendJson(response, 405, { error: 'method not allowed' });
      return sendJson(response, 200, await diagrams.delete(decodeURIComponent(diagram[1])));
    }
    if (url.pathname === '/api/mapping/prompt') {
      if (request.method !== 'POST') return sendJson(response, 405, { error: 'method not allowed' });
      const input = await selection.prepare(await readBody(request) as Record<string, unknown>);
      response.statusCode = 200;
      response.setHeader('content-type', 'application/x-ndjson; charset=utf-8');
      response.setHeader('cache-control', 'no-cache, no-transform');
      response.flushHeaders();
      const result = await selection.run(input, event => sendEvent(response, { type: 'progress', ...event }));
      sendEvent(response, { type: 'result', result });
      response.end();
      return;
    }
    return sendJson(response, 404, { error: 'API route not found' });
  };
}
