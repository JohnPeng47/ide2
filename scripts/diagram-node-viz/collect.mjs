// Run against a clean, dependency-installed Vitest checkout at the desired revision.
import { execFile, execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { open, mkdtemp, readFile, writeFile, mkdir, copyFile, rm, readdir, realpath } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';
import { tmpdir } from 'node:os';
const exec = promisify(execFile);

async function collectCheckout({
  repo,
  repository,
  suite = 'test:analysis:integration',
  kind = 'both',
  output,
  filters = [],
}) {
  repo = await realpath(repo);
  if (!['both', 'coverage', 'time'].includes(kind)) throw Error('Unknown collection kind');
  if (!/^[\w:-]+$/.test(suite)) throw Error('Expected a package test script name');
  const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const commit = git('rev-parse', 'HEAD').trim();
  if (git('status', '--porcelain', '--untracked-files=no').trim())
    throw Error('Collect from a clean checkout so source lines match the recorded commit');
  const pkg = JSON.parse(await readFile(path.join(repo, 'package.json'), 'utf8'));
  if (!pkg.scripts?.[suite]) throw Error('Unknown test suite ' + suite);
  const files = git('ls-tree', '-rz', '--name-only', commit)
    .split('\0')
    .filter(
      (f) =>
        /\.[cm]?[jt]sx?$/.test(f) &&
        !/(^|\/)(__tests__|__fixtures__|tests?|fixtures|dist|build|node_modules|vendor|benchmarks|artifacts|docs|examples|investigations|corpus|exports)\//.test(
          f,
        ) &&
        !/\.(?:test|spec|integration)\./.test(f),
    );
  const allowed = new Set(files);
  const destination = path.resolve(
    output ?? path.join(process.cwd(), 'artifacts', 'diagram-node-metrics', commit),
  );
  await mkdir(destination, { recursive: true });
  const run = await mkdtemp(path.join(destination, 'run-'));
  const temp = await mkdtemp(path.join(repo, '.diagram-node-metrics-'));
  const hashes = Object.fromEntries(
    await Promise.all(
      files.map(async (file) => [
        file,
        createHash('sha256')
          .update(await readFile(path.join(repo, file)))
          .digest('hex'),
      ]),
    ),
  );
  const record = {
    schemaVersion: 1,
    commit,
    repository,
    suite,
    filters,
    kind,
    startedAt: new Date().toISOString(),
    files: hashes,
  };
  try {
    const command = pkg.scripts[suite].trim().split(/\s+/);
    if (command[0] !== 'vitest' || command[1] !== 'run' || command.some((arg) => /[;&|`$]/.test(arg)))
      throw Error('Select a package script running vitest run directly');
    const coverage =
      kind === 'time'
        ? { enabled: false }
        : {
            enabled: true,
            provider: 'v8',
            reporter: ['json'],
            reportOnFailure: true,
            reportsDirectory: path.join(run, 'coverage'),
            include: files,
          };
    const setupFiles = [];
    if (kind !== 'coverage') {
      await mkdir(path.join(run, 'profiles'));
      await copyFile(new URL('./profile-setup.mjs', import.meta.url), path.join(temp, 'profile.mjs'));
      setupFiles.push(path.join(temp, 'profile.mjs'));
    }
    await writeFile(path.join(temp, 'options.json'), JSON.stringify({ command, filters, coverage, setupFiles }));
    await copyFile(new URL('./vitest-runner.mjs', import.meta.url), path.join(temp, 'runner.mjs'));
    const log = await open(path.join(run, 'tests.log'), 'w');
    let exitCode;
    try {
      exitCode = await new Promise((resolve, reject) => {
        const proc = spawn(process.execPath, [path.join(temp, 'runner.mjs')], {
          cwd: repo,
          stdio: ['ignore', log.fd, log.fd],
          env: { ...process.env, DIAGRAM_NODE_PROFILE_DIR: path.join(run, 'profiles') },
        });
        proc.on('error', reject);
        proc.on('exit', (code, signal) => resolve(code ?? signal));
      });
    } finally {
      await log.close();
    }
    const result = { ...record, finishedAt: new Date().toISOString(), exitCode };
    if (kind !== 'time') {
      const report = JSON.parse(await readFile(path.join(run, 'coverage/coverage-final.json'), 'utf8'));
      result.lines = {};
      for (const [abs, data] of Object.entries(report)) {
        const file = path.relative(repo, abs);
        if (!allowed.has(file)) continue;
        const hits = {};
        for (const [id, s] of Object.entries(data.statementMap)) {
          const line = s.start.line;
          hits[line] = Math.max(hits[line] ?? 0, data.s[id]);
        }
        result.lines[file] = hits;
      }
      if (!Object.keys(result.lines).length)
        throw Error('No repository coverage was captured. See ' + run + '/tests.log');
    }
    if (kind !== 'coverage') {
      const stacks = new Map(),
        profiles = await readdir(path.join(run, 'profiles'));
      if (!profiles.length) throw Error('No CPU profiles were captured. See ' + run + '/tests.log');
      for (const entry of profiles) {
        const { profile, locations } = JSON.parse(await readFile(path.join(run, 'profiles', entry), 'utf8'));
        const parents = new Map();
        for (const node of profile.nodes) for (const child of node.children ?? []) parents.set(child, node.id);
        const durations = new Map();
        for (const [i, sample] of profile.samples.entries()) {
          durations.set(sample, (durations.get(sample) ?? 0) + profile.timeDeltas[i] / 1000);
        }
        for (const [sample, ms] of durations) {
          const frames = new Set();
          let id = sample,
            self = null;
          while (id !== undefined) {
            const loc = locations[id];
            if (loc && allowed.has(loc.file)) {
              const key = JSON.stringify([loc.file, loc.line]);
              frames.add(key);
              if (id === sample) self = key;
            }
            id = parents.get(id);
          }
          if (!frames.size) continue;
          const stack = JSON.stringify([self, [...frames].sort()]);
          stacks.set(stack, (stacks.get(stack) ?? 0) + ms);
        }
      }
      result.stacks = [...stacks].map(([key, ms]) => {
        const [self, frames] = JSON.parse(key);
        return { self: self && JSON.parse(self), frames: frames.map((f) => JSON.parse(f)), ms };
      });
      result.profileCount = profiles.length;
    }
    if (git('rev-parse', 'HEAD').trim() !== commit || git('status', '--porcelain', '--untracked-files=no').trim())
      throw Error('Tracked source changed during collection');
    const artifact = path.join(run, 'measurements.json');
    await writeFile(artifact, JSON.stringify(result));
    return { artifact, commit, suite, exitCode, run };
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}
/** A dirty worktree or an explicit revision is collected in its own checkout. */
export async function collectDiagramNodeMetrics(options) {
  const repository = await realpath(options.repo);
  const git = (...args) => execFileSync('git', args, { cwd: repository, encoding: 'utf8' }).trim();
  const commit = git('rev-parse', '--verify', '--end-of-options', (options.commit ?? 'HEAD') + '^{commit}');
  const destination = path.resolve(
    options.output ?? path.join(process.cwd(), 'artifacts', 'diagram-node-metrics', commit),
  );
  const ready = await import('node:fs').then(
    (fs) =>
      fs.existsSync(path.join(repository, 'node_modules/vitest/package.json')) &&
      (options.kind === 'time' ||
        fs.existsSync(path.join(repository, 'node_modules/@vitest/coverage-v8/package.json'))),
  );
  if (ready && !options.commit && !git('status', '--porcelain', '--untracked-files=normal')) {
    return collectCheckout({ ...options, repo: repository, repository, output: destination });
  }
  const temp = await mkdtemp(path.join(tmpdir(), 'diagram-node-collector-')),
    checkout = path.join(temp, 'repo');
  try {
    await exec('git', ['clone', '--local', '--quiet', '--no-checkout', '--', repository, checkout]);
    await exec('git', ['-c', 'core.hooksPath=/dev/null', 'checkout', '--quiet', '--detach', commit], {
      cwd: checkout,
    });
    await exec('npm', ['ci', '--no-audit', '--no-fund'], { cwd: checkout, maxBuffer: 8 * 1024 * 1024 });
    const pkg = JSON.parse(await readFile(path.join(checkout, 'node_modules/vitest/package.json'), 'utf8'));
    if (
      options.kind !== 'time' &&
      !(await import('node:fs')).existsSync(path.join(checkout, 'node_modules/@vitest/coverage-v8/package.json'))
    ) {
      const tools = path.join(temp, 'provider');
      await exec('npm', [
        'install',
        '--prefix',
        tools,
        '--no-audit',
        '--no-fund',
        '--ignore-scripts',
        '--legacy-peer-deps',
        '@vitest/coverage-v8@' + pkg.version,
      ]);
      const { symlink } = await import('node:fs/promises');
      await symlink(path.join(checkout, 'node_modules/vitest'), path.join(tools, 'node_modules/vitest'), 'dir');
      await symlink(
        path.join(tools, 'node_modules/@vitest/coverage-v8'),
        path.join(checkout, 'node_modules/@vitest/coverage-v8'),
        'dir',
      );
    }
    return await collectCheckout({ ...options, repo: checkout, repository, output: destination });
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}
export const collectTestCoverage = (args) => collectDiagramNodeMetrics({ ...args, kind: 'coverage' });
export const collectCallTime = (args) => collectDiagramNodeMetrics({ ...args, kind: 'time' });
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values, positionals } = parseArgs({
    options: Object.fromEntries(['repo', 'suite', 'kind', 'output', 'commit'].map((k) => [k, { type: 'string' }])),
    allowPositionals: true,
  });
  if (!values.repo) throw Error('Pass --repo <checkout>');
  const result = await collectDiagramNodeMetrics({ ...values, filters: positionals });
  console.log(JSON.stringify(result));
  if (result.exitCode !== 0) process.exitCode = 1;
}
