# Compatibility and verification

Tested on Windows on December 29, 2026. Chrome for Testing 161 ran the unpacked extension against an intercepted chatgpt.com fixture. Earlier Word Desktop and Office 2013 Open XML validator checks covered the reference DOCX files. The latest image-note changes were checked in generated XML and Chromium. The two-page Chrome print sample and two-page Word render were visually inspected. **Both Google columns describe implemented behavior with simulated HTTP. Real conversion and editability are pending.**

| Content | Word | Chrome Save as PDF | Google via Drive import | Google via Docs source |
| --- | --- | --- | --- | --- |
| Headings, text, Unicode, emphasis | Editable | Rendered text | DOCX styles submitted | Native styled text |
| Lists and quotations | Native lists and paragraph styles | Rendered with nesting | DOCX submitted | Indents and literal markers |
| Merged cells and table math | Editable table, row and column spans | Rendered | DOCX table submitted | Separated text rows |
| Links and citations | Hyperlinks, styled labels | Linked text | DOCX submitted | Styled links |
| Code | Editable monospaced text | Wrapped text | DOCX submitted | Styled text |
| Powers, roots, fractions, integrals, sums and limits | Native OMML in sample | Typeset | Import or inline image plus source appendix | Delimited source |
| Partial derivatives and vectors | Native OMML in sample | Typeset | Import or inline image plus source appendix | Delimited source |
| Matrix, determinant and piecewise cases | Native OMML in sample | Typeset | Import or inline image plus source appendix | Delimited source |
| Reaction and labelled catalase arrow | Native OMML, arrow width differs | Typeset | Import or inline image plus source appendix | Delimited source |
| Unsupported equations | Image or full source with warning | MathML or literal source | Inline image or full source and appendix | TeX or MathML |
| Static inline SVG | SVG with high-resolution PNG alternative | Sample retained vector paths | Embedded drawing submitted | Description only |
| Accessible image or canvas | Embedded bitmap | Bitmap | Embedded bitmap submitted | Description only |
| Cross-origin frame or unreadable pixels | Placeholder and warning | Placeholder and warning | Same as Word | Description or placeholder |
| Page setup | Paper and margins, optional Web Layout hint | Measured sheets and manual breaks, subject to dialog | Optional pageless request and readback | Same pageless request |
| Append | No | No | Disabled | Disabled |

## Evidence

- **257 automated tests** exercise capture, formatting, conversion, diagram preservation, preview and simulated Google behavior. The Windows Open XML SDK validated both the 110-equation package and the browser-generated fidelity fixture against the Office 2013 schema. Word Desktop opened the corpus with 110 native equations. The six-page Word render was inspected visually.
- **Pagination** passed 40 synthetic Chromium scenarios across 120 PDF pages. The packaged editor also produced five matching sheets for a long expression, a diagram and a 95-row table. Headers repeated on all four table pages. No personal ChatGPT layouts or live Google credentials were used.
- **Installed browser checks** covered single, multiple, full and partial selection, prompt omission, font changes, imported settings, persistent storage, landscape output, the source appendix, the source text download and a real Word download. The catalase clipboard PNG was visually inspected and compared with a baseline. The automated suite intercepts clipboard writes. A separate headed Chromium run copied a derivative from a synthetic ChatGPT fixture through the packaged G button. Normal paste in a live Google Doc returned native fraction and superscript records on recopy. A manually edited denominator also survived recopy. Earlier live clipboard checks covered nested radicals, partial derivatives, integral limits, scripts and summation. The older chemical reaction example lost upright atom styling. The current converter preserves those names in native text arguments. Bare MathML pasted as text and HTML lost fraction layout. The undocumented Docs format can change. Whole-document OAuth export is a separate verification gate.
- **Word sample** passed the Office 2013 schema check with zero errors. Word reported 10 native equations, one table and one inline drawing. In a separate Word session its PDF showed the labelled reaction, upper and lower limits, chemical indices, radicals, derivative orders, matrix entries, determinant bars, cases, vectors and step response. Web Layout was requested separately and Word opened in Print Layout.
- **PDF sample** came from Chromium's print engine using the packaged extension preview and CSS page size. The browser test intercepts the dialog invocation and calls the Chromium PDF engine. The extension itself requires the print dialog. The two A4 pages had 34 and 35 drawing paths and no image objects. The curve, axes, labels and caption stayed together. Final dialog interaction remains manual.
- **Google simulation** exercised folder list and creation, scoped consent, the actual DOCX upload bytes, selected text, both creation modes, pageless readback, missing-equation diagnostics, opening a result tab and rejecting a changed readback. The [live procedure](GOOGLE.md) is the remaining verification gate.

## Limits

The editor only sees mounted chat messages. Very large snapshots above approximately 56 MB require smaller selections. Media extraction caps individual encoded images at 8 million characters and limits canvas pixel reads. CSS-dependent or animated SVG, external references, unusual MathML, fonts and large tables can differ. Unreadable content uses warnings and placeholders where identifiable. A blank WebGL buffer may still appear blank. Word limits include 63 table columns, nine numbering levels and dedicated math fonts. Browser printing may rasterize advanced SVG effects or split material taller than a page. Avoid relying on automatic equation counts for mathematical equivalence.

## Native Google Docs clipboard

[Case-by-case review](DOCS-EQUATIONS.md) covers the G button. The packaged button tests use local KaTeX responses served to an unpacked Chrome extension. The batch tests use the same encoder and synthetic cases directly. The destination was a real, authorized disposable Google Doc. Drive uploads use a separate DOCX importer.

### Repeat a case

1. Build with `npm.cmd run build`. Run `npm.cmd run check:equations` to exercise the packaged hover button on every case without writing the system clipboard.
2. Run `node scripts/equation-probe.mjs CAL01` to open temporary Chromium and click G. This replaces the system clipboard if the converter accepts the equation. Stop if it reports an error.
3. Paste normally on a fresh line in a disposable Doc. Compare the rendered result with the original, including index placement, fonts, operators, arrows and grouping. Click into a function argument and edit it. Check that only the intended argument changes. Undo the edit.
4. For a machine-checked edit, insert a single lowercase t inside an argument, select and copy that full equation, then run `node scripts/equation-probe.mjs --edited CAL01`. It checks for exactly one insertion and corresponding shifts in native function positions. Undo the edit in Docs. Select just that equation in Docs, copy, then run `node scripts/equation-probe.mjs --recopy CAL01`. This reads the custom clipboard type in the isolated test page. It checks the equation record, exact UTF-16 text and native function names and offsets against a fresh encoding. It does not inspect the user's browser profile or save clipboard data. Styling and visual correctness still need inspection.
5. Follow the review instructions in the matrix. Make a new review if a mapping changes.

### Repeat a batch

Run `node scripts/docs-batch.mjs --copy GEN01 GEN02 GEN03` to overwrite the clipboard with three independent equation records on separate lines. Use normal Ctrl+V in a blank disposable document tab. Check each result visually against the fixture. Select only those lines, copy and run the same command with `--check`. Insert a lowercase t inside each native equation, copy the edited lines and use `--edit`. Replace the synthetic test rows with fresh examples after review. The helper uses offline Chromium, checks only the native clipboard type and saves no clipboard data.

The 0.2.13 live review used grouped pastes for 82 outstanding originals, 49 newly accepted originals and 17 additional cases. Each equation was inspected individually. A character was inserted inside each equation, generally at the start, and the full original and edited streams were compared separately per row, including UTF-16 function offsets. This tests editing within the object. It does not test every nested slot. Prior results were retained only for matching fingerprints. Visual approval covers notation, attachment and font distinctions. Docs controls exact type metrics, spaces and line height.

### Observations on December 29, 2026

- In the power rule, adding one character to the numerator moved both superscript offsets by one. Undo restored the complete original stream. Editing the arithmetic mean's upper bound also changed the structured recopy. After undo it matched again.
- GEN28 was pasted from the packaged G button in a separate check. Editing the carbon mass number changed its native slot and the expected function offsets. Undo restored the original equation and exact positions. When copying a single equation for comparison, exclude any following blank paragraphs.
- LIN22 rendered a bold F, a not-equal sign and an italic F in the disposable Doc. The native function for the sign was `\ne` at UTF-16 offset 3. A one-character edit survived recopy. Undo restored the exact character stream and native function positions. The old `\neq` payload was associated with a reported loading hang and was not retested live.
- Mathematical Unicode kept bold x, blackboard R and script H distinct from their ordinary forms in the test Doc. Changing local text-style flags for italic and bold on plain H did not reliably produce upright atom names. Typing `\text` followed by Space produced an editable, upright slot. Recopy returned a `\text` function at the opening U+0019, with literal content through U+001B. Upright elements, state labels, units, Roman oxidation numbers and mixed text survived in those slots. The rm and mathrm shortcuts alone stayed literal.
- Native equation symbol records rendered sin, cos, tan, ln, log and exp upright. Plain letter sequences are insufficient. The converter looks for a named identifier and its MathML function application marker. Dedicated symbol records also rendered capital delta, sigma, phi, omega and h-bar. U+2113 survived as a literal. The native binomial returned `\binomab` with two slots.
- Inside a native equation, typing a backslash command followed by Space converted sin. Commands matrix, vmatrix, cases, aligned, xrightarrow and overset remained literal. This test only rules out those shortcuts. It does not establish the absence of other native representations. Stackrel, underset, substack, left and right also stayed literal. See the [rejection audit](DOCS-REJECTIONS.md) for alternative mappings and the evaluation-bar experiment.

- The limit experiment rendered an approach variable and target in separate slots below lim. Matched round, square and curly brackets, absolute-value bars and single and double dots rendered with their operands. These probes informed the native mappings. A standalone command experiment does not verify every expression that contains it.

### Converter audit

The G button reads the original MathML tree before general export sanitization. Any rejection occurs before a system copy command. The plain text, Word and image buttons remain independent. Native paste is experimental and a successful click confirms only a clipboard write.

| Input | Native action and limits |
| --- | --- |
| math, mrow, mstyle | Traverse in order. Read inherited mathvariant. Accept display context and common default style flags. Docs controls point size, positioning and line spacing. |
| semantics, annotation | Traverse one presentation child. Annotations supply source metadata only. Reject extra presentation branches or nested token markup. |
| mi, mn, mo, mtext | Preserve token text, with native symbol records for known operators. Reject control characters, unhandled application markers, unsupported text styles or unsafe literal arguments. Upright identifiers and nonempty text use native text slots. A supported function name needs an application marker. |
| mathvariant | Map supported Latin, Greek and digit alphabets to mathematical Unicode including historical letterlike symbols. Reject missing glyph mappings. A preserved code point still depends on the destination font. |
| mspace | Emit known widths as Unicode spaces. Reject unknown positive and negative spacing. Pixel spacing can differ. |
| mfrac, msqrt, mroot | Validate argument counts and nonempty operands. Emit grouped functions with the root index first. Recognize the exact zero-rule binomial pattern with paired fences. Reject other hidden, bevelled and custom rules. |
| msub, msup, msubsup | Preserve the base and separate script slots. Never consume the last character of preceding output as a base. |
| munder, mover, munderover | Recognize named large operators with separate bounds, limits with a single rightward approach, and explicit supported accents. Reject unrecognized underscripts, overscripts and labels. |
| mo with fence | Matched parentheses, square and curly brackets and absolute bars use native groups. Reject unmatched endpoints. Fixed glyphs remain characters. |
| mpadded, mphantom | Only allow the narrow mhchem patterns for invisible index placeholders and empty arrow decorations. Arbitrary padding and phantom operands are rejected. Matched numeric isotope prescripts use separate lower and upper slots on an empty base immediately before an upright element. The duplicated mhchem sizing records must match their visible counterparts exactly. |
| mtable, mtr, mtd, mlabeledtr, mmultiscripts, mprescripts, none | Block unsupported grids and general multiscripts. |
| Other elements and attributes | Reject unrecognized tags, foreign namespaces, unsupported attributes, arbitrary styling, errors, enclosures and alignment markup. Reject malformed XML, DTDs, entities, excessive nesting and oversize payloads. |

Text-style flags, size and position hints are separate from the native function stream. The local tests check normalized operands and function boundaries. The live probe compares exact characters without Unicode normalization. Neither can establish visual fidelity alone.

### Export safeguards

The default DOCX path embeds a high-resolution inline image for detected losses, when a faithful rendering fits. The exported document ends with a note identifying those equations in reading order. The editor also lists each replacement. Drive imports use the native clipboard check as an additional conservative screen. Neither screen can guarantee what another application will render. The explicit source preference preserves the complete expression as text instead.

PDF output measures each item after layout. Long expressions wrap at KaTeX boundaries and retain at least 70% of their size and the chosen point minimum unless originally smaller. An indivisible expression that still cannot fit shows its complete source with a warning. Shrinking an image of the same expression would make it equally unreadable. Tall cells continue across pages, extreme grids become labelled records, and oversized panels can reflow into blocks. The print button stops on remaining measured page overflow. The browser suite checks actual printed page counts, including tall equations, wide matrices, SVGs, code, tables and framed content.
