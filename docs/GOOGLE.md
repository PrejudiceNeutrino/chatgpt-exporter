# Google Docs setup and verification

Word and print export work without Google credentials. The local build only adds Google host access and Chrome identity permission when you supply a Google client ID.

## Connect a development account

1. Use a regular desktop Chrome profile signed in to the test account. From the project root, run `npm.cmd ci` and `npm.cmd run build`. In `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select the project's **dist** directory. Copy the extension ID from its card.
2. In [Google Cloud](https://console.cloud.google.com/), select or create a development project. Enable the [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com) and the [Google Docs API](https://console.cloud.google.com/apis/library/docs.googleapis.com) in that project.
3. In **Google Auth Platform**, configure branding and audience. For an external app in testing, add the signed-in account under **Audience → Test users**. Under **Data Access**, add only `https://www.googleapis.com/auth/drive.file`. The [Docs batch API](https://developers.google.com/workspace/docs/api/reference/rest/v1/documents/batchUpdate) accepts this scope too.
4. In [Clients](https://console.cloud.google.com/auth/clients), create a **Chrome Extension** OAuth client. Use the ID from step 1 as the **Item ID**. Copy the client ID ending in `.apps.googleusercontent.com`. See [Chrome's OAuth setup](https://developer.chrome.com/docs/extensions/how-to/integrate/oauth).
5. In the project root create the ignored file `.env.local`. Replace the placeholder with that ID.

   ```dotenv
   GOOGLE_CLIENT_ID=YOUR_CLIENT_ID.apps.googleusercontent.com
   ```

6. Run `npm.cmd run build` again. In `chrome://extensions` reload the same unpacked extension, check its ID, then refresh ChatGPT and close any older export editors. If Chrome disables the extension pending approval, review the added permissions and re-enable it.
7. Choose Google Docs in the export editor. Request folders or export to start interactive authorization. Review the account and scope before granting access.

Keep the unpacked directory path stable. If you already have a [public Chrome extension key](https://developer.chrome.com/docs/extensions/reference/manifest/key), you can set `EXTENSION_KEY` to the single-line public base64 value in `.env.local` **before** step 1. Recheck the ID after a move or key change. Never place private keys, OAuth client secrets, downloaded credentials or access tokens in the project. The client ID is visible in the configured local manifest. Keep configured builds out of source control.

## Files, permissions and privacy

The [per-file Drive scope](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) allows access to items granted to the app. A new install may have an empty folder list. Choose My Drive, create a folder through the exporter, or select a writable app-accessible folder. For other locations you can move the finished Doc in Drive. Check folder sharing before exporting sensitive material. The extension does not change sharing settings.

[Chrome Identity](https://developer.chrome.com/docs/extensions/reference/api/identity) handles consent and token caching. Folder operations send folder queries or the new name. Export sends the title, selected content, formatting and chosen parent to Google. Conversion also uploads embedded media and the generated source data, with conversation URL and original turn IDs removed from the package metadata. Links and identifiers present in the visible selection itself are retained. Revoke access through [Google Account connections](https://myaccount.google.com/connections).

Each export creates a new Doc. There is no append or overwrite operation. Existing-file behavior needs live testing with concurrent edits, revisions, lists, tables and multiple tabs before it can be offered safely.

## Equation modes

| Option | What goes into Docs | How the result is checked |
| --- | --- | --- |
| Convert Word + source appendix | [Drive converts a local DOCX](https://developers.google.com/workspace/drive/api/guides/manage-uploads#import_to_google_docs_types) containing styled text, tables, illustrations and Word math. An additional visible section lists every equation's TeX or MathML in order. | The exporter checks the saved file type, content, structure and available style data. Review all warnings and verify notation and editability in Docs. |
| Editable LaTeX source | The Docs API inserts styled text directly. Inline and displayed equations have explicit TeX delimiters, or literal MathML when TeX is unavailable. Lists use text markers. Tables become separated text rows and media become descriptions. | The exporter compares the entire inserted text with the saved text. Use this mode when conversion changes notation. |

The [Docs request catalog](https://developers.google.com/workspace/docs/api/reference/rest/v1/documents/request) exposes no direct equation insertion operation. Its image insertion route needs publicly accessible image URLs. This exporter never publishes private images to meet that requirement. Word import may flatten mathematical notation, substitute fonts or alter diagram geometry. [Docs equation objects](https://developers.google.com/workspace/docs/api/reference/rest/v1/documents#Equation) expose no expression tree for checking mathematical equivalence. An equation count is only diagnostic. Source mode requests the preset's font family and weight. [Docs falls back to Arial](https://developers.google.com/workspace/docs/api/reference/rest/v1/documents#WeightedFontFamily) for an unknown family.

With pageless enabled, the exporter requests `documentStyle.documentFormat.documentMode = PAGELESS` separately and reads it back. If confirmation fails, inspect **File → Page setup → Pageless**. Turning the option off leaves the imported or default layout unchanged.

## What conversion checks

The Word renderer screens equations before upload. For a risky expression, the image option attempts a high-resolution drawing. If the drawing fails or would be too small, the renderer inserts visible source. Selecting source fallback skips the drawing attempt. Warnings identify the affected equations by number. These numbers follow document order, including equations inside lists and tables.

The exporter reads the new Doc back once. It reports an error if the body is missing or unreadable, if it cannot find the original text runs in order, or if it cannot confirm the numbered source lines. The created file can still exist. Inspect the recovery link before retrying. Body text matching tolerates whitespace normalization and canonically equivalent Unicode, while keeping distinct mathematical alphabets separate. Appendix lines require the original text in order after line-break normalization.

Warnings flag potential differences that still permit inspection of the saved file.

- The expected native equation count excludes known image and literal-source fallbacks. The expected inline object count includes original visuals and equation images. Readback compares the sequence of object types, checks for each expected literal fallback in the body and compares reported display alignment when the sequence matches.
- Text checks flag unexpected content and changed spacing between adjacent styled runs. Structural checks compare table counts, row counts, available column counts and the total number of bulleted or numbered paragraphs. They also check heading levels, hyperlink destinations and linked citations across split text runs.
- When Google returns explicit styles, the exporter compares font family, size, text color, emphasis, script placement, paragraph alignment and spacing. Small numeric rounding differences are tolerated. Inherited or omitted properties, the actual font drawn on screen, image pixels, math grouping, list nesting and merged cell geometry still require visual inspection.

Matching counts cannot establish which individual expressions survived, whether an object is editable or whether a saved expression preserves its meaning. A successful single-equation clipboard test also cannot establish how Drive converts the corresponding Word equation.

## Scientific document regression

The last of the five `npm.cmd run e2e` suites exercises [a synthetic lab note](../tests/fixtures/scientific-import.html) in the packaged editor with simulated authorization and intercepted requests. It checks the actual outgoing Word file. In image mode, seven of ten expressions were editable Word equations. The labelled catalyst arrow, design matrix and bold calibration model used numbered high-resolution images. Source mode for fallbacks exposed their source instead. Both runs checked the full source appendix, content order, selected typography, table cells, headings, lists, links, citation, diagram and raster illustration. The test writes a synthetic DOCX and summary under ignored `artifacts/`.

Eight of these ten expressions passed **native clipboard** testing separately in a real browser Doc (PCH22 through PCH29). The bold calibration model works through that route. It remains a conservative image fallback for whole-document conversion because the importer handles math alphabets independently. The other two require a labelled arrow or a matrix.

## Verification status and account test

Public [Docs discovery](https://docs.googleapis.com/$discovery/rest?version=v1) and [Drive discovery](https://www.googleapis.com/discovery/v1/apis/drive/v3/rest) were queried without credentials. They exposed the [pageless enum](https://developers.google.com/workspace/docs/api/reference/rest/v1/documents#DocumentFormat), document style updates, multipart creation and per-file scope. The Docs request schema had no equation writer. Automated tests inspect generated DOCX bytes and exercise simulated API responses, including missing equations, changed formatting, reordered visuals, dropped links and failed readback. **Authenticated full-document imports were waived for this pass. Live consent, upload fidelity, layout and editability after Drive conversion remain unverified.**

1. On ChatGPT, open the export settings gear and choose **Try sample** to load the scientific fixture in the editor. Use a disposable folder. Try a single response first, then the complete sample. Run both modes with distinct titles. Keep the local Word and print outputs for comparison.
2. Verify the destination folder, native Google Docs file type, selected turns, heading styles, links, code, diagram, table structure and pageless setting. Reload the document and repeat.
3. For each expression compare the visual result character by character with its original source. In a disposable copy, click inside the equation and change one subscript or operand. Check that Docs exposes its equation controls, the change stays inside the formula and it survives reload. Mark embedded images and literal text separately.
4. Record date, Chrome version, test type, returned equation count, observed representation, visual correctness and editability. Use one expression per Doc to isolate any count discrepancy. Never record account information or tokens.

| Test case | Look for | Live outcome |
| --- | --- | --- |
| Inline power and vector | Script attachment, arrow position and surrounding prose | Pending |
| Integral with nested fraction and root | Limits, denominator grouping and radical extent | Pending |
| Limit and summation | Lower and upper bounds, infinity and arrow | Pending |
| Partial derivative | Numerator and denominator orders | Pending |
| Matrix and determinant | Row and column order, parentheses and vertical bars | Pending |
| Piecewise function | Left brace, conditions and inequalities | Pending |
| Chemical reaction | Stoichiometric coefficients, molecular subscripts and arrow | Pending |
| Subscript inside table | Correct cell and baseline | Pending |

## Troubleshooting

- **OAuth not configured** means the local manifest has no client ID. Rebuild and reload the directory you registered.
- **Sign-in failure or 403** can indicate a different profile or Item ID, missing test-user access, a disabled API, an administrator restriction or missing write access to the folder.
- **401** clears the rejected cached token. Start another export only after checking Drive for an existing result.
- **Upload uncertainty, partial output or failed readback** requires checking Drive and any document URL shown. The exporter never retries creation automatically. Large uploads use a resumable session with a single binary transfer. An interrupted transfer requires a new export.
- **Missing or changed source** means the imported file could not be confirmed. Review its appendix and use the direct source mode for a reliable text comparison.
