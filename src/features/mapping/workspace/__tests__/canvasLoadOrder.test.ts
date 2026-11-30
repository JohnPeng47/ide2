import { afterEach, expect, it, vi } from 'vitest';
import { canvasLoadOrder, rememberCanvas } from '../canvasLoadOrder';

afterEach(() => vi.unstubAllGlobals());
it('opens the deep link first, warms its project group, then uses persisted recency', () => {
  const entries = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => entries.get(k), setItem: (k: string, v: string) => entries.set(k, v) });
  const ids = ['restored', 'cold', 'sibling', 'selected', 'recent', 'recentSibling', 'hidden'];
  const items = ids.map(id => ({ id, repositoryId: 'repo',
    canvasProjectId: ['sibling', 'selected', 'recentSibling'].includes(id) ? 'one' : 'two', hidden: id === 'hidden' }));
  for (const id of ['recentSibling', 'recent', 'hidden']) rememberCanvas('project', id);
  expect(canvasLoadOrder(items, 'selected', 'restored', 'project')).toEqual([
    'selected', 'recentSibling', 'sibling', 'recent', 'restored', 'cold', 'hidden'
  ]);
  expect(canvasLoadOrder(items, 'missing', 'restored', 'project')[0]).toBe('restored');
  expect(canvasLoadOrder(items, undefined, undefined, 'project')[0]).toBe('recent');
  expect(canvasLoadOrder(items, undefined, undefined, 'other')[0]).toBe('restored');
});

it('warms the selected project group across repositories and supports legacy repository groups', () => {
  const items = [
    { id: 'legacy', repositoryId: 'one' },
    { id: 'selected', projectGroupId: 'shared', repositoryId: 'one' },
    { id: 'explicit', projectGroupId: 'group-one', repositoryId: 'one' },
    { id: 'peer', projectGroupId: 'shared', repositoryId: 'two' }
  ];
  expect(canvasLoadOrder(items, 'selected', undefined, 'project')).toEqual(['selected', 'peer', 'legacy', 'explicit']);
  expect(canvasLoadOrder(items, 'legacy', undefined, 'project')).toEqual(['legacy', 'explicit', 'selected', 'peer']);
});
