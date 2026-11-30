# Ghostty · step 3 canvas · Projection · Astra/high · sample 2

[E30 · Give one topic its own canvas](../E30.md) · [Experiment overview](../README.md)

From step 3 canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/628106b8-26f1-4b4d-8dbe-ff0706518feb.json) · Cell `3fdab9ea-8496-4e27-bebe-b6f99c3a99a1:1:alternative`

Pinned prompt **Ghostty projection of A** (v1).

## Ghostty · from step 3 · sample 2

```
renderer: Renderer(GraphicsAPI)
|
|-- terminal_state: terminal.RenderState             owns viewport snapshot
|   |-- row_data / cursor / colors -> [A]
|   `-- updateFrame(state, blink) -> [C]
|
|-- font_shaper / font_shaper_cache                   owns shaping state
|   |-- font_grid: *font.SharedGrid                   borrowed shared cache
|   `-- cells: cell.Contents -> [D]                   owns reusable geometry
|
|-- api: GraphicsAPI                                 owns surface api state
|   |-- swap_chain: ?SwapChain -> [B]                 owns buffered frames
|   |-- shaders / images / bg_image?                  owns drawing resources
|   `-- drawFrame(sync) -> [E]
|
|-- config: DerivedConfig                            owns derived settings
|   |-- draw_mutex / uniforms / size                  coordinates draw access
|   |-- search_matches? / search_selected_match?      owns message arenas
|   `-- setFontGrid() / resource lifetime -> [F]
|
`-- surface_mailbox / display_link? / latest_frame   presentation endpoints
    |-- state argument -> surface: renderer_state    borrowed shared bridge
    |-- surface_mailbox -> services: App.mailbox      addressed runtime updates
    `-- options.device -> services: App.device       borrowed graphics dependency

Surface owns this renderer; the terminal emulator remains owned by Termio.
The renderer owns snapshots and per-surface resources, not the shared font grid.
Source: src/renderer/generic.zig
```

```
[renderer: Renderer(GraphicsAPI)]
```

```
[A] Renderer CPU working set
|
|-- terminal_state: terminal.RenderState             owns copied viewport data
|   |-- rows / cols / screen / colors / cursor        captured display context
|   |-- row_data: MultiArrayList(Row)                 owns reusable row storage
|   |   |-- arena / cells: MultiArrayList(Cell)       owns copied cell contents
|   |   |-- raw / selection / highlights             row display annotations
|   |   |-- pin / serial                             copied storage identity
|   |   `-- dirty / applied_styles                   incremental rebuild metadata
|   |-- pending_styles: ArrayList(StyleRun)           deferred style expansion
|   `-- dirty: false | partial | full                snapshot invalidation scope
|
|-- cells: cell.Contents                             owns cpu geometry buffers
|   |-- size: renderer.GridSize                      allocated grid dimensions
|   |-- bg_cells: []CellBg                           flat background grid
|   `-- fg_rows: []CellTextRow                       owns foreground row lists
|       |-- fg_rows[0]                               reserved cursor geometry
|       `-- fg_rows[y + 1]                           glyphs and text decorations
|
|-- font_shaper / font_shaper_cache                   owns shaping machinery
|   |-- font_grid: *font.SharedGrid                   borrowed shared font data
|   |   `-- font_grid -> services: SharedGrid         shared glyphs and atlases
|   `-- grid_metrics / size.cell                     copied font geometry
|
`-- search_matches? / search_selected_match?          owns received match arenas
    |-- search_matches_dirty                         highlight refresh request
    |-- cells_rebuilt / images_rebuilt               pending draw invalidation
    `-- Critical: frame-local extracted values       temporary update state
        |-- preedit / links / overlay_features       update arena allocations
        `-- mouse / scrollbar                        copied interaction state

Snapshot pins are comparison metadata, not permission to dereference terminal pages.
Clean rows and allocated capacities survive updates; snapshot memory is periodically reset.
Source: src/renderer/generic.zig
src/terminal/render.zig
src/renderer/cell.zig
```

```
[[A] Renderer CPU working set]
```

```
[B] Renderer GPU and presentation resources
|
|-- swap_chain: ?SwapChain                            owns frame resource ring
|   |-- frames: [GraphicsAPI.swap_chain_count]FrameState
|   |   |-- uniforms / cells / cells_bg               owns gpu buffers
|   |   |-- grayscale / color                        owns atlas texture copies
|   |   |   `-- grayscale_modified / color_modified  uploaded atlas revisions
|   |   |-- target / target_config_modified          owns drawable target
|   |   |-- bg_image_buffer / bg_image_buffer_modified
|   |   `-- custom_shader_state: ?CustomShaderState  owns optional postprocessing
|   |       |-- front_texture / back_texture         owns alternating targets
|   |       `-- uniforms / sampler                   owns shader inputs
|   `-- frame_index / frame_sema                     tracks available frame slots
|
|-- images: image.State                              owns image render state
|   |-- images: ImageMap                             owned pending or ready images
|   |-- kitty_placements / overlay_placements        owns placement lists
|   |-- kitty_bg_end / kitty_text_end                layer partition boundaries
|   `-- kitty_placements_generation / kitty_storage_generation
|       `-- generation comparisons                   avoid redundant image updates
|
|-- api: GraphicsAPI / shaders: Shaders               per-surface graphics resources
|   |-- bg_image: ?image.Image                       owns background image state
|   |-- uniforms / custom_shader_uniforms            cpu-side draw parameters
|   `-- display_realized / reinitialize_shaders       resource availability flags
|
`-- latest_frame: LatestFrame                        owns unconsumed export
    |-- mutex / latest: ?ExportedFrame               single-slot handoff state
    |-- display_link?                               owned refresh callback source
    `-- health / presentation_health                 atomic status channels

GPU frame resources cannot be reused until completion returns a semaphore permit.
Shared font atlases are not these per-frame texture copies.
Source: src/renderer/generic.zig
src/renderer/image.zig
```

```
[[B] Renderer GPU and presentation re]
```

```
[C] updateFrame: terminal access to prepared draw state
|
|-- updateFrame(state, cursor_blink_visible) -> Allocator.Error!void
|   |-- Reset terminal_state after 100000 updates     bound retained memory
|   `-- Create temporary arena; defer endFrame()     release shaping temporaries
|
|-- state.lockDemand()                               enter shared terminal lock
|   |-- Check synchronized_output; return if set      defer snapshot refresh
|   |-- scrollViewport(.bottom) if configured         follow changed bottom pin
|   |-- kitty_images.animationTick()                  advance due image frames
|   |-- terminal_state.beginUpdate(alloc, terminal)
|   |   |-- Capture changed rows and style runs       consume terminal dirty state
|   |   `-- Set search_viewport_dirty if needed       request search refresh
|   |-- Copy scrollbar / preedit / mouse              extract transient ui state
|   |-- images.kittyUpdate() when generations change
|   |   `-- Lock draw_mutex; set images_rebuilt       protect draw-visible images
|   |-- Collect OSC8 link cells / overlay features
|   `-- state.unlockDemand()                         release terminal access
|
|-- terminal_state.endUpdate()                       complete owned snapshot
|   |-- Expand pending styles outside shared lock
|   |-- config.links.renderCellMap()                 add regex link cells
|   `-- updateHighlightsFlattened() if dirty
|       |-- Clear old highlights; dirty affected rows
|       |-- Add selected match before other matches  establish highlight priority
|       `-- Compare copied node / serial / row range avoid stale node dereference
|
|-- rebuildOverlay(); lock draw_mutex                prepare draw-visible state
|   |-- rebuildCells(preedit, cursor_style, links) -> [D]
|   |-- Cache scrollbar changes / background color
|   |-- images.overlayUpdate()                       stage overlay image changes
|   |-- updateCustomShaderUniformsFromState()
|   `-- Unlock draw_mutex; reset snapshot dirty flag
|
`-- syncDisplayLink(null, null)                      request refresh pacing
    `-- displayLinkCallback() -> surface: renderer_thread.draw_now

The terminal is borrowed through surface: renderer_state; it is never transferred.
Only beginUpdate needs terminal access; endUpdate works on snapshot-owned memory.
Source: src/renderer/generic.zig
src/terminal/render.zig
```

```
[[C] updateFrame: terminal access to ]
```

```
[D] rebuildCells: snapshot rows to glyph geometry
|
|-- rebuildCells(preedit, cursor_style, links) -> Allocator.Error!void
|   |-- Resize Contents when grid dimensions differ
|   |-- Reset all cells for full dirty or grid change
|   `-- Compute preedit range from viewport cursor   reserve composition span
|
|-- Rebuild full or dirty rows                       retain clean row geometry
|   |-- Clear changed row; consume row dirty flag
|   |-- rebuildRow(row, cells, selection, highlights, links)
|   |   |-- font_shaper.runIterator(RunOptions)       divide text into shape runs
|   |   |   `-- Apply selection / cursor / break config
|   |   |-- Read font_shaper_cache.get(run)
|   |   |   `-- Shape cache miss; cache result        avoid repeated text shaping
|   |   |-- Resolve selection then search highlights establish display precedence
|   |   `-- font_grid.renderGlyph() -> cells.add()    emit atlas-backed geometry
|   |   `-- font_grid -> services: SharedGrid         borrowed glyph rasterization
|   `-- Clear row on rebuildRow failure              isolate failed row output
|
|-- Set cursor geometry and uniforms
|   |-- Clear previous cursor state
|   |-- Skip off-viewport, hidden or preedit cursor
|   `-- addCursor()                                  apply style and wide-cell rules
|
`-- addPreeditCell() for composition codepoints
    |-- Skip ordinary cells covered by preedit       avoid duplicate glyphs
    `-- Set cells_rebuilt = true                     force subsequent drawing

Caller holds draw_mutex; shaping consumes the owned snapshot, not live pages.
Shaper results on cache misses are borrowed until the next shaping call.
Source: src/renderer/generic.zig
src/renderer/cell.zig
```

```
[[D] rebuildCells: snapshot rows to g]
```

```
[E] drawFrame: prepared geometry to completed frame
|
|-- drawFrame(sync) -> !void                          enter draw mutex
|   |-- api.drawFrameStart(); read surfaceSize()
|   |-- Return for zero dimensions or unrealized display
|   |-- Recreate missing SwapChain                   restore released gpu buffers
|   `-- Check size / rebuilt flags / animation / sync
|       `-- Skip unchanged frame; resync display link after unlock
|
|-- swap_chain.nextFrame()                           wait for reusable frame slot
|   |-- Arrange releaseFrame() on preparation error
|   |-- Reinitialize shaders if requested
|   |-- Adjust custom shader state / uniforms / target size
|   |-- images.upload(); uploadBackgroundImage()
|   |-- Sync uniform / background / foreground buffers
|   `-- Sync changed font atlas textures
|       |-- Lock font_grid shared while copying      protect atlas source bytes
|       `-- Update per-frame atlas revision          skip unchanged uploads
|
|-- api.beginFrame(self, target)                     acquire submission context
|   |-- Draw background image or background color
|   |-- Draw kitty_below_bg images
|   |-- Draw opaque cell backgrounds
|   |-- Draw kitty_below_text images
|   |-- Draw cell_text with grayscale / color atlases
|   `-- Draw kitty_above_text images, then overlay
|
|-- Render custom post_pipelines if present
|   |-- Alternate front_texture / back_texture       feed preceding pass output
|   `-- Render final pass to frame.target
|
`-- frame_ctx.complete(sync)                         submit and optionally wait
    |-- api.drawFrameEnd(); emit cached scrollbar change
    |   `-- surface_mailbox -> services: App.mailbox  runtime scrollbar dispatch
    |-- Unlock draw_mutex                           permit prepared-state changes
    `-- frameCompleted(health)                       graphics completion callback
        |-- Notify changed renderer health
        `-- swap_chain.releaseFrame()               return gpu frame permit

Completion may occur asynchronously; sync requests wait for drawing and presentation.
The completion callback, not CPU submission alone, makes a frame reusable.
Source: src/renderer/generic.zig
```

```
[[E] drawFrame: prepared geometry to ]
```

```
[F] Renderer replacement and resource lifetime
|
|-- setFontGrid(grid: *font.SharedGrid) -> void
|   |-- Lock draw_mutex; replace borrowed grid pointer
|   |-- Reset frame atlas revisions; copy metrics
|   |-- Clear shaping cache; update cell size / uniforms
|   `-- markDirty()                                  invalidate old atlas geometry
|       `-- Return -> surface: renderer_thread       worker dereferences old grid
|
|-- releaseGpuResources() -> void                    caller holds draw mutex
|   |-- Wait for in-flight frames; free SwapChain
|   |-- Free shaders only when display is unrealized
|   `-- Retain images; drawFrame recreates frame ring
|
|-- threadExit() -> void                             render worker shutdown
|   |-- Lock draw_mutex; set display_realized = false
|   |-- releaseGpuResources(); free images / bg_image
|   `-- api.threadExit() if supported                tear down graphics context
|
|-- deinit() -> void                                 final cpu cleanup
|   |-- Free snapshot / search arenas / overlay / cells
|   |-- Release latest export; close display link
|   `-- Free shaper / cache / config; api.deinit()
|
`-- pushFrame(frame) -> void / takeFrame() -> ?ExportedFrame
    |-- Replace and release any older queued frame   latest completed frame wins
    `-- takeFrame() -> services: apprt.runtime        transfer export ownership

GPU cleanup precedes final deinit; neither operation destroys the App-owned device.
setFontGrid does not dereference the old shared grid itself.
Source: src/renderer/generic.zig
src/renderer/Thread.zig
```

```
[[F] Renderer replacement and resourc]
```
