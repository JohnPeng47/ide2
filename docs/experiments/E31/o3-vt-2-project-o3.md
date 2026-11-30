# Ghostty · step 4 canvas · VT parsing and screen mutation · sample 2

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 4 · Project all six candidates · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/df2334b0-23b8-4b6c-88e0-7fd24a5bc4b9.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v2).

## VT parsing and screen mutation · sample 2

```
VT Parsing and Screen Mutation
|
|-- Termio                                      selected owned state
|   |-- terminal_stream: Stream(StreamHandler) -> [A]
|   |   |-- parser / utf8decoder                 unfinished input state
|   |   `-- handler                             protocol dispatch state
|   `-- processOutput(bytes) -> [B]             synchronized feed boundary
|
|-- Termio.terminal: Terminal -> [C]            owned sibling emulator
|   |-- modes / flags / colors / tabstops
|   |-- rows / cols / width_px / height_px / title / pwd
|   |-- scrolling_region                       terminal-wide margins
|   `-- screens: ScreenSet
|       |-- all: EnumMap(Key, *Screen)          owns initialized screens
|       |-- active: *Screen                    borrowed selected alias
|       `-- Screen -> [D]
|           |-- pages: PageList                owns rows and history
|           |-- cursor / saved_cursor?         live pen and saved values
|           `-- charset / protected_mode / semantic_prompt / dirty
|
`-- Terminal mutation operations               dispatched action families
    |-- print(cp) -> [E]                       cell writes and deferred wrap
    |-- cursor / margins / index() -> [F]      positioning and region scroll
    |-- setMode() / switchScreenMode() -> [G]  mode bits and screen selection
    `-- editing / resize / metadata -> [H]     remaining state updates

Only the selected Termio, Terminal and Screen parts are expanded.
The stream owns its handler; the handler borrows the sibling Terminal.
Source: src/termio/Termio.zig
src/termio/stream_handler.zig
src/terminal/Terminal.zig
src/terminal/Screen.zig
```

```
[VT Parsing and Screen Mutation]
```

```
[A] Stream(StreamHandler): persistent input state
|
|-- parser: Parser                             owned syntax state
|   |-- state: State                           current vt grammar state
|   |   `-- ground | escape | csi_* | dcs_* | osc_string | sos_pm_apc_string
|   |-- intermediates / intermediates_idx      escape modifiers
|   |-- params / params_sep / params_idx       collected csi arguments
|   |   `-- param_acc / param_acc_idx          unfinished numeric argument
|   `-- osc_parser: osc.Parser                 owned control-string state
|
|-- utf8decoder: UTF8Decoder                    owned scalar decoder
|   |-- state / accumulator                    unfinished unicode codepoint
|   `-- ground()                               both machines must be idle
|       `-- parser.state == .ground and utf8decoder.state == 0
|
|-- handler: StreamHandler                     owned by stream
|   |-- terminal: *Terminal -> [C]             borrowed mutation target
|   |-- apc / dcs                              owned protocol handlers
|   |-- kitty_clipboard_grants / kitty_clipboard_write?
|   |-- tmux_viewer?                           owned when compiled and active
|   |-- termio_messaged / seen_title            dispatch bookkeeping
|   `-- termio_mailbox / surface_mailbox / renderer endpoints
|       |-- -> io: mailbox                     borrowed reply queue
|       `-- -> surface: surfaceMailbox() / renderer_state
|
`-- continuation: ?Tracker = null               disabled in this Termio setup
    |-- nextSlice(bytes) / next(byte)           reuse the same state fields
    |-- init()                                 called once, not per chunk
    `-- deinit()                               frees parser and handler state

A chunk boundary neither completes a sequence nor resets parsing.
Ordinary state retention does not require continuation tracking.
CSI action slices borrow parser storage until the next Parser.next().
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
[B] Termio.processOutput(bytes): feed and dispatch
|
|-- lockUncancelable(renderer_state.mutex)      acquire shared emulator lock
|   |-- -> surface: renderer_state.mutex       borrowed synchronization
|   `-- processOutputLocked(bytes)
|       |-- queueRender()                      -> renderer: updateFrame()
|       `-- reset_cursor_blink                 throttle messages to renderer
|
|-- nextSlice(bytes) -> [A]                    normal feed path
|   |-- Resume utf8decoder                     finish a split codepoint
|   |-- consumeUntilGround()                   resume an unfinished sequence
|   |-- Decode ground-state runs               ascii and unicode fast paths
|   |   `-- vtPrintAscii() / vt(.print_slice)   dispatch complete printable runs
|   `-- Consume controls and escapes           optimized paths or Parser.next()
|       |-- Emit exit / transition / entry     ordered parser actions
|       |-- csiDispatch() / escDispatch() / oscDispatch()
|       `-- handler.vt(action, value)          synchronous semantic action
|
|-- next(byte)                                 inspector path instead of slice
|   |-- -> surface: inspector.recordPtyRead()   record before each byte
|   `-- Feed the same stream                   preserve identical state lifetime
|
|-- vtFallible(action, value)                  runs inside feed calls
|   |-- print / print_slice -> [E]             write cells and advance pen
|   |-- cursor / margins / index -> [F]        update position or scroll
|   |-- set_mode / reset_mode -> [G]           apply mode side effects
|   |-- editing / attributes / metadata -> [H]
|   `-- vtFailed()                             log action errors; no rollback
|
`-- Notify and return                          retain unfinished parser state
    |-- mailbox.notify()                       if termio_messaged was set
    |   `-- -> io: mailbox                     wake queued protocol replies
    `-- unlock(renderer_state.mutex)           deferred by processOutput()

Mutations run under the shared lock, not on a parser-owned Terminal.
Mailbox helpers may temporarily unlock while blocking, then reacquire.
Parser actions are consumed synchronously, not stored in an action queue.
Source: src/termio/Termio.zig
src/termio/stream_handler.zig
src/terminal/stream.zig
src/terminal/Parser.zig
```

```
[[B] Termio.processOutput(bytes): fee]
```

```
[C] Terminal: shared policy and screen ownership
|
|-- screens: ScreenSet                         owns screen allocations
|   |-- all: EnumMap(Key, *Screen)
|   |   |-- primary: *Screen                   allocated eagerly
|   |   `-- alternate: *Screen                 absent until getInit()
|   |-- active_key / active: *Screen           selector and borrowed alias
|   |-- generations[key]: usize                stale storage detection
|   |   `-- remove(.alternate)                 increments generation, frees screen
|   `-- all[key]: Screen -> [D]                separate page and cursor state
|
|-- modes: ModeState / flags                    terminal-wide policy
|   |-- wraparound / insert / origin           print and position rules
|   |-- enable_left_and_right_margin           horizontal region gate
|   |-- flags.mouse_event / mouse_format       last-selected protocol variants
|   `-- flags.dirty / shell_redraws_prompt      redraw and resize policy
|
|-- scrolling_region: ScrollingRegion          shared across screen switches
|   |-- top / bottom / left / right            zero-based inclusive bounds
|   `-- rows / cols / width_px / height_px      cell and pixel geometry
|
`-- colors / tabstops / title / pwd             terminal-owned state
    |-- colors: Colors                         dynamic colors and palette
    |-- tabstops: Tabstops                      column stop table
    `-- title / pwd: ArrayList(u8)              copied string storage

ScreenSet.deinit() deinitializes and destroys every initialized Screen.
Screen switching selects storage; it does not move pages into Terminal.
Modes and margins are not fields of each Screen.
Source: src/terminal/Terminal.zig
src/terminal/ScreenSet.zig
```

```
[[C] Terminal: shared policy and scre]
```

```
[D] Screen: storage, live pen and saved state
|
|-- pages: PageList                            owns rows and history
|   |-- cursor.page_pin: *PageList.Pin          tracked location in these pages
|   |-- cursor.page_row / page_cell            borrowed resident storage views
|   `-- -> page-storage: PageList              allocation details outside scope
|
|-- cursor: Cursor                             live writing state
|   |-- x / y / cursor_style                   active-area position and shape
|   |-- pending_wrap: bool                     deferred last-column wrap
|   |-- style / style_id                       pen and page-local style key
|   |-- protected / semantic_content / semantic_content_clear_eol
|   |-- hyperlink: ?*Hyperlink                 owned retained link definition
|   `-- hyperlink_id / hyperlink_implicit_id   page key and implicit-id seed
|
|-- saved_cursor: ?SavedCursor                  per-screen saved values
|   |-- x / y / style / protected / pending_wrap
|   `-- origin / charset                       saved mode and character mapping
|
|-- charset: CharsetState                      per-screen mapping state
|   |-- charsets[G0..G3]                        designated character sets
|   `-- gl / gr / single_shift?                selected banks and one-shot shift
|
`-- protected_mode / semantic_prompt / dirty   screen-local metadata
    |-- protected_mode                         most recent protection family
    |   `-- cursor.protected                   whether new cells are protected
    |-- semantic_prompt.seen / click           prompt history and click policy
    `-- dirty.selection / hyperlink_hover      screen-wide redraw reasons
        `-- -> renderer: terminal_state        snapshot consumer outside scope

The cursor pin is tracked by PageList; cached row/cell pointers need refresh.
SavedCursor is a value snapshot, not another pin or a saved page allocation.
Cell writes also dirty rows; Screen.dirty is not the entire dirty mechanism.
Source: src/terminal/Screen.zig
src/terminal/Terminal.zig
```

```
[[D] Screen: storage, live pen and sa]
```

```
[G] StreamHandler.setMode(): apply policy and screen switch
|
|-- setMode(mode, enabled) -> !void             enter from dispatched mode action
|   |-- Check cursor-blinking override         may ignore this particular mode
|   `-- terminal.modes.set(mode, enabled)      write raw mode before side effects
|
|-- Apply mode-specific effects                even when value did not change
|   |-- origin -> setCursorPos(1, 1)           home under new origin policy
|   |-- Disable left/right margins             restore full horizontal bounds
|   |-- save_cursor (1048) -> [F]              save on set, restore on reset
|   |-- reverse_colors                        mark terminal dirty
|   `-- Other modes                            input flags, resize or notifications
|       `-- -> io: mailbox                     synchronized-output and linefeed mode
|
|-- switchScreenMode(47 | 1047 | 1049) -> !void
|   |-- Prepare 1047 reset                     erase alternate if currently active
|   |-- Prepare 1049 set                       save cursor, even if already alternate
|   `-- switchScreen(enabled ? alternate : primary) -> !?*Screen
|       |-- Return null if already selected    no storage switch in that case
|       |-- End old hyperlink                  stop link across screen boundary
|       |-- getInit(target)                    lazy alternate, no retained history
|       |-- Copy old.charset into target       carry character mapping across
|       |-- Mark redraw and switchTo(target)   update active_key and borrowed alias
|       `-- Return old screen                  retained owned allocation
|
`-- Finish mode-specific cursor handling       after selecting destination
    |-- 47 / 1047                              copy cursor only on actual switch
    |   `-- cursorCopy(..., .hyperlink=false)   preserve destination-owned pin
    |-- 1049 set                               erase alternate on every enable
    |   `-- Copy old cursor if switched        do not copy hyperlink
    `-- 1049 reset -> restoreCursor()          restore primary's saved values

47 never clears solely because of the switch; 1047 clears on exit.
1049 clears on entry, not exit; its saved cursor is screen-local.
The destination retains its own PageList and cursor pin.
Source: src/termio/stream_handler.zig
src/terminal/Terminal.zig
src/terminal/ScreenSet.zig
src/terminal/Screen.zig
```

```
[[G] StreamHandler.setMode(): apply p]
```

```
[E] Terminal.print(cp): write and defer wrapping
|
|-- print(cp) -> !void                         scalar semantic path
|   |-- Select active Screen                   mutate selected storage only
|   |-- Consume charset.single_shift or gl     choose mapping for this character
|   `-- Determine width and grapheme behavior  combining marks may attach and return
|
|-- Consume cursor.pending_wrap                before a new spacing character
|   |-- wraparound enabled -> printWrap()
|   |   |-- Mark row.wrap at physical edge     margins alone are not row wraps
|   |   |-- index() -> [F]                     advance row or scroll region
|   |   |-- cursorHorizontalAbsolute(left)     move to left margin
|   |   `-- Restore semantic state             mark continuation when appropriate
|   `-- wraparound disabled                    clear pending flag without wrapping
|
|-- Write mapped character                     active cursor page and cell
|   |-- insertBlanks(width)                    if insert mode and room remains
|   |-- printCell() -> writeCell()             apply pen, protection and hyperlink
|   |-- Repair wide-cell spacers               maintain two-cell representation
|   `-- markWritten()                          update row dirty and blank metadata
|
`-- Advance cursor                             defer crossing the right limit
    |-- At right_limit - 1                     set pending_wrap; keep x unchanged
    |-- Otherwise -> Screen.cursorRight(1)     advance within current row
    `-- printSliceAscii() / printSlice()       batch fast paths preserve these rules

Pending wrap records an edge write; it does not itself scroll.
The right limit is the margin edge, or the screen edge when already beyond it.
Combining characters can modify a preceding cell without consuming the wrap.
Source: src/terminal/Terminal.zig
src/terminal/Screen.zig
```

```
[[E] Terminal.print(cp): write and de]
```

```
[F] Terminal positioning and scrolling services
|
|-- setCursorPos(row, col) -> void              cup and absolute positioning
|   |-- Convert one-based requests             zero means one
|   |-- Offset and clamp in origin mode        use scrolling-region bounds
|   |-- Otherwise clamp to screen              use rows and cols
|   `-- Clear pending_wrap                     update Screen cursor and page views
|       `-- cursorAbsolute()                   migrate page-local pen keys if needed
|
|-- cursorUp/Down/Right(count) -> void           relative movement without scrolling
|   |-- Clear pending_wrap                     normalize zero count to one
|   |-- Clamp to margin or screen edge         depends on initial position
|   `-- cursorLeft(count) -> void              also handles reverse-wrap modes
|       `-- carriageReturn() -> void           clear pending wrap; choose left bound
|
|-- setTopAndBottomMargin(top, bottom) -> void
|   |-- Normalize and validate                 reject top >= bottom without changes
|   |-- Store zero-based bounds                then setCursorPos(1, 1)
|   `-- setLeftAndRightMargin(left, right) -> void
|       |-- Require enable_left_and_right_margin
|       `-- Validate, store and home           reject left >= right unchanged
|
|-- index() -> !void                           line advance with region semantics
|   |-- Clear pending_wrap                     before movement or scrolling
|   |-- Outside vertical region                move down, limited by screen bottom
|   |-- At bottom inside horizontal margins    scroll rather than move cursor
|   |   |-- Top zero, full width, history allowed -> cursorScrollAbove()
|   |   |-- Narrow horizontal region -> scrollUp(1)
|   |   `-- Other full-width region -> cursorScrollRegionUp()
|   |-- Otherwise move down                    stay within bottom margin
|   `-- StreamHandler.linefeed() -> index()    incoming LF does not add CR here
|       `-- nextLine()                         index followed by carriageReturn()
|
`-- saveCursor() / restoreCursor() -> void      active screen's saved slot
    |-- saveCursor()                           copy pen, position, wrap, origin, charset
    |-- restoreCursor()                        default values if slot is empty
    |   |-- Restore style and page-local key   fall back to default style on error
    |   `-- Restore flags and charset          clamp position to current dimensions
    `-- Screen.cursorReload() -> void          rebuild cached views from tracked pin

Incoming LF uses the handler's index path; Terminal.linefeed() is distinct.
Terminal.linefeed() can additionally perform CR according to linefeed mode.
A one-row screen is special-cased in the history/index path.
Source: src/terminal/Terminal.zig
src/terminal/Screen.zig
src/termio/stream_handler.zig
```

```
[[F] Terminal positioning and scrolli]
```

```
[H] Terminal editing, geometry and metadata services
|
|-- insertBlanks() / deleteChars() -> void       shift cells within affected row
|   |-- insertLines() / deleteLines() -> void   shift rows within scrolling region
|   `-- scrollUp() -> !void / scrollDown() -> void
|       `-- Shift region contents              preserve caller cursor and wrap state
|
|-- eraseLine() / eraseDisplay() -> void         clear selected ranges
|   |-- Respect erase/protection policy        preserve wide-cell consistency
|   `-- setProtectedMode(mode) -> void         set cursor.protected for new cells
|       `-- protected_mode                     retains last family even when off
|
|-- setAttributes(sgr.Parser) -> !void           delegate to active Screen
|   |-- Update cursor.style / style_id         affect subsequent cell writes
|   |-- configureCharset() / invokeCharset() -> void
|   |   `-- Update slots, banks or single_shift
|   `-- semanticPrompt(cmd) -> !void           update pen and prompt-row metadata
|
|-- resize(alloc, opts) -> ResizeError!void      resize emulator storage
|   |-- Validate nonzero grid                  update optional pixels; end sync output
|   |-- Skip grid work if dimensions match     retain current margins in this case
|   |-- Resize primary                         reflow follows wraparound mode
|   |-- Resize existing alternate              no reflow; replace/drop on failure
|   `-- Commit changed geometry                replace width tabstops; reset margins
|       `-- flags.dirty.clear = true           request complete redraw
|
`-- StreamHandler metadata dispatch            non-cell state updates
    |-- colorOperation() -> !void              update Terminal colors and palette
    |-- tabSet/Clear/Reset() -> void            update terminal-wide stop table
    |-- windowTitle() / reportPwd() -> !void    validate then copy terminal strings
    |   `-- -> surface: surfaceMailbox()        publish title and working-directory changes
    `-- fullReset() / softReset()              reset broader emulator policy and state

Editing changes the active screen; resize also handles an initialized inactive screen.
Rows and cells carry dirty state independently of terminal-wide redraw flags.
Geometry commits keep Screen sizes and Terminal bounds consistent.
Source: src/terminal/Terminal.zig
src/terminal/Screen.zig
src/termio/stream_handler.zig
```

```
[[H] Terminal editing, geometry and m]
```
