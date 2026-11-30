import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { selectClientProfile } from './profiles';

const { values } = parseArgs({ options: {
  profile: { type: 'string' }, canvases: { type: 'string' }, out: { type: 'string' }
} });
const features = selectClientProfile(values.profile);
if (features.authoringTools) {
  if (values.canvases || values.out) throw Error('--canvases and --out apply to the static profile');
  const npm = process.env.npm_execpath;
  const result = npm
    ? spawnSync(process.execPath, [npm, 'run', 'build'], { stdio: 'inherit' })
    : spawnSync('npm', ['run', 'build'], { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
} else {
  const { buildViewer } = await import('../viewer/build');
  await buildViewer(values.canvases, values.out);
}
