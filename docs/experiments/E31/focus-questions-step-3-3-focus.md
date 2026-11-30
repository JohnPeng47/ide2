# Ghostty · step 3 canvas · Reader's next questions · Astra/high · sample 3

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 2 · Focus variants · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/3881a6b1-99ec-4248-b9e5-c3056ce38f3b.json) · Cell `91337daa-f924-4955-acc0-f6418e948c1d:1:alternative`

Pinned prompt **Ghostty candidate A · Reader's next questions** (v1).

## Saved report

````
# Candidate A's

Verified the selected paths against the pinned checkout, including Surface.zig, termio/{Exec,Termio,Thread}.zig, renderer/{State,Thread,generic}.zig, terminal/PageList.zig and terminal/search/*.zig. The candidates cover output-to-snapshot coordination, keyboard-to-PTY writes, scrollback compression, and asynchronous search. The first ranks highest because it connects the terminal's main output path to responsive rendering across distinct buffer-ownership and synchronization boundaries. The selected ownership relationships are supported. Important refinements: demand counters provide scheduling hints, not data synchronization; updateFrame() can mutate terminal state while locked; compression scheduling follows terminal activity rather than every renderer wake.

| Rank | ID | Title | Parts |
|---|---|---|---|
| 1 | A1 | PTY batches to render snapshots | `exec`: L19 POSIX: ReadThread.threadMainPosix() owns Pipeline<br>`io`: L23 processOutput(bytes): lock borrowed renderer_state.mutex<br>`surface`: L30 renderer_state: owned renderer.State shared-access bridge<br>`renderer`: L3 terminal_state: owned terminal.RenderState snapshot; L8 updateFrame(shared renderer.State) |
| 2 | A2 | Keyboard decisions and PTY writes | `surface`: L16 keyboard: Keyboard; pressed_key; last_binding_trigger; L24 queueIo(): ownership-transferring outgoing message gate; L29 > drains io.mailbox; backend writes; synchronized-output timeout<br>`io`: L18 mailbox: owned termio.Mailbox<br>`exec`: L15 write_stream / write_queue / write_pool |
| 3 | A3 | Cold scrollback compression lifecycle | `surface`: L38 Compression scheduler -> io.terminal incremental scrollback compression<br>`terminal`: L20 compress(.incremental): delegates to screens.get(.primary).pages<br>`page-storage`: L6 data: resident Page OR compressed compression.Page; L17 page(): restore compressed bytes into retained mapping; L18 pagePreservingState(): borrow resident or own decoded copy; L27 page_serial / page_serial_epoch: detect stale page references; L29 page_compression: IncrementalCompressionState |
| 4 | A4 | Asynchronous search and highlight delivery | `surface`: L40 search: optional owned Surface.Search<br>`renderer`: L6 Search match/highlight data received through renderer mailbox |

## 1. A1 · PTY batches to render snapshots

**Rationale.** The canvas names the pipeline and lock handoff without explaining their contracts. Projection would show ring-slot publication and release, bounded backpressure, parsing under the terminal mutex, and the demand/generation handshake between batches. It would also distinguish RenderState.beginUpdate() under the lock from endUpdate() and subsequent frame preparation outside it. These parts form one continuous data path; the wider composition earns its complexity by explaining both ownership safety and rendering progress under sustained output.

**Left out.** Subprocess startup, Windows reading, detailed escape-sequence handling, renderer event-loop scheduling, and GPU drawing remain external boundaries. Search and compression use related state but are separate operations.

## 2. A2 · Keyboard decisions and PTY writes

**Rationale.** The hidden questions are when a key becomes an action versus bytes, what happens to incomplete binding sequences, and who owns encoded data after enqueueing. Source connects sequence/table lookup, queued WriteReq flush-or-drop decisions, mode-aware encoding, readonly disposal, mailbox draining, and Exec.queueWrite(). Projection can explain why allocated message data may be freed after copying into pooled, pointer-stable write requests, while those requests survive until completion. Surface remains the anchor, with two narrowly selected downstream ownership boundaries.

**Left out.** Mouse, paste and IME entry points, the catalogue of binding actions, subprocess lifecycle, and PTY output parsing are excluded. Resize and synchronized-output handling share the drain node but should receive only brief summaries.

## 3. A3 · Cold scrollback compression lifecycle

**Rationale.** The existing representation inventory leaves the state transitions and scheduling policy unexplained. Projection would connect renderer idle scheduling and nonblocking lock acquisition to primary-screen compression, serial-based continuation, cold-page eligibility, bounded attempts, and verification passes. It would distinguish restoring a retained mapping from decoding an independently owned inspection copy, including the failure rule that unsuccessful compression leaves resident data usable. Most detail stays local to PageList; the two small upstream selections explain who initiates the work.

**Left out.** General page allocation, reflow, cursor and selection tracking, and the full renderer loop are excluded. Page-layout fields are context rather than an invitation to expand every table. Alternate-screen compression must not be implied.

## 4. A4 · Asynchronous search and highlight delivery

**Rationale.** This compact candidate expands the search worker's interleaving of event-loop work, search ticks, and locked data feeding. It can explain refreshing active content, validating search progress against changing storage, tracking selected matches, and cloning callback data into arena-owned renderer messages. The renderer endpoint completes the ownership story through replacement and highlight invalidation, while Search.deinit() supplies the stop/join boundary. It trades broad core coverage for a tightly connected, independently understandable subsystem.

**Left out.** Application mailbox dispatch, native search UI, general snapshot construction, and PageList implementation details remain annotated dependencies. Search's use of pins and generations belongs here, but general pin maintenance and screen lifecycle do not.

## Raw selection

```json
{
  "explanation": "Verified the selected paths against the pinned checkout, including Surface.zig, termio/{Exec,Termio,Thread}.zig, renderer/{State,Thread,generic}.zig, terminal/PageList.zig and terminal/search/*.zig. The candidates cover output-to-snapshot coordination, keyboard-to-PTY writes, scrollback compression, and asynchronous search. The first ranks highest because it connects the terminal's main output path to responsive rendering across distinct buffer-ownership and synchronization boundaries. The selected ownership relationships are supported. Important refinements: demand counters provide scheduling hints, not data synchronization; updateFrame() can mutate terminal state while locked; compression scheduling follows terminal activity rather than every renderer wake.",
  "candidates": [
    {
      "id": "A1",
      "title": "PTY batches to render snapshots",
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
      "rationale": "The canvas names the pipeline and lock handoff without explaining their contracts. Projection would show ring-slot publication and release, bounded backpressure, parsing under the terminal mutex, and the demand/generation handshake between batches. It would also distinguish RenderState.beginUpdate() under the lock from endUpdate() and subsequent frame preparation outside it. These parts form one continuous data path; the wider composition earns its complexity by explaining both ownership safety and rendering progress under sustained output.",
      "leftOut": "Subprocess startup, Windows reading, detailed escape-sequence handling, renderer event-loop scheduling, and GPU drawing remain external boundaries. Search and compression use related state but are separate operations."
    },
    {
      "id": "A2",
      "title": "Keyboard decisions and PTY writes",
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
      "rationale": "The hidden questions are when a key becomes an action versus bytes, what happens to incomplete binding sequences, and who owns encoded data after enqueueing. Source connects sequence/table lookup, queued WriteReq flush-or-drop decisions, mode-aware encoding, readonly disposal, mailbox draining, and Exec.queueWrite(). Projection can explain why allocated message data may be freed after copying into pooled, pointer-stable write requests, while those requests survive until completion. Surface remains the anchor, with two narrowly selected downstream ownership boundaries.",
      "leftOut": "Mouse, paste and IME entry points, the catalogue of binding actions, subprocess lifecycle, and PTY output parsing are excluded. Resize and synchronized-output handling share the drain node but should receive only brief summaries."
    },
    {
      "id": "A3",
      "title": "Cold scrollback compression lifecycle",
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
          "whole": false,
          "lines": [
            6,
            17,
            18,
            27,
            29
          ]
        }
      ],
      "rationale": "The existing representation inventory leaves the state transitions and scheduling policy unexplained. Projection would connect renderer idle scheduling and nonblocking lock acquisition to primary-screen compression, serial-based continuation, cold-page eligibility, bounded attempts, and verification passes. It would distinguish restoring a retained mapping from decoding an independently owned inspection copy, including the failure rule that unsuccessful compression leaves resident data usable. Most detail stays local to PageList; the two small upstream selections explain who initiates the work.",
      "leftOut": "General page allocation, reflow, cursor and selection tracking, and the full renderer loop are excluded. Page-layout fields are context rather than an invitation to expand every table. Alternate-screen compression must not be implied."
    },
    {
      "id": "A4",
      "title": "Asynchronous search and highlight delivery",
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
      "rationale": "This compact candidate expands the search worker's interleaving of event-loop work, search ticks, and locked data feeding. It can explain refreshing active content, validating search progress against changing storage, tracking selected matches, and cloning callback data into arena-owned renderer messages. The renderer endpoint completes the ownership story through replacement and highlight invalidation, while Search.deinit() supplies the stop/join boundary. It trades broad core coverage for a tightly connected, independently understandable subsystem.",
      "leftOut": "Application mailbox dispatch, native search UI, general snapshot construction, and PageList implementation details remain annotated dependencies. Search's use of pins and generations belongs here, but general pin maintenance and screen lifecycle do not."
    }
  ]
}
```
````
