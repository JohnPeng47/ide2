# Ghostty · step 1 canvas · Target style · Astra/high · sample 1

[E29 · Expand selected diagrams in place](../E29.md) · [Experiment overview](../README.md)

From step 1 canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/2d8b46e2-3829-4a44-a921-5059aee84ff4.json) · Cell `970d01e5-6e61-4ec3-8612-5bea946d95f5:1:alternative`

Pinned prompt **Ghostty target-style expansion** (v1).

## Ghostty · from step 1 · sample 1

```
Surface: one terminal session (src/Surface.zig)
|
|-- session: Surface                              owns session lifetime -> [A]
|   |-- id / focused / visible / readonly / child_exited
|   |-- command_timer / last_bell_time / selection_scroll_active
|   |-- app: *App                                 borrowed; services.App
|   |-- rt_app / rt_surface                       borrowed runtime references
|   |-- close() -> rt_surface.close(needsConfirmQuit())
|   `-- surfaceMailbox(): Mailbox                 address adapter, not queue
|       `-- App.mailbox -> handleMessage()         main-thread ui dispatch
|
|-- config: DerivedConfig                         owns copied arena -> [D]
|   |-- keybind / font / clipboard policy / mouse policy
|   |-- config_conditional_state                  conditional settings
|   |-- font_grid_key / font_size / font_metrics / font_size_adjusted
|   |   `-- setFontSize() -> SharedGridSet.ref()    shared grid lease
|   `-- size: renderer.Size                       screen, cell, padding
|
|-- keyboard / mouse / callbacks                  owns input bookkeeping -> [B]
|   |-- keyboard: Keyboard
|   |   |-- sequence_set? / table_stack[].set      borrowed config bindings
|   |   `-- sequence_queued[] / table_stack[].once / last_trigger?
|   |-- pressed_key? / last_binding_trigger
|   |-- mouse: Mouse
|   |   |-- click_state[] / mods / pressure_stage
|   |   |-- selection_gesture: SelectionGesture    owns tracked gesture state
|   |   `-- pending_scroll_x/y / event_point? / hidden / over_link / link_point?
|   |-- text / preedit / clipboard callbacks -> [C]
|   |   `-- runtime clipboard                     services.host boundary
|   `-- queueIo(msg, mutex)                       takes message ownership
|       `-- io.queueMessage()                     readonly drops write variants
|
|-- io / renderer / workers                       owned execution components
|   |-- io: termio.Termio                          owns; io spine
|   |-- io_thread: termio.Thread / io_thr: std.Thread -> [E]
|   |   `-- drainMailbox() -> io.mailbox           consumes termio-owned queue
|   |-- renderer_state: renderer.State            owns shared-access bridge
|   |   |-- mutex: *Mutex                         surface-allocated lock
|   |   |-- demand / handoff_gen: atomic counters  snapshot fairness hints
|   |   |-- terminal: *Terminal                    borrowed -> io.terminal
|   |   |-- inspector: ?*Inspector                borrowed -> inspector below
|   |   `-- preedit? / mouse.point? / mouse.mods    shared presentation inputs
|   |-- renderer: GenericRenderer(GraphicsAPI)     owns; renderer spine
|   |-- renderer_thread: renderer.Thread / renderer_thr: std.Thread
|   |   |-- mailbox / loop / wakeup / draw_now / stop
|   |   `-- cursor / animation / compression       owns scheduling state
|   `-- draw() -> renderer.drawFrame(true)         host synchronous drawing
|
`-- search / inspector                            optional owned consumers
    |-- search: ?Search -> [F]
    |   |-- state: terminal.search.Thread / thread: std.Thread
    |   |-- searchCallback_() -> renderer mailbox  publishes owned highlights
    |   `-- searchCallback_() -> Surface mailbox   publishes count and index
    `-- inspector: ?*Inspector -> [G]
        `-- renderer_state.inspector              shared pointer while active

Surface joins workers before freeing shared resources. The host completes close.
App services are not Surface-owned; the current font grid is held by reference.
Source:
src/Surface.zig
src/renderer/State.zig
```

```
[Surface: one terminal session (src/S]
```

```
io: termio.Termio (src/termio/Termio.zig)
|
|-- backend: Backend.exec                         owns Exec -> [H]
|   |-- subprocess: Subprocess                    owns command and pty lifecycle
|   `-- threadEnter() -> ThreadData.backend.exec   worker-local backend resources
|-- terminal_stream: Stream(StreamHandler)         owns parser -> [I]
|   |-- parser / UTF-8 decoding state              escape sequence continuity
|   `-- handler: StreamHandler
|       |-- terminal: *Terminal                   borrowed sibling emulator
|       |-- apc / dcs                             owns protocol handlers
|       |-- kitty_clipboard_grants / kitty_clipboard_write?
|       |-- enquiry_response                      borrowed config bytes
|       `-- termio_messaged / seen_title           notification bookkeeping
|
|-- terminal: terminal.Terminal                    owns authoritative emulator -> [J]
|   |-- screens: ScreenSet                        owns allocated screens
|   |   |-- active_key / active / generations      active screen identity
|   |   `-- all[primary | alternate]: *Screen      alternate allocated lazily
|   |       |-- pages: PageList                    owns grid and scrollback
|   |       |   |-- pool / pages / limits / total_rows
|   |       |   |-- rows / cols / viewport / viewport_pin
|   |       |   `-- tracked_pins / page_compression
|   |       |-- cursor / saved_cursor?             position and drawing attributes
|   |       |   `-- x / y / pending_wrap / style / hyperlink / page_pin
|   |       |-- selection? / charset / dirty       tracked selection and rendering
|   |       `-- kitty_keyboard / kitty_images      owns per-screen protocol state
|   |-- modes / flags / cursor / colors            terminal-wide state
|   |-- rows / cols / width_px / height_px         logical and pixel geometry
|   `-- tabstops / scrolling_region / title / pwd  owns terminal metadata
|
|-- mailbox / config / size                        owned IO control state
|   |-- mailbox: termio.Mailbox                    owns queue and wakeup
|   |   `-- spsc.queue: BlockingQueue(Message, 64) consumed by Surface.io_thread
|   |-- config: DerivedConfig                     owns copied settings arena
|   |   `-- palette / cursor / colors / clipboard / enquiry_response
|   `-- size / last_cursor_reset / thread_enter_state?
|       `-- thread_enter_state.input              owns initial input until startup
|
`-- renderer_state / renderer_mailbox / renderer_wakeup / surface_mailbox
    |-- renderer_state.mutex                      borrowed synchronization boundary
    |-- processOutput()                           locks emulator for parsing
    |-- resize()                                  locks pty and emulator resize
    `-- handler.queueRender() / surfaceMessageWriter() -> renderer / services

Termio owns terminal, parser, backend and IO queue, not the worker handle.
The terminal has multiple lock-coordinated writers, not one IO-only writer.
Source:
src/termio/Termio.zig
src/termio/stream_handler.zig
src/termio/mailbox.zig
src/terminal/Terminal.zig
src/terminal/ScreenSet.zig
src/terminal/Screen.zig
src/terminal/PageList.zig
```

```
[io: termio.Termio (src/termio/Termio]
```

```
renderer: GenericRenderer(GraphicsAPI) (src/renderer/generic.zig)
|
|-- terminal_state: terminal.RenderState           owns frame snapshot -> [K]
|   |-- rows / cols / screen / viewport_pin? / dirty
|   |-- row_data[] / colors / cursor / selection_cache?
|   `-- pending_styles / kitty                    copied update intermediates
|-- search_matches? / search_selected_match?       owns mailbox-delivered data
|   `-- search_matches_dirty                      rebuild highlight trigger
|
|-- font_grid / api                               borrowed shared dependencies
|   |-- font_grid: *SharedGrid                     services.font_grid_set lease
|   |-- api: GraphicsAPI                          per-surface state, borrowed device
|   `-- font_shaper / font_shaper_cache            owns shaping resources
|-- cells / images / shaders                       owns drawing resources -> [L]
|   |-- draw_mutex: Mutex                         serializes draw-state access
|   |-- cells / uniforms / images / bg_image?      prepared drawing data
|   |-- shaders / swap_chain? / latest_frame       GPU and exported frame resources
|   |   `-- swap_chain.frames[]                   buffers, textures, targets
|   |-- config / size / grid_metrics               copied rendering settings
|   |-- focused / visible / display_realized       rendering availability flags
|   `-- scrollbar / scrollbar_dirty / health       host notification state
|
`-- updateFrame() / drawFrame() / setFontGrid()     Surface worker entrypoints
    |-- updateFrame(shared State)                  snapshot then prepare cells
    |   `-- lockDemand() -> beginUpdate() -> unlockDemand()
    |-- drawFrame(sync)                            Metal or OpenGL submission
    `-- setFontGrid(grid)                          renderer.Thread replacement entry
        `-- Thread -> SharedGridSet.deref(old_key) release after installation

The snapshot is not the authoritative terminal. Surface owns this renderer.
GPU teardown occurs on the renderer thread; the shared device belongs to App.
Source:
src/renderer/generic.zig
src/renderer/Thread.zig
src/terminal/render.zig
```

```
[renderer: GenericRenderer(GraphicsAP]
```

```
Outside Surface: application and host services
|
|-- App                                           borrowed by Surface -> [M]
|   |-- surfaces: ArrayList(*apprt.Surface)         owns registry storage
|   |-- focused / focused_surface? / first         application session bookkeeping
|   |-- mailbox: Mailbox.Queue                    owns application queue
|   |   `-- surface_message -> Surface.handleMessage()
|   |-- font_grid_set: SharedGridSet               owns shared font service -> [N]
|   |   `-- map[Key]: {grid: *SharedGrid, ref}      reference-counted entries
|   |       |-- resolver.collection / metrics      owns fonts and grid measurements
|   |       `-- codepoints / glyphs / atlases       shared caches across renderers
|   `-- device: ?*renderer.Device                  owns lazy graphics device
|
`-- apprt.runtime / host                          outside core Surface
    |-- App / Surface                             compile-time runtime interfaces
    |-- windows / tabs / splits                    host-managed ui lifetime
    |-- callbacks -> Surface                       input and geometry entrypoints
    |-- performAction()                            titles, notifications, scrollbar
    |-- clipboard / URL services                   asynchronous host boundary
    `-- rt_surface.close(confirm)                  host completes destruction

The registry is not a Surface-owned layout tree.
App teardown deinitializes registered runtime surfaces before fonts and device.
Source:
src/App.zig
src/apprt.zig
src/Surface.zig
```

```
[Outside Surface: application and hos]
```

```
[A] Surface lifetime
|
|-- init(alloc, config, app, rt_app, rt_surface) -> !void
|   |-- DerivedConfig.init()                       copy conditional settings
|   |-- rt_surface.getContentScale()               derive font dpi
|   |-- app.font_grid_set.ref()                    acquire initial grid lease
|   |-- renderer.Device.init()                     only if App.device absent
|   |-- Renderer.init()                            build per-surface rendering state
|   |-- allocate(renderer_state.mutex)             initialize shared access lock
|   |-- renderer.Thread.init() / termio.Thread.init()
|   |-- assign(self fields and shared pointers)    establish stable component addresses
|   |-- Exec.init() / Mailbox.initSPSC() / Termio.init()
|   |-- performAction(.cell_size) -> resize()      establish initial geometry
|   `-- spawn(renderer_thr) -> spawn(io_thr)       start workers, set title
|
|-- close() -> void
|   |-- needsConfirmQuit()                         inspect policy and process state
|   `-- rt_surface.close(confirm)                 request host lifecycle action
|
`-- deinit() -> void
    |-- Search.deinit()                            stop, join, free search state
    |-- renderer_thread.stop.notify() -> renderer_thr.join()
    |-- io_thread.stop.notify() -> io_thr.join()
    |-- renderer.deinit() -> renderer_thread.deinit()
    |   `-- stop(display_link)                     before draw_now handle destruction
    |-- io_thread.deinit() -> selection_gesture.deinit(&io.terminal)
    |-- io.deinit() -> inspector.deinit()          release emulator and inspector
    |-- free(sequence_queued / table_stack)        dispose retained input
    `-- deref(font_grid_key) -> free(preedit / mutex / config)

Workers stop before shared storage is released. Close does not directly free Surface.
Renderer deinitialization precedes renderer-thread state destruction.
Source:
src/Surface.zig
```

```
[[A] Surface lifetime]
```

```
[B] Surface keyboard and pointer input
|
|-- keyCallback(event) -> !InputEffect
|   |-- remap(event.mods) -> maybeHandleBinding()  bindings precede encoding
|   |   |-- consult(table_stack / sequence_set)    choose active binding set
|   |   `-- performBindingAction() | queue(sequence_queued)
|   |-- check(disable_keyboard) / update(pressed_key / mouse)
|   |-- encodeKeyOpts()                            copy terminal modes under lock
|   |-- input.key_encode.encode()                  small buffer, allocating fallback
|   |-- copy(inspector event bytes)                before write ownership transfer
|   |-- close() if child_exited                    return closed, discard write
|   `-- queueIo(write) -> clearSelection / scrollViewport(.bottom)
|       `-- queueRender()                         return consumed; no bytes ignored
|
|-- endKeySequence() / deactivateAllKeyTables()
|   |-- flush | drop(sequence_queued)              settle delayed input
|   `-- reset(sequence_set / table_stack)          discard borrowed binding pointers
|
|-- mouseButtonCallback() / cursorPosCallback() / scrollCallback()
|   |-- update(click_state / mods / event_point)   accumulate precision scrolling
|   |-- inspect(terminal mouse modes)             choose reporting or local gesture
|   |   |-- mouseReport() -> queueIo()             encode protocol coordinates
|   |   `-- SelectionGesture -> setSelection()     mutate active screen under lock
|   |-- scrollViewport() / selection_scroll        move view or schedule drag ticks
|   `-- processLinks() -> openUrl() / queueRender()
|
`-- focusCallback() / occlusionCallback() -> !void
    |-- update(focused / visible)                  suppress redundant state changes
    |-- keyCallback(releases) on focus loss        release held key and modifiers
    |-- update(terminal.flags) under shared mutex
    `-- queueIo(report) / renderer mailbox         protocol reports and drawing gates

Surface owns input bookkeeping; binding sets point into its copied config.
Readonly blocks queued writes, not selection, scrolling, copying or local actions.
Source:
src/Surface.zig
```

```
[[B] Surface keyboard and pointer inp]
```

```
[C] Surface text, IME and clipboard
|
|-- preeditCallback(text?) -> !void
|   |-- lock(renderer_state.mutex)                 protect shared presentation state
|   |-- clear(selection / prior preedit) as needed mark terminal preedit dirty
|   |-- decode(text) -> codepoints[]               record character cell widths
|   `-- replace(preedit) -> queueRender() -> unlock()
|
|-- startClipboardRequest() -> !void
|   |-- dispatch(runtime clipboard request)        policy and host permission boundary
|   `-- completeClipboardRequest() | denyClipboardRequest()
|       |-- route(paste | OSC52 | Kitty)           preserve request-specific semantics
|       `-- completeClipboardPaste(data, allow_unsafe) -> !void
|           |-- lock() -> Options.fromTerminal()   capture bracketed-paste mode
|           |-- reject(unsafe) -> error.UnsafePaste
|           |-- scrollToBottom() -> unlock()       retain no terminal pointers
|           |-- input.paste.encode()               framing and newline conversion
|           `-- queueIo(writeReq(vec))             transfer each encoded segment
|
|-- textCallback(text) -> !void
|   `-- completeClipboardPaste(text, true)         bypass key protocol, use paste path
|-- copySelectionToClipboards() -> !void
|   |-- read(active screen selection) under lock
|   `-- clipboardWrite() -> runtime                publish selected text
|
`-- completeClipboardPasteEvent() / completeClipboardReadOSC52()
    |-- check(mode / permissions / readonly)       request-specific guards
    |-- terminal.paste.paste() for Kitty event     advertise mimes, create password grant
    `-- queueIo(encoded response)                  protocol bytes return to child

Preedit is Surface-owned shared presentation state, not terminal text.
Clipboard payloads cross the runtime boundary; IO receives owned write requests.
Source:
src/Surface.zig
```

```
[[C] Surface text, IME and clipboard]
```

```
[D] Surface configuration and geometry
|
|-- updateConfig(original) -> !void
|   |-- changeConditionalState() -> DerivedConfig.init()
|   |-- replace(config)                            keep old config if derivation fails
|   |-- endKeySequence(.drop, .free) / deactivateAllKeyTables()
|   |-- setFontSize()                              preserve manual adjustment if present
|   |-- send(renderer.change_config / io.change_config)
|   `-- queueRender() -> performAction(.config_change)
|
|-- setFontSize(size) -> !void
|   |-- assign(font_size) -> SharedGridSet.ref()    acquire replacement lease
|   |-- setCellSize(grid.metrics)                  update cell size and padding
|   |   `-- queueIo(.resize) / performAction(.cell_size)
|   |-- send(.font_grid: grid / set / old_key / new_key)
|   |-- replace(font_grid_key / font_metrics)      after message accepted
|   `-- queueRender()                             worker installs before old deref
|
|-- contentScaleCallback() / sizeCallback() -> !void
|   |-- update(dpi / font / padding) as needed     map host pixels into cell geometry
|   `-- resize(screen) -> !void
|       |-- assign(size.screen) -> balancePaddingIfNeeded()
|       |-- queueIo(.resize = size)                even when cell count unchanged
|       `-- renderer.mailbox.push(.resize) -> queueRender()
|
`-- Termio.resize()                                asynchronous geometry completion
    |-- lock(renderer_state.mutex)                 serialize with pty parsing
    |-- backend.resize() -> Terminal.resize()      notify child before grid mutation
    `-- unlock() -> renderer resize and wakeup     publish final geometry

The shared lock prevents a SIGWINCH redraw being parsed against old dimensions.
Configuration updates do not restart the child process.
Source:
src/Surface.zig
src/termio/Termio.zig
```

```
[[D] Surface configuration and geomet]
```

```
[E] Surface worker dispatch
|
|-- io_thread: termio.Thread                       owns loop, stop and timers
|   |-- coalesce_data.resize? / coalesce           retain latest resize request
|   |-- scroll / sync_reset                        selection and synchronized-output timers
|   `-- flags: drain / has_inspector / linefeed_mode
|-- renderer_thread: renderer.Thread               owns loop and mailbox
|   |-- renderer / state / surface                 borrowed Surface-owned references
|   `-- flags / cursor_h / render_h / compression  blink, animation and idle work
|
|-- io_thread.threadMain(&io) -> void
|   |-- io.threadEnter()                           create thread-lifetime backend data
|   |-- drainMailbox(io.mailbox)                   dispatch until queue empty
|   |   |-- write_* -> io.queueWrite()             free allocated requests after copy
|   |   |-- resize -> handleResize()               coalesce before io.resize()
|   |   `-- config / focus / scroll -> io methods  serialized control messages
|   |-- notify(renderer_wakeup)                    after drained work
|   |-- syncResetCallback()                        clear synchronized-output mode
|   |-- selectionScrollCallback() -> Surface mailbox
|   `-- stop -> io.threadExit()                    stop child and join reader
|
`-- renderer_thread.wakeupCallback()               render scheduling entry
    |-- drainMailbox()                            install config, size, fonts, search
    |-- renderCallback()                          gate unrealized or invisible surfaces
    |   |-- renderer.updateFrame() -> [K]          snapshot and prepare
    |   `-- drawFrame(false) -> armAnimationTimer()
    |-- draw_now / cursorTimerCallback()           forced draws and blink updates
    `-- compression.wake() -> Compression.step()
        |-- tryLock(state.mutex)                   retry when busy or recently active
        `-- terminal.compress(.incremental)        bounded idle scrollback work

Surface owns both worker handles; Termio owns the IO queue they use.
Compression runs on the renderer worker but mutates the locked terminal.
Source:
src/termio/Thread.zig
src/renderer/Thread.zig
```

```
[[E] Surface worker dispatch]
```

```
[F] Surface search
|
|-- Search                                        owns state and worker handle
|   |-- state: terminal.search.Thread
|   |   |-- mailbox / loop / wakeup / stop / refresh
|   |   |-- opts.terminal / opts.mutex             borrowed shared terminal access
|   |   |-- notify_state                          last published match information
|   |   `-- search?: TerminalSearch               owns query and copied data
|   |       |-- viewport / viewport_matches / active_key
|   |       `-- screens[]: ScreenSearch / screen_generations
|   |           |-- active / history? / rows / cols
|   |           `-- active_results / history_results / selected?
|   `-- thread: std.Thread                        owned worker handle
|
|-- performBindingAction(.search) -> !bool
|   |-- initialize(Search) / spawn(thread)         lazily on first nonempty query
|   |-- enqueue(.change_needle) -> wakeup.notify()
|   `-- changeNeedle() -> feedLocked()             replace query, copy terminal data
|-- Thread.threadMain()                            interleave search and event loop
|   |-- tick()                                    search copies without terminal lock
|   |-- feedLocked() on blocked or refresh        validate generations, reload dirty data
|   |-- select() under shared lock                track match, scroll into view
|   `-- notify() -> Surface.searchCallback_()
|       |-- clone(viewport / selected highlights)  owned renderer mailbox payloads
|       `-- publish(total / index)                 Surface mailbox to host ui
|
`-- Search.deinit() -> void
    |-- stop.notify() -> thread.join()             quit callback clears highlights and totals
    `-- state.deinit()                             release query and tracked references

Search borrows the terminal; scanning runs on owned copies between locked feeds.
Screen generations distinguish replacement screens from stale pointers.
Source:
src/Surface.zig
src/terminal/search/Thread.zig
src/terminal/search/terminal.zig
src/terminal/search/screen.zig
```

```
[[F] Surface search]
```

```
[G] Surface inspector
|
|-- Inspector                                     owns diagnostic state
|   |-- mouse: widgets.surface.Mouse              inspection coordinates and selection
|   `-- gui: widgets.surface.Inspector
|       |-- key_stream.events                     owns bounded event history
|       |-- vt_stream                             owns protocol recording state
|       `-- renderer_info                         rendering diagnostics panel
|
|-- activateInspector() -> !void
|   |-- allocate() -> Inspector.init()             no-op when already active
|   |-- lock() -> renderer_state.inspector = ptr   publish shared access
|   `-- notify(IO / renderer .inspector = true)    enable inspection paths
|-- recordKeyEvent(alloc, ev) -> Allocator.Error!void
|   |-- append(event with encoded pty bytes)       take event ownership
|   `-- grow(up to 50) | evictOldest()             free evicted event allocations
|-- recordPtyRead(alloc, terminal, data) -> !void
|   `-- gui.vt_stream.recordPtyRead()              called before each parsed byte
|
|-- render(surface) -> void
|   |-- gui.draw(surface, mouse)                   host supplies inspector ui context
|   `-- renderer_thread.wakeup.notify()            reflect possible terminal edits
`-- deactivateInspector() -> void
    |-- lock() -> renderer_state.inspector = null  detach before freeing storage
    |-- notify(IO / renderer .inspector = false)
    `-- Inspector.deinit() -> destroy()            clear Surface.inspector

Surface owns the Inspector; the shared state only borrows its pointer.
Activation collects data but does not itself show the host inspector UI.
Source:
src/Surface.zig
src/inspector/Inspector.zig
```

```
[[G] Surface inspector]
```

```
[H] Exec subprocess and PTY transport
|
|-- subprocess: Subprocess                        owns command and environment setup
|   |-- shell integration / working directory     prepared before child startup
|   `-- process / pty                             child and terminal lifecycle resources
|-- ThreadData.exec                               worker-local backend resources
|   |-- process watcher / start / exited          exit reporting state
|   |-- write_stream / write_queue / write_pool    buffered asynchronous writes
|   `-- read_thread / quit pipe / termios_timer   reader control and password detection
|
|-- threadEnter() -> !void
|   |-- subprocess.start()                        create child and pty endpoints
|   |-- initialize(watcher / stream / quit pipe)   attach to IO event loop
|   `-- spawn(ReadThread) -> arm(termios_timer)    begin output and status observation
|-- ReadThread.threadMainPosix()                   owns bounded parse-stage Pipeline
|   |-- spawn(gatherMainPosix)                     drain nonblocking pty into ring
|   |   `-- publish(batch) | wait(slot_free)       four 64 KiB slots, bounded backpressure
|   |-- consume(batch) -> Termio.processOutput() -> [I]
|   |-- release(slot) -> yieldToDemand()           let snapshot waiter acquire shared lock
|   |-- Pipeline.head / tail / count / lens[]     rotate stage-owned buffers
|   |-- Pipeline.mutex / batch_ready / slot_free  synchronize ring metadata
|   `-- drain(done ring) -> join(gather)           preserve published byte order
|
|-- queueWrite(data, linefeed) -> !void
|   |-- skip(exited) -> copy(chunks into write_pool)
|   |-- expand(CR to CRLF) if linefeed             apply IO thread mode
|   `-- write_stream.queueWrite() -> ttyWrite()    recycle completed buffers
`-- processExitCommon() / threadExit()
    |-- publish(child_exited) -> Surface mailbox   host decides close or wait
    `-- subprocess.stop() -> signal(quit) -> join(read_thread)

Pipeline slots belong to one stage at a time; ring metadata has its own mutex.
Windows uses a separate direct read loop, not the POSIX gather pipeline.
Source:
src/termio/Exec.zig
```

```
[[H] Exec subprocess and PTY transpor]
```

```
[I] Termio parsing and control messages
|
|-- processOutput(bytes) -> void
|   |-- lock(renderer_state.mutex)                 protect authoritative emulator
|   |-- handler.queueRender()                      wake before parsing while lock held
|   |-- send(.reset_cursor_blink) when due         throttle cursor resets
|   |-- terminal_stream.nextSlice(bytes)           normal batched parse path
|   |   `-- StreamHandler actions -> Terminal     edit cells, modes and protocol state
|   |-- recordPtyRead(byte) -> next(byte) if inspector active
|   `-- notify(mailbox) if termio_messaged -> unlock()
|
|-- StreamHandler dispatch                        callbacks under shared lock
|   |-- print / cursor / erase / setAttributes -> Terminal
|   |-- setMode()                                 update mode and dependent terminal state
|   |-- APC / DCS                                 advance stateful protocol handlers
|   |-- reply -> mailbox.send()                    IO worker serializes pty responses
|   `-- title / clipboard / notifications -> surfaceMessageWriter()
|       `-- App.mailbox -> Surface.handleMessage() external ui effects
|
|-- queueMessage(msg, mutex) -> void
|   |-- mailbox.send(msg)                         transfer owned payload
|   |-- notify(wakeup)                             ensure worker drains queue
|   `-- unlock/relock(shared mutex) if blocked     avoid full-queue lock inversion
|
|-- changeConfig(td, config) -> !void
|   |-- lock() -> replace(config)                  protect handler's borrowed strings
|   |-- handler.changeConfig() / backend.changeConfig()
|   `-- update(palette / colors / image limits) -> unlock()
`-- resize(td, size) -> !void
    |-- cache(size) -> lock()                      compute grid dimensions
    |-- backend.resize() -> Terminal.resize() -> [J]
    |-- emit(size report) if enabled -> unlock()
    `-- renderer mailbox(.resize) -> wakeup.notify()

Direct StreamHandler replies bypass Surface.queueIo's readonly filter.
Blocking mailbox helpers can temporarily release the shared mutex to avoid deadlock.
Source:
src/termio/Termio.zig
src/termio/stream_handler.zig
src/termio/mailbox.zig
```

```
[[I] Termio parsing and control messa]
```

```
[J] Terminal state transitions
|
|-- print(cp) / printSlice() / printSliceAscii() -> !void
|   |-- select(screens.active / cursor / charset)  resolve character interpretation
|   |-- apply(width / grapheme / pending_wrap)     preserve wide-cell boundaries
|   |-- write(page cell / style / hyperlink)       update active grid content
|   `-- advance(cursor) / scroll(region)           dirty touched rows and pages
|-- eraseChars() / eraseLine() / eraseDisplay()
|   |-- resolve(cursor / margins / protection)     choose affected cell ranges
|   `-- clear(cells and metadata)                  retain terminal erase semantics
|
|-- switchScreenMode(mode, enabled) -> !void
|   |-- apply(pre-switch save/clear rules)         distinguish 47, 1047, 1049
|   |-- switchScreen() -> getInit() -> switchTo()  lazy alternate, no alternate history
|   `-- copy/restore(cursor) / clear(screen)       apply mode-specific completion rules
|-- scrollViewport(behavior) -> void
|   |-- resolve(PageList viewport target)          active area or historical rows
|   `-- move(viewport pin)                         rendering and search observe changed view
|-- Screen.select(selection?) -> Allocator.Error!void
|   `-- track/untrack(PageList pins)               preserve selection through page movement
|
`-- resize(alloc, opts) -> ResizeError!void
    |-- validate(nonzero cols / rows)              before mutating terminal
    |-- update(pixel geometry) / clear(synchronized_output)
    |-- return if grid unchanged                  pixels still updated
    |-- allocate(replacement tabstops)             keep old table until success
    |-- primary.resize(reflow = wraparound)       reflow grid and scrollback
    |-- alternate.resize(reflow = false) if present
    |   `-- replace(empty alternate) on failure    fall back to primary if needed
    `-- commit(rows / cols / tabstops / region)    finish geometry transition

Termio owns Terminal; callers synchronize mutation with Surface's shared mutex.
PageList owns rows and tracked pins; renderer snapshots do not own live pages.
Source:
src/terminal/Terminal.zig
src/terminal/Screen.zig
src/terminal/ScreenSet.zig
src/terminal/PageList.zig
```

```
[[J] Terminal state transitions]
```

```
[K] Renderer frame preparation
|
|-- updateFrame(state, cursor_blink_visible) -> Allocator.Error!void
|   |-- reset(terminal_state) periodically         bound retained snapshot memory
|   |-- create(temporary arena)                    staging copies for this update
|   |-- state.lockDemand()                        advertise demand, acquire mutex
|   |   |-- return if synchronized_output         defer new snapshot until reset
|   |   |-- scrollViewport(.bottom) if configured and output changed
|   |   |-- kitty_images.animationTick()           advance shared image frames
|   |   |-- terminal_state.beginUpdate()           copy dirty terminal rows and metadata
|   |   |-- mark(search_viewport_dirty)            tell search to refresh active data
|   |   `-- clone(preedit) / capture(mouse / scrollbar / images / links)
|   |-- state.unlockDemand()                      increment handoff generation, wake parser
|   |-- terminal_state.endUpdate()                expand copied styles outside lock
|   |-- rebuild(link map / search highlights)     selected match gets priority
|   |-- lock(draw_mutex)                          protect synchronous drawing inputs
|   |   |-- rebuildCells()                        shape text and resolve glyphs
|   |   |   `-- font_grid caches / atlases         borrowed shared font service
|   |   `-- update(uniforms / scrollbar cache)     prepare GPU submission inputs
|   `-- unlock() / clear(dirty) / font_shaper.endFrame()
|
`-- setFontGrid(grid) -> void
    |-- lock(draw_mutex) -> replace(font_grid)
    |-- invalidate(frame atlas versions)          force texture synchronization
    |-- replace(grid_metrics / cell size)         install immutable grid measurements
    |-- clear(font_shaper_cache)                   discard old-font shaping results
    `-- updateFontGridUniforms() -> markDirty()    force rebuild before next draw

The shared mutex guards live terminal access; draw_mutex guards prepared drawing state.
Preparation can mutate viewport, image animation and search-dirty state under the lock.
Source:
src/renderer/generic.zig
src/renderer/State.zig
src/terminal/render.zig
```

```
[[K] Renderer frame preparation]
```

```
[L] Renderer drawing and resource lifetime
|
|-- swap_chain?: SwapChain                         owns reusable frames
|   `-- frames[]: FrameState
|       |-- cells / cells_bg / uniforms            GPU buffers
|       |-- grayscale / color                     uploaded shared font atlases
|       `-- target / custom_shader_state?         frame render destinations
|-- latest_frame / images / shaders                owns per-surface resources
|
|-- drawFrame(sync) -> !void
|   |-- lock(draw_mutex) -> api.drawFrameStart()   serialize main-thread and worker draws
|   |-- api.surfaceSize()                          reject zero size or unrealized display
|   |-- SwapChain.init() if released               recreate with usable graphics context
|   |-- check(size / dirty buffers / animation / sync)
|   |   `-- return if no redraw needed             retain previously rendered frame
|   |-- swap_chain.nextFrame()                     wait for available frame resources
|   |-- refresh(shaders / targets / buffers / atlas textures)
|   |-- draw(background / images below cells)      establish background layers
|   |-- draw(cell backgrounds / images below text)
|   |-- draw(text / images above text / overlays)  compose foreground layers
|   |-- submit(frame) / export if required         graphics-api presentation path
|   `-- api.drawFrameEnd() -> unlock()             publish scrollbar when dirty
|
|-- releaseGpuResources() -> void
|   |-- wait(in-flight frames) -> free(swap_chain) renderer-thread resource shedding
|   `-- free(shaders) if unrealized                retain images across temporary hiding
`-- threadExit() -> deinit()                       ordered final teardown
    |-- mark(display_realized = false)            prevent further drawing
    |-- releaseGpuResources() / free(images)       while on renderer worker
    |-- join(renderer worker)                      Surface lifecycle boundary
    `-- deinit(snapshot / latest_frame / cells / shaper / config / api)
        `-- close(display_link)                    before worker handles are destroyed

Surface.draw(true) uses prepared buffers, not a fresh terminal snapshot.
App's graphics device outlives all per-surface renderer resources.
Source:
src/renderer/generic.zig
src/renderer/Thread.zig
src/Surface.zig
```

```
[[L] Renderer drawing and resource li]
```

```
[M] Application dispatch and host boundary
|
|-- Mailbox.Queue: BlockingQueue(Message, 64)      App-owned main-thread inbox
|   `-- apprt.surface.Mailbox                      borrowed address adapter
|       `-- surface / app                          target pointer and application sender
|
|-- apprt.surface.Mailbox.push(msg, timeout) -> Queue.Size
|   |-- App.Mailbox.push(.surface_message)         wrap addressed payload
|   `-- rt_app.wakeup()                            schedule runtime tick
|-- App.tick(rt_app) -> !void
|   |-- drainMailbox() -> surfaceMessage()         process application events
|   |-- hasSurface(surface)                        check registry before dereference
|   `-- Surface.handleMessage() -> rt_app.performAction()
|       `-- title / notification / scrollbar       runtime ui updates
|
|-- App.addSurface() / App.deleteSurface()         registry mutation methods
|   |-- addSurface(rt_surface) -> Allocator.Error!void
|   |   `-- append(surfaces) -> stop(quit timer)    register runtime surface
|   `-- deleteSurface(rt_surface) -> void
|       |-- clear(focused_surface) / swapRemove()  remove registry entries only
|       `-- start(quit timer) if empty             no destructor or memory free
|
|-- rt_surface / rt_app                           borrowed host interfaces
|   |-- rt_surface.close(confirm)                 host-specific lifecycle handoff
|   |   |-- invoke(host confirmation / close callback)
|   |   `-- host destruction -> Surface.deinit()   tear down core session
|   `-- clipboard / openUrl() / input callbacks    route host services and user events
`-- App.deinit() -> void
    |-- runtime_surface.deinit() for registered surfaces
    |-- assert(font_grid_set.count() == 0) -> deinit(font_grid_set)
    `-- device.deinit() if initialized             only after renderers are gone

Runtime selection is compile-time; native layout is outside the core Surface.
Removing a registry entry does not destroy it; App shutdown also has a teardown path.
Source:
src/App.zig
src/apprt.zig
src/apprt/surface.zig
src/apprt/embedded.zig
```

```
[[M] Application dispatch and host bo]
```

```
[N] Shared font grid service
|
|-- SharedGridSet                                  App owns service
|   |-- map[Key]: ReffedGrid                       grid pointer and reference count
|   |-- font_lib / font_discover?                  owns library and lazy discovery
|   `-- lock: Mutex                               serialize reference changes
|-- SharedGrid                                     set owns each allocated grid
|   |-- resolver: CodepointResolver                owns fallback collection
|   |-- metrics: Metrics                          immutable cell measurements
|   |-- codepoints[CodepointKey]: ?Collection.Index
|   |-- glyphs[GlyphKey]: Render                   cached atlas coordinates
|   `-- atlas_grayscale / atlas_color / lock       owns atlases and reader-writer lock
|
|-- SharedGridSet.ref() / deref()                  shared lease management
|   |-- ref(config, size) -> !{Key, *SharedGrid}
|   |   |-- Key.init() -> lock() -> map.getOrPut() configuration and dpi cache key
|   |   |-- increment(ref) on hit                  return stable grid pointer
|   |   `-- allocate(grid) on miss                 collection, resolver, metrics, atlases
|   `-- deref(key) -> void
|       |-- lock() -> decrement(ref)               preserve grid while users remain
|       `-- deinit(key / grid) -> remove(entry)    destroy on final reference
|
|-- SharedGrid.getIndex() / renderGlyph()          synchronized cache services
|   |-- getIndex(cp, style, presentation) -> !?Collection.Index
|   |   |-- lookup(codepoints) under shared lock
|   |   `-- resolve/cache(miss) under exclusive lock
|   `-- renderGlyph(index, glyph, opts) -> RenderGlyphError!Render
|       |-- lookup(glyphs) under shared lock
|       |-- resolve(presentation) -> select(atlas) grayscale text or color emoji
|       `-- rasterize/cache(miss) under exclusive lock
|           `-- grow(atlas) on AtlasFull -> retry()
|
`-- Surface.setFontSize() -> renderer.Thread       lease replacement protocol
    |-- accept(new grid) -> renderer.setFontGrid()
    `-- deref(old_key)                             no renderer use after old release

Surface holds the grid lease; renderer borrows the pointer protected by that lease.
Shared caches are synchronized independently of the terminal mutex.
Source:
src/font/SharedGridSet.zig
src/font/SharedGrid.zig
src/Surface.zig
src/renderer/Thread.zig
```

```
[[N] Shared font grid service]
```
