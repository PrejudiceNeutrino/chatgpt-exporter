# ChatGPT Exporter

Turn a ChatGPT answer into a Word document, a PDF, or a Google Doc. If you only need one equation, hover over it and paste it straight into your notes.

[Install in Chrome](#install-in-chrome) · [View a sample PDF](samples/science.pdf) · [Download a Word sample](samples/science.docx?raw=true) · [User guide](docs/USER_GUIDE.md)

![PDF preview of a sample physics answer with a typeset equation, a damped wave diagram, and controls for selecting responses, zooming, and saving](docs/images/preview.png)

## From a chat to a document

Imagine you asked why a spring stops bouncing. You want the explanation, equation, and graph in your study notes, but you can leave out the rest of the conversation.

1. Click **PDF** beneath the answer. The preview opens in a new tab.
2. Give the document a title. Check **Include matching prompts** if you want your question above the answer.
3. Choose **Print / Save as PDF**, then **Save as PDF** in Chrome. For an editable file, switch to **Word** and click **Download Word**.

For several answers, use the floating toolbar to choose responses. You can also highlight a passage and export just that selection. In long chats, scroll to the replies you need first. The extension can only capture messages currently loaded on the page.

![The same sample answer in a test conversation. Four copy buttons appear beside the equation, and three export buttons appear beneath the reply.](docs/images/chat.png)

*Both screenshots show the installed extension running on a sample conversation in Chromium.*

## Copy one equation

Hover over a formula, choose an icon, then press **Ctrl+V** in the destination document.

| Choose | What you get |
| --- | --- |
| **W** | An editable equation in Word versions that accept MathML |
| **G** | An experimental native Google Docs equation. [Check which expressions have been tested](docs/DOCS-EQUATIONS.md) |
| **Code** | The original LaTeX source, when available |
| **Image** | A high-resolution transparent PNG for layouts such as matrices and piecewise functions |

**Copying into an existing Google Doc works without Google Cloud setup.** Hover over a formula, choose **G**, then use Ctrl+V in Docs. The [live test results](docs/DOCS-REJECTIONS.md) cover 174 editable examples, including chemical formulas, ions, isotopes and derivatives. Matrices, aligned rows and labelled arrows still need a different format.

Creating a whole Google Doc from the export window requires [Google sign-in setup](docs/GOOGLE.md). Whole-document conversion can change equation formatting. If the G button refuses a formula, your clipboard keeps its previous contents. Choose the image button explicitly for a visual copy. The clipboard feature uses an undocumented Google Docs format that may change.

## Adjust the layout

- **Word** keeps supported equations editable and preserves headings, lists, tables, and code. Choose an image or the full source for formulas Word cannot represent.
- **PDF** lets you review page breaks, repeat table headers, and keep diagrams with their captions. Zoom and page gaps change the preview. Paper size, margins, and manual breaks change the saved document.
- **Original chat layout** prints one reply from the open chat. Try it when a visual card or image looks different in the preview.
- **Presets** save your typography and page settings locally. You can choose a different default for each destination.

## Install in Chrome

This repository contains the source for a locally installed Chrome extension. Use desktop Chrome 120 or newer and Node.js 22.12 or later in the 22 series.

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
