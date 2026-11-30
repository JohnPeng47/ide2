# Ghostty · step 3 canvas · Projection · Astra/high · sample 1

[E30 · Give one topic its own canvas](../E30.md) · [Experiment overview](../README.md)

From step 3 canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/d709a58a-4f5a-4415-8b89-5c6522655155.json) · Cell `3fdab9ea-8496-4e27-bebe-b6f99c3a99a1:1:alternative`

Pinned prompt **Ghostty projection of A** (v1).

## Ghostty · from step 3 · sample 1

```
renderer: GenericRenderer(GraphicsAPI)
|
|-- terminal_state / cells / font_shaper                    owns cpu render state
|   |-- terminal_state: terminal.RenderState -> [A]
|   |-- cells: cell.Contents / font_shaper_cache: ShaperCache
|   `-- search_matches? / search_selected_match?             owns message arenas
|
|-- api: GraphicsAPI / swap_chain?: SwapChain -> [B]          owns surface graphics
|   |-- shaders / images / bg_image? / latest_frame
|   |-- draw_mutex: Mutex                                   protects draw state
|   `-- font_grid: *SharedGrid                               borrowed shared cache
|       `-- -> services: App.font_grid_set / App.device      external owners
|
|-- updateFrame(state, blink) -> Allocator.Error!void -> [C]
|   |-- state: *renderer.State                              borrowed shared bridge
|   |   `-- -> surface: renderer_state; -> io: terminal      external live state
|   |-- rebuildCells(preedit, cursor, links) -> [D]
|   `-- drawFrame(sync) -> !void -> [E]
|       `-- <- surface: renderer_thread / draw()             worker or host entry
|
`-- config: DerivedConfig / size: renderer.Size             owns derived settings
    |-- grid_metrics / uniforms / scrollbar                 cached presentation state
    |-- focused / visible / display_realized                drawing prerequisites
    |-- display_link? / kitty_animation_next_ms?             pacing and deadlines
    |-- setFontGrid(grid) -> void                           invalidate shaped content
    |   |-- Reset atlas versions and shaping cache; update metrics; markDirty()
    |   `-- -> surface: renderer_thread -> set.deref(old_key) after installation
    `-- threadExit() / deinit()                             split graphics teardown

Surface owns this renderer, not its shared font grid or app device.
Renderer thread updates frame content; draw_mutex also protects host-driven draws.
Source: src/renderer/generic.zig
src/renderer/Thread.zig
src/renderer.zig
```

```
[renderer: GenericRenderer(GraphicsAP]
```

```
[A] RenderState and CPU render products
|
|-- terminal_state: terminal.RenderState                    owns reusable snapshot
|   |-- rows / cols / screen / colors / cursor
|   |-- row_data: MultiArrayList(Row)                       owns captured rows
|   |   |-- arena: ArenaAllocator.State                     owns variable cell data
|   |   |-- raw: page.Row / cells: MultiArrayList(Cell)
|   |   |   |-- raw: page.Cell                              copied packed cell
|   |   |   `-- grapheme: []const u21 / style: Style         duplicated render data
|   |   |-- pin: PageList.Pin / serial: u64                 copied identity only
|   |   |-- selection? / highlights / dirty                 row-local decoration state
|   |   `-- applied_styles: ArrayList(StyleRun)              owns retained style runs
|   |-- pending_styles: ArrayList(StyleRun)                  deferred style expansion
|   |-- dirty: false | partial | full                       rebuild granularity
|   `-- kitty: Kitty.Data                                   cached image placements
|
|-- cells: cell.Contents                                    owns gpu-ready cpu arrays
|   |-- size: GridSize / bg_cells: []CellBg                  dense background grid
|   `-- fg_rows: []CellTextRow                              retained foreground lists
|       |-- fg_rows[y + 1]                                  glyphs and decorations
|       `-- fg_rows[0] / fg_rows[rows + 1]                   cursor layering slots
|
|-- font_shaper: font.Shaper / font_shaper_cache: ShaperCache owns shaping work
|   |-- font_grid: *font.SharedGrid                         borrowed glyph service
|   `-- grid_metrics: font.Metrics                          copied immutable metrics
|
`-- search_matches? / search_selected_match?                owns received arenas
    |-- matches / match: highlight.Flattened                copied node identities
    |-- search_matches_dirty: bool                          pending highlight rebuild
    `-- <- surface: search -> renderer_thread mailbox       external producer

Raw page fields do not grant access to terminal-managed memory.
Copied pins are identities, not owned or safely dereferenceable page storage.
Source: src/terminal/render.zig
src/renderer/cell.zig
src/renderer/generic.zig
src/renderer/Thread.zig
```

```
[[A] RenderState and CPU render produ]
```

```
[B] Surface graphics resources
|
|-- api: GraphicsAPI                                        owns backend instance
|   |-- device: *const Device                               borrowed app dependency
|   |   `-- -> services: App.device                         shared metal or gl device
|   `-- Metal | OpenGL                                     selected graphics backend
|
|-- shaders: Shaders                                        owns renderer pipelines
|
|-- swap_chain: ?SwapChain                                  owns in-flight frame slots
|   |-- frames: [GraphicsAPI.swap_chain_count]FrameState
|   |   |-- uniforms / cells / cells_bg                     owns gpu buffers
|   |   |-- grayscale / color: Texture                      owns atlas texture copies
|   |   |-- grayscale_modified / color_modified             copied atlas versions
|   |   |-- target: Target / target_config_modified          owns render destination
|   |   |-- bg_image_buffer / bg_image_buffer_modified       background geometry cache
|   |   `-- custom_shader_state?: CustomShaderState         owns postprocessing state
|   |       `-- front_texture / back_texture / uniforms / sampler
|   `-- frame_index / frame_sema                            rotating slot admission
|
|-- images: ImageState / bg_image?: Image                    owns image resources
|   |-- images.images: ImageMap                             pending pixels or textures
|   |-- kitty_placements / overlay_placements               owned draw lists
|   |-- kitty_placements_generation / kitty_storage_generation
|   `-- kitty_bg_end / kitty_text_end                       layer partition boundaries
|
|-- latest_frame: LatestFrame / health / presentation_health
|   `-- latest_frame                                        retains exported frame
|
`-- releaseGpuResources() -> void                           require draw mutex
    |-- SwapChain.deinit() -> wait for every frame -> free slots
    |-- Clear swap_chain; free shaders only when unrealized
    |-- setVisible(false) -> releaseGpuResources()           preserve image textures
    `-- threadExit() -> mark unrealized -> releaseGpuResources()
        |-- Free images and background image; exit api thread
        `-- deinit() -> free cpu state, display link and api

Each frame slot isolates CPU writes from an in-flight GPU read.
Hiding releases the swap chain, not images or the app-owned device.
Source: src/renderer/generic.zig
src/renderer/image.zig
src/renderer/Metal.zig
src/renderer/OpenGL.zig
```

```
[[B] Surface graphics resources]
```

```
[C] updateFrame: live terminal to render snapshot
|
|-- updateFrame(state, cursor_blink_visible)                 renderer thread entry
|   |-- Schedule font_shaper.endFrame(); allocate temporary arena
|   `-- Reset oversized retained snapshot every 100000 updates
|
|-- state.lockDemand()                                     acquire terminal protection
|   |-- Return if synchronized_output is enabled
|   |-- scrollViewport(.bottom) when configured and bottom pin changes
|   |-- kitty_images.animationTick()                        advance live image state
|   |   `-- Save kitty_animation_next_ms                     next animation deadline
|   |-- terminal_state.beginUpdate(alloc, state.terminal)
|   |   |-- Capture viewport rows, cursor, colors and image placements
|   |   `-- Queue copied style runs                         defer denormalization work
|   |-- Set terminal.flags.search_viewport_dirty if snapshot changed
|   |-- Copy scrollbar / preedit / mouse / inspector overlay features
|   |-- images.kittyRequiresUpdate() -> images.kittyUpdate()
|   |   `-- Lock draw_mutex for image changes; set images_rebuilt
|   |-- terminal_state.linkCells()                          collect hovered osc8 cells
|   `-- state.unlockDemand()                               release terminal protection
|
|-- terminal_state.endUpdate()                              finish owned snapshot
|   |-- Expand pending styles without accessing live terminal
|   |-- config.links.renderCellMap()                        add regex link highlights
|   |-- Clear old search highlights when search or snapshot changed
|   `-- updateHighlightsFlattened(selected), then (matches)
|       |-- Compare copied node / serial / row range         reject stale identities
|       `-- Mark affected rows dirty                         selected match wins overlap
|
`-- rebuildOverlay()                                       prepare inspector artwork
    |-- Lock draw_mutex for remaining presentation changes
    |   |-- rebuildCells(preedit, cursorStyle(...), links) -> [D]
    |   |-- Cache scrollbar; update background uniforms and overlay images
    |   `-- updateCustomShaderUniformsFromState(); unlock draw_mutex
    `-- syncDisplayLink(); return and clear snapshot dirty flag

beginUpdate/endUpdate is a two-phase snapshot, not an emulator ownership transfer.
This path also mutates viewport, animation and search-dirty state under the shared lock.
Source: src/renderer/generic.zig
src/terminal/render.zig
```

```
[[C] updateFrame: live terminal to re]
```

```
[D] rebuildCells: snapshot to glyph geometry
|
|-- rebuildCells(preedit, cursor_style, links)               draw mutex already held
|   |-- Resize cells when snapshot grid dimensions change
|   |-- Reset all cells for full dirty state or changed grid
|   `-- Compute preedit_range at visible cursor              reserve ime replacement cells
|
|-- Iterate captured rows                                   preserve clean row geometry
|   |-- Skip clean rows unless rebuilding all; clear dirty row
|   `-- rebuildRow(y, raw, cells, selection, highlights, links)
|       |-- Build font_shaper.runIterator()                  split shaping runs
|       |-- Skip cells covered by preedit_range
|       |-- Resolve style, colors, wide cells and link decoration
|       |   `-- Prefer selection, then selected search, then other matches
|       |-- Write bgCell(y, x); append underline decorations
|       |-- font_shaper_cache.get(run) or font_shaper.shape(run)
|       |   `-- Cache shaped results; addGlyph() -> font_grid.renderGlyph()
|       |       `-- Append atlas coordinates and geometry to cells
|       `-- Append remaining decorations; clear row on rebuild failure
|
`-- cells.setCursor(null, null)                             reset prior cursor geometry
    |-- Add cursor only when visible and no preedit is active
    |-- addPreeditCell() for replacement codepoints          append ime text separately
    `-- Set cells_rebuilt = true -> later drawFrame() -> [E]

CPU geometry is renderer-owned; shared font-grid calls supply cached raster glyphs.
Clean row buffers survive partial rebuilds; this does not draw the GPU frame.
Source: src/renderer/generic.zig
src/renderer/cell.zig
```

```
[[D] rebuildCells: snapshot to glyph ]
```

```
[E] drawFrame: CPU products to completed GPU frame
|
|-- drawFrame(sync) -> drawFrameLocked(sync)                 acquire draw mutex
|   |-- api.drawFrameStart(); query api.surfaceSize()
|   |-- Return for zero size or unrealized display
|   |-- Recreate missing swap_chain                         resource layout -> [B]
|   `-- Return without redraw unless size, slots, cells, images,
|       `-- animationWake() or sync requires drawing
|
|-- Clear rebuilt flags; swap_chain.nextFrame()              wait for available slot
|   |-- Arrange releaseFrame() on error
|   |-- Reinitialize shaders if required; adjust custom shader state
|   |-- Resize frame target for surface size or target configuration
|   |-- images.upload(); uploadBackgroundImage()
|   |-- Sync uniforms, background cells and foreground row lists
|   `-- Sync changed font atlas textures under font_grid shared lock
|
|-- api.beginFrame() -> frame_ctx.renderPass()               encode ordered layers
|   |-- Draw background image or background color
|   |-- Draw kitty_below_bg -> opaque cell backgrounds
|   |-- Draw kitty_below_text -> text with grayscale/color atlases
|   `-- Draw kitty_above_text -> inspector overlay
|
|-- Run custom shader passes when configured                postprocess composed terminal
|   |-- Alternate front/back textures between passes
|   `-- Write final pass to frame.target
|
|-- frame_ctx.complete(sync)                                submit and optionally wait
|   |-- api.drawFrameEnd(); send scrollbar -> surface: surfaceMailbox()
|   `-- Unlock draw_mutex; resync display link on no-redraw path
|
`-- frameCompleted(health)                                  graphics completion callback
    |-- Notify health changes -> surface: surfaceMailbox()
    `-- swap_chain.releaseFrame()                           return completed slot

GPU completion, not command submission, releases a frame slot.
Drawing uses prepared CPU products, never reads the live terminal.
Source: src/renderer/generic.zig
```

```
[[E] drawFrame: CPU products to compl]
```
