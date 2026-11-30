# Step 4 canvas · Terminal state to GPU frames · projection\_def · v3 · Astra/high · sample 2

[E32 · Revisit five topics with a pinned definition](../E32.md) · [Experiment overview](../README.md)

Project five A's with projection\_def (v3) · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/8436ecdc-0219-47ff-a586-f995416d4a4d.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v3).

## Terminal state to GPU frames · v3 sample 2

```
Terminal State to GPU Frames
|
|-- Surface frame coordination
|   |-- renderer_state: State, owns -> [A]
|   |-- renderer_thread: Thread, owns
|   |   `-- wakeupCallback(): output-triggered update -> [E]
|   `-- draw() -> renderer.drawFrame(true) -> [H]
|
`-- renderer: GenericRenderer(GraphicsAPI), owns
    |-- terminal_state: RenderState, owns -> [B]
    |   `-- updateFrame(): locked capture -> [F]
    |-- font_shaper / cells / images: owned CPU state -> [C]
    |   `-- endUpdate() -> rebuildCells(): terminal unlocked -> [G]
    `-- swap_chain / shaders / api: owned draw resources -> [D]
        `-- drawFrame(): upload, submit, present -> [H]

Surface owns the bridge and renderer, not the shared font grid or device.
Snapshot, CPU cell lists and GPU frame buffers are distinct allocations.
Source: src/Surface.zig
src/renderer/generic.zig
src/renderer/Thread.zig
```

```
[Terminal State to GPU Frames]
```

```
[A] Surface frame coordination
|
|-- renderer_state: renderer.State, owns
|   |-- mutex: *Mutex, borrowed              shared data exclusion
|   |   `-- Surface allocation, owns         stable lock address
|   |-- terminal: *Terminal, borrowed
|   |   `-- -> io: Termio.terminal           authoritative emulator
|   |-- inspector: ?*Inspector, borrowed
|   |   `-- -> surface: inspector            optional inspection state
|   |-- preedit: ?Preedit                    composition overlay input
|   |   `-- codepoints: []Codepoint          surface owns allocation
|   |-- mouse: Mouse                        viewport point and modifiers
|   `-- demand / handoff_gen: atomic(u32)    waiter scheduling hints
|
|-- renderer_thread: renderer.Thread, owns
|   |-- loop: xev.Loop, owns                 callback execution context
|   |-- mailbox: *Mailbox, owns              bounded message queue
|   |-- wakeup / draw_now: xev.Async, owns   update versus draw signals
|   |-- cursor_h / render_h: Timer, owns     blink and animation scheduling
|   |-- flags: visible / focused / cursor_blink_visible
|   `-- state / renderer / surface: borrowed sibling pointers
|
`-- mutex users: shared participants
    |-- processOutput(): ordinary lock      parser mutation boundary
    |-- updateFrame(): lockDemand()         snapshot acquisition boundary
    `-- yieldToDemand(): mutex not held     bounded parser handoff
        `-- <- exec: ReadThread             between output batches

The mutex protects referenced data, not the State object itself.
Demand counters guide scheduling; only the mutex orders terminal data.
Source: src/renderer/State.zig
src/renderer/Thread.zig
src/Surface.zig
src/termio/Exec.zig
```

```
[[A] Surface frame coordination]
```

```
[B] RenderState snapshot storage
|
|-- terminal_state: terminal.RenderState, renderer owns
|   |-- rows / cols / colors / cursor       copied viewport state
|   |-- screen / viewport_pin / dirty       incremental capture identity
|   `-- row_data: MultiArrayList(Row), owns
|       |-- raw / dirty / selection         copied row properties
|       |-- cells: MultiArrayList(Cell), owns
|       |   |-- raw: page.Cell              copied cell bits
|       |   |-- grapheme: []const u21        row arena owns copy
|       |   `-- style: Style                denormalized after capture
|       |-- arena: ArenaAllocator.State, owns
|       |   `-- highlights / placeholders   row payload storage
|       `-- pin / serial                    comparison and validation
|
|-- pending_styles: ArrayList(StyleRun), owns
|   |-- y / start / end / style             copied style ranges
|   `-- row.applied_styles: ArrayList, owns  retained denormalization cache
|
|-- kitty: Kitty.Data, owns                 captured image placement data
|   `-- imagePlacementIterator()            viewport positioned placements
|
`-- updateFrame.arena: ArenaAllocator, owns temporary capture
    |-- Critical.preedit: cloned codepoints
    |-- Critical.links: CellSet             hovered hyperlink coordinates
    |-- Critical.mouse / scrollbar         copied auxiliary values
    `-- Critical.overlay_features: []Feature

The renderer owns copied cell payloads; page storage remains outside it.
Pins do not make live pages safe to dereference after unlocking.
Updated per-cell styles are incomplete until endUpdate().
Source: src/terminal/render.zig
src/renderer/generic.zig
```

```
[[B] RenderState snapshot storage]
```

```
[C] GenericRenderer CPU draw inputs
|
|-- font_shaper: font.Shaper, owns
|   |-- shape(run): []const shape.Cell      shaper owned transient result
|   `-- font_shaper_cache: ShaperCache, owns
|       `-- run.hash -> []shape.Cell        duplicated cached results
|
|-- cells: cell.Contents, owns              cpu staging allocations
|   |-- size: GridSize                      allocated grid dimensions
|   |-- bg_cells: []CellBg, owns             flat row major backgrounds
|   `-- fg_rows: []CellTextRow, owns
|       |-- fg_rows[0]                      cursor instances first
|       `-- fg_rows[y + 1]                  glyph and decoration instances
|
|-- uniforms / custom_shader_uniforms       owned cpu uniform values
|   `-- cells_rebuilt / images_rebuilt      pending redraw indicators
|
|-- images / bg_image / overlay: owned image resources
|   |-- images: image.State
|   |   |-- images: map                     copied pixels or gpu textures
|   |   `-- kitty_placements / overlay_placements
|   `-- bg_image / overlay                 optional background and diagnostics
|
`-- font_grid: *SharedGrid, borrowed
    |-- -> services: App.font_grid_set      shared glyph storage owner
    |-- atlas_grayscale / atlas_color       shared cpu atlas pixels
    `-- lock: RwLock                        independent font synchronization

Shaping results are not GPU buffers; the cache duplicates transient results.
The draw mutex guards CPU data also consumed by drawFrame().
SharedGrid methods synchronize cache and atlas changes internally.
Source: src/renderer/generic.zig
src/renderer/cell.zig
src/renderer/image.zig
src/font/shaper/Cache.zig
src/font/SharedGrid.zig
```

```
[[C] GenericRenderer CPU draw inputs]
```

```
[D] GenericRenderer GPU frame ownership
|
|-- draw_mutex: Mutex, owns                 draw state exclusion
|-- api: Metal | OpenGL, owns               per surface graphics wrapper
|   |-- device: *const Device, borrowed
|   |   `-- -> services: App.device         application scoped dependency
|   `-- queue / layer | egl_context         backend owned surface resources
|
|-- swap_chain: ?SwapChain, owns
|   |-- frames: [3]FrameState, owns         metal and opengl triple buffering
|   |   |-- uniforms / cells / cells_bg     owned gpu buffer allocations
|   |   |-- grayscale / color               owned atlas texture copies
|   |   |-- target / bg_image_buffer        owned render destination data
|   |   `-- custom_shader_state?            owned ping pong textures
|   `-- frame_index / frame_sema            in flight slot protection
|
|-- shaders: Shaders, owns
|   |-- pipelines                          background text and image passes
|   `-- post_pipelines                     optional custom shader passes
|
`-- latest_frame: LatestFrame, owns         exported presentation handoff
    |-- mutex: Mutex                       independent handoff exclusion
    |-- latest: ?ExportedFrame, owns        newest completed export only
    |   `-- dmabuf | memory.pixels          opengl export representation
    `-- take() under mutex                 ownership passes to caller
        `-- -> services: apprt.runtime      host composition boundary

FrameState storage cannot be reused while its GPU frame is in flight.
Swap-chain teardown waits for all completion permits before freeing frames.
Replacing latest_frame frees the previous unconsumed export.
Source: src/renderer/generic.zig
src/renderer/Metal.zig
src/renderer/OpenGL.zig
```

```
[[D] GenericRenderer GPU frame owners]
```

```
[E] Output to renderer wakeup
|
|-- Termio.processOutput(buf) -> void
|   |-- Lock(renderer_state.mutex)          ordinary terminal lock
|   |-- queueRender() -> wakeup.notify()    signal before parsing
|   |-- Push(reset_cursor_blink)            throttled mailbox update
|   |-- Parse(buf)                          terminal lock still held
|   |   |-- nextSlice(buf) -> io: terminal_stream
|   |   `-- recordPtyRead() + next(byte)     inspector active slow path
|   |-- Notify(io.mailbox)                  only if parser queued replies
|   `-- Unlock(renderer_state.mutex)        deferred on return
|
|-- Thread.wakeupCallback()                 renderer worker resumes
|   |-- drainMailbox()                      apply pending state changes
|   `-- renderCallback()
|       |-- releaseGpuResources()           unrealized display stops here
|       |   `-- Lock/unlock(draw_mutex)     resource destruction exclusion
|       |-- Return if !visible              skip snapshot and cell work
|       |-- updateFrame(state, blink) -> [F]
|       |-- Thread.drawFrame(false) -> [H]
|       |   `-- Skip if hasVsync()           display link owns draw cadence
|       `-- armAnimationTimer()             schedule next required work
|
`-- cursorTimerCallback() / animationTimerCallback()
    |-- Toggle(blink) -> wakeup.notify()    cursor timer requests update
    `-- Dispatch(.update | .draw)           animation work differs by kind
        |-- renderCallback()                image animation needs update
        `-- drawFrame(false)                shader time needs redraw only

A wakeup carries no frame bytes; the snapshot waits for the parser lock.
Hidden views skip update and draw, but mailbox processing still runs.
Source: src/termio/Termio.zig
src/termio/stream_handler.zig
src/renderer/Thread.zig
```

```
[[E] Output to renderer wakeup]
```

```
[F] updateFrame locked capture
|
|-- updateFrame(state, cursor_blink_visible) -> Allocator.Error!void
|   |-- Reset(terminal_state) periodically  release oversized retained memory
|   `-- Create(arena)                       temporary capture allocation
|
|-- state.lockDemand()                      acquire terminal mutex
|   |-- Increment(demand) before locking    announce waiting snapshot
|   `-- Decrement(demand) after locking     acquired exclusive access
|
|-- Capture(terminal)                       terminal mutex held
|   |-- Return if synchronized_output      preserve previous draw inputs
|   |-- scrollViewport(.bottom) if needed  configured output scroll policy
|   |-- animationTick()                     advance due kitty image frames
|   |-- terminal_state.beginUpdate()        copy changed viewport rows
|   |   |-- Consume(terminal dirty flags)   not a read only operation
|   |   `-- Copy(cells, graphemes, style runs, selection, placements)
|   |-- Set(search_viewport_dirty)          when snapshot changed
|   |-- Copy(scrollbar / mouse)             auxiliary frame values
|   |-- Clone(preedit) into arena           no borrowed codepoint lifetime
|   |-- images.kittyUpdate() if changed
|   |   |-- Lock(draw_mutex)                nested inside terminal lock
|   |   |-- Copy(pixels / placements)       renderer owns staged images
|   |   `-- Unlock(draw_mutex)              release nested draw exclusion
|   |-- linkCells(mouse.point)              resolve osc8 via live pages
|   `-- Copy(inspector overlay features)   arena owns capture result
|
`-- state.unlockDemand()                    deferred on exit or error
    |-- Unlock(terminal mutex)              parsing can continue
    |-- Increment(handoff_gen) -> futexWake()
    `-- Continue(endUpdate, shaping) -> [G]

The normal path releases the terminal mutex before style expansion or shaping.
Image staging is an exception: it takes draw_mutex while holding the terminal lock.
Synchronized output skips this update; a subsequent draw can still use old inputs.
Source: src/renderer/generic.zig
src/renderer/State.zig
src/terminal/render.zig
src/renderer/image.zig
```

```
[[F] updateFrame locked capture]
```

```
[G] Snapshot to shaped CPU cells
|
|-- terminal_state.endUpdate()              terminal mutex released
|   `-- Apply(pending_styles)               only renderer owned memory
|
|-- renderCellMap(..., state.mouse.point, state.mouse.mods)
|   |-- Extend(links)                       regex matches on snapshot
|   `-- Read(state.mouse) directly          pinned source rereads shared fields
|-- Update(search highlights)               dirty affected snapshot rows
|   `-- <- surface: search.searchCallback_  external highlight producer
|-- rebuildOverlay(features)                outside both critical sections
|
|-- Lock(draw_mutex)                        exclude concurrent draws
|   |-- rebuildCells(preedit, cursor_style, links)
|   |   |-- Resize(cells) if grid changed   cpu buffer geometry
|   |   |-- Reset(all) if full dirty        otherwise retain unchanged rows
|   |   |-- Clear/rebuildRow(dirty rows)
|   |   |   |-- runIterator()               segment by font and shaping rules
|   |   |   |-- cache.get(run) or shape(run)
|   |   |   |   `-- cache.put(copy)         optional retained shape result
|   |   |   |-- font_grid.renderGlyph()     synchronized shared glyph cache
|   |   |   `-- cells.add()                 colors glyph positions decorations
|   |   `-- Set(cursor / preedit / cells_rebuilt)
|   |-- Update(scrollbar / uniforms)        cached draw inputs
|   `-- images.overlayUpdate()              retain image upload staging
|
`-- Unlock(draw_mutex)                      cpu draw inputs ready
    |-- syncDisplayLink()                   enable presentation cadence
    `-- Defer(dirty=false, arena.deinit(), font_shaper.endFrame())

Unlocked shaping means unlocked from the terminal, not from draw_mutex.
The pinned regex-link call rereads shared mouse fields despite Critical.mouse.
Failed row rebuilds clear that row; buffer-resize failure retains old cell storage.
Source: src/renderer/generic.zig
src/terminal/render.zig
src/font/SharedGrid.zig
src/font/shaper/Cache.zig
```

```
[[G] Snapshot to shaped CPU cells]
```

```
[H] drawFrame upload and presentation
|
|-- Enter(drawFrame(sync))                  no terminal snapshot here
|   |-- Thread.drawFrame(now)               visible and vsync gates
|   |   `-- drawFrame(false)                even when now is true
|   `-- Surface.draw() -> drawFrame(true)   host requested forced draw
|
|-- Lock(draw_mutex) -> drawFrameLocked(sync)
|   |-- api.drawFrameStart()                backend draw bookkeeping
|   |-- Return if zero size or unrealized  no drawable destination
|   |-- Recreate(swap_chain) if absent      lazily restore gpu resources
|   |-- Test(needs_redraw)                  size rebuild flags animation sync
|   |   `-- Return if unchanged             keep previous presentation
|   |-- swap_chain.nextFrame()              wait for available slot
|   |-- Resize(target); prepare(shaders)    reconcile frame resources
|   |-- images.upload(); uploadBackgroundImage()
|   |-- frame.uniforms.sync(uniforms)       cpu values to gpu buffer
|   |-- frame.cells_bg.sync(bg_cells)
|   |-- frame.cells.syncFromArrayLists(fg_rows)
|   |-- Sync(changed atlas textures)        compare per frame generations
|   |   `-- LockShared(font_grid.lock) -> copy -> UnlockShared()
|   |-- api.beginFrame() -> renderPass()
|   |   |-- Draw(background, images, cell backgrounds, text)
|   |   `-- Draw(front images, overlay, custom post passes)
|   `-- frame_ctx.complete(sync)            submit and arrange completion
|       |-- Metal: commit; wait if sync     present on completion
|       |-- OpenGL: export; gl.finish(); pushFrame()
|       |   |-- Lock/unlock(latest_frame.mutex)
|       |   `-- -> services: apprt.runtime  redraw for host composition
|       `-- frameCompleted() -> releaseFrame()
|           `-- Return(frame permit)        inline or asynchronous callback
|
`-- Unlock(draw_mutex)                      after draw submission returns
    `-- syncDisplayLink() if requested      unchanged frame can pause cadence

Asynchronous Metal completion may occur after draw_mutex is released.
OpenGL ignores sync for host presentation; gl.finish waits for GPU work only.
Drawing never acquires the terminal mutex or reshapes text.
Source: src/renderer/generic.zig
src/renderer/Thread.zig
src/Surface.zig
src/renderer/metal/Frame.zig
src/renderer/opengl/Frame.zig
```

```
[[H] drawFrame upload and presentatio]
```
