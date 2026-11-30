# Ghostty · step 2 canvas · Candidate A's · Astra/high · sample 2

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 1 · Select A's · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/38c5503a-dc17-4976-b0cd-532b5241102c.json) · Cell `8a8aef8e-51b9-4f89-acad-083755b41e84:1:alternative`

Pinned prompt **Ghostty candidate A selection** (v1).

## Saved report

````
# Candidate A's

Verified the pinned checkout without modifying it. These candidates cover frame production, keyboard delivery, scrollback residency, and search. Frame production ranks first because it explains the central transition from shared emulator state to independently drawable resources. Source-backed qualifications for projection: updateFrame() is not read-only against the terminal; Terminal.compress() targets primary-screen pages only; Node.owned identifies page backing-memory allocation, not node allocation; binding-release suppression uses Keyboard.last_trigger.

| Rank | ID | Title | Parts |
|---|---|---|---|
| 1 | A1 | Terminal state to drawable frames | `surface`: L30 renderer_state: owned renderer.State shared-access bridge; L37 Wakeup -> renderer.updateFrame()/drawFrame(); visibility gates work; L39 draw() -> renderer.drawFrame(true), for host-driven synchronous drawing<br>`renderer`: L3 terminal_state: owned terminal.RenderState snapshot; L4 font_shaper: owned font.Shaper; L5 Per-surface GPU frames, shaders, cells and images; L8 updateFrame(shared renderer.State); L11 drawFrame() -> selected Metal or OpenGL graphics implementation |
| 2 | A2 | Keyboard dispatch and queued delivery | `surface`: L16 keyboard: Keyboard; pressed_key; last_binding_trigger; L24 queueIo(): ownership-transferring outgoing message gate<br>`io`: L18 mailbox: owned termio.Mailbox |
| 3 | A3 | Scrollback residency and compression | `terminal`: L6 pages: PageList (src/terminal/PageList.zig); L28 compress(.incremental): works on screen page storage<br>`surface`: L38 Compression scheduler -> io.terminal incremental scrollback compression |
| 4 | A4 | Search workers and highlight delivery | `surface`: L40 search: optional owned Surface.Search<br>`renderer`: L6 Search match/highlight data received through renderer mailbox |

## 1. A1 · Terminal state to drawable frames

**Rationale.** The canvas hides the two-phase snapshot, dirty-row consumption, shaping, GPU-cell rebuilding, and separate draw synchronization. src/renderer/generic.zig and src/terminal/render.zig show beginUpdate() under the shared lock followed by endUpdate() outside it; draw_mutex separately protects drawable state. src/renderer/Thread.zig supplies visibility and vsync gates, while Surface.draw() provides the synchronous entry. This renderer-centered selection joins owned frame state to its scheduling and synchronization boundaries. Projection must show that updateFrame() can also scroll the terminal viewport, advance image animations, and update dirty flags.

**Left out.** Font-grid replacement and App device ownership remain external dependencies. Search production, PTY parsing, compression scheduling, and full Surface lifecycle are excluded because they are independent producers or adjacent responsibilities.

## 2. A2 · Keyboard dispatch and queued delivery

**Rationale.** src/Surface.zig reveals binding-table precedence, sequence buffering, flush-versus-drop decisions, consumed-release suppression, and terminal-mode snapshots before encoding. src/input/key_encode.zig selects legacy or Kitty encoding; WriteReq transfers copied or allocated bytes through queueIo(). src/termio/mailbox.zig adds bounded-queue backpressure and temporary mutex release when a locked sender would block. These parts form one mostly Surface-local path ending at the Termio-owned mailbox. Projection should distinguish the operative Keyboard.last_trigger from the separately declared Surface.last_binding_trigger.

**Left out.** Mouse, paste, IME, and clipboard paths are separate input mechanisms. Binding action implementations and backend writes remain named external destinations; expanding them would turn dispatch into a catalogue of unrelated actions and transport details.

## 3. A3 · Scrollback residency and compression

**Rationale.** The storage inventory leaves residency transitions and compression policy largely hidden. src/terminal/PageList.zig supplies page generations, tracked locations, viewport exclusion, bounded continuation, verification passes, and failure-safe compression before publishing compressed state. src/renderer/Thread.zig schedules work using activity tokens and nonblocking lock attempts. The scheduler-to-Terminal.compress()-to-PageList chain makes this a coherent storage-centered composition. Correct the broad screen-storage description: src/terminal/Terminal.zig compresses primary-screen pages only, and Node.owned describes the backing mapping's pool-versus-heap origin.

**Left out.** Other Screen state, terminal editing semantics, full resize/reflow algorithms, and renderer frame construction are excluded. Their effects on page validity or eligibility can be annotated without expanding those subsystems.

## 4. A4 · Search workers and highlight delivery

**Rationale.** The search summary hides per-screen searchers, viewport search, incremental feed/tick progress, invalidation, and result ownership. src/terminal/search/Thread.zig and terminal.zig separate locked terminal feeding from search-owned work and validate screen generations. src/Surface.zig lazily starts the worker, clones callback highlights into message-owned arenas, and stops/joins before cleanup. src/renderer/Thread.zig replaces retained highlight arenas and marks them dirty. This compact two-diagram selection follows one optional subsystem through its principal consumer.

**Left out.** Native search UI and App mailbox dispatch remain external endpoints. General terminal storage and the full rendering pipeline are excluded; only their search-facing contracts belong here.

## Raw selection

```json
{
  "explanation": "Verified the pinned checkout without modifying it. These candidates cover frame production, keyboard delivery, scrollback residency, and search. Frame production ranks first because it explains the central transition from shared emulator state to independently drawable resources. Source-backed qualifications for projection: updateFrame() is not read-only against the terminal; Terminal.compress() targets primary-screen pages only; Node.owned identifies page backing-memory allocation, not node allocation; binding-release suppression uses Keyboard.last_trigger.",
  "candidates": [
    {
      "id": "A1",
      "title": "Terminal state to drawable frames",
      "rank": 1,
      "parts": [
        {
          "diagram": "surface",
          "whole": false,
          "lines": [
            30,
            37,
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
        }
      ],
      "rationale": "The canvas hides the two-phase snapshot, dirty-row consumption, shaping, GPU-cell rebuilding, and separate draw synchronization. src/renderer/generic.zig and src/terminal/render.zig show beginUpdate() under the shared lock followed by endUpdate() outside it; draw_mutex separately protects drawable state. src/renderer/Thread.zig supplies visibility and vsync gates, while Surface.draw() provides the synchronous entry. This renderer-centered selection joins owned frame state to its scheduling and synchronization boundaries. Projection must show that updateFrame() can also scroll the terminal viewport, advance image animations, and update dirty flags.",
      "leftOut": "Font-grid replacement and App device ownership remain external dependencies. Search production, PTY parsing, compression scheduling, and full Surface lifecycle are excluded because they are independent producers or adjacent responsibilities."
    },
    {
      "id": "A2",
      "title": "Keyboard dispatch and queued delivery",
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
        }
      ],
      "rationale": "src/Surface.zig reveals binding-table precedence, sequence buffering, flush-versus-drop decisions, consumed-release suppression, and terminal-mode snapshots before encoding. src/input/key_encode.zig selects legacy or Kitty encoding; WriteReq transfers copied or allocated bytes through queueIo(). src/termio/mailbox.zig adds bounded-queue backpressure and temporary mutex release when a locked sender would block. These parts form one mostly Surface-local path ending at the Termio-owned mailbox. Projection should distinguish the operative Keyboard.last_trigger from the separately declared Surface.last_binding_trigger.",
      "leftOut": "Mouse, paste, IME, and clipboard paths are separate input mechanisms. Binding action implementations and backend writes remain named external destinations; expanding them would turn dispatch into a catalogue of unrelated actions and transport details."
    },
    {
      "id": "A3",
      "title": "Scrollback residency and compression",
      "rank": 3,
      "parts": [
        {
          "diagram": "terminal",
          "whole": false,
          "lines": [
            6,
            28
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
      "rationale": "The storage inventory leaves residency transitions and compression policy largely hidden. src/terminal/PageList.zig supplies page generations, tracked locations, viewport exclusion, bounded continuation, verification passes, and failure-safe compression before publishing compressed state. src/renderer/Thread.zig schedules work using activity tokens and nonblocking lock attempts. The scheduler-to-Terminal.compress()-to-PageList chain makes this a coherent storage-centered composition. Correct the broad screen-storage description: src/terminal/Terminal.zig compresses primary-screen pages only, and Node.owned describes the backing mapping's pool-versus-heap origin.",
      "leftOut": "Other Screen state, terminal editing semantics, full resize/reflow algorithms, and renderer frame construction are excluded. Their effects on page validity or eligibility can be annotated without expanding those subsystems."
    },
    {
      "id": "A4",
      "title": "Search workers and highlight delivery",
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
      "rationale": "The search summary hides per-screen searchers, viewport search, incremental feed/tick progress, invalidation, and result ownership. src/terminal/search/Thread.zig and terminal.zig separate locked terminal feeding from search-owned work and validate screen generations. src/Surface.zig lazily starts the worker, clones callback highlights into message-owned arenas, and stops/joins before cleanup. src/renderer/Thread.zig replaces retained highlight arenas and marks them dirty. This compact two-diagram selection follows one optional subsystem through its principal consumer.",
      "leftOut": "Native search UI and App mailbox dispatch remain external endpoints. General terminal storage and the full rendering pipeline are excluded; only their search-facing contracts belong here."
    }
  ]
}
```
````
