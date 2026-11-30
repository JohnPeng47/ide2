# Ghostty · step 1 canvas · Projection · Astra/high · sample 2

[E30 · Give one topic its own canvas](../E30.md) · [Experiment overview](../README.md)

From step 1 canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/b70f3321-a714-45c1-a637-50448a593774.json) · Cell `3fdab9ea-8496-4e27-bebe-b6f99c3a99a1:1:alternative`

Pinned prompt **Ghostty projection of A** (v1).

## Ghostty · from step 1 · sample 2

```
renderer: GenericRenderer(GraphicsAPI)
|
|-- terminal_state: terminal.RenderState                 owns snapshot -> [A]
|   |-- search_matches / search_selected_match           owns message arenas
|   `-- updateFrame(state, blink) -> Allocator.Error!void frame acquisition -> [C]
|
|-- cells: cell.Contents                                 owns reusable rows
|   |-- font_shaper / font_shaper_cache                  owns shaping state
|   |-- rebuildCells(...) -> Allocator.Error!void        row conversion -> [D]
|   `-- font_grid: *font.SharedGrid                      borrowed shared grid
|       `-- -> services: App.font_grid_set               external reference owner
|
|-- api: GraphicsAPI                                    owns surface graphics state
|   |-- device: *const Device                           borrowed through api
|   |   `-- -> services: App.device                     external device owner
|   |-- swap_chain / shaders / images                   owns gpu resources -> [B]
|   `-- drawFrame(sync) -> !void                        frame submission -> [E]
|
|-- draw_mutex: std.Io.Mutex                             protects draw state
|   |-- config / size / grid_metrics / uniforms          owns rendering parameters
|   |-- scrollbar / health / latest_frame               owns publication state
|   `-- setFontGrid() / threadExit() / deinit()          resource services -> [F]
|
`-- display_link? / overlay? / animation clocks          owns optional effects state
    |-- -> surface: renderer_thread                     external update/draw caller
    |-- -> surface: draw() -> drawFrame(true)            external synchronous caller
    `-- surface_mailbox -> surface: handleMessage()      borrowed routing address

Surface owns this renderer; its worker and shared terminal bridge are external.
The API borrows the App device; the renderer does not own the shared font grid.
Source:
src/renderer.zig
src/renderer/generic.zig
src/Surface.zig
```

```
[renderer: GenericRenderer(GraphicsAP]
```

```
[A] RenderState and retained CPU inputs
|
|-- terminal_state: terminal.RenderState                 owns captured state
|   |-- rows / cols / screen / colors / cursor           viewport rendering values
|   |-- row_data: MultiArrayList(Row)                    owns captured rows
|   |   |-- arena / cells: MultiArrayList(Cell)          owns row payloads
|   |   |-- raw / selection / highlights                 row rendering inputs
|   |   |-- pin / serial                                captured identity only
|   |   `-- dirty / applied_styles                      incremental reuse metadata
|   |-- dirty: false | partial | full                   snapshot invalidation level
|   `-- pending_styles / kitty                          deferred styles and placements
|
|-- search_matches?: Message.SearchMatches               owns transferred message
|   |-- arena: ArenaAllocator                           owns highlight allocation
|   `-- matches: []const highlight.Flattened             captured search ranges
|-- search_selected_match?: Message.SearchMatch          owns transferred selection
|   `-- search_matches_dirty: bool                      pending highlight refresh
|
|-- cells: cell.Contents                                 owns cpu draw records
|   |-- bg_cells: []CellBg                               flat grid backgrounds
|   `-- fg_rows: []ArrayList(CellText)                   reusable foreground rows
|       |-- fg_rows[y + 1]                              glyphs and decorations
|       `-- first / last rows                           cursor layering records
|
`-- font_shaper / font_shaper_cache                      owns shaping workspace
    |-- font_grid: *font.SharedGrid                      borrowed cache and atlases
    `-- -> services: SharedGrid                          external glyph storage

RenderState owns copied rendering data, not the terminal or its pages.
Captured pins are not permission to dereference live pages after unlocking.
Search arenas are replaced and freed by the renderer-side message consumer.
Source:
src/terminal/render.zig
src/renderer/cell.zig
src/renderer/message.zig
src/renderer/Thread.zig
```

```
[[A] RenderState and retained CPU inp]
```

```
[B] Per-surface graphics resources
|
|-- api: Metal | OpenGL                                  owns api instance
|   |-- device: *const Device                           borrowed app dependency
|   `-- -> services: App.device                         external device lifetime
|
|-- swap_chain: ?SwapChain                               owns buffered frames
|   |-- frames: [GraphicsAPI.swap_chain_count]FrameState  owns independent gpu copies
|   |   |-- uniforms / cells / cells_bg                  owns gpu buffers
|   |   |-- grayscale / color                           owns atlas texture copies
|   |   |   `-- grayscale_modified / color_modified     uploaded atlas generations
|   |   |-- target: Target                              owns render destination
|   |   |-- bg_image_buffer                             owns background geometry
|   |   `-- custom_shader_state?: CustomShaderState     owns postprocessing resources
|   |       |-- front_texture / back_texture            intermediate render targets
|   |       `-- sampler / uniforms                      sampling and effect inputs
|   `-- frame_index / frame_sema                         buffered frame availability
|
|-- shaders: Shaders                                    owns cached pipelines
|   |-- pipelines                                       terminal drawing stages
|   `-- post_pipelines                                  ordered custom effects
|-- images: image.State / bg_image?                      owns retained image resources
|   `-- images_rebuilt / bg_image_changed                upload and redraw markers
|
`-- latest_frame: LatestFrame                           owns pending exported frame
    |-- latest?: ExportedFrame                          optional host composition path
    `-- takeFrame() -> ?ExportedFrame                    transfers frame to caller
        `-- -> services: apprt.runtime                  external frame consumer

CPU code must not rewrite an in-flight FrameState; completion returns its permit.
Atlas textures are per-frame copies of the borrowed SharedGrid atlases.
Dropping the swap chain does not drop retained image resources.
Source:
src/renderer/generic.zig
src/renderer/Metal.zig
src/renderer/OpenGL.zig
```

```
[[B] Per-surface graphics resources]
```

```
[C] updateFrame: terminal to rendering snapshot
|
|-- updateFrame(state, cursor_blink_visible)              enter renderer update
|   |-- Prepare arena; defer font_shaper.endFrame()      bound temporary allocations
|   `-- Reset terminal_state periodically               release oversized retained memory
|
|-- state.lockDemand()                                  acquire terminal access
|   |-- -> surface: renderer_state                      external shared lock bridge
|   |-- Return if synchronized_output                   preserve previous frame
|   |-- Scroll viewport if configured output changed    follow new terminal output
|   |-- Tick Kitty animations                           advance terminal image generations
|   |-- terminal_state.beginUpdate(alloc, terminal)      capture changed terminal rows
|   |   |-- Consume terminal dirty flags                transfer redraw responsibility
|   |   `-- Mark search_viewport_dirty if changed        request search refresh
|   |-- Copy scrollbar / preedit / mouse / links         capture frame side inputs
|   |-- images.kittyUpdate() when required               refresh image placements
|   |   `-- Acquire draw_mutex around image changes      protect draw-visible state
|   `-- Copy inspector overlay features                 retain temporary overlay inputs
|
|-- state.unlockDemand()                                release terminal access
|   |-- terminal_state.endUpdate()                      finish copied cell styles
|   |-- Match configured links                          enrich snapshot link map
|   `-- Refresh flattened search highlights              replace stale row highlights
|       |-- Clear old highlights; dirty affected rows    invalidate cached draw records
|       `-- Add selected match before other matches      preserve selected match priority
|
`-- Acquire draw_mutex                                  publish draw-visible changes
    |-- rebuildCells(preedit, cursor, links) -> [D]       convert snapshot into records
    |-- Cache scrollbar / background / overlay           update remaining frame inputs
    |-- Update custom shader uniforms                   publish terminal effect inputs
    `-- Unlock; syncDisplayLink(); clear snapshot dirty  finish frame update

The terminal is borrowed from io: Termio.terminal, never owned here.
beginUpdate needs the shared lock; endUpdate only touches snapshot-owned memory.
The locked phase can mutate terminal viewport, animation and dirty metadata.
Source:
src/renderer/generic.zig
src/terminal/render.zig
src/renderer/State.zig
```

```
[[C] updateFrame: terminal to renderi]
```

```
[D] rebuildCells: snapshot rows to draw records
|
|-- rebuildCells(preedit, cursor_style, links)            enter with draw mutex
|   |-- Compare snapshot and cells grid sizes           detect allocation changes
|   |-- cells.resize() when needed                      invalidate all cached rows
|   `-- cells.reset() for full redraw                   discard prior draw records
|
|-- Compute preedit_range                               reserve ime display cells
|   `-- Use visible cursor and dirty row                avoid duplicate preedit glyphs
|
|-- Visit dirty rows, or all rows on full redraw         reuse unchanged row records
|   |-- cells.clear(y); clear row dirty flag             replace one cached row
|   `-- rebuildRow(y, cells, selection, highlights)      generate row draw records
|       |-- font_shaper.runIterator()                    divide text into shaping runs
|       |-- font_shaper_cache.get(run)                   reuse shaped glyph positions
|       |   `-- font_shaper.shape(); cache.put()         shape cache misses
|       |-- Resolve colors / selection / links           apply cell appearance rules
|       |-- font_grid.renderGlyph()                     obtain glyph atlas coordinates
|       |   `-- -> services: SharedGrid                  external shared glyph cache
|       `-- cells.add()                                 append glyphs and decorations
|
`-- Rebuild cursor and preedit                          complete special draw records
    |-- cells.setCursor()                               select cursor layer ordering
    |-- Update cursor uniforms                          publish cursor appearance
    `-- Set cells_rebuilt                               require subsequent drawing

Snapshot cells are not GPU buffers; shaping produces CPU-side draw records.
Unchanged rows survive incremental updates. A failed row rebuild is cleared.
Shaped results belong to the shaper or cache, not to the terminal.
Source:
src/renderer/generic.zig
src/renderer/cell.zig
```

```
[[D] rebuildCells: snapshot rows to d]
```

```
[E] drawFrame: records to completed frame
|
|-- drawFrame(sync) -> !void                             acquire draw mutex
|   |-- api.drawFrameStart(); api.surfaceSize()          enter graphics context
|   |-- Return for zero size or unrealized display      avoid invalid drawing
|   |-- Recreate missing swap_chain                     restore released frame resources
|   `-- Skip unless changed, animated or sync           reuse previous presentation
|
|-- swap_chain.nextFrame() -> *FrameState                wait for available permit
|   |-- Use buffered resources -> [B]                   isolate in-flight gpu work
|   |-- Reinitialize shaders when requested              apply pipeline changes
|   |-- Resize frame target and custom shader state     match current surface dimensions
|   |-- Upload images and background image              prepare image textures
|   |-- Sync uniforms / cells_bg / cells                upload cpu draw records
|   `-- Sync changed font atlas textures                compare per-frame generations
|       `-- Acquire font_grid shared lock               stabilize atlas upload source
|
|-- api.beginFrame(self, target)                         create graphics frame context
|   |-- Draw background image or background color       establish base layer
|   |-- Draw kitty_below_bg; cell backgrounds            compose lower image layer
|   |-- Draw kitty_below_text; text                      compose glyph layer
|   |-- Draw kitty_above_text; overlay                   compose foreground image layer
|   `-- Run custom post_pipelines                       apply configured effects
|       `-- Swap intermediate textures; finish target   chain effect outputs
|
`-- frame_ctx.complete(sync)                            submit and optionally wait
    |-- frameCompleted(health)                          receive graphics completion
    |   |-- Notify changed renderer health              report rendering status
    |   `-- swap_chain.releaseFrame()                   return frame permit
    |-- api.drawFrameEnd()                              finish graphics bookkeeping
    `-- Publish pending scrollbar                      retry if mailbox full
        `-- -> surface: handleMessage()                 external ui notification path

Draws use prepared records, not the live terminal. draw_mutex serializes draw state.
The completion callback releases the permit; pre-submission errors release it too.
sync forces drawing and waits for completion and presentation.
Source:
src/renderer/generic.zig
```

```
[[E] drawFrame: records to completed ]
```

```
[F] Font replacement and resource lifetime
|
|-- setFontGrid(grid) -> void                            replace borrowed font pointer
|   |-- Lock draw_mutex; install grid                   serialize font transition
|   |-- Zero frame atlas generations                    force new texture uploads
|   |-- Replace metrics; clear shaper cache              invalidate old font results
|   `-- Update cell size/uniforms; markDirty()           force complete row rebuild
|       `-- -> surface: renderer_thread                 releases old grid reference after return
|
|-- releaseGpuResources() -> void                        release reclaimable gpu state
|   |-- Wait for in-flight frames; deinit swap_chain     remove buffered frame copies
|   `-- Free shaders only if unrealized                 retain images across occlusion
|
|-- displayUnrealized() -> void                          disable graphics resource creation
|   `-- Mark state under draw_mutex                     defer cleanup to renderer worker
|-- displayRealized() -> !void                           restore graphics availability
|   `-- Mark shaders and targets for rebuilding         defer allocation until drawing
|
`-- threadExit() / deinit() -> void                      split context and cpu teardown
    |-- threadExit(): mark unrealized                   prevent later drawing
    |   |-- releaseGpuResources(); free images          destroy gpu work before context
    |   `-- api.threadExit() when provided              release worker graphics context
    `-- deinit(): free snapshot, search arenas, cells   release retained cpu allocations
        |-- Close display link; free shaping/config     stop callbacks and caches
        `-- api.deinit()                                release surface api instance

setFontGrid does not acquire or release SharedGridSet references itself.
Surface joins workers before deinit, and destroys the renderer before its worker state.
The App-owned device and Surface-owned font-grid reference survive renderer cleanup.
Source:
src/renderer/generic.zig
src/renderer/Thread.zig
src/Surface.zig
```

```
[[F] Font replacement and resource li]
```
