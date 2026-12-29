# Exporting a conversation

## Select content

- Use the **G**, **W** or **PDF** icon on the right of the action row below an answer to preview just that answer. If the action row is unavailable, look directly beneath the response.
- The picker shows a prompt excerpt above each response excerpt. The checkbox selects the answer. **Include matching prompts** adds the corresponding questions to the document. **Unavailable** means the extension could not identify a loaded prompt for that answer.
- Use the floating toolbar’s **G**, **W**, or **PDF** button to preview all loaded responses with that destination selected. The conversation icon opens the expanded response picker even when text is highlighted. If detection fails, click the outlined answer to preview that section or press Escape to cancel. Verify that the outline covers the intended content. Expand the response count for checkboxes, **Select all**, **Clear** and **Include matching prompts**.
- Highlight part of one message first to use only that range. A blue dot indicates selected text. A selection that cuts through a rendered formula includes that whole formula. An explicitly highlighted prompt is itself the selected content. Clear a cross-message selection and use the checkboxes instead.
- Review the count and preview. Scroll through long chats first. Messages removed by virtual scrolling, alternate branches, hidden responses, and content still streaming may be absent. Export in sections if necessary. The editor works from a snapshot. Reopen it for a later version.

Keep the ChatGPT tab open until the preview appears. Export does not start until you confirm the destination in the editor. Click the gear to change defaults. Press Escape to dismiss the panel. Drag the six dots, or double-click them to reset the toolbar.

## Copy an equation

Hover over a rendered assistant equation that exposes its TeX, move to the small overlapping-squares button, then click. Paste into the target app. The default is the exact LaTeX expression without enclosing delimiters. An ordinary paste into a document may show plain text.

Under **Settings → Toolbar & equation copy** choose **Rendered image (PNG)** for a visual paste on a white background, **LaTeX source** for editable text, or **Off**. A PNG is a picture. Use Word export for native equations. If a formula is too large, unsupported, or clipboard access is blocked, try source mode or use **Save equation sources** in the preview. Raw delimiters in ordinary text can be exported but do not get a hover control.

## Customize

Choose scientific notes, mathematical derivations, academic research, compact reference, or visual explanations. Changes save locally to the current preset. In **Typography**, choose one of 16 categories, then its family, size, weight, color, alignment, line height and spacing. Sizes and paragraph gaps use points. Line spacing is a multiplier. Inline items inherit their paragraph's layout. Math typesetting uses dedicated fonts. Destination applications may substitute fonts.

**Page layout** controls A4, Letter or Legal paper, orientation, margins in millimeters and Word's Web Layout preference. **Manage preset** exports or imports the active preset as JSON. Import replaces just that preset, including its page options. Reset restores the selected preset. The JSON excludes the chat, account information, folder and prompt preferences.

## Choose a destination

- **Google Docs** needs [one-time configuration](GOOGLE.md). Use **Drive folder** to load accessible folders or create one. Check the sharing settings of the destination. Word conversion preserves a visible equation source appendix. Direct source mode favors editable literal math and plain table rows. Both create a new file. The desktop preview represents the source document, so compare the opened Google Doc with it. If an error mentions a partially created file, inspect Drive before retrying.
- **Word** downloads a DOCX. Review any warnings and inspect complicated expressions. The file contains the conversation URL, message IDs, capture time and original equation data in custom XML. Remove private metadata before sharing externally.
- **PDF** opens Chrome's print dialog. Choose **Save as PDF**, disable headers and footers and check paper size, orientation and scale. Enable background graphics for shaded elements if needed. Check final page breaks there. The in-extension preview is continuous. Select **Include equation source appendix** to preserve copyable source in the PDF.
- **Save equation sources** exports the current selection's ordered delimited TeX or MathML as a separate text file.

## When something is missing

The extension reads the visible document structure. A missing control after an update usually requires a page refresh. Inspect warnings about inaccessible cross-origin images, diagrams, canvas snapshots and unsupported expressions. Scripting, animations, videos and embedded applications are not exported as live content. See [compatibility](COMPATIBILITY.md) for tested behavior.
