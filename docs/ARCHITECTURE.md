# ChatGPT Exporter architecture

## Data flow
MV3 isolated content script captures mounted chat messages on user action. A service worker opens a dedicated React editor tab. Transfer a one-use snapshot directly from the isolated script via tab messaging. Only an opaque nonce and tab number enter the URL fragment. Discard unused captures after 60 seconds. For a focused response, capture the matching prompt and full answer plus inexpensive text excerpts for the picker. A second single-use key allows the editor to request the full conversation within ten minutes. The content script checks the URL and weak references to the original message roots before expansion. The editor selects ordered turns, styles a safe print preview, creates local Word files, and calls Google only on request. No server.

Source of truth is src/model.ts. Math carries literal TeX without delimiters plus sanitized presentation MathML when available. Captured MathML takes precedence in the rendered document. A mismatch with the regenerated presentation tree triggers a warning and native MathML preview. The source appendix preserves the original input. PDF pagination clones the rendered article after layout, repeating headers and keeping figure captions with the image. Chrome prints those same sheets. Media data is a sanitized standalone SVG string or local raster data URL. Links are HTTP(S) or mailto only. Sizes/spacing in points, unitless line height, margins in mm. Warnings belong to turns or adapter reports.

- src/extract/index.ts exports synchronous extractDocument(root:Document):ExportDocument and extractSelection(selection:Selection):Turn | undefined. Turn ids match data-message-id or fallback. Also export sanitizeSvg(raw:string):string.
- src/render/index.ts exports async renderDocx(doc:ExportDocument,format:Format):Promise<Report<Blob>>. Its OOXML package uses a separate numbered list definition per list, a merged-cell grid, native Office Math and a custom source part. The preview uses the same tree but its own React rendering and print CSS.
- src/google/index.ts exports async exportGoogle(doc:ExportDocument,format:Format,options:GoogleOptions,progress:Progress):Promise<Report<string>> returning a Docs URL and listFolders():Promise<{id:string;name:string}[]> using drive.file scope. Import renderDocx from ../render for conversion. No silent retries on creation.
- src/presets.ts exports defaultFormat():Format. The adapters do not depend on UI modules. src/equations.ts shares source serialization and the optional appendix across destinations.

## Build and trust boundaries

Vite bundles React and the editor. A separate esbuild pass emits isolated content and worker scripts without module imports. The build copies original toolbar icons and local font assets. scripts/package.mjs generates the manifest. The unconfigured build only needs storage and a static match for the top-level ChatGPT page. A client ID enables identity and the two Google API hosts. Neither mode needs broad tab access, clipboard read access or a server. The extension action opens settings on ChatGPT and opens ChatGPT when used on an unrelated site.

The closed shadow root contains preferences and the floating toolbar. Per-message controls are excluded from capture. User actions initiate capture, clipboard writes and exports. Content scripts receive no Google token. Storage holds styles, non-sensitive preferences and toolbar position. Conversation snapshots stay in tab memory. The editor checks local message availability and clears the transfer URL. The preview title and saved files may be visible in browser history, downloads or OS recent items.

Capture traverses a restricted set of elements. The SVG and MathML filters rebuild only accepted XML elements and attributes. When canvas readback fails for an already displayed HTTPS image, the snapshot may retain its URL. The PDF editor requests these images only on explicit opt-in, using image elements with no referrer. The extension has no additional host permissions. Safe image pixels are read from the loaded page where possible. React escapes text and KaTeX runs with command trust disabled and expansion bounds. The hover image uses a freshly typeset equation, embedded fonts and a cropped local canvas. Blocked commands fall back to source or sanitized MathML. JSON imports construct a fresh, bounded format using the supported categories, families, numeric ranges and colors.

The Google adapter sends only the selected document to official API endpoints with browser-managed OAuth. Drive import strips the original URL and turn IDs. Creation is never automatically retried. A readback can detect missing content and report counts. It cannot verify equivalent equation semantics. See [Google setup](GOOGLE.md).

## Development background

Early planning included a review of publicly advertised functionality, manifest declarations and user-provided screenshots. The extension implements its own interface and export adapters.
