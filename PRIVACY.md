# Privacy

The extension runs on the top-level chatgpt.com page. It inspects loaded messages and formulas to place controls. When you start an export, it can read the conversation title and URL, message identifiers, prompts, replies, selection, links, formulas, tables and accessible visuals. The editor can receive more loaded messages than you ultimately select. Review the preview and prompt checkbox before exporting.

## On your device

- Conversation snapshots pass between tabs in memory. Pending transfers expire after one minute. Deferred selection and original-print references can remain for ten minutes. Close the editor and source tab to end their sessions.
- Chrome extension storage holds preferences, formatting presets and toolbar position. Editor local storage remembers sidebar width and page gap. Clipboard actions write the selected representation to the system clipboard, where clipboard history or sync may retain it. Pasting into Docs shares it with Google.
- Word files are generated locally. A DOCX can include the chat URL, message IDs, capture time, equation sources and diagram data in its package, even when you omit a visible appendix. PDF uses Chrome printing. Links, titles and browser print metadata can remain. Disable headers and footers to avoid printing URLs and dates. Downloads, history, cloud printers and synced folders have their own retention rules.
- **Load linked images** requests missing images from the listed hosts. Hosts can receive your IP address and the full image request path, including any URL tokens. Original chat printing uses the open page and its resources.

## Optional Google connection

Chrome Identity handles authorization and token caching. The only requested OAuth scope is [drive.file](https://developers.google.com/workspace/drive/api/guides/api-specific-auth), limited to files the app creates or receives access to. Google classifies this per-file scope as non-sensitive. Folder lookup and creation send queries or folder names.

Direct export sends Google the title, selected content including any included prompts, formatting and folder choice. Source mode sends formatted text. Conversion uploads a generated DOCX including embedded media, capture time and equation sources. The conversion path clears the chat URL and replaces message IDs in package metadata. Links and identifiers in content may remain. The exporter reads the resulting document back for checks. Destination folder permissions may expose the document to others.

Remove the app in [Google Account connections](https://myaccount.google.com/connections) to revoke access. Delete unwanted files separately in Drive. Uninstalling the extension does not remove exports or revoke access on Google's side.
