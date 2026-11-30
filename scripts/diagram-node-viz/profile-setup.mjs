// Vitest setup file, copied into the target checkout by the collector.
import { beforeAll, afterAll } from 'vitest';
import { Session } from 'node:inspector';
import { SourceMap } from 'node:module';
import { fileURLToPath } from 'node:url';
import { relative, isAbsolute, join } from 'node:path';
import { writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

const inspector = new Session();
const scripts = new Map();
const send = (command, params = {}) =>
  new Promise((resolve, reject) =>
    inspector.post(command, params, (err, result) => (err ? reject(err) : resolve(result))),
  );
function localFile(url) {
  if (!url?.startsWith('file:')) return;
  const file = relative(process.cwd(), fileURLToPath(url));
  if (!file.startsWith('..') && !isAbsolute(file) && !file.split('/').includes('node_modules')) return file;
}
inspector.connect();
inspector.on('Debugger.scriptParsed', ({ params }) => {
  const file = localFile(params.url);
  if (file) scripts.set(params.scriptId, { file, mapUrl: params.sourceMapURL });
});
await send('Debugger.enable');
await send('Profiler.enable');
beforeAll(async () => {
  await send('Profiler.start');
});
afterAll(async () => {
  try {
    const { profile } = await send('Profiler.stop');
    const locations = {};
    for (const { id, callFrame } of profile.nodes) {
      const script = scripts.get(callFrame.scriptId);
      if (!script || callFrame.columnNumber < 0 || callFrame.lineNumber < 0) continue;
      let file = script.file,
        line = callFrame.lineNumber + 1;
      if (script.mapUrl?.startsWith('data:')) {
        if (!script.map) {
          const [header, payload] = script.mapUrl.split(/,(.*)/s);
          script.map = new SourceMap(
            JSON.parse(
              header.includes(';base64') ? Buffer.from(payload, 'base64').toString() : decodeURIComponent(payload),
            ),
          );
        }
        const entry = script.map.findEntry(callFrame.lineNumber, callFrame.columnNumber);
        if (entry.originalLine === undefined) continue;
        // Only keep single-source transforms pointing back to this repository file.
        const source = decodeURIComponent(entry.originalSource ?? '').replaceAll('\\', '/');
        if (
          source !== file &&
          !source.endsWith('/' + file) &&
          !(script.map.payload.sources.length === 1 && source.split('/').at(-1) === file.split('/').at(-1))
        )
          continue;
        line = entry.originalLine + 1;
      } else if (!/\.[cm]?js$/.test(file)) continue;
      locations[id] = { file, line, name: callFrame.functionName };
    }
    writeFileSync(
      join(process.env.DIAGRAM_NODE_PROFILE_DIR, randomUUID() + '.json'),
      JSON.stringify({ profile, locations }),
    );
  } finally {
    inspector.disconnect();
  }
});
