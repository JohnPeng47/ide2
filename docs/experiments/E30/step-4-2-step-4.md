# Ghostty · step 4 canvas · Projection · Astra/high · sample 2

[E30 · Give one topic its own canvas](../E30.md) · [Experiment overview](../README.md)

From step 4 canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/eacfc3aa-3269-4d1a-bf2d-d82bde2ed3bb.json) · Cell `3fdab9ea-8496-4e27-bebe-b6f99c3a99a1:1:alternative`

Pinned prompt **Ghostty projection of A** (v1).

## Ghostty · from step 4 · sample 2

```
renderer: Renderer(GraphicsAPI)
|
|-- terminal_state / cells -> [A]                 owns cpu frame data
|   |-- terminal_state: terminal.RenderState      retained viewport snapshot
|   `-- cells: cell.Contents                      reusable draw staging
|
|-- font_grid / font_shaper                       shared fonts, local shaping
|   |-- font_grid: borrowed *SharedGrid -> services: App.font_grid_set
|   `-- font_shaper / font_shaper_cache           owns shaping state
|
|-- api / swap_chain / shaders -> [B]             owns surface graphics state
|   |-- api.device: borrowed -> services: App.device
|   `-- images / bg_image / overlay              owns presentation resources
|
|-- updateFrame(state) -> [C]                     captures and prepares content
|   |-- rebuildCells(...) -> [D]                 builds incremental geometry
|   `-- state: borrowed -> surface: renderer_state
|
|-- drawFrame(sync) -> [E]                        submits prepared content
|   |-- draw_mutex: Mutex                        serializes draw state access
|   `-- latest_frame: LatestFrame                owns optional exported frame
|
`-- config / lifecycle -> [F]                    owns derived settings
    |-- size / grid_metrics / focused / visible  cached presentation inputs
    |-- display_link? / animation clocks         pacing and animation state
    |-- health / presentation_health             atomic status values
    `-- surface_mailbox: address -> surface: surfaceMailbox()

Surface owns this renderer; the terminal and App device remain outside it.
CPU staging and GPU frame storage have separate lifetimes.
Source: src/renderer/generic.zig
src/renderer/Metal.zig
src/renderer/OpenGL.zig
```

```
[renderer: Renderer(GraphicsAPI)]
```

```
[A] Renderer CPU snapshot and staging
|
|-- terminal_state: RenderState                  owns captured content
|   |-- rows / cols / screen / colors / cursor   viewport presentation state
|   |-- dirty: false | partial | full           rebuild granularity
|   |-- row_data: MultiArrayList(Row)            owns reusable row storage
|   |   |-- arena / cells: MultiArrayList(Cell)  owns copied cell payloads
|   |   |   |-- raw: page.Cell                  copied packed attributes
|   |   |   `-- grapheme / style                 detached managed data
|   |   |-- pin / serial                         copied storage identity
|   |   |-- selection / highlights / dirty       row decoration inputs
|   |   `-- applied_styles                      retained denormalization cache
|   `-- pending_styles / kitty                  deferred styles and placements
|
|-- cells: cell.Contents                         owns shader input arrays
|   |-- size: GridSize                          staging grid dimensions
|   |-- bg_cells[row * columns + col]           dense background colors
|   `-- fg_rows: []CellTextRow                   variable glyph and decoration lists
|       |-- fg_rows[0]                           block cursor before text
|       |-- fg_rows[y + 1]                       foreground for row
|       `-- fg_rows[rows + 1]                    other cursors after text
|
|-- font_shaper / font_shaper_cache               owns shaping engine and cache
|   |-- font_grid: borrowed *SharedGrid          shared glyph and atlas access
|   `-- grid_metrics / size.cell                 cached immutable font metrics
|
|-- search_matches? / search_selected_match?      owns received message arenas
|   |-- matches: flattened highlights            copied node identities and ranges
|   `-- search_matches_dirty                     asynchronous replacement marker
|       `-- receive <- surface: renderer_thread  frees superseded message arenas
|
`-- uniforms / critical inputs                   frame preparation state
    |-- uniforms / custom_shader_uniforms        owns persistent shader values
    |-- scrollbar / scrollbar_dirty              cached runtime notification
    `-- Critical / arena                         update-local copied inputs
        `-- preedit / links / overlay_features   temporary rendering annotations

RenderState owns copied content, not terminal pages. Copied pins are not safe dereference handles.
Cell style and grapheme fields are valid only for their corresponding raw-cell tags.
Source: src/terminal/render.zig
src/renderer/cell.zig
src/renderer/generic.zig
src/renderer/Thread.zig
```

```
[[A] Renderer CPU snapshot and stagin]
```

```
[B] Renderer GPU resources
|
|-- api: GraphicsAPI                             owns surface api state
|   |-- device: borrowed *const Device           app-scoped graphics dependency
|   `-- shaders: Shaders                         owns cached graphics pipelines
|
|-- swap_chain: ?SwapChain                        owns reusable frame slots
|   |-- frames: [swap_chain_count]FrameState      independent gpu inputs
|   |   |-- uniforms / cells / cells_bg          owns gpu buffers
|   |   |-- grayscale / color: Texture           owns shared-atlas texture copies
|   |   |   `-- *_modified: usize                per-slot upload versions
|   |   |-- target: Target                      owns render destination
|   |   |-- bg_image_buffer                     owns background geometry buffer
|   |   `-- custom_shader_state?                 owns postprocessing resources
|   |       |-- front_texture / back_texture    ping-pong render textures
|   |       `-- sampler / uniforms              sampling and shader inputs
|   `-- frame_index / frame_sema                 slot selection and availability
|
|-- images: image.State                          owns image presentation cache
|   |-- images: ImageMap                         keyed texture and pending data
|   |   `-- Image: pending | ready | replace | unload_*
|   |-- kitty_placements / overlay_placements    owns ordered draw rectangles
|   |-- kitty_bg_end / kitty_text_end            image layer boundaries
|   `-- *_generation                            placement and storage versions
|       `-- pixels <- screen: kitty_images       emulator storage stays external
|
`-- bg_image / latest_frame                      independent presentation state
    |-- bg_image?: Image                         owns background upload or texture
    |-- latest_frame: LatestFrame                owns latest unclaimed export
    |   |-- mutex / latest?: ExportedFrame       synchronized single-frame slot
    |   `-- push() / take()                      replaces or transfers ownership
    `-- display_realized / target_config_modified
        `-- swap_chain == null                   released until drawing resumes

An in-flight FrameState cannot be overwritten until completion returns its permit.
Occlusion releases the swap chain, not image textures. Exporting is API-dependent.
Source: src/renderer/generic.zig
src/renderer/image.zig
src/renderer/Metal.zig
src/renderer/OpenGL.zig
```

```
[[B] Renderer GPU resources]
```

```
[C] updateFrame(state, cursor_blink_visible)
|
|-- Prepare update-local storage                  begin frame preparation
|   |-- Reset terminal_state periodically        bound retained snapshot memory
|   `-- Create arena; defer font_shaper.endFrame()
|
|-- state.lockDemand()                            acquire terminal access
|   |-- Check synchronized_output                return without updating if enabled
|   |-- Compare bottom-right pin                 optional output-follow detection
|   |   `-- terminal.scrollViewport(.bottom)     update viewport before capture
|   |-- kitty_images.animationTick()             advance due image frames
|   |   `-- Save kitty_animation_next_ms          retain next wake deadline
|   |-- terminal_state.beginUpdate()             capture changed viewport data
|   |   |-- Copy rows / cells / style runs       retain reusable snapshot storage
|   |   `-- Set search_viewport_dirty            request refreshed viewport search
|   |-- Capture scrollbar / preedit / mouse      copy shared presentation inputs
|   |-- images.kittyRequiresUpdate()             compare image generations
|   |   `-- Lock draw_mutex; images.kittyUpdate()
|   |-- Collect OSC8 links / inspector features  capture terminal-dependent annotations
|   `-- state.unlockDemand()                     release terminal access
|
|-- terminal_state.endUpdate()                    finish detached style expansion
|   |-- links.renderCellMap()                    add configured regex matches
|   |-- Clear old highlights when dirty          invalidate affected rows
|   |-- updateHighlightsFlattened(selected)      install higher-priority search marks
|   |-- updateHighlightsFlattened(matches)       install remaining search marks
|   |   `-- Compare node / serial / row ranges   never dereference stale nodes
|   `-- rebuildOverlay()                         prepare optional inspector image
|
`-- Lock draw_mutex                              publish draw-visible state
    |-- rebuildCells(...) -> [D]                 produce shader input arrays
    |-- Cache scrollbar / background uniforms   prepare notification and colors
    |-- images.overlayUpdate()                   prepare persistent overlay upload
    |-- updateCustomShaderUniformsFromState()    refresh terminal-dependent values
    |-- Unlock draw_mutex; clear snapshot dirty  complete frame preparation
    `-- syncDisplayLink(null, null)              request pacing for prepared content

The terminal lock protects capture and the explicit viewport/animation mutations.
Detached style expansion does not need terminal access; draw-state mutation uses draw_mutex.
Source: src/renderer/generic.zig
src/terminal/render.zig
src/renderer/image.zig
```

```
[[C] updateFrame(state, cursor_blink_]
```

```
[D] rebuildCells(preedit, cursor_style, links)
|
|-- Compare cells.size with terminal_state        determine rebuild extent
|   |-- cells.resize() on grid change            replace staging allocations
|   |-- cells.reset() on full rebuild            discard prior geometry
|   `-- Compute preedit_range                    reserve visible ime columns
|
|-- Visit captured rows                           rebuild only dirty rows
|   |-- Skip clean rows unless full rebuild      retain cached geometry
|   |-- cells.clear(y); clear row dirty          replace affected row
|   `-- rebuildRow(y, cells, selection, highlights, links)
|       |-- font_shaper.runIterator()            split shapeable text runs
|       |   `-- Apply selection / cursor breaks control shaping boundaries
|       |-- Resolve cell style and colors        apply decoration precedence
|       |   `-- Prefer selection over search     selected match precedes others
|       |-- font_shaper_cache.get(run)           reuse shaped glyph positions
|       |   `-- font_shaper.shape(); cache.put() compute and retain cache misses
|       |-- font_grid.renderGlyph()              access shared glyph atlas
|       |   `-- -> services: SharedGrid          shared caches remain external
|       `-- cells.add() / bgCell()               append glyphs, decorations, backgrounds
|
|-- cells.setCursor(null, null)                   reset prior cursor geometry
|   |-- Check viewport / preedit / cursor_style  decide cursor visibility
|   |-- addCursor()                              generate cursor sprite
|   `-- addPreeditCell()                          overlay composed input text
|
`-- Set cells_rebuilt = true                     make prepared geometry drawable
    |-- Retain untouched row allocations         avoid whole-grid reshaping
    `-- Log row failure; cells.clear(y)          continue with remaining rows

This operation runs under draw_mutex and consumes the renderer-owned snapshot.
Initial resize can fail; later row failures are contained rather than aborting the frame.
Source: src/renderer/generic.zig
src/renderer/cell.zig
```

```
[[D] rebuildCells(preedit, cursor_sty]
```

```
[E] drawFrame(sync)
|
|-- Lock draw_mutex; drawFrameLocked(sync)         serialize graphics preparation
|   |-- api.drawFrameStart(); api.surfaceSize()  refresh actual surface geometry
|   |-- Reject zero size or unrealized display   avoid invalid graphics work
|   |-- SwapChain.init() if absent               rebuild released frame resources
|   `-- Check needs_redraw                       skip identical asynchronous frames
|       `-- Test size / rebuilds / animation / sync
|
|-- swap_chain.nextFrame()                        wait for available gpu slot
|   |-- Refresh shaders / custom_shader_state    apply deferred configuration
|   |-- Resize target when size or config differ replace outdated destination
|   |-- images.upload(); uploadBackgroundImage() upload or unload pending images
|   |-- Sync uniforms / cells / bg_image_buffer  copy prepared shader inputs
|   `-- Sync changed font atlas textures         compare per-slot modification values
|       `-- Lock font_grid shared during upload  stabilize shared atlas bytes
|
|-- api.beginFrame(); frame_ctx.renderPass()      encode ordered drawing steps
|   |-- Draw background image or background color
|   |-- Draw kitty_below_bg; draw cell backgrounds
|   |-- Draw kitty_below_text; draw cell text
|   |-- Draw kitty_above_text; draw overlay
|   `-- Run custom shader passes                 alternate front and back textures
|       `-- Target final pass at frame.target    produce final surface image
|
|-- frame_ctx.complete(sync)                      submit and optionally wait
|   |-- api.drawFrameEnd()                       finish api bookkeeping
|   |-- Push dirty scrollbar                     retry if mailbox is full
|   |   `-- -> surface: surfaceMailbox()         runtime notification address
|   `-- Unlock draw_mutex; syncDisplayLink() if requested
|
`-- frameCompleted(health)                        handle graphics completion callback
    |-- Store changed health; notify Surface    report rendering status
    `-- swap_chain.releaseFrame()                return slot availability permit

Completion may occur asynchronously; the permit protects GPU-visible slot storage.
Pre-submission errors also release the acquired permit. sync forces drawing even without changes.
Source: src/renderer/generic.zig
```

```
[[E] drawFrame(sync)]
```

```
[F] Renderer invalidation and lifetime services
|
|-- setFontGrid(grid) -> void                     replace borrowed font dependency
|   |-- Lock draw_mutex; install grid            reset atlas upload versions
|   |-- Clear shaper cache; copy metrics         update cell size and uniforms
|   `-- markDirty()                              force full geometry rebuild
|       `-- Return -> surface: renderer_thread   dereferences old grid afterward
|
|-- changeConfig(config) -> !void                 adopt replacement derived config
|   |-- Recreate shaper; clear cache             invalidate old font features
|   |-- Replace config; prepare background       refresh changed image settings
|   `-- markDirty(); flag shader/target changes  defer gpu recreation until draw
|
|-- setVisible(visible) -> void                   update visibility and pacing
|   |-- syncDisplayLink()                        request main-thread link changes
|   `-- releaseGpuResources() when hidden        hold draw_mutex during release
|       |-- SwapChain.deinit()                   wait for all in-flight permits
|       |-- Set swap_chain = null               release buffers and targets
|       `-- Free shaders only when unrealized   retain images across occlusion
|
|-- threadExit() -> void                          retire gpu state before context
|   |-- Lock draw_mutex; set display_realized = false
|   |-- releaseGpuResources()                    drain frames and release shaders
|   |-- images.deinit(); free bg_image           release retained image resources
|   `-- api.threadExit() if provided             tear down thread graphics context
|
`-- deinit() -> void                              release remaining renderer ownership
    |-- Free snapshot / search arenas / overlay  release cpu content state
    |-- latest_frame.deinit(); display_link.close()
    |-- Free cells / shaper / cache / config     release reusable preparation state
    `-- api.deinit()                             leave app-owned device intact

The render worker exits before final renderer destruction. Hiding is not destruction.
setFontGrid borrows its pointer; reference accounting belongs to Surface and its renderer thread.
Source: src/renderer/generic.zig
src/renderer/Thread.zig
src/renderer/Metal.zig
```

```
[[F] Renderer invalidation and lifeti]
```
