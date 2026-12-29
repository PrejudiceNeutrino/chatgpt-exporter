# Compatibility and verification

Tested on Windows on December 29, 2026. Chrome for Testing 161 ran the unpacked extension against an intercepted chatgpt.com fixture. Word Desktop and the Office 2013 Open XML validator checked the resulting DOCX. The two-page Chrome print sample and two-page Word render were visually inspected. **Both Google columns describe implemented behavior with simulated HTTP. Real conversion and editability are pending.**

| Content | Word | Chrome Save as PDF | Google via Drive import | Google via Docs source |
| --- | --- | --- | --- | --- |
| Headings, text, Unicode, emphasis | Editable | Rendered text | DOCX styles submitted | Native styled text |
| Lists and quotations | Native lists and paragraph styles | Rendered with nesting | DOCX submitted | Indents and literal markers |
| Merged cells and table math | Editable table, row and column spans | Rendered | DOCX table submitted | Separated text rows |
| Links and citations | Hyperlinks, styled labels | Linked text | DOCX submitted | Styled links |
| Code | Editable monospaced text | Wrapped text | DOCX submitted | Styled text |
| Powers, roots, fractions, integrals, sums and limits | Native OMML in sample | Typeset | Import plus source appendix | Delimited source |
| Partial derivatives and vectors | Native OMML in sample | Typeset | Import plus source appendix | Delimited source |
| Matrix, determinant and piecewise cases | Native OMML in sample | Typeset | Import plus source appendix | Delimited source |
| Reaction and labelled catalase arrow | Native OMML, arrow width differs | Typeset | Import plus source appendix | Delimited source |
| Unsupported equations | Image or full source with warning | MathML or literal source | Source appendix | TeX or MathML |
| Static inline SVG | SVG with high-resolution PNG alternative | Sample retained vector paths | Embedded drawing submitted | Description only |
| Accessible image or canvas | Embedded bitmap | Bitmap | Embedded bitmap submitted | Description only |
| Cross-origin frame or unreadable pixels | Placeholder and warning | Placeholder and warning | Same as Word | Description or placeholder |
| Page setup | Paper and margins, optional Web Layout hint | Measured sheets and manual breaks, subject to dialog | Optional pageless request and readback | Same pageless request |
| Append | No | No | Disabled | Disabled |

## Evidence

- **257 automated tests** exercise capture, formatting, conversion, diagram preservation, preview and simulated Google behavior. The Windows Open XML SDK validated both the 110-equation package and the browser-generated fidelity fixture against the Office 2013 schema. Word Desktop opened the corpus with 110 native equations. The six-page Word render was inspected visually.
- **Pagination** passed 29 synthetic Chromium scenarios across 88 PDF pages. The packaged editor also produced five matching sheets for a long expression, a diagram and a 95-row table. Headers repeated on all four table pages. No personal ChatGPT layouts or live Google credentials were used.
- **Installed browser checks** covered single, multiple, full and partial selection, prompt omission, font changes, imported settings, persistent storage, landscape output, the source appendix, the source text download and a real Word download. The catalase clipboard PNG was visually inspected and compared with a baseline. The automated suite intercepts clipboard writes. A separate headed Chromium run copied a derivative from a synthetic ChatGPT fixture through the packaged G button. Normal paste in a live Google Doc returned native fraction and superscript records on recopy. A manually edited denominator also survived recopy. Other live clipboard checks covered nested radicals, partial derivatives, integral limits, scripts, summation and simple chemical reactions. Bare MathML pasted as text and HTML lost fraction layout. The undocumented Docs format can change. Whole-document OAuth export is a separate verification gate.
- **Word sample** passed the Office 2013 schema check with zero errors. Word reported 10 native equations, one table and one inline drawing. In a separate Word session its PDF showed the labelled reaction, upper and lower limits, chemical indices, radicals, derivative orders, matrix entries, determinant bars, cases, vectors and step response. Web Layout was requested separately and Word opened in Print Layout.
- **PDF sample** came from Chromium's print engine using the packaged extension preview and CSS page size. The browser test intercepts the dialog invocation and calls the Chromium PDF engine. The extension itself requires the print dialog. The two A4 pages had 34 and 35 drawing paths and no image objects. The curve, axes, labels and caption stayed together. Final dialog interaction remains manual.
- **Google simulation** exercised folder list and creation, scoped consent, the actual DOCX upload bytes, selected text, both creation modes, pageless readback, missing-equation diagnostics, opening a result tab and rejecting a changed readback. The [live procedure](GOOGLE.md) is the remaining verification gate.

## Limits

The editor only sees mounted chat messages. Very large snapshots above approximately 56 MB require smaller selections. Media extraction caps individual encoded images at 8 million characters and limits canvas pixel reads. CSS-dependent or animated SVG, external references, unusual MathML, fonts and large tables can differ. Unreadable content uses warnings and placeholders where identifiable. A blank WebGL buffer may still appear blank. Word limits include 63 table columns, nine numbering levels and dedicated math fonts. Browser printing may rasterize advanced SVG effects or split material taller than a page. Avoid relying on automatic equation counts for mathematical equivalence.
