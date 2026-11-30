# Step 4 canvas · Cold scrollback compression · projection\_def · v3 · Astra/high · sample 2

[E32 · Revisit five topics with a pinned definition](../E32.md) · [Experiment overview](../README.md)

Project five A's with projection\_def (v3) · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/ca813ada-b790-430e-b223-f1a419e1b77c.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v3).

## Cold scrollback compression · v3 sample 2

```
Cold scrollback compression lifecycle
|
|-- Surface.renderer_thread
|   `-- compression: Compression -> [A]          idle scheduling
|
|-- io.terminal: Terminal
|   `-- screens.get(.primary).pages: PageList
|       |-- pages / pool / viewport -> [B]        storage and eligibility
|       |   `-- Node.data: resident | compressed
|       |       `-- compression.Page -> [D]       encoded representation
|       |-- page_compression -> [C]              incremental traversal
|       `-- lifecycle
|           |-- compressPage(node) -> [E]         encode then decommit
|           `-- Node access / deinit() -> [F]     restore or release
|
`-- boundaries
    |-- renderer_state.mutex: shared             exclusive terminal access
    |   `-- -> surface: renderer_state            outside synchronization owner
    |-- Page.memory: node-owned mapping          stable virtual address
    |   `-- -> page-layout: Page                  outside resident layout
    `-- Terminal.compress(.incremental)
        `-- primary only; never alternate        fixed compression scope

Surface owns the worker, not a second copy of terminal storage.
Node ownership of the mapping survives both representations.
Source: src/Surface.zig
src/renderer/Thread.zig
src/terminal/Terminal.zig
src/terminal/PageList.zig
src/terminal/compress/Page.zig
```

```
[Cold scrollback compression lifecycl]
```

```
[A] Compression idle scheduling
|
|-- Compression: renderer.Thread-owned
|   |-- timer / completion / reset_completion     one-shot scheduling state
|   |-- activity: ?u64                            last observed change token
|   `-- idle_interval / step_interval: 250 / 1     milliseconds between attempts
|
|-- wake(thread) -> void
|   |-- Check compression_enabled / config       skip disabled compression
|   |-- Try state.mutex.tryLock()
|   |   |-- Read Terminal.compressionActivity()   primary activity_serial only
|   |   `-- Return if unchanged; save otherwise
|   |-- Preserve active deadline on contention   wakes cannot starve timer
|   `-- schedule(thread, 250)                     start or postpone deadline
|
|-- timerCallback() -> step(thread): ?u64
|   |-- Disarm on cancellation or timer error
|   |-- Stop if config disables compression
|   |-- Try state.mutex.tryLock()
|   |   `-- Return 250 on contention              never wait for parser
|   |-- Recheck compressionActivity()
|   |   `-- Save changed token; return 250        wait for another idle interval
|   |-- Terminal.compress(.incremental) -> [C]
|   |   `-- Delegate to primary.pages.compress()  alternate screen untouched
|   `-- Unlock; interpret result
|       |-- pending -> schedule(thread, 1)
|       `-- complete | unsupported -> stop
|
`-- update configuration / deinit()
    |-- Clear activity when enabling compression  reconsider previously idle state
    `-- timer.deinit()                            release scheduler resource

The renderer schedules work; PageList determines what work is eligible.
Generic renderer wakes do not themselves count as compression activity.
Source: src/renderer/Thread.zig
src/terminal/Terminal.zig
```

```
[[A] Compression idle scheduling]
```

```
[B] PageList cold-storage structure
|
|-- pages: List; owns Node chain                  oldest history to active bottom
|   |-- prev / next: ?*Node                       list links, not generations
|   |-- serial: u64                               page coordinate generation
|   |-- owned: pool | heap                        backing allocation provenance
|   |   |-- pool: full PagePool item               standard-sized backing allocation
|   |   `-- heap: exact Page.memory.len            direct page-allocator allocation
|   `-- data: resident | compressed               exactly one representation
|       |-- resident: page.Page                   directly usable memory
|       `-- compressed: compression.Page -> [D]    owns encoding, retains mapping
|
|-- pool: MemoryPool; owns allocation resources
|   |-- nodes: NodePool / pages: PagePool          nodes and standard backing
|   |-- pins: PinPool                             tracked-location allocation
|   `-- alloc: Allocator                          handle for encoded allocations
|
|-- viewport: active | top | pin                  current visible region
|   |-- viewport_pin: *Pin                        preallocated tracked position
|   |-- viewport_pin_row_offset: ?usize           cache used in pin mode
|   `-- CompressionIterator boundary references
|       |-- active: *Node                         first active-row page
|       `-- viewport_first / viewport_last        inclusive visible page range
|
|-- cols / rows / total_rows / limits             geometry and scrollback limits
|   `-- page_size: usize                          logical backing-byte accounting
|       |-- Count full pool items; exact heap bytes
|       `-- Exclude encoded bytes / unused items  compression leaves budget unchanged
|
`-- page_serial / page_serial_epoch: u64          stale-reference protection
    |-- page_serial                               next allocated or revised generation
    |-- page_serial_epoch                         reset-time lower validity bound
    |-- nodeIsValid(pointer, serial) -> bool
    |   `-- Reject old epoch; check live identity  newer serial alone proves nothing
    `-- Node access / PageList.deinit() -> [F]     release by recorded provenance

Node.owned is independent of compression and cannot be inferred from length.
Pools provide storage; they are not a second list of page contents.
Source: src/terminal/PageList.zig
```

```
[[B] PageList cold-storage structure]
```

```
[C] PageList incremental compression
|
|-- page_compression: IncrementalCompressionState
|   |-- activity_serial: u48                      wrapping activity token
|   |-- last_serial: ?u64 / next_serial: u64       continuation and allocation cutoff
|   `-- flags.did_compress / flags.verifying      pass convergence state
|
|-- compressIncremental() -> IncrementalCompressionResult
|   |-- Check terminal_mem.canReclaim(.strict)
|   |   `-- Reset progress; return unsupported    preserve activity token
|   |-- Initialize CompressionIterator
|   |   |-- Start at pages.first                  oldest historical page
|   |   |-- Stop before active boundary node      exclude mixed history/active page
|   |   `-- Skip entire viewport node range       never read page backing
|   |-- Locate last_serial in eligible prefix
|   |   |-- Resume after exact match
|   |   `-- Restart if missing or newer node seen node.serial >= saved next_serial
|   |-- Save next_serial = page_serial            detect later inserted generations
|   |-- Inspect up to eight eligible candidates
|   |   |-- Save each candidate's serial
|   |   |-- Skip compressed nodes                 still consumes candidate budget
|   |   `-- compressPage(resident) -> [E]
|   |       `-- Record success; stop this step    at most one encoding attempt
|   `-- Return pending unless iterator.done()    more eligible traversal remains
|
`-- Finish traversal at active boundary
    |-- Restart from oldest if !verifying or did_compress
    |   `-- Set verifying; clear pass progress    preserve activity token
    |-- Return pending for another pass
    `-- Reset progress; return complete          verification compressed zero pages

Candidate inspection is bounded; marker lookup and viewport skipping are not.
markActivity() changes the token without resetting valid traversal progress.
A completed pass may leave incompressible or failed pages resident.
Source: src/terminal/PageList.zig
```

```
[[C] PageList incremental compression]
```

```
[D] compression.Page representation
|
|-- page: page.Page                               complete saved metadata
|   |-- memory: aligned byte slice                aliases node-owned mapping
|   |   `-- retained address; discarded contents  not valid resident page data
|   |-- offsets / dimensions / dirty              preserve page interpretation
|   `-- allocator / set bookkeeping               state outside backing bytes
|
|-- encoded: []u8; owns allocation                exact-sized raw lz4 block
|   |-- Snapshot of all Page.memory bytes
|   `-- Immutable until deinit()                  decoding source for restoration
|
|-- alloc: Allocator; borrowed handle             releases owned encoded bytes
|   `-- Backing allocator outlives compressed value
|
|-- init() inputs: borrowed for call only
|   |-- source: *const page.Page                  source stays unchanged
|   |-- scratch: []u8 / table: *lz4.HashTable      temporary encoding workspace
|   `-- requiredScratch(raw_len)                  strict break-even output limit
|       `-- raw_len - representation_overhead - 1
|
`-- restored / cloned page.Page values
    |-- restore(): aliases original mapping      caller recommits before decoding
    `-- cloneBuf(memory): borrows supplied buffer metadata copied, memory rebased

This value owns encoded bytes only; PageList owns the retained mapping.
Saving memory bytes without complete Page metadata is insufficient.
The codec performs no virtual-memory operations.
Source: src/terminal/compress/Page.zig
```

```
[[D] compression.Page representation]
```

```
[E] compressPage resident-to-compressed transition
|
|-- Prepare compressPage(node) -> bool
|   |-- Reject already-compressed node
|   |-- Compute requiredScratch(memory.len)
|   |   `-- Return false for codec limits / zero capacity
|   `-- Acquire CompressionScratch
|       |-- Borrow PagePool item if required <= std_size
|       `-- Allocate temporary raw_len buffer otherwise
|
|-- Build compression.Page.init() -> ?Page -> [D]
|   |-- Borrow local lz4.HashTable
|   |-- Encode source.memory into capped scratch
|   |   `-- Return null if representation cannot save memory
|   |-- Copy exact encoded bytes with pool.alloc
|   |   `-- Preserve source Page metadata         source node remains resident
|   `-- Release scratch before decommit
|       |-- Zero dirty prefix; return pooled item
|       `-- Free temporary allocation otherwise
|
|-- Call terminal_mem.decommit(.strict, memory, memory.len)
|   |-- Keep retained virtual address range
|   `-- On failure: candidate.deinit(); return false
|       `-- Preserve resident node and contents
|
`-- Publish node.data = .{ .compressed = candidate }
    |-- Keep Node.owned / serial / mapping        no ownership migration
    `-- Return true                              only after successful reclamation

Failures before publication leave the resident page usable and unchanged.
The shared terminal lock covers selection, encoding and publication.
Decommit changes physical backing, not logical page_size accounting.
Source: src/terminal/PageList.zig
src/terminal/compress/Page.zig
src/terminal/mem.zig
```

```
[[E] compressPage resident-to-compres]
```

```
[F] Node access and PageList release services
|
|-- Node.page() -> *Page
|   |-- Return resident page directly
|   `-- Node.restore(.preserve) for compressed
|       |-- terminal_mem.recommit(retained memory)
|       |-- compression.Page.restore() -> Page    decode into original mapping
|       |-- compression.Page.deinit()             free encoded bytes only
|       `-- Install resident; return pointer      same mapping, restored contents
|
|-- Node.pagePreservingState(alloc) -> !PreservedPage
|   |-- Return borrowed *const Page if resident
|   `-- Allocate aligned buffer if compressed
|       |-- compression.Page.cloneBuf(buffer)     decode and rebase metadata
|       `-- Return owned Page + allocator         original node stays compressed
|
|-- PreservedPage.deinit() -> void
|   |-- Leave borrowed resident page untouched
|   `-- Free owned clone buffer with saved alloc  never call Page.deinit()
|
|-- Node.restore(.discard) -> *Page
|   |-- Recommit; copy metadata without decoding
|   |-- Free encoding; install resident state
|   `-- Require overwrite or destruction          old contents no longer available
|
`-- PageList.deinit() -> void
    |-- Deinit tracked_pins map
    |-- releasePages(pool, pages): walk nodes
    |   |-- Node.restore(.discard)                discard encoding without decode
    |   |-- Release backing by Node.owned
    |   |   |-- pool -> releasePoolPage()          native release; wasm zero/reuse
    |   |   `-- heap -> page allocator.free()
    |   `-- Return node to NodePool
    `-- pool.deinit()                             release remaining pool resources

PreservedPage requires exclusive PageList access even for read-only use.
Restore needs no new mapping allocation; clone allocation can fail.
Decode failures at Node boundaries indicate corruption and panic.
Source: src/terminal/PageList.zig
src/terminal/compress/Page.zig
src/terminal/mem.zig
```

```
[[F] Node access and PageList release]
```
