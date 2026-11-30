# Ghostty · step 4 canvas · VT parsing · with description · v2 hub · Astra/high · sample 2

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 3 · Project A into B · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/2e615227-293f-4a86-ab1a-c5bf0912bfc6.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v2).

## VT parsing · with description · sample 2

```
VT Parsing and Screen Mutation
|
|-- Termio: selected parsing members
|   |-- terminal_stream: owned Stream(StreamHandler) -> [A]
|   |   `-- parser / utf8decoder / handler          persistent input state
|   `-- processOutput(bytes) -> [D]                synchronized chunk entry
|
`-- Termio.terminal: owned sibling Terminal -> [B]
    |-- screens: owned ScreenSet
    |   |-- all[primary | alternate]: owned *Screen
    |   |   |-- pages / cursor / saved_cursor -> [C]
    |   |   `-- charset / protected_mode / semantic_prompt / dirty
    |   `-- Terminal.switchScreenMode() -> [G]     active screen transition
    |-- modes / flags / scrolling_region
    |   `-- setMode() / cursor movement / index() -> [F]
    |-- print() / printSlice() -> [E]              text to cells
    `-- colors / tabstops / geometry / title / pwd
        `-- editing / metadata / resize / reset -> [H]

Stream and Terminal are siblings owned by Termio, not nested inside one another.
Only the selected parsing and mutation scope is expanded here.
Source: src/termio/Termio.zig
src/terminal/Terminal.zig
```

```
[VT Parsing and Screen Mutation]
```

```
[A] Stream(StreamHandler): retained parsing state
|
|-- parser: owned Parser
|   |-- state: State                              unfinished vt sequence
|   |   |-- ground | escape | escape_intermediate
|   |   `-- csi_* | osc_string | dcs_* | sos_pm_apc_string
|   |-- intermediates / intermediates_idx          escape prefix bytes
|   |-- params / params_idx / param_acc            csi parameter assembly
|   |   `-- params_sep / param_acc_idx             separators and digits
|   `-- osc_parser: owned osc.Parser               accumulated osc payload
|
|-- utf8decoder: owned UTF8Decoder
|   |-- state / accumulator                       unfinished unicode input
|   `-- ground() = (parser.state == .ground && utf8decoder.state == 0)
|       `-- end_of_chunk != reset                 resume next feed
|
|-- handler: owned StreamHandler
|   |-- terminal: borrowed *Terminal -> [B]        sibling mutation target
|   |-- apc / dcs: owned protocol handlers         streamed payload state
|   |-- kitty_clipboard_grants / kitty_clipboard_write?
|   |   `-- session grants / owned pending write   clipboard protocol state
|   |-- tmux_viewer?                               conditional owned viewer
|   |-- termio_messaged: bool                      deferred queue notification
|   `-- borrowed endpoints
|       |-- termio_mailbox -> io: mailbox          outside scope
|       |-- surface_mailbox -> surface: surfaceMailbox()   outside scope
|       |-- renderer_state -> surface: renderer_state     outside scope
|       `-- renderer_mailbox / wakeup -> surface: renderer_thread
|
`-- continuation: ?Tracker = null                 disabled in this Termio
    `-- init() once / deinit() at teardown         not per chunk

Stream owns and deinitializes its parser and handler; the handler borrows Terminal.
Partial UTF-8, CSI, OSC, DCS and APC state survives a byte-buffer boundary.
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
[B] Terminal: screen registry and shared control state
|
|-- screens: owned ScreenSet
|   |-- all: EnumMap(Key, *Screen)                 owned screen allocations
|   |   |-- primary: *Screen                      eager initial screen
|   |   `-- get(.alternate): ?*Screen              lazy independent storage
|   |-- active_key / active: borrowed *Screen      selector into all
|   |-- generations: EnumMap(Key, usize)           storage identity counters
|   |   `-- remove(alternate)                      advances removed generation
|   `-- Screen: selected contents -> [C]
|
|-- modes: ModeState                              terminal wide settings
|   |-- values / saved / default: ModePacked       current saved reset bits
|   |-- origin / wraparound / insert               movement and printing rules
|   `-- enable_left_and_right_margin / alt_screen* / synchronized_output
|
|-- scrolling_region: ScrollingRegion
|   `-- top / bottom / left / right                inclusive zero based bounds
|
|-- rows / cols: CellCountInt                      nonzero grid geometry
|   `-- width_px / height_px: u32                  optional pixel geometry
|
|-- flags: packed state
|   |-- mouse_event / mouse_format                 latest protocol selection
|   |-- shell_redraws_prompt / resize_pull_scrollback
|   `-- dirty: clear / palette / reverse_colors    terminal redraw reasons
|
`-- colors / tabstops / title / pwd
    |-- colors: Colors                            palette and dynamic colors
    |-- tabstops: Tabstops                         owned column stop table
    `-- title / pwd: ArrayList(u8)                 owned reported strings

ScreenSet owns every initialized Screen; active is only an alias.
Modes and margins belong to Terminal, not separately to each Screen.
ScreenSet.deinit() deinitializes and destroys all initialized screens.
Source: src/terminal/Terminal.zig
src/terminal/ScreenSet.zig
src/terminal/modes.zig
```

```
[[B] Terminal: screen registry and sh]
```

```
[C] Screen: page-backed cursor and saved values
|
|-- pages: owned PageList                         screen rows and history
|   |-- cursor.page_pin: tracked location          borrowed into pages
|   `-- storage / pins -> page-storage: PageList   outside scope
|
|-- cursor: Cursor
|   |-- x / y: CellCountInt                        active area coordinates
|   |-- cursor_style / pending_wrap                appearance and last column
|   |-- protected: bool                           protection for new cells
|   |-- style / style_id                          value and page local id
|   |-- hyperlink_id / hyperlink_implicit_id       page id and implicit seed
|   |   `-- hyperlink?: owned *Hyperlink           retained across page changes
|   |-- semantic_content / semantic_content_clear_eol
|   |   `-- output | input | prompt               attributes for new cells
|   `-- page_pin / page_row / page_cell            borrowed storage references
|       `-- cursor movement                        keeps coordinates and views aligned
|
|-- saved_cursor: ?SavedCursor                     copied values only
|   |-- x / y / style / protected / pending_wrap
|   `-- origin / charset                          saved mode and mapping
|
|-- charset: CharsetState
|   |-- charsets: g0 / g1 / g2 / g3                designated mapping slots
|   |-- gl / gr: Slots                            invoked character banks
|   `-- single_shift: ?Slots                      one character override
|
`-- protected_mode / semantic_prompt / dirty
    |-- protected_mode: off | iso | dec           last protection family
    |-- semantic_prompt: seen / click             prompt history and interaction
    `-- dirty: selection / hyperlink_hover        screen level redraw reasons

Each Screen owns its cursor hyperlink and pages; row/cell pointers require resident storage.
SavedCursor is not a second tracked page cursor and does not own a hyperlink.
Cell writes dirty rows; Screen.dirty is not the per-cell write log.
Source: src/terminal/Screen.zig
src/terminal/Terminal.zig
```

```
[[C] Screen: page-backed cursor and s]
```

```
[D] Termio.processOutput(bytes): feed one chunk
|
|-- lock(renderer_state.mutex)                     serialize shared state access
|   |-- Borrow -> surface: renderer_state.mutex    outside scope
|   `-- processOutputLocked(bytes)
|       `-- queueRender() / throttle blink reset -> surface: renderer_thread
|
|-- Feed terminal_stream -> [A]
|   |-- nextSlice(bytes)                           normal batched path
|   |   |-- Resume utf8decoder if incomplete       finish partial codepoint
|   |   |-- consumeUntilGround()                   finish partial vt sequence
|   |   `-- Decode runs / consume escapes          preserve byte order
|   `-- recordPtyRead(byte); next(byte)            inspector path
|       `-- Record -> surface: inspector           outside scope
|
|-- Dispatch completed input synchronously
|   |-- Parser.next(byte) -> [3]?Action            scalar transition path
|   |   `-- Execute exit / transition / entry      in that order
|   |-- csiDispatchFinal()                         optimized equivalent dispatch
|   |-- execute() / escDispatch() / csiDispatch() / oscDispatch()
|   |   `-- handler.vt(action, value) -> vtFallible()
|   |       |-- print / print_slice -> [E]         mutate text and cursor
|   |       |-- movement / modes / margins -> [F]   mutate control state
|   |       |-- edit / attributes / metadata -> [H]
|   |       `-- Log failures via vtFailed()        no transactional rollback
|   |-- vtPrintAscii(bytes) -> printSliceAscii()   direct printable run hook
|   `-- dcs_* / apc_* -> handler state             feed protocol payloads
|
`-- Finish chunk without resetting stream
    |-- Test handler.termio_messaged
    |   `-- Clear flag; mailbox.notify() -> io: mailbox   outside scope
    `-- Unlock renderer_state.mutex               release shared access

Chunk boundaries do not dispatch an unfinished escape sequence or flush partial UTF-8.
Parser action slices are temporary; dispatch consumes them before further parsing.
This lock also protects readers; parsing is not the only possible Terminal mutator.
Source: src/termio/Termio.zig
src/terminal/stream.zig
src/terminal/Parser.zig
src/termio/stream_handler.zig
```

```
[[D] Termio.processOutput(bytes): fee]
```

```
[E] Terminal.print(cp): cursor, cells and deferred wrap
|
|-- Select active Screen and character mapping
|   |-- Read charset.single_shift orelse charset.gl
|   |   `-- Clear single_shift                    consumed even by combining input
|   `-- Choose right_limit                        margin or physical edge
|
|-- Resolve grapheme / width                      before ordinary cell advance
|   |-- Append combining data when applicable     may not advance cursor
|   `-- Continue for spacing character            ordinary path below
|
|-- Consume cursor.pending_wrap
|   |-- wraparound = true -> printWrap()
|   |   |-- Mark row.wrap only at physical edge
|   |   |-- index() -> [F]                         move or scroll at bottom
|   |   |-- cursorHorizontalAbsolute(left)        use left margin
|   |   `-- Carry semantic content / wrap_continuation
|   `-- wraparound = false -> clear pending_wrap  overwrite edge instead
|
|-- Write character at cursor
|   |-- insert mode -> insertBlanks(width)         shift existing cells
|   |-- printCell() -> map charset -> writeCell()
|   |   |-- Update cell attributes / row dirty     use current cursor pen
|   |   `-- Repair overwritten wide boundaries   keep cell pairs coherent
|   `-- Handle width = 2                          glyph and spacer tail
|       `-- Wrap first if needed and allowed      avoid split wide glyph
|
`-- Advance or defer movement
    |-- x == right_limit - 1 -> pending_wrap = true
    |   `-- Keep x at last cell                    no immediate line advance
    `-- Otherwise -> Screen.cursorRight(1)         update pin and cell pointer

printSlice()/printSliceAscii() batch eligible runs; exceptional modes use scalar print.
Printing uses GL or single_shift here; stored GR is not a completed GR print implementation.
Source: src/terminal/Terminal.zig
src/terminal/Screen.zig
```

```
[[E] Terminal.print(cp): cursor, cell]
```

```
[F] Control actions: modes, coordinates and scrolling
|
|-- StreamHandler.setMode(mode, enabled) -> !void
|   |-- Set accepted Terminal.modes bit           then apply side effects
|   |   `-- Ignore legacy blink override when a default is configured
|   |-- origin -> setCursorPos(1, 1)               even if bit unchanged
|   |-- Disable left/right margins -> full width
|   |-- alt_screen* / save_cursor -> [G]           switch or save and restore
|   `-- restore_mode -> modes.restore(); setMode() reapply required side effects
|
|-- Terminal.setCursorPos(row, col) -> void
|   |-- Normalize zero to one; subtract one        vt to internal coordinates
|   |-- Apply origin offsets and clamp            margins or screen bounds
|   `-- Clear pending_wrap; move Screen cursor     update page references
|-- Terminal.cursorUp/Down/Right()/cursorLeft()/backspace() -> void
|   |-- Clamp ordinary movement; clear pending_wrap
|   `-- Apply reverse wrap rules for cursorLeft()/backspace()
|
|-- Terminal.setTopAndBottomMargin(top, bottom) -> void
|   |-- Default and clamp inputs; ignore top >= bottom
|   `-- Store zero based bounds; setCursorPos(1, 1)
|-- Terminal.setLeftAndRightMargin(left, right) -> void
|   |-- Require enable_left_and_right_margin; ignore invalid interval
|   `-- Store bounds; setCursorPos(1, 1)           origin sensitive home
|
`-- Terminal.index() -> !void                      newline or scroll step
    |-- Clear pending_wrap                        before movement
    |-- Move down when not at scroll bottom       clamp to applicable bounds
    |-- At bottom and within horizontal margins -> scroll
    |   |-- Top = 0 and full width, history retained -> cursorScrollAbove()
    |   |   `-- Preserve rows below bottom margin  history need not be full height
    |   `-- Otherwise -> region scroll            shift only selected region
    |-- Update semantic continuation state        after row movement
    `-- Dispatch related controls
        |-- LF/VT/FF -> StreamHandler.linefeed() -> index()
        |-- CR -> carriageReturn()                clear wrap and move left
        |-- NEL -> index(); carriageReturn()       explicit next line
        `-- reverseIndex()/scrollUp()/scrollDown() scroll by region rules

The Termio handler's LF path calls index(), not Terminal.linefeed() and its mode-dependent CR.
A margin change does not create a separate screen or transfer page ownership.
Source: src/termio/stream_handler.zig
src/terminal/Terminal.zig
```

```
[[F] Control actions: modes, coordina]
```

```
[G] Terminal.switchScreenMode(mode, enabled)
|
|-- Apply pre-switch mode rule
|   |-- 47 -> leave existing cells intact
|   |-- 1047 disable while alternate -> eraseDisplay(.complete, false)
|   `-- 1049 enable -> saveCursor()                even if already alternate
|
|-- switchScreen(enabled ? alternate : primary) -> !?*Screen
|   |-- Return null if target already active       skip basic switch work
|   |-- End hyperlink on old Screen
|   |-- Get target or ScreenSet.getInit()           lazily allocate alternate
|   |   `-- Use current geometry                   alternate retains no history
|   |-- Copy old.charset into new.charset
|   |-- Clear destination -> screen: selection     outside scope
|   |-- Set Terminal.flags.dirty.clear             redraw selected grid
|   `-- ScreenSet.switchTo(key); return old         borrowed previous screen
|
|-- Apply post-switch mode rule
|   |-- 47 / 1047 -> cursorCopy(old.cursor)         only if screen changed
|   |   `-- Exclude hyperlink                      recreate destination page ids
|   |-- 1049 enable -> erase alternate; copy old cursor if changed
|   `-- 1049 disable -> restoreCursor()             primary saved state
|
`-- saveCursor() / restoreCursor() -> void         shared helpers for 1048 too
    |-- saveCursor() -> active.saved_cursor        copy values, not pointers
    `-- restoreCursor()
        |-- Use active saved values or defaults    saves are per screen
        |-- Restore style; manualStyleUpdate()     rebuild page local style id
        |-- Restore charset / origin / protected / pending_wrap
        `-- cursorAbsolute(clamped x, y)           rebind current page views

Switching changes aliases; it does not move primary page storage into alternate.
Modes 47, 1047 and 1049 differ in cursor copying and when alternate cells are cleared.
Source: src/terminal/Terminal.zig
src/terminal/ScreenSet.zig
src/terminal/Screen.zig
```

```
[[G] Terminal.switchScreenMode(mode, ]
```

```
[H] Terminal mutation helpers: edits and metadata
|
|-- Editing helpers -> active Screen.pages
|   |-- insertLines()/deleteLines()/insertBlanks()/deleteChars() -> void
|   |   `-- Shift rows or cells                    operation specific margin rules
|   |-- eraseLine()/eraseDisplay()/eraseChars() -> void
|   |   `-- Clear cells and dirty rows             relevant protection rules
|   `-- horizontalTab()/tabSet()/tabClear() -> void
|       `-- Move to stops or alter tabstops        column based tab control
|
|-- Cursor pen helpers -> active Screen
|   |-- setAttributes(sgr.Parser) -> !void          update style and page id
|   |-- setProtectedMode(mode) -> void             update pen and protection family
|   |-- configureCharset()/invokeCharset() -> void
|   |   `-- Update charset slots / banks / single_shift
|   `-- semanticPrompt(cmd) -> !void               update pen and prompt markers
|
|-- StreamHandler.windowTitle()/reportPwd()/colorOperation() -> !void
|   |-- Validate and store title / pwd / colors    terminal owned metadata
|   `-- Notify -> surface: surfaceMailbox()        outside scope
|
|-- resize(alloc, opts) -> ResizeError!void
|   |-- Validate nonzero grid; update pixels       end synchronized output
|   |-- Resize primary with wrap-dependent reflow; alternate without reflow
|   |-- Recover failed alternate resize            replace or fall back to primary
|   `-- Commit rows/cols and new tabstops; reset margins on grid change
|       `-- Entry <- io: resize()                  outside scope caller
|
`-- fullReset()/softReset() -> void
    |-- fullReset() -> primary; remove alternate; reset screen and control state
    `-- softReset() -> reset modes, margins, pen and saved cursor; retain cells

Turning protection off clears the pen bit, not the remembered family; reset can clear both.
Resize may invalidate alternate-screen storage; ScreenSet generations distinguish replacement.
Source: src/terminal/Terminal.zig
src/terminal/Screen.zig
src/termio/stream_handler.zig
```

```
[[H] Terminal mutation helpers: edits]
```
