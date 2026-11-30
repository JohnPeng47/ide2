# Ghostty · step 4 canvas · Projection · Astra/high · sample 1

[E30 · Give one topic its own canvas](../E30.md) · [Experiment overview](../README.md)

From step 4 canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/22a0baf4-69e8-41e9-b47d-b1411d418d6e.json) · Cell `3fdab9ea-8496-4e27-bebe-b6f99c3a99a1:1:alternative`

Pinned prompt **Ghostty projection of A** (v1).

## Ghostty · from step 4 · sample 1

```
renderer: Renderer(GraphicsAPI)
|
|-- terminal_state: terminal.RenderState owns -> [A]
|   `-- updateFrame(state, blink) -> [C]             snapshot acquisition
|
|-- font_shaper: font.Shaper owns                   text shaping engine
|   |-- font_shaper_cache: font.ShaperCache owns    reusable shaped runs
|   `-- font_grid: *font.SharedGrid borrowed        shared glyph storage
|       `-- -> services: App.font_grid_set          external reference owner
|
|-- cells: cell.Contents owns -> [D]                cpu draw inputs
|   |-- uniforms / custom_shader_uniforms          current shader inputs
|   `-- images / bg_image / overlay owns           image rendering state
|
|-- api: GraphicsAPI owns                          per-surface backend state
|   |-- device borrowed -> services: App.device     application graphics dependency
|   |-- swap_chain: ?SwapChain owns -> [B]          in-flight frame storage
|   |-- shaders: Shaders owns                      compiled drawing pipelines
|   `-- drawFrame(sync) -> [E]                     gpu submission path
|
|-- draw_mutex: Mutex owns                         draw-state exclusion
|   |-- config / size / grid_metrics               derived rendering settings
|   |-- focused / visible / display_realized       rendering eligibility state
|   `-- setFontGrid() / threadExit() / deinit() -> [F]
|
`-- surface_mailbox: surface.Mailbox                borrowed message endpoint
    |-- search_matches / search_selected_match     owns received arenas
    |-- display_link?                              owns refresh pacing handle
    |-- latest_frame: LatestFrame owns             optional exported frame slot
    `-- health / presentation_health               atomic status reports

Surface owns this renderer, not the reverse. Terminal state, the shared font grid and the application device retain their external owners.
Source: src/renderer/generic.zig
src/renderer/Metal.zig
src/renderer/OpenGL.zig
```

```
[renderer: Renderer(GraphicsAPI)]
```

```
[A] RenderState and captured rows
|
|-- terminal_state: RenderState owns             renderer-local snapshot
|   |-- rows / cols / screen                     captured viewport identity
|   |-- colors: Colors                          resolved terminal colors
|   |-- cursor: Cursor                          copied cursor presentation
|   |   |-- active / viewport?                   screen and viewport positions
|   |   `-- cell / style / visible / blinking    cursor drawing inputs
|   `-- dirty: false | partial | full            rebuild scope indicator
|
|-- row_data: MultiArrayList(Row) owns           top-to-bottom captured rows
|   |-- Row.arena owns                          variable row payloads
|   |-- Row.cells: MultiArrayList(Cell) owns     copied cell data
|   |-- Row.raw / dirty                         row metadata and invalidation
|   |-- Row.selection / highlights              row-local highlight ranges
|   |-- Row.pin / serial                        copied storage identity
|   |   `-- -> page-storage: Node.serial         external generation source
|   `-- Row.applied_styles / placeholders       style and image bookkeeping
|
|-- pending_styles: ArrayList(StyleRun) owns     deferred style expansion
|   |-- selection_cache?                        avoids repeated range work
|   |-- viewport_pin?                           untracked comparison value
|   `-- overscan_request / overscan             optional surrounding rows
|
|-- kitty: Kitty.Data owns                      image placement snapshot
|   `-- imagePlacementIterator()                positioned placement view
|
`-- search_matches / search_selected_match      renderer-owned message arenas
    |-- match.chunks: node / serial / ranges    flattened search coordinates
    |-- search_matches_dirty                   pending highlight invalidation
    `-- -> surface: search                     external result producer

Captured rows belong to the renderer; terminal pages do not. Copied pins are not permission to dereference live page nodes after unlocking. endUpdate completes deferred styles before snapshot consumers run.
Source: src/terminal/render.zig
src/renderer/generic.zig
src/renderer/Thread.zig
```

```
[[A] RenderState and captured rows]
```

```
[B] SwapChain and frame resources
|
|-- swap_chain: ?SwapChain owns                  reusable gpu frame ring
|   |-- frames: [swap_chain_count]FrameState     independently writable slots
|   |-- frame_index                             rotating slot index
|   `-- frame_sema: Semaphore                    available slot permits
|
|-- FrameState owns                             one in-flight resource set
|   |-- uniforms: UniformBuffer                 frame shader parameters
|   |-- cells / cells_bg                        foreground and background buffers
|   |-- grayscale / color: Texture              local font atlas copies
|   |   `-- grayscale_modified / color_modified copied atlas revision counters
|   |-- target: Target                          final rendering destination
|   |   `-- target_config_modified              target recreation revision
|   |-- bg_image_buffer / bg_image_buffer_modified
|   `-- custom_shader_state?: CustomShaderState owns
|       |-- front_texture / back_texture        alternating intermediate targets
|       `-- sampler / uniforms                  postprocessing draw inputs
|
|-- shaders: Shaders owns                       shared across frame slots
|   |-- pipelines                               background text image pipelines
|   `-- post_pipelines                          ordered custom shader passes
|
|-- images: image.State owns                    outside the frame ring
|   |-- images: ImageMap                        staged pixels and gpu images
|   |-- kitty_placements / overlay_placements   ordered image draw positions
|   `-- kitty_bg_end / kitty_text_end           image layer boundaries
|
`-- latest_frame: LatestFrame owns              optional presentation handoff
    |-- mutex / latest?: ExportedFrame          single protected output slot
    `-- -> services: apprt.runtime              external frame consumer

Frame slots cannot be reused until completion returns a semaphore permit. Font atlas textures are per-frame copies, not ownership of the shared font grid. Occlusion releases the frame ring but retains image state.
Source: src/renderer/generic.zig
src/renderer/image.zig
```

```
[[B] SwapChain and frame resources]
```

```
[C] updateFrame(state, cursor_blink_visible)
|
|-- Prepare temporary storage                    update entry
|   |-- Reset terminal_state every 100000 updates
|   `-- Create arena; defer font_shaper.endFrame()
|
|-- state.lockDemand()                          acquire terminal access
|   |-- Return if synchronized_output is enabled
|   |-- scrollViewport(.bottom) if configured and bottom pin changed
|   |-- kitty_images.animationTick()             advance due animation frames
|   |   `-- Save kitty_animation_next_ms         next update deadline
|   |-- terminal_state.beginUpdate()             capture changed terminal data
|   |   |-- Consume terminal and screen dirty flags
|   |   `-- Set search_viewport_dirty if snapshot changed
|   |-- Copy scrollbar / mouse / preedit / inspector features
|   |-- images.kittyRequiresUpdate()             detect changed image state
|   |   `-- Lock draw_mutex -> kittyUpdate() -> unlock
|   |-- terminal_state.linkCells()               collect hovered osc8 cells
|   `-- state.unlockDemand()                     release terminal access
|
|-- terminal_state.endUpdate()                   finish copied style data
|   |-- config.links.renderCellMap()             add regex link highlights
|   `-- updateHighlightsFlattened()              refresh search highlighting
|       |-- Clear previous highlights; dirty affected rows
|       |-- Apply selected match before other matches
|       `-- Compare copied node / serial / row ranges
|
|-- rebuildOverlay()                            prepare inspector image
|   `-- Lock draw_mutex                         protect draw-visible changes
|       |-- rebuildCells() -> [D]                shape snapshot into cells
|       |-- Update scrollbar cache and background uniforms
|       |-- images.overlayUpdate()               stage persistent overlay data
|       `-- updateCustomShaderUniformsFromState()
|
`-- Unlock draw_mutex; clear snapshot dirty state
    |-- syncDisplayLink()                       request appropriate refresh pacing
    `-- Return; release temporary arena         preserve persistent draw inputs

The shared state is borrowed from surface: renderer_state, whose terminal points to io: terminal. This operation also mutates terminal bookkeeping under lock; drawFrame never needs that terminal lock. Allocation errors propagate before the non-failing completion section; later rendering errors are logged.
Source: src/renderer/generic.zig
src/terminal/render.zig
```

```
[[C] updateFrame(state, cursor_blink_]
```

```
[D] rebuildCells and row shaping
|
|-- cells: Contents owns                         reusable cpu geometry
|   |-- bg_cells[row * columns + col]            flat background colors
|   |-- fg_rows[y + 1]                           glyphs and text decorations
|   `-- fg_rows[0] / fg_rows[rows + 1]           cursor ordering slots
|
|-- Resize cells if snapshot dimensions changed
|   |-- Update uniforms.grid_size
|   `-- Reset all cells for full dirty or resize
|       `-- Initialize padding extension flags
|
|-- Compute preedit_range from visible cursor
|   `-- Rebuild full or dirty rows only
|       |-- Clear dirty row; clear its dirty flag
|       |-- rebuildRow()                         transform copied cell data
|       |   |-- runIterator()                    split font shaping runs
|       |   |-- Resolve selection before search highlighting
|       |   |-- Resolve colors / links / decorations
|       |   |-- font_shaper_cache.get(run)       reuse shaped glyph positions
|       |   |   `-- Miss -> shape(run) -> cache.put()
|       |   `-- addGlyph() -> font_grid.renderGlyph()
|       |       `-- Append atlas coordinates and positioned glyphs
|       `-- Clear row on rebuildRow failure; continue
|
|-- Clear previous cursor; choose cursor rendering
|   |-- Skip cursor if offscreen, preedit active or style absent
|   `-- addCursor(); update block-cursor uniforms
|
`-- addPreeditCell() for reserved preedit positions
    |-- Log individual glyph failures; continue
    `-- Set cells_rebuilt = true                 request a subsequent draw

Unchanged rows retain their geometry. Shaping cache entries are renderer-owned; glyph rasterization uses the borrowed grid from services: App.font_grid_set. Cursor and preedit handling are separate from ordinary row glyphs.
Source: src/renderer/generic.zig
src/renderer/cell.zig
```

```
[[D] rebuildCells and row shaping]
```

```
[E] drawFrame(sync) and completion
|
|-- Lock draw_mutex -> drawFrameLocked(sync)
|   |-- api.drawFrameStart(); query api.surfaceSize()
|   |-- Return for zero size or unrealized display
|   |-- Recreate missing swap_chain lazily
|   `-- Skip unchanged asynchronous frame
|       `-- Require size / cells / images / animation / sync changes
|
|-- swap_chain.nextFrame()                       wait and reserve frame slot
|   |-- Clear cells_rebuilt / images_rebuilt
|   |-- Reinitialize shaders when requested
|   `-- Reconcile custom shader state and target size/configuration
|
|-- Upload frame inputs                         populate reserved resources
|   |-- images.upload(); uploadBackgroundImage()
|   |-- Update custom shader frame uniforms
|   |-- Sync uniforms / background cells / foreground rows
|   |-- Sync changed background-image buffer
|   `-- Sync changed font atlas textures
|       `-- Hold font_grid shared lock during atlas copy
|
|-- api.beginFrame() -> renderPass()             encode ordered drawing steps
|   |-- Draw background image or background color
|   |-- Draw kitty_below_bg -> opaque cell backgrounds
|   |-- Draw kitty_below_text -> text glyphs
|   |-- Draw kitty_above_text -> inspector overlay
|   `-- Run custom post_pipelines if present
|       |-- Swap intermediate front/back textures after each pass
|       `-- Write final pass to frame.target
|
|-- Complete passes -> frame_ctx.complete(sync)
|   |-- api.drawFrameEnd(); attempt scrollbar message
|   |   `-- -> surface: surfaceMailbox()         external ui notification
|   `-- Unlock draw_mutex; resync display link if requested
|
`-- frameCompleted(health)                      graphics completion callback
    |-- Update atomic health; notify on change
    `-- swap_chain.releaseFrame()               return slot permit

Synchronous calls request completion and presentation before returning. Successful submission releases its slot through frameCompleted; errors after reservation release it through errdefer. Drawing uses prepared buffers, not live terminal pages.
Source: src/renderer/generic.zig
```

```
[[E] drawFrame(sync) and completion]
```

```
[F] Renderer resource transitions
|
|-- setFontGrid(grid) -> void                    render-thread replacement
|   |-- Lock draw_mutex; install borrowed grid
|   |-- Reset frame atlas revisions and owned shaping cache
|   |-- Update metrics / cell size / uniforms; markDirty()
|   `-- -> surface: renderer_thread              releases old grid afterward
|
|-- setVisible(visible) -> void                  occlusion transition
|   |-- syncDisplayLink(); lock draw_mutex when hiding
|   `-- releaseGpuResources() -> void
|       |-- Wait for in-flight frames; destroy swap_chain
|       `-- Destroy shaders only when unrealized; retain images
|
|-- displayUnrealized() -> void                  main-thread eligibility change
|   |-- Clear display_realized under draw_mutex
|   `-- displayRealized() -> !void
|       `-- Restore eligibility; request lazy resource rebuilding
|
|-- threadExit() -> void                         render-thread teardown
|   |-- Mark unrealized; release frame ring and shaders
|   |-- Destroy images and background image
|   `-- api.threadExit() if supported            tear down backend context
|
|-- deinit() -> void                             remaining ownership cleanup
|   |-- Free snapshot / search arenas / overlay / latest frame
|   |-- Close display link; free cells / shaper / cache / config
|   `-- api.deinit()                             release backend wrapper state
|
`-- pushFrame(frame) -> void / takeFrame() -> ?ExportedFrame
    |-- Replace and release older queued output under mutex
    `-- Transfer taken frame to services: apprt.runtime

GPU resources are released before backend context teardown. deinit does not independently destroy the swap chain or shaders. Neither cleanup path owns the application device or decrements the borrowed font-grid reference.
Source: src/renderer/generic.zig
src/renderer/Thread.zig
```

```
[[F] Renderer resource transitions]
```
