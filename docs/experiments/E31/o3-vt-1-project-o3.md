# Ghostty · step 4 canvas · VT parsing and screen mutation · sample 1

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 4 · Project all six candidates · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/1a8cff57-817b-42bb-8c54-d76cd613379f.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v2).

## VT parsing and screen mutation · sample 1

```
VT Parsing and Screen Mutation
|
|-- Termio                                 owns stream and emulator
|   |-- terminal_stream: Stream(StreamHandler) -> [A]
|   |-- processOutput(bytes) -> [B]         serialized byte ingestion
|   `-- terminal: Terminal
|       |-- modes / flags / colors -> [C]  terminal wide state
|       |-- scrolling_region / geometry    shared across screens
|       `-- screens: ScreenSet             owns initialized screens
|           |-- all[primary / alternate]    independent page storage
|           `-- active: *Screen -> [D]     borrowed current screen
|
`-- Terminal operations                    mutate active screen
    |-- scrollViewport() <- surface: input actions
    |-- print / printSlice -> [E]          write and delayed wrap
    |-- cursor / modes / editing -> [F]    dispatch command effects
    `-- switchScreenMode -> [G]            select and transfer state

Termio owns the emulator; StreamHandler borrows it. This projection excludes
worker, renderer and storage internals.
Source: src/termio/Termio.zig
src/termio/stream_handler.zig
src/terminal/Terminal.zig
src/terminal/Screen.zig
```

```
[VT Parsing and Screen Mutation]
```

```
[A] Stream(StreamHandler) retained parsing state
|
|-- parser: Parser                         owns escape state
|   |-- state: State                       current automaton position
|   |   |-- ground / escape / csi_*        text and control headers
|   |   `-- osc_string / dcs_* / sos_pm_apc_string
|   |-- intermediates[4] / intermediates_idx
|   |-- params[24] / params_idx / params_sep
|   |   `-- param_acc / param_acc_idx      unfinished numeric argument
|   `-- osc_parser: osc.Parser             owns unfinished string state
|
|-- utf8decoder: UTF8Decoder                owns partial codepoint
|   |-- state / accumulator                separate decoding automaton
|   `-- Stream.ground()                    both automata must finish
|       `-- parser.state == .ground and utf8decoder.state == 0
|
|-- handler: StreamHandler                 owned by stream
|   |-- terminal: *Terminal                borrowed sibling emulator
|   |-- apc / dcs                          owned protocol accumulators
|   |-- kitty_clipboard_grants / kitty_clipboard_write?
|   |   `-- session permissions / transaction state
|   |-- tmux_viewer?                       owned when compiled in
|   |-- termio_messaged / seen_title        notification bookkeeping
|   `-- termio_mailbox / surface_mailbox / renderer endpoints
|       |-- borrowed -> io: mailbox; services: App.mailbox
|       `-- borrowed -> renderer: updateFrame()
|
`-- continuation: ?Tracker                 disabled in Termio init
    `-- parser + decoder + handler         retain state without replay

Stream owns and deinitializes its parser and handler. Chunk boundaries do not
reset any of these state machines; a fresh handler is not interchangeable with a
live one.
Source: src/terminal/stream.zig
src/terminal/Parser.zig
src/terminal/UTF8Decoder.zig
src/termio/stream_handler.zig
src/termio/Termio.zig
```

```
[[A] Stream(StreamHandler) retained p]
```

```
[B] processOutput(bytes) to synchronous dispatch
|
|-- processOutput(buf) -> void              enter mutation boundary
|   |-- lock(renderer_state.mutex)         borrowed shared lock
|   |   `-- -> surface: renderer_state.mutex
|   `-- processOutputLocked(buf)           unlock on return
|
|-- queueRender() / reset_cursor_blink      request external redraw
|   `-- -> surface: renderer_thread        blink reset throttled
|
|-- nextSlice(buf)                         normal batched path
|   |-- Resume utf8decoder                 finish partial codepoint first
|   |-- consumeUntilGround()               finish partial control sequence
|   |-- Decode printable runs              dispatch ascii or codepoints
|   |   `-- vtPrintAscii() / vt(.print_slice) -> [E]
|   `-- consumeAllEscapes() / nextNonUtf8() parse controls in order
|       |-- Parser.next(byte) -> [3]?Action
|       |   `-- Emit exit, transition, entry actions in order
|       |-- csiDispatchFinal()             equivalent direct fast path
|       `-- execute / escDispatch / csiDispatch / oscDispatch
|           `-- handler.vt(tag, value)     synchronous typed actions
|               |-- vtFallible() -> [F]   terminal mutations and effects
|               `-- vtFailed()             log failure, continue stream
|
|-- next(byte)                             inspector alternative path
|   `-- recordPtyRead() then next(byte)     repeat for every byte
|       `-- -> surface: inspector          recording outside this scope
|
`-- Notify mailbox if termio_messaged       complete this feed call
    |-- Clear flag -> io: mailbox.notify() wake reply consumer
    `-- Retain unfinished state            next feed resumes same stream
        `-- ESC [ 1 ; | 2 H                split before second parameter
            `-- Finish CSI -> setCursorPos(1, 2), not printable text

Dispatch consumes borrowed parser payloads before the next parse step. Mutation
holds the shared mutex, but blocking message writers may temporarily release and
reacquire it; a chunk is not an atomic transaction.
Source: src/termio/Termio.zig
src/terminal/stream.zig
src/terminal/Parser.zig
src/termio/stream_handler.zig
```

```
[[B] processOutput(bytes) to synchron]
```

```
[C] Terminal state and screen ownership
|
|-- screens: ScreenSet                     owned by Terminal
|   |-- all: EnumMap(Key, *Screen)         owns each allocated screen
|   |   |-- primary                       initialized eagerly
|   |   `-- alternate?                    initialized by getInit()
|   |-- active_key / active: *Screen      selector and borrowed alias
|   `-- generations[key]: usize           detect removed screen storage
|
|-- modes: ModeState                       terminal wide mode bits
|   |-- values / saved / default          one saved value per mode
|   `-- origin / wraparound / insert / enable_left_and_right_margin
|-- flags                                 auxiliary state and invalidation
|   |-- mouse_event / mouse_format        retain last selected protocol
|   `-- dirty / shell_redraws_prompt / resize_pull_scrollback
|
|-- scrolling_region: ScrollingRegion      inclusive zero based bounds
|   `-- top / bottom / left / right       shared across screen switches
|-- rows / cols / width_px / height_px     grid and pixel geometry
|
`-- colors / title / pwd / tabstops         shared supporting state
    |-- colors: Colors                    dynamic colors and palette
    |-- title / pwd: ArrayList(u8)         owns copied strings
    `-- tabstops: Tabstops                 owns column stop table
        `-- TABSTOP_INTERVAL = 8          initial and reset spacing

ScreenSet owns screens, not the active alias. Removal increments the key
generation; deinit frees every initialized screen. Modes, margins and metadata are
not stored per screen.
Source: src/terminal/Terminal.zig
src/terminal/ScreenSet.zig
src/terminal/modes.zig
```

```
[[C] Terminal state and screen owners]
```

```
[D] Screen mutation targets
|
|-- pages: PageList                        owns rows and history
|   |-- pages: List                       ordered page storage
|   |-- tracked_pins: PinSet              registered logical locations
|   `-- -> page-storage: PageList          backing and compression outside scope
|
|-- cursor: Cursor                        active write position and pen
|   |-- x / y / cursor_style              zero based active coordinates
|   |-- pending_wrap: bool                last column flag
|   |-- style / style_id                  value and page local reference
|   |-- protected                         attribute for new cells
|   |-- hyperlink_id / hyperlink_implicit_id
|   |   `-- hyperlink?: *Hyperlink        owns reusable link metadata
|   |-- semantic_content / semantic_content_clear_eol
|   `-- page_pin / page_row / page_cell   borrowed page locations
|       |-- page_pin: *PageList.Pin       tracked by owned PageList
|       `-- page_row / page_cell          cached resident pointers
|
|-- saved_cursor: ?SavedCursor             values only, no page pointers
|   |-- x / y / style / protected / pending_wrap
|   `-- origin / charset                  saved mode and charset copy
|-- charset: CharsetState                  current character mapping
|   |-- charsets.G0 / G1 / G2 / G3        slot lookup tables
|   `-- gl / gr / single_shift?           invocation and one character shift
|
`-- protected_mode / semantic_prompt / dirty
    |-- protected_mode                    last iso or dec protection kind
    |-- semantic_prompt.seen / click      prompt history and click policy
    `-- dirty.selection / hyperlink_hover screen level invalidation

Each Screen owns its PageList and cursor hyperlink; ScreenSet owns the Screen.
Tracked pins survive storage movement, but cached pointers and page-local IDs must
be refreshed. SavedCursor is not a second live cursor; ordinary cell writes also
dirty rows.
Source: src/terminal/Screen.zig
src/terminal/Terminal.zig
src/terminal/PageList.zig
```

```
[[D] Screen mutation targets]
```

```
[E] Printing through delayed wrap and scrolling
|
|-- printSliceAscii(bytes) / printSlice(cps) -> !void
|   |-- Batch compatible runs              reduce per character dispatch
|   `-- Fall back to print(cp)             insert, no wrap, single shift
|
|-- print(cp) -> !void                     scalar semantic path
|   |-- Select single_shift or gl charset  consume single shift once
|   |-- Resolve grapheme / display width   attach combining data if applicable
|   `-- Consume pending_wrap               before a new spacing character
|       |-- wraparound = false            clear flag without wrapping
|       `-- wraparound = true -> printWrap()
|           |-- Mark row.wrap             only at full screen edge
|           |-- index()                   move down or scroll below
|           `-- Move to left margin       carry semantic content forward
|               `-- Mark wrap_continuation when full edge wrapped
|
|-- Insert blanks if insert mode           shift existing cells
|-- printCell() -> writeCell()              map charset and write pen
|   |-- Apply style / protection / link / semantic content
|   |-- Write wide cell + spacer           wrap first if needed and allowed
|   `-- Mark row dirty                     page storage remains authoritative
|-- Advance cursor or set pending_wrap      delay wrap until next print
|   `-- At right limit: keep x             next spacing character decides
|
`-- index() -> !void                       shared downward movement
    |-- Clear pending_wrap                no delayed wrap after indexing
    |-- Move down outside region          clamp at screen bottom
    |-- At bottom margin, inside horizontal margins
    |   |-- top=0 and full width          grow history when retained
    |   |   `-- cursorScrollAbove()        bottom margin need not be screen edge
    |   `-- Otherwise scroll region       shift within margins in place
    |       `-- scrollUp(1) for horizontal margins
    `-- Otherwise move down               stop at region bottom

Printing mutates the active Screen under the caller's lock. Primary history growth
and region scrolling are distinct; alternate-screen indexing normally uses
in-place scrolling. Batched printing preserves the scalar mutation semantics.
Source: src/terminal/Terminal.zig
src/terminal/Screen.zig
```

```
[[E] Printing through delayed wrap an]
```

```
[F] Dispatched command services
|
|-- StreamHandler.setMode(mode, enabled) -> !void
|   |-- Ignore cursor_blinking override    if default blink configured
|   |-- Set modes.values                  then apply side effects
|   |-- origin -> setCursorPos(1, 1)       home even when value unchanged
|   |-- Disable left/right margins        restore full width bounds
|   |-- alt_screen modes -> [G]           protocol specific screen switching
|   |-- restore_mode -> restore then setMode
|   `-- linefeed / synchronized_output -> io: mailbox
|
|-- Terminal cursor operations -> void
|   |-- setCursorPos(row, col)             normalize zero to one
|   |   |-- Apply origin offsets          clamp margins or whole grid
|   |   `-- Clear pending_wrap -> Screen cursor movement
|   |       `-- Refresh pin and pointers on page changes
|   `-- cursorUp/Down/Right/Left(count)    clamp without forward scrolling
|       `-- cursorLeft / backspace        honor reverse wrap modes
|
|-- Terminal margin setters -> void
|   |-- setTopAndBottomMargin(top, bottom)
|   |   `-- Default and clamp bounds      reject top >= bottom unchanged
|   |-- setLeftAndRightMargin(left, right)
|   |   `-- Require margin mode           reject left >= right unchanged
|   `-- Store valid zero based bounds -> setCursorPos(1, 1)
|
|-- Terminal.saveCursor() / restoreCursor() -> void
|   |-- Save active Screen values         includes origin and pending_wrap
|   `-- Restore style, charset, origin, pen and clamped position
|       `-- Use defaults if absent        one saved slot per screen
|
|-- StreamHandler.vtFallible(action, value) -> !void
|   |-- CR -> carriageReturn()            clear wrap, choose left edge
|   |-- LF / VT / FF -> index()           no direct carriage return here
|   |-- ESC E -> index() then carriageReturn()
|   |-- SGR -> setAttributes()            update cursor pen and page style
|   |-- Erase / insert / delete           mutate cells or rows within bounds
|   |   `-- ECH honors iso protection     wide cell boundaries need care
|   |-- setProtectedMode(off)             clear pen, retain last protection kind
|   |-- Charset / OSC 133                 update mapping and semantic state
|   |-- RIS -> fullReset()                reset primary, remove alternate
|   |-- DECSTR -> softReset()             reset state, keep cells and position
|   `-- OSC title / pwd / colors          update Terminal metadata
|       `-- -> services: App.mailbox       external title and ui effects
|
`-- Terminal.resize(alloc, opts) -> ResizeError!void
    |-- <- io: resize()                    caller holds shared lock
    |-- Reject zero dimensions            update pixels on valid attempts
    |-- Resize primary with wrap reflow   resize existing alternate without reflow
    |-- Recover alternate failure         replace or fall back to primary
    `-- Commit dimensions and tabstops    grid change resets margins, marks dirty

These services mutate borrowed Terminal and its active Screen; the caller supplies
synchronization. Mode changes can have effects beyond storing a bit. Parser
linefeed calls index(), unlike Terminal.linefeed(), which also consults linefeed
mode.
Source: src/termio/stream_handler.zig
src/terminal/Terminal.zig
src/terminal/Screen.zig
```

```
[[F] Dispatched command services]
```

```
[G] switchScreenMode(mode, enabled)
|
|-- Prepare mode specific state            before selecting destination
|   |-- 47                                no preparation
|   |-- 1047 disable on alternate          erase alternate before leaving
|   `-- 1049 enable -> saveCursor()        even if already alternate
|
|-- switchScreen(enabled ? alternate : primary) -> !?*Screen
|   |-- Return null if already active     no underlying screen switch
|   |-- old.endHyperlink()                close outgoing link state
|   |-- screens.get() or getInit()        lazily allocate destination
|   |   `-- alternate scrollback = 0      independent cells, no retained history
|   |-- Copy old.charset into new         charset travels across switch
|   |-- Clear destination selection       -> screen: selection
|   |-- Mark redraw state                 terminal.flags.dirty.clear
|   `-- screens.switchTo(key) -> old      update selector and borrowed alias
|
|-- Apply mode specific completion         after destination selection
|   |-- 47 / 1047, if changed             copy cursor without hyperlink
|   |-- 1049 enable                       erase alternate on every enable
|   |   `-- Copy old cursor if changed    without hyperlink
|   `-- 1049 disable -> restoreCursor()   restore primary saved slot
|
`-- Preserve non-screen state              no terminal ownership transfer
    |-- modes / margins / geometry        remain terminal wide
    `-- pages / saved_cursor              remain attached to each screen

switchScreen returns a borrowed old Screen, not ownership. Mode 47 does not erase;
1047 erases on exit; 1049 clears on entry and restores the primary cursor on exit.
Copying cursor state does not alias the two screens' page storage.
Source: src/terminal/Terminal.zig
src/terminal/ScreenSet.zig
src/terminal/Screen.zig
```

```
[[G] switchScreenMode(mode, enabled)]
```
