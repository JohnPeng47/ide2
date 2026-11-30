# Ghostty · step 3 canvas · Importance first · Astra/high · sample 4

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 2 · Focus variants · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/71b532a7-77b1-4374-8b29-72c0fc3afbea.json) · Cell `a1b59284-870e-4f1b-a60f-dff9d2dbdd2c:1:alternative`

Pinned prompt **Ghostty candidate A · Importance first** (v1).

## Saved report

````
# Candidate A's

Three independently usable scopes are ranked below: incoming output through frame preparation, screen storage and its invariants, and outgoing keyboard input. The first ranks highest because it connects the core processing stages while exposing otherwise hidden thread, locking and snapshot boundaries. Checked the selected relationships against commit ea8b12a8a9894b5259c441eadd8f6f0c65e215af; the checkout remains unchanged. No selected containment relationship required correction. Two source-backed qualifications matter for projection: mailbox backpressure can temporarily release the shared mutex, and renderer.updateFrame() can mutate terminal state under that mutex rather than only read it.

| Rank | ID | Title | Parts |
|---|---|---|---|
| 1 | A1 | PTY Output to Frame Data | `exec`: L18 read_thread + quit pipe + read fd<br>`io`: L6 terminal_stream: terminal.Stream(StreamHandler); L16 terminal: terminal.Terminal [screen storage expanded below]; L23 processOutput(bytes): lock borrowed renderer_state.mutex<br>`surface`: L30 renderer_state: owned renderer.State shared-access bridge<br>`renderer`: L3 terminal_state: owned terminal.RenderState snapshot; L8 updateFrame(shared renderer.State) |
| 2 | A2 | Screen Storage and Stable Locations | `terminal`: L3 screens: ScreenSet (src/terminal/ScreenSet.zig); L20 compress(.incremental): delegates to screens.get(.primary).pages<br>`screen`: L3 pages: PageList; owns this screen's rows and history; L5 cursor: Cursor; L16 selection: ?Selection; tracked bounds in this screen's PageList; L23 no_scrollback: disables history despite PageList minimum capacity<br>`page-storage` (whole) |
| 3 | A3 | Keyboard Input to PTY Writes | `surface`: L16 keyboard: Keyboard; pressed_key; last_binding_trigger; L24 queueIo(): ownership-transferring outgoing message gate; L27 io_thread: owned termio.Thread; io_thr: worker handle<br>`io`: L18 mailbox: owned termio.Mailbox<br>`exec`: L15 write_stream / write_queue / write_pool |

## 1. A1 · PTY Output to Frame Data

**Rationale.** Follow one connected path: Exec's read pipeline supplies batches to Termio.processOutput(), the retained stream parser dispatches mutations into Termio's terminal, and renderer.updateFrame() prepares renderer-owned frame data. Expansion would expose bounded-buffer ownership, gather/parse concurrency, parser state across batches, deferred reply notifications, demand-based mutex handoff, and beginUpdate()/endUpdate() work separation. Sources include src/termio/Exec.zig, src/termio/Termio.zig, src/termio/stream_handler.zig, src/renderer/State.zig and src/renderer/generic.zig. This deliberately trades locality for a coherent cross-thread explanation; protocol-specific handlers remain summaries.

**Left out.** Subprocess launch and exit, outgoing write execution, screen/page implementation, font-grid management and GPU draw submission. Renderer-thread scheduling and host UI dispatch remain named outside endpoints rather than additional selected subsystems.

## 2. A2 · Screen Storage and Stable Locations

**Rationale.** Center the projection on PageList, with its owning ScreenSet/Screen chain and the cursor and selection that reference its storage. The important hidden mechanisms are growth and recycling, resize/reflow, tracked-pin relocation, viewport preservation, allocation provenance, and resident/compressed transitions. These explain how terminal contents and logical locations survive storage changes. Terminal.compress() provides the primary-screen-only entry point. Sources include src/terminal/ScreenSet.zig, src/terminal/Screen.zig, src/terminal/PageList.zig, src/terminal/Terminal.zig and src/terminal/compress/Page.zig. This is the most local candidate, with ownership and reference users surrounding one storage subsystem.

**Left out.** Escape parsing, terminal editing-command enumeration, renderer snapshots and the compression scheduler itself. Saved-cursor semantics, charset mapping and Kitty graphics are excluded to keep the focus on page-backed content and tracked locations.

## 3. A3 · Keyboard Input to PTY Writes

**Rationale.** Connect Surface keyboard state and binding resolution to mode-aware encoding, ownership-transferring queueIo(), the Termio-owned mailbox, its IO-worker consumer and Exec's asynchronous write resources. Expansion would clarify sequence buffering and flush/drop decisions, small versus allocated messages, readonly cleanup, bounded-mailbox backpressure, linefeed conversion and pointer-stable pooled requests retained until write completion. Sources include src/Surface.zig, src/termio/mailbox.zig, src/termio/Thread.zig and src/termio/Exec.zig. The scope stays centered on Surface input while following ownership across the two necessary downstream boundaries; worker timers remain summaries.

**Left out.** Mouse reporting, clipboard/paste and IME callbacks, protocol-generated replies, PTY reads and subprocess lifecycle. Terminal encoding modes and the shared mutex are outside dependencies; binding actions are outcomes, not an invitation to expand every UI action.

## Raw selection

```json
{
  "explanation": "Three independently usable scopes are ranked below: incoming output through frame preparation, screen storage and its invariants, and outgoing keyboard input. The first ranks highest because it connects the core processing stages while exposing otherwise hidden thread, locking and snapshot boundaries. Checked the selected relationships against commit ea8b12a8a9894b5259c441eadd8f6f0c65e215af; the checkout remains unchanged. No selected containment relationship required correction. Two source-backed qualifications matter for projection: mailbox backpressure can temporarily release the shared mutex, and renderer.updateFrame() can mutate terminal state under that mutex rather than only read it.",
  "candidates": [
    {
      "id": "A1",
      "title": "PTY Output to Frame Data",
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
      "rationale": "Follow one connected path: Exec's read pipeline supplies batches to Termio.processOutput(), the retained stream parser dispatches mutations into Termio's terminal, and renderer.updateFrame() prepares renderer-owned frame data. Expansion would expose bounded-buffer ownership, gather/parse concurrency, parser state across batches, deferred reply notifications, demand-based mutex handoff, and beginUpdate()/endUpdate() work separation. Sources include src/termio/Exec.zig, src/termio/Termio.zig, src/termio/stream_handler.zig, src/renderer/State.zig and src/renderer/generic.zig. This deliberately trades locality for a coherent cross-thread explanation; protocol-specific handlers remain summaries.",
      "leftOut": "Subprocess launch and exit, outgoing write execution, screen/page implementation, font-grid management and GPU draw submission. Renderer-thread scheduling and host UI dispatch remain named outside endpoints rather than additional selected subsystems."
    },
    {
      "id": "A2",
      "title": "Screen Storage and Stable Locations",
      "rank": 2,
      "parts": [
        {
          "diagram": "terminal",
          "whole": false,
          "lines": [
            3,
            20
          ]
        },
        {
          "diagram": "screen",
          "whole": false,
          "lines": [
            3,
            5,
            16,
            23
          ]
        },
        {
          "diagram": "page-storage",
          "whole": true,
          "lines": []
        }
      ],
      "rationale": "Center the projection on PageList, with its owning ScreenSet/Screen chain and the cursor and selection that reference its storage. The important hidden mechanisms are growth and recycling, resize/reflow, tracked-pin relocation, viewport preservation, allocation provenance, and resident/compressed transitions. These explain how terminal contents and logical locations survive storage changes. Terminal.compress() provides the primary-screen-only entry point. Sources include src/terminal/ScreenSet.zig, src/terminal/Screen.zig, src/terminal/PageList.zig, src/terminal/Terminal.zig and src/terminal/compress/Page.zig. This is the most local candidate, with ownership and reference users surrounding one storage subsystem.",
      "leftOut": "Escape parsing, terminal editing-command enumeration, renderer snapshots and the compression scheduler itself. Saved-cursor semantics, charset mapping and Kitty graphics are excluded to keep the focus on page-backed content and tracked locations."
    },
    {
      "id": "A3",
      "title": "Keyboard Input to PTY Writes",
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
      "rationale": "Connect Surface keyboard state and binding resolution to mode-aware encoding, ownership-transferring queueIo(), the Termio-owned mailbox, its IO-worker consumer and Exec's asynchronous write resources. Expansion would clarify sequence buffering and flush/drop decisions, small versus allocated messages, readonly cleanup, bounded-mailbox backpressure, linefeed conversion and pointer-stable pooled requests retained until write completion. Sources include src/Surface.zig, src/termio/mailbox.zig, src/termio/Thread.zig and src/termio/Exec.zig. The scope stays centered on Surface input while following ownership across the two necessary downstream boundaries; worker timers remain summaries.",
      "leftOut": "Mouse reporting, clipboard/paste and IME callbacks, protocol-generated replies, PTY reads and subprocess lifecycle. Terminal encoding modes and the shared mutex are outside dependencies; binding actions are outcomes, not an invitation to expand every UI action."
    }
  ]
}
```
````
