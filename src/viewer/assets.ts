import { canvasPath, catalogPath, catalogSchema, snapshotSchema } from './format';

async function readAsset(name: string, allowed: RegExp) {
  if (!allowed.test(name) || name.trim() !== name) throw Error('Invalid published asset path');
  const url = new URL(name, window.location.href);
  const response = await fetch(url, { mode: 'same-origin', credentials: 'omit', redirect: 'error' });
  if (!response.ok) throw Error('Could not load ' + name);
  return response;
}

export async function loadCatalog(name: string) {
  const result = catalogSchema.safeParse(await (await readAsset(name, catalogPath)).json());
  if (!result.success) throw Error('Invalid or unsupported canvas catalog');
  return result.data;
}

export async function loadCanvas(name: string) {
  const result = snapshotSchema.safeParse(await (await readAsset(name, canvasPath)).json());
  if (!result.success) throw Error('Invalid or unsupported canvas snapshot');
  return result.data;
}

export async function loadSource(hash: string) {
  return (await readAsset('data/source.' + hash + '.txt', /^data\/source\.[a-f0-9]{64}\.txt$/)).text();
}
