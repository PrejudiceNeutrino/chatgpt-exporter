# ChatGPT Exporter

A local Manifest V3 extension for scientific conversations on chatgpt.com. Copy an equation on hover, preview selected responses, save an editable Word file or print to PDF. An optional Google Cloud client enables new native Google Docs.

**0.2.0 local preview** · [User guide](docs/USER_GUIDE.md) · [Google setup](docs/GOOGLE.md) · [Verification matrix](docs/COMPATIBILITY.md) · [Architecture](docs/ARCHITECTURE.md)

## Install in desktop Chrome

1. Keep the supplied `dist` directory in a stable location. For the ZIP, extract it first and use the folder containing `manifest.json`. For a source checkout, build it as described below.
2. Open `chrome://extensions`, enable **Developer mode**, select **Load unpacked**, and choose that directory. Do not choose the repository root.
3. Refresh ChatGPT. The floating controls appear near the upper right. Open the gear and choose **Try sample** for a practice document. If another export extension is active, the two toolbars may overlap. Drag the six-dot handle to move this one.
4. For Word, select **Word → Download Word**. For PDF, choose **PDF → Print / Save as PDF**, then **Save as PDF** in Chrome. The PDF flow requires Chrome's dialog.
5. To enable Google Docs, follow the [OAuth guide](docs/GOOGLE.md) from this project's source directory. Keep the same unpacked path throughout registration and rebuild. The offline ZIP contains no OAuth client.

To update, rebuild the same folder, press **Reload** on the extension card and refresh ChatGPT. Reloading a preview discards the captured chat. Removing the extension deletes its saved preferences, so export any presets you want to keep first.

## Build and test

Use Node.js 22.12 or later in the 22 series and npm. From this directory in PowerShell run

```powershell
npm.cmd ci
npm.cmd run check
npx.cmd playwright install chromium --no-shell
npm.cmd run e2e
```

The check runs TypeScript, ESLint, Vitest and a production build. The browser suites run in fresh Chromium profiles on synthetic content. They regenerate [the Word sample](samples/science.docx) and [the print sample](samples/science.pdf). These files include a catalase example and are intentionally separate from any private chat. The browser tests simulate the final clipboard write, user consent and Google responses. The fidelity suite checks Word equations, diagram styling, source conflicts and an actual multi-page PDF. The pagination suite compares preview sheets against Chromium print output. Word Desktop checks are separate. See [Word validation](docs/WORD.md).

After an unconfigured build use `node scripts/archive.mjs` to produce a local ZIP under `release`. The script refuses to distribute an OAuth-configured manifest. Source dependencies are pinned in package-lock.json. The generated extension includes dependency notices.

## Verification boundary

The installed build passed local browser testing on an intercepted chat page, and the sample Word and PDF pages were checked visually. Live Google consent, pageless application, import fidelity and equation editability require an authorized account. No append or overwrite action is available. The current signed-in ChatGPT interface has not been tested on a personal profile.
