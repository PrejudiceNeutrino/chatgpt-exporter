# Word export

Choose Word, review the preview and export a local .docx. In desktop Word click a supported formula to edit it in the Equation tab. Check the warnings for any source-only formulas or missing illustrations. The preview uses browser fonts and layout, so confirm page breaks and long equations in Word before distributing a document.

## What travels with the document

- Headings, paragraphs, linked citations, list numbering, tables with merged cells and code are WordprocessingML. List levels beyond nine share the last indentation. Split tables wider than 63 columns.
- Supported math becomes Office Math Markup Language (OMML), including native [matrices](https://learn.microsoft.com/en-us/dotnet/api/documentformat.openxml.math.matrix) and [n-ary operators](https://learn.microsoft.com/en-us/dotnet/api/documentformat.openxml.math.nary). The adapter reads presentation MathML or uses bundled KaTeX with mhchem. It never calls an external conversion service.
- The converter retains inherited math variants, aligned derivations, bevelled fractions, accents and reaction labels. It estimates available width in the page, list or table cell and can wrap long sums. Unsupported trees such as partitioned matrices use high-resolution images where possible. These pictures preserve appearance and cannot be edited as equations. Choose source in **Equations & diagrams** to prefer literal notation. If a picture cannot be produced, the complete source appears with a warning. There can be spacing differences in aligned expressions, labels above reaction arrows and chemistry. Check complex typesetting manually.
- The DOCX stores TeX, MathML when available, capture time, title, source URL and selected message IDs in **customXml/item1.xml**. To recover the source, unzip a copy and read each equation's tex or mathml text. Consider the source and metadata when sharing the file. Document cleanup tools and third-party importers may remove this part.
- Safe SVG has a PNG alternative in the package for compatibility. Embedded raster images stay local. Inaccessible images use a description with a warning.

## Appearance

Word uses the chosen text faces when installed. Word may substitute missing fonts. Native equations use Cambria Math to provide scalable operators. Inline math and citations share paragraph alignment and spacing. Display math uses equation alignment, with justified text mapped to a centered group.

Web Layout writes the [view preference](https://learn.microsoft.com/en-us/dotnet/api/documentformat.openxml.wordprocessing.viewvalues) in word/settings.xml. Word may ignore it. Both the web and print fixture opened in Print Layout on the tested desktop Word installation. Choose **View → Web Layout** in Word if needed.

## Reproducing the checks

Run from the project root after dependency installation. Use the CHROME environment variable for a local Chromium executable or install Playwright Chromium first.

```powershell
node scripts/probe.mjs
$env:SAVE_WORD_PROBE = '1'
npm.cmd test -- tests/render.test.ts tests/render-corpus.test.ts
.\scripts\probe-schema.ps1 artifacts\word-fixture.docx
.\scripts\probe-schema.ps1 artifacts\word-chemistry.docx
.\scripts\probe-schema.ps1 artifacts\word-corpus.docx
```

The last two checks are optional Windows PowerShell checks for systems that permit local scripts and have the Open XML SDK. Pass -Sdk with a compatible assembly path if needed.

The independent probe generated a 2×2 matrix recognized by Word as one equation. Chromium's print PDF preserved the synthetic SVG line and curve operators without raster image objects. The extension uses its own print flow.

The two synthetic test packages passed Open XML SDK 2.8.1 validation against the Office 2013 schema. Desktop Word recognized nine equations in the science fixture and four in the chemistry fixture. Visual inspection of Word's PDF render covered fractions, roots, derivatives, limit and sum bounds, matrices, a determinant, a piecewise function, vectors, molecular subscripts, three catalase labels and a reversible reaction with upper and lower labels. The jsdom test environment cannot decode the illustration and uses its placeholder. Check the browser-generated sample separately for actual diagram embedding. These tests do not establish Google Docs conversion fidelity.
