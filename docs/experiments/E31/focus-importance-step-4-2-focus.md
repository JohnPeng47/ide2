# Ghostty · step 4 canvas · Importance first · Astra/high · sample 2

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 2 · Focus variants · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/fa96312e-f98c-41b0-aef5-578c9d9aaaca.json) · Cell `a1b59284-870e-4f1b-a60f-dff9d2dbdd2c:1:alternative`

Pinned prompt **Ghostty candidate A · Importance first** (v1).

## Saved report

````
# Candidate A's

Three candidates separate the output path, scrollback storage, and input path. The output path ranks first because it connects PTY batching, emulator mutation, and frame snapshots across thread boundaries—the central execution path currently spread across several diagrams. Verification used the pinned checkout without modifications. The inspected ownership relationships agree with the canvas. Important refinements are that renderer.updateFrame() can also mutate terminal state under the shared lock, and readonly filtering applies at Surface.queueIo(), not to every backend write.

| Rank | ID | Title | Parts |
|---|---|---|---|
| 1 | A1 | PTY Output to Frame Snapshots | `exec`: L18 read_thread + quit pipe + read fd<br>`io`: L6 terminal_stream: terminal.Stream(StreamHandler); L16 terminal: terminal.Terminal [screen storage expanded below]; L23 processOutput(bytes): lock borrowed renderer_state.mutex; L30 Borrowed endpoints: renderer_state, renderer mailbox/wakeup, Surface address<br>`surface`: L30 renderer_state: owned renderer.State shared-access bridge; L37 Wakeup -> renderer.updateFrame()/drawFrame(); visibility gates work<br>`renderer`: L3 terminal_state: owned terminal.RenderState snapshot; L8 updateFrame(shared renderer.State) |
| 2 | A2 | Scrollback Compression and Residency | `surface`: L38 Compression scheduler -> io.terminal incremental scrollback compression<br>`terminal`: L20 compress(.incremental): delegates to screens.get(.primary).pages<br>`page-storage`: L3 pages: doubly linked List; oldest history -> active bottom; L17 pool: MemoryPool; allocation infrastructure, not another content list; L22 viewport: active / top / pin; viewport_pin + cached row offset; L23 cols / rows / total_rows / limits; page_size: logical raw mapping bytes; L25 page_serial / page_serial_epoch: reject stale storage references; L27 page_compression: IncrementalCompressionState; L33 deinit(): release encoded bytes and page backing according to provenance<br>`page-layout` (whole)<br>`compressed-page` (whole) |
| 3 | A3 | Keyboard Input to PTY Writes | `surface`: L16 keyboard: Keyboard; pressed_key; last_binding_trigger; L24 queueIo(): ownership-transferring outgoing message gate; L27 io_thread: owned termio.Thread; io_thr: worker handle<br>`io`: L18 mailbox: owned termio.Mailbox<br>`exec`: L15 write_stream / write_queue / write_pool |

## 1. A1 · PTY Output to Frame Snapshots

**Rationale.** Follow bytes through Exec's bounded gather/parse pipeline, Termio.processOutput(), persistent stream parsing, and renderer.updateFrame(). The shallow nodes hide buffer ownership transfer, backpressure, renderer wakeups, synchronized-output gating, and starvation prevention through lockDemand()/yieldToDemand(). The snapshot itself has a significant split: beginUpdate() accesses terminal state under the lock, while endUpdate() completes work afterward. src/termio/Exec.zig, src/termio/Termio.zig, src/renderer/State.zig, and src/renderer/generic.zig confirm this chain. Four tightly connected spines trade locality for an end-to-end explanation without expanding the entire Surface.

**Left out.** Subprocess setup, outgoing writes, screen-storage internals, GPU drawing, font management, and compression scheduling. Protocol-specific handlers remain brief summaries; their detailed semantics are not needed to explain parsing and snapshot coordination.

## 2. A2 · Scrollback Compression and Residency

**Rationale.** Center the projection on PageList's resident/compressed state transitions, with small scheduling and Terminal entry spines. The important hidden steps are activity-token-driven idle scheduling, nonblocking lock acquisition, bounded continuation scanning, cold-page eligibility, strict decommit before publication, and restoration versus independently owned decoding. Page layout explains why both raw bytes and complete metadata must survive; allocation provenance explains eventual cleanup. src/renderer/Thread.zig, src/terminal/Terminal.zig, src/terminal/PageList.zig, and src/terminal/compress/Page.zig confirm that the codec owns encoded bytes, while PageList retains backing ownership and logical byte accounting. This is a storage-local candidate with a narrow scheduling chain.

**Left out.** Screen editing, cursor and selection tracking, reflow algorithms, and ordinary rendering. The excluded tracked_pins and grow_hints branches are not expanded. Page-local styles, graphemes, and hyperlinks are summarized as preserved storage rather than explored as independent protocols.

## 3. A3 · Keyboard Input to PTY Writes

**Rationale.** Expand the route from keybinding resolution and queued sequences through mode-aware encoding, ownership-transferring messages, mailbox consumption, and asynchronous PTY writes. Important hidden distinctions include consumed bindings versus encoded input, sequence flush versus drop, inline versus allocated write requests, readonly cleanup, and the mailbox's temporary release of an already-held terminal mutex when blocked. Exec then copies bytes into pointer-stable pooled requests that survive until completion. These relationships are confirmed in src/Surface.zig, src/termio/mailbox.zig, src/termio/Thread.zig, and src/termio/Exec.zig. The selection stays centered on Surface input while including the downstream ownership boundaries needed to explain delivery.

**Left out.** Mouse reporting, clipboard and IME callbacks, incoming PTY parsing, subprocess startup, and the full binding-action catalogue. Terminal modes and host actions remain external references. Resize, selection-scroll, and synchronized-output timers are secondary summaries within the selected IO-worker branch.

## Raw selection

```json
{
  "explanation": "Three candidates separate the output path, scrollback storage, and input path. The output path ranks first because it connects PTY batching, emulator mutation, and frame snapshots across thread boundaries—the central execution path currently spread across several diagrams. Verification used the pinned checkout without modifications. The inspected ownership relationships agree with the canvas. Important refinements are that renderer.updateFrame() can also mutate terminal state under the shared lock, and readonly filtering applies at Surface.queueIo(), not to every backend write.",
  "candidates": [
    {
      "id": "A1",
      "title": "PTY Output to Frame Snapshots",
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
            23,
            30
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
      "rationale": "Follow bytes through Exec's bounded gather/parse pipeline, Termio.processOutput(), persistent stream parsing, and renderer.updateFrame(). The shallow nodes hide buffer ownership transfer, backpressure, renderer wakeups, synchronized-output gating, and starvation prevention through lockDemand()/yieldToDemand(). The snapshot itself has a significant split: beginUpdate() accesses terminal state under the lock, while endUpdate() completes work afterward. src/termio/Exec.zig, src/termio/Termio.zig, src/renderer/State.zig, and src/renderer/generic.zig confirm this chain. Four tightly connected spines trade locality for an end-to-end explanation without expanding the entire Surface.",
      "leftOut": "Subprocess setup, outgoing writes, screen-storage internals, GPU drawing, font management, and compression scheduling. Protocol-specific handlers remain brief summaries; their detailed semantics are not needed to explain parsing and snapshot coordination."
    },
    {
      "id": "A2",
      "title": "Scrollback Compression and Residency",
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
          "whole": false,
          "lines": [
            3,
            17,
            22,
            23,
            25,
            27,
            33
          ]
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
      "rationale": "Center the projection on PageList's resident/compressed state transitions, with small scheduling and Terminal entry spines. The important hidden steps are activity-token-driven idle scheduling, nonblocking lock acquisition, bounded continuation scanning, cold-page eligibility, strict decommit before publication, and restoration versus independently owned decoding. Page layout explains why both raw bytes and complete metadata must survive; allocation provenance explains eventual cleanup. src/renderer/Thread.zig, src/terminal/Terminal.zig, src/terminal/PageList.zig, and src/terminal/compress/Page.zig confirm that the codec owns encoded bytes, while PageList retains backing ownership and logical byte accounting. This is a storage-local candidate with a narrow scheduling chain.",
      "leftOut": "Screen editing, cursor and selection tracking, reflow algorithms, and ordinary rendering. The excluded tracked_pins and grow_hints branches are not expanded. Page-local styles, graphemes, and hyperlinks are summarized as preserved storage rather than explored as independent protocols."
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
      "rationale": "Expand the route from keybinding resolution and queued sequences through mode-aware encoding, ownership-transferring messages, mailbox consumption, and asynchronous PTY writes. Important hidden distinctions include consumed bindings versus encoded input, sequence flush versus drop, inline versus allocated write requests, readonly cleanup, and the mailbox's temporary release of an already-held terminal mutex when blocked. Exec then copies bytes into pointer-stable pooled requests that survive until completion. These relationships are confirmed in src/Surface.zig, src/termio/mailbox.zig, src/termio/Thread.zig, and src/termio/Exec.zig. The selection stays centered on Surface input while including the downstream ownership boundaries needed to explain delivery.",
      "leftOut": "Mouse reporting, clipboard and IME callbacks, incoming PTY parsing, subprocess startup, and the full binding-action catalogue. Terminal modes and host actions remain external references. Resize, selection-scroll, and synchronized-output timers are secondary summaries within the selected IO-worker branch."
    }
  ]
}
```
````
