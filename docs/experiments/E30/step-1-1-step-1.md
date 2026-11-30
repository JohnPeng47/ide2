# Ghostty · step 1 canvas · Projection · Astra/high · sample 1

[E30 · Give one topic its own canvas](../E30.md) · [Experiment overview](../README.md)

From step 1 canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/d2a333af-5c24-487a-8de5-76180104fac7.json) · Cell `3fdab9ea-8496-4e27-bebe-b6f99c3a99a1:1:alternative`

Pinned prompt **Ghostty projection of A** (v1).

## Ghostty · from step 1 · sample 1

```
io: termio.Termio
|
|-- backend: Backend.exec                         owns child transport
|   |-- subprocess: Exec.Subprocess -> [A]
|   |-- ReadThread.Pipeline -> [B]                staged output ingestion
|   `-- threadEnter() / threadExit() -> [G]       transport lifetime
|
|-- terminal_stream: Stream(StreamHandler)        owns persistent decoder
|   |-- parser / utf8decoder / handler -> [C]
|   `-- processOutput(bytes) -> [B]               locked emulator updates
|
|-- terminal: terminal.Terminal -> [D]            owns authoritative emulator
|   |-- screens: ScreenSet                       owns screen storage
|   `-- resize(td, size) -> [E]                   ordered geometry change
|
|-- mailbox: termio.Mailbox -> [F]                owns queue and wakeup
|   |-- spsc.queue: BlockingQueue(Message, 64)
|   `-- write_small | write_stable | write_alloc  message payload lifetime variants
|
|-- config: DerivedConfig                        owns derived settings
|   |-- size: renderer.Size                      cached geometry
|   `-- thread_enter_state?: *ThreadEnterState    owns temporary startup inputs
|
`-- renderer_state: *renderer.State               borrowed shared bridge
    |-- -> surface: renderer_state.mutex          protects terminal access
    |-- renderer_mailbox / renderer_wakeup        borrowed renderer endpoints
    |   `-- -> surface: renderer_thread           schedules frame work
    `-- surface_mailbox: apprt.surface.Mailbox    surface address adapter
        `-- -> services: App.mailbox             main thread dispatch

Surface owns Termio; Termio does not own either worker loop.
Handler pointers target this Termio's terminal, mailbox and size.
Source: src/termio/Termio.zig
src/termio/mailbox.zig
src/Surface.zig
```

```
[io: termio.Termio]
```

```
[A] Exec transport storage
|
|-- subprocess: Subprocess                       owned by exec
|   |-- arena / cwd / args                       command storage
|   |-- env: ?EnvMap                             owned child environment
|   |-- grid_size / screen_size                  cached pty dimensions
|   `-- pty?: Pty / process?: Process            owned running resources
|       `-- fork_exec: Command | flatpak          launch variants
|
|-- td.backend.exec: Exec.ThreadData              worker local state
|   |-- write_stream / write_queue               ordered asynchronous output
|   |-- write_pool: MemoryPool(Write)            owns stable write requests
|   |   `-- Write { td, req, buf: [64]u8 }        request and bytes together
|   |-- process?: xev.Process / start / exited   child exit tracking
|   |-- read_thread / read_thread_pipe           reader handle and quit writer
|   `-- termios_timer / termios_mode             password mode polling
|
`-- ReadThread.Pipeline                          posix reader stack storage
    |-- bufs: [4][64 * 1024]u8                    bounded batch storage
    |-- lens / head / tail / count               rotating slot metadata
    |-- mutex / batch_ready / slot_free          shared ring coordination
    |-- bridging / idle_read_fd / idle_write_fd  parser idle interruption
    `-- done: bool                               gather completion flag

ThreadData lives in the IO worker's CallbackData, not inside Exec.
Each pipeline buffer belongs to one stage at a time; only metadata locks.
The POSIX reader owns and joins its gather worker.
Source: src/termio/Exec.zig
src/termio/Thread.zig
```

```
[[A] Exec transport storage]
```

```
[B] PTY output ingestion
|
|-- ReadThread.threadMainPosix(fd, io, quit)
|   |-- setNonblock(fd); create Pipeline
|   `-- Spawn gatherMainPosix(fd, quit, &pipeline)
|       |-- Wait for slot_free when count == 4
|       |-- Read PTY bytes into bufs[head]
|       |   |-- Deliver short interactive bursts without bridging
|       |   `-- Bridge saturated gaps with bounded spin and poll
|       |       `-- Stop bridging when parser idle or budget expires
|       `-- Publish lens/head/count; signal batch_ready
|
|-- Consume pipeline.bufs[tail]                   parse stage iteration
|   |-- Wait for batch_ready; exit if done and empty
|   `-- Termio.processOutput(batch)
|       |-- Lock renderer_state.mutex
|       |-- handler.queueRender()
|       |   `-- -> surface: renderer_thread      wake before parsing
|       |-- Send reset_cursor_blink at most about twice per second
|       |-- terminal_stream.nextSlice(batch) -> [C]
|       |   `-- If inspector: recordPtyRead(byte); next(byte)
|       |       `-- -> surface: inspector        borrowed recording target
|       |-- Notify mailbox if handler.termio_messaged; clear flag
|       `-- Unlock renderer_state.mutex
|
|-- Release consumed slot                        complete one batch
|   |-- Advance tail; decrement count; signal slot_free
|   |-- Interrupt bridge poll if parser becomes idle
|   `-- renderer_state.yieldToDemand()            outside terminal lock
|       `-- -> renderer: updateFrame()           allow snapshot waiter turn
|
`-- ReadThread.threadMainWindows()                alternate platform path
    `-- ReadFile into 1024 bytes; processOutput(); yieldToDemand()

POSIX gathering never parses terminal state; parsing consumes ring order.
Queue backpressure can temporarily release the terminal mutex.
Demand handoff is bounded scheduling assistance, not a new data lock.
Source: src/termio/Exec.zig
src/termio/Termio.zig
src/renderer/State.zig
```

```
[[B] PTY output ingestion]
```

```
[C] Stream and protocol dispatch
|
|-- terminal_stream: terminal.Stream(StreamHandler)
|   |-- parser: Parser / utf8decoder: UTF8Decoder  owns decoding state
|   `-- handler: StreamHandler                    owns protocol state
|       |-- apc / dcs                             graphics and query parsing
|       |-- kitty_clipboard_grants                owns session permissions
|       |-- kitty_clipboard_write?                owns pending transaction
|       `-- tmux_viewer? / seen_title             optional viewer and title tracking
|
|-- handler.terminal / size / termio_mailbox       borrowed sibling pointers
|   |-- renderer_state / renderer_mailbox         borrowed shared endpoints
|   `-- surface_mailbox / renderer_wakeup         borrowed routing handles
|
|-- vt(action, value) -> void                     dispatch decoded actions
|   |-- vtFallible(action, value); log errors
|   |-- Terminal.printSlice() / cursor / erase -> [D]
|   `-- setMode() / APC / DCS / OSC handlers      protocol side effects
|
|-- vtPrintAscii(bytes) -> void
|   `-- Terminal.printSliceAscii(bytes)           optimized text run path
|
`-- messageWriter / surfaceMessageWriter / rendererMessageWriter -> void
    |-- messageWriter(msg): termio_mailbox.send(msg, mutex) -> [F]
    |   `-- Set termio_messaged                    defer wake until batch end
    |-- surfaceMessageWriter(msg)
    |   `-- -> services: App.mailbox              titles clipboard and ui requests
    `-- rendererMessageWriter(msg)
        `-- -> surface: renderer_thread.mailbox   renderer control messages

Decoder and handler persist across PTY batches; do not recreate per read.
Handlers enter with the shared mutex held, but full queues may release it.
Terminal belongs to Termio, not to the parser or handler.
Source: src/termio/stream_handler.zig
src/terminal/stream.zig
```

```
[[C] Stream and protocol dispatch]
```

```
[D] Authoritative terminal storage
|
|-- screens: ScreenSet                            owns initialized screens
|   |-- all: EnumMap(Key, *Screen)
|   |   |-- primary: *Screen                      always initialized
|   |   `-- alternate?: *Screen                   lazily initialized
|   |-- active_key / active: *Screen              aliases selected screen
|   `-- generations: EnumMap(Key, usize)          detects replaced storage
|
|-- Screen                                       owns per screen state
|   |-- pages: PageList                           owns grid and scrollback
|   |   |-- pages: intrusive List(Node)
|   |   |   |-- data: resident | compressed       page storage variants
|   |   |   `-- owned: pool | heap                backing allocation provenance
|   |   |-- pool / limits / total_rows            storage and retention bounds
|   |   `-- tracked_pins / viewport / viewport_pin
|   |       `-- Pin                               stable tracked position
|   |-- cursor / saved_cursor?                    position and drawing attributes
|   |   `-- page_pin / page_row / page_cell       cached cursor references
|   |-- selection?: Selection                     tracked endpoints required
|   `-- charset / kitty_keyboard / kitty_images  screen scoped protocols
|
|-- modes / colors / tabstops                     terminal wide state
|   |-- rows / cols / width_px / height_px        logical and pixel dimensions
|   |-- scrolling_region                         editing bounds
|   `-- title / pwd / flags.dirty                 metadata and invalidation
|
`-- renderer_state.terminal: *Terminal            borrowed publication
    |-- -> renderer: terminal_state              separate render snapshot
    `-- -> surface: mouse callbacks / search     other locked access paths

ScreenSet owns screen allocations; active is only an alias.
Terminal is renderer-agnostic, not an exclusively parser-written object.
Tracked pins keep cursor, selection and viewport positions tied to pages.
Source: src/terminal/Terminal.zig
src/terminal/ScreenSet.zig
src/terminal/Screen.zig
src/terminal/PageList.zig
```

```
[[D] Authoritative terminal storage]
```

```
[E] Termio.resize(td, size)
|
|-- Receive coalesced resize
|   `-- <- surface: io_thread                    worker owns resize scheduling
|
|-- Cache self.size; compute size.grid()
|   `-- Lock renderer_state.mutex
|       |-- backend.resize(grid_size, size.terminal())
|       |   `-- Subprocess.resize()               notify pty geometry first
|       |-- Terminal.resize(alloc, dimensions)
|       |   |-- Reject zero rows or columns
|       |   |-- Update pixels; clear synchronized_output
|       |   |   `-- Skip grid work when dimensions unchanged
|       |   |-- Prepare replacement tabstops if columns change
|       |   |-- Resize primary with reflow = modes.wraparound
|       |   |-- Resize existing alternate without reflow
|       |   |   `-- On failure: discard/recreate; fall back to primary
|       |   `-- Commit tabstops, rows/cols, dirty.clear and scrolling_region
|       `-- sizeReportLocked(td, .mode_2048) if enabled
|           `-- Encode new dimensions; queueWrite(td, bytes, false)
|
`-- Unlock renderer_state.mutex
    |-- Push renderer_mailbox.resize = size
    `-- Notify renderer_wakeup
        `-- -> surface: renderer_thread          update gpu geometry

The PTY resize and emulator resize share the output parser's mutex.
A SIGWINCH redraw cannot be parsed against old dimensions on success.
This is not a transaction rolling back PTY geometry on emulator failure.
Source: src/termio/Termio.zig
src/terminal/Terminal.zig
src/termio/Thread.zig
```

```
[[E] Termio.resize(td, size)]
```

```
[F] Reply and input write delivery
|
|-- Termio.queueMessage(msg, mutex) -> void
|   |-- <- surface: queueIo()                     accepted outgoing messages
|   |-- Mailbox.send(msg, optional_mutex)
|   |   |-- Try queue.push(.instant)
|   |   `-- If full: notify consumer; release supplied mutex
|   |       `-- Push(.forever); reacquire supplied mutex
|   `-- Mailbox.notify()
|
|-- StreamHandler.deviceStatusReport(req) -> !void
|   |-- Encode reply as write_small or write_stable
|   |   `-- deviceStatusReport(.cursor_position)  example cursor query reply
|   `-- messageWriter(): Mailbox.send(msg, mutex); set termio_messaged
|       `-- Termio.processOutput() notifies after parsing
|
|-- Deliver queued message
|   |-- -> surface: io_thread.drainMailbox()      sole queue consumer
|   `-- Termio.queueWrite(td, bytes, linefeed) -> !void
|       |-- Exec.queueWrite(); return if td.backend.exec.exited
|       |-- Allocate Write from write_pool; copy into 64 byte chunks
|       |   `-- Expand carriage return to crlf if linefeed enabled
|       `-- write_stream.queueWrite(loop, write_queue, req, slice)
|
`-- ttyWrite(completion) -> xev.CallbackAction
    `-- Return Write to write_pool; report errors; return .disarm

The reader enqueues replies; only the IO worker queues backend writes.
Async writes retain their own stable request and copied bytes.
write_alloc input is freed by the consumer after queueWrite returns.
Source: src/termio/mailbox.zig
src/termio/Termio.zig
src/termio/Exec.zig
src/termio/Thread.zig
src/termio/stream_handler.zig
```

```
[[F] Reply and input write delivery]
```

```
[G] Termio and transport lifetime
|
|-- Termio.init(alloc, opts) -> !void
|   |-- Initialize Terminal with grid, limits, modes and colors
|   |-- backend.initTerminal(&term)
|   `-- Install config/mailbox/backend; initialize stream with sibling pointers
|
|-- Termio.threadEnter(thread, data) -> !void
|   |-- Prepare startup inputs; populate worker local ThreadData
|   |-- Exec.threadEnter() -> !void
|   |   |-- Subprocess.start()                     launch child and pty
|   |   |-- Create exit watcher, quit pipe, write stream and timer
|   |   |-- Spawn ReadThread                       platform specific reader
|   |   `-- Install backend ThreadData; arm watcher and termios timer
|   `-- Queue startup inputs; release temporary startup state
|
|-- processExitCommon(td, exit_code)
|   |-- Set td.backend.exec.exited = true
|   `-- Send child_exited(exit_code, runtime_ms)
|       `-- -> services: App.mailbox               addressed to owning surface
|
`-- Stop transport and release state
    |-- Termio.threadExit(data) -> Exec.threadExit()
    |   |-- Stop subprocess before stopping reader
    |   |-- Signal quit pipe; cancel blocking Windows read if needed
    |   `-- Join reader; POSIX reader joins gather worker
    |-- ThreadData.deinit()                        release worker local resources
    `-- Termio.deinit() after owner joins workers
        `-- Free backend, terminal, config, mailbox and stream state

Worker cleanup invokes threadExit before ThreadData.deinit.
Surface controls worker joins; Termio.deinit does not join those workers.
Child exit reports status, not automatic destruction of the Surface.
Source: src/termio/Termio.zig
src/termio/Exec.zig
src/termio/Thread.zig
src/Surface.zig
```

```
[[G] Termio and transport lifetime]
```
