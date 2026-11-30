import { boxesOverlap, flattenGrid, layoutScene, resolveScene, type GridBounds, type GridBox, type GridPoint, type LineGridScene, type ResolvedGridBox } from './lineGrid';

/** Preserve the blank cells between occupied intervals on each axis. Aligned
 * diagrams share the furthest trailing edge, so simultaneous resizes don't add twice. */
export function resizeOffsets(before: readonly GridBounds[], after: readonly GridBounds[]): GridPoint[] {
  const offsets = before.map(() => ({ column: 0, row: 0 }));
  for (const [axis, size] of [['row', 'rows'], ['column', 'columns']] as const) {
    if (!before.some((box, i) => box[size] !== after[i][size] || box[axis] !== after[i][axis])) continue;
    const indices = before.map((_, i) => i);
    const starts = indices.slice().sort((a, b) => before[a][axis] - before[b][axis]);
    const end = (i: number) => before[i][axis] + before[i][size];
    const ends = indices.sort((a, b) => end(a) - end(b));
    let cursor = 0, oldEnd = -Infinity, newEnd = -Infinity;
    for (const i of starts) {
      while (cursor < ends.length && end(ends[cursor]) <= before[i][axis]) {
        const j = ends[cursor++];
        oldEnd = end(j);
        newEnd = Math.max(newEnd, after[j][axis] + offsets[j][axis] + after[j][size]);
      }
      if (cursor) offsets[i][axis] = newEnd - oldEnd;
    }
  }
  return offsets;
}

export function translateGrid(node: ResolvedGridBox, offset: GridPoint): ResolvedGridBox {
  if (!offset.column && !offset.row) return node;
  return { ...node, origin: { column: node.origin.column + offset.column, row: node.origin.row + offset.row },
    bounds: { ...node.bounds, column: node.bounds.column + offset.column, row: node.bounds.row + offset.row },
    children: node.children.map(child => translateGrid(child, offset)) };
}

function samePosition(a: GridPoint, b: GridPoint) { return a.column === b.column && a.row === b.row; }

/** Reflow existing siblings bottom up. Explicit placements and newly inserted
 * diagrams retain their authored coordinates. Groups move as a unit in their parent. */
export function resizeGridScene(before: LineGridScene, after: LineGridScene): LineGridScene {
  const previous = new Map(flattenGrid(resolveScene(before)).map(node => [node.box.id, node]));
  const visit = (box: GridBox): GridBox => {
    if (box.kind !== 'container' || box.collapsed) return box;
    const prior = previous.get(box.id);
    const children = box.children.map(visit);
    if (prior?.children.length) {
      const siblings = new Map(prior.children.map(child => [child.box.id, child]));
      const matched = children.flatMap((child, index) => {
        const old = siblings.get(child.id);
        if (!old || !samePosition(old.box.position, child.position)) return [];
        return [{ index, before: { ...old.bounds, column: old.bounds.column - prior.origin.column, row: old.bounds.row - prior.origin.row },
          after: resolveScene({ ...after, root: child }).bounds }];
      });
      const shifts = resizeOffsets(matched.map(m => m.before), matched.map(m => m.after));
      matched.forEach(({ index }, i) => {
        const offset = shifts[i], child = children[index];
        if (offset.column || offset.row) children[index] = { ...child, position: { column: child.position.column + offset.column, row: child.position.row + offset.row } };
      });
    }
    return children.every((child, i) => child === box.children[i]) ? box : { ...box, children };
  };
  const root = visit(after.root);
  return root === after.root ? after : { ...after, root };
}

function settleCollisions(scene: LineGridScene, changedId: string) {
  const overlaps = (node: ResolvedGridBox): boolean => node.children.some((child, i) =>
    node.children.slice(i + 1).some(other => boxesOverlap(child.bounds, other.bounds)) || overlaps(child));
  return overlaps(resolveScene(scene)) ? layoutScene(scene, changedId) : scene;
}

/** Private tool calls must still produce valid geometry for subsequent reads.
 * Remember collision-driven moves so the commit can lay out the net resize once. */
export class DeferredGridResize {
  private displaced = new Map<string, { original: GridPoint; temporary: GridPoint }>();
  resized = false;
  copy() {
    const copy = new DeferredGridResize();
    copy.displaced = new Map(this.displaced); copy.resized = this.resized;
    return copy;
  }
  place(scene: LineGridScene, changedId: string) {
    this.resized = true;
    const next = settleCollisions(scene, changedId);
    if (next === scene) return scene;
    const original = new Map(flattenGrid(resolveScene(scene)).map(n => [n.box.id, n.box.position]));
    for (const { box } of flattenGrid(resolveScene(next))) {
      const start = original.get(box.id)!;
      if (samePosition(start, box.position)) continue;
      const old = this.displaced.get(box.id);
      this.displaced.set(box.id, { original: old && samePosition(old.temporary, start) ? old.original : start, temporary: box.position });
    }
    return next;
  }
  moved(id: string) { this.displaced.delete(id); }
  finish(before: LineGridScene, after: LineGridScene) {
    if (!this.resized) return after;
    const reset = (box: GridBox): GridBox => {
      const displacement = this.displaced.get(box.id);
      const position = displacement && samePosition(displacement.temporary, box.position) ? displacement.original : box.position;
      return box.kind === 'container' ? { ...box, position, children: box.children.map(reset) } : { ...box, position };
    };
    const scene = resizeGridScene(before, { ...after, root: reset(after.root) });
    const settled = settleCollisions(scene, scene.root.id);
    const beforePositions = new Map(flattenGrid(resolveScene(after)).map(node => [node.box.id, node.box.position]));
    return flattenGrid(resolveScene(settled)).every(({ box }) => samePosition(beforePositions.get(box.id)!, box.position)) ? after : settled;
  }
}
