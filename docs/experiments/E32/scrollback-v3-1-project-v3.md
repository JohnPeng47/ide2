# Step 4 canvas · Cold scrollback compression · projection\_def · v3 · Astra/high · sample 1

[E32 · Revisit five topics with a pinned definition](../E32.md) · [Experiment overview](../README.md)

Project five A's with projection\_def (v3) · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/ed03c8c6-6161-4b6d-b01d-33e31f064b7c.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v3).

## Cold scrollback compression · v3 sample 1

```
Cold scrollback compression lifecycle
|
|-- renderer_thread.compression: Compression -> [A]
|   `-- -> surface: renderer_thread                    outside scope owner
|
|-- Terminal.compress(.incremental)
|   `-- screens.get(.primary).pages: PageList
|       |-- pages / pool / viewport / page_size -> [B]
|       |-- page_compression: IncrementalCompressionState -> [C]
|       |-- compressIncremental() -> [D]
|       `-- pages.Node
|           |-- data.compressed: compression.Page -> [E]
|           `-- page() / pagePreservingState() / PageList.deinit() -> [F]
|
`-- ownership: Node owns backing; compression.Page owns encoded
    |-- resident | compressed                         exclusive representations
    `-- -> page-layout: Page                          outside scope internals

Only primary-screen cold history is compressed. Scheduling borrows terminal state; it does not acquire ownership of pages.
Source:
src/Surface.zig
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
|-- wakeupCallback() -> Compression.wake(thread)
|   |-- Check compilation / scrollback_compression     enable scheduling
|   |-- Try state.mutex.tryLock()                      never wait here
|   |   |-- Compare Terminal.compressionActivity()     opaque change token
|   |   `-- Return if unchanged; otherwise save token
|   `-- Handle lock contention
|       |-- Keep an already-active timer deadline
|       `-- Schedule 250 ms if no timer is active
|
|-- schedule(thread, 250) -> timer.reset()
|   |-- Own timer / completion / reset_completion     renderer-local resources
|   `-- Postpone on changed activity, not every wake
|
`-- timerCallback() -> step(thread) -> ?u64
    |-- Stop if disabled; disarm on timer error
    |-- Try shared terminal mutex
    |   `-- Return 250 ms on contention
    |-- Compare activity again under the lock
    |   `-- Save changed token; return 250 ms
    |-- Terminal.compress(.incremental)
    |   `-- Delegate to primary.pages.compress() -> [D]
    `-- Unlock; schedule from result
        |-- pending -> 1 ms
        `-- complete | unsupported -> stop timer

The renderer scheduler owns no page data. The shared mutex covers each compression call; unchanged renderer wakes do not indefinitely postpone it.
Source:
src/renderer/Thread.zig
src/terminal/Terminal.zig
```

```
[[A] Compression idle scheduling]
```

```
[B] PageList storage and ownership
|
|-- pages: List                                      owns linked nodes
|   |-- first -> next -> last                         oldest to active bottom
|   `-- Node
|       |-- prev / next / serial                      links and generation
|       |-- owned: pool | heap                        backing allocation origin
|       `-- data: resident | compressed
|           |-- resident: page.Page                   owns usable backing
|           `-- compressed: compression.Page          retains same address range
|
|-- pool: MemoryPool                                 allocation infrastructure
|   |-- nodes: NodePool / pages: PagePool              nodes and standard blocks
|   |-- pins: PinPool                                 pin allocation storage
|   `-- alloc: Allocator                              borrowed allocator handle
|       `-- encoded allocations use pool.alloc
|
|-- viewport: active | top | pin                      visible region selector
|   |-- viewport_pin: *Pin                            tracked scroll location
|   `-- viewport_pin_row_offset: ?usize               cached only for pin mode
|
|-- cols / rows / total_rows / limits                 geometry and history budget
|   `-- page_size: usize                              logical raw mapping bytes
|       |-- Includes node backing, even when decommitted
|       `-- Excludes encoded bytes and idle pool blocks
|
`-- page_serial / page_serial_epoch: u64              storage validity markers
    |-- Node.serial changes on allocation or reuse
    |-- page_serial_epoch advances only on reset
    `-- serial >= epoch still requires live-list validation

Representation and backing provenance are independent: size cannot identify pool ownership. Compression never increases the logical scrollback budget. Page generations are not ordered by list position.
Source:
src/terminal/PageList.zig
```

```
[[B] PageList storage and ownership]
```

```
[C] IncrementalCompressionState and cold boundaries
|
|-- page_compression: IncrementalCompressionState     owned by pagelist
|   |-- activity_serial: u48                          wrapping change token
|   |   `-- markActivity()                            preserves traversal progress
|   |-- last_serial: ?u64                             last inspected generation
|   |-- next_serial: u64                              prior allocation frontier
|   |-- flags.did_compress: bool                      success during this traversal
|   `-- flags.verifying: bool                         follow-up traversal state
|
|-- CompressionIterator                              temporary borrowed nodes
|   |-- current: *Node                                starts at oldest page
|   |-- active: *Node                                 first active-row page
|   `-- viewport_first / viewport_last: *Node         inclusive visible range
|       `-- Derive boundaries from pins and metadata
|
|-- eligible: complete history outside viewport
|   |-- Stop before active node                       exclude mixed boundary page
|   |-- Skip whole viewport node range                exclude partially visible pages
|   `-- Read metadata only                            never restore while scanning
|
`-- continuation: serials, not retained node pointers
    |-- Restart if marker vanished or became ineligible
    |-- Restart if a new generation precedes marker
    `-- reset() clears progress, preserves activity

PageList owns continuation state, not the scheduler. Boundaries are recomputed for each step, so changed viewport and active regions affect eligibility immediately.
Source:
src/terminal/PageList.zig
src/terminal/Terminal.zig
```

```
[[C] IncrementalCompressionState and ]
```

```
[D] PageList.compressIncremental()
|
|-- Check terminal_mem.canReclaim(.strict)
|   `-- Reset progress; return unsupported if unavailable
|
|-- Locate continuation with CompressionIterator
|   |-- Search cold prefix for exact last_serial
|   |-- Restart at oldest eligible page if marker invalid
|   `-- Save next_serial = page_serial
|
|-- Inspect at most 8 candidates
|   |-- Save last_serial for each inspected node
|   |-- Skip already-compressed nodes without restoring
|   `-- Attempt first resident node -> compressPage() -> [E]
|       |-- Set did_compress only on success
|       `-- Stop this step after one encoding attempt
|
`-- Finish or continue traversal
    |-- Return pending if active boundary not reached
    |-- Start verification if !verifying or did_compress
    |   `-- Clear cursor and success flag; return pending
    `-- Reset progress; return complete
        `-- Require a verification traversal with no successes

Eight candidates and one encoding attempt bound the work loop, not continuation lookup or wall-clock time. Verification can recompress pages restored between steps; complete does not mean every page was compressible.
Source:
src/terminal/PageList.zig
src/terminal/mem.zig
```

```
[[D] PageList.compressIncremental()]
```

```
[E] compression.Page and publication
|
|-- compression.Page                                 owns encoded bytes only
|   |-- page: page.Page                               complete metadata copy
|   |   |-- offsets / dimensions / dirty / bookkeeping
|   |   `-- memory                                    aliases node-owned mapping
|   |-- encoded: []u8                                 exact raw lz4 block
|   `-- alloc: Allocator                              borrowed release handle
|
|-- compressPage(node) -> bool
|   |-- Reject compressed nodes; use resident Page
|   |-- requiredScratch(raw_len) -> useful output limit
|   |   `-- Reserve representation overhead plus one byte
|   |-- Acquire temporary CompressionScratch
|   |   |-- Borrow pool item for standard-sized output
|   |   `-- Allocate temporary backing for larger output
|   |-- compression.Page.init(alloc, source, scratch, table)
|   |   |-- Borrow stack HashTable and scratch for this call
|   |   |-- lz4.compress(Page.memory) -> scratch
|   |   |-- Return null if encoding cannot save memory
|   |   `-- Duplicate exact encoded bytes; copy Page metadata
|   `-- Release scratch before attempting decommit
|       `-- Zero-decommit pooled scratch or free temporary backing
|
`-- Publish candidate after strict reclamation
    |-- terminal_mem.decommit(.strict, mapping, mapping.len)
    |   |-- Failure -> candidate.deinit(); return false
    |   `-- Success -> retain address range, reclaim physical backing
    `-- Install node.data.compressed; return true
        `-- Restore or inspect later -> [F]

The candidate never modifies its source before reclamation. Recoverable failures leave the resident node unchanged. The codec performs no VM operations; its allocator backing must outlive encoded bytes.
Source:
src/terminal/compress/Page.zig
src/terminal/PageList.zig
src/terminal/mem.zig
```

```
[[E] compression.Page and publication]
```

```
[F] Node access and PageList release
|
|-- Node.page() -> *Page
|   |-- Return resident Page directly
|   `-- Node.restore(.preserve)                        restore original mapping
|       |-- terminal_mem.recommit(page.memory)
|       |-- compression.Page.restore() -> Page
|       |   `-- Decode encoded into retained mapping
|       |-- compression.Page.deinit()                  free encoded bytes only
|       `-- Install node.data.resident; return pointer
|
|-- Node.pagePreservingState(alloc) -> !PreservedPage
|   |-- resident -> borrowed: *const Page
|   `-- compressed -> owned: { page, alloc }
|       |-- Allocate exact-sized aligned decode buffer
|       |-- compression.Page.cloneBuf(buffer) -> Page
|       |   `-- Copy metadata, rebase memory, decode into buffer
|       `-- Leave node compressed and original mapping untouched
|
|-- PreservedPage.deinit() -> void
|   |-- borrowed -> release nothing
|   `-- owned -> alloc.free(page.memory)               release independent copy
|
`-- PageList.deinit() -> void
    |-- Release tracked_pins map
    |-- Walk nodes -> Node.restore(.discard)
    |   |-- Recommit; skip decoding; free encoded bytes
    |   `-- Retain metadata only for backing release
    |-- Release backing by node.owned
    |   |-- heap -> page allocator frees mapping
    |   `-- pool -> releasePoolPage()
    |       |-- Native -> release whole pool item to allocator
    |       `-- Wasm -> zero and return item to shared free list
    `-- Return nodes; deinit page, node and pin pools

Access requires exclusive PageList access, including the borrowed preserved-page path. Decode failure at Node boundaries is fatal corruption, not ordinary allocation failure. Discarded contents must never be read before overwrite or destruction.
Source:
src/terminal/PageList.zig
src/terminal/compress/Page.zig
src/terminal/mem.zig
```

```
[[F] Node access and PageList release]
```
