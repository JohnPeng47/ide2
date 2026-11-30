# Ghostty · step 4 canvas · VT parsing · with description · Astra/high · sample 3

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 3 · Project A into B · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/b4d99ac8-effb-4504-a66b-b955d29f3d19.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v1).

## VT parsing · with description · sample 3

```
Termio: VT parsing scope (src/termio/Termio.zig)
|
|-- terminal_stream: Stream(StreamHandler)            owns -> [A]
|   |-- parser / utf8decoder                         retained across chunks
|   `-- handler: StreamHandler                       owns protocol state
|
`-- processOutput(bytes) -> void                     serialized ingress -> [B]
    `-- renderer_state.mutex                        borrowed shared lock

Termio owns the stream; its handler borrows Termio's Terminal.
Source: src/termio/Termio.zig
src/termio/stream_handler.zig
```

```
[Termio: VT parsing scope (src/termio]
```

```
[A] Stream(StreamHandler): retained decoding state
|
|-- parser: Parser                                  owned by stream
|   |-- state: State                                current vt phase
|   |   `-- ground | escape | csi_* | osc_string | dcs_* | sos_pm_apc_string
|   |-- intermediates / intermediates_idx            sequence prefix bytes
|   |-- params / params_sep / params_idx             values and colon separators
|   |   `-- param_acc / param_acc_idx                unfinished numeric parameter
|   `-- osc_parser: osc.Parser                      owns string parsing state
|
|-- utf8decoder: UTF8Decoder                         owned by stream
|   `-- state / accumulator                         unfinished utf8 codepoint
|
|-- handler: StreamHandler                          owned by stream
|   |-- terminal: *Terminal                         borrowed mutation target
|   |-- apc / dcs                                   retained protocol handlers
|   |-- kitty_clipboard_grants / kitty_clipboard_write?
|   |   `-- grants / transaction                     retained clipboard state
|   |-- tmux_viewer?                                compile time optional state
|   |-- termio_mailbox: *Mailbox                     borrowed reply destination
|   |   `-- -> outside io: mailbox                   protocol writes queued
|   `-- surface_mailbox / renderer_mailbox / renderer_wakeup
|       `-- -> outside surface: surfaceMailbox(); renderer_thread
|
`-- continuation: ?Tracker                          null in Termio stream
    `-- init() / deinit()                            construct and free state
        |-- init(.handler = handler)                 takes handler ownership
        `-- deinit()                                 frees parser and handler

Byte chunks do not own or reset parser state. Normal persistence needs no replay tracker.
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
[B] processOutput(bytes): chunk to dispatched actions
|
|-- lock(renderer_state.mutex)                       serialize terminal access
|   |-- queueRender()                               schedule before parsing
|   |   `-- -> outside surface: renderer_thread      wake after shared access
|   `-- reset_cursor_blink                          rate limited notification
|
|-- feed terminal_stream                            preserve prior partial input
|   |-- nextSlice(bytes)                            normal buffered path
|   |   |-- finish utf8decoder.state                 resume split codepoint
|   |   |-- consumeUntilGround()                     resume split vt sequence
|   |   `-- decode runs / consumeAllEscapes()        alternate text and controls
|   `-- recordPtyRead(); next(byte)                  inspector path per byte
|       `-- -> outside surface: inspector            recording before mutation
|
|-- dispatch actions                                execute in input order
|   |-- Parser.next(byte) -> up to three actions     general state machine
|   |   `-- emit exit / transition / entry           commit next parser state
|   |-- csiDispatch() / escDispatch() / oscDispatch()
|   |   `-- handler.vt(tag, value)                   typed semantic action
|   |-- vtPrintAscii() / vt(.print_slice, ...)        printable run shortcuts
|   `-- vtFallible() -> Terminal methods             action effects -> [D]
|       `-- catch -> vtFailed()                      log failures and continue
|
`-- notify mailbox; unlock mutex                    finish this chunk
    |-- clear termio_messaged; mailbox.notify()      only when replies queued
    `-- retain parser / decoder / handler           next chunk resumes here

Fast paths can bypass Parser.next, not the retained parsing state.
The shared lock covers this entire call, not just each dispatched action.
Source: src/termio/Termio.zig
src/termio/stream_handler.zig
src/terminal/stream.zig
src/terminal/Parser.zig
```

```
[[B] processOutput(bytes): chunk to d]
```

```
Terminal: emulator state and mutation scope
|
|-- screens: ScreenSet                              owns screens -> [C]
|   `-- switchScreenMode()                          switching policy -> [E]
|-- modes / flags / colors / tabstops / scrolling_region
|   `-- Terminal-wide state                         layout and policy -> [C]
|-- rows / cols / width_px / height_px; title / pwd   geometry and metadata
|
`-- editing / switching / scrolling / resize         mutation services -> [D]
    |-- print()                                     text and wrapping -> [G]
    `-- StreamHandler / Termio.resize / Surface      callers, not owners
        `-- -> outside io: resize(); surface: input callbacks

Terminal is owned by Termio. Screen coordinates live on Screen.cursor.
Source: src/terminal/Terminal.zig
src/terminal/ScreenSet.zig
```

```
[Terminal: emulator state and mutatio]
```

```
[C] Terminal: screen ownership and shared policy
|
|-- screens: ScreenSet                              owns initialized entries
|   |-- all: EnumMap(Key, *Screen)                   primary and alternate
|   |   |-- primary: *Screen                        owns eager screen
|   |   `-- alternate?: *Screen                     owns lazy screen
|   |-- active_key / active: *Screen                selector and borrowed alias
|   |-- generations: EnumMap(Key, usize)             stale storage detection
|   `-- deinit()                                    deinit and destroy entries
|       `-- remove(alternate)                       increments its generation
|
|-- modes: ModeState                                terminal-wide mode bits
|   |-- wraparound / origin / insert                printing and positioning
|   `-- save(mode) / restore(mode)                  saved mode values
|-- scrolling_region: ScrollingRegion               zero based inclusive bounds
|   `-- top / bottom / left / right                 shared across screens
|
|-- rows / cols: CellCountInt                        nonzero grid dimensions
|   |-- width_px / height_px: u32                    terminal pixel dimensions
|   `-- tabstops: Tabstops                          owns column stop table
|-- title / pwd: ArrayList(u8)                       owns copied metadata strings
|   `-- setTitle() / setPwd()                        replace or clear values
|
`-- flags / colors                                  shared terminal state
    |-- flags.dirty                                 whole terminal invalidation
    |-- mouse / shell / visibility flags            protocol and host state
    `-- colors: Colors                              palette and dynamic overrides

ScreenSet owns storage; active never owns a second Screen. Modes and margins are not per-screen.
Source: src/terminal/Terminal.zig
src/terminal/ScreenSet.zig
src/terminal/modes.zig
```

```
[[C] Terminal: screen ownership and s]
```

```
[D] StreamHandler -> Terminal: mutation services
|
|-- vt(tag, value) -> void                           dispatch typed actions
|   |-- print / print_slice -> Terminal.print*()     text effects -> [G]
|   |-- cursor_* / save_cursor / restore_cursor      cursor services -> [H]
|   |-- configure_charset / invoke_charset          update active Screen.charset
|   |-- set_attributes -> Terminal.setAttributes()  update cursor style and id
|   `-- semanticPrompt() / setProtectedMode()        active screen policy changes
|
|-- setMode(mode, enabled) -> !void                  update bits then effects
|   |-- modes.set(mode, enabled)                     except blink policy override
|   |-- origin -> setCursorPos(1, 1)                 home even if unchanged
|   |-- disable left/right margins                   reset horizontal bounds
|   |-- alt_screen* -> switchScreenMode()            protocol screen policy -> [E]
|   `-- restore_mode -> modes.restore(); setMode()   replay mode side effects
|
|-- Terminal.setTopAndBottomMargin() / setLeftAndRightMargin() -> void
|   |-- normalize and validate bounds               reject reversed or empty
|   |-- require enable_left_and_right_margin        horizontal changes only
|   `-- store zero based bounds; setCursorPos(1, 1)  origin-aware home position
|
|-- Terminal.erase*() / insert*() / delete*() -> void
|   |-- clear / shift / repair wide boundaries      preserve valid cell layout
|   |-- respect protected mode when applicable      selective erasure policy
|   `-- mark rows dirty                             not Screen.dirty bits
|
|-- Terminal.resize(alloc, opts) -> ResizeError!void  called outside byte dispatch
|   |-- validate nonzero dimensions                 update pixels and sync mode
|   |-- prepare tabstops; resize primary             reflow when wraparound enabled
|   |-- resize alternate without reflow              replace or fall back on failure
|   `-- commit rows / cols / tabstops / full margins  mark terminal clear dirty
|       `-- return early for unchanged grid          pixel-only update keeps margins
|
`-- windowTitle() / reportPwd() / colorOperation() -> !void
    |-- validate; copy metadata / update colors      terminal-owned state changes
    `-- -> outside surface: surfaceMailbox()        title and pwd notifications

Handler borrows Terminal; it does not own screens. VT writes run inside processOutput's lock.
Resize is a separate caller path; a resize-window VT action requests host UI work.
Source: src/termio/stream_handler.zig
src/terminal/Terminal.zig
src/terminal/Screen.zig
```

```
[[D] StreamHandler -> Terminal: mutat]
```

```
[E] switchScreenMode(mode, enabled): ordered transition
|
|-- apply pre-switch policy                         mode-specific preparation
|   |-- 47                                          no clearing or saving
|   |-- 1047 disable on alternate                   erase alternate before leaving
|   `-- 1049 enable -> saveCursor()                 save even if already alternate
|
|-- switchScreen(enabled ? alternate : primary) -> !?*Screen
|   |-- return null if already active               no base switch work
|   |-- endHyperlink() on old screen                close original link state
|   |-- get() or getInit()                          allocate target if missing
|   |   `-- alternate                               same geometry, no history
|   |-- copy old.charset to new.charset             charset follows active stream
|   |-- clear target selection; dirty terminal      invalidate presentation
|   |   `-- -> outside screen: selection / kitty_images
|   `-- ScreenSet.switchTo(key); return old          replace borrowed active alias
|
`-- apply post-switch policy                        use actual old-screen result
    |-- 47 / 1047 -> cursorCopy(old.cursor)          only when screen changed
    |-- 1049 enable -> eraseDisplay(.complete)      clear alternate even on repeat
    |   `-- cursorCopy(old.cursor)                  only when screen changed
    `-- 1049 disable -> restoreCursor()              restore primary saved values

Screens remain owned by ScreenSet; switching transfers no ownership.
Cursor copies exclude hyperlinks. Mode 1049 does not unconditionally home the cursor.
Source: src/terminal/Terminal.zig
src/terminal/ScreenSet.zig
```

```
[[E] switchScreenMode(mode, enabled):]
```

```
Screen: storage and cursor scope
|
|-- pages: PageList                                 owns rows and history
|   `-- -> outside page-storage: PageList           allocation and tracked pins
|-- cursor: Cursor                                  position and write state -> [F]
|   `-- cursorAbsolute() / cursorReload()            pointer maintenance -> [H]
|-- saved_cursor: ?SavedCursor                       value snapshot -> [F]
|-- charset: CharsetState                           character mappings -> [F]
|
`-- protected_mode / semantic_prompt / dirty         screen policy flags -> [F]

ScreenSet owns each Screen. PageList owns cell storage; the cursor only references it.
Source: src/terminal/Screen.zig
```

```
[Screen: storage and cursor scope]
```

```
[F] Screen: cursor, saved values and page references
|
|-- pages: PageList                                 owns this screen's storage
|   `-- cursor.page_pin                             tracked location into pages
|
|-- cursor: Cursor                                  owned active write state
|   |-- x / y: CellCountInt                          zero based active coordinates
|   |-- pending_wrap: bool                          deferred last-column wrap
|   |-- cursor_style / protected                    appearance and write protection
|   |-- style / style_id                            concrete style and page-local id
|   |-- hyperlink_id / hyperlink_implicit_id         current link and id seed
|   |   `-- hyperlink?: *Hyperlink                   owns retained link description
|   |-- semantic_content / semantic_content_clear_eol
|   |   `-- output | input | prompt                 content written into cells
|   `-- page_pin / page_row / page_cell              borrowed storage references
|       `-- row / cell pointers                      valid only for current location
|
|-- saved_cursor: ?SavedCursor                       values, not page references
|   |-- x / y / style / protected / pending_wrap     saved cursor attributes
|   `-- origin / charset                            saved mode and charset values
|
|-- charset: CharsetState                           per-screen mapping state
|   |-- charsets.g0 / g1 / g2 / g3                   slot-to-charset mapping
|   |-- gl / gr                                     selected character banks
|   `-- single_shift?: Slots                        one-character gl override
|
`-- protected_mode / semantic_prompt / dirty         screen-level bookkeeping
    |-- protected_mode: off | iso | dec              last protection policy
    |   `-- setProtectedMode(.off)                   clears cursor flag, keeps policy
    |-- semantic_prompt: SemanticPrompt             seen flag and click policy
    |   `-- semantic_content on cursor               current writing classification
    `-- dirty: Dirty                                selection and hyperlink_hover
        `-- row/page dirty                          separate cell-content invalidation

Cursor coordinates and its tracked pin must agree. SavedCursor owns no page pin.
Charset state is copied on screen switches; GR is stored but printing still has a TODO for GR.
Source: src/terminal/Screen.zig
src/terminal/Terminal.zig
```

```
[[F] Screen: cursor, saved values and]
```

```
[G] Terminal.print(cp): cell mutation and deferred wrap
|
|-- choose active screen and charset                resolve write destination
|   |-- consume single_shift or use gl              consume even for combining text
|   `-- classify width / grapheme                   append combining text if possible
|
|-- consume pending_wrap for printable cell         defer wrap until needed
|   |-- wraparound enabled -> printWrap()           soft-wrap before writing
|   |   |-- mark row.wrap at physical right edge    preserve logical line continuity
|   |   |-- index(); move to left margin            advance or scroll below
|   |   `-- restore semantic state                  mark continuation when applicable
|   `-- wraparound disabled -> clear pending_wrap   overwrite without wrapping
|
|-- insertBlanks(width) if insert mode               make room when possible
|-- printCell() / writeCell()                        mutate page-backed cell
|   |-- map charset; apply style / protected state  decorate written content
|   |-- handle wide character and spacer cells      wrap if two cells will not fit
|   `-- mark row dirty                              expose changed content
|-- advance cursor or set pending_wrap              finish at effective right limit
|   |-- at last column -> pending_wrap = true       keep current x position
|   `-- otherwise -> Screen.cursorRight(1)          update coordinates and pointers
|
`-- index() -> !void                                scrolling sub-operation
    |-- clear pending_wrap                          before moving or scrolling
    |-- outside vertical region -> cursorDown(1)    stop at physical bottom
    |-- at bottom inside horizontal margins         choose row-storage mutation
    |   |-- top=0, full width, history enabled      cursorScrollAbove() retains history
    |   |-- partial horizontal region               scrollUp(1) shifts region
    |   `-- otherwise                               cursorScrollRegionUp() in place
    |-- otherwise -> cursorDown(1) if y < bottom    stay within vertical region
    `-- update semantic prompt continuation         classify newly reached row

Screen.pages owns the mutated cells. One-row screens have a special scroll path.
ASCII and codepoint runs use optimized print paths with equivalent wrap bookkeeping.
Source: src/terminal/Terminal.zig
src/terminal/Screen.zig
```

```
[[G] Terminal.print(cp): cell mutatio]
```

```
[H] Cursor services: coordinates, pins and saved state
|
|-- Terminal.setCursorPos(row, col) -> void          vt coordinates to screen position
|   |-- default zero parameters to one              accept one-based coordinates
|   |-- offset and clamp to origin margins          otherwise clamp to full grid
|   `-- clear pending_wrap; move Screen cursor      no cell write required
|
|-- Screen.cursorAbsolute(x, y) -> void              maintain storage aliases
|   |-- update x / y and tracked page pin           migrate page-local cursor state
|   `-- refresh page_row / page_cell                resolve new storage location
|-- Screen.cursorReload() -> void                   recover after storage movement
|   `-- derive coordinates and pointers from pin   tracked pin stays authoritative
|
|-- Terminal.saveCursor() -> void                   overwrite active screen snapshot
|   `-- copy cursor values / origin / charset       one saved value per screen
|-- Terminal.restoreCursor() -> void                restore snapshot or defaults
|   |-- restore style; manualStyleUpdate()          rebuild current page style id
|   |-- restore charset / origin / wrap / protected no pending-wrap clearing move
|   `-- cursorAbsolute(clamped x, y)                adapt saved coordinates to size
|
`-- Terminal.carriageReturn() / linefeed() / horizontalTab()
    |-- carriageReturn() -> void                    clear wrap; move to left bound
    |-- linefeed() -> !void                         index; optional carriage return
    `-- horizontalTab() -> void                     find next stop within right bound

Screen movement maintains pointers; Terminal applies VT bounds and mode semantics.
Not every cursor operation clears pending_wrap: restore preserves it and tabs do not clear it.
Source: src/terminal/Terminal.zig
src/terminal/Screen.zig
```

```
[[H] Cursor services: coordinates, pi]
```
