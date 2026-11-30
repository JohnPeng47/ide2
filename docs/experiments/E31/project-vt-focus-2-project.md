# Ghostty · step 4 canvas · VT parsing · with description · Astra/high · sample 2

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 3 · Project A into B · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/19a99ef6-2a14-4500-8ef2-51bf63517405.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v1).

## VT parsing · with description · sample 2

```
Termio: selected VT parsing scope
|
|-- terminal_stream: Stream(StreamHandler) -> [A]   owns persistent decoder
|   |-- parser / utf8decoder                        unfinished input state
|   `-- handler: StreamHandler                     owns protocol handlers
|
`-- processOutput(bytes) -> void -> [B]             serialized parsing entry
    `-- renderer_state.mutex: borrowed             shared mutation guard

Termio owns the stream; its handler borrows the sibling Terminal.
Source: src/termio/Termio.zig
src/termio/stream_handler.zig
```

```
[Termio: selected VT parsing scope]
```

```
[A] Stream(StreamHandler): persistent decoding state
|
|-- parser: Parser                              owns vt sequence state
|   |-- state: State                            ground or unfinished sequence
|   |   `-- escape / csi_* / osc_string / dcs_* / sos_pm_apc_string
|   |-- intermediates[4] / intermediates_idx     collected dispatch prefix
|   |-- params[24] / params_idx / param_acc      incremental numeric arguments
|   |   `-- params_sep                          semicolon versus colon separators
|   `-- osc_parser: osc.Parser                  owns accumulated osc data
|
|-- utf8decoder: UTF8Decoder                     owns partial codepoint state
|   |-- state / codepoint                       survives incomplete byte chunks
|   `-- ground() -> bool                        both machines must finish
|       `-- parser.state == .ground and utf8decoder.state == 0
|
|-- handler: StreamHandler                      owned by stream value
|   |-- terminal: *Terminal                     borrowed sibling emulator
|   |-- apc / dcs                               stateful protocol handlers
|   |-- kitty_clipboard_grants / kitty_clipboard_write?
|   |-- tmux_viewer?                            compiled optional protocol state
|   `-- termio_messaged                          pending queue notification
|
`-- termio_mailbox / surface_mailbox / renderer_*  borrowed delivery endpoints
    |-- -> io: mailbox                          outside projected queue scope
    |-- -> surface: surfaceMailbox()            outside main thread dispatch
    `-- -> surface: renderer_thread             outside rendering scope

Stream.deinit() releases Parser and handler state. The handler never owns Terminal.
The production Termio initializer does not enable optional continuation tracking.
Source: src/terminal/stream.zig
src/terminal/Parser.zig
src/termio/stream_handler.zig
src/termio/Termio.zig
```

```
[[A] Stream(StreamHandler): persisten]
```

```
[B] processOutput(bytes): resume, decode, dispatch
|
|-- lockUncancelable(renderer_state.mutex)       enter mutation boundary
|   `-- processOutputLocked(bytes)              reuse existing stream instance
|       |-- queueRender()                       notify before parsing begins
|       |   `-- -> surface: renderer_thread     outside asynchronous consumer
|       `-- reset_cursor_blink                  throttle to roughly 500ms
|
|-- nextSlice(bytes)                            normal batched path
|   |-- Resume utf8decoder                      finish partial codepoint first
|   |-- consumeUntilGround()                    resume unfinished vt sequence
|   |-- Decode printable runs                   batch ascii and unicode writes
|   |   `-- vtPrintAscii() | vt(.print_slice) -> [D]
|   `-- Consume controls and escapes            dispatch in input order
|       |-- Parser.next(byte) -> [3]?Action      exit, transition, entry order
|       |-- escDispatch / csiDispatch / oscDispatch
|       |   `-- handler.vt(action, value) -> [D]
|       `-- Retain unfinished state -> [A]      no reset at chunk boundary
|
|-- recordPtyRead(byte); next(byte)              inspector alternative path
|   `-- -> surface: inspector                   outside recording ownership
|
`-- Notify mailbox; unlock mutex                finish this input chunk
    |-- Clear termio_messaged; mailbox.notify()  wake queued reply consumer
    `-- Release mutex on return                 allow other state users

Dispatch is synchronous; borrowed parser arguments must not escape the callback.
Message writers may unlock while waiting on full queues, then reacquire the mutex.
A byte chunk is not a rollback transaction; handler errors are logged and parsing continues.
Source: src/termio/Termio.zig
src/termio/stream_handler.zig
src/terminal/stream.zig
src/terminal/Parser.zig
```

```
[[B] processOutput(bytes): resume, de]
```

```
Terminal: selected screen mutation scope
|
|-- screens: ScreenSet -> [C]                    owns initialized screens
|   |-- all[primary | alternate]: *Screen       primary eager, alternate lazy
|   |   `-- Screen.pages: PageList              owns rows and history
|   |-- active_key / active                     selector and borrowed alias
|   `-- generations / deinit()                  invalidate and release storage
|
|-- modes / flags / colors / tabstops -> [C]     terminal wide state
|-- scrolling_region -> [F]                     shared inclusive margins
|-- rows / cols / width_px / height_px -> [C]    terminal geometry
|-- title / pwd -> [D]                          owns reported text
|
`-- Editing / switching / scrolling / resize -> [D]
    |-- print() -> [E]                          deferred wrap and cell mutation
    |-- setCursorPos() / index() -> [F]          positioning and margin effects
    `-- switchScreenMode() -> [G]               protocol specific screen changes

Terminal owns ScreenSet. Modes and scroll margins are not stored per Screen.
Source: src/terminal/Terminal.zig
src/terminal/ScreenSet.zig
```

```
[Terminal: selected screen mutation s]
```

```
[C] Terminal: screen ownership and mutation controls
|
|-- screens: ScreenSet                          owned screen collection
|   |-- all: EnumMap(Key, *Screen)               owns allocated screen objects
|   |   |-- primary: *Screen                    initialized eagerly
|   |   `-- alternate: ?*Screen                 allocated by getInit()
|   |-- active_key / active: *Screen            borrowed alias into all
|   |-- generations[Key]: usize                 stale handle discriminator
|   `-- Screen                                  per screen mutation state
|       `-- pages / cursor / saved_cursor / charset
|
|-- modes: ModeState                            terminal wide mode bits
|   |-- values / saved / default                current, saved, reset values
|   `-- wraparound / insert / origin            printing and positioning policy
|-- scrolling_region: ScrollingRegion           inclusive zero based bounds
|   `-- top / bottom / left / right             independent of screen selector
|
|-- rows / cols: CellCountInt                    active grid dimensions
|   |-- width_px / height_px: u32               optional pixel geometry
|   `-- title / pwd: ArrayList(u8)               owns reported string storage
|
`-- colors / tabstops / flags                    secondary terminal controls
    |-- colors: Colors                          palette and default colors
    |-- tabstops: Tabstops                       owns column stop table
    `-- flags: packed struct                    dirty and protocol metadata
        `-- dirty.clear / dirty.reverse_colors  broad redraw invalidation

ScreenSet.deinit() deinitializes and destroys every initialized Screen.
Removing alternate storage increments its generation; switching aliases does not.
Source: src/terminal/Terminal.zig
src/terminal/ScreenSet.zig
src/terminal/modes.zig
```

```
[[C] Terminal: screen ownership and m]
```

```
[D] StreamHandler: actions become emulator mutations
|
|-- vt(action, value) -> void                    synchronous action boundary
|   |-- vtFallible() -> !void                    route decoded semantic actions
|   |   |-- print / print_slice -> Terminal.print() / printSlice()
|   |   |-- cursor_pos / margins -> Terminal positioning methods
|   |   `-- set_mode / reset_mode -> setMode(mode, enabled)
|   `-- vtFailed()                              log errors without stopping stream
|
|-- setMode(mode, enabled) -> !void              mode bits plus side effects
|   |-- modes.set(mode, enabled)                 store accepted raw mode value
|   |-- origin -> setCursorPos(1, 1)             home even if unchanged
|   |-- enable_left_and_right_margin = false    reset horizontal bounds
|   |-- alt_screen_* -> switchScreenMode()      apply mode specific switching
|   |-- restore_mode -> modes.restore(); setMode()
|   `-- synchronized_output -> io: mailbox      outside timeout scheduling scope
|
|-- Editing actions -> void | !void              mutate active Screen storage
|   |-- set_attributes -> Screen.setAttributes() update cursor drawing style
|   |-- insert/delete/erase -> Terminal methods  shift or clear bounded cells
|   |-- protected_mode_* -> setProtectedMode()   change protection for new cells
|   `-- semantic_prompt -> semanticPrompt()     annotate cursor and prompt rows
|
|-- Metadata actions -> !void                    retain accepted protocol data
|   |-- windowTitle() -> setTitle()              copy title under size limit
|   |-- reportPwd() -> setPwd()                  validate and decode cwd uri
|   `-- colorOperation() / tabSet() / tabClear() update colors or tabstop table
|
`-- Terminal.resize(alloc, opts) -> ResizeError!void
    |-- Reject zero dimensions; update pixels   disable synchronized output
    |-- Resize primary with wraparound reflow   resize alternate without reflow
    |-- Recover alternate failure               replace it or fall back primary
    `-- Commit geometry and tabstops             reset margins on grid change

The concrete handler is termio.StreamHandler, not stream_terminal.Handler.
Terminal mutation occurs under the caller's shared lock, except queue-wait releases.
Source: src/termio/stream_handler.zig
src/terminal/Terminal.zig
```

```
[[D] StreamHandler: actions become em]
```

```
Screen: selected storage and cursor scope
|
|-- pages: PageList -> [H]                       owns rows and history
|   `-- -> page-storage: PageList               outside allocation and compression
|-- cursor: Cursor -> [H]                       active position and drawing state
|-- saved_cursor: ?SavedCursor -> [H]            saved values, not page references
|-- charset: CharsetState -> [H]                designation and invocation state
`-- protected_mode / semantic_prompt / dirty -> [H]

Screen belongs to ScreenSet.all. Cursor references point into its own PageList.
Source: src/terminal/Screen.zig
```

```
[Screen: selected storage and cursor ]
```

```
[H] Screen: storage references and retained cursor state
|
|-- pages: PageList                             owns rows and scrollback
|   `-- cursor.page_pin: *PageList.Pin          tracked location in these pages
|       `-- page_row / page_cell                borrowed resident storage pointers
|
|-- cursor: Cursor                              current writing state
|   |-- x / y / cursor_style                    active area position and shape
|   |-- pending_wrap: bool                      delayed next character wrap
|   |-- style / style_id                        concrete style and page local id
|   |-- hyperlink_id / hyperlink_implicit_id    page reference and id seed
|   |   `-- hyperlink: ?*Hyperlink               owns recreatable link data
|   `-- protected / semantic_content / semantic_content_clear_eol
|
|-- saved_cursor: ?SavedCursor                   owns copied values only
|   |-- x / y / style / protected / pending_wrap
|   `-- origin / charset                        saved mode and mapping state
|-- charset: CharsetState                        owns designation state
|   |-- charsets.g0 / g1 / g2 / g3               designated mapping tables
|   `-- gl / gr / single_shift?                 invocation and one character shift
|
|-- protected_mode: ProtectedMode                latest protection family
|   |-- setProtectedMode(.off)                  clears cursor.protected only
|   `-- .iso | .dec                             guide protected erase semantics
|-- semantic_prompt / dirty                      screen level annotations
|   |-- semantic_prompt.seen / click            prompt history and click policy
|   `-- dirty.selection / hyperlink_hover       not the row write dirty bits
|
`-- Cursor maintenance                          preserve references and values
    |-- cursorAbsolute() / cursorReload()       update pin and cached pointers
    |   `-- cursorChangePin()                   migrate page local style/link ids
    |-- Terminal.saveCursor()                   copy values into active screen
    `-- Terminal.restoreCursor()                restore values or initial defaults
        `-- manualStyleUpdate(); cursorAbsolute()  rebind style and clamp position

SavedCursor contains no page pointers or hyperlink object. Each screen has its own save slot.
GR is retained, but printCell marks GR/non-UTF-8 handling TODO; printing selects single_shift or GL.
Source: src/terminal/Screen.zig
src/terminal/Terminal.zig
```

```
[[H] Screen: storage references and r]
```

```
[E] Terminal.print(cp): write and defer wrapping
|
|-- Select active Screen                        resolve current mutation target
|   |-- Consume single_shift or use GL          choose character mapping
|   `-- Compute right_limit                     margin or physical screen edge
|
|-- Resolve grapheme and display width          before ordinary cell insertion
|   |-- Append combining codepoint              may keep cursor and pending wrap
|   `-- Return for attached/ignored characters  avoid advancing a cell
|
|-- Consume cursor.pending_wrap                 ordinary printable character path
|   |-- wraparound = true -> printWrap()        advance only when needed
|   |   |-- Mark row.wrap at physical edge      preserve reflow boundary
|   |   |-- index() -> [F]                      move or scroll at bottom margin
|   |   `-- Move to left margin                 mark wrap continuation as needed
|   `-- wraparound = false                      clear pending flag without wrap
|
|-- Insert and write cell                       mutate active page storage
|   |-- insertBlanks(width) if insert mode      shift existing cells when applicable
|   |-- printCell() -> writeCell()              apply charset and drawing state
|   |   `-- style_id / protected / semantic_content; mark row dirty
|   `-- Handle wide character spacers          wrap first if necessary and enabled
|
`-- Advance cursor or set pending_wrap          finish current printable character
    |-- x == right_limit - 1                    set flag, leave cursor in place
    `-- Otherwise -> Screen.cursorRight(1)     advance within current row

Filling the last column does not itself scroll. A later printable character consumes pending wrap.
Zero-width attachment can leave pending wrap intact; batched printing preserves these semantics.
Source: src/terminal/Terminal.zig
src/terminal/Screen.zig
```

```
[[E] Terminal.print(cp): write and de]
```

```
[F] Terminal: cursor positioning and scrolling services
|
|-- setCursorPos(row, col) -> void               apply vt coordinates
|   |-- Normalize zero to one                   accept one based parameters
|   |-- Apply origin offsets and clamp          margins in origin mode
|   |-- Clear pending_wrap                      cancel delayed print wrap
|   `-- Screen.cursorAbsolute() or horizontal move
|
|-- setTopAndBottomMargin(top, bottom) -> void   configure vertical region
|   |-- Normalize defaults and clamp bottom     reject top >= bottom unchanged
|   `-- Store zero based bounds; setCursorPos(1, 1)
|-- setLeftAndRightMargin(left, right) -> void   configure horizontal region
|   |-- Require enable_left_and_right_margin    otherwise leave state unchanged
|   `-- Validate, store, home cursor            same ordered bounds rule
|
|-- index() -> !void                             move down or scroll region
|   |-- Clear pending_wrap                      before movement or scrolling
|   |-- Move down outside region                stop at physical screen bottom
|   |-- At bottom within horizontal margins     choose storage mutation path
|   |   |-- Top zero and full width             retain history when permitted
|   |   |   `-- Screen.cursorScrollAbove()      shift window through PageList
|   |   |-- Partial width -> scrollUp(1)        shift bounded rectangle
|   |   `-- Otherwise -> cursorScrollRegionUp() reuse rows within vertical region
|   `-- Update semantic prompt continuation     after movement creates destination
|
`-- Related movement -> void | !void             distinct control semantics
    |-- linefeed() -> index()                    optional carriageReturn in LNM
    |-- carriageReturn()                        clear pending wrap, choose left edge
    |-- cursorUp/Down/Right()                    clear wrap and clamp, never scroll
    `-- cursorLeft() / reverseIndex()           reverse wrap or reverse scroll rules

Scrolling is governed by Terminal margins, but storage mutation belongs to the active Screen.
History creation also depends on Screen.no_scrollback; not every index at bottom creates history.
Source: src/terminal/Terminal.zig
src/terminal/Screen.zig
```

```
[[F] Terminal: cursor positioning and]
```

```
[G] switchScreenMode(mode, enabled): protocol screen switch
|
|-- Apply pre-switch mode action                preserve protocol ordering
|   |-- 47                                      no pre-switch action
|   |-- 1047 reset while alternate              erase alternate before leaving
|   `-- 1049 set -> saveCursor()                 save even if already alternate
|
|-- switchScreen(enabled ? alternate : primary) -> !?*Screen
|   |-- Return null if already active           no base switch side effects
|   |-- End old screen hyperlink                prevent cross-screen link carry
|   |-- getInit(destination)                    allocate alternate only when needed
|   |   `-- Initialize dimensions               alternate disables scrollback
|   |-- Copy old.charset to new.charset         carry designation and invocation
|   |-- Clear destination selection             -> screen: selection outside scope
|   |-- Set flags.dirty.clear                   invalidate displayed grid
|   `-- ScreenSet.switchTo(key); return old     replace borrowed active alias
|
|-- Apply post-switch mode action               new screen is now active
|   |-- 47 / 1047 with actual switch            copy old cursor without hyperlink
|   |-- 1049 set                                erase alternate on entry
|   |   `-- Copy old cursor if switched         preserve position and drawing state
|   `-- 1049 reset -> restoreCursor()           restore primary save slot
|
`-- Keep Terminal modes and scroll region       no per-screen exchange
    `-- Keep Screen.saved_cursor slots          independent saved cursor values

The base switch neither destroys the old Screen nor swaps terminal-wide margins.
1049 ordering differs from 47/1047; repeated sets can still save or erase without switching.
Source: src/terminal/Terminal.zig
src/terminal/ScreenSet.zig
```

```
[[G] switchScreenMode(mode, enabled):]
```
