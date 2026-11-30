# Ghostty · step 4 canvas · Shared font grid replacement · sample 1

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 4 · Project all six candidates · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/2adf9f02-9278-4fc0-84ec-4539730e1bf2.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v2).

## Shared font grid replacement · sample 1

```
Shared font grid replacement
|
|-- Surface                                      per-session reference holder
|   |-- font_grid_key / font_size / font_metrics -> [A]
|   |   |-- font_size_adjusted: bool               manual size preference
|   |   `-- setFontSize(size) -> [C]               acquire and queue replacement
|   `-- renderer: GenericRenderer
|       |-- font_grid: *SharedGrid                 borrowed current grid
|       |-- font_shaper_cache / texture markers    owned renderer-local caches
|       `-- setFontGrid(grid) -> [D]               adopt before releasing old
|
`-- App.font_grid_set: SharedGridSet -> [B]        owns shared font resources
    |-- map: Key -> ReffedGrid                     reference-counted entries
    |   `-- grid: *SharedGrid                      owns stable heap allocation
    `-- font_lib / font_discover                   shared font infrastructure

The set owns grids; Surface retains a reference, not a private grid allocation.
The queued handoff keeps the old reference alive until renderer adoption.
Source: src/Surface.zig
src/App.zig
src/font/SharedGridSet.zig
src/renderer/Thread.zig
```

```
[Shared font grid replacement]
```

```
[A] Surface font reference and handoff payload
|
|-- Surface.font_grid_key: SharedGridSet.Key       retained reference identity
|   |-- key storage: borrowed                     owned by shared set
|   `-- app.font_grid_set: shared                  backing reference registry
|
|-- Surface.font_size: face.DesiredSize            requested font dimensions
|   |-- points / xdpi / ydpi                       size and display density
|   `-- font_metrics: font.Metrics                 copied accepted grid metrics
|
|-- Surface.font_size_adjusted: bool               manual size preference
|   |-- true                                      preserve size during reload
|   |-- false                                     accept configured size
|   `-- -> surface: updateConfig()                 outside size-selection policy
|
|-- Message.font_grid                             queued replacement payload
|   |-- grid: *SharedGrid                          borrowed replacement pointer
|   |-- set: *SharedGridSet                        borrowed release endpoint
|   |-- old_key: SharedGridSet.Key                 deferred release obligation
|   `-- new_key: SharedGridSet.Key                 newly acquired reference identity
|
`-- setFontSize(size) -> [C]                       main-thread handoff producer
    |-- -> surface: renderer_thread.mailbox        outside queue ownership
    `-- -> surface: deinit()                       releases final retained key

Key copies do not increment the reference count or own key allocations.
The message transfers responsibility for releasing the old reference.
Manual size actions set the flag; resetting size clears it.
Source: src/Surface.zig
src/renderer/message.zig
```

```
[[A] Surface font reference and hando]
```

```
[B] SharedGridSet and its owned entries
|
|-- App.font_grid_set: SharedGridSet               owns application-wide registry
|   |-- alloc / lock: Allocator / Mutex            allocation and map protection
|   |-- font_lib: Library                         owned font library
|   `-- font_discover: ?Discover                   owned lazy discovery service
|
|-- map: HashMapUnmanaged(Key, ReffedGrid)          owns keys and entries
|   |-- Key.arena: ArenaAllocator                  owns key configuration storage
|   |   |-- descriptors / style_offsets           ordered font families and styles
|   |   |-- font_size: DesiredSize                points and both dpi values
|   |   `-- codepoint_map / metric_modifiers       mappings and metric adjustments
|   |       `-- freetype_load_flags                backend-specific loading options
|   `-- ReffedGrid                                counted shared allocation
|       |-- ref: usize                            outstanding reference count
|       `-- grid: *SharedGrid                      owns stable heap allocation
|
|-- SharedGrid                                    shared across matching surfaces
|   |-- resolver: CodepointResolver               owned resolution and fallback
|   |   `-- collection: Collection                owned font collection
|   |-- metrics: Metrics                          fixed grid layout measurements
|   |-- codepoints / glyphs                        owned lookup and render caches
|   |-- atlas_grayscale / atlas_color: Atlas       owned glyph pixel storage
|   `-- lock: RwLock                               protects shared cache access
|
`-- Key.hashcode()                                registry matching identity
    |-- hash(points, xdpi, ydpi, descriptors)      size and ordered font choices
    |-- hash(maps, modifiers, load_flags)          remaining hashed settings
    `-- Map.eql(a, b): hash(a) == hash(b)          hash-based key comparison

SharedGrid cannot be resized in place; a change selects another keyed grid.
Collection borrows the set's library and key-owned metric modifiers.
Grid pointers stay stable across map resizes; callers never free them directly.
Source: src/App.zig
src/font/SharedGridSet.zig
src/font/SharedGrid.zig
```

```
[[B] SharedGridSet and its owned entr]
```

```
[C] Surface.setFontSize(size) -> !void
|
|-- Set self.font_size = size                      main-thread entry
|   `-- Read self.config.font                      configuration for grid identity
|
|-- SharedGridSet.ref(config, size) -> !{Key, *SharedGrid}
|   |-- Key.init(alloc, config, size)               build candidate identity
|   |-- Lock set.lock -> map.getOrPut(key)         registry structure -> [B]
|   |   |-- Reuse existing entry                   increment existing reference
|   |   |   `-- Deinit candidate key               return stored key and grid
|   |   `-- Allocate missing SharedGrid            initialize reference to one
|   |       `-- Build collection -> resolver       initialize caches and metrics
|   `-- Register errdefer set.deref(new_key)       release acquisition on error
|
|-- Surface.setCellSize(new_grid.metrics)          prepare geometry before enqueue
|   |-- -> surface: size / resize()                outside geometry propagation
|   `-- -> services: performAction()               outside cell-size notification
|
|-- mailbox.push(.font_grid, .forever)             wait for queue capacity
|   |-- Populate grid / set / old_key / new_key    handoff payload
|   `-- Transfer old-key release obligation        consumer adoption -> [D]
|
`-- Set self.font_grid_key = new_key               retain replacement identity
    |-- Copy self.font_metrics = grid.metrics      publish matching metrics
    `-- queueRender() -> wakeup.notify()           schedule mailbox consumption

ref() is documented as not thread-safe; Surface calls it on the main thread.
Errors before enqueue release an acquired grid, but do not roll back font_size.
A matching key still acquires a reference; later deref balances the old one.
Source: src/Surface.zig
src/font/SharedGridSet.zig
```

```
[[C] Surface.setFontSize(size) -> !vo]
```

```
[D] Renderer adoption and old-reference release
|
|-- Thread.drainMailbox(): .font_grid              consume replacement message
|   `-- renderer.setFontGrid(message.grid)         infallible adoption call
|
|-- Lock renderer.draw_mutex                      serialize draw-facing mutation
|   |-- Set self.font_grid = grid                  install borrowed replacement
|   |-- Reset swap_chain.frames texture markers    invalidate local atlas tracking
|   |   `-- Set grayscale_modified / color_modified = 0
|   |-- Copy grid.metrics -> self.grid_metrics     read fixed shared metrics
|   |-- Deinit font_shaper_cache -> init()          discard stale shaping results
|   |-- Set self.size.cell from metrics            update renderer cell geometry
|   |-- updateFontGridUniforms()                   refresh uniform cell size
|   `-- markDirty()                                require full cached-row rebuild
|
|-- Unlock renderer.draw_mutex -> return          finish adoption before release
|   `-- -> renderer: updateFrame() / drawFrame()   outside rebuild and texture sync
|
`-- message.set.deref(message.old_key)             release previous reference
    |-- Lock set.lock -> map.getEntry(old_key)     find counted entry
    |-- Decrement when ref > 1                     preserve other users' grid
    `-- Destroy when ref == 1                     remove final referenced entry
        |-- Key.deinit()                          release key-owned storage
        |-- grid.deinit() -> alloc.destroy(grid)   free caches, atlases and resolver
        `-- map.removeByPtr(entry.key_ptr)         retire registry entry

Only renderer-local caches are invalidated; shared glyph caches remain intact.
The handler installs first, then dereferences old_key; setFontGrid returns void.
new_key has a documented failure role in the payload, but this handler never uses it.
Source: src/renderer/Thread.zig
src/renderer/generic.zig
src/renderer/message.zig
src/font/SharedGridSet.zig
```

```
[[D] Renderer adoption and old-refere]
```
