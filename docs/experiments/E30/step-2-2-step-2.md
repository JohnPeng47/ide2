# Ghostty · step 2 canvas · Projection · Astra/high · sample 2

[E30 · Give one topic its own canvas](../E30.md) · [Experiment overview](../README.md)

From step 2 canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/56505a23-9c45-4d5c-a18b-51d36d77d92e.json) · Cell `3fdab9ea-8496-4e27-bebe-b6f99c3a99a1:1:alternative`

Pinned prompt **Ghostty projection of A** (v1).

## Ghostty · from step 2 · sample 2

```
renderer: GenericRenderer(GraphicsAPI)
|
|-- terminal_state / cells                         owns cpu frame data
|   |-- font_shaper / font_shaper_cache            owns shaping state
|   |-- search_matches / search_selected_match    owns message payloads
|   `-- CPU composition -> [A]
|
|-- api / swap_chain / shaders                    owns per-surface graphics
|   |-- api.device: *const Device                 borrowed through api
|   |   `-- -> services: App.device               shared graphics dependency
|   |-- swap_chain? / shaders                     owns gpu resources
|   |-- images / bg_image? / overlay?             owns visual resources
|   `-- GPU composition -> [B]
|
|-- config / font_grid / grid_metrics             rendering dependencies
|   |-- config: DerivedConfig                    owns derived settings
|   |-- font_grid: *font.SharedGrid               borrowed grid reference
|   |   `-- -> services: App.font_grid_set        external reference accounting
|   `-- Replacement and lifetime methods -> [E]
|
|-- draw_mutex: std.Io.Mutex                      shared draw-state guard
|   |-- updateFrame(state, blink) -> [C]          snapshot and build cells
|   |   `-- state: *renderer.State               borrowed during update
|   |       `-- -> surface: renderer_state       terminal access arbitration
|   `-- drawFrame(sync) -> [D]                    submit prepared graphics
|       `-- <- surface: renderer_thread / draw()  worker or synchronous host
|
`-- surface_mailbox / latest_frame                outbound presentation state
    |-- surface_mailbox -> surface: handleMessage()  borrowed address adapter
    `-- latest_frame: LatestFrame                owns exported frame slot

The Surface owns this renderer, not its terminal or shared device.
The renderer thread belongs to the outside surface diagram.
Source: src/renderer/generic.zig
src/renderer/Metal.zig
src/renderer/OpenGL.zig
```

```
[renderer: GenericRenderer(GraphicsAP]
```

```
[A] Renderer CPU frame composition
|
|-- terminal_state: terminal.RenderState          owns reusable snapshot
|   |-- rows / cols / screen / colors             captured viewport identity
|   |-- cursor: Cursor                            captured cursor appearance
|   |-- row_data: MultiArrayList(Row)              owns captured rows
|   |   |-- arena / cells: MultiArrayList(Cell)    owns row content
|   |   |-- raw / selection / highlights          row drawing metadata
|   |   `-- pin / serial / dirty                   identity and invalidation
|   |-- pending_styles: ArrayList(StyleRun)        owns deferred style runs
|   `-- dirty: false | partial | full             snapshot rebuild level
|
|-- cells: cell.Contents                          owns retained cpu buffers
|   |-- size: renderer.GridSize                   allocated grid dimensions
|   |-- bg_cells[row * columns + col]             flat background colors
|   `-- fg_rows: []CellTextRow                     owns glyph and decoration lists
|       |-- fg_rows[0]                            block cursor layer
|       |-- fg_rows[y + 1]                        terminal row layer
|       `-- fg_rows[rows + 1]                     other cursor layer
|
|-- font_shaper / font_shaper_cache / font_grid    shaping dependencies
|   |-- font_shaper: font.Shaper                   owns shaping engine
|   |-- font_shaper_cache: font.ShaperCache        owns shaped run cache
|   `-- font_grid: *font.SharedGrid                borrowed glyph raster source
|       `-- -> services: SharedGrid               shared caches and atlases
|
|-- search_matches / search_selected_match        owns transferred payloads
|   |-- search_matches?: Message.SearchMatches    owns viewport arena
|   |   `-- matches: []const highlight.Flattened   viewport highlight ranges
|   |-- search_selected_match?: SearchMatch       owns separate arena
|   `-- search_matches_dirty: bool                highlight invalidation flag
|
`-- images: image.State                           owns image map and placements
    |-- images: ImageMap                          upload and unload state
    |-- kitty_placements / overlay_placements     owns ordered placement lists
    |-- kitty_bg_end / kitty_text_end             image layer boundaries
    `-- kitty_*_generation                        cached placement validity

Snapshot storage is independent of terminal page ownership.
Copied pins are identities, not permission to dereference live page nodes.
GPU-facing cells and images are modified under draw_mutex.
Source: src/renderer/generic.zig
src/terminal/render.zig
src/renderer/cell.zig
src/renderer/image.zig
```

```
[[A] Renderer CPU frame composition]
```

```
[B] Renderer GPU resource composition
|
|-- api / shaders                                 owns per-surface backend state
|   |-- api.device: *const Device                  borrowed app dependency
|   `-- shaders: Shaders                           owns rendering pipelines
|       |-- pipelines                             background text image programs
|       `-- post_pipelines                        custom shader chain
|
|-- swap_chain: ?SwapChain                         owns buffered frame set
|   |-- frames: [swap_chain_count]FrameState       owns per-frame resources
|   |   |-- uniforms / cells / cells_bg            gpu buffers for drawing
|   |   |-- grayscale / color: Texture            owned shared-atlas copies
|   |   |-- *_modified                            per-frame synchronization versions
|   |   |-- target: Target                        owned render destination
|   |   |-- bg_image_buffer                       background geometry buffer
|   |   `-- custom_shader_state?: CustomShaderState
|   |       |-- front_texture / back_texture      owns intermediate textures
|   |       `-- sampler / uniforms                owns sampling and parameter state
|   |-- frame_index                               last acquired frame slot
|   `-- frame_sema: std.Io.Semaphore               available frame permits
|
|-- images / bg_image?                            owns uploaded image resources
|   |-- bg_image_buffer_modified                  background geometry version
|   `-- overlay?: Overlay                         owns optional diagnostic drawing
|
`-- latest_frame / display_link?                  presentation coordination state
    |-- latest_frame: LatestFrame                 owns latest exported frame
    |-- display_link: ?*DisplayLink                owns optional refresh pacer
    `-- health / presentation_health              atomic completion status

CPU updates must not overwrite a frame still in GPU use.
SwapChain.deinit() waits for all frame permits before freeing resources.
Atlas textures are per-frame copies; the font grid itself remains shared.
Source: src/renderer/generic.zig
src/renderer/Metal.zig
src/renderer/OpenGL.zig
```

```
[[B] Renderer GPU resource compositio]
```

```
[C] updateFrame: terminal snapshot to cells
|
|-- updateFrame(state, cursor_blink_visible) -> Allocator.Error!void
|   |-- CPU snapshot and buffers -> [A]             owned frame composition
|   |-- Reset terminal_state periodically          bound retained snapshot memory
|   `-- Prepare temporary arena                    frame-local auxiliary data
|
|-- state.lockDemand()                             enter terminal critical section
|   |-- Return if synchronized_output              preserve previous frame data
|   |-- scrollViewport(.bottom) if configured      follow changed bottom pin
|   |-- animationTick()                            advance kitty animation frames
|   |-- terminal_state.beginUpdate(alloc, terminal)
|   |   |-- Capture viewport rows                  consume terminal dirty flags
|   |   `-- Queue pending_styles                   defer style denormalization
|   |-- Mark search_viewport_dirty if changed      request refreshed search results
|   |-- Copy scrollbar / preedit / mouse           isolate auxiliary frame data
|   |-- images.kittyUpdate() if generations changed
|   |   `-- Acquire draw_mutex                     guard image state replacement
|   |-- Collect OSC8 links / inspector overlays    inspect synchronized source state
|   `-- state.unlockDemand()                       release terminal critical section
|
|-- terminal_state.endUpdate()                     finish owned snapshot styles
|   |-- renderCellMap()                            add configured regex links
|   |-- Clear old highlights when dirty            invalidate affected rows
|   |   `-- updateHighlightsFlattened()            selected match before other matches
|   `-- rebuildOverlay()                           prepare diagnostic overlay image
|
|-- draw_mutex.lockUncancelable()                  protect draw-consumed state
|   |-- rebuildCells(preedit, cursor_style, links)
|   |   |-- Resize cells if grid differs           reset buffers on full rebuild
|   |   |-- Skip clean rows                        retain existing glyph lists
|   |   |-- rebuildRow() for dirty rows            clear and regenerate row
|   |   |   |-- runIterator() / cache.get()        segment text into shaping runs
|   |   |   |-- font_shaper.shape() on miss        cache resulting glyph positions
|   |   |   `-- font_grid.renderGlyph() / cells.add()
|   |   |       `-- -> services: SharedGrid        obtain shared atlas coordinates
|   |   |-- setCursor() / addPreeditCell()          finish cursor and ime layers
|   |   `-- Set cells_rebuilt = true               request subsequent draw
|   |-- Cache scrollbar / update uniforms         publish drawing parameters
|   |-- images.overlayUpdate()                     stage overlay upload or unload
|   `-- draw_mutex.unlock()                        publish prepared buffers
|
`-- syncDisplayLink(null, null)                    request pacing for ready frame
    |-- Reset terminal_state.dirty                 consume snapshot invalidation
    `-- font_shaper.endFrame()                     release deferred shaping objects

No terminal lock is held during shaping.
Some terminal state changes occur under lock: scrolling, animation, dirty flags.
Source: src/renderer/generic.zig
src/terminal/render.zig
```

```
[[C] updateFrame: terminal snapshot t]
```

```
[D] drawFrame: prepared cells to presentation
|
|-- drawFrame(sync) -> !void                       enter serialized drawing
|   |-- Lock draw_mutex -> drawFrameLocked(sync)   protect shared draw inputs
|   |-- api.drawFrameStart() / surfaceSize()       establish graphics context
|   |-- Return on zero size or unrealized         avoid invalid graphics work
|   |-- Recreate missing swap_chain               recover released frame resources
|   `-- Test needs_redraw                          size cells images animation sync
|       `-- Return if unchanged                    request display-link resync
|
|-- swap_chain.nextFrame() -> *FrameState          acquire available gpu slot
|   |-- FrameState resources -> [B]                 owned buffered graphics
|   |-- Wait frame_sema / advance frame_index      prevent in-flight overwrite
|   |-- Reinitialize shaders if requested          apply pending pipeline changes
|   |-- Resize target / custom_shader_state        match size and configuration
|   |-- images.upload() / uploadBackgroundImage()  synchronize pending image data
|   |-- Sync uniforms / cells_bg / cells           upload prepared cpu buffers
|   `-- syncAtlasTexture() if modified             refresh per-frame glyph textures
|       `-- Lock font_grid shared                  protect atlas copy source
|
|-- api.beginFrame(renderer, target)               create submission context
|   |-- renderPass()                               target or custom back texture
|   |   |-- Draw background image or color         establish base layer
|   |   |-- Draw kitty_below_bg                    place bottom image layer
|   |   |-- Draw cell_bg                           apply opaque cell backgrounds
|   |   |-- Draw kitty_below_text                  place middle image layer
|   |   |-- Draw cell_text                         glyphs decorations and cursor
|   |   `-- Draw kitty_above_text / overlay        finish foreground layers
|   |-- Run post_pipelines if configured           apply custom shader chain
|   |   `-- Swap front/back textures               last pass writes frame target
|   `-- frame_ctx.complete(sync)                   submit and optionally wait
|
|-- Finish drawFrameLocked()                      run deferred cleanup
|   |-- api.drawFrameEnd()                         finish backend bookkeeping
|   |-- Push dirty scrollbar                       -> surface: handleMessage()
|   `-- Unlock draw_mutex / resync if requested    allow subsequent updates
|
`-- frameCompleted(health) -> void                 graphics completion callback
    |-- Notify changed renderer_health             -> surface: handleMessage()
    `-- swap_chain.releaseFrame()                  return frame permit

Submission completion may be asynchronous.
Errors after acquiring a frame release its permit through errdefer.
A sync draw forces redraw and waits for completion and presentation.
Source: src/renderer/generic.zig
```

```
[[D] drawFrame: prepared cells to pre]
```

```
[E] Renderer replacement and lifetime services
|
|-- setFontGrid(grid) -> void                      render-thread replacement
|   |-- Lock draw_mutex / install borrowed grid    refresh metrics and cell size
|   |-- Reset atlas versions / shaper cache        invalidate old glyph references
|   |-- updateFontGridUniforms() / markDirty()      force full cell rebuild
|   `-- Return to surface: renderer_thread         caller dereferences old grid key
|
|-- changeConfig(config) -> !void                  adopt new derived settings
|   |-- Lock draw_mutex / replace shaper           clear shaped-run cache
|   |-- Deinit old config / take config.*          transfer owned configuration
|   `-- Update uniforms / markDirty()              defer shader and target rebuilds
|
|-- setVisible(visible) -> void                    update pacing and resource policy
|   |-- syncDisplayLink()                          request main-thread pacer changes
|   `-- releaseGpuResources() when hidden          caller holds draw mutex
|       |-- SwapChain.deinit()                     wait for gpu frames then free
|       `-- Clear swap_chain                       keep images for later reuse
|
|-- threadExit() -> void                           renderer worker teardown
|   |-- Lock draw_mutex / mark unrealized          prohibit further gpu draws
|   |-- releaseGpuResources()                      release swap chain and shaders
|   |-- Deinit images / bg_image                   release retained image resources
|   `-- api.threadExit() if available              tear down graphics context last
|
`-- deinit() -> void                               final surface-side teardown
    |-- Free snapshot / search arenas / cells      release owned cpu allocations
    |-- Close display_link / release latest_frame  stop callbacks and exported frame
    `-- Free shaper / cache / config / api         preserve app-owned device

setFontGrid does not acquire or release SharedGridSet references itself.
GPU teardown precedes final deinit; hiding alone retains shaders if realized.
Source: src/renderer/generic.zig
src/renderer/Thread.zig
```

```
[[E] Renderer replacement and lifetim]
```
