import { createHash, randomUUID } from 'node:crypto';
import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';

export async function fileVersion(file: string) {
  try {
    const info = await stat(file, { bigint: true });
    return `${info.dev}:${info.ino}:${info.ctimeNs}:${info.mtimeNs}:${info.size}`;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

// Run summaries include canvas deletion flags and reconciled judgements. Their
// comparison sources and run ownership can also change outside this server.
export function createEvalListVersion(root: string) {
  const generation = randomUUID();
  const directories = ['eval-runs', 'judgements', 'comparison-runs', 'compare-sessions'];
  const files = ['project.json', 'canvases/catalog.json', 'representations/catalog.json', 'diagram-storage-format.json'];
  return async () => {
    const hash = createHash('sha256').update(generation);
    for (const file of files) hash.update(JSON.stringify([file, await fileVersion(path.join(root, file))]));
    for (const directory of directories) {
      const dir = path.join(root, directory);
      let names: string[];
      try { names = await readdir(dir); }
      catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
        throw error;
      }
      const records = names.filter(name => name.endsWith('.json')).sort();
      for (let i = 0; i < records.length; i += 64) {
        const batch = records.slice(i, i + 64);
        const versions = await Promise.all(batch.map(name => fileVersion(path.join(dir, name))));
        hash.update(JSON.stringify(batch.map((name, j) => [directory, name, versions[j]])));
      }
    }
    return hash.digest('base64url');
  };
}
