import { revisionFixture } from '../../../../tests/support/diagramRevisions';
import { describe, expect, it } from 'vitest';
import { singleDiagramScene } from '../../../core/diagrams/projectDiagramCanvas';
import { composeScene, resolveScene, flattenGrid } from '../../../core/diagrams/lineGrid';
import { diagramProjection, resolveDiagramView } from '../diagramViewState';
import { MappingDocumentController } from '../mappingDocumentController';
import { mappingDocumentFromScene } from '../mappingDocument';
import { initialCanvasState } from '../mappingWorkspace';
import { deserializeWorkspace, serializeWorkspace } from '../mappingWorkspaceCodec';
import { displayGeometry } from '../displayModel';
import { layoutFloatingSelections } from '../floatingBoxLayout';

const ascii = 'Content\n+-- structure\n|   +-- tree\n|   |   `-- nodes\n|   `-- diagram\n`-- footer';
const setup = () => {
  const scene = singleDiagramScene(ascii);
  scene.contents = {...scene.contents, overview: revisionFixture().create({id:'overview',revision:0,ascii:scene.contents.overview.content.ascii,structureKind:'tree'}).diagram};
  return new MappingDocumentController(mappingDocumentFromScene(scene), initialCanvasState());
};
const target = (controller: MappingDocumentController, line: number) => controller.nodes().find(n => n.id === 'grid:overview')!.collapsible.subtrees.find(t => t.line === line)!;
const collapse = (controller: MappingDocumentController, line: number, collapsed = true) => controller.transact(controller.getSnapshot().version, [{method:'collapse',nodeId:'grid:overview',contentNodeId:target(controller,line).contentNodeId,collapsed}]);
const projection = (controller: MappingDocumentController) => {
  const {document,canvas} = controller.getSnapshot();
  return diagramProjection(document.scene,'overview','overview',canvas.diagramViews);
};
describe('diagram subtree view state', () => {
  it('preserves source layout while reducing displayed bounds with nested folds', () => {
    const c = setup(), before = c.getSnapshot().document;
    const bounds = () => {
      const node = c.nodes().find(n => n.id === 'grid:overview')!;
      if (node.layout !== 'grid') throw Error('Expected diagram');
      return node.geometry.bounds;
    };
    const initial = bounds();
    collapse(c,3); collapse(c,2);
    expect(projection(c).sourceLines).toEqual([1,2,6]);
    expect(bounds()).toEqual({ ...initial, columns: 13, rows: 3 });
    expect(target(c,3)).toMatchObject({expansion:'collapsed',visibleRow:undefined});
    collapse(c,2,false);
    expect(projection(c).sourceLines).toEqual([1,2,3,5,6]);
    expect(bounds()).toEqual({ ...initial, columns: 15, rows: 5 });
    expect(projection(c).rowForLine(6)).toBe(4);
    expect(projection(c).lineForRow(4)).toBe(6);
    expect(projection(c).rect({startLine:3,endLine:5,startColumn:1,endColumn:4})).toBeUndefined();
    const {document,canvas}=c.getSnapshot();
    expect(document).toEqual(before);
    const rendered=composeScene(document.scene,(content,box)=>diagramProjection(document.scene,box.id,content.id,canvas.diagramViews).ascii);
    expect(rendered.split('\n').length).toBe(ascii.split('\n').length);
    expect(rendered).not.toContain('nodes');
    expect(resolveScene(document.scene)).toEqual(resolveScene(before.scene));
    c.undo(); expect(projection(c).sourceLines).toEqual([1,2,6]); expect(bounds().rows).toBe(3);
    c.undo(true); expect(projection(c).sourceLines).toEqual([1,2,3,5,6]); expect(bounds().rows).toBe(5);
    collapse(c,3,false); expect(bounds()).toEqual(initial);
  });
  it('shrinks containing groups and retains reserved extra space while keeping the gap to the next sibling', () => {
    const c = setup();
    c.transact(0, [{ method: 'group', nodeId: 'grid:overview', id: 'group' },
      { method: 'diagram-create', id: 'sibling', ascii: 'Sibling', position: { column: 60, row: 0 } }]);
    const state = c.getSnapshot();
    const scene = structuredClone(state.document.scene);
    const diagram = flattenGrid(resolveScene(scene)).find(n => n.box.id === 'overview')!;
    diagram.box.minimumSize = { columns: diagram.bounds.columns + 5, rows: diagram.bounds.rows + 2 };
    c.commitDocument({ ...state.document, scene });
    const expanded = flattenGrid(resolveDiagramView(scene));
    collapse(c,2);
    const folded = flattenGrid(resolveDiagramView(scene, c.getSnapshot().canvas.diagramViews));
    expect(folded.find(n => n.box.id === 'overview')!.bounds).toMatchObject({ columns: 18, rows: 5 });
    expect(folded.find(n => n.box.id === 'group')!.bounds).toMatchObject({ columns: 18, rows: 5 });
    const gap = (boxes: typeof folded) => {
      const group = boxes.find(n => n.box.id === 'group')!.bounds;
      return boxes.find(n => n.box.id === 'sibling')!.bounds.column - group.column - group.columns;
    };
    expect(gap(folded)).toBe(gap(expanded));
  });
  it('rejects stale, leaf, and wrong-owner targets atomically; resets view state on source replacement and restores it on undo', () => {
    const c=setup(); collapse(c,2);
    const state=c.getSnapshot(), id=target(c,2).contentNodeId;
    expect(()=>c.transact(state.version,[{method:'collapse',nodeId:'grid:root',contentNodeId:id,collapsed:true}])).toThrow('diagram DisplayNode');
    expect(()=>c.transact(state.version,[{method:'collapse',nodeId:'grid:overview',contentNodeId:'old-revision',collapsed:true}])).toThrow('STALE_CONTENT_NODE');
    expect(()=>c.transact(state.version,[{method:'collapse',nodeId:'grid:overview',contentNodeId:id.replace('line-2','line-4'),collapsed:true}])).toThrow('no children');
    expect(c.getSnapshot()).toBe(state);
    c.transact(state.version,[{method:'replace',nodeId:'grid:overview',ascii:'New\n`-- child',structureKind:'tree'}]);
    expect(c.getSnapshot().canvas.diagramViews).toEqual({});
    c.undo(); expect(projection(c).sourceLines).toEqual([1,2,6]);
  });
  it('round-trips workspace state, accepts older workspaces and rejects invalid saved targets', () => {
    const c=setup();collapse(c,2);const s=c.getSnapshot();
    const workspace={schemaVersion:3 as const,projectId:'project',documents:[{representationId:'diagram',revisionId:'revision',name:'Test',savedName:'Test',savedScene:JSON.stringify(s.document.scene),document:s.document,canvas:s.canvas}]};
    expect(deserializeWorkspace(serializeWorkspace(workspace)).documents[0].canvas.diagramViews).toEqual(s.canvas.diagramViews);
    const old=structuredClone(workspace);delete old.documents[0].canvas.diagramViews;
    expect(deserializeWorkspace(old).documents[0].canvas.diagramViews).toBeUndefined();
    const bad=structuredClone(workspace);bad.documents[0].canvas.diagramViews!['grid:overview'].collapsedContentNodeIds.push('missing');
    expect(()=>deserializeWorkspace(bad)).toThrow('stale diagram view');
  });
  it('keeps two instances independent and prunes a removed owner', () => {
    const c=setup(),s=c.getSnapshot();
    if(s.document.scene.root.kind!=='container') throw new Error('fixture');
    c.commitDocument({...s.document,scene:{...s.document.scene,root:{...s.document.scene.root,children:[...s.document.scene.root.children,{id:'copy',kind:'diagram',contentId:'overview',position:{column:40,row:0},collapsed:false}]}}});
    collapse(c,2);
    expect(c.nodes().find(n=>n.id==='grid:copy')!.collapsible.subtrees.every(t=>t.expansion==='expanded')).toBe(true);
    c.transact(c.getSnapshot().version,[{method:'remove',nodeId:'grid:overview'}]);
    expect(c.getSnapshot().canvas.diagramViews).toEqual({});
  });
  it('moves a retained source attachment to its visible row without changing its source rectangle', () => {
    const c=setup();collapse(c,2);const {document,canvas}=c.getSnapshot();
    const rect={startLine:6,endLine:6,startColumn:1,endColumn:5};
    const state={rootIds:['selection'],nodes:{selection:{...displayGeometry(),id:'selection',kind:'selection' as const,childIds:[],expansion:'expanded' as const,sourceBoxId:'overview',sourceContentId:'overview',sourceAscii:ascii,rect,selectedIds:[],displayMode:'stacked' as const}}};
    const result=layoutFloatingSelections(state,flattenGrid(resolveScene(document.scene)),document.scene,{width:8,height:18},canvas.diagramViews);
    expect(result.nodes.selection.position).toEqual({x:0,y:36});
    expect(result.nodes.selection).toMatchObject({rect});
  });
});

it('folds tree-shaped graph revisions using their original graph anchors across reload', () => {
  const scene = singleDiagramScene(ascii);
  scene.contents = { ...scene.contents, overview: revisionFixture().create({ id: 'overview', revision: 0, ascii, structureKind: 'diagram' }).diagram };
  const c = new MappingDocumentController(mappingDocumentFromScene(scene), initialCanvasState());
  const { content, revisionId } = scene.contents.overview;
  const id = target(c, 3).contentNodeId;
  collapse(c, 3);
  expect(projection(c).sourceLines).toEqual([1, 2, 3, 5, 6]);
  const { document, canvas } = c.getSnapshot();
  const restored = new MappingDocumentController(document, canvas, 0, undefined, undefined, c.exportHistory());
  expect(target(restored, 3)).toMatchObject({ contentNodeId: id, expansion: 'collapsed' });
  expect(restored.getSnapshot().document.scene.contents.overview).toMatchObject({ content, revisionId });
  collapse(restored, 3, false);
  expect(projection(restored).ascii).toBe(ascii);
});
