# Static canvas publication

Place public canvas snapshots in `viewer/canvases/<group>/<slug>.json`. The group directory names the section in the library. Each filename supplies a stable, globally unique URL slug. The build discovers every JSON snapshot in these directories and validates it against [the public format](../src/viewer/format.ts).

```sh
npm run build:viewer
python3 -m http.server --directory dist-viewer 8080
```

Open `http://localhost:8080/` for the workspace or `http://localhost:8080/?canvas=new-diagram-canvas-3` for a direct link. The build takes optional `--canvases <directory>` and `--out <directory>` arguments after `--`.

## Client profiles

Select the release at build time with `npm run build:client -- --profile static` or `npm run build:client -- --profile authoring`. The existing `build:viewer` and `build` commands also select those targets. The static entry opens the first published canvas beside its Explorer. Search, connection navigation, published views, Stats, and source navigation run in the browser. The authoring entry includes the editor. After building it, run `npm run start:authoring` from the checkout to serve it on loopback with the backend, agent and language-server features enabled. The static viewer renders independently from public snapshots using its own DOM camera.

The static build checks imports in the main graph, lazy chunks and workers. Project-owned runtime modules are limited to the viewer and its explicitly shared rendering files. Fetches go through the reader in [assets.ts](../src/viewer/assets.ts), which validates release-relative catalog and snapshot paths, rejects redirects, omits credentials and validates JSON before rendering.

### Verify a release locally

Run `npm run check:client-profiles` with Playwright Chromium installed, or set `CHROME_PATH` to a compatible Chrome executable. The command builds both profiles, exercises the viewer over a file-only HTTP server, and exercises API-backed editing, live registration, and comparison navigation against a disposable authoring store. Use `npm run check:static-client` for the static gate alone. Set `CLIENT_CANVASES` to the snapshot directory used for the release.

The static check verifies discovery, every sample canvas, a node jump, camera and connector geometry, touch pan and pinch, browser navigation, malformed data URLs and redirects under `/ide2/`. Deliberate failures check detection of an API request, socket, direct fetch, forbidden module and broken link. The local evidence file at `tests/browser/viewer/.results/static.json` records file hashes, inspected modules, browser version, requests, journeys and controls. Set `CLIENT_PROFILE_REPORT` to select a different report path. Repeat the visitor journey on the production HTTPS domain before public release.

## Refresh snapshots from the workspace

```sh
npm run export:viewer
npm run build:viewer
```

The [release selection](canvas.selection.json) pins the workspace revision, metadata and viewport for **new-diagram canvas 3**. The exporter reads its content-addressed records from `.diagrams/`. To publish another selection, use `npm run export:viewer -- --store <store> --selection <file> --canvases <directory>`. The selection's group names the destination subdirectory.

Snapshots contain the visible diagram rows, styling, layout, camera, connection geometry and public jump targets. For a canvas with a registered source archive, the exporter verifies the pinned files, exports node-to-line ranges and precomputes workload statistics. The build packages only referenced files from `viewer/canvases/_sources/` as content-addressed plain text. The source pane loads a file when opened. Visible diagram prose becomes public. The exporter freezes edge routes using grid geometry, including an endpoint-only route where obstacles prevent a full route. Building previously exported snapshots requires only the input directory and the viewer code.

## Deploy

Upload the contents of `dist-viewer/` to a static HTTP host. The build prints raw bytes and per-file gzip totals for JavaScript, JSON and other assets.

- `assets/` holds the runtime. Canvas content changes preserve the URLs and bytes of identical runtime assets.
- `data/` holds a hashed catalog and one hashed JSON file per distinct snapshot. Opening the workspace loads the catalog, current canvas snapshot and renderer. Source text loads on demand.
- `index.html` pins the catalog. Upload immutable assets and data first, then replace this file. Keep earlier referenced files for open tabs and rollback. Serve hashed files with immutable caching and revalidate the HTML entry.

