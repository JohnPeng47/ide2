# Step 4 canvas · Shared font grid replacement · projection\_def · v3 · Astra/high · sample 1

[E32 · Revisit five topics with a pinned definition](../E32.md) · [Experiment overview](../README.md)

Project five A's with projection\_def (v3) · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/97cf5be4-655d-4764-8d32-0560f4502a58.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v3).

## Shared font grid replacement · v3 sample 1

```
Shared font grid replacement
|
|-- Surface font state
|   |-- key / size / metrics / adjusted -> [A]
|   `-- setFontSize(size) -> [C]
|       `-- ref() -> enqueue                 acquire before handoff
|
|-- App.font_grid_set: SharedGridSet         owns shared allocations
|   `-- map / Key / SharedGrid -> [B]
|       `-- resolver / caches / atlases      shared across surfaces
|
`-- Renderer font adoption
    |-- Message.font_grid                   carries replacement obligation
    |   `-- grid / set / old_key / new_key
    `-- setFontGrid(grid) -> [D]
        `-- invalidate -> deref(old_key)     release after adoption

The set owns grids; Surface retains the current key reference.
The renderer borrows a grid protected by that reference.
Replacement never resizes an existing shared grid.
Source: src/Surface.zig
src/font/SharedGridSet.zig
src/renderer/Thread.zig
src/renderer/generic.zig
```

```
[Shared font grid replacement]
```

```
[A] Surface font handles and replacement envelope
|
|-- Surface                                  main-thread font state
|   |-- font_grid_key: SharedGridSet.Key      retained reference token
|   |   `-- key storage: borrowed            owned by shared set
|   |-- font_size: DesiredSize               requested font geometry
|   |   `-- points / xdpi / ydpi
|   |-- font_metrics: Metrics                copied grid metrics
|   `-- font_size_adjusted: bool             manual size preference
|       |-- increase / decrease / set        true after successful change
|       `-- reset                            clears manual preference
|
|-- Message.font_grid                        queued handoff envelope
|   |-- grid: *SharedGrid                    borrowed replacement pointer
|   |-- set: *SharedGridSet                  borrowed release endpoint
|   |-- old_key: Key                         reference awaiting release
|   `-- new_key: Key                         acquired replacement token
|       `-- consumer                         no rejection branch implemented
|
`-- GenericRenderer                          per-surface font consumers
    |-- font_grid: *SharedGrid               borrowed active grid
    |-- grid_metrics / size.cell             copied font geometry
    |-- font_shaper / font_shaper_cache      owns shaping state
    |-- swap_chain?.frames[]                 owns texture synchronization state
    |   `-- grayscale_modified / color_modified
    `-- uniforms.cell_size / dirty state    derived rendering state

Surface's key can advance before the renderer consumes the message.
The old reference remains live until adoption finishes.
On config reload, font_size_adjusted preserves the requested size, not the old grid.
Source: src/Surface.zig
src/font/face.zig
src/renderer/message.zig
src/renderer/generic.zig
```

```
[[A] Surface font handles and replace]
```

```
[B] SharedGridSet and shared font storage
|
|-- App.font_grid_set: SharedGridSet          owns application font storage
|   |-- map: Map                             owns keys and grid allocations
|   |   `-- map[key]: ReffedGrid
|   |       |-- grid: *SharedGrid             stable heap allocation
|   |       `-- ref: u32                      live reference count
|   |-- alloc / font_lib / font_discover?    allocation and discovery support
|   `-- lock: Mutex                          protects map access
|
|-- Key                                      owns configuration arena
|   |-- descriptors / style_offsets          ordered font family choices
|   |-- font_size: DesiredSize               points and display density
|   |-- codepoint_map / metric_modifiers     mapping and geometry policy
|   `-- freetype_load_flags                  backend loading policy
|
`-- SharedGrid                               shared across matching surfaces
    |-- resolver: CodepointResolver          owns font resolution state
    |   |-- collection: Collection           owns faces and fallbacks
    |   `-- discover / codepoint_map         borrowed set and key data
    |-- metrics: Metrics                     fixed grid geometry
    |-- codepoints: HashMap                  owns codepoint lookup cache
    |-- glyphs: HashMap                      owns glyph render cache
    |-- atlas_grayscale / atlas_color        owns rasterized glyph storage
    `-- lock: RwLock                         protects shared cache access

SharedGrid cannot be resized or have its font family replaced in place.
Returned keys and grids must not be freed by borrowers.
ref() is documented as not thread-safe; map locking does not change that contract.
Key and set storage outlive the grid's borrowed configuration and discovery data.
Source: src/App.zig
src/font/SharedGridSet.zig
src/font/SharedGrid.zig
```

```
[[B] SharedGridSet and shared font st]
```

```
[C] Surface.setFontSize(): acquire and queue
|
|-- setFontSize(size) -> !void                main-thread entry
|   `-- Assign font_size = size               remember requested geometry
|
|-- SharedGridSet.ref(config.font, size) -> {Key, *SharedGrid}
|   |-- Key.init()                           clone key configuration
|   |-- Lock map -> getOrPut(key)             locate shared storage
|   |   |-- Reuse existing entry             discard temporary key
|   |   |   `-- Increment ref                return existing key and grid
|   |   `-- Create missing entry             allocate stable grid pointer
|   |       |-- Build collection / resolver  resolve fonts and fallbacks
|   |       `-- SharedGrid.init()            initialize caches and metrics
|   `-- Return key / grid -> [B]             acquired reference count
|
|-- Register errdefer deref(new_key)          protect pre-enqueue failures
|   `-- setCellSize(grid.metrics) -> !void    apply new cell geometry
|       |-- -> surface: size / padding       update geometry outside scope
|       |-- -> io: resize message            propagate terminal dimensions
|       `-- -> services: rt_app.performAction(.cell_size)
|
|-- mailbox.push(.font_grid, .forever)        queue required replacement
|   `-- Send grid / set / old_key / new_key
|       |-- old_key = font_grid_key          retain until consumer accepts
|       `-- new_key = acquired key          carry new reference identity
|
`-- Assign font_grid_key / font_metrics      publish queued replacement
    `-- queueRender() -> wakeup.notify()     schedule mailbox processing
        `-- Thread.drainMailbox() -> [D]     adopt before old release

Successful enqueue transfers the old-reference release obligation to the consumer.
A pre-enqueue error releases the new reference, not all prior sizing changes.
An unchanged key still acquires a reference and queues a replacement.
Source: src/Surface.zig
src/font/SharedGridSet.zig
```

```
[[C] Surface.setFontSize(): acquire a]
```

```
[D] Renderer adoption and old-reference release
|
|-- Thread.drainMailbox(): .font_grid        renderer-thread consumer
|   `-- renderer.setFontGrid(grid) -> void    unconditional adoption path
|
|-- Lock draw_mutex                         serialize renderer mutation
|   |-- Assign font_grid = grid              borrow replacement storage
|   |-- Reset swap_chain?.frames[]           invalidate texture sync markers
|   |   `-- grayscale_modified / color_modified = 0
|   |-- Copy grid.metrics -> grid_metrics    adopt fixed grid geometry
|   |-- Deinit font_shaper_cache             discard old shaping results
|   |   `-- Assign ShaperCache.init()        retain shaper, replace cache
|   |-- Assign size.cell                     use new metric dimensions
|   |-- updateFontGridUniforms()             update uniform cell size
|   |-- markDirty()                          require full cell rebuild
|   |   `-- -> renderer: updateFrame()/drawFrame()
|   |       `-- Rebuild cells / sync atlases  avoid stale atlas references
|   `-- Unlock draw_mutex                    return from setFontGrid
|
|-- grid.set.deref(grid.old_key) -> void     release only after adoption
|   |-- Lock map -> getEntry(old_key)
|   |-- Decrement ref when ref > 1           preserve other borrowers
|   `-- Destroy entry when ref == 1          release final reference
|       |-- Key.deinit()                     free owned configuration
|       |-- SharedGrid.deinit()              free resolver, caches, atlases
|       `-- Destroy grid -> remove entry     reclaim shared storage
|
`-- Preserve new reference -> [B]            no second acquisition needed
    `-- -> surface: deinit()                 release current key after shutdown

Renderer-local invalidation does not clear either shared grid's caches.
The consumer never dereferences old_key before setFontGrid returns.
Equal old and new keys balance the earlier increment without destroying the grid.
Source: src/renderer/Thread.zig
src/renderer/generic.zig
src/font/SharedGridSet.zig
src/Surface.zig
```

```
[[D] Renderer adoption and old-refere]
```
