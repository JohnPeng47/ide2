# Ghostty · step 4 canvas · Centrality vs gap · Astra/high · sample 3

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 2 · Focus variants · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/f6e18708-7f05-49de-9ee2-b95983d9c73b.json) · Cell `49732d2a-a0a9-4996-a62e-098f76ed993e:1:alternative`

Pinned prompt **Ghostty candidate A · Centrality vs gap** (v1).

## Saved report

````
# Candidate A's

Three candidates isolate different connected paths: output-to-frame synchronization, keyboard-to-PTY writes, and asynchronous search. The first ranks highest because it explains the central producer/consumer boundary while exposing mechanisms hidden by the current snapshot summary. Verified against the pinned checkout using Surface, Termio, Exec, renderer and search sources. Ownership relationships checked here hold; important refinements are that RenderState updates have locked beginUpdate and unlocked endUpdate phases, and renderer.updateFrame can also mutate terminal state under the lock—it is not a purely read-only consumer.

| Rank | ID | Title | Parts |
|---|---|---|---|
| 1 | A1 | Output-to-frame handoff | `exec`: L19 POSIX: ReadThread.threadMainPosix() owns Pipeline<br>`io`: L23 processOutput(bytes): lock borrowed renderer_state.mutex<br>`surface`: L30 renderer_state: owned renderer.State shared-access bridge; L37 Wakeup -> renderer.updateFrame()/drawFrame(); visibility gates work<br>`renderer`: L3 terminal_state: owned terminal.RenderState snapshot; L8 updateFrame(shared renderer.State) |
| 2 | A2 | Keyboard-to-PTY writes | `surface`: L16 keyboard: Keyboard; pressed_key; last_binding_trigger; L24 queueIo(): ownership-transferring outgoing message gate; L29 > drains io.mailbox; backend writes; synchronized-output timeout<br>`io`: L18 mailbox: owned termio.Mailbox<br>`exec`: L15 write_stream / write_queue / write_pool |
| 3 | A3 | Asynchronous terminal search | `surface`: L40 search: optional owned Surface.Search<br>`renderer`: L6 Search match/highlight data received through renderer mailbox |

## 1. A1 · Output-to-frame handoff

**Rationale.** Connects the POSIX gather/parse pipeline, Termio.processOutput, shared renderer.State, renderer wakeups and frame snapshot construction. The canvas omits batch ownership during parsing, bounded backpressure, demand/handoff scheduling, synchronized-output gating, dirty-state consumption and the beginUpdate/endUpdate split. Exec.zig, Termio.zig, renderer/State.zig, renderer/Thread.zig, renderer/generic.zig and terminal/render.zig verify this chain. This deliberately cross-diagram selection explains how sustained terminal output becomes renderable state without starving snapshot acquisition.

**Left out.** Subprocess startup, Windows reads, protocol-handler internals, compression scheduling, font-grid management and GPU drawing resources. These remain named boundaries; including them would dilute the synchronization and frame-preparation story.

## 2. A2 · Keyboard-to-PTY writes

**Rationale.** Follows keyboard state through binding resolution, mode-aware encoding, the readonly gate, the Termio mailbox and worker-side backend writes. Surface.zig verifies sequence buffering, consumed-release suppression and small-versus-allocated WriteReq creation. Termio.zig and termio/Thread.zig establish queue delivery and message cleanup; Exec.zig copies bytes into pooled asynchronous write requests and returns requests on completion. Projection would clarify the distinction between consuming a binding, dropping a readonly write and transferring encoded-buffer ownership. It stays centered on Surface input while including the downstream machinery necessary to explain actual delivery.

**Left out.** Mouse reporting, clipboard/IME paste, the full action catalogue, PTY reads and process startup. Terminal modes remain an external encoding dependency. Resize, selection-scroll timers and broader IO worker lifecycle are excluded rather than expanding the entire worker.

## 3. A3 · Asynchronous terminal search

**Rationale.** Expands one tightly bounded owned subsystem and its highlight destination. The current summary hides needle replacement, incremental tick/feed progress, refresh-driven rescanning, screen-generation validation, selection navigation and notification deduplication. terminal/search/Thread.zig and terminal/search/terminal.zig verify those relationships. Surface.searchCallback_ clones callback data into owned arenas; renderer/Thread.zig replaces highlight payloads and frees previous arenas. This candidate offers greater locality than the first two while still exposing a complete worker-to-consumer ownership boundary.

**Left out.** General terminal storage, compression internals, renderer frame construction and App/runtime UI dispatch. Borrowed terminal access and outgoing count/index messages remain annotated external boundaries. Search highlights are not conflated with Screen.selection.

## Raw selection

```json
{
  "explanation": "Three candidates isolate different connected paths: output-to-frame synchronization, keyboard-to-PTY writes, and asynchronous search. The first ranks highest because it explains the central producer/consumer boundary while exposing mechanisms hidden by the current snapshot summary. Verified against the pinned checkout using Surface, Termio, Exec, renderer and search sources. Ownership relationships checked here hold; important refinements are that RenderState updates have locked beginUpdate and unlocked endUpdate phases, and renderer.updateFrame can also mutate terminal state under the lock—it is not a purely read-only consumer.",
  "candidates": [
    {
      "id": "A1",
      "title": "Output-to-frame handoff",
      "rank": 1,
      "parts": [
        {
          "diagram": "exec",
          "whole": false,
          "lines": [
            19
          ]
        },
        {
          "diagram": "io",
          "whole": false,
          "lines": [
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
            8
          ]
        }
      ],
      "rationale": "Connects the POSIX gather/parse pipeline, Termio.processOutput, shared renderer.State, renderer wakeups and frame snapshot construction. The canvas omits batch ownership during parsing, bounded backpressure, demand/handoff scheduling, synchronized-output gating, dirty-state consumption and the beginUpdate/endUpdate split. Exec.zig, Termio.zig, renderer/State.zig, renderer/Thread.zig, renderer/generic.zig and terminal/render.zig verify this chain. This deliberately cross-diagram selection explains how sustained terminal output becomes renderable state without starving snapshot acquisition.",
      "leftOut": "Subprocess startup, Windows reads, protocol-handler internals, compression scheduling, font-grid management and GPU drawing resources. These remain named boundaries; including them would dilute the synchronization and frame-preparation story."
    },
    {
      "id": "A2",
      "title": "Keyboard-to-PTY writes",
      "rank": 2,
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
      "rationale": "Follows keyboard state through binding resolution, mode-aware encoding, the readonly gate, the Termio mailbox and worker-side backend writes. Surface.zig verifies sequence buffering, consumed-release suppression and small-versus-allocated WriteReq creation. Termio.zig and termio/Thread.zig establish queue delivery and message cleanup; Exec.zig copies bytes into pooled asynchronous write requests and returns requests on completion. Projection would clarify the distinction between consuming a binding, dropping a readonly write and transferring encoded-buffer ownership. It stays centered on Surface input while including the downstream machinery necessary to explain actual delivery.",
      "leftOut": "Mouse reporting, clipboard/IME paste, the full action catalogue, PTY reads and process startup. Terminal modes remain an external encoding dependency. Resize, selection-scroll timers and broader IO worker lifecycle are excluded rather than expanding the entire worker."
    },
    {
      "id": "A3",
      "title": "Asynchronous terminal search",
      "rank": 3,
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
      "rationale": "Expands one tightly bounded owned subsystem and its highlight destination. The current summary hides needle replacement, incremental tick/feed progress, refresh-driven rescanning, screen-generation validation, selection navigation and notification deduplication. terminal/search/Thread.zig and terminal/search/terminal.zig verify those relationships. Surface.searchCallback_ clones callback data into owned arenas; renderer/Thread.zig replaces highlight payloads and frees previous arenas. This candidate offers greater locality than the first two while still exposing a complete worker-to-consumer ownership boundary.",
      "leftOut": "General terminal storage, compression internals, renderer frame construction and App/runtime UI dispatch. Borrowed terminal access and outgoing count/index messages remain annotated external boundaries. Search highlights are not conflated with Screen.selection."
    }
  ]
}
```
````
