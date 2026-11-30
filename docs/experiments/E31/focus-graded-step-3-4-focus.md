# Ghostty · step 3 canvas · Centrality vs gap · Astra/high · sample 4

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 2 · Focus variants · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/cf1346e9-8860-4de8-bc0f-769c177344bf.json) · Cell `49732d2a-a0a9-4996-a62e-098f76ed993e:1:alternative`

Pinned prompt **Ghostty candidate A · Centrality vs gap** (v1).

## Saved report

````
# Candidate A's

Verified the selected relationships against the pinned checkout. The candidates cover frame production, incoming PTY processing, scrollback storage, and outgoing keyboard input. Frame production ranks first because the central emulator-to-pixels transition hides both snapshot consistency and substantial rendering work. Source-backed qualifications for projection: RenderState uses beginUpdate/endUpdate across the lock boundary; renderer updates can also mutate terminal state; mailbox backpressure can temporarily release and reacquire the supplied terminal mutex.

| Rank | ID | Title | Parts |
|---|---|---|---|
| 1 | A1 | Terminal state to rendered frames | `surface`: L30 renderer_state: owned renderer.State shared-access bridge; L35 renderer_thread: owned renderer.Thread; renderer_thr: worker handle; L39 draw() -> renderer.drawFrame(true), for host-driven synchronous drawing<br>`renderer`: L3 terminal_state: owned terminal.RenderState snapshot; L4 font_shaper: owned font.Shaper; L5 Per-surface GPU frames, shaders, cells and images; L8 updateFrame(shared renderer.State); L11 drawFrame() -> selected Metal or OpenGL graphics implementation<br>`io`: L23 processOutput(bytes): lock borrowed renderer_state.mutex |
| 2 | A2 | PTY bytes to terminal actions | `exec`: L18 read_thread + quit pipe + read fd<br>`io`: L6 terminal_stream: terminal.Stream(StreamHandler); L18 mailbox: owned termio.Mailbox; L23 processOutput(bytes): lock borrowed renderer_state.mutex |
| 3 | A3 | Scrollback storage and reference stability | `page-storage` (whole)<br>`screen`: L5 cursor: Cursor; L16 selection: ?Selection; tracked bounds in this screen's PageList<br>`terminal`: L20 compress(.incremental): delegates to screens.get(.primary).pages |
| 4 | A4 | Keyboard bindings to queued input | `surface`: L16 keyboard: Keyboard; pressed_key; last_binding_trigger; L24 queueIo(): ownership-transferring outgoing message gate<br>`io`: L18 mailbox: owned termio.Mailbox |

## 1. A1 · Terminal state to rendered frames

**Rationale.** The canvas compresses the core display pipeline into snapshot acquisition and drawing. src/renderer/generic.zig and src/terminal/render.zig expose the missing boundaries: synchronized-output gating, dirty-state consumption, beginUpdate under the shared mutex, endUpdate afterward, shaping, cell/image preparation, and drawing. src/renderer/State.zig explains why demand handoff prevents sustained parsing from starving snapshots. Surface's worker and synchronous draw entry connect scheduling to these resources. This is renderer-centered composition with one explicit producer boundary.

**Left out.** Font-grid allocation and replacement, search-worker internals, backend gathering, and page-storage implementation remain external dependencies. Compression scheduling stays a brief secondary responsibility of the selected renderer worker.

## 2. A2 · PTY bytes to terminal actions

**Rationale.** The gathering pipeline is sketched, but its connection to persistent decoding state and protocol replies deserves depth. src/termio/Exec.zig transfers each bounded batch to processOutput before releasing its ring slot. src/terminal/stream.zig retains UTF-8 and parser state across batches and separates printable-run fast paths from control-sequence dispatch. StreamHandler mutates the borrowed terminal and queues replies through Termio's mailbox. These two neighboring spines support a coherent receive-and-reply scope, including backpressure and lock handoff rather than merely enumerating escape sequences.

**Left out.** Subprocess startup, exit watching, asynchronous write-buffer implementation, terminal editing algorithms, and renderer frame construction stay outside. APC, DCS, clipboard, and optional tmux state should remain concise unless needed to illustrate state spanning batches.

## 3. A3 · Scrollback storage and reference stability

**Rationale.** Storage containment is already detailed, but the operations preserving its references are not. src/terminal/PageList.zig connects reflow, tracked-pin remapping, viewport maintenance, allocation provenance, and incremental compression. Screen cursor and selection are concrete consumers of those guarantees. Compression adds an important distinction between restoring the retained mapping and decoding an independently owned inspection copy. Terminal.compress supplies the verified primary-screen-only entry. The scope stays centered on PageList while including the references whose validity explains its design.

**Left out.** ScreenSet lifecycle, terminal-wide resize orchestration, renderer compression scheduling, search algorithms, and image storage remain external. Page-local style, grapheme, and hyperlink tables need only enough detail to explain relocation and residency.

## 4. A4 · Keyboard bindings to queued input

**Rationale.** Surface's keyboard branch hides a state machine, not simply an encoder call. src/Surface.zig distinguishes active key tables, partial sequences, queued writes, consumed release events, and sequence flush versus drop. Encoding snapshots terminal-dependent options under the shared lock, then produces independently owned write requests. queueIo transfers or destroys those requests according to readonly policy; src/termio/mailbox.zig supplies bounded delivery and backpressure. This is the most local candidate, with one queue boundary completing the outgoing-input story.

**Left out.** Mouse reporting, clipboard/paste handling, IME callbacks, binding-action implementations, and backend write completion remain external. Readonly is specifically the Surface write gate, not a claim that protocol replies through Termio are suppressed.

## Raw selection

```json
{
  "explanation": "Verified the selected relationships against the pinned checkout. The candidates cover frame production, incoming PTY processing, scrollback storage, and outgoing keyboard input. Frame production ranks first because the central emulator-to-pixels transition hides both snapshot consistency and substantial rendering work. Source-backed qualifications for projection: RenderState uses beginUpdate/endUpdate across the lock boundary; renderer updates can also mutate terminal state; mailbox backpressure can temporarily release and reacquire the supplied terminal mutex.",
  "candidates": [
    {
      "id": "A1",
      "title": "Terminal state to rendered frames",
      "rank": 1,
      "parts": [
        {
          "diagram": "surface",
          "whole": false,
          "lines": [
            30,
            35,
            39
          ]
        },
        {
          "diagram": "renderer",
          "whole": false,
          "lines": [
            3,
            4,
            5,
            8,
            11
          ]
        },
        {
          "diagram": "io",
          "whole": false,
          "lines": [
            23
          ]
        }
      ],
      "rationale": "The canvas compresses the core display pipeline into snapshot acquisition and drawing. src/renderer/generic.zig and src/terminal/render.zig expose the missing boundaries: synchronized-output gating, dirty-state consumption, beginUpdate under the shared mutex, endUpdate afterward, shaping, cell/image preparation, and drawing. src/renderer/State.zig explains why demand handoff prevents sustained parsing from starving snapshots. Surface's worker and synchronous draw entry connect scheduling to these resources. This is renderer-centered composition with one explicit producer boundary.",
      "leftOut": "Font-grid allocation and replacement, search-worker internals, backend gathering, and page-storage implementation remain external dependencies. Compression scheduling stays a brief secondary responsibility of the selected renderer worker."
    },
    {
      "id": "A2",
      "title": "PTY bytes to terminal actions",
      "rank": 2,
      "parts": [
        {
          "diagram": "exec",
          "whole": false,
          "lines": [
            18
          ]
        },
        {
          "diagram": "io",
          "whole": false,
          "lines": [
            6,
            18,
            23
          ]
        }
      ],
      "rationale": "The gathering pipeline is sketched, but its connection to persistent decoding state and protocol replies deserves depth. src/termio/Exec.zig transfers each bounded batch to processOutput before releasing its ring slot. src/terminal/stream.zig retains UTF-8 and parser state across batches and separates printable-run fast paths from control-sequence dispatch. StreamHandler mutates the borrowed terminal and queues replies through Termio's mailbox. These two neighboring spines support a coherent receive-and-reply scope, including backpressure and lock handoff rather than merely enumerating escape sequences.",
      "leftOut": "Subprocess startup, exit watching, asynchronous write-buffer implementation, terminal editing algorithms, and renderer frame construction stay outside. APC, DCS, clipboard, and optional tmux state should remain concise unless needed to illustrate state spanning batches."
    },
    {
      "id": "A3",
      "title": "Scrollback storage and reference stability",
      "rank": 3,
      "parts": [
        {
          "diagram": "page-storage",
          "whole": true,
          "lines": []
        },
        {
          "diagram": "screen",
          "whole": false,
          "lines": [
            5,
            16
          ]
        },
        {
          "diagram": "terminal",
          "whole": false,
          "lines": [
            20
          ]
        }
      ],
      "rationale": "Storage containment is already detailed, but the operations preserving its references are not. src/terminal/PageList.zig connects reflow, tracked-pin remapping, viewport maintenance, allocation provenance, and incremental compression. Screen cursor and selection are concrete consumers of those guarantees. Compression adds an important distinction between restoring the retained mapping and decoding an independently owned inspection copy. Terminal.compress supplies the verified primary-screen-only entry. The scope stays centered on PageList while including the references whose validity explains its design.",
      "leftOut": "ScreenSet lifecycle, terminal-wide resize orchestration, renderer compression scheduling, search algorithms, and image storage remain external. Page-local style, grapheme, and hyperlink tables need only enough detail to explain relocation and residency."
    },
    {
      "id": "A4",
      "title": "Keyboard bindings to queued input",
      "rank": 4,
      "parts": [
        {
          "diagram": "surface",
          "whole": false,
          "lines": [
            16,
            24
          ]
        },
        {
          "diagram": "io",
          "whole": false,
          "lines": [
            18
          ]
        }
      ],
      "rationale": "Surface's keyboard branch hides a state machine, not simply an encoder call. src/Surface.zig distinguishes active key tables, partial sequences, queued writes, consumed release events, and sequence flush versus drop. Encoding snapshots terminal-dependent options under the shared lock, then produces independently owned write requests. queueIo transfers or destroys those requests according to readonly policy; src/termio/mailbox.zig supplies bounded delivery and backpressure. This is the most local candidate, with one queue boundary completing the outgoing-input story.",
      "leftOut": "Mouse reporting, clipboard/paste handling, IME callbacks, binding-action implementations, and backend write completion remain external. Readonly is specifically the Surface write gate, not a claim that protocol replies through Termio are suppressed."
    }
  ]
}
```
````
