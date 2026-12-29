# Exporting a conversation

## Select content

- Use the **G**, **W** or **PDF** icon below the answer on the right to preview just that response. These icons sit on their own line above ChatGPT’s copy and feedback buttons.
- The picker shows a prompt excerpt above each response excerpt. The checkbox selects the answer. **Include matching prompts** adds the corresponding questions to the document. **Unavailable** means the extension could not identify a loaded prompt for that answer.
- Use the floating toolbar’s **G**, **W**, or **PDF** button to preview all loaded responses with that destination selected. The conversation icon opens the expanded response picker even when text is highlighted. If detection fails, click the outlined answer to preview that section or press Escape to cancel. Verify that the outline covers the intended content. Expand the response count for checkboxes, **Select all**, **Clear** and **Include matching prompts**.
- Highlight part of one message first to use only that range. A blue dot indicates selected text. A selection that cuts through a rendered formula includes that whole formula. An explicitly highlighted prompt is itself the selected content. Clear a cross-message selection and use the checkboxes instead.
- Review the count and preview. Scroll through long chats first. Messages removed by virtual scrolling, alternate branches, hidden responses, and content still streaming may be absent. Export in sections if necessary. Single-response previews capture the answer and matching prompts, with short excerpts for other messages. Keep the same conversation open while expanding the selection. After ten minutes or a chat layout change, open **Choose responses** again for a fresh capture.

Keep the ChatGPT tab open until the preview appears. Export does not start until you confirm the destination in the editor. Click the gear to change defaults. Press Escape to dismiss the panel. Drag the six dots, or double-click them to reset the toolbar.

## Copy an equation

Hover over a rendered equation and click an icon, then paste with Ctrl+V.

- **W** copies bare MathML for Word.
- **G** prepares a native Google Docs equation without OAuth. Press Ctrl+V in the document and check the notation. This experimental clipboard format is undocumented. If conversion stops, the previous clipboard contents remain in place, so do not paste. Use the image button for a visual copy. The [compatibility matrix](DOCS-EQUATIONS.md) distinguishes local encoding from live verification.
- **Image** copies a high-resolution transparent PNG.
- **Code** copies the original LaTeX when available.

Under **Toolbar & equation copy** change the button order or turn hover controls off.

## Customize

Choose Standard, Math-focused, Traditional, Compact or Large print. Each option shows its current body font and size. The selected preset also shows display equation size and page margins. Changes save locally to the current preset. Under **Destination defaults**, choose a starting preset for each export type. Selecting a preset in the editor also saves it for that destination. Editing one preset affects all destinations that use it. In **Typography**, choose a category to see its supported controls. Sizes and paragraph gaps use points. Line spacing is a multiplier. Inline items inherit their paragraph's layout. Math typesetting uses dedicated fonts. Destination applications may substitute fonts.

**Page layout** controls A4, Letter or Legal paper, orientation, margins in millimeters and Word's Web Layout preference. **Manage preset** exports or imports the active preset as JSON. Import replaces just that preset, including its page options. Reset restores the selected preset. The JSON excludes the chat, account information, folder and prompt preferences.

Under **Equations & diagrams**, set the automatic equation size floor (9 pt by default). Long formulas can wrap at operators. If an expression cannot fit, check the warning and try landscape or smaller margins. Word and Google Drive imports default to a high-resolution inline image when the converter detects a risk of losing notation. The export warning identifies each replacement by equation number. Images preserve appearance but cannot be edited as equations. If rendering fails, the complete source appears instead. Choose **Show original source** to skip automatic image fallback. Google Docs source mode always writes source. A successful import cannot guarantee identical rendering in another application.

**Print optimized** improves contrast for light SVG labels and axes on white paper. **Original colors and background** restores the sampled solid background. **Grayscale** converts vector colors to shades of gray. Check diagrams that use overlapping objects or color to convey meaning. These settings apply to SVG diagrams.

With multiple responses selected for Word or PDF, open **Manual page breaks** and choose which responses should start on a new page. A matching prompt travels with its answer when included.

## Choose a destination

- **Google Docs** needs [one-time configuration](GOOGLE.md). Use **Drive folder** to load accessible folders or create one. Check the sharing settings of the destination. Word conversion preserves a visible equation source appendix. Direct source mode favors editable literal math and plain table rows. Both create a new file. The desktop preview represents the source document, so compare the opened Google Doc with it. If an error mentions a partially created file, inspect Drive before retrying.
- **Word** downloads a DOCX. Review any warnings and inspect complicated expressions. The file contains the conversation URL, message IDs, capture time and original equation data in custom XML. Remove private metadata before sharing externally.
- **PDF** keeps supported framed chat cards together, including grid columns, colors, borders and equation content. Very tall or scrolling cards, interactive content and inaccessible images may fall back to ordinary document blocks or placeholders.
- **Load linked images** appears for visible HTTPS images that Chrome could display but the exporter could not embed. The button requests images from the listed hosts for this PDF. Sites may reject requests or require an active session. If an image is missing, keep the chat open and try printing the original reply.
- **Original chat layout** is available when you use the PDF icon under one reply and export that reply alone. Expand it and click **Print original reply** within ten minutes. This uses the live ChatGPT tab and its loaded images. Keep the answer open and enable **Background graphics** in Chrome. Check the print preview for page breaks, changed colors and clipped or unloaded content. This path uses the browser's print layout and skips document presets, title and appendix.
- **Print / Save as PDF** opens Chrome's print dialog. Choose **Save as PDF**, disable headers and footers and check paper size, orientation and scale. Enable background graphics for shaded elements if needed. Check final page breaks there. The preview measures pages with the chosen paper size and margins. Use the same paper and orientation with default scaling. Printer settings can change the final pagination. Select **Include equation source appendix** to preserve copyable source in the PDF.
- **Save equation sources** exports the current selection's ordered delimited TeX or MathML as a separate text file.

## When something is missing

The extension reads the visible document structure. A missing control after an update usually requires a page refresh. Inspect warnings about inaccessible cross-origin images, diagrams, canvas snapshots and unsupported expressions. Scripting, animations, videos and embedded applications are not exported as live content. See [compatibility](COMPATIBILITY.md) for tested behavior.
