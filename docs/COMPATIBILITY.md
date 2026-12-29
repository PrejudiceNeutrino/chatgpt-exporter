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
| Unsupported equations | Visible source with warning | MathML or literal source | Source appendix | TeX or MathML |
| Static inline SVG | SVG with high-resolution PNG alternative | Sample retained vector paths | Embedded drawing submitted | Description only |
| Accessible image or canvas | Embedded bitmap | Bitmap | Embedded bitmap submitted | Description only |
| Cross-origin frame or unreadable pixels | Placeholder and warning | Placeholder and warning | Same as Word | Description or placeholder |
| Page setup | Paper and margins, optional Web Layout hint | Print CSS, subject to dialog | Optional pageless request and readback | Same pageless request |
| Append | No | No | Disabled | Disabled |

## Evidence

- **44 automated tests** across six files cover capture, formatting, formula normalization and fallback, unsafe input, generated Word structure, Google requests and failure readback, and rendered preview elements. Type checking, lint, production build and both browser suites passed. npm audit reported zero vulnerabilities after updates.
- **Installed browser checks** covered single, multiple, full and partial selection, prompt omission, font changes, imported settings, persistent storage, landscape output, the source appendix, the source text download and a real Word download. The catalase clipboard PNG was visually inspected and compared with a baseline. The final clipboard write was intercepted to preserve the system clipboard. Pasting into a third-party editor remains unverified.
- **Word sample** passed the Office 2013 schema check with zero errors. Word reported 10 native equations, one table and one inline drawing. In a separate Word session its PDF showed the labelled reaction, upper and lower limits, chemical indices, radicals, derivative orders, matrix entries, determinant bars, cases, vectors and step response. Web Layout was requested separately and Word opened in Print Layout.
- **PDF sample** came from Chromium's print engine using the packaged extension preview and CSS page size. The browser test intercepts the dialog invocation and calls the Chromium PDF engine. The extension itself requires the print dialog. The two A4 pages had 34 and 35 drawing paths and no image objects. The curve, axes, labels and caption stayed together. Final dialog interaction remains manual.
- **Google simulation** exercised folder list and creation, scoped consent, the actual DOCX upload bytes, selected text, both creation modes, pageless readback, missing-equation diagnostics, opening a result tab and rejecting a changed readback. The [live procedure](GOOGLE.md) is the remaining verification gate.

## Limits

The editor only sees mounted chat messages. Very large snapshots above approximately 56 MB require smaller selections. Media extraction caps individual encoded images at 8 million characters and limits canvas pixel reads. CSS-dependent or animated SVG, external references, unusual MathML, fonts and large tables can differ. Unreadable content uses warnings and placeholders where identifiable. A blank WebGL buffer may still appear blank. Word limits include 63 table columns, nine numbering levels and dedicated math fonts. Browser printing may rasterize advanced SVG effects or split material taller than a page. Avoid relying on automatic equation counts for mathematical equivalence.
