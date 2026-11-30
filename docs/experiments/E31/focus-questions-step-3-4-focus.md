# Ghostty · step 3 canvas · Reader's next questions · Astra/high · sample 4

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 2 · Focus variants · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/50966b8e-98c8-40e2-a151-1997a244ca84.json) · Cell `91337daa-f924-4955-acc0-f6418e948c1d:1:alternative`

Pinned prompt **Ghostty candidate A · Reader's next questions** (v1).

## Saved report

````
# Candidate A's

Verified the selected paths against checkout ea8b12a8a9894b5259c441eadd8f6f0c65e215af without modifying it. The candidates cover output-to-frame synchronization, keyboard-to-PTY delivery, scrollback residency, and asynchronous search. Rank 1 connects the busiest core path and exposes both buffer ownership and lock handoff. Source-grounded qualifications for projection: renderer.updateFrame() can mutate terminal state while locked, not merely copy it; readonly filtering belongs to Surface.queueIo(), not every PTY write; compression.Page owns encoded bytes while PageList retains responsibility for the mapping.

| Rank | ID | Title | Parts |
|---|---|---|---|
| 1 | A1 | PTY Output to Frame Snapshot | `exec`: L19 POSIX: ReadThread.threadMainPosix() owns Pipeline<br>`io`: L23 processOutput(bytes): lock borrowed renderer_state.mutex<br>`surface`: L30 renderer_state: owned renderer.State shared-access bridge<br>`renderer`: L3 terminal_state: owned terminal.RenderState snapshot; L8 updateFrame(shared renderer.State) |
| 2 | A2 | Keyboard Input to PTY Writes | `surface`: L16 keyboard: Keyboard; pressed_key; last_binding_trigger; L24 queueIo(): ownership-transferring outgoing message gate<br>`io`: L18 mailbox: owned termio.Mailbox<br>`exec`: L15 write_stream / write_queue / write_pool |
| 3 | A3 | Scrollback Compression and Residency | `page-storage`: L3 pages: doubly linked List; oldest history -> active bottom; L29 page_compression: IncrementalCompressionState<br>`terminal`: L20 compress(.incremental): delegates to screens.get(.primary).pages<br>`surface`: L38 Compression scheduler -> io.terminal incremental scrollback compression |
| 4 | A4 | Asynchronous Search and Highlight Delivery | `surface`: L40 search: optional owned Surface.Search<br>`renderer`: L6 Search match/highlight data received through renderer mailbox |

## 1. A1 · PTY Output to Frame Snapshot

**Rationale.** Follow POSIX gather buffers through processOutput(), shared renderer.State, and updateFrame(). Exec.zig and State.zig reveal two distinct synchronization boundaries: ring-slot ownership with backpressure, and terminal locking with bounded demand handoff. generic.zig and terminal/render.zig further split snapshot acquisition from deferred snapshot processing. These mechanisms explain how heavy output remains safe without starving frames. Although this spans four diagrams, every selected part lies on one producer-to-consumer path.

**Left out.** Exclude subprocess startup, Windows reading, protocol-handler internals, renderer scheduling, and GPU drawing. Treat them as external entry points or consumers; this scope ends at frame preparation rather than presentation.

## 2. A2 · Keyboard Input to PTY Writes

**Rationale.** Connect binding resolution and terminal-mode-aware encoding to queueIo(), the Termio mailbox, and worker-local asynchronous write resources. Surface.zig exposes sequence buffering and consumed-event decisions; mailbox.zig exposes full-queue handling that can temporarily release a supplied terminal mutex. Thread.zig and Exec.zig show allocated-message cleanup, copying into pooled write buffers, linefeed conversion, and completion-driven reclamation. This is a Surface-centered selection with the downstream ownership handoffs needed to explain when input becomes bytes.

**Left out.** Exclude mouse, clipboard, IME callbacks, the binding-action catalog, and unrelated IO timers. Terminal modes remain a borrowed encoding dependency. Protocol replies bypass the selected Surface gate and should not be described as blocked by readonly mode.

## 3. A3 · Scrollback Compression and Residency

**Rationale.** Center on PageList nodes and incremental compression, with the exact scheduling and delegation path that invokes them. PageList.zig hides important policy behind the summaries: candidate limits, serial-based continuation, verification passes, and publication only after compression and strict decommit succeed. compress/Page.zig distinguishes encoded-byte ownership from retained mappings and independent decoded copies; renderer/Thread.zig supplies idle scheduling and nonblocking lock attempts. This balances a local storage explanation with the small upstream chain needed to explain when transitions happen.

**Left out.** Exclude general resize/reflow, tracked-pin maintenance, selection, allocation-pool internals, and unrelated renderer work. Viewport and active-area pins are eligibility inputs, not an invitation to expand all scrolling behavior.

## 4. A4 · Asynchronous Search and Highlight Delivery

**Rationale.** Expand the owned Search worker and its renderer-facing results as one mostly local subsystem. terminal/search/Thread.zig interleaves incremental search ticks with mailbox work, feeds terminal data under the shared mutex, and diffs notifications against prior state. Surface.searchCallback_() clones highlight payloads into owned arenas before publishing them; renderer/Thread.zig replaces and releases received state. The projection can explain refresh, selection, cancellation, and payload lifetime without expanding the entire terminal or renderer.

**Left out.** Exclude App dispatch, host search UI, general frame construction, and page-storage implementation. Terminal access and Surface-addressed count/index messages remain annotated external relationships. Search-specific copied data and match tracking stay inside the selected worker scope.

## Raw selection

```json
{
  "explanation": "Verified the selected paths against checkout ea8b12a8a9894b5259c441eadd8f6f0c65e215af without modifying it. The candidates cover output-to-frame synchronization, keyboard-to-PTY delivery, scrollback residency, and asynchronous search. Rank 1 connects the busiest core path and exposes both buffer ownership and lock handoff. Source-grounded qualifications for projection: renderer.updateFrame() can mutate terminal state while locked, not merely copy it; readonly filtering belongs to Surface.queueIo(), not every PTY write; compression.Page owns encoded bytes while PageList retains responsibility for the mapping.",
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
      "rationale": "Follow POSIX gather buffers through processOutput(), shared renderer.State, and updateFrame(). Exec.zig and State.zig reveal two distinct synchronization boundaries: ring-slot ownership with backpressure, and terminal locking with bounded demand handoff. generic.zig and terminal/render.zig further split snapshot acquisition from deferred snapshot processing. These mechanisms explain how heavy output remains safe without starving frames. Although this spans four diagrams, every selected part lies on one producer-to-consumer path.",
      "leftOut": "Exclude subprocess startup, Windows reading, protocol-handler internals, renderer scheduling, and GPU drawing. Treat them as external entry points or consumers; this scope ends at frame preparation rather than presentation."
    },
    {
      "id": "A2",
      "title": "Keyboard Input to PTY Writes",
      "rank": 2,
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
        },
        {
          "diagram": "exec",
          "whole": false,
          "lines": [
            15
          ]
        }
      ],
      "rationale": "Connect binding resolution and terminal-mode-aware encoding to queueIo(), the Termio mailbox, and worker-local asynchronous write resources. Surface.zig exposes sequence buffering and consumed-event decisions; mailbox.zig exposes full-queue handling that can temporarily release a supplied terminal mutex. Thread.zig and Exec.zig show allocated-message cleanup, copying into pooled write buffers, linefeed conversion, and completion-driven reclamation. This is a Surface-centered selection with the downstream ownership handoffs needed to explain when input becomes bytes.",
      "leftOut": "Exclude mouse, clipboard, IME callbacks, the binding-action catalog, and unrelated IO timers. Terminal modes remain a borrowed encoding dependency. Protocol replies bypass the selected Surface gate and should not be described as blocked by readonly mode."
    },
    {
      "id": "A3",
      "title": "Scrollback Compression and Residency",
      "rank": 3,
      "parts": [
        {
          "diagram": "page-storage",
          "whole": false,
          "lines": [
            3,
            29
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
          "diagram": "surface",
          "whole": false,
          "lines": [
            38
          ]
        }
      ],
      "rationale": "Center on PageList nodes and incremental compression, with the exact scheduling and delegation path that invokes them. PageList.zig hides important policy behind the summaries: candidate limits, serial-based continuation, verification passes, and publication only after compression and strict decommit succeed. compress/Page.zig distinguishes encoded-byte ownership from retained mappings and independent decoded copies; renderer/Thread.zig supplies idle scheduling and nonblocking lock attempts. This balances a local storage explanation with the small upstream chain needed to explain when transitions happen.",
      "leftOut": "Exclude general resize/reflow, tracked-pin maintenance, selection, allocation-pool internals, and unrelated renderer work. Viewport and active-area pins are eligibility inputs, not an invitation to expand all scrolling behavior."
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
      "rationale": "Expand the owned Search worker and its renderer-facing results as one mostly local subsystem. terminal/search/Thread.zig interleaves incremental search ticks with mailbox work, feeds terminal data under the shared mutex, and diffs notifications against prior state. Surface.searchCallback_() clones highlight payloads into owned arenas before publishing them; renderer/Thread.zig replaces and releases received state. The projection can explain refresh, selection, cancellation, and payload lifetime without expanding the entire terminal or renderer.",
      "leftOut": "Exclude App dispatch, host search UI, general frame construction, and page-storage implementation. Terminal access and Surface-addressed count/index messages remain annotated external relationships. Search-specific copied data and match tracking stay inside the selected worker scope."
    }
  ]
}
```
````
