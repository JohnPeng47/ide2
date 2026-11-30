# Ghostty · step 3 canvas · Centrality vs gap · Astra/high · sample 1

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 2 · Focus variants · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/e352992a-05b3-4131-9d74-85fde6721c96.json) · Cell `49732d2a-a0a9-4996-a62e-098f76ed993e:1:alternative`

Pinned prompt **Ghostty candidate A · Centrality vs gap** (v1).

## Saved report

````
# Candidate A's

Verified the selected relationships against the pinned checkout. The candidates cover output-to-snapshot synchronization, page-storage evolution, keyboard-to-PTY delivery, and asynchronous search. Output-to-snapshot ranks first because it connects the core execution path while exposing concurrency boundaries that the canvas only sketches. Source checks also qualify that sketch: PTY parsing runs on the reader thread, distinct from the IO mailbox worker; renderer.updateFrame() can mutate terminal state under the shared lock, and snapshot completion continues after unlocking. No ownership reversals were found in the selected scopes.

| Rank | ID | Title | Parts |
|---|---|---|---|
| 1 | A1 | PTY Output to Frame Snapshot | `exec`: L18 read_thread + quit pipe + read fd<br>`io`: L6 terminal_stream: terminal.Stream(StreamHandler); L23 processOutput(bytes): lock borrowed renderer_state.mutex<br>`surface`: L30 renderer_state: owned renderer.State shared-access bridge<br>`renderer`: L3 terminal_state: owned terminal.RenderState snapshot; L8 updateFrame(shared renderer.State) |
| 2 | A2 | Scrollback Storage and Stable Locations | `page-storage` (whole)<br>`screen`: L12 page_pin / page_row / page_cell: references into pages; L16 selection: ?Selection; tracked bounds in this screen's PageList<br>`terminal`: L19 > RenderState snapshot and copied search data, not ownership |
| 3 | A3 | Keyboard Events to PTY Writes | `surface`: L16 keyboard: Keyboard; pressed_key; last_binding_trigger; L24 queueIo(): ownership-transferring outgoing message gate; L29 > drains io.mailbox; backend writes; synchronized-output timeout<br>`io`: L18 mailbox: owned termio.Mailbox<br>`exec`: L15 write_stream / write_queue / write_pool |
| 4 | A4 | Asynchronous Search and Highlight Delivery | `surface`: L40 search: optional owned Surface.Search<br>`renderer`: L6 Search match/highlight data received through renderer mailbox |

## 1. A1 · PTY Output to Frame Snapshot

**Rationale.** Exposes the central pipeline: bounded PTY gathering, reader-thread parsing, persistent parser state, emulator mutation, demand-aware lock handoff, and renderer snapshot acquisition. The missing distinctions are buffer ownership during parsing, backpressure versus terminal locking, synchronized-output suppression, and beginUpdate()/endUpdate() splitting work across the lock boundary. Although this spans four diagrams, every part participates in one data path. Verified in src/termio/Exec.zig, src/termio/Termio.zig, src/renderer/State.zig, src/renderer/generic.zig and src/terminal/render.zig.

**Left out.** Subprocess startup, outgoing writes, terminal storage internals, GPU submission and renderer scheduling. These remain named boundaries rather than turning a synchronization-focused projection into the entire terminal.

## 2. A2 · Scrollback Storage and Stable Locations

**Rationale.** The storage composition is already detailed, but its operating rules remain hidden: growth and reclamation, resize/reflow, tracked-location maintenance, compression continuation, and restoring versus independently decoding a page. Screen cursor references and selection bounds provide concrete consumers of those rules; Terminal.compress() establishes primary-screen scope. Source confirms that selection replacement preserves reused pins, and pagePreservingState() still requires exclusive access. This is a mostly local storage projection with two small ownership and call-site connections, verified in src/terminal/PageList.zig, src/terminal/Screen.zig and src/terminal/Terminal.zig.

**Left out.** Terminal editing semantics, screen switching, cursor styling, image storage and the renderer compression scheduler. The projection explains storage operations and their location invariants, not every producer or consumer of terminal content.

## 3. A3 · Keyboard Events to PTY Writes

**Rationale.** Expands the understated input state machine: binding precedence, active tables, sequence buffering, consumed-release suppression, mode-aware encoding, and ownership transfer through queueIo(). The same path continues through the Termio-owned mailbox to worker-local asynchronous writes. Particularly useful boundaries are readonly rejection with cleanup, allocated-message release after backend copying, and pooled write buffers retained until completion. This balances a Surface-centered selection with the two downstream components needed to explain delivery, verified in src/Surface.zig, src/termio/Thread.zig, src/termio/Termio.zig and src/termio/Exec.zig.

**Left out.** Clipboard and IME callbacks, mouse encoding, individual binding-action implementations, PTY reads and process lifecycle. Terminal modes and configuration remain external encoding inputs; unrelated IO timers are excluded by selecting only the mailbox-drain node.

## 4. A4 · Asynchronous Search and Highlight Delivery

**Rationale.** Makes a compact but largely unexplained subsystem understandable: worker lifetime, incremental search progress, locked data feeding versus searching copied data, refresh invalidation, selected-match tracking and notification differencing. Surface.searchCallback_() joins the worker to renderer-owned highlight payloads by cloning matches into message arenas, while counts and indices take the separate Surface-mailbox route. This is the most localized candidate, verified in src/Surface.zig, src/terminal/search/Thread.zig and src/renderer/generic.zig.

**Left out.** General renderer frame construction, page-storage implementation and runtime search UI. Their entry points remain annotated boundaries. Search is less central than terminal IO and storage, so this otherwise cohesive projection ranks fourth.

## Raw selection

```json
{
  "explanation": "Verified the selected relationships against the pinned checkout. The candidates cover output-to-snapshot synchronization, page-storage evolution, keyboard-to-PTY delivery, and asynchronous search. Output-to-snapshot ranks first because it connects the core execution path while exposing concurrency boundaries that the canvas only sketches. Source checks also qualify that sketch: PTY parsing runs on the reader thread, distinct from the IO mailbox worker; renderer.updateFrame() can mutate terminal state under the shared lock, and snapshot completion continues after unlocking. No ownership reversals were found in the selected scopes.",
  "candidates": [
    {
      "id": "A1",
      "title": "PTY Output to Frame Snapshot",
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
            23
          ]
        },
        {
          "diagram": "surface",
          "whole": false,
          "lines": [
            30
          ]
        },
        {
          "diagram": "renderer",
          "whole": false,
          "lines": [
            3,
            8
          ]
        }
      ],
      "rationale": "Exposes the central pipeline: bounded PTY gathering, reader-thread parsing, persistent parser state, emulator mutation, demand-aware lock handoff, and renderer snapshot acquisition. The missing distinctions are buffer ownership during parsing, backpressure versus terminal locking, synchronized-output suppression, and beginUpdate()/endUpdate() splitting work across the lock boundary. Although this spans four diagrams, every part participates in one data path. Verified in src/termio/Exec.zig, src/termio/Termio.zig, src/renderer/State.zig, src/renderer/generic.zig and src/terminal/render.zig.",
      "leftOut": "Subprocess startup, outgoing writes, terminal storage internals, GPU submission and renderer scheduling. These remain named boundaries rather than turning a synchronization-focused projection into the entire terminal."
    },
    {
      "id": "A2",
      "title": "Scrollback Storage and Stable Locations",
      "rank": 2,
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
            12,
            16
          ]
        },
        {
          "diagram": "terminal",
          "whole": false,
          "lines": [
            19
          ]
        }
      ],
      "rationale": "The storage composition is already detailed, but its operating rules remain hidden: growth and reclamation, resize/reflow, tracked-location maintenance, compression continuation, and restoring versus independently decoding a page. Screen cursor references and selection bounds provide concrete consumers of those rules; Terminal.compress() establishes primary-screen scope. Source confirms that selection replacement preserves reused pins, and pagePreservingState() still requires exclusive access. This is a mostly local storage projection with two small ownership and call-site connections, verified in src/terminal/PageList.zig, src/terminal/Screen.zig and src/terminal/Terminal.zig.",
      "leftOut": "Terminal editing semantics, screen switching, cursor styling, image storage and the renderer compression scheduler. The projection explains storage operations and their location invariants, not every producer or consumer of terminal content."
    },
    {
      "id": "A3",
      "title": "Keyboard Events to PTY Writes",
      "rank": 3,
      "parts": [
        {
          "diagram": "surface",
          "whole": false,
          "lines": [
            16,
            24,
            29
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
      "rationale": "Expands the understated input state machine: binding precedence, active tables, sequence buffering, consumed-release suppression, mode-aware encoding, and ownership transfer through queueIo(). The same path continues through the Termio-owned mailbox to worker-local asynchronous writes. Particularly useful boundaries are readonly rejection with cleanup, allocated-message release after backend copying, and pooled write buffers retained until completion. This balances a Surface-centered selection with the two downstream components needed to explain delivery, verified in src/Surface.zig, src/termio/Thread.zig, src/termio/Termio.zig and src/termio/Exec.zig.",
      "leftOut": "Clipboard and IME callbacks, mouse encoding, individual binding-action implementations, PTY reads and process lifecycle. Terminal modes and configuration remain external encoding inputs; unrelated IO timers are excluded by selecting only the mailbox-drain node."
    },
    {
      "id": "A4",
      "title": "Asynchronous Search and Highlight Delivery",
      "rank": 4,
      "parts": [
        {
          "diagram": "surface",
          "whole": false,
          "lines": [
            40
          ]
        },
        {
          "diagram": "renderer",
          "whole": false,
          "lines": [
            6
          ]
        }
      ],
      "rationale": "Makes a compact but largely unexplained subsystem understandable: worker lifetime, incremental search progress, locked data feeding versus searching copied data, refresh invalidation, selected-match tracking and notification differencing. Surface.searchCallback_() joins the worker to renderer-owned highlight payloads by cloning matches into message arenas, while counts and indices take the separate Surface-mailbox route. This is the most localized candidate, verified in src/Surface.zig, src/terminal/search/Thread.zig and src/renderer/generic.zig.",
      "leftOut": "General renderer frame construction, page-storage implementation and runtime search UI. Their entry points remain annotated boundaries. Search is less central than terminal IO and storage, so this otherwise cohesive projection ranks fourth."
    }
  ]
}
```
````
