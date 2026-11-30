# Ghostty · step 4 canvas · VT parsing · with description · v2 hub · Astra/high · sample 1

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 3 · Project A into B · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/c0db9c3e-afbc-47e7-a98a-043dc01eed56.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v2).

## VT parsing · with description · sample 1

```
VT Parsing and Screen Mutation
|
|-- terminal_stream: Stream(StreamHandler), owned by Termio -> [A]
|   |-- parser / utf8decoder                     unfinished input state
|   `-- handler: StreamHandler                   owns protocol state
|
|-- processOutput(bytes) -> void -> [B]          synchronized dispatch entry
|   `-- renderer_state.mutex: borrowed -> outside surface: renderer_state
|
`-- terminal: Terminal, owned by Termio -> [C]
    |-- modes / flags / colors / tabstops / scrolling_region
    |   `-- vt(action) -> Terminal operations -> [F]
    |-- rows / cols / width_px / height_px / title / pwd
    |-- screens: ScreenSet
    |   |-- all: EnumMap(Key, *Screen), owns initialized screens
    |   |   `-- Screen -> [D]
    |   |       |-- pages: PageList, owns rows and history
    |   |       |-- cursor / saved_cursor
    |   |       |   `-- print(cp) -> [E]          cell writes and wrapping
    |   |       `-- charset / protected_mode / semantic_prompt / dirty
    |   `-- active: *Screen, borrowed            selected mutation target
    `-- switchScreenMode(mode, enabled) -> [G]   alternate screen transitions

Termio owns the stream and Terminal as siblings; the handler borrows Terminal.
ScreenSet owns screens, and each Screen owns its own page storage.
Source: src/termio/Termio.zig
src/termio/stream_handler.zig
src/terminal/Terminal.zig
src/terminal/Screen.zig
```

```
[VT Parsing and Screen Mutation]
```

```
[A] Stream(StreamHandler): persistent decoding state
|
|-- parser: Parser, owned                       escape state machine
|   |-- state: State
|   |   |-- ground / escape / escape_intermediate
|   |   |-- csi_entry / csi_param / csi_intermediate / csi_ignore
|   |   `-- dcs_* / osc_string / sos_pm_apc_string
|   |-- intermediates / intermediates_idx       sequence prefixes
|   |-- params / params_sep / params_idx        completed numeric parameters
|   |-- param_acc / param_acc_idx               unfinished numeric parameter
|   `-- osc_parser: osc.Parser, owned           accumulated string command
|
|-- utf8decoder: UTF8Decoder, owned
|   |-- state / accumulator                    unfinished unicode scalar
|   `-- next(byte) -> {?u21, bool}              codepoint and consumption flag
|       `-- invalid input -> U+FFFD; retry byte when not consumed
|
|-- handler: StreamHandler, owned
|   |-- terminal: *Terminal, borrowed           sibling mutation target
|   |-- apc / dcs: owned handlers               protocol continuation state
|   |-- kitty_clipboard_grants / kitty_clipboard_write?
|   |   `-- owned session grants and in-flight write transaction
|   |-- tmux_viewer?: owned when enabled        optional control mode state
|   |-- termio_messaged / seen_title            dispatch bookkeeping
|   `-- borrowed delivery endpoints
|       |-- termio_mailbox -> outside io: mailbox
|       |-- surface_mailbox -> outside surface: surfaceMailbox()
|       `-- renderer_state / renderer_mailbox / renderer_wakeup
|           `-- -> outside surface: renderer_state / renderer_thread
|
`-- continuation?: Tracker = null              disabled for this instantiation
    `-- Termio.init() supplies allocator and handler, not continuation options

Chunk boundaries do not reset the parser, UTF-8 decoder or handler.
Stream.deinit() releases its parser and handler; neither owns Terminal.
Source: src/terminal/stream.zig
src/terminal/Parser.zig
src/terminal/UTF8Decoder.zig
src/termio/stream_handler.zig
src/termio/Termio.zig
```

```
[[A] Stream(StreamHandler): persisten]
```

```
[B] processOutput(bytes): ordered input dispatch
|
|-- Lock(renderer_state.mutex)                  borrowed synchronization gate
|   |-- Call processOutputLocked(bytes)
|   |-- queueRender() -> outside surface: renderer_thread
|   `-- Reset cursor blink at most every 500ms -> outside surface: renderer_thread
|
|-- Feed terminal_stream                        reuse persistent state
|   |-- Call nextSlice(bytes) on normal path
|   |   |-- Finish partial UTF-8 before bulk decoding
|   |   |-- Resume non-ground VT state before printable runs
|   |   `-- Batch ASCII / decoded codepoints; split controls from text
|   `-- Call next(byte) when inspector is active
|       `-- Record each byte first -> outside surface: inspector.recordPtyRead()
|
|-- Dispatch completed actions                  retain unfinished state
|   |-- Decode ground-state text -> print / print_slice / vtPrintAscii
|   |-- Route C0 controls -> execute(); ESC -> escape state
|   |-- Parse non-ground bytes -> Parser.next(byte)
|   |   |-- Emit exit, transition, entry actions in that order
|   |   `-- Use specialized CSI/string fast paths where equivalent
|   |-- Translate CSI / ESC / OSC -> typed Stream.Action
|   |   `-- Consume parser-backed parameter slices before next parse step
|   `-- Call StreamHandler.vt() -> vtFallible()
|       |-- print / print_slice -> Terminal printing -> [E]
|       |-- cursor / mode / margin / editing actions -> [F]
|       `-- Catch handler failures -> log; no batch rollback
|
`-- Finish processOutputLocked()
    |-- Notify outside io: mailbox if termio_messaged; clear flag
    |-- Retain partial sequence and UTF-8 state for the next call
    `-- Unlock(renderer_state.mutex) on return

Terminal mutations use the shared mutex, but a batch is not an atomic transaction.
Blocking message delivery can unlock and reacquire it before parsing continues.
Source: src/termio/Termio.zig
src/termio/stream_handler.zig
src/termio/mailbox.zig
src/terminal/stream.zig
src/terminal/Parser.zig
```

```
[[B] processOutput(bytes): ordered in]
```

```
[C] Terminal: shared emulator state and screen ownership
|
|-- screens: ScreenSet, owned
|   |-- all: EnumMap(Key, *Screen), owns entries
|   |   |-- primary: *Screen                    allocated at initialization
|   |   `-- alternate: ?*Screen                 allocated by getInit()
|   |-- active_key: primary | alternate
|   |-- active: *Screen, borrowed               alias into all
|   |-- generations: EnumMap(Key, usize)        stale storage detection
|   |   `-- remove() increments generation; getInit() preserves it
|   `-- deinit() -> Screen.deinit(); destroy each allocated Screen
|
|-- modes: ModeState                            terminal-wide settings
|   |-- values / saved / default: ModePacked
|   |-- wraparound / insert / origin            printing and positioning policy
|   `-- enable_left_and_right_margin / alt_screen_* / synchronized_output
|-- scrolling_region: ScrollingRegion
|   |-- top / bottom / left / right             inclusive zero-based bounds
|   `-- initial bounds: entire grid             not stored per screen
|
|-- rows / cols: CellCountInt                   nonzero grid dimensions
|   |-- width_px / height_px: u32               pixel geometry
|   `-- tabstops: Tabstops, owned               horizontal movement stops
|
|-- colors: Colors                             terminal-wide color state
|   |-- foreground / background / cursor: DynamicRGB
|   `-- palette: DynamicPalette                current and default colors
|-- flags: packed struct
|   |-- mouse_event / mouse_format / modify_other_keys_2
|   |-- shell_redraws_prompt / resize_pull_scrollback
|   `-- dirty: Dirty                           terminal-level invalidation
|
`-- title / pwd: ArrayList(u8), owned           reported session metadata
    |-- window_title -> setTitle()              store accepted title
    `-- report_pwd -> validate URL -> setPwd()  store accepted directory
        `-- UI delivery -> outside surface: surfaceMailbox()

Screen switching changes the active alias, not ownership of screen storage.
Modes, margins, geometry and colors belong to Terminal, not each Screen.
Source: src/terminal/Terminal.zig
src/terminal/ScreenSet.zig
src/terminal/modes.zig
src/termio/stream_handler.zig
```

```
[[C] Terminal: shared emulator state ]
```

```
[D] Screen: page-backed cursor and retained pen state
|
|-- pages: PageList, owned                      rows and screen history
|   |-- cursor.page_pin: tracked location       survives storage movement
|   `-- backing details -> outside page-storage: PageList
|
|-- cursor: Cursor
|   |-- x / y: CellCountInt                     zero-based active coordinates
|   |-- cursor_style / pending_wrap / protected
|   |   `-- pending_wrap: bool                  deferred right-edge wrap
|   |-- style: Style / style_id: Id             concrete pen and page-local id
|   |-- hyperlink_id / hyperlink_implicit_id    page id and generated ids
|   |-- hyperlink?: owned Hyperlink             recreates links across pages
|   |-- semantic_content / semantic_content_clear_eol
|   `-- page_pin / page_row / page_cell: borrowed page references
|       |-- page_pin: *PageList.Pin             registered with pages
|       `-- page_row / page_cell                cached resident pointers
|
|-- saved_cursor: ?SavedCursor                  one value slot per screen
|   |-- x / y / style / protected / pending_wrap
|   `-- origin / charset                       saved terminal mode and mapping
|-- charset: CharsetState
|   |-- charsets: G0 / G1 / G2 / G3             configured mapping slots
|   |-- gl / gr                                designated banks
|   `-- single_shift?: Slots                   next character override
|       `-- print() selects single_shift or gl; gr remapping is unimplemented
|
|-- protected_mode: off | iso | dec            last protection family
|   `-- cursor.protected: bool                 current write protection
|-- semantic_prompt: SemanticPrompt
|   |-- seen: bool                             prompt rows may exist
|   `-- click: SemanticClick                   latest prompt click policy
|
`-- dirty: Dirty                               screen-level invalidation
    |-- selection / hyperlink_hover            not cell modification flags
    `-- row dirty flags live in pages -> outside page-layout: Row

SavedCursor contains values, not another tracked cursor or page pointers.
Page changes must migrate page-local pen IDs and refresh cached row/cell pointers.
Terminal policy calls Screen movement helpers; those helpers maintain storage references.
Source: src/terminal/Screen.zig
src/terminal/Terminal.zig
```

```
[[D] Screen: page-backed cursor and r]
```

```
[E] Terminal.print(cp): write a character and defer wrapping
|
|-- Select screens.active                       current mutation target
|   |-- Read charset.single_shift or charset.gl
|   |-- Clear single_shift even for combining characters
|   `-- Derive right_limit from cursor and right margin
|
|-- Resolve grapheme attachment and character width
|   |-- Attach combining content when applicable; return without a new cell
|   `-- Consume pending_wrap for a new spacing character
|       |-- wraparound = true -> printWrap()
|       |   |-- Mark row.wrap only at the physical screen edge
|       |   |-- Call index() -> move down or scroll; clear pending_wrap
|       |   |-- Move cursor to scrolling_region.left
|       |   `-- Preserve semantic pen; mark physical wrap continuation
|       `-- wraparound = false -> clear pending_wrap without moving
|
|-- Apply insert mode -> insertBlanks(width) when space permits
|   |-- Write narrow character -> printCell() -> writeCell()
|   `-- Write wide character -> wide cell plus spacer_tail
|       `-- Wrap first if needed; reject edge-wide print without wraparound
|
|-- Commit writeCell()                          mutate resident page data
|   |-- Mark row written; repair overwritten wide-cell boundaries
|   |-- Replace content / style_id / protected / semantic_content
|   |-- Update style references, graphemes and hyperlink membership
|   `-- Refresh cursor references if page capacity changes
|
`-- Advance cursor                             retain delayed wrap state
    |-- At right_limit - 1 -> pending_wrap = true; keep x unchanged
    `-- Otherwise -> Screen.cursorRight(1)

Writing the last column does not immediately move to the next row.
ASCII and codepoint batch paths optimize these semantics; exceptional cases use scalar handling.
Source: src/terminal/Terminal.zig
src/terminal/Screen.zig
```

```
[[E] Terminal.print(cp): write a char]
```

```
[F] VT mutation services: actions and their effects
|
|-- StreamHandler.setMode(mode, enabled) -> !void
|   |-- Set Terminal.modes, then perform mode-specific effects
|   |-- origin -> setCursorPos(1, 1); reverse_colors -> dirty flag
|   |-- Disable left/right margin mode -> restore full-width margins
|   |-- alt_screen_* -> switchScreenMode() -> [G]
|   `-- restore_mode -> modes.restore() -> setMode() again for effects
|
|-- Terminal.setCursorPos(row, col) -> void
|   |-- Normalize one-based inputs; add origin-mode margin offsets; clamp
|   `-- Clear pending_wrap -> Screen cursor movement and pointer maintenance
|-- Terminal.setTopAndBottomMargin(top, bottom) -> void
|   |-- Normalize defaults; ignore top >= bottom; store zero-based bounds
|   `-- Call setCursorPos(1, 1) after accepted change
|-- Terminal.setLeftAndRightMargin(left, right) -> void
|   |-- Require enable_left_and_right_margin; ignore invalid range
|   `-- Store normalized bounds -> setCursorPos(1, 1)
|
|-- Terminal.index() -> !void                    line advance and scrolling
|   |-- Clear pending_wrap; outside region -> move down within screen
|   |-- At bottom margin and within horizontal bounds -> scroll up
|   |   |-- Top zero, full width, history enabled -> cursorScrollAbove()
|   |   `-- Otherwise -> region scroll; one-row screen has a special path
|   `-- Update semantic prompt continuation after movement
|-- StreamHandler.linefeed() -> !void            parsed LF uses index()
|   |-- nextLine() -> index() -> carriageReturn()
|   `-- Terminal.linefeed() differs: checks linefeed mode to add CR
|
|-- Terminal editing operations
|   |-- carriageReturn() -> void                clear wrap; choose left edge
|   |-- reverseIndex() -> void                  move up or scroll region down
|   |-- scrollUp(n) -> !void / scrollDown(n) -> void
|   |   `-- Preserve cursor coordinates and pending_wrap around scrolling
|   |-- insertLines(n) / deleteLines(n) -> void
|   |   `-- Confine edits to margins; reposition cursor and clear pending_wrap
|   `-- eraseDisplay() / eraseLine() / eraseChars() / insertBlanks() / deleteChars()
|       `-- Mutate active page cells; apply operation-specific protection rules
|
`-- Terminal.resize(alloc, opts) -> ResizeError!void
    |-- Reject zero dimensions; update pixels; disable synchronized output
    |-- Skip grid work for unchanged dimensions
    |-- Resize primary with wraparound-controlled reflow; alternate without reflow
    |-- Recover alternate failure by removal/replacement or fallback to primary
    `-- Commit tabstops and dimensions; reset margins; mark dirty.clear

Mode restoration must replay side effects, not merely restore a bit.
Parsed LF deliberately follows StreamHandler's index path in this checkout.
Source: src/termio/stream_handler.zig
src/terminal/Terminal.zig
src/terminal/Screen.zig
```

```
[[F] VT mutation services: actions an]
```

```
[G] switchScreenMode(mode, enabled): ordered screen transition
|
|-- Apply pre-switch mode behavior
|   |-- 47 -> leave content unchanged
|   |-- 1047 disable on alternate -> erase alternate display
|   `-- 1049 enable -> saveCursor() on current screen, even if already alternate
|
|-- Call switchScreen(enabled ? alternate : primary) -> !?*Screen
|   |-- Return null immediately if already on destination
|   |-- End hyperlink on old screen
|   |-- Get destination, or getInit() lazily with current geometry
|   |   `-- Initialize alternate without retained scrollback
|   |-- Copy charset from old screen to destination
|   |-- Clear destination selection -> outside screen: selection
|   |-- Mark terminal dirty.clear; invalidate image display if compiled in
|   |   `-- Image state -> outside screen: kitty_images
|   `-- ScreenSet.switchTo(key) -> update active_key / active; return old screen
|
|-- Apply post-switch mode behavior
|   |-- 47 / 1047 -> cursorCopy(old.cursor) only after an actual switch
|   |-- 1049 enable -> erase alternate display, even without an actual switch
|   |   `-- Copy old cursor if switched; exclude hyperlink ownership
|   `-- 1049 disable -> restoreCursor() on primary
|
`-- Restore saved cursor when requested
    |-- Read active.saved_cursor, or initial default values if absent
    |-- Reinstall style through manualStyleUpdate(); fall back to default on error
    |-- Restore charset / origin / pending_wrap / protected
    `-- Clamp saved x/y to grid -> Screen.cursorAbsolute()

Each screen has a separate saved cursor; screen switching does not swap Terminal's margins.
Cursor copying preserves destination page tracking and recreates page-local style references.
Source: src/terminal/Terminal.zig
src/terminal/ScreenSet.zig
src/terminal/Screen.zig
```

```
[[G] switchScreenMode(mode, enabled):]
```
