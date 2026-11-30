# Ghostty · step 4 canvas · Importance first · Astra/high · sample 1

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 2 · Focus variants · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/a1441eb4-8170-4f34-9d98-0eb9a1ef145d.json) · Cell `a1b59284-870e-4f1b-a60f-dff9d2dbdd2c:1:alternative`

Pinned prompt **Ghostty candidate A · Importance first** (v1).

## Saved report

````
# Candidate A's

The candidates cover three distinct core paths: incoming output to frame preparation, scrollback storage and residency, and keyboard input to asynchronous PTY writes. Rank 1 connects the most important execution boundaries and explains how rendering remains responsive during sustained output. Selected relationships were checked against the pinned checkout; no ownership reversal was needed. Two source-backed qualifications matter: StreamHandler can temporarily release the shared mutex around blocking mailbox sends, and renderer.updateFrame() can modify terminal state under that mutex rather than merely read it. The checkout was left unchanged.

| Rank | ID | Title | Parts |
|---|---|---|---|
| 1 | A1 | PTY output to frame preparation | `exec`: L18 read_thread + quit pipe + read fd<br>`io`: L6 terminal_stream: terminal.Stream(StreamHandler); L16 terminal: terminal.Terminal [screen storage expanded below]; L23 processOutput(bytes): lock borrowed renderer_state.mutex<br>`surface`: L30 renderer_state: owned renderer.State shared-access bridge<br>`renderer`: L3 terminal_state: owned terminal.RenderState snapshot; L8 updateFrame(shared renderer.State) |
| 2 | A2 | Scrollback storage and residency | `surface`: L38 Compression scheduler -> io.terminal incremental scrollback compression<br>`terminal`: L20 compress(.incremental): delegates to screens.get(.primary).pages<br>`page-storage` (whole)<br>`page-layout` (whole)<br>`compressed-page` (whole) |
| 3 | A3 | Keyboard dispatch and PTY writes | `surface`: L16 keyboard: Keyboard; pressed_key; last_binding_trigger; L24 queueIo(): ownership-transferring outgoing message gate; L27 io_thread: owned termio.Thread; io_thr: worker handle<br>`io`: L18 mailbox: owned termio.Mailbox<br>`exec`: L15 write_stream / write_queue / write_pool |

## 1. A1 · PTY output to frame preparation

**Rationale.** Connects the reader-owned Pipeline to Termio.processOutput(), persistent stream parsing, terminal mutation and renderer snapshot acquisition. Expansion would expose batch ownership, bounded backpressure, parser state across reads, reply notifications and demand-based mutex handoff. The renderer side would distinguish beginUpdate() under the lock from endUpdate() and cell preparation afterward, including synchronized-output suppression. Verified in src/termio/Exec.zig, src/termio/Termio.zig, src/termio/stream_handler.zig, src/terminal/stream.zig, src/renderer/State.zig and src/renderer/generic.zig. This deliberately crosses components, but every selected part participates in one continuous data path.

**Left out.** Subprocess launch and exit handling, outgoing write machinery, detailed screen storage, GPU drawing and shared font services remain external boundaries. Protocol-specific handlers and the Windows reader stay brief rather than receiving equal expansion.

## 2. A2 · Scrollback storage and residency

**Rationale.** Centers on PageList ownership and its two page representations, with the actual scheduling entrance included. Expansion would connect offset-based rows, cells and managed data to retained mappings, allocation provenance, tracked locations and logical scrollback accounting. Ordered flows would explain incremental candidate selection, encode-before-decommit publication, restoration and non-mutating preserved-page reads. The scheduler adds activity-sensitive idle timing and nonblocking lock acquisition without pulling in rendering generally. Verified in src/renderer/Thread.zig, src/terminal/Terminal.zig, src/terminal/PageList.zig, src/terminal/page.zig and src/terminal/compress/Page.zig. This is the most storage-local candidate while still explaining who initiates reclamation.

**Left out.** Screen editing and selection policies, PTY parsing, renderer snapshots and search algorithms remain external consumers. Detailed reflow algorithms, codec internals and allocator tuning are secondary to ownership and residency transitions.

## 3. A3 · Keyboard dispatch and PTY writes

**Rationale.** Follows keyboard state through binding resolution, mode-aware encoding, the ownership-transferring queue gate and asynchronous backend writes. Important hidden steps include sequence buffering and flush/drop decisions, inner-to-outer key-table lookup, consumed-release suppression, allocated-message cleanup in readonly mode, mailbox backpressure and copying into stable pooled write requests. Completion returns each request to its pool; the write resources belong to worker-local Exec.ThreadData, not the Exec object itself. Verified in src/Surface.zig, src/termio/mailbox.zig, src/termio/Thread.zig, src/termio/Termio.zig and src/termio/Exec.zig. Surface anchors the scope, with only the downstream queue and write ownership selected.

**Left out.** Mouse reporting, paste and clipboard handling, IME presentation, individual binding actions, terminal-mode mutation and subprocess startup remain outside the selection. Resize, selection-scroll and synchronized-output timers within the selected IO-worker branch stay concise context.

## Raw selection

```json
{
  "explanation": "The candidates cover three distinct core paths: incoming output to frame preparation, scrollback storage and residency, and keyboard input to asynchronous PTY writes. Rank 1 connects the most important execution boundaries and explains how rendering remains responsive during sustained output. Selected relationships were checked against the pinned checkout; no ownership reversal was needed. Two source-backed qualifications matter: StreamHandler can temporarily release the shared mutex around blocking mailbox sends, and renderer.updateFrame() can modify terminal state under that mutex rather than merely read it. The checkout was left unchanged.",
  "candidates": [
    {
      "id": "A1",
      "title": "PTY output to frame preparation",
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
      "rationale": "Connects the reader-owned Pipeline to Termio.processOutput(), persistent stream parsing, terminal mutation and renderer snapshot acquisition. Expansion would expose batch ownership, bounded backpressure, parser state across reads, reply notifications and demand-based mutex handoff. The renderer side would distinguish beginUpdate() under the lock from endUpdate() and cell preparation afterward, including synchronized-output suppression. Verified in src/termio/Exec.zig, src/termio/Termio.zig, src/termio/stream_handler.zig, src/terminal/stream.zig, src/renderer/State.zig and src/renderer/generic.zig. This deliberately crosses components, but every selected part participates in one continuous data path.",
      "leftOut": "Subprocess launch and exit handling, outgoing write machinery, detailed screen storage, GPU drawing and shared font services remain external boundaries. Protocol-specific handlers and the Windows reader stay brief rather than receiving equal expansion."
    },
    {
      "id": "A2",
      "title": "Scrollback storage and residency",
      "rank": 2,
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
      "rationale": "Centers on PageList ownership and its two page representations, with the actual scheduling entrance included. Expansion would connect offset-based rows, cells and managed data to retained mappings, allocation provenance, tracked locations and logical scrollback accounting. Ordered flows would explain incremental candidate selection, encode-before-decommit publication, restoration and non-mutating preserved-page reads. The scheduler adds activity-sensitive idle timing and nonblocking lock acquisition without pulling in rendering generally. Verified in src/renderer/Thread.zig, src/terminal/Terminal.zig, src/terminal/PageList.zig, src/terminal/page.zig and src/terminal/compress/Page.zig. This is the most storage-local candidate while still explaining who initiates reclamation.",
      "leftOut": "Screen editing and selection policies, PTY parsing, renderer snapshots and search algorithms remain external consumers. Detailed reflow algorithms, codec internals and allocator tuning are secondary to ownership and residency transitions."
    },
    {
      "id": "A3",
      "title": "Keyboard dispatch and PTY writes",
      "rank": 3,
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
      "rationale": "Follows keyboard state through binding resolution, mode-aware encoding, the ownership-transferring queue gate and asynchronous backend writes. Important hidden steps include sequence buffering and flush/drop decisions, inner-to-outer key-table lookup, consumed-release suppression, allocated-message cleanup in readonly mode, mailbox backpressure and copying into stable pooled write requests. Completion returns each request to its pool; the write resources belong to worker-local Exec.ThreadData, not the Exec object itself. Verified in src/Surface.zig, src/termio/mailbox.zig, src/termio/Thread.zig, src/termio/Termio.zig and src/termio/Exec.zig. Surface anchors the scope, with only the downstream queue and write ownership selected.",
      "leftOut": "Mouse reporting, paste and clipboard handling, IME presentation, individual binding actions, terminal-mode mutation and subprocess startup remain outside the selection. Resize, selection-scroll and synchronized-output timers within the selected IO-worker branch stay concise context."
    }
  ]
}
```
````
