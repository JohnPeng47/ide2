# Step 4 canvas · Shared font grid replacement · projection\_def · v3 · Astra/high · sample 2

[E32 · Revisit five topics with a pinned definition](../E32.md) · [Experiment overview](../README.md)

Project five A's with projection\_def (v3) · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/dacfa012-a733-4832-a2d0-d656625176d4.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v3).

## Shared font grid replacement · v3 sample 2

```
Shared font grid replacement
|
|-- surface: Surface                         per-session font state
|   |-- font fields / Message.font_grid -> [A]
|   `-- setFontSize(size) -> [C]              acquire and publish
|
|-- services: App.font_grid_set              owns shared font storage
|   |-- map[Key]: ReffedGrid -> [B]
|   `-- ref() / deref() -> [D]               reference lifetime service
|
`-- renderer: GenericRenderer                borrows installed grid
    |-- font_grid: *SharedGrid               retained by reference protocol
    `-- Thread -> setFontGrid() -> [C]       install before old release

A size change replaces a shared grid; it never resizes that grid in place.
Source: src/Surface.zig
src/font/SharedGridSet.zig
src/renderer/Thread.zig
src/renderer/generic.zig
```

```
[Shared font grid replacement]
```

```
[A] Font handoff state
|
|-- Surface                                 main-thread font bookkeeping
|   |-- font_grid_key: SharedGridSet.Key     current reference identity
|   |   `-- arena-backed data: borrowed      owned by shared set
|   |-- font_size: DesiredSize               requested font size
|   |   `-- points / xdpi / ydpi             scale-sensitive grid identity
|   |-- font_metrics: Metrics                copied grid metrics
|   `-- font_size_adjusted: bool             manual sizing policy
|       |-- true                             preserve size on reload
|       `-- false                            accept configured point size
|
|-- Message.font_grid                        queued handoff payload
|   |-- grid: *SharedGrid                    borrowed stable pointer
|   |-- set: *SharedGridSet                  borrowed release endpoint
|   `-- old_key / new_key: Key               reference transition identities
|       `-- new_key                          not read by current consumer
|
`-- GenericRenderer                         owns local derived state
    |-- font_grid: *SharedGrid               borrowed installed grid
    |-- grid_metrics / size.cell            copied geometry state
    |-- font_shaper_cache: ShaperCache       owns shaping cache
    |-- swap_chain?.frames[]                per-frame texture sync state
    |   `-- grayscale_modified / color_modified
    `-- uniforms.cell_size / terminal_state.dirty

Surface bookkeeping can lead the renderer while the message is queued.
Input actions set or clear font_size_adjusted; setFontSize itself does not.
Source: src/Surface.zig
src/font/face.zig
src/renderer/message.zig
src/renderer/generic.zig
```

```
[[A] Font handoff state]
```

```
[B] SharedGridSet storage
|
|-- App.font_grid_set: SharedGridSet         owns application font set
|   |-- alloc / font_lib / font_discover?    allocation and discovery resources
|   |-- lock: Mutex                         protects map access
|   `-- map: Map                            owns entries and keys
|       `-- entries: Key -> ReffedGrid
|           |-- ref: usize                  outstanding reference count
|           `-- grid: *SharedGrid           owns stable heap allocation
|
|-- Key                                     owns arena-backed configuration
|   |-- font_size: DesiredSize              points and display dpi
|   |-- descriptors / style_offsets         ordered font style choices
|   `-- codepoint_map / metric_modifiers / freetype_load_flags
|
`-- SharedGrid                              shared across matching surfaces
    |-- resolver: CodepointResolver         owns font resolver
    |   |-- collection: Collection          owns font faces and fallbacks
    |   `-- discover / codepoint_map        borrowed set-backed dependencies
    |-- metrics: Metrics                    fixed grid layout metrics
    |-- codepoints                          owns codepoint lookup cache
    |-- glyphs                              owns rendered glyph cache
    |-- atlas_grayscale / atlas_color       owns glyph pixel storage
    `-- lock: RwLock                        guards shared cache access

SharedGrid owns its resolver, caches and atlases; the set owns grid allocations.
Changing size selects another entry, without mutating another surface's grid.
Source: src/App.zig
src/font/SharedGridSet.zig
src/font/SharedGrid.zig
```

```
[[B] SharedGridSet storage]
```

```
[C] Font-size replacement handoff
|
|-- Surface.setFontSize(size)                enter on main thread
|   |-- Store font_size = size              update requested size first
|   |-- SharedGridSet.ref(config.font, size) -> [D]
|   |   `-- Receive new_key / grid          acquire replacement reference
|   `-- Surface.setCellSize(grid.metrics)   apply new cell geometry
|       |-- Update size.cell / padding      prepare surface geometry
|       |-- Queue resize -> surface: queueIo()
|       `-- Notify cell_size -> services: runtime.performAction()
|
|-- mailbox.push(.font_grid, .forever)       publish replacement message
|   |-- Send grid / set / old_key / new_key
|   |   `-- Retain old reference             renderer may still use it
|   |-- Store font_grid_key = new_key       after enqueue succeeds
|   |-- Copy font_metrics = grid.metrics
|   `-- Surface.queueRender()               wake mailbox consumer
|
|-- Thread.drainMailbox()                    consume on renderer thread
|   `-- renderer.setFontGrid(grid)          infallible installation
|       |-- Lock draw_mutex                 exclude concurrent drawing
|       |-- Assign font_grid = grid         switch borrowed pointer
|       |-- Reset frame texture counters    force next-frame atlas sync
|       |   `-- Set grayscale_modified / color_modified = 0
|       |-- Copy grid_metrics               metrics need no grid lock
|       |-- Deinit and recreate font_shaper_cache
|       |-- Set size.cell from metrics      update local cell geometry
|       |-- updateFontGridUniforms()        update uniforms.cell_size
|       |-- markDirty()                     set terminal_state.dirty = .full
|       `-- Unlock draw_mutex               return after installation
|
`-- grid.set.deref(grid.old_key)             retire previous reference
    |-- Keep grid when other refs remain
    |-- Destroy grid on final release
    `-- Rebuild rows / sync textures -> renderer: updateFrame()/drawFrame()

Before enqueue, errdefer releases the new reference on error; prior size updates are not rolled back.
The old reference is released after installation, not after the next draw.
Shared glyph caches are retained; renderer-local shaping and atlas-derived state are invalidated.
Source: src/Surface.zig
src/renderer/Thread.zig
src/renderer/generic.zig
```

```
[[C] Font-size replacement handoff]
```

```
[D] SharedGridSet reference service
|
|-- ref(config, font_size) -> !{Key, *SharedGrid}
|   |-- Key.init()                          derive configuration identity
|   |-- Lock map -> getOrPut(key)           locate shared entry
|   |-- Reuse existing entry                cache hit
|   |   |-- Free temporary key              retain canonical set key
|   |   `-- Increment ref -> return key / grid
|   `-- Create missing entry                cache miss
|       |-- Allocate stable grid / ref = 1
|       |-- Build collection and resolver   configure fonts and fallbacks
|       `-- SharedGrid.init()               create metrics caches atlases
|
|-- deref(key) -> void                       release one reference
|   |-- Lock map -> getEntry(key)
|   |-- Return if absent                    ignore unknown key
|   |-- Decrement when ref > 1              preserve shared allocation
|   `-- Destroy final entry                 no references remain
|       |-- Key.deinit() / grid.deinit()
|       `-- Destroy grid -> remove map entry
|
`-- deinit() -> void                        release set infrastructure
    |-- Release entries / discovery / font_lib
    `-- App.deinit(): assert count() == 0   require prior reference cleanup

Returned keys and grids belong to the set and must not be freed directly.
ref is documented as not thread-safe; Surface acquires on the main thread.
A same-key replacement increments first and decrements later, preserving the grid.
Source: src/font/SharedGridSet.zig
src/font/SharedGrid.zig
src/App.zig
```

```
[[D] SharedGridSet reference service]
```
