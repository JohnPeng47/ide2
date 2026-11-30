# Ghostty · step 4 canvas · Importance first · Astra/high · sample 4

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 2 · Focus variants · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/8fd5a59f-6bbc-4fb9-bfef-e893465618ce.json) · Cell `a1b59284-870e-4f1b-a60f-dff9d2dbdd2c:1:alternative`

Pinned prompt **Ghostty candidate A · Importance first** (v1).

## Saved report

````
# Candidate A's

Verified the selected relationships against the pinned checkout without modifying it. The candidates cover output-to-frame processing, screen mutation, scrollback residency, and keyboard-to-PTY writes. Output-to-frame ranks first because it connects the core execution path across threads while exposing backpressure, synchronization, and snapshot ownership. Source checks also establish qualifications for later projection: renderer.updateFrame() can mutate shared terminal state under the mutex; demand counters provide scheduling fairness, not data synchronization; resize is not an atomic transaction across PTY and both screens; and readonly filtering applies to Surface.queueIo(), not every protocol reply.

| Rank | ID | Title | Parts |
|---|---|---|---|
| 1 | A1 | PTY output to rendered frames | `exec`: L18 read_thread + quit pipe + read fd<br>`io`: L6 terminal_stream: terminal.Stream(StreamHandler); L16 terminal: terminal.Terminal [screen storage expanded below]; L23 processOutput(bytes): lock borrowed renderer_state.mutex<br>`surface`: L30 renderer_state: owned renderer.State shared-access bridge; L37 Wakeup -> renderer.updateFrame()/drawFrame(); visibility gates work<br>`renderer`: L3 terminal_state: owned terminal.RenderState snapshot; L4 font_shaper: owned font.Shaper; L5 Per-surface GPU frames, shaders, cells and images; L8 updateFrame(shared renderer.State); L11 drawFrame() -> selected Metal or OpenGL graphics implementation |
| 2 | A2 | Screen mutation and storage stability | `surface`: L14 size: renderer.Size (screen pixels, cells, padding); L27 io_thread: owned termio.Thread; io_thr: worker handle<br>`io`: L27 resize(): under the same shared mutex<br>`terminal`: L3 screens: ScreenSet (src/terminal/ScreenSet.zig); L12 rows / cols / width_px / height_px; title / pwd; L16 Editing, screen switching, scrolling and resize operations<br>`screen`: L3 pages: PageList; owns this screen's rows and history; L5 cursor: Cursor; L14 saved_cursor: ?SavedCursor; saved values, not a second page cursor; L16 selection: ?Selection; tracked bounds in this screen's PageList; L23 no_scrollback: disables history despite PageList minimum capacity<br>`page-storage`: L3 pages: doubly linked List; oldest history -> active bottom; L17 pool: MemoryPool; allocation infrastructure, not another content list; L20 tracked_pins: PinSet; updates registered locations when storage moves; L22 viewport: active / top / pin; viewport_pin + cached row offset; L23 cols / rows / total_rows / limits; page_size: logical raw mapping bytes; L25 page_serial / page_serial_epoch: reject stale storage references; L26 grow_hints / recycle_node: capacity hints and in-progress reflow reuse |
| 3 | A3 | Scrollback residency and compression | `surface`: L38 Compression scheduler -> io.terminal incremental scrollback compression<br>`terminal`: L20 compress(.incremental): delegates to screens.get(.primary).pages<br>`page-storage` (whole)<br>`page-layout` (whole)<br>`compressed-page` (whole) |
| 4 | A4 | Keyboard input to PTY writes | `surface`: L16 keyboard: Keyboard; pressed_key; last_binding_trigger; L24 queueIo(): ownership-transferring outgoing message gate; L27 io_thread: owned termio.Thread; io_thr: worker handle<br>`io`: L18 mailbox: owned termio.Mailbox<br>`exec`: L15 write_stream / write_queue / write_pool |

## 1. A1 · PTY output to rendered frames

**Rationale.** Connects PTY batch ownership to parser mutation, renderer wakeup, snapshot acquisition, shaping, and drawing. The existing canvas hides how bounded buffers apply backpressure, how batch-boundary handoff prevents renderer starvation, and how snapshot work separates locked terminal access from later frame preparation. src/termio/Exec.zig, src/termio/Termio.zig, src/renderer/State.zig, and src/renderer/generic.zig confirm this chain. This is the strongest cross-component candidate: each selected part participates in the same output-to-frame path. Protocol-specific handlers and platform-specific reading remain secondary summaries.

**Left out.** Subprocess launch, outgoing writes, search, compression scheduling, font-grid replacement, and application services. These are adjacent dependencies or independent operations rather than necessary expansions of the incoming-output path.

## 2. A2 · Screen mutation and storage stability

**Rationale.** Uses resize as the main trace through screen ownership, reflow, tracked locations, and cursor reconstruction, with scrolling and screen switching as related mutations. src/termio/Termio.zig confirms that PTY notification and emulator resize share the parsing mutex. src/terminal/Terminal.zig distinguishes primary reflow from alternate-screen resizing and implements replacement or fallback after alternate-screen failure. src/terminal/Screen.zig temporarily tracks the saved cursor and rebuilds page-local cursor references after PageList.resize(). The scope spans several diagrams but remains anchored in one question: how terminal locations remain meaningful when storage changes.

**Left out.** Font resolution and font-size acquisition, GPU resize handling, keyboard and mouse event interpretation, image protocols, and compression scheduling. Compressed-node access remains part of the selected storage representation, but codec internals are outside this candidate.

## 3. A3 · Scrollback residency and compression

**Rationale.** Concentrates on the ownership and state transitions behind scrollback memory reclamation. The scheduler connects directly to primary-screen compression, PageList candidate selection, retained mappings, and restoration or independent decoding. src/renderer/Thread.zig shows activity-token-based scheduling and nonblocking lock attempts; src/terminal/PageList.zig and src/terminal/compress/Page.zig confirm candidate construction, strict decommit before publication, and representation-preserving reads. Projection would explain why complete Page metadata must survive alongside encoded bytes, why pool provenance is independent of residency, and why compression does not enlarge the logical scrollback budget. This is the most storage-local candidate.

**Left out.** PTY processing, frame construction, search execution, screen editing and reflow algorithms, and application services. Search and rendering may appear only as external consumers of page access; LZ4 internals need not become a separate algorithm survey.

## 4. A4 · Keyboard input to PTY writes

**Rationale.** Follows binding resolution and key-sequence state through mode-aware encoding, ownership-transferring messages, mailbox draining, and asynchronous backend writes. src/Surface.zig confirms binding precedence, locked encoding-option capture, small versus allocated write requests, and readonly disposal. src/termio/Thread.zig and src/termio/Exec.zig show that allocated message bytes can be released after copying into worker-owned write buffers, which survive until completion. This candidate balances a Surface-local input policy with the downstream lifetime boundaries needed to explain safe delivery; unrelated worker timers can stay summarized.

**Left out.** Mouse encoding, clipboard and paste protocols, IME callbacks, incoming PTY parsing, subprocess startup, and runtime action implementations. Terminal modes remain an annotated external dependency rather than expanding the entire emulator.

## Raw selection

```json
{
  "explanation": "Verified the selected relationships against the pinned checkout without modifying it. The candidates cover output-to-frame processing, screen mutation, scrollback residency, and keyboard-to-PTY writes. Output-to-frame ranks first because it connects the core execution path across threads while exposing backpressure, synchronization, and snapshot ownership. Source checks also establish qualifications for later projection: renderer.updateFrame() can mutate shared terminal state under the mutex; demand counters provide scheduling fairness, not data synchronization; resize is not an atomic transaction across PTY and both screens; and readonly filtering applies to Surface.queueIo(), not every protocol reply.",
  "candidates": [
    {
      "id": "A1",
      "title": "PTY output to rendered frames",
      "rank": 1,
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
            16,
            23
          ]
        },
        {
          "diagram": "surface",
          "whole": false,
          "lines": [
            30,
            37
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
        }
      ],
      "rationale": "Connects PTY batch ownership to parser mutation, renderer wakeup, snapshot acquisition, shaping, and drawing. The existing canvas hides how bounded buffers apply backpressure, how batch-boundary handoff prevents renderer starvation, and how snapshot work separates locked terminal access from later frame preparation. src/termio/Exec.zig, src/termio/Termio.zig, src/renderer/State.zig, and src/renderer/generic.zig confirm this chain. This is the strongest cross-component candidate: each selected part participates in the same output-to-frame path. Protocol-specific handlers and platform-specific reading remain secondary summaries.",
      "leftOut": "Subprocess launch, outgoing writes, search, compression scheduling, font-grid replacement, and application services. These are adjacent dependencies or independent operations rather than necessary expansions of the incoming-output path."
    },
    {
      "id": "A2",
      "title": "Screen mutation and storage stability",
      "rank": 2,
      "parts": [
        {
          "diagram": "surface",
          "whole": false,
          "lines": [
            14,
            27
          ]
        },
        {
          "diagram": "io",
          "whole": false,
          "lines": [
            27
          ]
        },
        {
          "diagram": "terminal",
          "whole": false,
          "lines": [
            3,
            12,
            16
          ]
        },
        {
          "diagram": "screen",
          "whole": false,
          "lines": [
            3,
            5,
            14,
            16,
            23
          ]
        },
        {
          "diagram": "page-storage",
          "whole": false,
          "lines": [
            3,
            17,
            20,
            22,
            23,
            25,
            26
          ]
        }
      ],
      "rationale": "Uses resize as the main trace through screen ownership, reflow, tracked locations, and cursor reconstruction, with scrolling and screen switching as related mutations. src/termio/Termio.zig confirms that PTY notification and emulator resize share the parsing mutex. src/terminal/Terminal.zig distinguishes primary reflow from alternate-screen resizing and implements replacement or fallback after alternate-screen failure. src/terminal/Screen.zig temporarily tracks the saved cursor and rebuilds page-local cursor references after PageList.resize(). The scope spans several diagrams but remains anchored in one question: how terminal locations remain meaningful when storage changes.",
      "leftOut": "Font resolution and font-size acquisition, GPU resize handling, keyboard and mouse event interpretation, image protocols, and compression scheduling. Compressed-node access remains part of the selected storage representation, but codec internals are outside this candidate."
    },
    {
      "id": "A3",
      "title": "Scrollback residency and compression",
      "rank": 3,
      "parts": [
        {
          "diagram": "surface",
          "whole": false,
          "lines": [
            38
          ]
        },
        {
          "diagram": "terminal",
          "whole": false,
          "lines": [
            20
          ]
        },
        {
          "diagram": "page-storage",
          "whole": true,
          "lines": []
        },
        {
          "diagram": "page-layout",
          "whole": true,
          "lines": []
        },
        {
          "diagram": "compressed-page",
          "whole": true,
          "lines": []
        }
      ],
      "rationale": "Concentrates on the ownership and state transitions behind scrollback memory reclamation. The scheduler connects directly to primary-screen compression, PageList candidate selection, retained mappings, and restoration or independent decoding. src/renderer/Thread.zig shows activity-token-based scheduling and nonblocking lock attempts; src/terminal/PageList.zig and src/terminal/compress/Page.zig confirm candidate construction, strict decommit before publication, and representation-preserving reads. Projection would explain why complete Page metadata must survive alongside encoded bytes, why pool provenance is independent of residency, and why compression does not enlarge the logical scrollback budget. This is the most storage-local candidate.",
      "leftOut": "PTY processing, frame construction, search execution, screen editing and reflow algorithms, and application services. Search and rendering may appear only as external consumers of page access; LZ4 internals need not become a separate algorithm survey."
    },
    {
      "id": "A4",
      "title": "Keyboard input to PTY writes",
      "rank": 4,
      "parts": [
        {
          "diagram": "surface",
          "whole": false,
          "lines": [
            16,
            24,
            27
          ]
        },
        {
          "diagram": "io",
          "whole": false,
          "lines": [
            18
          ]
        },
        {
          "diagram": "exec",
          "whole": false,
          "lines": [
            15
          ]
        }
      ],
      "rationale": "Follows binding resolution and key-sequence state through mode-aware encoding, ownership-transferring messages, mailbox draining, and asynchronous backend writes. src/Surface.zig confirms binding precedence, locked encoding-option capture, small versus allocated write requests, and readonly disposal. src/termio/Thread.zig and src/termio/Exec.zig show that allocated message bytes can be released after copying into worker-owned write buffers, which survive until completion. This candidate balances a Surface-local input policy with the downstream lifetime boundaries needed to explain safe delivery; unrelated worker timers can stay summarized.",
      "leftOut": "Mouse encoding, clipboard and paste protocols, IME callbacks, incoming PTY parsing, subprocess startup, and runtime action implementations. Terminal modes remain an annotated external dependency rather than expanding the entire emulator."
    }
  ]
}
```
````
