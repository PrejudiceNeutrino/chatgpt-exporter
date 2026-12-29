# Project state
## 2026-12-29

- Initialized empty main and set origin. No push. Reviewed installed 2.18.6 manifest and public listing. Defined a typed tree and permanent six-domain fixture before adapter work.
- Extraction, local OMML generation and the native Google adapters are integrated. Public discovery confirmed a pageless field. No account, credentials or private conversation was used.
- Added the requested draggable charcoal toolbar, inline response controls, hover-only equation copy (source or PNG), selection and prompt controls, five presets, import/export and print preview.
- Isolated testing identified a Word automation issue. Validating and rendering in a single legacy PowerShell process stalled with or without SVG. Run the Open XML SDK schema check separately from desktop Word automation. Clean Word sessions rendered both variants. Retain SVG plus high-resolution PNG.
- Real Chromium extension tests run on a local intercepted chat route. The second browser suite intercepts Google consent and HTTP. A successful simulated response does not establish real conversion fidelity.
- Pending external gate is account-authorized verification in docs/GOOGLE.md. Do not mark Google equation editability verified from MIME type or equation counts alone. Additional review should cover the current live ChatGPT DOM on the user's own profile.
- User requested finishing the offline build and leaving live Google verification pending. The 0.1.0 build passed 44 tests, lint, type check, both packaged Chromium suites, Office schema validation and visual checks of both sample formats. The offline archive matches all 72 files in dist. Detailed evidence and limits are in docs/COMPATIBILITY.md. No credentials supplied or bundled.
0.1.1 adds alternate message detection, highlighted plain text fallback, per-response destination icons and a 149 by 30 floating toolbar. 46 tests and both synthetic browser suites passed. User live layout needs confirmation after Chrome reload.

0.1.2 increases the floating toolbar to 179 × 36 CSS pixels. Chromium verified the dimensions. All 46 tests, both browser suites and archive verification passed.
0.1.3 uses action rows to recover answers without message attributes, opens the response picker directly and anchors settings during destination toggles. Chromium checked alternate layouts and manual selection. Live user layout still needs confirmation.

0.1.4 pairs prompt and response excerpts, targets the clicked answer and aligns its icons to the answer edge. All 47 tests, both synthetic Chromium suites and ZIP verification passed. Checked single-answer Word XML and prompt inclusion. Live ChatGPT layout and Google OAuth remain unverified.
0.1.5 moves response exports outside clipped native controls. Chromium checked alignment and clickability of all three buttons with a 150px overflow-hidden wrapper. All 47 tests and both synthetic browser suites passed. Live ChatGPT layout still needs confirmation.
0.1.6 standardizes native single-select dropdowns and checkboxes under .ui in src/ui.css. Use labeled select elements and the shared Check component for future controls. Chrome builds without base-select support use the system option popup. All 47 tests and both synthetic browser suites passed, including Escape dismissal in the closed settings shadow root.
0.1.7 gives each answer a dedicated right-aligned export line above its actions. Verified the separate row, redraw recovery, media controls and Word targeting in synthetic Chromium. Fixed a timing race in the toolbar test. All 47 tests and both browser suites passed. Live layout needs confirmation.
