import { fileVersion } from './evalListVersion';
import { summarizeEvalRun, type EvalRun, type EvalRunSummary } from '../../../domain/mapping/evals/evalRun';
import { JsonDirectoryStore } from './jsonDirectoryStore';

/** Polling readers need run summaries. Histories and generated output stay on disk. */
export class FileEvalRunStore extends JsonDirectoryStore<EvalRun> {
  private summaries = new Map<string, { version: string; summary: EvalRunSummary }>();

  private async summary(id: string) {
    const version = await fileVersion(this.file(id));
    if (!version) return null;
    const cached = this.summaries.get(id);
    if (cached?.version === version) return cached.summary;
    const run = await this.read(id);
    if (!run) return null;
    const summary = summarizeEvalRun(run);
    this.summaries.set(id, { version, summary });
    return summary;
  }

  async listSummaries() {
    const ids = await this.ids();
    const present = new Set(ids);
    for (const id of this.summaries.keys()) if (!present.has(id)) this.summaries.delete(id);
    const result: EvalRunSummary[] = [];
    for (let i = 0; i < ids.length; i += 32) {
      const batch = await Promise.all(ids.slice(i, i + 32).map(id => this.summary(id)));
      for (const summary of batch) if (summary) result.push(summary);
    }
    return structuredClone(result);
  }
}
