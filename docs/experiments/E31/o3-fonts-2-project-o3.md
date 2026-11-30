# Ghostty · step 4 canvas · Shared font grid replacement · sample 2

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 4 · Project all six candidates · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/e984a549-eb9b-4538-bc6c-71745d2fb73f.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v2).

## Shared font grid replacement · sample 2

```
Shared font grid replacement
|
|-- App.font_grid_set: SharedGridSet                 owns shared resources
|   `-- map / Key / SharedGrid -> [A]                shared storage structure
|
|-- Surface.font_*                                  owns reference obligation
|   |-- fields / Message.font_grid -> [B]            handoff state structure
|   `-- setFontSize(size) -> [C]                     acquire before publishing
|
`-- renderer.setFontGrid(grid)                      borrows shared grid
    |-- renderer-local caches                      owns derived render data
    `-- Thread.drainMailbox() -> [D]                install before releasing

The set owns grids; Surface retains the current reference obligation.
A queued replacement delegates release of the previous reference to the renderer thread.
Source: src/Surface.zig
src/font/SharedGridSet.zig
src/renderer/Thread.zig
src/renderer/generic.zig
```

```
[Shared font grid replacement]
```

```
[A] SharedGridSet and shared grid storage
|
|-- font_grid_set: SharedGridSet                     owned by app
|   |-- map: Map(Key, ReffedGrid)                    owns live entries
|   |   `-- ReffedGrid
|   |       |-- grid: *SharedGrid                    owns stable heap allocation
|   |       `-- ref: u32                             outstanding reference count
|   |-- lock: std.Io.Mutex                          protects map operations
|   `-- alloc / font_lib / font_discover?           shared allocation and discovery
|
|-- Key                                            owns configuration arena
|   |-- font_size: DesiredSize                      points and both dpis
|   |-- descriptors / style_offsets                 ordered font style groups
|   |-- codepoint_map / metric_modifiers             fallback and metric choices
|   `-- freetype_load_flags                         backend loading choices
|
`-- SharedGrid                                     shared across matching surfaces
    |-- resolver: CodepointResolver                 owns font resolution state
    |   |-- collection: Collection                  owns font faces and fallbacks
    |   `-- discover / codepoint_map                borrowed set and key data
    |-- metrics: Metrics                           fixed grid measurements
    |-- codepoints                                 owns codepoint lookup cache
    |-- glyphs                                     owns glyph render cache
    |   `-- Render                                 refers into matching atlas
    |-- atlas_grayscale / atlas_color               owns shared raster storage
    `-- lock: std.Io.RwLock                         coordinates shared grid access

Returned keys and grid pointers must not be freed by callers.
Grid allocations remain stable across map resizing; final deref destroys the entry.
Map equality compares Key.hashcode() values, not complete key fields.
Source: src/App.zig
src/font/SharedGridSet.zig
src/font/SharedGrid.zig
```

```
[[A] SharedGridSet and shared grid st]
```

```
[B] Font replacement state and message
|
|-- Surface                                        main-thread font state
|   |-- font_grid_key: SharedGridSet.Key             current reference handle
|   |-- font_size: DesiredSize                      requested size state
|   |   `-- points / xdpi / ydpi                    size and display density
|   |-- font_metrics: Metrics                       copied from acquired grid
|   `-- font_size_adjusted: bool                    manual size preference
|       |-- increase / decrease / set               true after successful change
|       `-- reset                                   false after successful change
|
|-- Message.font_grid                              queued replacement payload
|   |-- grid: *SharedGrid                           borrowed replacement pointer
|   |-- set: *SharedGridSet                         borrowed release endpoint
|   |-- old_key: SharedGridSet.Key                  deferred release obligation
|   `-- new_key: SharedGridSet.Key                  carried but unused by consumer
|
`-- GenericRenderer                                owns replacement-sensitive state
    |-- font_grid: *SharedGrid                      borrowed installed pointer
    |-- grid_metrics / size.cell                    copied layout measurements
    |-- font_shaper_cache: ShaperCache              owns cached shaping results
    |-- swap_chain?.frames                         owns per-frame texture state
    |   `-- grayscale_modified / color_modified     atlas synchronization markers
    `-- draw_mutex / uniforms / dirty               local replacement coordination

Surface's key can advance before the renderer installs its matching pointer.
font_size_adjusted controls size preservation on config reload; setFontSize does not change it.
new_key documents a failure fallback, but this renderer's setter returns void.
Source: src/Surface.zig
src/font/face.zig
src/renderer/message.zig
src/renderer/Thread.zig
src/renderer/generic.zig
```

```
[[B] Font replacement state and messa]
```

```
[C] Surface.setFontSize acquisition and publication
|
|-- setFontSize(size) -> !void                       main thread only
|   |-- Store font_size = size                      remember requested size
|   `-- SharedGridSet.ref(&config.font, size)        acquire replacement reference
|       |-- Key.init()                              clone key configuration
|       |-- Lock set.lock; map.getOrPut(key)         locate shared resource
|       |   |-- Reuse existing entry                discard temporary key
|       |   |   `-- Increment ref                   retain existing grid
|       |   `-- Create missing entry                initialize ref to one
|       |       `-- SharedGrid.init(resolver)       build fonts metrics atlases
|       `-- Return { Key, *SharedGrid }             unlock before returning
|
|-- Register errdefer deref(new_key)                 protect preparation failure
|   `-- setCellSize(grid.metrics cell dimensions)   prepare geometry before queue
|       |-- Notify -> surface: size / resize()      outside geometry boundary
|       `-- Notify -> services: apprt.runtime / host outside cell-size action
|
|-- mailbox.push(.font_grid, .forever)               publish replacement obligation
|   |-- Pass grid / set / old_key / new_key         keep old reference alive
|   `-- Transfer old_key release to consumer        do not deref on main thread
|
`-- Store font_grid_key / font_metrics              commit surface-side handle
    |-- queueRender() -> wakeup.notify()            request mailbox processing
    `-- Thread.drainMailbox() -> [D]                continue on renderer thread

ref() is documented as not thread-safe; this path calls it on the main thread.
Preparation failure dereferences the new grid, but font_size and geometry may already have changed.
Even an identical key acquires a reference before the old reference is released.
Source: src/Surface.zig
src/font/SharedGridSet.zig
src/font/SharedGrid.zig
```

```
[[C] Surface.setFontSize acquisition ]
```

```
[D] Renderer installation and old-reference release
|
|-- Thread.drainMailbox(): .font_grid                consume queued replacement
|   `-- renderer.setFontGrid(grid) -> void           render thread only
|       |-- Lock draw_mutex                         exclude concurrent drawing
|       |-- Assign font_grid = grid                 install borrowed pointer
|       |-- Reset swap_chain?.frames markers        force texture resynchronization
|       |   `-- Set grayscale_modified / color_modified = 0
|       |-- Copy grid.metrics -> grid_metrics       use fixed shared measurements
|       |-- Deinit and replace font_shaper_cache    discard old shaping results
|       |-- Set size.cell; updateFontGridUniforms() refresh cell geometry
|       |-- markDirty()                             require full cell rebuild
|       `-- Unlock draw_mutex; return               complete infallible installation
|
|-- grid.set.deref(grid.old_key) -> void             release after installation
|   |-- Lock set.lock; find entry                   serialize reference accounting
|   |-- Decrement ref when ref > 1                  preserve other users
|   `-- Destroy entry when ref == 1                 reclaim final reference
|       |-- Deinit key and grid                     release owned allocations
|       `-- Destroy grid; remove map entry          storage owned by [A]
|
`-- Defer texture sync and cell rebuilding          no old atlas reuse
    `-- Continue -> renderer: updateFrame()/drawFrame() outside frame rendering

Only renderer-local caches and synchronization markers are reset; shared atlases are not cleared.
setFontGrid does not dereference anything itself; Thread releases old_key afterward.
Surface teardown releases its final key after renderer shutdown.
Source: src/renderer/Thread.zig
src/renderer/generic.zig
src/font/SharedGridSet.zig
src/Surface.zig
```

```
[[D] Renderer installation and old-re]
```
