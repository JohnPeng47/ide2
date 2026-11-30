# Ghostty · step 4 canvas · VT parsing · with description · Astra/high · sample 1

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 3 · Project A into B · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/237c099e-1742-4fae-ad03-b281c50e3a7b.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v1).

## VT parsing · with description · sample 1

```
Termio -- VT ingestion scope
|
|-- terminal_stream: Stream(StreamHandler) owns -> [A]
|   |-- parser: Parser                   retained sequence state
|   `-- handler: StreamHandler           owned callback state
|       |-- terminal: *Terminal          borrowed sibling emulator
|       |-- apc / dcs                    retained protocol handlers
|       |-- kitty_clipboard_grants / kitty_clipboard_write
|       |-- tmux_viewer?                 compiled optional protocol state
|       `-- termio_mailbox / surface_mailbox / renderer_wakeup
|           `-- -> services: App.mailbox; surface: renderer_thread
|
`-- processOutput(bytes) -> void -> [B]
    |-- renderer_state.mutex             borrowed shared mutation lock
    |   `-- -> surface: renderer_state   shared access boundary
    |-- nextSlice(bytes) | next(byte)    normal or inspector path
    `-- mailbox.notify()                wake queued reply consumer
        `-- -> original io: mailbox     outside projected ownership

Termio owns the stream, not the mutex. Handler endpoints are borrowed.
Source: src/termio/Termio.zig
src/termio/stream_handler.zig
```

```
[Termio -- VT ingestion scope]
```

```
[A] Stream(StreamHandler) retained state
|
|-- parser: Parser owns                 unfinished vt sequence
|   |-- state: State                    current automaton position
|   |   `-- ground | escape | csi_* | osc_string | dcs_* | sos_pm_apc_string
|   |-- intermediates / intermediates_idx
|   |   `-- [4]u8                       sequence prefix bytes
|   |-- params / params_idx / param_acc / param_acc_idx
|   |   |-- [24]u16                     completed and partial numbers
|   |   `-- params_sep                  semicolon or colon boundaries
|   `-- osc_parser: osc.Parser owns     partial string command
|
|-- utf8decoder: UTF8Decoder owns       unfinished unicode codepoint
|   |-- state: u8 / accumulator: u21     independent decoding machine
|   `-- ground() -> bool                both machines must finish
|       `-- parser.state == .ground and utf8decoder.state == 0
|
|-- handler: StreamHandler owns         persistent dispatch context
|   |-- terminal: *Terminal borrowed -> [C]
|   |-- apc / dcs                       incremental protocol assembly
|   |-- kitty_clipboard_grants / kitty_clipboard_write?
|   |-- tmux_viewer?                    compile gated protocol state
|   |-- termio_messaged: bool           pending reply notification
|   `-- termio_mailbox / surface_mailbox / renderer_state
|       `-- borrowed endpoints          external queue and lock access
|
|-- continuation: ?Tracker              disabled in this Termio setup
|-- init(options) -> Self               takes handler ownership once
`-- deinit() -> void                    releases parser and handler state

Chunk boundaries reset neither parser nor UTF-8 decoder. Normal persistence needs no
continuation tracker. CSI action slices borrow parser storage until the next parse step.
Source: src/terminal/stream.zig
src/terminal/Parser.zig
src/terminal/UTF8Decoder.zig
src/termio/stream_handler.zig
```

```
[[A] Stream(StreamHandler) retained s]
```

```
[B] processOutput and incremental dispatch
|
|-- processOutput(buf) -> void
|   |-- Lock(renderer_state.mutex)      serialize emulator access
|   |-- processOutputLocked(buf)
|   |   |-- queueRender()               request work before parsing
|   |   |   `-- -> surface: renderer_thread.wakeup
|   |   `-- Throttle(reset_cursor_blink) to one per 500 ms
|   `-- Choose(nextSlice(buf) | inspector byte loop)
|       `-- recordPtyRead(byte) -> next(byte)
|           `-- -> surface: inspector   recording remains external
|
|-- nextSliceCapped(bytes)               resume retained state first
|   |-- Complete(utf8decoder)           consume pending codepoint
|   |-- consumeUntilGround()            finish pending vt sequence
|   `-- Decode(printable runs)          batch ascii or unicode
|       |-- vtPrintAscii() -> Terminal.printSliceAscii()
|       `-- vt(.print_slice) -> Terminal.printSlice() -> [E]
|
|-- nextNonUtf8(byte)                    consume control sequence
|   |-- Advance(CSI fast paths)         reuse parser accumulators
|   |-- Parser.next(byte) -> [3]?Action general transition path
|   |   `-- Emit(exit, transition, entry) in that order
|   |-- csiDispatch() / escDispatch() / oscDispatch() / execute()
|   |   |-- Validate(params) -> handler.vt(action, value)
|   |   `-- CSI H/f -> cursor_pos; CSI r -> top_and_bottom_margin
|   `-- vtFallible(action, value)       mutate borrowed terminal
|       |-- cursor / margin -> [F]; mode / screen switch -> [G]
|       `-- edit / attributes / metadata -> [H]
|
|-- Finish(buf)                         retain any incomplete state
|   |-- Reset(termio_messaged) -> mailbox.notify(), if set
|   `-- Unlock(renderer_state.mutex)    deferred on return
|
`-- Trace(ESC [ 3, then 1mX)             two successive byte chunks
    |-- Retain(csi_param, param_acc = 3) after first chunk
    `-- Dispatch(SGR 31) -> set pen; then print(X) in second chunk

Dispatch is synchronous, not a queued action stream. Queue-send helpers may unlock and
reacquire the mutex under backpressure, so a whole byte chunk is not an atomic mutation.
Handler failures are logged; parsing continues.
Source: src/termio/Termio.zig
src/terminal/stream.zig
src/terminal/Parser.zig
src/termio/stream_handler.zig
src/termio/mailbox.zig
```

```
[[B] processOutput and incremental di]
```

```
Terminal -- selected emulator state and operations
|
|-- screens: ScreenSet owns -> [C]
|   |-- all: EnumMap(Key, *Screen)       owns initialized screens
|   |   `-- primary / alternate         eager and lazy storage
|   |-- active_key / active             selector and borrowed alias
|   `-- generations                     storage invalidation counters
|
|-- modes / flags / colors / tabstops / scrolling_region -> [C]
|   `-- setMode() -> [G]                dispatch includes side effects
|-- rows / cols / width_px / height_px
|   `-- title / pwd                     owned terminal metadata
|
`-- Editing / switching / scrolling / resize
    |-- print() -> [E]                  cells and delayed wrap
    |-- cursor / margins / index() -> [F]
    |-- switchScreenMode() -> [G]       alternate buffer compatibility
    `-- edits / resize() -> [H]         grid and metadata updates
        `-- <- original io: resize(); surface: input actions

Screens own their rows; Terminal owns modes and scrolling margins shared across screen
switches. Runtime callers also mutate this state under the shared lock.
Source: src/terminal/Terminal.zig
src/terminal/ScreenSet.zig
```

```
[Terminal -- selected emulator state ]
```

```
[C] Terminal state used by VT actions
|
|-- screens: ScreenSet owns             screen storage registry
|   |-- all: EnumMap(Key, *Screen) owns
|   |   |-- primary: *Screen            created during initialization
|   |   `-- alternate: ?*Screen         allocated by getInit()
|   |-- active_key: Key / active: *Screen borrowed
|   |   `-- Screen.pages / Screen.cursor -> screen spine
|   `-- generations: EnumMap(Key, usize)
|       `-- remove(alternate)           increment before destruction
|
|-- modes: ModeState owns               terminal wide protocol switches
|   |-- values / saved / default: ModePacked
|   |-- wraparound / insert / origin   printing and positioning policy
|   `-- enable_left_and_right_margin / alt_screen_* / linefeed
|-- scrolling_region: ScrollingRegion   zero based inclusive limits
|   `-- top / bottom / left / right     terminal wide scroll rectangle
|
|-- rows / cols                         nonzero cell geometry
|   |-- width_px / height_px            pixel geometry for reports
|   `-- tabstops: Tabstops owns          horizontal tab positions
|-- colors: Colors owns                 osc mutable color state
|   `-- foreground / background / cursor / palette
|
`-- flags / title / pwd                 terminal wide auxiliary state
    |-- flags: packed struct            mode derived and runtime flags
    |   `-- dirty.clear / dirty.reverse_colors / dirty.palette
    `-- title / pwd: ArrayList(u8) owns  copied metadata bytes

active aliases an entry in all; it never owns another Screen. Removing storage
invalidates generations; switching alone does not. ScreenSet.deinit destroys every
initialized Screen.
Source: src/terminal/Terminal.zig
src/terminal/ScreenSet.zig
src/terminal/modes.zig
```

```
[[C] Terminal state used by VT action]
```

```
[G] Mode dispatch and screen switching
|
|-- StreamHandler.setMode(mode, enabled) -> !void
|   |-- Check(cursor_blinking override) ignore overridden legacy request
|   |-- modes.set(mode, enabled)        install raw value first
|   `-- Apply(mode side effects)        even when value is unchanged
|       |-- origin -> setCursorPos(1, 1)
|       |-- Disable(left/right margins) -> reset horizontal bounds
|       |-- reverse_colors -> flags.dirty.reverse_colors = true
|       |-- save_cursor (1048) -> saveCursor() | restoreCursor()
|       |-- alt_screen_* -> switchScreenMode(47 | 1047 | 1049, enabled)
|       `-- linefeed -> original io: mailbox.linefeed_mode
|
|-- modes.save(mode) -> void / modes.restore(mode) -> bool
|   |-- Save(values[mode]) into saved   one value, not a stack
|   `-- restore_mode -> restore() -> setMode() to replay side effects
|
|-- Terminal.switchScreenMode(mode, enabled) -> !void
|   |-- Prepare(mode)
|   |   |-- 1047 disable on alternate -> eraseDisplay(.complete, false)
|   |   `-- 1049 enable -> saveCursor() even if already alternate
|   |-- switchScreen(enabled ? alternate : primary)
|   `-- Finish(mode)
|       |-- 47 / 1047 -> cursorCopy(old.cursor), only on actual switch
|       |-- 1049 enable -> erase alternate; copy cursor if switched
|       `-- 1049 disable -> restoreCursor() on primary
|
`-- Terminal.switchScreen(key) -> !?*Screen
    |-- Return(null) if already active  no low level switch effects
    |-- End(old hyperlink)              avoid cross screen link state
    |-- getInit(key)                    lazily allocate alternate
    |   `-- max_scrollback_bytes = 0    alternate keeps no history
    |-- Copy(old.charset -> new.charset)
    |-- Mark(flags.dirty.clear)         request full grid redraw
    `-- screens.switchTo(key) -> old    change aliases, retain ownership

Modes and scrolling margins belong to Terminal, not to either screen. Mode 47 preserves
cells; 1047 clears on exit; 1049 clears on entry. Copying cursor state must rebind page-
local references.
Source: src/termio/stream_handler.zig
src/terminal/modes.zig
src/terminal/Terminal.zig
src/terminal/ScreenSet.zig
```

```
[[G] Mode dispatch and screen switchi]
```

```
[D] Screen mutation targets
|
|-- pages: PageList owns                this screen's cells and history
|   |-- cursor.page_pin: *Pin tracked   stable registered location
|   `-- -> page-storage: PageList       backing layout outside projection
|
|-- cursor: Cursor owns                 current position and write pen
|   |-- x / y                          zero based active coordinates
|   |-- pending_wrap: bool              last column flag
|   |-- cursor_style / protected        cursor appearance and cell protection
|   |-- style / style_id               value and page local reference
|   |-- hyperlink / hyperlink_id / hyperlink_implicit_id
|   |   `-- hyperlink: ?*Hyperlink owns retained reconstruction data
|   |-- semantic_content / semantic_content_clear_eol
|   `-- page_pin / page_row / page_cell borrowed
|       `-- PageList / Row / Cell       tracked pin and cached views
|
|-- saved_cursor: ?SavedCursor          owned values, not live pointers
|   |-- x / y / pending_wrap / protected
|   `-- style / origin / charset        includes saved terminal origin mode
|-- charset: CharsetState owns          screen local mapping state
|   |-- charsets: CharsetArray          g0 / g1 / g2 / g3 mappings
|   |-- gl / gr                         invoked slots
|   `-- single_shift: ?Slots            consumed by next print
|
`-- protected_mode / semantic_prompt / dirty
    |-- protected_mode: ansi.ProtectedMode
    |   `-- off | iso | dec             most recent protection family
    |-- semantic_prompt: SemanticPrompt
    |   `-- seen / click                prompt history and click policy
    `-- dirty: Dirty                    selection and hyperlink hover flags
        `-- -> renderer: updateFrame()  consumer outside projection

Row/cell pointers are caches, not owners; Screen cursor movement refreshes them. Style
and hyperlink IDs belong to the pinned page. Screen.dirty is not the row-content dirty
flag.
Source: src/terminal/Screen.zig
src/terminal/Terminal.zig
```

```
[[D] Screen mutation targets]
```

```
[F] Cursor positioning and scrolling
|
|-- Terminal.setCursorPos(row, col) -> void
|   |-- Normalize(0 -> 1)               vt coordinates are one based
|   |-- Apply(origin)                   add top and left margins
|   |-- Clamp(to grid or margins)       compute zero based x and y
|   `-- Clear(pending_wrap) -> Screen cursor movement
|       `-- cursorAbsolute(x, y) on row change; otherwise horizontal move
|-- cursorUp/Down/Right(count) / carriageReturn() -> void
|   |-- Clear(pending_wrap); clamp count and position
|   |-- Move(without scrolling)         cursorLeft also handles reverse wrap
|   `-- carriageReturn()                clear wrap and move to left bound
|
|-- saveCursor() -> void / restoreCursor() -> void
|   |-- Save(active.cursor values, charset, modes.origin)
|   `-- Restore(saved or defaults)
|       |-- Rebind(style); restore charset, origin, wrap and protection
|       `-- cursorAbsolute(clamped x, y) preserves restored wrap flag
|
|-- setTopAndBottomMargin(top, bottom) -> void
|   |-- Normalize(defaults); reject top >= bottom
|   `-- Install(zero based bounds) -> setCursorPos(1, 1)
|-- setLeftAndRightMargin(left, right) -> void
|   |-- Require(enable_left_and_right_margin); reject left >= right
|   `-- Install(normalized bounds) -> setCursorPos(1, 1)
|
`-- Terminal.index() -> !void           lf and forward index path
    |-- Clear(pending_wrap)
    |-- Move(down one) if outside region, bounded by screen bottom
    |-- Scroll(at region bottom and inside horizontal bounds)
    |   |-- top == 0, full width, history enabled or bottom == 0
    |   |   |-- cursorScrollAbove()
    |   |   `-- Preserve(rows below bottom margin); retain allowed history
    |   |-- Horizontal margins -> scrollUp(1)
    |   `-- Otherwise -> cursorScrollRegionUp(region height minus one)
    |-- Move(down one) otherwise, bounded by region bottom
    `-- Update(semantic prompt continuation or clear-eol state)

StreamHandler.linefeed calls index directly; Terminal.linefeed additionally applies
carriage return when linefeed mode is set. Margin setters ignore invalid ranges. Saved
cursor state is distinct for each screen.
Source: src/terminal/Terminal.zig
src/terminal/Screen.zig
src/termio/stream_handler.zig
```

```
[[F] Cursor positioning and scrolling]
```

```
[E] Printing into the active Screen
|
|-- Terminal.print(cp) -> !void          general codepoint path
|   |-- Select(single_shift or gl)      consume single shift immediately
|   |-- Choose(right_limit)             margin or physical screen edge
|   `-- Determine(width and grapheme attachment)
|       `-- Append(combining data) and return when applicable
|
|-- Consume(cursor.pending_wrap)        only before a new cell print
|   |-- wraparound == false -> clear pending flag
|   `-- wraparound == true -> printWrap()
|       |-- Mark(row.wrap) only at physical right edge
|       |-- index() -> [F]              move down or scroll region
|       |-- cursorHorizontalAbsolute(scrolling_region.left)
|       `-- Restore(prompt pen); mark wrap_continuation if edge wrap
|
|-- InsertBlanks(width) if insert mode and space remains
|-- Write(cells)                        width dependent cell placement
|   |-- Wrap first for edge-wide glyph, or omit if wrap disabled
|   |-- printCell(cp, width, charset) -> writeCell()
|   |   |-- Map(charset); repair overwritten wide cell boundaries
|   |   `-- Write(pen attributes); markWritten(row)
|   `-- Move to tail; write(spacer_tail) after wide glyph
|
|-- Advance(cursor)                     preserve delayed wrap semantics
|   |-- At right_limit - 1 -> pending_wrap = true; do not advance
|   `-- Otherwise -> Screen.cursorRight(1)
|
`-- printSlice/printSliceAscii() -> !void
    `-- Batch(safe runs); fallback to print()

The last column sets a flag; it does not immediately scroll. All writes target the active
screen's PageList, never a renderer snapshot. Batch printing preserves these mutation
semantics.
Source: src/terminal/Terminal.zig
src/terminal/Screen.zig
```

```
[[E] Printing into the active Screen]
```

```
Screen -- selected storage and pen state
|
|-- pages: PageList owns -> [D]          rows and history
|   `-- -> page-storage: PageList       allocation and compression boundary
|-- cursor: Cursor -> [D]
|   |-- x / y / pending_wrap / protected / cursor_style
|   |-- style / style_id; hyperlink / hyperlink_id / hyperlink_implicit_id
|   |-- semantic_content / semantic_content_clear_eol
|   `-- page_pin / page_row / page_cell borrowed
|-- saved_cursor: ?SavedCursor -> [F]   value save and restore
|   `-- x / y / style / protected / pending_wrap / origin / charset
|
|-- charset: CharsetState -> [D]
|   `-- charsets / gl / gr / single_shift
`-- protected_mode / semantic_prompt / dirty -> [H]
    `-- protection history / prompt metadata / non-cell dirty flags

Screen owns the pen and page storage, but not Terminal modes or margins. SavedCursor
contains values rather than a second permanent tracked page cursor.
Source: src/terminal/Screen.zig
src/terminal/Terminal.zig
```

```
[Screen -- selected storage and pen s]
```

```
[H] Editing and geometry services
|
|-- setAttributes(sgr.Parser) -> !void
|   `-- Screen.setAttributes()          update pen, not existing text
|-- insertBlanks/deleteChars/insertLines/deleteLines -> void
|   |-- Shift(cells or rows) within operation-specific margins
|   `-- Repair(wide boundaries); mark affected rows dirty
|-- eraseDisplay/eraseLine/eraseChars -> void
|   |-- Clear(target cells)             preserve required background
|   `-- Apply(protection policy)        ech honors last iso family
|
|-- setProtectedMode / configureCharset / invokeCharset -> void
|   |-- off -> cursor.protected = false; retain protected_mode
|   |-- iso | dec -> set protected pen and remembered family
|   `-- Set(charset mappings or invocation) on active screen
|-- semanticPrompt / windowTitle / reportPwd / colorOperation -> !void
|   |-- Update(prompt pen and rows, title, pwd or colors)
|   `-- -> services: App.mailbox        host notifications outside projection
|
`-- Terminal.resize(alloc, opts) -> ResizeError!void
    |-- Reject(zero rows or cols) before mutation
    |-- Update(optional pixels); disable synchronized_output
    |-- Return(if cell dimensions unchanged)
    |-- Prepare(tabstops); resize primary with reflow = wraparound
    |   `-- Screen.resize() -> PageList.resize()
    |       `-- Rebind(cursor); temporarily track saved cursor for reflow
    |-- Resize(existing alternate) without reflow
    |   `-- Recover(failure) by removing/replacing alternate or using primary
    `-- Commit(tabstops, rows, cols); reset margins; mark dirty.clear

Edits act on the active screen; resize coordinates all initialized screens. Turning
protection off does not erase its remembered family. Backing storage remains owned by
Screen.pages.
Source: src/terminal/Terminal.zig
src/terminal/Screen.zig
src/termio/stream_handler.zig
```

```
[[H] Editing and geometry services]
```
