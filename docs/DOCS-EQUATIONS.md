# Google Docs equation compatibility

This report covers the Google Docs equation copy button. The separate whole-document Drive conversion path has its own checks.

The [permanent corpus](../tests/fixtures/docs-equations.json) contains 169 scientific expressions. Each local case renders KaTeX in a simulated response, compares the extracted expression with the hover target, then runs the extension copy handler against an in-memory clipboard. The test checks function boundaries, UTF-16 offsets, grouping, normalized operands and selected notation. It also checks that local rejection leaves the clipboard untouched.

**Local results** — 108 payloads prepared and 61 expressions rejected before writing. Local preparation does not establish Google Docs support.

## Live review

| Status | Cases | Evidence |
| --- | ---: | --- |
| Verified native | 26 | Normal paste, native recognition, correct visual rendering, editing and matching structured recopy passed. |
| Approximation | 0 | Native paste showed a notation or structured round-trip discrepancy. |
| Unsupported | 0 | Live native paste was unsuccessful. |
| Unverified | 143 | One or more live checks remain outstanding. |

See [live observations and the packaged button probe](COMPATIBILITY.md#native-google-docs-clipboard) for the test procedure and limitations.

Use an authorized disposable document. Render the referenced TeX in a response, hover over it, click Google Docs and paste with Ctrl+V. Check placement, characters, labels, spacing, scripts and font distinctions against the source. Confirm native equation editing by changing a component and undoing the edit. Recopy the equation and compare its structured functions and operands with the reference, including the edit before undo where applicable. A successful clipboard write or an equation object alone is insufficient.

Record only anonymous results in the optional tests/fixtures/docs-live-review.json object keyed by case ID. The fields are date (YYYY-MM-DD), status (verified, approximation, unsupported or unverified) and six pass flags (paste, native, visual, edit, recopy, match). Clear affected reviews if the expression or encoding changes, then regenerate to remove the stale synthetic reference fingerprint before retesting. Keep private document URLs, identifiers and clipboard data out of the repository.

After reviewing changes, regenerate from PowerShell with the commands below. The normal test run compares the report against current local behavior.

~~~powershell
$env:UPDATE_DOCS_MATRIX = '1'
try { npm.cmd test -- tests/docs-corpus.test.ts } finally { Remove-Item Env:UPDATE_DOCS_MATRIX }
~~~

## Calculus

| Case | Expression | Local conversion | Live review |
| --- | --- | --- | --- |
| [CAL01](../tests/fixtures/docs-equations.json#L2) | Power rule | Prepared | Verified native · 2026-12-29 |
| [CAL02](../tests/fixtures/docs-equations.json#L3) | Chain rule | Prepared | Unverified |
| [CAL03](../tests/fixtures/docs-equations.json#L4) | Quotient rule | Prepared | Verified native · 2026-12-29 |
| [CAL04](../tests/fixtures/docs-equations.json#L5) | Logarithmic differentiation | Prepared | Unverified |
| [CAL05](../tests/fixtures/docs-equations.json#L6) | Trigonometric derivative | Prepared | Verified native · 2026-12-29 |
| [CAL06](../tests/fixtures/docs-equations.json#L7) | Limit of sine | Prepared | Verified native · 2026-12-29 |
| [CAL07](../tests/fixtures/docs-equations.json#L8) | Definite integral | Prepared | Verified native · 2026-12-29 |
| [CAL08](../tests/fixtures/docs-equations.json#L9) | Double integral | Prepared | Verified native · 2026-12-29 |
| [CAL09](../tests/fixtures/docs-equations.json#L10) | Triple integral | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [CAL10](../tests/fixtures/docs-equations.json#L11) | Nested fractions | Prepared | Verified native · 2026-12-29 |
| [CAL11](../tests/fixtures/docs-equations.json#L12) | Nth root | Prepared | Verified native · 2026-12-29 |
| [CAL12](../tests/fixtures/docs-equations.json#L13) | Radical with absolute value | Prepared | Verified native · 2026-12-29 |
| [CAL13](../tests/fixtures/docs-equations.json#L14) | Infinite sum | Prepared | Unverified |
| [CAL14](../tests/fixtures/docs-equations.json#L15) | Finite product | Prepared | Verified native · 2026-12-29 |
| [CAL15](../tests/fixtures/docs-equations.json#L16) | Piecewise definition | Unsupported locally (Matrices, cases and aligned rows need a visual copy) | Unverified |
| [CAL16](../tests/fixtures/docs-equations.json#L17) | Mixed partials | Prepared | Unverified |
| [CAL17](../tests/fixtures/docs-equations.json#L18) | Improper integral | Prepared | Unverified |
| [CAL18](../tests/fixtures/docs-equations.json#L19) | Integration by parts | Prepared | Unverified |
| [CAL19](../tests/fixtures/docs-equations.json#L20) | Aligned derivation | Unsupported locally (Matrices, cases and aligned rows need a visual copy) | Unverified |
| [CAL20](../tests/fixtures/docs-equations.json#L21) | Taylor remainder | Prepared | Unverified |
| [CAL21](../tests/fixtures/docs-equations.json#L22) | Triple integral over a cube | Prepared | Verified native · 2026-12-29 |

## Differential equations

| Case | Expression | Local conversion | Live review |
| --- | --- | --- | --- |
| [ODE01](../tests/fixtures/docs-equations.json#L23) | Exponential decay | Prepared | Unverified |
| [ODE02](../tests/fixtures/docs-equations.json#L24) | Initial value solution | Prepared | Unverified |
| [ODE03](../tests/fixtures/docs-equations.json#L25) | Logistic growth | Prepared | Unverified |
| [ODE04](../tests/fixtures/docs-equations.json#L26) | Forced oscillator | Prepared | Verified native · 2026-12-29 |
| [ODE05](../tests/fixtures/docs-equations.json#L27) | Heat equation | Prepared | Unverified |
| [ODE06](../tests/fixtures/docs-equations.json#L28) | Wave equation | Prepared | Unverified |
| [ODE07](../tests/fixtures/docs-equations.json#L29) | Laplace equation | Prepared | Unverified |
| [ODE08](../tests/fixtures/docs-equations.json#L30) | Dirichlet condition | Prepared | Unverified |
| [ODE09](../tests/fixtures/docs-equations.json#L31) | Neumann condition | Unsupported locally (Unpaired scalable bracket) | Unverified |
| [ODE10](../tests/fixtures/docs-equations.json#L32) | Integrating factor | Prepared | Verified native · 2026-12-29 |
| [ODE11](../tests/fixtures/docs-equations.json#L33) | Characteristic roots | Prepared | Unverified |
| [ODE12](../tests/fixtures/docs-equations.json#L34) | Bessel equation | Prepared | Unverified |
| [ODE13](../tests/fixtures/docs-equations.json#L35) | First-order system | Prepared | Unverified |
| [ODE14](../tests/fixtures/docs-equations.json#L36) | Separable form | Prepared | Unverified |
| [ODE15](../tests/fixtures/docs-equations.json#L37) | Fourier mode | Prepared | Unverified |
| [ODE16](../tests/fixtures/docs-equations.json#L38) | Euler step | Prepared | Unverified |
| [ODE17](../tests/fixtures/docs-equations.json#L39) | Transport equation | Prepared | Unverified |
| [ODE18](../tests/fixtures/docs-equations.json#L40) | Wronskian | Unsupported locally (Matrices, cases and aligned rows need a visual copy) | Unverified |
| [ODE19](../tests/fixtures/docs-equations.json#L41) | Laplace transform of a derivative | Prepared | Unverified |
| [ODE20](../tests/fixtures/docs-equations.json#L42) | Diffusion with decay | Prepared | Unverified |
| [ODE21](../tests/fixtures/docs-equations.json#L43) | Derivative of a component | Prepared | Verified native · 2026-12-29 |

## Linear algebra

| Case | Expression | Local conversion | Live review |
| --- | --- | --- | --- |
| [LIN01](../tests/fixtures/docs-equations.json#L44) | Vector and scalar distinction | Prepared | Verified native · 2026-12-29 |
| [LIN02](../tests/fixtures/docs-equations.json#L45) | Blackboard bold field | Prepared | Verified native · 2026-12-29 |
| [LIN03](../tests/fixtures/docs-equations.json#L46) | Calligraphic space | Prepared | Verified native · 2026-12-29 |
| [LIN04](../tests/fixtures/docs-equations.json#L47) | Euclidean norm | Prepared | Verified native · 2026-12-29 |
| [LIN05](../tests/fixtures/docs-equations.json#L48) | Eigenvalue equation | Prepared | Unverified |
| [LIN06](../tests/fixtures/docs-equations.json#L49) | Inner product | Prepared | Unverified |
| [LIN07](../tests/fixtures/docs-equations.json#L50) | Matrix multiplication | Prepared | Unverified |
| [LIN08](../tests/fixtures/docs-equations.json#L51) | Transpose | Prepared | Unverified |
| [LIN09](../tests/fixtures/docs-equations.json#L52) | Rotation matrix | Unsupported locally (Matrices, cases and aligned rows need a visual copy) | Unverified |
| [LIN10](../tests/fixtures/docs-equations.json#L53) | Determinant | Unsupported locally (Matrices, cases and aligned rows need a visual copy) | Unverified |
| [LIN11](../tests/fixtures/docs-equations.json#L54) | Augmented matrix | Unsupported locally (Matrices, cases and aligned rows need a visual copy) | Unverified |
| [LIN12](../tests/fixtures/docs-equations.json#L55) | Inverse product | Prepared | Unverified |
| [LIN13](../tests/fixtures/docs-equations.json#L56) | Orthonormal basis | Prepared | Unverified |
| [LIN14](../tests/fixtures/docs-equations.json#L57) | Cross product | Prepared | Unverified |
| [LIN15](../tests/fixtures/docs-equations.json#L58) | Unit vector | Prepared | Verified native · 2026-12-29 |
| [LIN16](../tests/fixtures/docs-equations.json#L59) | Singular value decomposition | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [LIN17](../tests/fixtures/docs-equations.json#L60) | Trace | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [LIN18](../tests/fixtures/docs-equations.json#L61) | Projection | Prepared | Unverified |
| [LIN19](../tests/fixtures/docs-equations.json#L62) | Rank and nullity | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [LIN20](../tests/fixtures/docs-equations.json#L63) | Column vector | Unsupported locally (Matrices, cases and aligned rows need a visual copy) | Unverified |
| [LIN21](../tests/fixtures/docs-equations.json#L64) | Explicit italic coordinates | Prepared | Unverified |
| [LIN22](../tests/fixtures/docs-equations.json#L65) | Bold and italic F with a not-equal sign | Prepared | Verified native · 2026-12-29 |

## Physics

| Case | Expression | Local conversion | Live review |
| --- | --- | --- | --- |
| [PHY01](../tests/fixtures/docs-equations.json#L66) | Stationary Schrödinger equation | Prepared | Verified native · 2026-12-29 |
| [PHY02](../tests/fixtures/docs-equations.json#L67) | Gauss law | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [PHY03](../tests/fixtures/docs-equations.json#L68) | Carbon-14 beta decay | Unsupported locally (Empty subsuperscript argument) | Unverified |
| [PHY04](../tests/fixtures/docs-equations.json#L69) | Newton second law | Prepared | Unverified |
| [PHY05](../tests/fixtures/docs-equations.json#L70) | Kinetic energy | Prepared | Unverified |
| [PHY06](../tests/fixtures/docs-equations.json#L71) | Rest energy | Prepared | Unverified |
| [PHY07](../tests/fixtures/docs-equations.json#L72) | Photon energy | Prepared | Unverified |
| [PHY08](../tests/fixtures/docs-equations.json#L73) | de Broglie wavelength | Prepared | Unverified |
| [PHY09](../tests/fixtures/docs-equations.json#L74) | Lorentz factor | Prepared | Unverified |
| [PHY10](../tests/fixtures/docs-equations.json#L75) | Wave dispersion | Prepared | Unverified |
| [PHY11](../tests/fixtures/docs-equations.json#L76) | Ohm law | Prepared | Unverified |
| [PHY12](../tests/fixtures/docs-equations.json#L77) | Capacitor energy | Prepared | Unverified |
| [PHY13](../tests/fixtures/docs-equations.json#L78) | Resonance frequency | Prepared | Unverified |
| [PHY14](../tests/fixtures/docs-equations.json#L79) | Lorentz force | Prepared | Unverified |
| [PHY15](../tests/fixtures/docs-equations.json#L80) | Work along a path | Prepared | Unverified |
| [PHY16](../tests/fixtures/docs-equations.json#L81) | Magnetic flux condition | Prepared | Unverified |
| [PHY17](../tests/fixtures/docs-equations.json#L82) | Time-dependent Schrödinger equation | Prepared | Unverified |
| [PHY18](../tests/fixtures/docs-equations.json#L83) | Heisenberg inequality | Prepared | Unverified |
| [PHY19](../tests/fixtures/docs-equations.json#L84) | Gravitational force | Prepared | Unverified |
| [PHY20](../tests/fixtures/docs-equations.json#L85) | Angular momentum | Prepared | Unverified |
| [PHY21](../tests/fixtures/docs-equations.json#L86) | Conservative force around a closed path | Prepared | Verified native · 2026-12-29 |

## General chemistry

| Case | Expression | Local conversion | Live review |
| --- | --- | --- | --- |
| [GEN01](../tests/fixtures/docs-equations.json#L87) | Stoichiometric coefficients | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [GEN02](../tests/fixtures/docs-equations.json#L88) | Water autoionization | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [GEN03](../tests/fixtures/docs-equations.json#L89) | Upright metal ion | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [GEN04](../tests/fixtures/docs-equations.json#L90) | Polyatomic ion | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [GEN05](../tests/fixtures/docs-equations.json#L91) | Net ionic precipitation | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [GEN06](../tests/fixtures/docs-equations.json#L92) | Neutralization | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [GEN07](../tests/fixtures/docs-equations.json#L93) | Isotope notation | Unsupported locally (Empty subsuperscript argument) | Unverified |
| [GEN08](../tests/fixtures/docs-equations.json#L94) | Ideal gas law | Prepared | Unverified |
| [GEN09](../tests/fixtures/docs-equations.json#L95) | Molar concentration | Prepared | Unverified |
| [GEN10](../tests/fixtures/docs-equations.json#L96) | Dilution | Prepared | Unverified |
| [GEN11](../tests/fixtures/docs-equations.json#L97) | Hydrogen activity | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [GEN12](../tests/fixtures/docs-equations.json#L98) | Solubility product | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [GEN13](../tests/fixtures/docs-equations.json#L99) | Electron configuration | Unsupported locally (Unsupported mo attribute rspace) | Unverified |
| [GEN14](../tests/fixtures/docs-equations.json#L100) | Average atomic mass | Prepared | Unverified |
| [GEN15](../tests/fixtures/docs-equations.json#L101) | Oxidation half-reaction | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [GEN16](../tests/fixtures/docs-equations.json#L102) | Molar mass | Prepared | Unverified |
| [GEN17](../tests/fixtures/docs-equations.json#L103) | Grouped chemical subscripts | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [GEN18](../tests/fixtures/docs-equations.json#L104) | Hydrate | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [GEN19](../tests/fixtures/docs-equations.json#L105) | Charge neutrality | Prepared | Unverified |
| [GEN20](../tests/fixtures/docs-equations.json#L106) | Labelled catalytic reaction | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [GEN21](../tests/fixtures/docs-equations.json#L107) | Ionic strength | Prepared | Verified native · 2026-12-29 |

## Organic chemistry

| Case | Expression | Local conversion | Live review |
| --- | --- | --- | --- |
| [ORG01](../tests/fixtures/docs-equations.json#L108) | Molecular formula | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [ORG02](../tests/fixtures/docs-equations.json#L109) | Condensed structure | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [ORG03](../tests/fixtures/docs-equations.json#L110) | Carbon double bond | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [ORG04](../tests/fixtures/docs-equations.json#L111) | Carbon triple bond | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [ORG05](../tests/fixtures/docs-equations.json#L112) | Branched alkane | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [ORG06](../tests/fixtures/docs-equations.json#L113) | Aromatic substituent | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [ORG07](../tests/fixtures/docs-equations.json#L114) | Carboxylate charge | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [ORG08](../tests/fixtures/docs-equations.json#L115) | Carbonyl group | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [ORG09](../tests/fixtures/docs-equations.json#L116) | Alkane homologous series | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [ORG10](../tests/fixtures/docs-equations.json#L117) | Degree of unsaturation | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [ORG11](../tests/fixtures/docs-equations.json#L118) | Substitution mechanism label | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [ORG12](../tests/fixtures/docs-equations.json#L119) | Bimolecular rate | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [ORG13](../tests/fixtures/docs-equations.json#L120) | Acetic acid equilibrium | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [ORG14](../tests/fixtures/docs-equations.json#L121) | Protonated amine | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [ORG15](../tests/fixtures/docs-equations.json#L122) | Esterification balance | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [ORG16](../tests/fixtures/docs-equations.json#L123) | Enantiomeric excess | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [ORG17](../tests/fixtures/docs-equations.json#L124) | NMR chemical shift | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [ORG18](../tests/fixtures/docs-equations.json#L125) | Polymer repeat unit | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [ORG19](../tests/fixtures/docs-equations.json#L126) | Hydrogenation arrow | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [ORG20](../tests/fixtures/docs-equations.json#L127) | Stereochemical designation | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [ORG21](../tests/fixtures/docs-equations.json#L128) | Specific rotation | Unsupported locally (Upright or mixed text needs native styling) | Unverified |

## Physical chemistry

| Case | Expression | Local conversion | Live review |
| --- | --- | --- | --- |
| [PCH01](../tests/fixtures/docs-equations.json#L129) | Standard free energy | Prepared | Verified native · 2026-12-29 |
| [PCH02](../tests/fixtures/docs-equations.json#L130) | Labelled equilibrium | Unsupported locally (Nested markup in mi) | Unverified |
| [PCH03](../tests/fixtures/docs-equations.json#L131) | Gibbs energy | Prepared | Unverified |
| [PCH04](../tests/fixtures/docs-equations.json#L132) | Reaction quotient | Prepared | Unverified |
| [PCH05](../tests/fixtures/docs-equations.json#L133) | Boltzmann entropy | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [PCH06](../tests/fixtures/docs-equations.json#L134) | Arrhenius law | Prepared | Unverified |
| [PCH07](../tests/fixtures/docs-equations.json#L135) | Half-life | Prepared | Unverified |
| [PCH08](../tests/fixtures/docs-equations.json#L136) | Nernst equation | Prepared | Unverified |
| [PCH09](../tests/fixtures/docs-equations.json#L137) | First law | Prepared | Unverified |
| [PCH10](../tests/fixtures/docs-equations.json#L138) | Heat capacity | Prepared | Unverified |
| [PCH11](../tests/fixtures/docs-equations.json#L139) | Chemical potential | Prepared | Unverified |
| [PCH12](../tests/fixtures/docs-equations.json#L140) | Canonical partition function | Prepared | Unverified |
| [PCH13](../tests/fixtures/docs-equations.json#L141) | Ideal gas work | Prepared | Unverified |
| [PCH14](../tests/fixtures/docs-equations.json#L142) | Root mean square speed | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [PCH15](../tests/fixtures/docs-equations.json#L143) | van ’t Hoff equation | Prepared | Unverified |
| [PCH16](../tests/fixtures/docs-equations.json#L144) | Gibbs differential | Prepared | Unverified |
| [PCH17](../tests/fixtures/docs-equations.json#L145) | Reaction rate definition | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [PCH18](../tests/fixtures/docs-equations.json#L146) | Beer–Lambert law | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [PCH19](../tests/fixtures/docs-equations.json#L147) | Quantum energy levels | Prepared | Unverified |
| [PCH20](../tests/fixtures/docs-equations.json#L148) | Harmonic oscillator energy | Prepared | Unverified |
| [PCH21](../tests/fixtures/docs-equations.json#L149) | Canonical inverse temperature | Prepared | Unverified |

## Statistics

| Case | Expression | Local conversion | Live review |
| --- | --- | --- | --- |
| [STA01](../tests/fixtures/docs-equations.json#L150) | Arithmetic mean | Prepared | Verified native · 2026-12-29 |
| [STA02](../tests/fixtures/docs-equations.json#L151) | Sample variance | Prepared | Unverified |
| [STA03](../tests/fixtures/docs-equations.json#L152) | Normal density | Prepared | Unverified |
| [STA04](../tests/fixtures/docs-equations.json#L153) | Conditional probability | Prepared | Unverified |
| [STA05](../tests/fixtures/docs-equations.json#L154) | Bayes theorem | Prepared | Verified native · 2026-12-29 |
| [STA06](../tests/fixtures/docs-equations.json#L155) | Expectation | Prepared | Unverified |
| [STA07](../tests/fixtures/docs-equations.json#L156) | Variance identity | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [STA08](../tests/fixtures/docs-equations.json#L157) | Covariance | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [STA09](../tests/fixtures/docs-equations.json#L158) | Standard error | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [STA10](../tests/fixtures/docs-equations.json#L159) | Z score | Prepared | Unverified |
| [STA11](../tests/fixtures/docs-equations.json#L160) | Normal confidence interval | Prepared | Unverified |
| [STA12](../tests/fixtures/docs-equations.json#L161) | Linear regression | Prepared | Unverified |
| [STA13](../tests/fixtures/docs-equations.json#L162) | Maximum likelihood | Unsupported locally (Nested markup in mi) | Unverified |
| [STA14](../tests/fixtures/docs-equations.json#L163) | Binomial distribution | Unsupported locally (Unsupported mfrac attribute linethickness) | Unverified |
| [STA15](../tests/fixtures/docs-equations.json#L164) | Poisson distribution | Prepared | Unverified |
| [STA16](../tests/fixtures/docs-equations.json#L165) | Cumulative distribution | Prepared | Unverified |
| [STA17](../tests/fixtures/docs-equations.json#L166) | Sample median | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
| [STA18](../tests/fixtures/docs-equations.json#L167) | Independent likelihood | Prepared | Unverified |
| [STA19](../tests/fixtures/docs-equations.json#L168) | Chi-squared statistic | Prepared | Unverified |
| [STA20](../tests/fixtures/docs-equations.json#L169) | Probability normalization | Prepared | Unverified |
| [STA21](../tests/fixtures/docs-equations.json#L170) | Standard normal symmetry | Unsupported locally (Upright or mixed text needs native styling) | Unverified |
