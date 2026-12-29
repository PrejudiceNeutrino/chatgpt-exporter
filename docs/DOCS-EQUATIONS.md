# Google Docs equation compatibility

This report covers the Google Docs equation copy button. The separate whole-document Drive conversion path has its own checks.

The [permanent corpus](../tests/fixtures/docs-equations.json) contains 186 scientific expressions. Each local case renders KaTeX in a simulated response, compares the extracted expression with the hover target, then runs the extension copy handler against an in-memory clipboard. The test checks function boundaries, UTF-16 offsets, grouping, normalized operands and selected notation. It also checks that local rejection leaves the clipboard untouched.

**Local results** — 174 payloads prepared and 12 expressions rejected before writing. Local preparation does not establish Google Docs support.

## Live review

| Status | Cases | Evidence |
| --- | ---: | --- |
| Blocked before paste | 12 | [Reasons and attempted alternatives](DOCS-REJECTIONS.md). |
| Verified native | 174 | Normal paste, native recognition, correct visual rendering, editing and matching structured recopy passed. |
| Approximation | 0 | Native paste showed a notation or structured round-trip discrepancy. |
| Unsupported | 0 | Live native paste was unsuccessful. |
| Unverified | 0 | One or more live checks remain outstanding. |

Live checks include batch pastes into a disposable Doc with one native equation per line. Each result was visually checked and separately edited. The original and edited selections were compared per equation against the expected character stream and native functions. The packaged button is also checked separately on each case in Chromium.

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
| [CAL02](../tests/fixtures/docs-equations.json#L3) | Chain rule | Prepared | Verified native · 2026-12-29 |
| [CAL03](../tests/fixtures/docs-equations.json#L4) | Quotient rule | Prepared | Verified native · 2026-12-29 |
| [CAL04](../tests/fixtures/docs-equations.json#L5) | Logarithmic differentiation | Prepared | Verified native · 2026-12-29 |
| [CAL05](../tests/fixtures/docs-equations.json#L6) | Trigonometric derivative | Prepared | Verified native · 2026-12-29 |
| [CAL06](../tests/fixtures/docs-equations.json#L7) | Limit of sine | Prepared | Verified native · 2026-12-29 |
| [CAL07](../tests/fixtures/docs-equations.json#L8) | Definite integral | Prepared | Verified native · 2026-12-29 |
| [CAL08](../tests/fixtures/docs-equations.json#L9) | Double integral | Prepared | Verified native · 2026-12-29 |
| [CAL09](../tests/fixtures/docs-equations.json#L10) | Triple integral | Prepared | Verified native · 2026-12-29 |
| [CAL10](../tests/fixtures/docs-equations.json#L11) | Nested fractions | Prepared | Verified native · 2026-12-29 |
| [CAL11](../tests/fixtures/docs-equations.json#L12) | Nth root | Prepared | Verified native · 2026-12-29 |
| [CAL12](../tests/fixtures/docs-equations.json#L13) | Radical with absolute value | Prepared | Verified native · 2026-12-29 |
| [CAL13](../tests/fixtures/docs-equations.json#L14) | Infinite sum | Prepared | Verified native · 2026-12-29 |
| [CAL14](../tests/fixtures/docs-equations.json#L15) | Finite product | Prepared | Verified native · 2026-12-29 |
| [CAL15](../tests/fixtures/docs-equations.json#L16) | Piecewise definition | Unsupported locally (Matrices, cases and aligned rows need a visual copy) | [Blocked](DOCS-REJECTIONS.md) |
| [CAL16](../tests/fixtures/docs-equations.json#L17) | Mixed partials | Prepared | Verified native · 2026-12-29 |
| [CAL17](../tests/fixtures/docs-equations.json#L18) | Improper integral | Prepared | Verified native · 2026-12-29 |
| [CAL18](../tests/fixtures/docs-equations.json#L19) | Integration by parts | Prepared | Verified native · 2026-12-29 |
| [CAL19](../tests/fixtures/docs-equations.json#L20) | Aligned derivation | Unsupported locally (Matrices, cases and aligned rows need a visual copy) | [Blocked](DOCS-REJECTIONS.md) |
| [CAL20](../tests/fixtures/docs-equations.json#L21) | Taylor remainder | Prepared | Verified native · 2026-12-29 |
| [CAL21](../tests/fixtures/docs-equations.json#L22) | Triple integral over a cube | Prepared | Verified native · 2026-12-29 |

## Differential equations

| Case | Expression | Local conversion | Live review |
| --- | --- | --- | --- |
| [ODE01](../tests/fixtures/docs-equations.json#L23) | Exponential decay | Prepared | Verified native · 2026-12-29 |
| [ODE02](../tests/fixtures/docs-equations.json#L24) | Initial value solution | Prepared | Verified native · 2026-12-29 |
| [ODE03](../tests/fixtures/docs-equations.json#L25) | Logistic growth | Prepared | Verified native · 2026-12-29 |
| [ODE04](../tests/fixtures/docs-equations.json#L26) | Forced oscillator | Prepared | Verified native · 2026-12-29 |
| [ODE05](../tests/fixtures/docs-equations.json#L27) | Heat equation | Prepared | Verified native · 2026-12-29 |
| [ODE06](../tests/fixtures/docs-equations.json#L28) | Wave equation | Prepared | Verified native · 2026-12-29 |
| [ODE07](../tests/fixtures/docs-equations.json#L29) | Laplace equation | Prepared | Verified native · 2026-12-29 |
| [ODE08](../tests/fixtures/docs-equations.json#L30) | Dirichlet condition | Prepared | Verified native · 2026-12-29 |
| [ODE09](../tests/fixtures/docs-equations.json#L31) | Neumann condition | Unsupported locally (Unpaired scalable bracket) | [Blocked](DOCS-REJECTIONS.md) |
| [ODE10](../tests/fixtures/docs-equations.json#L32) | Integrating factor | Prepared | Verified native · 2026-12-29 |
| [ODE11](../tests/fixtures/docs-equations.json#L33) | Characteristic roots | Prepared | Verified native · 2026-12-29 |
| [ODE12](../tests/fixtures/docs-equations.json#L34) | Bessel equation | Prepared | Verified native · 2026-12-29 |
| [ODE13](../tests/fixtures/docs-equations.json#L35) | First-order system | Prepared | Verified native · 2026-12-29 |
| [ODE14](../tests/fixtures/docs-equations.json#L36) | Separable form | Prepared | Verified native · 2026-12-29 |
| [ODE15](../tests/fixtures/docs-equations.json#L37) | Fourier mode | Prepared | Verified native · 2026-12-29 |
| [ODE16](../tests/fixtures/docs-equations.json#L38) | Euler step | Prepared | Verified native · 2026-12-29 |
| [ODE17](../tests/fixtures/docs-equations.json#L39) | Transport equation | Prepared | Verified native · 2026-12-29 |
| [ODE18](../tests/fixtures/docs-equations.json#L40) | Wronskian | Unsupported locally (Matrices, cases and aligned rows need a visual copy) | [Blocked](DOCS-REJECTIONS.md) |
| [ODE19](../tests/fixtures/docs-equations.json#L41) | Laplace transform of a derivative | Prepared | Verified native · 2026-12-29 |
| [ODE20](../tests/fixtures/docs-equations.json#L42) | Diffusion with decay | Prepared | Verified native · 2026-12-29 |
| [ODE21](../tests/fixtures/docs-equations.json#L43) | Derivative of a component | Prepared | Verified native · 2026-12-29 |

## Linear algebra

| Case | Expression | Local conversion | Live review |
| --- | --- | --- | --- |
| [LIN01](../tests/fixtures/docs-equations.json#L44) | Vector and scalar distinction | Prepared | Verified native · 2026-12-29 |
| [LIN02](../tests/fixtures/docs-equations.json#L45) | Blackboard bold field | Prepared | Verified native · 2026-12-29 |
| [LIN03](../tests/fixtures/docs-equations.json#L46) | Calligraphic space | Prepared | Verified native · 2026-12-29 |
| [LIN04](../tests/fixtures/docs-equations.json#L47) | Euclidean norm | Prepared | Verified native · 2026-12-29 |
| [LIN05](../tests/fixtures/docs-equations.json#L48) | Eigenvalue equation | Prepared | Verified native · 2026-12-29 |
| [LIN06](../tests/fixtures/docs-equations.json#L49) | Inner product | Prepared | Verified native · 2026-12-29 |
| [LIN07](../tests/fixtures/docs-equations.json#L50) | Matrix multiplication | Prepared | Verified native · 2026-12-29 |
| [LIN08](../tests/fixtures/docs-equations.json#L51) | Transpose | Prepared | Verified native · 2026-12-29 |
| [LIN09](../tests/fixtures/docs-equations.json#L52) | Rotation matrix | Unsupported locally (Matrices, cases and aligned rows need a visual copy) | [Blocked](DOCS-REJECTIONS.md) |
| [LIN10](../tests/fixtures/docs-equations.json#L53) | Determinant | Unsupported locally (Matrices, cases and aligned rows need a visual copy) | [Blocked](DOCS-REJECTIONS.md) |
| [LIN11](../tests/fixtures/docs-equations.json#L54) | Augmented matrix | Unsupported locally (Matrices, cases and aligned rows need a visual copy) | [Blocked](DOCS-REJECTIONS.md) |
| [LIN12](../tests/fixtures/docs-equations.json#L55) | Inverse product | Prepared | Verified native · 2026-12-29 |
| [LIN13](../tests/fixtures/docs-equations.json#L56) | Orthonormal basis | Prepared | Verified native · 2026-12-29 |
| [LIN14](../tests/fixtures/docs-equations.json#L57) | Cross product | Prepared | Verified native · 2026-12-29 |
| [LIN15](../tests/fixtures/docs-equations.json#L58) | Unit vector | Prepared | Verified native · 2026-12-29 |
| [LIN16](../tests/fixtures/docs-equations.json#L59) | Singular value decomposition | Prepared | Verified native · 2026-12-29 |
| [LIN17](../tests/fixtures/docs-equations.json#L60) | Trace | Prepared | Verified native · 2026-12-29 |
| [LIN18](../tests/fixtures/docs-equations.json#L61) | Projection | Prepared | Verified native · 2026-12-29 |
| [LIN19](../tests/fixtures/docs-equations.json#L62) | Rank and nullity | Prepared | Verified native · 2026-12-29 |
| [LIN20](../tests/fixtures/docs-equations.json#L63) | Column vector | Unsupported locally (Matrices, cases and aligned rows need a visual copy) | [Blocked](DOCS-REJECTIONS.md) |
| [LIN21](../tests/fixtures/docs-equations.json#L64) | Explicit italic coordinates | Prepared | Verified native · 2026-12-29 |
| [LIN22](../tests/fixtures/docs-equations.json#L65) | Bold and italic F with a not-equal sign | Prepared | Verified native · 2026-12-29 |

## Physics

| Case | Expression | Local conversion | Live review |
| --- | --- | --- | --- |
| [PHY01](../tests/fixtures/docs-equations.json#L66) | Stationary Schrödinger equation | Prepared | Verified native · 2026-12-29 |
| [PHY02](../tests/fixtures/docs-equations.json#L67) | Gauss law | Prepared | Verified native · 2026-12-29 |
| [PHY03](../tests/fixtures/docs-equations.json#L68) | Carbon-14 beta decay | Prepared | Verified native · 2026-12-29 |
| [PHY04](../tests/fixtures/docs-equations.json#L69) | Newton second law | Prepared | Verified native · 2026-12-29 |
| [PHY05](../tests/fixtures/docs-equations.json#L70) | Kinetic energy | Prepared | Verified native · 2026-12-29 |
| [PHY06](../tests/fixtures/docs-equations.json#L71) | Rest energy | Prepared | Verified native · 2026-12-29 |
| [PHY07](../tests/fixtures/docs-equations.json#L72) | Photon energy | Prepared | Verified native · 2026-12-29 |
| [PHY08](../tests/fixtures/docs-equations.json#L73) | de Broglie wavelength | Prepared | Verified native · 2026-12-29 |
| [PHY09](../tests/fixtures/docs-equations.json#L74) | Lorentz factor | Prepared | Verified native · 2026-12-29 |
| [PHY10](../tests/fixtures/docs-equations.json#L75) | Wave dispersion | Prepared | Verified native · 2026-12-29 |
| [PHY11](../tests/fixtures/docs-equations.json#L76) | Ohm law | Prepared | Verified native · 2026-12-29 |
| [PHY12](../tests/fixtures/docs-equations.json#L77) | Capacitor energy | Prepared | Verified native · 2026-12-29 |
| [PHY13](../tests/fixtures/docs-equations.json#L78) | Resonance frequency | Prepared | Verified native · 2026-12-29 |
| [PHY14](../tests/fixtures/docs-equations.json#L79) | Lorentz force | Prepared | Verified native · 2026-12-29 |
| [PHY15](../tests/fixtures/docs-equations.json#L80) | Work along a path | Prepared | Verified native · 2026-12-29 |
| [PHY16](../tests/fixtures/docs-equations.json#L81) | Magnetic flux condition | Prepared | Verified native · 2026-12-29 |
| [PHY17](../tests/fixtures/docs-equations.json#L82) | Time-dependent Schrödinger equation | Prepared | Verified native · 2026-12-29 |
| [PHY18](../tests/fixtures/docs-equations.json#L83) | Heisenberg inequality | Prepared | Verified native · 2026-12-29 |
| [PHY19](../tests/fixtures/docs-equations.json#L84) | Gravitational force | Prepared | Verified native · 2026-12-29 |
| [PHY20](../tests/fixtures/docs-equations.json#L85) | Angular momentum | Prepared | Verified native · 2026-12-29 |
| [PHY21](../tests/fixtures/docs-equations.json#L86) | Conservative force around a closed path | Prepared | Verified native · 2026-12-29 |

## General chemistry

| Case | Expression | Local conversion | Live review |
| --- | --- | --- | --- |
| [GEN01](../tests/fixtures/docs-equations.json#L87) | Stoichiometric coefficients | Prepared | Verified native · 2026-12-29 |
| [GEN02](../tests/fixtures/docs-equations.json#L88) | Water autoionization | Prepared | Verified native · 2026-12-29 |
| [GEN03](../tests/fixtures/docs-equations.json#L89) | Upright metal ion | Prepared | Verified native · 2026-12-29 |
| [GEN04](../tests/fixtures/docs-equations.json#L90) | Polyatomic ion | Prepared | Verified native · 2026-12-29 |
| [GEN05](../tests/fixtures/docs-equations.json#L91) | Net ionic precipitation | Prepared | Verified native · 2026-12-29 |
| [GEN06](../tests/fixtures/docs-equations.json#L92) | Neutralization | Prepared | Verified native · 2026-12-29 |
| [GEN07](../tests/fixtures/docs-equations.json#L93) | Isotope notation | Prepared | Verified native · 2026-12-29 |
| [GEN08](../tests/fixtures/docs-equations.json#L94) | Ideal gas law | Prepared | Verified native · 2026-12-29 |
| [GEN09](../tests/fixtures/docs-equations.json#L95) | Molar concentration | Prepared | Verified native · 2026-12-29 |
| [GEN10](../tests/fixtures/docs-equations.json#L96) | Dilution | Prepared | Verified native · 2026-12-29 |
| [GEN11](../tests/fixtures/docs-equations.json#L97) | Hydrogen activity | Prepared | Verified native · 2026-12-29 |
| [GEN12](../tests/fixtures/docs-equations.json#L98) | Solubility product | Prepared | Verified native · 2026-12-29 |
| [GEN13](../tests/fixtures/docs-equations.json#L99) | Electron configuration | Prepared | Verified native · 2026-12-29 |
| [GEN14](../tests/fixtures/docs-equations.json#L100) | Average atomic mass | Prepared | Verified native · 2026-12-29 |
| [GEN15](../tests/fixtures/docs-equations.json#L101) | Oxidation half-reaction | Prepared | Verified native · 2026-12-29 |
| [GEN16](../tests/fixtures/docs-equations.json#L102) | Molar mass | Prepared | Verified native · 2026-12-29 |
| [GEN17](../tests/fixtures/docs-equations.json#L103) | Grouped chemical subscripts | Prepared | Verified native · 2026-12-29 |
| [GEN18](../tests/fixtures/docs-equations.json#L104) | Hydrate | Prepared | Verified native · 2026-12-29 |
| [GEN19](../tests/fixtures/docs-equations.json#L105) | Charge neutrality | Prepared | Verified native · 2026-12-29 |
| [GEN20](../tests/fixtures/docs-equations.json#L106) | Labelled catalytic reaction | Unsupported locally (Unsupported native equation element mover) | [Blocked](DOCS-REJECTIONS.md) |
| [GEN21](../tests/fixtures/docs-equations.json#L107) | Ionic strength | Prepared | Verified native · 2026-12-29 |
| [GEN22](../tests/fixtures/docs-equations.json#L108) | Liquid and aqueous states | Prepared | Verified native · 2026-12-29 |
| [GEN23](../tests/fixtures/docs-equations.json#L109) | Gas phase combustion | Prepared | Verified native · 2026-12-29 |
| [GEN24](../tests/fixtures/docs-equations.json#L110) | Roman oxidation states | Prepared | Verified native · 2026-12-29 |
| [GEN25](../tests/fixtures/docs-equations.json#L111) | Upright concentration units | Prepared | Verified native · 2026-12-29 |
| [GEN26](../tests/fixtures/docs-equations.json#L112) | Oxidation number in parentheses | Prepared | Verified native · 2026-12-29 |
| [GEN27](../tests/fixtures/docs-equations.json#L113) | Dissolved and solid salts | Prepared | Verified native · 2026-12-29 |
| [GEN28](../tests/fixtures/docs-equations.json#L114) | Isotope in mhchem | Prepared | Verified native · 2026-12-29 |
| [GEN29](../tests/fixtures/docs-equations.json#L115) | Complex ion | Prepared | Verified native · 2026-12-29 |
| [GEN30](../tests/fixtures/docs-equations.json#L116) | Multi-digit isotope indices | Prepared | Verified native · 2026-12-29 |

## Organic chemistry

| Case | Expression | Local conversion | Live review |
| --- | --- | --- | --- |
| [ORG01](../tests/fixtures/docs-equations.json#L117) | Molecular formula | Prepared | Verified native · 2026-12-29 |
| [ORG02](../tests/fixtures/docs-equations.json#L118) | Condensed structure | Prepared | Verified native · 2026-12-29 |
| [ORG03](../tests/fixtures/docs-equations.json#L119) | Carbon double bond | Prepared | Verified native · 2026-12-29 |
| [ORG04](../tests/fixtures/docs-equations.json#L120) | Carbon triple bond | Prepared | Verified native · 2026-12-29 |
| [ORG05](../tests/fixtures/docs-equations.json#L121) | Branched alkane | Prepared | Verified native · 2026-12-29 |
| [ORG06](../tests/fixtures/docs-equations.json#L122) | Aromatic substituent | Prepared | Verified native · 2026-12-29 |
| [ORG07](../tests/fixtures/docs-equations.json#L123) | Carboxylate charge | Prepared | Verified native · 2026-12-29 |
| [ORG08](../tests/fixtures/docs-equations.json#L124) | Carbonyl group | Prepared | Verified native · 2026-12-29 |
| [ORG09](../tests/fixtures/docs-equations.json#L125) | Alkane homologous series | Prepared | Verified native · 2026-12-29 |
| [ORG10](../tests/fixtures/docs-equations.json#L126) | Degree of unsaturation | Prepared | Verified native · 2026-12-29 |
| [ORG11](../tests/fixtures/docs-equations.json#L127) | Substitution mechanism label | Prepared | Verified native · 2026-12-29 |
| [ORG12](../tests/fixtures/docs-equations.json#L128) | Bimolecular rate | Prepared | Verified native · 2026-12-29 |
| [ORG13](../tests/fixtures/docs-equations.json#L129) | Acetic acid equilibrium | Prepared | Verified native · 2026-12-29 |
| [ORG14](../tests/fixtures/docs-equations.json#L130) | Protonated amine | Prepared | Verified native · 2026-12-29 |
| [ORG15](../tests/fixtures/docs-equations.json#L131) | Esterification balance | Prepared | Verified native · 2026-12-29 |
| [ORG16](../tests/fixtures/docs-equations.json#L132) | Enantiomeric excess | Prepared | Verified native · 2026-12-29 |
| [ORG17](../tests/fixtures/docs-equations.json#L133) | NMR chemical shift | Prepared | Verified native · 2026-12-29 |
| [ORG18](../tests/fixtures/docs-equations.json#L134) | Polymer repeat unit | Prepared | Verified native · 2026-12-29 |
| [ORG19](../tests/fixtures/docs-equations.json#L135) | Hydrogenation arrow | Unsupported locally (Unsupported native equation element mover) | [Blocked](DOCS-REJECTIONS.md) |
| [ORG20](../tests/fixtures/docs-equations.json#L136) | Stereochemical designation | Prepared | Verified native · 2026-12-29 |
| [ORG21](../tests/fixtures/docs-equations.json#L137) | Specific rotation | Prepared | Verified native · 2026-12-29 |

## Physical chemistry

| Case | Expression | Local conversion | Live review |
| --- | --- | --- | --- |
| [PCH01](../tests/fixtures/docs-equations.json#L138) | Standard free energy | Prepared | Verified native · 2026-12-29 |
| [PCH02](../tests/fixtures/docs-equations.json#L139) | Labelled equilibrium | Unsupported locally (Nested markup in mi) | [Blocked](DOCS-REJECTIONS.md) |
| [PCH03](../tests/fixtures/docs-equations.json#L140) | Gibbs energy | Prepared | Verified native · 2026-12-29 |
| [PCH04](../tests/fixtures/docs-equations.json#L141) | Reaction quotient | Prepared | Verified native · 2026-12-29 |
| [PCH05](../tests/fixtures/docs-equations.json#L142) | Boltzmann entropy | Prepared | Verified native · 2026-12-29 |
| [PCH06](../tests/fixtures/docs-equations.json#L143) | Arrhenius law | Prepared | Verified native · 2026-12-29 |
| [PCH07](../tests/fixtures/docs-equations.json#L144) | Half-life | Prepared | Verified native · 2026-12-29 |
| [PCH08](../tests/fixtures/docs-equations.json#L145) | Nernst equation | Prepared | Verified native · 2026-12-29 |
| [PCH09](../tests/fixtures/docs-equations.json#L146) | First law | Prepared | Verified native · 2026-12-29 |
| [PCH10](../tests/fixtures/docs-equations.json#L147) | Heat capacity | Prepared | Verified native · 2026-12-29 |
| [PCH11](../tests/fixtures/docs-equations.json#L148) | Chemical potential | Prepared | Verified native · 2026-12-29 |
| [PCH12](../tests/fixtures/docs-equations.json#L149) | Canonical partition function | Prepared | Verified native · 2026-12-29 |
| [PCH13](../tests/fixtures/docs-equations.json#L150) | Ideal gas work | Prepared | Verified native · 2026-12-29 |
| [PCH14](../tests/fixtures/docs-equations.json#L151) | Root mean square speed | Prepared | Verified native · 2026-12-29 |
| [PCH15](../tests/fixtures/docs-equations.json#L152) | van ’t Hoff equation | Prepared | Verified native · 2026-12-29 |
| [PCH16](../tests/fixtures/docs-equations.json#L153) | Gibbs differential | Prepared | Verified native · 2026-12-29 |
| [PCH17](../tests/fixtures/docs-equations.json#L154) | Reaction rate definition | Prepared | Verified native · 2026-12-29 |
| [PCH18](../tests/fixtures/docs-equations.json#L155) | Beer–Lambert law | Prepared | Verified native · 2026-12-29 |
| [PCH19](../tests/fixtures/docs-equations.json#L156) | Quantum energy levels | Prepared | Verified native · 2026-12-29 |
| [PCH20](../tests/fixtures/docs-equations.json#L157) | Harmonic oscillator energy | Prepared | Verified native · 2026-12-29 |
| [PCH21](../tests/fixtures/docs-equations.json#L158) | Canonical inverse temperature | Prepared | Verified native · 2026-12-29 |
| [PCH22](../tests/fixtures/docs-equations.json#L159) | Initial concentration | Prepared | Verified native · 2026-12-29 |
| [PCH23](../tests/fixtures/docs-equations.json#L160) | Time variable | Prepared | Verified native · 2026-12-29 |
| [PCH24](../tests/fixtures/docs-equations.json#L161) | Decay law | Prepared | Verified native · 2026-12-29 |
| [PCH25](../tests/fixtures/docs-equations.json#L162) | Integrated decay law | Prepared | Verified native · 2026-12-29 |
| [PCH26](../tests/fixtures/docs-equations.json#L163) | First measurement ratio | Prepared | Verified native · 2026-12-29 |
| [PCH27](../tests/fixtures/docs-equations.json#L164) | Second measurement ratio | Prepared | Verified native · 2026-12-29 |
| [PCH28](../tests/fixtures/docs-equations.json#L165) | Calibration model | Prepared | Verified native · 2026-12-29 |
| [PCH29](../tests/fixtures/docs-equations.json#L166) | Model rate constant | Prepared | Verified native · 2026-12-29 |

## Statistics

| Case | Expression | Local conversion | Live review |
| --- | --- | --- | --- |
| [STA01](../tests/fixtures/docs-equations.json#L167) | Arithmetic mean | Prepared | Verified native · 2026-12-29 |
| [STA02](../tests/fixtures/docs-equations.json#L168) | Sample variance | Prepared | Verified native · 2026-12-29 |
| [STA03](../tests/fixtures/docs-equations.json#L169) | Normal density | Prepared | Verified native · 2026-12-29 |
| [STA04](../tests/fixtures/docs-equations.json#L170) | Conditional probability | Prepared | Verified native · 2026-12-29 |
| [STA05](../tests/fixtures/docs-equations.json#L171) | Bayes theorem | Prepared | Verified native · 2026-12-29 |
| [STA06](../tests/fixtures/docs-equations.json#L172) | Expectation | Prepared | Verified native · 2026-12-29 |
| [STA07](../tests/fixtures/docs-equations.json#L173) | Variance identity | Prepared | Verified native · 2026-12-29 |
| [STA08](../tests/fixtures/docs-equations.json#L174) | Covariance | Prepared | Verified native · 2026-12-29 |
| [STA09](../tests/fixtures/docs-equations.json#L175) | Standard error | Prepared | Verified native · 2026-12-29 |
| [STA10](../tests/fixtures/docs-equations.json#L176) | Z score | Prepared | Verified native · 2026-12-29 |
| [STA11](../tests/fixtures/docs-equations.json#L177) | Normal confidence interval | Prepared | Verified native · 2026-12-29 |
| [STA12](../tests/fixtures/docs-equations.json#L178) | Linear regression | Prepared | Verified native · 2026-12-29 |
| [STA13](../tests/fixtures/docs-equations.json#L179) | Maximum likelihood | Unsupported locally (Nested markup in mi) | [Blocked](DOCS-REJECTIONS.md) |
| [STA14](../tests/fixtures/docs-equations.json#L180) | Binomial distribution | Prepared | Verified native · 2026-12-29 |
| [STA15](../tests/fixtures/docs-equations.json#L181) | Poisson distribution | Prepared | Verified native · 2026-12-29 |
| [STA16](../tests/fixtures/docs-equations.json#L182) | Cumulative distribution | Prepared | Verified native · 2026-12-29 |
| [STA17](../tests/fixtures/docs-equations.json#L183) | Sample median | Prepared | Verified native · 2026-12-29 |
| [STA18](../tests/fixtures/docs-equations.json#L184) | Independent likelihood | Prepared | Verified native · 2026-12-29 |
| [STA19](../tests/fixtures/docs-equations.json#L185) | Chi-squared statistic | Prepared | Verified native · 2026-12-29 |
| [STA20](../tests/fixtures/docs-equations.json#L186) | Probability normalization | Prepared | Verified native · 2026-12-29 |
| [STA21](../tests/fixtures/docs-equations.json#L187) | Standard normal symmetry | Prepared | Verified native · 2026-12-29 |
