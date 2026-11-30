# Ghostty · step 4 canvas · VT parsing · no description · Astra/high · sample 2

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 3 · Project A into B · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/ce867cbb-7c95-445b-8230-50acc49ea334.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v1).

## VT parsing · no description · sample 2

```
Termio: VT parsing scope
|
|-- terminal_stream: StreamHandler.Stream, owns -> [A]
|   |-- parser / utf8decoder -> [C]                 byte interpretation
|   `-- handler: StreamHandler                    protocol state and dispatch
|
`-- processOutput(bytes) -> void -> [B]
    |-- renderer_state.mutex: borrowed            synchronized terminal access
    |-- nextSlice(bytes)                          normal parsing path
    |-- recordPtyRead(); next(byte)               inspector parsing path
    `-- mailbox.notify()                          deferred reply notification

Termio owns the stream; its handler borrows the terminal and shared endpoints.
Only the selected parsing and output-processing scope is shown.
Source: src/termio/Termio.zig
src/termio/stream_handler.zig
```

```
[Termio: VT parsing scope]
```

```
Terminal: screen mutation scope
|
|-- screens: ScreenSet, owns -> [D]
|   |-- all: EnumMap(Key, *Screen)                 owns initialized screens
|   |-- active_key / active: borrowed alias       current mutation destination
|   |-- generations                               removed storage detection
|   `-- deinit()                                  releases each screen
|
|-- modes / flags / colors -> [D]                 terminal-wide state
|-- tabstops / scrolling_region                   movement and editing bounds
|-- rows / cols / width_px / height_px            cell and pixel geometry
|-- title / pwd                                  owned string buffers
|
`-- Editing / switching / scrolling / resize -> [F]
    |-- print(cp) / printSlice(cps) -> [E]         text mutation path
    `-- callers -> io: StreamHandler; outside: Surface input, Termio.resize()

ScreenSet owns screens; active is an alias, not another owner.
This spine omits Terminal fields outside the selected scope.
Source: src/terminal/Terminal.zig
src/terminal/ScreenSet.zig
```

```
[Terminal: screen mutation scope]
```

```
Screen: page-backed mutation scope
|
|-- pages: PageList, owns -> [G]                   rows and history
|-- cursor: Cursor                               live page-backed pen
|   `-- cursorAbsolute() / cursorReload() -> [H]   maintained storage references
|
|-- saved_cursor: ?SavedCursor -> [H]              saved values only
|-- charset: CharsetState                        designation and shift state
`-- protected_mode / semantic_prompt / dirty     screen-local mutation metadata

Each Screen owns its pages and optional cursor hyperlink.
Cursor pins reference that Screen's storage; saved_cursor is not another live cursor.
Source: src/terminal/Screen.zig
```

```
[Screen: page-backed mutation scope]
```

```
[A] terminal.Stream(StreamHandler)
|
|-- parser: Parser, owns                          retained vt syntax state
|   |-- state: State                             ground, escape and string states
|   |-- intermediates / params / params_sep      bounded sequence arguments
|   |   `-- param_acc / indices                   unfinished numeric argument
|   `-- osc_parser: osc.Parser, owns             osc command accumulation
|
|-- utf8decoder: UTF8Decoder                      unfinished codepoint state
|-- continuation: ?Tracker = null                 disabled for this instance
|
|-- handler: StreamHandler, owns                  typed action implementation
|   |-- terminal: *Terminal, borrowed             sibling emulator state
|   |-- apc / dcs: Handler, owns                  stateful protocol payloads
|   |-- kitty_clipboard_grants / write?           grants and pending transaction
|   |-- tmux_viewer?                              owned when compiled and created
|   |-- termio_messaged / seen_title              deferred notification bookkeeping
|   `-- endpoints: borrowed                      external delivery boundaries
|       |-- termio_mailbox -> outside io: mailbox
|       |-- surface_mailbox -> outside services: App.mailbox
|       `-- renderer_state / mailbox / wakeup -> outside surface: renderer_thread
|
|-- init(options) -> Self                         move handler into stream
|   |-- Parser.init()                            initialize syntax state
|   `-- allocator -> parser.osc_parser           enable allocated osc payloads
`-- deinit() -> void                              release retained parsing state
    |-- parser.deinit()                          release parser allocations
    `-- handler.deinit()                         release protocol-owned state

Stream owns its handler, parser and decoder, not the borrowed terminal or queues.
Parsing and UTF-8 state survive input-buffer boundaries.
Source: src/terminal/stream.zig
src/terminal/Parser.zig
src/termio/stream_handler.zig
src/termio/Termio.zig
```

```
[[A] terminal.Stream(StreamHandler)]
```

```
[B] Termio.processOutput(bytes)
|
|-- Lock renderer_state.mutex                     borrow shared synchronization
|   |-- lockUncancelable(global.io())             enter terminal mutation scope
|   `-- processOutputLocked(bytes)               continue with lock held
|
|-- Schedule handler.queueRender()                wake before parsing
|   `-- notify() -> outside surface: renderer_thread
|-- Rate-limit reset_cursor_blink                 at most once per interval
|   |-- Compare last_cursor_reset with now        skip within 500 milliseconds
|   `-- push(.reset_cursor_blink, .instant) -> outside surface: renderer_thread
|
|-- Parse bytes                                  choose inspection path
|   |-- inspector == null -> nextSlice(bytes)     batched stream processing
|   `-- inspector != null -> for each byte        preserve inspection ordering
|       |-- recordPtyRead(byte) -> outside surface: inspector
|       `-- terminal_stream.next(byte)            mutate after recording byte
|
|-- Notify queued IO messages                    finish deferred notification
|   `-- termio_messaged == true                    replies or control messages
|       |-- Clear termio_messaged                 reset batch indicator
|       `-- mailbox.notify() -> outside io: mailbox
`-- Unlock renderer_state.mutex                  deferred scope cleanup

Terminal mutation is synchronized, but the entire byte batch is not atomic.
Blocking handler mailbox sends can temporarily unlock and then reacquire the mutex.
Source: src/termio/Termio.zig
src/termio/stream_handler.zig
src/termio/mailbox.zig
```

```
[[B] Termio.processOutput(bytes)]
```

```
[C] Stream.nextSlice(bytes): bytes to VT actions
|
|-- Resume unfinished input                      retain state across calls
|   |-- Complete utf8decoder.state               finish partial codepoint
|   `-- consumeUntilGround()                     finish pending control sequence
|
|-- Decode ground-state runs                     batch ordinary text
|   |-- utf8DecodeUntilControlSeq()              decode bounded chunks
|   |-- printRuns(u8 | u32)                      separate controls from text
|   |   |-- vtPrintAscii(bytes)                  avoid widening ascii runs
|   |   `-- vt(.print_slice, cps)                deliver decoded codepoints
|   `-- nextUtf8(byte)                           retain partial trailing sequence
|
|-- Consume escape/control sequences             interpret vt syntax
|   |-- consumeAllEscapes() / nextNonUtf8()       resume until ground or exhausted
|   |-- Parser.next(byte) -> Action[]            general state-machine path
|   |   |-- execute / esc_dispatch / csi_dispatch
|   |   `-- osc_dispatch / dcs_* / apc_*
|   `-- csiDispatch() / escDispatch() / oscDispatch()
|       |-- Validate parameters and defaults     construct typed stream actions
|       `-- handler.vt(action, value)             synchronous action delivery
|
`-- Dispatch StreamHandler.vtFallible()           mutate or forward action
    |-- print / print_slice -> Terminal.print*() -> [E]
    |-- editing / scrolling / modes -> Terminal methods -> [F]
    |-- save_cursor / restore_cursor -> [H]
    |-- apc_* / dcs_* -> retained handlers        accumulate protocol commands
    |-- messageWriter() -> outside io: mailbox   queue protocol replies
    `-- vtFailed(action, err)                    log fallible action failures

CSI fast paths can dispatch without Parser.next; both paths share Stream semantics.
Parser argument slices are transient and must not be retained past parser advancement.
Source: src/terminal/stream.zig
src/terminal/Parser.zig
src/termio/stream_handler.zig
```

```
[[C] Stream.nextSlice(bytes): bytes t]
```

```
[D] Terminal screens and shared emulator settings
|
|-- screens: ScreenSet, owns                      initialized screen collection
|   |-- all[primary]: *Screen, owns              eager initial screen
|   |-- all[alternate]: ?*Screen, owns           lazy alternate screen
|   |   `-- Screen -> screen: selected spine     per-screen mutation state
|   |-- active_key / active: borrowed            selector and matching alias
|   |-- generations[key]: usize                  removed storage generation
|   `-- getInit() / remove() / switchTo()         lifecycle and alias maintenance
|       |-- getInit()                            allocate only when absent
|       |-- remove()                             bump generation; destroy alternate
|       `-- switchTo()                           require initialized destination
|
|-- modes: ModeState                              terminal-wide mode bits
|   |-- values / saved / default                 current, saved and reset values
|   `-- wraparound / origin / insert             salient mutation controls
|-- flags                                        derived and auxiliary state
|   |-- dirty / shell_redraws_prompt              invalidation and resize policy
|   `-- mouse_* / focused / visible / others     summarized session flags
|
|-- colors: Colors                               dynamic terminal colors
|   |-- foreground / background / cursor        configured and overridden values
|   `-- palette: DynamicPalette                  indexed color values
|-- tabstops / scrolling_region                   movement constraints
|   |-- tabstops: Tabstops                       horizontal tab positions
|   `-- top / bottom / left / right              inclusive zero-based bounds
|
`-- rows / cols / width_px / height_px            current terminal geometry
    |-- rows / cols                              nonzero cell dimensions
    `-- title / pwd: ArrayList(u8), owns          terminal metadata buffers
        `-- getTitle() / getPwd() -> ?[:0]const u8
            `-- borrowed until reset or setter   no returned string ownership

Screen switches change aliases, not screen ownership or generation counters.
Modes, geometry and colors belong to Terminal; cursor and charset belong to Screen.
Source: src/terminal/Terminal.zig
src/terminal/ScreenSet.zig
src/terminal/modes.zig
```

```
[[D] Terminal screens and shared emul]
```

```
[E] Terminal.print(cp): mutate the active screen
|
|-- Select screens.active                        choose current mutation target
|   |-- Read cursor and charset                  borrow screen-local state
|   `-- Consume single_shift or use gl           choose designated character set
|
|-- Resolve grapheme and cell width              decide append versus new cell
|   |-- Extend eligible existing grapheme        append codepoint; adjust width
|   `-- Handle zero-width codepoint              attach to preceding text or ignore
|
|-- Consume pending_wrap                         prepare new character position
|   |-- wraparound -> printWrap()                wrap before new cell write
|   |   |-- index() -> [F]                       move down or scroll region
|   |   `-- Move to left margin                  preserve semantic continuation
|   |-- !wraparound -> clear pending_wrap        remain at current edge
|   `-- insert mode -> insertBlanks(width)       shift before writing
|
|-- printCell() -> writeCell()                    commit character and pen state
|   |-- Map designated charset                   translate printable character
|   |-- Maintain wide / spacer cells             preserve wide-cell boundaries
|   |-- page_row.markWritten()                   mark changed row
|   |-- Replace cell content                     apply style and protection
|   |   `-- semantic_content                     copy cursor content classification
|   `-- Maintain page-local references           styles, graphemes and hyperlinks
|
`-- Advance cursor or set pending_wrap           defer wrapping at right edge
    |-- cursorRight(1)                           move when space remains
    `-- pending_wrap = true                      wrap on next printable character

printSlice/printSliceAscii optimize runs and fall back when needed; they are not simple per-byte loops.
Writes target the active Screen's PageList; rendering consumes that state elsewhere.
Source: src/terminal/Terminal.zig
src/terminal/Screen.zig
```

```
[[E] Terminal.print(cp): mutate the a]
```

```
[F] Terminal mutation services
|
|-- setAttributes(parser) -> !void                change subsequent cell styling
|   `-- Screen.setAttributes()                   update cursor pen and page style
|-- eraseLine() / eraseDisplay() -> void          clear selected terminal regions
|   |-- Apply bounds and protection rules        preserve protected cells as required
|   `-- insertLines() / deleteLines() / deleteChars() -> void
|       `-- Move bounded rows or cells           maintain page-local managed data
|
|-- index() -> !void                             move down or scroll
|   |-- Clear pending_wrap                       consume vertical movement state
|   |-- Outside bottom boundary -> cursorDown()  move within permitted screen
|   |-- At region bottom -> scroll storage       retain history where applicable
|   |   |-- Top-aligned full-width region        eligible scrollback path
|   |   `-- Restricted region                    move region contents in place
|   `-- scrollUp() -> !void / scrollDown() -> void
|       `-- Preserve cursor x/y and pending_wrap while scrolling
|
|-- switchScreenMode(mode, enabled) -> !void      apply alternate-screen semantics
|   |-- Prepare mode-specific old screen         1047 exit clears; 1049 entry saves
|   |-- switchScreen(key) -> !?*Screen           return prior screen or null
|   |   |-- End old hyperlink; getInit(target)   initialize alternate lazily
|   |   |-- Copy charset; mark terminal dirty    preserve character interpretation
|   |   |-- clearSelection() -> outside screen: selection
|   |   `-- ScreenSet.switchTo(key)              update active alias
|   `-- Complete mode-specific cursor handling
|       |-- 47 / 1047                            copy cursor when screen changed
|       `-- 1049                                 clear on entry; restore on exit
|
|-- resize(alloc, opts) -> ResizeError!void       reconcile geometry and screens
|   |-- Reject zero dimensions                   leave invalid request unapplied
|   |-- Update pixels; disable synchronized_output
|   |   `-- Equal grid dimensions -> return      skip storage resizing
|   |-- Stage replacement tabstops               commit only after fallible work
|   |-- Screen.resize(primary) -> [H]            reflow follows wraparound mode
|   |-- Screen.resize(alternate)                 never reflow alternate storage
|   |   `-- Failure -> remove or replace         fall back to primary if needed
|   `-- Commit tabstops, dimensions and dirty.clear
|       `-- Reset scrolling_region               cover complete new grid
|
`-- setTitle(text) / setPwd(text) -> !void        replace owned terminal metadata
    |-- Reserve and copy bytes                   retain terminating nul
    `-- Empty input -> clearRetainingCapacity()  represent absent metadata

Terminal applies terminal-wide rules; Screen performs page-backed cursor and storage work.
Resize cannot losslessly undo a successful primary reflow when alternate resizing fails.
Source: src/terminal/Terminal.zig
src/terminal/Screen.zig
src/terminal/ScreenSet.zig
```

```
[[F] Terminal mutation services]
```

```
[G] Screen storage, cursor and mutation metadata
|
|-- pages: PageList, owns                         rows and retained history
|   |-- pages: List                              ordered page nodes
|   |-- tracked_pins: PinSet                      registered storage locations
|   |-- cols / rows / total_rows                 active and retained dimensions
|   `-- allocation / compression -> outside page-storage: PageList
|
|-- cursor: Cursor                               current position and write pen
|   |-- x / y / cursor_style                     active-area cursor state
|   |-- pending_wrap / protected                 next-print policy bits
|   |-- style / style_id                         value and page-local reference
|   |-- hyperlink_id / hyperlink_implicit_id     page reference and id seed
|   |-- hyperlink: ?*Hyperlink, owns             recreate link after page changes
|   |-- semantic_content / semantic_content_clear_eol
|   |   `-- output | input | prompt              classification for new cells
|   `-- page_pin / page_row / page_cell          references into owned pages
|       |-- page_pin: *PageList.Pin              tracked authoritative location
|       `-- page_row / page_cell                 cached resident-storage pointers
|
|-- saved_cursor: ?SavedCursor                    copied state, not page pointers
|   |-- x / y / style / protected / pending_wrap
|   `-- origin / charset                         mode and character-map snapshot
|
|-- charset: CharsetState                        designated character sets
|   |-- charsets: G0 / G1 / G2 / G3              slot-to-charset mapping
|   |-- gl / gr                                  stored invocation slots
|   `-- single_shift: ?Slots                     one-character override
|
`-- protected_mode / semantic_prompt / dirty     screen-local interpretation state
    |-- protected_mode: off | iso | dec          most recent protection family
    |   `-- cursor.protected                     actual protection for new cells
    |-- semantic_prompt.seen / click             prompt presence and click metadata
    `-- dirty.selection / dirty.hyperlink_hover  screen-level invalidation flags
        `-- row.dirty -> outside page-layout: Row; ordinary write dirtiness

Page-local style and hyperlink IDs cannot be carried unchanged to another page.
The print path uses single_shift or gl; GR mapping remains unimplemented there.
Source: src/terminal/Screen.zig
src/terminal/PageList.zig
src/terminal/Terminal.zig
```

```
[[G] Screen storage, cursor and mutat]
```

```
[H] Screen cursor maintenance and saved state
|
|-- cursorAbsolute(x, y) -> void                  move within active dimensions
|   |-- Derive target pin; update x/y            preserve tracked location identity
|   |-- cursorChangePin(pin)                     migrate page-local pen references
|   |   |-- Mark old and new positions dirty     invalidate affected text runs
|   |   |-- Same page -> replace pin value       retain page-local ids
|   |   `-- New page -> release and recreate     migrate style and hyperlink
|   `-- rowAndCell()                             refresh cached row/cell pointers
|
|-- cursorReload() -> void                        recover after storage movement
|   |-- pages.pointFromPin(.active, page_pin)    derive coordinates from tracked pin
|   |-- Outside active area -> top-left pin      migrate through cursorChangePin()
|   `-- Refresh x/y, page_row and page_cell      restore coherent cached state
|
|-- Terminal.saveCursor() -> void                 overwrite active screen's snapshot
|   `-- Copy coordinates, pen, origin, charset   no live page references saved
|-- Terminal.restoreCursor() -> void              restore active screen's snapshot
|   |-- Use saved values or initial defaults     independent state per screen
|   |-- manualStyleUpdate()                      rebuild style reference first
|   |   `-- Failure -> default style             retain other restored attributes
|   |-- Restore charset, origin and pen flags    reapply saved interpretation state
|   `-- cursorAbsolute(clamped x, clamped y)     respect current dimensions
|
`-- Screen.resize(opts) -> Allocator.Error!void   keep cursors valid through reflow
    |-- Track saved position temporarily         allow saved coordinates to reflow
    |-- Preserve pen values; detach page ids     avoid stale style/link references
    |-- pages.resize(opts)                      move rows and tracked pins
    |-- cursorReload(); rebuild pen references   bind cursor to resulting storage
    `-- Update saved coordinates; untrack pin    retain value-only saved state

PageList tracking keeps locations current; raw row/cell pointers require refreshing.
A live cursor owns no page, and the saved cursor has no persistent tracked pin.
Source: src/terminal/Screen.zig
src/terminal/Terminal.zig
```

```
[[H] Screen cursor maintenance and sa]
```
