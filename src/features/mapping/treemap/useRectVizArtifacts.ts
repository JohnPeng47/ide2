import { useEffect, useState } from 'react';
import { z } from 'zod';
import type {
  DiagramNodeMeasurements,
  RectMappingArtifact,
} from '../../../../domain/mapping/treemap/diagramNodeRectVizSource';

const location = z.tuple([z.string(), z.number().int().positive()]);
const artifactSchema = z
  .object({
    schemaVersion: z.literal(1),
    commit: z.string().regex(/^[a-f0-9]{40,64}$/),
    suite: z.string(),
    filters: z.array(z.string()),
    exitCode: z.union([z.number(), z.string()]),
    files: z.record(z.string(), z.string()),
    lines: z.record(z.string(), z.record(z.string(), z.number().nonnegative())).optional(),
    stacks: z
      .array(z.object({ self: location.nullable(), frames: z.array(location), ms: z.number().nonnegative() }))
      .optional(),
  })
  .refine((v) => v.lines !== undefined || v.stacks !== undefined);
interface Catalog {
  canvases: Record<string, string>;
  workloads: { id: string; name: string; commit: string; file: string }[];
}
const base = import.meta.env.BASE_URL + 'diagram-node-viz/';
async function get(file: string, signal: AbortSignal) {
  const response = await fetch(base + file, { signal });
  if (!response.ok) throw Error(`Could not load ${file} (HTTP ${response.status})`);
  return response.json();
}
export function useRectVizArtifacts(documentId: string, revisions: string[]) {
  const [catalog, setCatalog] = useState<Catalog>(),
    [mappings, setMappings] = useState<{ documentId: string; data: RectMappingArtifact }>(),
    [selected, setSelected] = useState('');
  const [loaded, setLoaded] = useState<{ file: string; data: DiagramNodeMeasurements }>(),
    [imported, setImported] = useState<DiagramNodeMeasurements>();
  const [error, setError] = useState('');
  useEffect(() => {
    const c = new AbortController();
    get('index.json', c.signal)
      .then(setCatalog)
      .catch((e) => {
        if (!c.signal.aborted) setError(String(e));
      });
    return () => c.abort();
  }, []);
  const mappingFile = catalog?.canvases[documentId];
  useEffect(() => {
    if (!mappingFile) return;
    const c = new AbortController();
    get(mappingFile, c.signal)
      .then((data) => {
        if (!c.signal.aborted) setMappings({ documentId, data });
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(String(e));
      });
    return () => c.abort();
  }, [mappingFile, documentId]);
  const archived = mappings?.documentId === documentId ? mappings.data : undefined;
  const pin = archived?.binding.corpus.kind === 'git-worktree' ? archived.binding.corpus.revision : undefined;
  const workloads = (catalog?.workloads ?? []).filter((w) => w.commit === pin || revisions.includes(w.commit));
  const workload =
    selected === 'imported' && imported
      ? 'imported'
      : (workloads.find((w) => w.id === selected)?.id ?? workloads[0]?.id ?? '');
  const file = workloads.find((w) => w.id === workload)?.file;
  useEffect(() => {
    if (!file) return;
    const c = new AbortController();
    setError('');
    get(file, c.signal)
      .then((raw) => {
        const data = artifactSchema.parse(raw);
        if (!c.signal.aborted) setLoaded({ file, data });
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(String(e));
      });
    return () => c.abort();
  }, [file]);
  async function importFile(file: File) {
    try {
      setImported(artifactSchema.parse(JSON.parse(await file.text())));
      setSelected('imported');
      setError('');
    } catch {
      setError('This file is not a diagram node measurements artifact.');
    }
  }
  return {
    archived,
    measurements: workload === 'imported' ? imported : loaded?.file === file ? loaded?.data : undefined,
    workloads: [...workloads, ...(imported ? [{ id: 'imported', name: 'Imported · ' + imported.suite }] : [])],
    workload,
    onWorkload: setSelected,
    onImport: importFile,
    error,
  };
}
