# Ghostty · step 4 canvas · Keyboard to PTY writes · sample 2

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 4 · Project all six candidates · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/871e4464-d693-4685-b59f-c113bb3e7e64.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v2).

## Keyboard to PTY writes · sample 2

```
Keyboard input to PTY writes
|
|-- Surface                                      owns input-side state
|   |-- keyboard / pressed_key / last_binding_trigger -> [A]
|   |   |-- maybeHandleBinding(event) -> [B]       resolves and buffers input
|   |   `-- encodeKey(event) -> [C]                creates independent bytes
|   `-- queueIo(msg, mutex) -> [E]                transfers or drops messages
|
|-- Termio                                       owns outgoing mailbox
|   `-- mailbox: termio.Mailbox -> [D]            retains pending messages
|
`-- Termio.ThreadData.backend.exec                worker-local write state
    `-- write_stream / write_queue / write_pool -> [F]

Keyboard storage belongs to Surface; mailbox storage belongs to Termio.
Exec write resources belong to worker-local ThreadData, not fields of Exec itself.
Source: src/Surface.zig
src/termio/Termio.zig
src/termio/Exec.zig
```

```
[Keyboard input to PTY writes]
```

```
[A] Surface keyboard state
|
|-- keyboard: Keyboard                            owned by surface
|   |-- sequence_set: ?*const Binding.Set          borrowed sequence subtree
|   |   `-- null                                  no active sequence
|   |-- sequence_queued: ArrayList(WriteReq)        owns buffered requests
|   |   |-- small | alloc                         already encoded leader keys
|   |   `-- length                                bounded by configured sequence
|   |-- table_stack: ArrayList                     owns activation entries
|   |   |-- set: *const Binding.Set                borrowed configured table
|   |   |-- once: bool                            one-shot activation marker
|   |   `-- max_active_key_tables = 8              excludes default binding set
|   `-- last_trigger: ?u64                         consumed binding hash
|       `-- event.bindingHash()                   matching release suppression
|
|-- pressed_key: ?input.KeyEvent                   copied fallback key state
|   |-- utf8 = ""                                 does not retain text
|   `-- focusCallback(false)                      synthesizes release events
|       `-- -> surface: keyboard.keyCallback()    reuses normal key handling
|
|-- last_binding_trigger: u64 = 0                  declaration-only legacy field
|   `-- keyboard.last_trigger                     actual suppression state
|
`-- maybeHandleBinding(event) -> [B]               uses sequence and table state
    |-- config.keybind                            borrowed binding storage
    |   `-- -> surface: config                    owns derived binding sets
    `-- updateConfig()                            drops sequence; clears tables

Queued requests own their bytes; binding pointers do not own their sets.
A config replacement clears sequence/table references. last_binding_trigger has no uses in this checkout.
Source: src/Surface.zig
```

```
[[A] Surface keyboard state]
```

```
[B] Binding resolution and sequence buffering
|
|-- keyCallback(event_orig) -> !InputEffect         starts input processing
|   |-- Apply config.key_remaps                    transform modifiers first
|   `-- maybeHandleBinding(event) -> !?InputEffect
|       |-- Consume matching last_trigger release
|       `-- Continue press / repeat                releases never trigger bindings
|
|-- Resolve Binding.Set.Entry                      choose one binding context
|   |-- Search sequence_set first                  active sequence takes precedence
|   |   `-- Handle missing entry
|   |       |-- Continue modifier event            preserve sequence state
|   |       |-- Drop on catchAllIsIgnore()          return ignored
|   |       `-- Flush otherwise                    continue with current event
|   |-- Search table_stack newest to oldest
|   |   `-- Deactivate matching top once-table     before handling its entry
|   `-- Search config.keybind.set                  default fallback
|       `-- getEvent(): physical -> utf8 codepoint -> unshifted -> catch_all
|
|-- Handle leader entry                            buffer this prefix
|   |-- encodeKey(event) -> [C]                    snapshot encoding now
|   |-- Append WriteReq to sequence_queued         transfer request ownership
|   |   `-- Deinit request on append failure
|   `-- Install child sequence_set; return consumed
|       `-- Notify -> services: runtime.performAction(key_sequence)
|
|-- Handle leaf / leaf_chained                      resolve action disposition
|   |-- Clear last_trigger and sequence_set
|   |-- performBindingAction()                     execute local action chain
|   |   `-- Dispatch global/all -> services: App.performAllChainedAction()
|   |-- Return closed after performed closing action
|   |-- Drop and return ignored after performed ignore
|   |-- Flush if performable and not performed     continue normal encoding
|   |-- Drop if consumed / global / all            record last_trigger; return
|   `-- Flush otherwise                            action permits key encoding
|
`-- endKeySequence(action, mem) -> void             dispose buffered prefixes
    |-- Clear sequence_set; notify sequence end
    |-- Flush: queueIo(each request) -> [E]         transfer in original order
    |-- Drop: WriteReq.deinit()                    free owned payloads
    `-- Clear list; retain or free capacity        normal paths retain capacity

Leaders are encoded when pressed, not re-encoded when a sequence fails.
A flush precedes encoding the unmatched or unconsumed current key.
Source: src/Surface.zig
src/input/Binding.zig
```

```
[[B] Binding resolution and sequence ]
```

```
[C] Key event to independent WriteReq
|
|-- keyCallback(event)                             resumes after binding fallthrough
|   |-- Check allowed KAM                          consume if keyboard disabled
|   |   `-- Read -> terminal: modes                under shared state mutex
|   |-- Apply mouse/UI effects                     secondary input bookkeeping
|   `-- Update pressed_key with utf8 = ""          before attempting encoding
|
|-- encodeKey(event, insp_ev) -> !?WriteReq
|   |-- encodeKeyOpts() -> key_encode.Options
|   |   |-- Lock -> surface: renderer_state.mutex
|   |   |-- Read -> terminal: modes / flags
|   |   |-- Read -> screen: kitty_keyboard.current()
|   |   `-- Apply macOS option-as-alt; unlock
|   |-- input.key_encode.encode(writer, event, opts)
|   |   |-- Select Kitty or legacy encoding        protocol determined by options
|   |   |-- Try fixed [38]u8 writer                inline request fast path
|   |   |-- Return null if no bytes written
|   |   `-- Retry WriteFailed with allocating writer
|   |       `-- toOwnedSlice() -> alloc            caller owns resulting bytes
|   `-- Copy inspector bytes before handoff
|       `-- -> surface: inspector                  independent recording copy
|
`-- Handle returned request                        normal callback continuation
    |-- Return ignored for null
    |-- Deinit if child_exited; close surface
    |   `-- -> surface: close()                    host completes destruction
    |-- Wrap small / alloc as write_small / write_alloc
    |-- queueIo(message, .unlocked) -> [E]          transfer request ownership
    `-- Update selection/viewport; return consumed
        `-- -> surface: mouse selection / terminal viewport

encodeKey never returns borrowed event text or a stable request.
Binding leaders call encodeKey directly; they do not run the normal callback continuation here.
Source: src/Surface.zig
src/input/key_encode.zig
```

```
[[C] Key event to independent WriteRe]
```

```
[D] Termio mailbox and write payloads
|
|-- mailbox: termio.Mailbox                         owned by termio
|   `-- spsc                                       active mailbox variant
|       |-- queue: *BlockingQueue(Message, 64)     owns queue allocation
|       |   |-- Message slots                      hold pending message values
|       |   `-- mutex / conditions                 synchronized bounded storage
|       `-- wakeup: xev.Async                      owns worker notification handle
|
|-- Message.WriteReq = MessageData(u8, 38)          tagged payload representation
|   |-- small: Small                              owns inline bytes
|   |   `-- data: [38]u8 / len                     used prefix only
|   |-- stable: []const u8                         borrowed stable storage
|   |   `-- lifetime                               must cover deferred consumption
|   `-- alloc: Alloc                              owns allocated bytes
|       `-- alloc: Allocator / data: []u8          carries matching deallocator
|
|-- Message write variants                         envelope for mailbox transport
|   |-- write_small: WriteReq.Small
|   |-- write_stable: WriteReq.Stable              supported; not from encodeKey
|   `-- write_alloc: WriteReq.Alloc
|
`-- deinit()                                      releases pending ownership
    |-- Message.deinit()                           frees write_alloc payload
    |   `-- small / stable                         no payload free
    `-- Mailbox.deinit(alloc)                      drains messages; destroys queue
        `-- wakeup.deinit()                        releases async notification

The spsc name does not mean lock-free: BlockingQueue uses a mutex per push/pop.
An accepted allocated payload belongs to the queue until popped or discarded.
Source: src/termio/mailbox.zig
src/termio/message.zig
src/datastruct/message_data.zig
src/datastruct/blocking_queue.zig
```

```
[[D] Termio mailbox and write payload]
```

```
[E] Ownership gate and IO-worker dispatch
|
|-- Surface.queueIo(msg, mutex) -> void            takes message ownership
|   |-- Deinit write_* if readonly                 drop writes before enqueue
|   `-- Termio.queueMessage(msg, mutex)             forward other accepted messages
|       |-- Mailbox.send(msg, optional_mutex)
|       `-- Mailbox.notify()                       wake consumer after publication
|
|-- Mailbox.send(msg, mutex) -> void               publish or dispose message
|   |-- Try queue.push(.instant)                   transfer ownership on success
|   `-- Handle full queue
|       |-- Notify worker                          request space reclamation
|       |   `-- Deinit and return if notify fails
|       |-- Unlock supplied already-held mutex
|       |   `-- -> surface: renderer_state.mutex   avoid worker lock dependency
|       |-- queue.push(.forever)                   wait for capacity
|       |   `-- Deinit if push returns zero
|       `-- Relock supplied mutex                  restore caller lock state
|
`-- Thread.wakeupCallback()                        execute on io worker
    |-- drainMailbox() -> !void                    pop pending messages in order
    |   |-- Deinit instead if flags.drain          failure-mode discard path
    |   |-- Borrow write_small used prefix
    |   |-- Borrow write_stable slice
    |   `-- Borrow write_alloc data                defer allocator.free(data)
    |-- Termio.queueWrite(td, bytes, linefeed_mode)
    |   `-- backend.queueWrite() -> [F]            copy into pooled write buffers
    |-- Release allocated message payload          after queueWrite returns
    |   `-- Run deferred free on errors too
    `-- Return .rearm                              keep async wakeup active

queueIo consumes the message even when readonly rejects it; non-write messages pass through.
Only the IO worker calls Termio.queueWrite in threaded operation. Each pop releases the queue lock before dispatch.
Source: src/Surface.zig
src/termio/Termio.zig
src/termio/mailbox.zig
src/termio/Thread.zig
src/datastruct/blocking_queue.zig
```

```
[[E] Ownership gate and IO-worker dis]
```

```
[F] Exec worker-local pooled PTY writes
|
|-- td.backend.exec: Exec.ThreadData               owns write-side resources
|   |-- write_stream: xev.Stream                   async pty output endpoint
|   |   `-- initFd(pty_fds.write)
|   |       `-- -> exec: subprocess.pty            external descriptor source
|   |-- write_queue: xev.WriteQueue                pending stream writes
|   `-- write_pool: MemoryPool(Write)              owns reusable stable allocations
|       `-- Write                                  one checked-out write state
|           |-- td: *ThreadData                    borrowed completion backpointer
|           |-- req: xev.WriteRequest              stable async request storage
|           `-- buf: [64]u8                        owns copied output chunk
|
|-- Exec.queueWrite(alloc, td, data, linefeed) -> !void
|   |-- Return if exec.exited                      no further writes submitted
|   `-- Iterate input until consumed
|       |-- write_pool.create(alloc) -> *Write     check out stable state
|       |-- Set w.td                               enable completion recycling
|       |-- Copy input into w.buf                  at most sixty-four bytes
|       |   `-- Expand CR to CRLF if linefeed      preserve expansion boundaries
|       `-- write_stream.queueWrite(...)           enqueue async output
|           |-- td.loop / &write_queue / &w.req    worker-owned scheduling state
|           `-- slice = w.buf[0..len] / w / ttyWrite
|
`-- ttyWrite(w, result) -> xev.CallbackAction       handle asynchronous completion
    |-- w.td.write_pool.destroy(w)                 return state to pool
    |-- Log write error if present
    `-- Return .disarm                             complete this write callback

The message slice is borrowed only during queueWrite; asynchronous output uses its own copy.
Both request and buffer stay pointer-stable until completion, including error completion.
ThreadData.deinit releases the pool and stream after worker activity ends.
Source: src/termio/Exec.zig
```

```
[[F] Exec worker-local pooled PTY wri]
```
