# Ghostty · step 4 canvas · VT parsing · no description · Astra/high · sample 3

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 3 · Project A into B · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/7e3c80d9-0f93-44fd-9859-5220ef89810a.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v1).

## VT parsing · no description · sample 3

```
Termio: selected VT ingestion scope
|
|-- terminal_stream: Stream(StreamHandler), owns -> [A]
|   |-- parser / utf8decoder                  retained decoding state
|   |-- handler: StreamHandler, owns         retained dispatch state
|   |   |-- apc / dcs / clipboard / tmux?     protocol state
|   |   |-- terminal: *Terminal, borrowed    sibling emulator
|   |   |-- termio_mailbox, borrowed -> outside io: mailbox
|   |   `-- UI / wakeups -> outside surface: handleMessage(); renderer: updateFrame()
|
`-- processOutput(bytes) -> void -> [B]
    |-- nextSlice(bytes)                     normal ingestion path
    |-- recordPtyRead() + next(byte)          inspector ingestion path
    `-- mailbox.notify()                    queued reply notification

Termio owns the stream; the handler borrows its sibling terminal and external endpoints.
Source: src/termio/Termio.zig
src/termio/stream_handler.zig
```

```
[Termio: selected VT ingestion scope]
```

```
[A] Stream(StreamHandler): retained parsing state
|
|-- parser: Parser, owns                     escape sequence state
|   |-- state: State                         current grammar position
|   |   `-- ground | escape | csi_* | dcs_* | osc_string | sos_pm_apc_string
|   |-- intermediates / params / param_acc    partial sequence arguments
|   `-- osc_parser: osc.Parser, owns          string command accumulation
|
|-- utf8decoder: UTF8Decoder, owns            partial codepoint state
|   |-- state                                survives input boundaries
|   `-- ground()                             parser and decoder idle
|
|-- handler: StreamHandler, owns              terminal action adapter
|   |-- terminal: *Terminal, borrowed         mutation destination
|   |-- apc / dcs, owns                       incremental protocol handlers
|   |-- kitty_clipboard_grants / kitty_clipboard_write?, owns
|   |-- tmux_viewer?, owns                    compile-time optional viewer
|   |-- termio_messaged / seen_title          dispatch bookkeeping
|   `-- size / renderer_state / mailboxes     borrowed external endpoints
|       `-- -> outside io: mailbox; surface: renderer_state / surfaceMailbox()
|
`-- continuation: ?Tracker                   disabled in termio initialization
    |-- init(.allocator, .handler)            establishes retained state
    `-- deinit()                             frees parser and handler state
        `-- handler.deinit()                 releases protocol allocations

Stream owns its handler, not the terminal the handler points to. Partial input does not reset parsing state.
Source: src/terminal/stream.zig
src/terminal/Parser.zig
src/termio/stream_handler.zig
src/termio/Termio.zig
```

```
[[A] Stream(StreamHandler): retained ]
```

```
[B] processOutput(bytes): decode and dispatch
|
|-- Lock(renderer_state.mutex)                serialize emulator mutation
|   |-- Enter processOutputLocked(bytes)
|   |-- queueRender() -> outside surface: renderer_thread
|   `-- Push reset_cursor_blink               throttled to limit messages
|
|-- Feed terminal_stream                     retain unfinished input state
|   |-- Inspector active: recordPtyRead() -> next(byte)
|   |   `-- Record -> outside surface: inspector
|   `-- Otherwise: nextSlice(bytes)
|       |-- Resume partial UTF-8 and escape sequences
|       |-- Decode grounded text in batches
|       |   |-- printRuns() -> vtPrintAscii() | vt(.print_slice)
|       |   `-- Execute C0 controls; ignore UTF-8-decoded C1 controls
|       `-- Consume escapes and string payloads
|           `-- Dispatch ESC / CSI / OSC / DCS / APC actions
|
|-- StreamHandler.vt() -> vtFallible()        apply decoded actions
|   |-- print / print_slice -> Terminal printing -> [D]
|   |-- cursor / erase / mode / scroll -> Terminal operations -> [E]
|   |-- Route protocol actions to retained handlers
|   |-- Queue replies -> outside io: mailbox
|   |   `-- Set termio_messaged = true
|   |-- Queue UI actions -> outside surface: surfaceMailbox()
|   `-- Catch handler errors -> vtFailed()    log without aborting feed
|
`-- Finish processOutputLocked()
    |-- Test termio_messaged
    |   `-- Clear flag -> mailbox.notify()    wake reply consumer
    `-- Unlock(renderer_state.mutex)          deferred at entry

Mutation uses the shared mutex. Blocking mailbox sends may unlock and relock it, so the batch is not atomic.
Source: src/termio/Termio.zig
src/terminal/stream.zig
src/termio/stream_handler.zig
src/termio/mailbox.zig
```

```
[[B] processOutput(bytes): decode and]
```

```
Terminal: selected emulator scope
|
|-- screens: ScreenSet, owns -> [C]
|   |-- all: EnumMap(Key, *Screen), owns      initialized screen allocations
|   |   `-- Screen -> screen spine           per-screen mutation state
|   |-- active_key / active, borrowed        current destination
|   |-- generations                          stale handle detection
|   `-- deinit()                             destroys initialized screens
|
|-- modes / flags / colors / tabstops / scrolling_region -> [C]
|-- rows / cols / width_px / height_px; title / pwd -> [C]
|
`-- Editing / switching / scrolling / resize operations
    |-- printSlice() / print() -> [D]        write active screen content
    |-- edit / index / switch / resize -> [E]
    `-- Callers -> outside io: StreamHandler / resize(); surface: input callbacks

Terminal owns ScreenSet; active is an alias, not another Screen allocation.
Source: src/terminal/Terminal.zig
src/terminal/ScreenSet.zig
```

```
[Terminal: selected emulator scope]
```

```
[C] ScreenSet and terminal-wide mutation controls
|
|-- screens: ScreenSet, owns                  screen lifetime boundary
|   |-- all[primary]: *Screen, owns           initialized eagerly
|   |-- all[alternate]: ?*Screen, owns        initialized on demand
|   |-- active_key: Key / active: *Screen     borrowed current alias
|   |-- generations[key]: usize              storage lifetime discriminator
|   `-- getInit() / remove() / switchTo()     allocation versus selection
|       |-- getInit() -> existing or newly allocated Screen
|       |-- remove(alternate) -> bump generation, deinit, destroy
|       `-- switchTo(key) -> update alias; requires initialized screen
|
|-- modes: ModeState                         terminal-wide mode values
|   |-- wraparound / insert / origin         printing and positioning rules
|   `-- set / save / restore                 mode value bookkeeping
|-- flags: packed struct                     ancillary emulator state
|   |-- shell_redraws_prompt / resize_pull_scrollback
|   `-- dirty / mouse_event / mouse_format   invalidation and protocol choices
|
|-- scrolling_region: ScrollingRegion        inclusive cell bounds
|   |-- top / bottom / left / right          scrolling and origin limits
|   `-- rows / cols                          nonzero grid dimensions
|-- tabstops: Tabstops, owns                  horizontal tab destinations
|
`-- colors / geometry / metadata             terminal-wide presentation state
    |-- colors: Colors                       dynamic defaults and overrides
    |   `-- foreground / background / cursor / palette
    |-- width_px / height_px                 pixel geometry for reports
    `-- title / pwd: ArrayList(u8), owns      retained reported strings

ScreenSet owns all initialized screens and destroys them on deinit. Switching the active alias does not transfer ownership.
Source: src/terminal/ScreenSet.zig
src/terminal/Terminal.zig
```

```
[[C] ScreenSet and terminal-wide muta]
```

```
[D] Terminal printing: text to active screen cells
|
|-- Enter printSliceAscii(bytes) | printSlice(cps)
|   |-- printSliceOf()                       select batched or scalar path
|   |-- Check insert / wraparound / single_shift
|   `-- printSliceBatched()                  fill eligible runs efficiently
|       `-- Fall back to print(cp)            handle exceptional codepoints
|
|-- Execute print(cp)                        scalar semantic path
|   |-- Select single_shift or GL charset; consume single_shift
|   |-- Compute right limit from cursor and margins
|   |-- Handle grapheme attachment and character width
|   |   `-- appendGrapheme()                  attach rather than advance
|   `-- Consume pending_wrap when printing a spacing character
|       `-- printWrap() -> index()            advance or scroll before writing
|
|-- Apply insert mode -> insertBlanks(width)
|   `-- printCell() -> writeCell()            map charset and replace content
|       |-- Repair displaced wide-cell boundaries
|       |-- Mark row written; apply cursor pen attributes
|       `-- Write wide character + spacer_tail when needed
|
`-- Advance cursor or set pending_wrap       defer wrapping at right limit
    |-- printWrap(): mark full-width soft wrap, call index(), move left
    |   `-- Preserve semantic content; mark continuation where applicable
    `-- Store cells in Screen.pages -> outside page-layout: Page

Writes target screens.active. Cell styles and hyperlinks use the current page's tables, not terminal-global IDs.
Source: src/terminal/Terminal.zig
src/terminal/Screen.zig
```

```
[[D] Terminal printing: text to activ]
```

```
[E] Terminal mutation operations
|
|-- StreamHandler.setMode(mode, enabled) -> !void
|   |-- Set raw mode; apply mode-specific side effects
|   |-- origin -> setCursorPos(1, 1)
|   `-- alt modes -> switchScreenMode(); save_cursor -> save/restore
|
|-- eraseChars(count) -> void                bounded cell erasure
|   |-- Clamp count; account for wide-cell boundaries; reset wrap
|   |-- Mark cursor row dirty
|   `-- clearCells() | clearUnprotectedCells()
|       `-- Respect ISO protection for ECH; other erase commands differ
|-- insertLines() / deleteLines() / deleteChars() -> void
|   `-- Shift bounded content; update active screen storage
|
|-- index() -> !void                         line advance and scrolling
|   |-- Clear pending_wrap; move down outside scrolling region
|   |-- At bottom margin: choose scrollback or in-place region scroll
|   |   |-- Top-aligned full-width region -> cursorScrollAbove()
|   |   |   `-- Retain history only when screen policy permits
|   |   `-- Partial region -> scrollUp() | cursorScrollRegionUp()
|   `-- Update semantic continuation or clear-eol state after movement
|
|-- switchScreenMode(mode, enabled) -> !void
|   |-- Apply pre-switch rule: 1049 saves; 1047 exit clears alternate
|   |-- switchScreen(key) -> !?*Screen        return old screen or null
|   |   |-- End old hyperlink; getInit(target) if needed
|   |   |-- Carry charset; invalidate display and target transient state
|   |   `-- ScreenSet.switchTo(key)           select target storage
|   `-- Apply post-switch rule
|       |-- 47 / 1047 -> copy cursor on actual switch
|       `-- 1049 -> clear/copy on entry; restore primary cursor on exit
|
`-- resize(alloc, opts) -> ResizeError!void
    |-- Reject zero dimensions; update pixels; end synchronized output
    |-- Return early if grid unchanged
    |-- Stage replacement tabstops for changed column count
    |-- Resize primary with wraparound-dependent reflow
    |-- Resize existing alternate without reflow
    |   `-- On failure: discard or replace alternate; fall back to primary
    `-- Commit tabstops / rows / cols; reset margins; mark clear dirty

These methods mutate borrowed active-screen storage under caller synchronization. Resize does not promise lossless rollback after primary reflow succeeds.
Source: src/terminal/Terminal.zig
src/terminal/Screen.zig
src/termio/stream_handler.zig
```

```
[[E] Terminal mutation operations]
```

```
Screen: selected page and cursor state
|
|-- pages: PageList, owns                    rows and retained history
|   `-- Storage / pins / compression -> outside page-storage: PageList
|-- cursor: Cursor -> [F]                    active position and writing pen
|-- saved_cursor: ?SavedCursor -> [G]         saved values and restoration
|-- charset: CharsetState -> [F]             character mapping selectors
|
`-- protected_mode / semantic_prompt / dirty -> [F]
    `-- Cursor relocation and pen rebinding -> [G]

Screen owns PageList and cursor hyperlink storage. Cursor references point into that PageList.
Source: src/terminal/Screen.zig
```

```
[Screen: selected page and cursor sta]
```

```
[F] Screen cursor, charset and mutation metadata
|
|-- cursor: Cursor                           active screen position and pen
|   |-- x / y / cursor_style                 active-area coordinates and shape
|   |-- pending_wrap / protected             next-print behavior
|   |-- style: Style / style_id: Id          concrete pen and page-local index
|   |-- hyperlink_id / hyperlink_implicit_id page-local link and identity seed
|   |-- hyperlink: ?*Hyperlink, owns          rebuild link across pages
|   |-- semantic_content / semantic_content_clear_eol
|   `-- page_pin / page_row / page_cell       borrowed storage references
|       |-- page_pin: *PageList.Pin           registered tracked location
|       `-- page_row / page_cell              cached resident-page pointers
|
|-- saved_cursor: ?SavedCursor                value snapshot, not another cursor
|   |-- x / y / style / protected / pending_wrap
|   `-- origin / charset                     saved mode and mapping state
|
|-- charset: CharsetState                    screen-local mapping state
|   |-- charsets: CharsetArray               G0 through G3 assignments
|   |-- gl / gr: Slots                       bank selectors
|   `-- single_shift: ?Slots                 next-character override
|       `-- print() uses GL or single_shift; GR mapping is not implemented
|
`-- protected_mode / semantic_prompt / dirty screen-level metadata
    |-- protected_mode: ProtectedMode        last non-off protection family
    |   `-- cursor.protected                 protection on newly written cells
    |-- semantic_prompt: SemanticPrompt      OSC 133 bookkeeping
    |   `-- seen / click                     prompt presence and click policy
    `-- dirty: Dirty                         screen-wide invalidation reasons
        |-- selection / hyperlink_hover      not individual row-write flags
        `-- -> outside renderer: terminal_state snapshot

Page-local IDs cannot be reused on another page. Screen dirty flags and page-row dirty flags serve different scopes.
Source: src/terminal/Screen.zig
src/terminal/Terminal.zig
```

```
[[F] Screen cursor, charset and mutat]
```

```
[G] Cursor references and saved values
|
|-- Screen.cursorAbsolute(x, y) -> void       move within active bounds
|   |-- Derive new pin; update x/y -> cursorChangePin()
|   |-- Mark old and new locations dirty when changed
|   |-- On page change: release old style/link references
|   |   `-- Rebuild pen IDs in destination page from retained values
|   `-- Refresh cached page_row / page_cell
|
|-- Screen.cursorReload() -> void             recover after storage movement
|   |-- Derive active coordinates from tracked page_pin
|   |-- Outside active area -> relocate to active top-left
|   `-- Refresh coordinates and cached pointers
|
|-- Terminal.saveCursor() -> void             capture active screen values
|   `-- Copy position / style / protection / wrap / origin / charset
|-- Terminal.restoreCursor() -> void          restore active screen snapshot
|   |-- Choose saved values or initial defaults
|   |-- Install style -> manualStyleUpdate(); degrade to default on failure
|   |-- Restore charset / origin / protection / wrap
|   `-- Clamp coordinates -> cursorAbsolute(); assert integrity
|
`-- Screen.resize(opts) -> Allocator.Error!void
    |-- Track temporary pin for saved_cursor before mutation
    |-- Preserve pen values while PageList resizes and relocates storage
    `-- Rebuild cursor references; update saved position; untrack temporary pin
        `-- PageList.resize() -> outside page-storage: PageList

The persistent cursor pin is tracked; row/cell pointers are caches. SavedCursor owns values, not persistent page references.
Source: src/terminal/Screen.zig
src/terminal/Terminal.zig
```

```
[[G] Cursor references and saved valu]
```
