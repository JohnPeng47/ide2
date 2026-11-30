# Ghostty · step 4 canvas · VT parsing · no description · Astra/high · sample 1

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 3 · Project A into B · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/fccee0a5-c562-4f56-9497-d6ea652b11a1.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v1).

## VT parsing · no description · sample 1

```
Termio: VT parsing scope (src/termio/Termio.zig)
|
|-- terminal_stream: StreamHandler.Stream; owns -> [A]
|   |-- parser / utf8decoder                 retained decode state
|   `-- handler: StreamHandler; owns         protocol state and endpoints
|
`-- processOutput(bytes) -> void -> [B]
    |-- renderer_state.mutex; borrowed       guards emulator mutations
    |-- nextSlice(bytes) | next(byte)        normal or inspector path
    `-- mailbox.notify()                    flushes queued reply wakeup

Termio owns the stream, not the borrowed endpoints inside its handler.
Source: src/termio/Termio.zig
src/termio/stream_handler.zig
```

```
[Termio: VT parsing scope (src/termio]
```

```
Terminal: screen mutation scope (src/terminal/Terminal.zig)
|
|-- screens: ScreenSet; owns -> [C]
|   |-- all: EnumMap(Key, *Screen); owns     initialized screen objects
|   |-- active_key / active; borrowed       current screen selector
|   `-- generations                         stale storage detection
|
|-- modes / flags / colors / tabstops / scrolling_region -> [C]
|-- rows / cols / width_px / height_px; title / pwd -> [C]
|
`-- print / edit / switch / scroll / resize
    |-- print(c) / printSliceAscii(bytes) -> [D]
    |-- switchScreenMode() / index() / resize() -> [E]
    `-- callers: StreamHandler; outside io: resize(); surface: input actions

Terminal owns ScreenSet and terminal-wide values; active only aliases an owned Screen.
Source: src/terminal/Terminal.zig
src/terminal/ScreenSet.zig
```

```
[Terminal: screen mutation scope (src]
```

```
Screen: selected per-screen state (src/terminal/Screen.zig)
|
|-- pages: PageList; owns                   rows and history
|   `-- outside page-storage: PageList      storage, pins and compression
|-- cursor: Cursor -> [F]
|   `-- page_pin / page_row / page_cell     borrowed storage references
|
|-- saved_cursor: ?SavedCursor -> [G]
|   `-- x / y / style / protected / pending_wrap / origin / charset
|-- charset: CharsetState -> [F]
|   `-- charsets / gl / gr / single_shift   character mapping state
|
`-- protected_mode / semantic_prompt / dirty -> [F]

Each Screen owns its PageList and cursor hyperlink; cursor page pointers borrow storage.
Source: src/terminal/Screen.zig
```

```
[Screen: selected per-screen state (s]
```

```
[A] Stream and StreamHandler
|
|-- terminal.Stream(StreamHandler)          owns decoding machinery
|   |-- parser: Parser                     escape sequence state
|   |   |-- state: State                   ground, escape, csi, strings
|   |   |-- intermediates / params         bounded sequence accumulators
|   |   `-- osc_parser: osc.Parser          owns collected osc state
|   |-- utf8decoder: UTF8Decoder            partial multibyte codepoint
|   `-- continuation: ?Tracker = null      disabled by termio initialization
|
|-- handler: StreamHandler; owns           persistent protocol state
|   |-- apc: terminal.apc.Handler           kitty graphics command collection
|   |-- dcs: terminal.dcs.Handler           stateful control strings
|   |-- kitty_clipboard_grants              owned session permissions
|   |-- kitty_clipboard_write?              owned in-flight write transaction
|   |-- tmux_viewer?                        owned when compiled and activated
|   `-- termio_messaged / seen_title        notification and title bookkeeping
|
|-- handler.terminal: *Terminal; borrowed   sibling emulator mutation target
|-- handler endpoints; borrowed            queues and shared synchronization
|   |-- termio_mailbox -> outside io: mailbox
|   |-- surface_mailbox -> outside surface: surfaceMailbox()
|   |-- renderer_state -> outside surface: renderer_state
|   `-- renderer_mailbox / wakeup -> outside surface: renderer_thread
|
`-- Stream.deinit() -> void
    |-- Release parser and optional continuation storage
    `-- StreamHandler.deinit()              release owned protocol state

Stream owns its handler by value; handler pointers do not own the terminal or queues.
Partial UTF-8 and control sequences survive input chunk boundaries.
Source: src/terminal/stream.zig
src/terminal/Parser.zig
src/termio/stream_handler.zig
src/termio/Termio.zig
```

```
[[A] Stream and StreamHandler]
```

```
[B] Termio.processOutput(bytes)
|
|-- Lock renderer_state.mutex              shared emulator exclusion
|   `-- processOutputLocked(bytes)         defer unlock on return
|
|-- StreamHandler.queueRender()            notify before parsing
|   |-- -> outside surface: renderer_thread wakeup
|   `-- Send reset_cursor_blink            throttled to about twice per second
|
|-- Feed terminal_stream                   preserve input ordering
|   |-- inspector? -> recordPtyRead(byte)   outside surface: inspector
|   |   `-- Stream.next(byte)              record before each parsed byte
|   `-- otherwise -> Stream.nextSlice(bytes)
|       |-- Finish partial UTF-8 / escape  resume retained decoder state
|       |-- Decode printable runs          batched ascii or unicode path
|       `-- Parse controls                 fast paths or Parser.next(byte)
|           `-- Emit exit / transition / entry actions in order
|
|-- StreamHandler.vt(action, value)         dispatch decoded terminal intent
|   |-- vtPrintAscii() / print actions -> [D]
|   |-- mode / edit / scroll actions -> [E]
|   |-- apc / dcs / clipboard              feed persistent protocol handlers
|   |-- messageWriter(reply)               queue; set termio_messaged
|   |   `-- -> outside io: mailbox         io worker performs writes
|   `-- vtFallible() catch -> vtFailed()    log handler errors, not throw outward
|
`-- Finish processOutputLocked()           complete this input batch
    |-- termio_messaged? -> clear flag -> mailbox.notify()
    `-- Unlock renderer_state.mutex        release shared state

Mutation runs under the shared mutex, but a full mailbox may temporarily release it.
Message helpers reacquire the mutex before returning; a batch is not an atomic transaction.
Source: src/termio/Termio.zig
src/termio/stream_handler.zig
src/termio/mailbox.zig
src/terminal/stream.zig
src/terminal/Parser.zig
```

```
[[B] Termio.processOutput(bytes)]
```

```
[C] ScreenSet and terminal-wide state
|
|-- screens: ScreenSet; owned by Terminal
|   |-- all: EnumMap(Key, *Screen); owns    independent screen allocations
|   |   |-- primary: *Screen               eager initialization
|   |   `-- alternate: ?*Screen            lazy getInit(), no history requested
|   |-- active_key: Key                    primary or alternate
|   |-- active: *Screen; borrowed          alias into all
|   `-- generations: EnumMap(Key, usize)    removal changes storage identity
|
|-- modes: ModeState                       terminal-wide mode storage
|   |-- values / saved / default           packed current and reset values
|   `-- wraparound / insert / origin       control print and cursor behavior
|-- flags                                 terminal-wide auxiliary state
|   |-- dirty / shell_redraws_prompt        redraw and resize decisions
|   `-- mouse / focus / visibility / other flags    summarized protocol state
|
|-- colors / tabstops / scrolling_region
|   |-- colors: Colors                    dynamic colors and palette
|   |-- tabstops: Tabstops; owns            inline bitset plus optional overflow
|   `-- top / bottom / left / right        zero-based inclusive margins
|
|-- geometry / metadata
|   |-- rows / cols: CellCountInt          nonzero grid dimensions
|   |-- width_px / height_px: u32           pixel geometry for reports
|   `-- title / pwd: ArrayList(u8); owns    retained terminal metadata
|
`-- ScreenSet lifecycle
    |-- getInit(key) -> *Screen             return existing or allocate once
    |-- switchTo(key) -> void              select already initialized screen
    |-- remove(alternate) -> void          increment generation; destroy screen
    `-- deinit() -> void                   deinit and destroy every stored screen

ScreenSet owns initialized Screens; switching does not transfer or duplicate storage.
Modes, colors, margins and geometry are terminal-wide, not copied into each Screen.
Source: src/terminal/ScreenSet.zig
src/terminal/Terminal.zig
src/terminal/modes.zig
src/terminal/Tabstops.zig
```

```
[[C] ScreenSet and terminal-wide stat]
```

```
[D] Terminal.print(c): character to cells
|
|-- Enter print(c) -> !void                 scalar semantic path
|   |-- Ignore non-main status display     unsupported display target
|   |-- Select single_shift orelse gl      consume single shift even for combining
|   `-- Compute right_limit                margin or screen edge
|
|-- Resolve grapheme and display width     choose attachment or new cells
|   |-- Append combining codepoints        retain page-local grapheme data
|   `-- Return for attached/ignored input  no ordinary new-cell write
|
|-- Consume pending_wrap                   before ordinary printable write
|   |-- wraparound? -> printWrap()         mark wrap only at full screen edge
|   |   `-- index() -> left margin         scroll if needed; preserve prompt state
|   `-- insert mode? -> insertBlanks(width)
|
|-- printCell() -> writeCell()              apply charset and cursor pen
|   |-- Write narrow or wide plus spacer   repair overwritten wide boundaries
|   |-- Clear old grapheme/style references
|   |-- Copy style_id / protected / semantic_content from cursor -> [F]
|   `-- Set or clear hyperlink; mark row written
|
|-- Advance cursor                         keep page references synchronized
|   `-- At right_limit -> pending_wrap     defer wrap until subsequent print
|
`-- printSlice() / printSliceAscii() -> !void
    |-- Batch eligible runs                optimized equivalent cell updates
    `-- Fall back to print(c)              per-codepoint modes and special cases

Writes target screens.active.pages, never renderer-owned frame data.
Cell styles and hyperlinks are page-local; page growth can invalidate cached cell pointers.
Source: src/terminal/Terminal.zig
src/terminal/Screen.zig
```

```
[[D] Terminal.print(c): character to ]
```

```
[E] Terminal mutation services
|
|-- StreamHandler.setMode(mode, enabled) -> !void
|   |-- Update modes; apply side effects   not merely a stored bit
|   |-- origin -> setCursorPos(1, 1)       honor current margins
|   `-- restore_mode -> setMode()          repeat required mode side effects
|
|-- Terminal.switchScreenMode(mode, enabled) -> !void
|   |-- Save cursor before enabling 1049   even if already alternate
|   |-- Clear alternate before disabling 1047
|   |-- switchScreen(key) -> !?*Screen     null if already selected
|   |   |-- End old hyperlink; getInit()   allocate target only if needed
|   |   |-- Copy charset; clear selection  outside screen: selection
|   |   `-- Mark dirty; switchTo(key)      return previous screen when changed
|   `-- Finish mode-specific cursor work
|       |-- 47 / 1047 -> cursorCopy()      only after an actual switch
|       `-- 1049 -> clear/copy on entry; restoreCursor() on exit -> [G]
|
|-- Terminal.index() -> !void              move down or scroll region
|   |-- Clear pending_wrap                update prompt continuation after move
|   |-- Outside margins -> cursorDown()   clamp at screen bottom
|   `-- At bottom within horizontal margins -> scroll
|       |-- Top-aligned, full-width history path -> cursorScrollAbove()
|       `-- Otherwise -> region scroll    move only the selected region
|
|-- Terminal.resize(alloc, opts) -> ResizeError!void
|   |-- Reject zero rows/cols              before changing terminal state
|   |-- Update pixels; clear synchronized_output
|   |-- Stage tabstops; resize primary     reflow follows wraparound mode
|   |-- Resize existing alternate         never reflow alternate contents
|   |   `-- On failure -> replace/drop    fall back to primary if needed
|   `-- Commit geometry and tabstops      reset margins; mark clear dirty
|
`-- Terminal.eraseChars(count) -> void
    |-- Clamp range; handle wide boundary  reset wrap and mark cursor row dirty
    |-- protected_mode == iso? -> clearUnprotectedCells()
    `-- Otherwise -> clearCells()          other editing operations summarized

All these operations mutate the existing emulator under caller-provided synchronization.
Screen switching preserves distinct page storage; resize can destroy failed alternate storage.
Source: src/terminal/Terminal.zig
src/termio/stream_handler.zig
src/terminal/Screen.zig
```

```
[[E] Terminal mutation services]
```

```
[F] Screen cursor, charset and mutation flags
|
|-- cursor: Cursor                        current drawing pen and location
|   |-- x / y: CellCountInt                active-area cell coordinates
|   |-- cursor_style / pending_wrap        shape and deferred soft wrap
|   |-- protected: bool                    protection applied to new cells
|   |-- style: Style / style_id: Id        concrete pen and page-local reference
|   |-- hyperlink_id / hyperlink_implicit_id    page entry and implicit id seed
|   |-- hyperlink: ?*Hyperlink; owns        retain link across page changes
|   `-- semantic_content / semantic_content_clear_eol
|       `-- output | input | prompt        tags applied to new cells
|
|-- cursor.page_pin: *PageList.Pin         tracked location in owned pages
|   |-- page_row: *Row; borrowed           cached resident row pointer
|   `-- page_cell: *Cell; borrowed         cached resident cell pointer
|
|-- charset: CharsetState                  per-screen character mapping
|   |-- charsets: CharsetArray             g0 / g1 / g2 / g3 slots
|   |-- gl / gr: Slots                     bank selectors
|   `-- single_shift: ?Slots               one-character override
|
|-- protected_mode: ansi.ProtectedMode     remembers latest protection family
|   `-- off | iso | dec                    turning pen off retains family
|-- semantic_prompt: SemanticPrompt        prompt history and click policy
|   `-- seen / click                       skip searches before any prompt
|
`-- dirty: Dirty                          screen-level renderer invalidation
    |-- selection / hyperlink_hover        not ordinary cell dirtiness
    `-- -> outside renderer: updateFrame() row/page dirtiness also contributes

PageList tracks the cursor pin; row/cell pointers must be refreshed after storage moves.
The cursor owns only its optional hyperlink allocation, not the referenced page.
Source: src/terminal/Screen.zig
src/terminal/Terminal.zig
```

```
[[F] Screen cursor, charset and mutat]
```

```
[G] Saved cursor and cursor relocation
|
|-- saved_cursor: ?SavedCursor             owned value, separate per screen
|   |-- x / y / style                      saved coordinates and pen
|   `-- protected / pending_wrap / origin / charset
|
|-- Terminal.saveCursor() -> void
|   `-- Copy current values                no page pin or hyperlink snapshot
|-- Terminal.restoreCursor() -> void
|   |-- Read saved values or defaults      unsaved position becomes top-left
|   |-- Restore style -> manualStyleUpdate()
|   |   `-- On allocation failure          fall back to unstyled pen
|   |-- Restore charset, origin, wrap and protection
|   `-- cursorAbsolute(clamped x, y)       clamp to current grid
|
|-- Screen.cursorAbsolute(x, y) -> void
|   |-- Derive destination pin             move from current tracked location
|   |-- cursorChangePin()                  migrate page-local style/link references
|   `-- Refresh page_row / page_cell       resolve destination row and cell
|
`-- Screen.cursorReload() -> void
    |-- Derive coordinates from tracked pin
    |-- Outside active area?               move through cursorChangePin() to top-left
    `-- Refresh cached row/cell pointers   never trust old pointers after moves

SavedCursor is values, not a second tracked cursor or a page reference.
Cursor migration preserves page-local reference validity; PageList retains backing ownership.
Source: src/terminal/Screen.zig
src/terminal/Terminal.zig
```

```
[[G] Saved cursor and cursor relocati]
```
