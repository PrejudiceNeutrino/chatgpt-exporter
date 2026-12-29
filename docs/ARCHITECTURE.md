# Local pipeline
MV3 isolated content script captures mounted chat messages on user action. A service worker opens a dedicated React editor tab. Transfer a snapshot via ephemeral local storage, never query strings. The editor selects ordered turns, styles a safe print preview, creates local Word files, and calls Google only on request. No server.
 
Source of truth is src/model.ts. Math carries literal TeX without delimiters plus sanitized presentation MathML when available. Media data is a sanitized standalone SVG string or local raster data URL. Links are HTTP(S) or mailto only. Sizes/spacing in points, unitless line height, margins in mm. Warnings belong to turns or adapter reports.

- src/extract/index.ts exports synchronous extractDocument(root:Document):ExportDocument and extractSelection(selection:Selection):Turn | undefined. Turn ids match data-message-id or fallback. Also export sanitizeSvg(raw:string):string.
- src/render/index.ts exports async renderDocx(doc:ExportDocument,format:Format):Promise<Report<Blob>>. Lead owns src/preview.tsx and print PDF. Rendering agent owns DOCX and independent PDF feasibility and validation probes.
- src/google/index.ts exports async exportGoogle(doc:ExportDocument,format:Format,options:GoogleOptions,progress:Progress):Promise<Report<string>> returning a Docs URL and listFolders():Promise<{id:string;name:string}[]> using drive.file scope. Import renderDocx from ../render for conversion. No silent retries on creation.
- src/presets.ts exports defaultFormat():Format. No module should import UI. Tests use Vitest with jsdom. Integration uses Playwright on the packaged extension and synthetic ChatGPT route.
