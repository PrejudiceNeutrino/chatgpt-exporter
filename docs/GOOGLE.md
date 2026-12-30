# Connect Google Docs

Only direct whole-document exports and Drive folder operations need this setup. Word, PDF and copying a supported equation into an existing Doc work without a Cloud project. Use a personal test project and an account you control. Managed accounts may require administrator approval.

## 1. Install and identify the extension

Follow the [source installation steps](../README.md#install-in-chrome) in a stable folder. Use desktop Chrome signed into the Google account you want to test. Open `chrome://extensions`, switch on **Developer mode** and copy the 32-letter **ID** under ChatGPT Exporter. Keep this tab open.

## 2. Create a Google Cloud project

1. Sign in at [New project](https://console.cloud.google.com/projectcreate). Enter a name such as *My notes exporter*. Choose a location if required and click **Create**.
2. In the top project selector choose that project. Check the selector each time you follow a link below.
3. Open the [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com) and click **Enable**. Repeat for the [Google Docs API](https://console.cloud.google.com/apis/library/docs.googleapis.com). **Manage** means the API is already enabled.

## 3. Configure consent

1. Open [Google Auth Platform](https://console.cloud.google.com/auth/overview). Choose **Get started** if prompted. In [Branding](https://console.cloud.google.com/auth/branding), enter an app name you will recognize and your support email.
2. Choose **External** for a personal account. Provide a contact email, review the policy and finish creation. Leave publishing status at **Testing**.
3. Open [Audience](https://console.cloud.google.com/auth/audience). Under **Test users**, click **Add users**, enter your exact Chrome account email and save.
4. Open [Data Access](https://console.cloud.google.com/auth/scopes), then **Add or remove scopes**. Search for `drive.file` or manually enter `https://www.googleapis.com/auth/drive.file`. Select just that scope, click **Update** and save. Full Drive access is unnecessary.

## 4. Register the Chrome client

Open [Clients](https://console.cloud.google.com/auth/clients), click **Create client** and select **Chrome Extension**. Give it a descriptive name. Paste the extension ID from step 1 into **Item ID**. Create it and copy the **Client ID** ending in `.apps.googleusercontent.com`. A web client, API key or client secret will not work. See [Chrome OAuth instructions](https://developer.chrome.com/docs/extensions/how-to/integrate/oauth).

## 5. Build your private copy

In the directory containing package.json, create a local file from the template only if one does not already exist. In PowerShell run

```powershell
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
```

Edit `.env.local` in a text editor. Replace the placeholder on this line with your client ID.

```dotenv
GOOGLE_CLIENT_ID=YOUR_CLIENT_ID.apps.googleusercontent.com
```

Save the file without a .txt suffix. Run `npm.cmd run build`. Look for **Google OAuth configured**. On `chrome://extensions`, click **Reload** on the same card, review the new permissions and confirm the ID still matches. Close old previews and refresh ChatGPT.

## 6. Test with harmless content

Use **Try sample** from the settings gear. Select **Google Docs**, choose **My Drive** and start the export. When Chrome asks, select the test account and verify the app name and file permission. Cancel if anything is unexpected. Open the new Doc, compare its text and equations against the preview and review export notes. Try **Editable LaTeX source** for a text comparison. See [Google consent guidance](https://developers.google.com/workspace/guides/configure-oauth-consent).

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

- **Invalid OAuth client or wrong extension ID**. Compare the Chrome card ID with the client Item ID, check the Chrome Extension client type and rebuild after any change.
- **Manifest missing or invalid**. Select the generated dist directory containing manifest.json. Check the build output for placeholders or malformed keys. Leave EXTENSION_KEY commented unless you have a valid public key. Do not edit generated files.
- **Access blocked**. Check that the same account is listed under Test users and that both APIs and the consent settings belong to the client project.

- **OAuth not configured** means the local manifest has no client ID. Rebuild and reload the directory you registered.
- **Sign-in failure or 403** can indicate a different profile or Item ID, missing test-user access, a disabled API, an administrator restriction or missing write access to the folder.
- **401** clears the rejected cached token. Start another export only after checking Drive for an existing result.
- **Upload uncertainty, partial output or failed readback** requires checking Drive and any document URL shown. The exporter never retries creation automatically. Large uploads use a resumable session with a single binary transfer. An interrupted transfer requires a new export.
- **Missing or changed source** means the imported file could not be confirmed. Review its appendix and use the direct source mode for a reliable text comparison.
