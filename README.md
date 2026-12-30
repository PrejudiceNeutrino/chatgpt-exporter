# ChatGPT Exporter

**Save a ChatGPT answer as a PDF, turn a conversation into editable notes, or copy a single equation into Word or Google Docs.** This desktop Chrome extension lets you choose what to keep and see the pages before you export.

**[Download ChatGPT Exporter v0.2.15 for Chrome (ZIP)](https://github.com/PrejudiceNeutrino/chatgpt-exporter/releases/download/v0.2.15/chatgpt-exporter-0.2.15.zip)** | [Installation instructions](#install-in-chrome) | [SHA-256](https://github.com/PrejudiceNeutrino/chatgpt-exporter/releases/download/v0.2.15/chatgpt-exporter-0.2.15.zip.sha256)

> [!NOTE]
> To export a whole document directly to Google Docs, [set up Google OAuth](docs/GOOGLE.md#connect-google-docs). Word and PDF exports and copying individual equations into an existing Google Doc work without this setup.

[MIT license](LICENSE) | [Privacy](PRIVACY.md) | [Google setup](docs/GOOGLE.md) | [Changes](CHANGELOG.md)

[Sample PDF](samples/science.pdf) · [Sample Word file](samples/science.docx?raw=true) · [User guide](docs/USER_GUIDE.md)

![PDF preview with a damped spring equation, a vector plot, two amplitude cards and a sidebar for choosing responses](docs/images/preview.png)

ChatGPT Exporter is independently developed and unofficial. It is not affiliated with, endorsed by, or sponsored by OpenAI, Google, or Microsoft.

## Pick the output you need

| If you want to | Choose | What to expect |
| --- | --- | --- |
| Keep the look of charts, code blocks and information cards | **PDF** | Check page breaks, captions and tables, then save through Chrome's print dialog. |
| Keep writing or change the math | **Word** | Download a local DOCX with editable text and supported Word equations. Card contents become text you can revise. |
| Collaborate on a document | **Google Docs** | Create a Doc in Drive after [setting up Google sign-in](docs/GOOGLE.md). Conversion can change equation formatting. |
| Add one formula to existing notes | **Hover over the equation** | Copy directly into Word or Docs without setting up Google Cloud. |

**Word and PDF work locally.** You can start with either one as soon as you install the extension.

## Start under any reply

Click **G**, **W** or **PDF** beneath a reply to open that answer in the editor. For a longer conversation, use the floating toolbar to select several replies. The sidebar pairs each answer with its prompt so you can find the right exchange. Turn on **Include matching prompts** to put the questions in the document too.

![A sample chat showing the floating toolbar, equation copy controls and three export icons under the reply](docs/images/chat.png)

Only need a paragraph? Highlight it before clicking an export button. For older replies, scroll them into view first. The extension reads messages currently loaded on the page.

## Copy a single equation

Hover over a formula, choose an icon and press **Ctrl+V** where you want it.

- **W** copies MathML for Word versions that accept editable equations.
- **G** copies a supported expression as a native Google Docs equation. This experimental feature uses an undocumented clipboard format that can change.
- **Code** copies the original LaTeX when available.
- **Image** copies a high-resolution transparent PNG for visual fidelity.

The [Google Docs test record](docs/DOCS-EQUATIONS.md) includes 174 verified editable examples, from fractions and derivatives to ions and isotopes. [Matrices, aligned rows and some labelled arrows](docs/DOCS-REJECTIONS.md) need another format. If **G** rejects an expression, your previous clipboard contents stay in place. Choose **Image** or **Code** before pasting.

## From equations to a printable page

The PDF below combines the time-dependent Schrödinger equation, a two-state matrix equation, a simulated interference image, the net photosynthesis reaction and a table checking the atom counts. Supported SVG plots such as the spring graph above stay vector in Chrome PDF output. Embedded PNGs keep their original resolution.

![Light and matter in PDF preview with two equations, an interference pattern, photosynthesis and an atom balance table](docs/images/science.png)

For editable math, try Word or copy a supported expression into an existing Google Doc. The 174 live checks cover **individual pastes**, including chemical notation. Direct whole-document Google export uses a different path. Automated tests simulate Google authorization and conversion. Review imported equations before relying on them.

## Make the document yours

Drag the sidebar edge to give the settings more room. Double-click it to reset the width. Set fonts, spacing and margins once, then save a different default preset for each destination.

![Word preview with a wider sidebar showing typography, alignment, color and spacing settings](docs/images/word.png)

- **Review the pages.** Jump to a page, fit the width or hold **Ctrl** and scroll to zoom the document. Zoom and page gaps affect only the preview.
- **Control the output.** Change paper size, orientation and margins, or insert manual page breaks between selected replies in Word and PDF.
- **Recover missing pictures.** In PDF mode, **Load linked images** requests photos from the listed sites. If a site declines, try **Original chat layout** for one reply while the chat is open.
- **Check the export notes.** The editor flags content that needed a fallback. You can also save equation sources for later use.

*Screenshots show the installed extension in Chromium using a sample conversation. [Recreate them locally](scripts/screenshots.mjs) with `node scripts/screenshots.mjs` after building and installing Playwright Chromium.*

## Install in Chrome

Use desktop Chrome 120 or newer. The release ZIP needs no Node.js or build tools.

1. [Download the extension ZIP](https://github.com/PrejudiceNeutrino/chatgpt-exporter/releases/download/v0.2.15/chatgpt-exporter-0.2.15.zip) and extract it into a folder you plan to keep. The **Source code** archives on GitHub require a build.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the extracted folder containing `manifest.json`.
4. Refresh [ChatGPT](https://chatgpt.com/). Open the toolbar gear and choose **Try sample**.

To update, replace the files in that same folder, click **Reload** on the extension card and refresh ChatGPT. Export your custom presets before uninstalling.

### Build from source

For development or [direct Google Docs export](docs/GOOGLE.md), use Node.js 22.12 or later in the 22 series.

1. Use **Code → Download ZIP** on GitHub and extract it, or clone the repository.
2. Open PowerShell in the folder containing `package.json` and run

   ```powershell
   npm.cmd ci
   npm.cmd run build
   ```

3. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, and select the newly created **dist** folder.
4. Refresh [ChatGPT](https://chatgpt.com/). Click the gear on the floating toolbar and choose **Try sample** to explore the editor.

To update, rebuild in the same folder, click **Reload** on the extension card, and refresh ChatGPT. Export any custom presets before uninstalling.

### Where your content goes

The extension creates Word files and PDFs locally. **Load linked images** requests missing pictures from the sites listed in the preview. Creating a Google Doc sends the selected content to Google. Word files include the source URL, message IDs, capture time, and equation data. Review that metadata before sharing.

<details>
<summary><strong>Development and testing</strong></summary>

After installing dependencies, run

```powershell
npm.cmd run check
npx.cmd playwright install chromium --no-shell
npm.cmd run e2e
```

The checks cover types, linting, unit tests, and the production build. Browser tests run in fresh Chromium profiles using sample conversations and regenerate the sample documents. Google account and API responses are simulated in the automated suites.

Run `node scripts/archive.mjs` after a build without OAuth settings to create a local ZIP under `release`.

[Architecture](docs/ARCHITECTURE.md) · [Supported formats and limitations](docs/COMPATIBILITY.md) · [Word validation](docs/WORD.md)

</details>

## Project information

The original project code is available under the [MIT license](LICENSE). [Third-party licenses](THIRD_PARTY.md) apply to bundled libraries, fonts and icons. The license grants no trademark rights.

[Contribute](CONTRIBUTING.md) | [Report a security issue](SECURITY.md) | [Publication checklist](docs/RELEASE.md)
