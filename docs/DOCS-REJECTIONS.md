# Native Google Docs equation rejection audit

This audit covers **all 61 expressions refused by the G button at commit `b207c78`**. It explains the starting point for this pass. The [current compatibility matrix](DOCS-EQUATIONS.md) records subsequent conversion and live review results. LIN22 was a separate regression added after the original 168 and was already accepted.

## Outcome in 0.2.13

Of the 61 original refusals, 49 now pass visual review, editing and native recopy in Google Docs. Of the 47 blocked initially by text styling, 45 passed. GEN20 and ORG19 still require labelled arrows. See the [test procedure](COMPATIBILITY.md#native-google-docs-clipboard) and [individual outcomes](DOCS-EQUATIONS.md).

Each discipline originally contained 21 cases. These counts exclude all later additions.

| Discipline | Encoded before | Verified before | Encoded now | Verified now | Still blocked |
| --- | ---: | ---: | ---: | ---: | ---: |
| Calculus | 18 | 11 | 19 | 19 | 2 |
| Differential equations | 19 | 3 | 19 | 19 | 2 |
| Linear algebra | 14 | 5 | 17 | 17 | 4 |
| Physics | 19 | 2 | 21 | 21 | 0 |
| General chemistry | 7 | 1 | 20 | 20 | 1 |
| Organic chemistry | 0 | 0 | 20 | 20 | 1 |
| Physical chemistry | 16 | 1 | 20 | 20 | 1 |
| Statistics | 14 | 2 | 20 | 20 | 1 |
| **Total** | **107** | **25** | **156** | **156** | **12** |

The expanded set adds LIN22, GEN22 through GEN30 and PCH22 through PCH29. All 18 passed live, bringing the total to **174 of 186**. The eight additional physical chemistry cases exercise the editable equations from the synthetic decay study. The study's labelled reaction and matrix still need explicitly identified fallbacks in document exports.

### Remaining refusals

These are limits of the verified mappings. A literal shortcut alone cannot establish a platform-wide limitation. The production G action leaves the clipboard untouched in all 12 cases.

| Cases | Evidence and decision |
| --- | --- |
| CAL15, CAL19, ODE18, LIN09, LIN10, LIN11, LIN20 | Cases, aligned lines, determinants, matrices and a column vector need row and cell boundaries. Matrix, cases, aligned and substack probes left literal text. Matched fences enclose a single argument. The native two-slot binomial always adds parentheses and cannot model arbitrary rows, column separators or a cases brace. Linearizing would lose position or grouping. |
| ODE09 | Tried a native subscript around the fraction and a fixed right bar U+2223. Paste, edits and recopy succeeded, but the bar spanned only part of the fraction. Reverted the experiment. The paired absolute-value function adds an unwanted left bar. |
| GEN20, ORG19, PCH02 | Native arrow symbols preserve direction but have no label slots in the observed records. Text slots alongside arrows lose the attachment. Script slots position labels to the side and a fraction introduces a line. Stacking, over-arrow and under-arrow shortcuts stayed literal. No verified representation preserved the catalyst or the two distinct rate labels. |
| STA13 | Native text can spell arg max, but the condition must sit under the entire operator. A right subscript or a limit with a fixed name and approach arrow changes the layout or notation. No verified arbitrary under-label function was found. |

## Baseline findings

At baseline, 107 of the original 168 expressions reached the native encoder. Of the 61 refusals, 47 first failed the test for upright or mixed text. That diagnostic covers four distinct situations.

| Cases | Further finding after isolating the first refusal |
| ---: | --- |
| 39 | The rest of the expression reached the encoder with the problematic tokens isolated. Four of these cases use a specific mathematical symbol, Σ, Φ or ℓ, that can be investigated separately from general text. |
| 5 | CAL09, LIN17, LIN19, STA07 and STA08 also need a function name paired with the invisible application marker U+2061. |
| 1 | GEN05 also needs a small positive space before a state label. |
| 2 | GEN20 and ORG19 also need an annotation attached above a reaction arrow. |

The other 14 first failed on seven multirow layouts, two isotope prescripts, two nested token trees, one one-sided fence, one specially spaced colon and one unruled fraction. Several of these also need upright text.

### Evidence and decision rules

1. **Local reproduction.** Load the [fixture](../tests/fixtures/docs-equations.json), [baseline converter](../src/docs-clipboard.ts) and [baseline matrix](DOCS-EQUATIONS.md) at `b207c78`. Render the TeX in display mode with the locked KaTeX version and mhchem, output MathML with trust disabled, parse as HTML and serialize the math element with XMLSerializer. Pass the result to `docsEquation`. All 61 first refusals matched. XML serialization matters for nonbreaking spaces in STA17.
2. **Isolation.** On separate in-memory copies, substitute a single variable for each suspect upright identifier or prose token. Retain the script and operator tree. Where a replaced operator left an orphan U+2061, repeat with only its marker removed. This diagnostic separates independent blockers. No modified tree was exported, pasted or counted as a conversion.
3. **Live evidence.** The [earlier observations](COMPATIBILITY.md) describe native editing and recopy, successful symbol functions, an upright-letter failure despite text-style flags and unsuccessful shortcut trials. These observations do not rule out other native structures. This initial isolation step used no live document or clipboard. The subsequent live review is summarized above. Every candidate below needs an actual reference, normal paste, visual inspection, editing and matching structured recopy before verification.
4. **Fidelity.** Compare exact code points and UTF-16 function positions as well as visible layout. Keep operator names, units, element symbols and variables distinguishable. A native object can still lose case, slant, script attachment, visible delimiters or a label. Preserve the original clipboard on refusal. The separate full-document import fallback has a different purpose.

## Alternatives investigated from the baseline

- **Dedicated symbols.** LIN16 and STA21 use ordinary uppercase Greek mathematical symbols. Compare native `\Sigma` and `\Phi` references with the raw Unicode characters. ORG21 and PCH18 use U+2113 ℓ. Test that exact letterlike character and look for a dedicated symbol record. U+006C l and U+1D4C1 𝓁 are different inputs. STA14 warrants a separate two-slot binomial probe. [Published shortcut measurements](https://lukaskollmer.de/posts/google-docs-math-symbols/) list multiple input aliases. A shortcut spelling cannot determine the serialized function code.
- **Upright runs.** Compare an unstyled letter, explicitly upright text, italic and bold controls, a multi-letter element, a state label and a label inside a script. Inspect both equation functions and text runs before and after an edit. Also compare same-document recopy with import from a structured source. If the output uses an ordinary text run outside the equation, it fails the single native equation test. If modifying a style flag changes only its stored metadata, it fails the visual test.
- **Unicode alternatives.** [Unicode §22.2.2](https://www.unicode.org/versions/Unicode17.0.0/core-spec/chapter-22/) assigns the plain alphabet to basic Latin and Greek. The mathematical sans-serif, bold, italic and script alphabets carry separate distinctions. Fullwidth letters, cross-script lookalikes and mathematical sans-serif substitutes can make letters appear upright while changing their identity. Compatibility normalization can conceal the substitution. Preserve the source alphabet in exact comparisons.
- **Named operators.** Google's [EquationSymbol](https://developers.google.com/apps-script/reference/document/equation-symbol) and [EquationFunction](https://developers.google.com/apps-script/reference/document/equation-function) expose symbol codes and grouped child structures. [Independent editor measurements](https://mathsystem.dev/blog/en/posts/google-docs-equation-editor-internals/) found that recognized function names can return symbol records while manually entered letter sequences remain text. Probe exact names and capitalization. Never infer a function just by concatenating variables.
- **Layout.** Compare a toolbar-built example, a manually edited expression and a structured document import where available. A normal document table, separate equations or a nearby caption can resemble a grid or reaction label while losing the editable relationship. Check that a recopy keeps the entire structure in one equation. Avoid sending unobserved command strings into Docs.

## Case-by-case observations

These are prerequisites for preserving the specific source expressions. A candidate in the last column is a test target, not a claim that Docs implements it.

### Calculus and differential equations

| ID | Source evidence | Required native behavior or failure risk |
| --- | --- | --- |
| CAL09 | Triple integral followed by upright Vol and U+2061 | Preserve Vol as a named operator applied to V. CAL21 isolates the triple integral itself. |
| CAL15 | An opening brace and a two-row cases table | Maintain both condition-to-expression pairings and the single brace. A sequence of values loses the branch boundaries. |
| CAL19 | Two aligned rows with a blank left cell on the continuation | Both equals signs must align. The integral, evaluation and result must remain separate steps. |
| ODE09 | A derivative followed only by a scalable right bar, with x = 0 below | Look for a one-sided evaluation function. Paired absolute-value bars change the expression. A fixed bar may fail to span the fraction. |
| ODE18 | Two functions and their derivatives in a two-by-two determinant | Preserve row order, primes and determinant bars. A product of absolute values has different meaning. |

### Linear algebra

| ID | Source evidence | Required native behavior or failure risk |
| --- | --- | --- |
| LIN09 | Two-by-two rotation matrix inside parentheses | Preserve the negative sine in the upper-right cell and the positive sine below the diagonal. Native trigonometric symbols alone cannot encode row boundaries. |
| LIN10 | Two-by-two determinant equated to its expansion | A determinant grid must keep the four entries and both vertical delimiters. Retaining only the expansion removes the stated identity. |
| LIN11 | Two-by-three augmented array with `columnlines="none solid"` | Preserve the partition before the constants as well as both rows and square brackets. |
| LIN16 | Single normal Σ between U and the adjoint V | Test the uppercase Greek letter symbol. A summation operator would introduce bounds and different semantics. Preserve the superscript star. |
| LIN17 | Upright tr with U+2061 followed by a parenthesized matrix | Look for a trace operator and preserve the full summation on the right. Two italic variables are ambiguous. |
| LIN19 | Three applied names, rank, dim and ker | Test the three independently. Even if dim and ker are available, rank must retain its role too. |
| LIN20 | Three entries in one vertical column with square brackets | Keep all three indexed components vertical. A horizontal sequence changes the vector orientation. |

### Physics

| ID | Source evidence | Required native behavior or failure risk |
| --- | --- | --- |
| PHY02 | Upright enc below Q, bold E and A, and a closed integral | A Roman subscript run must survive alongside the distinct bold vectors. Keep the closed contour and lower boundary. |
| PHY03 | Empty-base subscript and superscript groups preceding upright C and N | Test left-hand mass and atomic numbers on both species. Right-hand charges are different. Keep the electron charge and the bar on the electron antineutrino. |

### General chemistry

| ID | Source evidence | Required native behavior or failure risk |
| --- | --- | --- |
| GEN01 | H and O are upright. mhchem indexes use zero-width phantom bases. | Preserve both leading coefficients and all three subscripts. The phantom X must never print. |
| GEN02 | Water, hydronium and hydroxide with equilibrium harpoons | Keep the reversible arrow, both charges and the subscript three. Separate ionic plus signs from addition. |
| GEN03 | Upright Fe in a single base with 3+ above | Preserve the lowercase e and the whole charge in one superscript. An italic product F times e is ambiguous. |
| GEN04 | SO followed by consecutive phantom scripts 4 and 2− | Keep the sulfate index and ion charge in independent lower and upper slots at the same right edge. |
| GEN05 | Upright Ag and Cl, opposite charges, an arrow and a solid-state label | Preserve both two-letter symbols, the charge signs and the small space before upright (s). State labels need an explicit spacing test. |
| GEN06 | H⁺, OH⁻ and water | Retain the charge on each reactant separately from the intervening addition operator. The product has a subscript, not a coefficient. |
| GEN07 | Empty-base indices 6 and 13 before C | Preserve carbon-13 with both indices to the left. A bare carbon symbol and trailing indices cannot represent the isotope correctly. |
| GEN11 | Upright pH and H inside an activity subscript | Preserve capitalization and the charge within the subscript. The base-ten logarithm already has a separate application marker. |
| GEN12 | Upright sp below K and two bracketed charged species | Check subscript typography separately from the two ion names and signs. Keep both concentration brackets. |
| GEN13 | Ne followed by a specially spaced colon, then three orbitals | Preserve the element label, separator and occupancies 2, 2, 6. The colon uses an empty operator with 0.17em right spacing, U+2063 and extra 0.1111em and 0.3333em spaces. |
| GEN15 | Two different Fe ion charges and a free electron | Preserve Fe case, the change from 2+ to 3+ and the separate electron minus sign. |
| GEN17 | A Ca symbol and subscript 2 after the closing parenthesis | The index applies to the hydroxide group. Attaching it to H alone changes the molecular formula. |
| GEN18 | Copper sulfate, centered dot and five waters | Keep the dot between components, the hydrate coefficient on the baseline and the sulfate and water indices below it. |
| GEN20 | A nonempty padded catalase label above the arrow | The label requires an editable over-arrow slot in addition to upright atoms. An unlabelled arrow would lose the catalyst. |

### Organic chemistry

| ID | Source evidence | Required native behavior or failure risk |
| --- | --- | --- |
| ORG01 | C and H each have an explicit subscript 6 | Keep both atom names upright and each six on its own base. |
| ORG02 | Condensed ethanol with two indexed CH groups and terminal OH | Preserve the 3 and 2 attachments and the terminal group. Reducing it to an empirical formula loses structure. |
| ORG03 | H₂C=CH₂ | Retain the double bond and the two opposite terminal indices. An ordinary equation between italic variables is ambiguous. |
| ORG04 | HC≡CH | Preserve the triple bond and terminal hydrogen atoms. An equals sign loses bond order. |
| ORG05 | A parenthesized methyl group, external 3 and terminal CH | The outer index multiplies the complete methyl group. Preserve it independently of the inner hydrogen index. |
| ORG06 | C₆H₅OH | Preserve the separate ring indices 6 and 5 and the terminal hydroxyl group. |
| ORG07 | Methyl index and charge above terminal COO | Keep the negative charge after the carboxyl group rather than displaying a subtraction operator. |
| ORG08 | Roman R, C, O and a second R with a prime | Retain the prime, both bond marks and the double-bonded oxygen branch in parentheses. |
| ORG09 | Upright C and H with variable index n and compound index 2n+2 | Apply typography locally. The index variable must remain distinct from the element symbols. |
| ORG10 | Upright DBE identifier followed by a fraction | Keep DBE as the label. Preserve the independently styled variables in the numerator. |
| ORG11 | Upright S, lower N and baseline 2 | Attach N below S. The mechanism number remains at the baseline. |
| ORG12 | Upright RX and Nu inside brackets, negative superscript on Nu | Preserve case and the ionic charge alongside variable rate and rate constant. |
| ORG13 | Acetic acid, water, acetate and hydronium around reversible harpoons | Retain the equilibrium direction, molecular order and both charges without interchanging addition and ionic signs. |
| ORG14 | Methylammonium with adjacent subscript and superscript near the terminal H | Preserve the two methyl/ammonium counts and the independent positive charge. |
| ORG15 | Four condensed species and a reversible arrow | Check every group boundary, particularly the ester sequence COOC₂H₅. Adjacent indices must stay attached after an edit. |
| ORG16 | Upright ee plus two indexed populations, absolute value and percent | Preserve the two-letter label separately from R and S variable indices. Keep both bars and the percentage factor. |
| ORG17 | Upright ref below a Greek frequency symbol | Preserve the reference label below ν and the separate denominator ν₀. Keep the factor of ten to the sixth. |
| ORG18 | Two indexed methylene units inside scalable square brackets | Retain the repeat index outside the bracket pair, the two inner indices and connecting bonds. |
| ORG19 | Upright Ni in a padded over-arrow label | Check catalyst position and case separately from the hydrocarbon subscripts. Ordinary text next to the arrow changes attachment. |
| ORG20 | One mixed-text token containing (R)-2-butanol | Preserve the complete name, stereochemical descriptor and hyphens as a text run inside the native equation. |
| ORG21 | Normal ℓ in the denominator, D and 20 attached to the closing bracket | Try the exact U+2113 character. Keep both indices on the bracket and the path length distinct from one or lowercase l. |

### Physical chemistry

| ID | Source evidence | Required native behavior or failure risk |
| --- | --- | --- |
| PCH02 | A nested over-and-under tree under an identifier for the equilibrium arrow | Keep forward and reverse rate constants attached to opposite sides of the harpoons. A plain arrow or adjacent labels lose directional information. |
| PCH05 | Upright B below k and uppercase Ω after the natural logarithm | A dedicated Omega symbol only solves the final token. The Boltzmann subscript still requires an upright B. |
| PCH14 | Upright rms below v and a square root containing a fraction | Keep the three-letter descriptor as a unit while preserving the nested radical and fraction. |
| PCH17 | Upright A in concentration brackets inside a derivative | Preserve the species name alongside the italic stoichiometric factor and time variable. |
| PCH18 | Normal ℓ in the Beer–Lambert product | Probe exact U+2113 and check that the adjacent epsilon variant and concentration survive as separate operands. |

### Statistics

| ID | Source evidence | Required native behavior or failure risk |
| --- | --- | --- |
| STA07 | Upright Var with U+2061 | Preserve the variance operator, the two blackboard expectation symbols and their distinct powers. |
| STA08 | Upright Cov with U+2061 and two arguments | The applied name needs native operator behavior. Preserve the two means, paired differences and expectation bracket. |
| STA09 | Upright SE followed by an accented variable | Retain the standard-error label and bar above X. A superscript dash changes the accent. |
| STA13 | An identifier wraps a lower limit under the complete arg max operator | Test a combined operator with a centered lower slot. Separate arg and max commands may place θ only under max. |
| STA14 | Parenthesized fraction with zero line thickness | Probe the native two-slot binomial. Only recognize this exact unruled, round-fenced shape. A fraction bar would turn a choice count into division. |
| STA17 | A mixed-text run containing “for odd” before the final variable | Preserve the condition, word boundaries, tilde and grouped index. Omitting the text incorrectly generalizes the identity. |
| STA21 | Two uppercase Φ symbols applied to opposite arguments | Test native uppercase Phi on both sides. Lowercase phi, its variant and a Latin substitute are distinct. |

## Extra chemistry controls

Twenty local probes separated typography, layout and chemistry parsing at the baseline. These are diagnostic inputs outside the 168-case denominator. A local pass below means only that the structural encoder returned a candidate.

| TeX inputs | Observation |
| --- | --- |
| `\ce{H2O(l)}`, `\ce{CO2(g)}`, `\ce{Na+(aq)}`, `\ce{AgCl(s)}` | All four state suffixes needed upright letters and a positive 0.1111em space before the parenthesis. |
| `\ce{Fe^3+}`, `\ce{[Fe(CN)6]^3-}` | Upright tokens failed first. The remaining ion and nested group script structures passed isolation. |
| `\mathrm{Fe}^{\mathrm{III}}`, `\mathrm{Fe}(\mathrm{III})` | Both oxidation-state presentations required Roman text. A charge notation cannot silently replace the oxidation state. |
| `\ce{^{14}_{6}C}` | mhchem used padded phantom scripts with zero depth and negative displacement, unlike the ordinary empty-base TeX prescripts in GEN07. |
| `9.81\,\mathrm{m}\,\mathrm{s}^{-2}`, `\mathrm{mol}\,\mathrm{L}^{-1}` | Unit labels failed the upright guard. The powers alone were encodable in isolation. |
| `1s^2\,2s^2\,2p^6`, `E^\circ-\frac{RT}{nF}\ln Q` | Both passed locally, separating orbital and electrochemical notation from the label and colon issue in GEN13. |
| `\ce{H2O}`, `\text{H}_2\text{O}`, `\mathrm{H}_2\mathrm{O}`, `\operatorname{H}_2\operatorname{O}` | Each required unsupported upright or mixed typography. The operator form also introduced application markers. |
| `H_2O`, `\mathsf{H}_2\mathsf{O}` | Both encoded their own explicit alphabets. Neither establishes fidelity for the Roman water formula. |
| `\ce{A ->[heat] B}` | Isolating the letters exposed a second blocker in the nonempty over-arrow label. |
