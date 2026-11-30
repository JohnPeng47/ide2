# Ghostty · step 4 canvas · VT parsing · with description · v2 hub · Astra/high · sample 3

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 3 · Project A into B · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/4770dcb6-1d08-482e-8942-50f7b2a13e69.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v2).

## VT parsing · with description · sample 3

```
VT Parsing and Screen Mutation
|
|-- Termio                                selected parsing scope
|   |-- terminal_stream: Stream(StreamHandler), owns -> [A]
|   |   |-- parser / utf8decoder           retained between chunks
|   |   `-- handler.terminal: *Terminal   borrowed sibling emulator
|   |-- processOutput(bytes) -> [B]       locked ingestion boundary
|   |
|   `-- terminal: Terminal, owns           selected emulator state
|       |-- modes / flags / colors / tabstops -> [C]
|       |-- rows / cols / pixels / title / pwd
|       `-- screens: ScreenSet, owns
|           |-- all[primary | alternate]: *Screen, owns
|           |-- active: *Screen, borrowed     current mutation target
|           `-- Screen -> [D]
|               |-- pages: PageList, owns     rows and history
|               |-- cursor / saved_cursor?   live pen and saved values
|               `-- charset / protected_mode / semantic_prompt / dirty
|
`-- Terminal operations                   dispatched mutation families
    |-- print(cp) -> [E]                  cell writes and deferred wrap
    |-- cursor / margins / edits / resize -> [F]
    `-- setMode() / switchScreenMode() -> [G]

Termio owns the stream and Terminal; the handler only borrows Terminal.
VT mutations share the borrowed Surface.renderer_state.mutex with other callers.
Source: src/termio/Termio.zig
src/termio/stream_handler.zig
src/terminal/Terminal.zig
```

```
[VT Parsing and Screen Mutation]
```

```
[A] Stream(StreamHandler): retained parsing state
|
|-- parser: Parser, owns                      escape machine state
|   |-- state: State                         current sequence phase
|   |   `-- ground | escape | csi_* | osc_string | dcs_* | sos_pm_apc_string
|   |-- intermediates / intermediates_idx    sequence modifiers
|   |-- params / params_idx / params_sep     completed numeric parameters
|   |   `-- param_acc / param_acc_idx        unfinished numeric parameter
|   `-- osc_parser: osc.Parser, owns         accumulated string command
|
|-- utf8decoder: UTF8Decoder, owns            unfinished codepoint state
|   `-- state / accumulator                  cross-chunk decoding
|-- Stream.ground() -> bool                   both machines complete
|   `-- parser.state == .ground and utf8decoder.state == 0
|
|-- handler: StreamHandler, owns              semantic dispatch adapter
|   |-- terminal: *Terminal, borrowed -> [C]
|   |-- apc / dcs: protocol handlers, owns   incremental protocol state
|   |-- kitty_clipboard_grants / kitty_clipboard_write?
|   |   `-- owns grants and transaction      cross-command clipboard state
|   |-- tmux_viewer?, owns                   conditional control-mode state
|   `-- termio_messaged / seen_title         notification bookkeeping
|
`-- endpoints: borrowed                      effects outside parser state
    |-- termio_mailbox -> io: mailbox         protocol reply destination
    |-- renderer_state -> surface: renderer_state
    |-- renderer_mailbox / renderer_wakeup -> surface: renderer_thread
    `-- surface_mailbox -> surface: surfaceMailbox()

Stream.deinit() releases Parser and handler state, not the borrowed Terminal.
Termio does not enable Stream's optional continuation tracker.
Source: src/terminal/stream.zig
src/terminal/Parser.zig
src/terminal/UTF8Decoder.zig
src/termio/stream_handler.zig
src/termio/Termio.zig
```

```
[[A] Stream(StreamHandler): retained ]
```

```
[B] processOutput(bytes): resume, dispatch, publish
|
|-- processOutput(bytes) -> void
|   |-- Lock renderer_state.mutex            borrowed synchronization
|   |-- queueRender()                        before parsing under lock
|   |   `-- Notify -> surface: renderer_thread; throttle cursor blink reset
|   `-- Select ingestion path
|       |-- nextSlice(bytes)                 normal batched path
|       `-- recordPtyRead(); next(byte)      inspector path per byte
|           `-- Record -> surface: inspector
|
|-- nextSliceCapped()                         resume retained state -> [A]
|   |-- Finish utf8decoder's partial codepoint before scanning new runs
|   |-- consumeUntilGround()                 finish earlier escape sequence
|   `-- Scan printable runs / controls / escapes in byte order
|       |-- printRuns() -> vtPrintAscii() | vt(.print_slice, cps)
|       |-- execute(C0) -> handler.vt(action, value)
|       `-- nextNonUtf8()                     escape-state processing
|           |-- Fast-path CSI accumulation / final dispatch
|           `-- Parser.next(byte) -> exit / transition / entry actions
|
|-- Stream dispatch -> handler.vt(action, value)
|   |-- Route print()/execute()/csiDispatch()/escDispatch()/oscDispatch()
|   |   |-- print / print_slice -> Terminal printing -> [E]
|   |   |-- cursor / erase / margins -> Terminal operations -> [F]
|   |   `-- set_mode / reset_mode -> StreamHandler.setMode() -> [G]
|   `-- vtFallible() -> catch and log action errors
|
`-- Finish current chunk
    |-- Keep partial CSI / OSC / UTF-8 / handler state for the next call
    |   `-- Resume ESC[1; + 2H -> cursor_pos(row=1, col=2)
    |-- Notify io: mailbox if termio_messaged; clear notification flag
    `-- Unlock renderer_state.mutex          deferred on return

Chunk boundaries neither reset parsing nor imply a completed command.
Fast paths dispatch directly; not every byte goes through Parser.next().
Source: src/termio/Termio.zig
src/terminal/stream.zig
src/terminal/Parser.zig
src/termio/stream_handler.zig
```

```
[[B] processOutput(bytes): resume, di]
```

```
[C] Terminal: shared settings and screen ownership
|
|-- screens: ScreenSet, owns                  screen registry
|   |-- all: EnumMap(Key, *Screen), owns      initialized allocations
|   |   |-- primary                          initialized eagerly
|   |   `-- alternate?                       getInit() allocates lazily
|   |-- active_key / active: *Screen         borrowed alias into all
|   |-- generations[key]: usize              invalidates removed storage
|   `-- Screen -> [D]                        per-screen mutable state
|
|-- modes: ModeState, owns                    terminal-wide mode bits
|   |-- values / saved / default: ModePacked
|   `-- origin / wraparound / insert / enable_left_and_right_margin
|       `-- alt_screen*                      triggers switching side effects
|
|-- geometry / scrolling_region              terminal-wide coordinates
|   |-- rows / cols: CellCountInt             nonzero cell geometry
|   |-- width_px / height_px: u32             cached pixel geometry
|   `-- scrolling_region: ScrollingRegion    zero-based inclusive bounds
|       |-- top / bottom                     vertical scrolling limits
|       `-- left / right                     horizontal scrolling limits
|
|-- colors / tabstops                         terminal-wide appearance
|   |-- colors.foreground / background / cursor: DynamicRGB
|   |-- colors.palette: DynamicPalette       indexed colors and overrides
|   `-- tabstops: Tabstops, owns              horizontal tab positions
|
`-- flags / title / pwd                      terminal-wide metadata
    |-- flags.dirty                          redraw invalidation bits
    |-- flags.mouse_event / mouse_format     order-sensitive protocol state
    |-- flags.shell_redraws_prompt / resize_pull_scrollback
    |-- flags.focused / visible / password_input / selection_scroll
    `-- title / pwd: ArrayList(u8), owns      stored protocol strings

ScreenSet.deinit() deinitializes and destroys each initialized Screen.
Mode bits and margins belong to Terminal, not to each Screen.
Source: src/terminal/Terminal.zig
src/terminal/ScreenSet.zig
src/terminal/modes.zig
```

```
[[C] Terminal: shared settings and sc]
```

```
[D] Screen: page storage, live pen and saved state
|
|-- pages: PageList, owns                     rows and history
|   |-- pages: List, owns                    ordered page storage
|   |-- cols / rows / total_rows             active size and history
|   |-- tracked_pins                         registered moving locations
|   `-- storage / compression -> page-storage: PageList
|
|-- cursor: Cursor                           live position and pen
|   |-- x / y                               zero-based active coordinates
|   |-- pending_wrap: bool                   delayed last-column wrap
|   |-- cursor_style / protected             shape and new-cell protection
|   |-- style / style_id                     value and page-local identity
|   |-- hyperlink_id / hyperlink_implicit_id  page identity and id seed
|   |   `-- hyperlink?: *Hyperlink, owns      recreates links across pages
|   |-- semantic_content / semantic_content_clear_eol
|   `-- page_pin / page_row / page_cell      borrowed page references
|       |-- page_pin: *PageList.Pin          tracked stable location
|       `-- page_row / page_cell             cached resident pointers
|
|-- saved_cursor: ?SavedCursor                saved values, no page pointers
|   |-- x / y / style / protected / pending_wrap
|   `-- origin / charset                     mode bit and charset snapshot
|
|-- charset: CharsetState                     per-screen mappings
|   |-- charsets: G0 / G1 / G2 / G3          designated character sets
|   |-- gl / gr                              selected banks
|   `-- single_shift?                        next printed codepoint only
|
`-- protected_mode / semantic_prompt / dirty
    |-- protected_mode: off | iso | dec      last protection convention
    |-- semantic_prompt.seen / click         prompt history and interaction
    `-- dirty.selection / hyperlink_hover    screen-level invalidation

Screen owns pages and the cursor hyperlink; PageList tracks the cursor pin.
Cached row/cell pointers must be refreshed after storage moves.
Terminal.cursor is separate: see terminal: cursor for default shape/blink state.
Source: src/terminal/Screen.zig
src/terminal/PageList.zig
```

```
[[D] Screen: page storage, live pen a]
```

```
[E] Terminal.print(cp): write a cell, defer wrapping
|
|-- Select screens.active.cursor / charset
|   |-- Choose single_shift orelse gl; consume single_shift
|   `-- Compute right_limit                  margin or physical screen edge
|       `-- Use screen edge if cursor is already right of the margin
|
|-- Resolve grapheme / codepoint width
|   |-- Attach combining content when applicable; return without new cell
|   `-- Continue with a spacing character    narrow or wide cell
|
|-- Consume cursor.pending_wrap
|   |-- wraparound enabled -> printWrap()
|   |   |-- Mark row.wrap only at physical screen edge
|   |   |-- index() -> [F]                   advance or scroll at bottom
|   |   `-- Move to left margin; preserve semantic pen; mark continuation
|   `-- wraparound disabled -> clear pending_wrap; overwrite edge cell
|
|-- Apply insert mode; printCell() -> writeCell()
|   |-- insertBlanks(width) when required    shift existing cell contents
|   |-- Map charset for byte-sized codepoint; GR remapping not implemented
|   |-- Write codepoint / style_id / protected / semantic_content
|   |   `-- Replace old graphemes / style refs / hyperlinks; mark row written
|   `-- Handle wide cell plus spacer_tail
|       `-- At last column, wrap first if allowed; otherwise omit wide glyph
|
`-- Advance cursor or defer movement
    |-- At right_limit - 1 -> pending_wrap = true; keep x unchanged
    `-- Otherwise -> Screen.cursorRight(1)
        `-- Keep coordinates, tracked pin and cached cell consistent

Reaching the last column sets pending_wrap even with wraparound disabled.
A later spacing print consumes it; combining marks need not trigger a wrap.
Batched printSlice/printSliceAscii optimize runs while preserving these rules.
Source: src/terminal/Terminal.zig
src/terminal/Screen.zig
```

```
[[E] Terminal.print(cp): write a cell]
```

```
[F] Terminal: positioning, scrolling and editing services
|
|-- Cursor and margin methods
|   |-- setCursorPos(row, col) -> void
|   |   |-- Treat zero as one; apply origin-mode offsets; clamp bounds
|   |   `-- Clear pending_wrap -> Screen.cursorAbsolute/Left/Right() -> [D]
|   |       `-- Refresh pin/cell; migrate page-local style/link on page change
|   |-- setTopAndBottomMargin(top, bottom) -> void
|   |   `-- Normalize; ignore top >= bottom; else store bounds and home cursor
|   |-- setLeftAndRightMargin(left, right) -> void
|   |   `-- Require margin mode; validate; store bounds -> setCursorPos(1, 1)
|   |-- carriageReturn() / cursorUp/Down/Right() -> void
|   |   `-- Clear pending_wrap; move within applicable bounds, without scrolling
|   `-- cursorLeft() / backspace() -> void    reverse-wrap mode aware
|
|-- Scrolling methods
|   |-- index() -> !void
|   |   |-- Clear pending_wrap; move down outside region without scrolling
|   |   |-- At bottom inside horizontal bounds -> scroll region up
|   |   |   |-- Top zero, full width, history enabled -> cursorScrollAbove()
|   |   |   `-- Otherwise -> in-place region scroll; one-row special case
|   |   `-- Update semantic prompt continuation / clear-eol state
|   |-- reverseIndex()/scrollDown() -> void; scrollUp() -> !void
|   |-- StreamHandler.linefeed() -> !void     calls Terminal.index()
|   `-- StreamHandler.nextLine() -> !void     calls index(); carriageReturn()
|
|-- Pen and editing methods
|   |-- saveCursor() / restoreCursor() -> void
|   |   |-- Save position/pen/wrap/origin/charset in active Screen.saved_cursor
|   |   `-- Restore saved or default values; clamp position; rebuild style id
|   |-- setAttributes(sgr.Parser) -> !void    update active cursor style
|   |-- insertBlanks/Lines() / deleteChars/Lines() -> void
|   |   `-- Shift cells/rows; respect applicable margins; dirty storage
|   `-- eraseChars/Line/Display() -> void
|       `-- Clear requested ranges; apply operation-specific protection rules
|
|-- resize(alloc, opts) -> ResizeError!void
|   |-- Reject zero dimensions; update supplied pixels; disable synchronized output
|   |-- Skip grid work if unchanged; prepare tabstops when columns change
|   |-- Resize primary with wraparound-controlled reflow; alternate without reflow
|   |   `-- On alternate failure, remove/replace it or fall back to primary
|   `-- Commit dimensions/tabstops; reset margins to full grid; mark dirty
|
`-- Supporting mutations                     secondary action families
    |-- configureCharset()/invokeCharset() -> void; update active charset state
    |-- setProtectedMode() -> void; .off clears pen, retains last convention
    |-- semanticPrompt() -> !void; update screen prompt state and cell/row tags
    |-- setTitle()/setPwd() -> !void; copy strings; handler -> surface: handleMessage()
    |-- StreamHandler.colorOperation() -> !void; change colors and dirty flags
    `-- softReset()/fullReset() -> void; reset state without/with screen clearing

All VT calls here execute under processOutput's lock; external callers must serialize.
Incoming LF uses index(), not Terminal.linefeed()'s mode-dependent CR behavior.
Source: src/terminal/Terminal.zig
src/terminal/Screen.zig
src/termio/stream_handler.zig
```

```
[[F] Terminal: positioning, scrolling]
```

```
[G] StreamHandler.setMode(): bits, effects, screen switch
|
|-- setMode(mode, enabled) -> !void
|   |-- Honor configured cursor-blink override before changing that mode
|   `-- modes.set(mode, enabled)             record terminal-wide value
|
|-- Apply mode-specific effect
|   |-- origin -> setCursorPos(1, 1)         home even if value unchanged
|   |-- Disable left/right margins -> reset horizontal bounds to full width
|   |-- reverse_colors -> flags.dirty.reverse_colors = true
|   |-- save_cursor (1048) -> saveCursor() | restoreCursor()
|   |-- alt_screen* -> switchScreenMode(47 | 1047 | 1049, enabled)
|   `-- synchronized_output / linefeed -> io: mailbox
|
|-- Prepare switchScreenMode()
|   |-- 1047 disable while alternate active -> eraseDisplay(.complete, false)
|   `-- 1049 enable -> saveCursor()          even when already alternate
|-- switchScreen(enabled ? alternate : primary) -> !?*Screen
|   |-- Return null if target already active; otherwise remember old Screen
|   |-- End old hyperlink; getInit() target if absent
|   |   `-- Initialize alternate with zero scrollback policy
|   |-- Copy charset; mark flags.dirty.clear
|   |-- new.clearSelection() -> screen: selection
|   `-- ScreenSet.switchTo(key)              update borrowed active alias -> [C]
|
|-- Complete mode-specific switch
|   |-- 47 / 1047: if changed, cursorCopy(old.cursor, hyperlink=false)
|   |-- 1049 enable: clear alternate; if changed, copy old cursor without link
|   `-- 1049 disable: restoreCursor()        from primary's saved values
|
`-- Restore modes through the same entry
    |-- save_mode -> modes.save(mode)        one saved bit per mode
    `-- restore_mode -> modes.restore(mode) -> setMode(mode, restored)
        `-- Reapply side effects, not just stored bits

Switching aliases does not transfer page ownership or reset terminal-wide margins.
Cursor copying retains destination pins and rebuilds destination page-local identities.
Source: src/termio/stream_handler.zig
src/terminal/Terminal.zig
src/terminal/ScreenSet.zig
src/terminal/Screen.zig
```

```
[[G] StreamHandler.setMode(): bits, e]
```
