import { describe, it, expect } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
import { equationWidthEm, toOmml } from "../src/render/math";
import { renderDocx } from "../src/render";
import { defaultFormat } from "../src/presets";
import { office, wp } from "../src/render/xml";
import { strFromU8, unzipSync } from "fflate";

const format = defaultFormat();
const style = format.styles.displayMath;
const equation = (tex: string) => ({
  type: "math" as const,
  tex,
  display: true,
});
const convert = (tex: string) => toOmml(equation(tex), style);
function xml(body: string) {
  const doc = new DOMParser().parseFromString(
    '<root xmlns:m="' +
      office +
      '/math" xmlns:w="' +
      wp +
      '">' +
      body +
      "</root>",
    "application/xml",
  );
  expect(doc.querySelector("parsererror")).toBeNull();
  return doc.documentElement;
}
function native(markup: string, warn?: (s: string) => void) {
  return toOmml(
    { ...equation(""), mathml: "<math>" + markup + "</math>" },
    style,
    warn,
  );
}
function count(root: Element, name: string) {
  return root.getElementsByTagName("m:" + name).length;
}

describe("Word layout and loss reporting", () => {
  it("resolves the nearest inherited variant and explicit overrides", () => {
    const root = xml(
      native(
        '<mstyle mathvariant="bold-italic"><mrow><mi>a</mi><mi mathvariant="normal">b</mi></mrow><mstyle mathvariant="double-struck"><mi>R</mi></mstyle></mstyle>',
      ),
    );
    expect(
      Array.from(root.getElementsByTagName("m:sty"), (e) =>
        e.getAttribute("m:val"),
      ),
    ).toEqual(["bi", "p", "p"]);
    expect(root.getElementsByTagName("m:scr")[0].getAttribute("m:val")).toBe(
      "double-struck",
    );
  });
  it("distinguishes stacked, unruled and bevelled fractions", () => {
    const fraction = (props: string) =>
      native("<mfrac " + props + "><mi>a</mi><mi>b</mi></mfrac>");
    expect(fraction("")).toContain("<m:f><m:num>");
    expect(fraction('linethickness="0.0pt"')).toContain(
      '<m:type m:val="noBar"/>',
    );
    expect(fraction('bevelled="true"')).toContain('<m:type m:val="skw"/>');
    expect(() => fraction('linethickness="0" bevelled="true"')).toThrow();
  });
  it("preserves negative-space neighbors and reports layout normalization", () => {
    const notices: string[] = [];
    const markup =
      '<mi>x</mi><mspace width="2em"/><mi>y</mi><mspace width="6pt"/><mi>z</mi><mspace width="-0.2em"/><mi>w</mi>';
    expect(xml(native(markup, (m) => notices.push(m))).textContent).toBe(
      "x\u2003\u2003y\u2002zw",
    );
    expect(notices).toHaveLength(1);
  });
  it("distinguishes underlines from overlines and labels from vector accents", () => {
    expect(convert("\\underline{x}")).toContain('<m:pos m:val="bot"/>');
    expect(convert("\\overline{x}")).toContain('<m:pos m:val="top"/>');
    expect(convert("\\overleftrightarrow{AB}")).toContain(
      '<m:chr m:val="\u20e1"/>',
    );
    expect(convert("x\\xleftarrow{k}y")).toMatch(
      /<m:limUpp>.*>←<.*<m:lim>.*>k</,
    );
  });
  it("falls back for directional bias lost in generic equilibrium glyphs", () => {
    expect(() => convert("\\ce{N2 + 3H2 <=>> 2NH3}")).toThrow(/equilibrium/);
    expect(() => convert("\\ce{N2 + 3H2 <<=> 2NH3}")).toThrow(/equilibrium/);
  });
  it("retains aligned relations on their own runs", () => {
    const arr = xml(convert("\\begin{aligned}x&=3\\\\y&=4\\end{aligned}"));
    const anchors = Array.from(arr.getElementsByTagName("m:aln"));
    expect(
      anchors.map((mark) => mark.parentElement?.parentElement?.textContent),
    ).toEqual(["=", "="]);
  });
  it("wraps a long sum only at outer operators", () => {
    const example = equation("a+b+c+d+\\frac{a+b}{u+v}+x+y+z+(p+q)+r+s+t");
    expect(equationWidthEm(example, style.size)).toBeGreaterThan(16);
    const notes: string[] = [];
    const root = xml(toOmml(example, style, (msg) => notes.push(msg), 8));
    const lines = Array.from(
      root.getElementsByTagName("m:eqArr")[0].children,
      (c) => c.textContent || "",
    );
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.slice(1).every((s) => s.startsWith("+"))).toBe(true);
    expect(lines.some((s) => s.includes("(p+q)"))).toBe(true);
    expect(lines.some((s) => s.includes("a+bu+v"))).toBe(true);
    expect(lines.join("")).toBe(xml(convert(example.tex)).textContent);
    expect(notes).toHaveLength(1);
  });
  it("rejects oversized matrices and ruled partitions rather than changing their meaning", () => {
    expect(() =>
      toOmml(
        equation("\\begin{matrix}a&b&c&d&e&f\\end{matrix}"),
        style,
        undefined,
        3,
      ),
    ).toThrow(/width/);
    expect(() => convert("\\begin{array}{cc|c}a&b&c\\end{array}")).toThrow(
      /matrix/,
    );
  });
});

// Each reference is written independently. Tokens are read in OMML order
// (limits first, radicand after degree). Delimiters, n-ary operators and
// accents are attributes, checked separately from the ordered text.
const cases = {
  Calculus: String.raw`
\frac{d}{dx}x^3=3x^2 ; ddxx3=3x2 ; f=1 sSup=2
\frac{d}{dx}\sin x=\cos x ; ddxsinx=cosx ; f=1
\frac{d}{dx}e^{ax}=ae^{ax} ; ddxeax=aeax ; f=1 sSup=2
\frac{d}{dx}\ln x=\frac1x ; ddxlnx=1x ; f=2
\frac{\partial}{\partial x}xy=y ; ∂∂xxy=y ; f=1
\frac{\partial^2u}{\partial x^2} ; ∂2u∂x2 ; f=1 sSup=2
\frac{dy}{dt}=ky ; dydt=ky ; f=1
y(t)=y_0e^{kt} ; y(t)=y0ekt ; sSub=1 sSup=1
\int_0^1 x^2\,dx=\frac13 ; 01x2dx=13 ; nary=1 chr:∫ f=1
\int_0^\pi\sin x\,dx=2 ; 0πsinxdx=2 ; nary=1 chr:∫
\int_{-\infty}^\infty e^{-x^2}\,dx=\sqrt{\pi} ; −∞∞e−x2dx=π ; nary=1 chr:∫ sSup=2 rad=1
\iint_D f(x,y)\,dA ; Df(x,y)dA ; nary=1 chr:∬
\iiint_V \rho\,dV ; VρdV ; nary=1 chr:∭
\oint_C f(z)\,dz ; Cf(z)dz ; nary=1 chr:∮
\sum_{k=1}^n k=\frac{n(n+1)}2 ; k=1nk=n(n+1)2 ; nary=1 chr:∑ f=1
\prod_{k=1}^n k=n! ; k=1nk=n! ; nary=1 chr:∏
\sum_{n=0}^{\infty}\frac{x^n}{n!}=e^x ; n=0∞xnn!=ex ; nary=1 chr:∑ f=1 sSup=2
\lim_{x\to0}\frac{\sin x}{x}=1 ; limx→0sinxx=1 ; limLow=1 f=1
\lim_{h\to0}\frac{f(x+h)-f(x)}{h} ; limh→0f(x+h)−f(x)h ; limLow=1 f=1
\lim_{x\to\infty}\frac1x=0 ; limx→∞1x=0 ; limLow=1 f=1
\sqrt{1+\sqrt{1+x}} ; 1+1+x ; rad=2
\sqrt[3]{x^2} ; 3x2 ; rad=1 sSup=1
\frac{1}{1+\frac{1}{x}} ; 11+1x ; f=2
\binom{n}{k}=\frac{n!}{k!(n-k)!} ; nk=n!k!(n−k)! ; f=2 type:noBar d=1
\left.\frac{df}{dx}\right|_{x=a} ; dfdxx=a ; d=1 endChr:| sSub=1
\begin{aligned}I&=\int_0^1 x\,dx\\&=\frac12\end{aligned} ; I=01xdx=12 ; eqArr=1 aln=2 f=1 chr:∫
\begin{cases}x^2 & x\ge0\\-x & x<0\end{cases} ; x2x≥0−xx<0 ; m=1 mr=2 begChr:{
\frac{\partial u}{\partial t}=D\nabla^2u ; ∂u∂t=D∇2u ; f=1 sSup=1
\int_a^b f'(x)\,dx=f(b)-f(a) ; abf′(x)dx=f(b)−f(a) ; nary=1 chr:∫
\overbrace{x+x+x}^{3x} ; x+x+x3x ; groupChr=1 limUpp=1
`,
  LinearAlgebra: String.raw`
\begin{pmatrix}1&2\\3&4\end{pmatrix} ; 1234 ; m=1 mr=2 begChr:( endChr:)
\begin{bmatrix}1&0\\0&1\end{bmatrix} ; 1001 ; m=1 mr=2 begChr:[ endChr:]
\begin{vmatrix}a&b\\c&d\end{vmatrix}=ad-bc ; abcd=ad−bc ; m=1 mr=2 begChr:| endChr:|
\begin{Vmatrix}1&0\\0&1\end{Vmatrix} ; 1001 ; m=1 mr=2 begChr:‖
\begin{matrix}a&b&c\\d&e&f\end{matrix} ; abcdef ; m=1 mr=2 mc=3
\begin{pmatrix}x\\y\\z\end{pmatrix} ; xyz ; m=1 mr=3 mc=1
\begin{pmatrix}1&2&3\end{pmatrix} ; 123 ; m=1 mr=1 mc=3
\begin{bmatrix}1&0&0\\0&1&0\\0&0&1\end{bmatrix} ; 100010001 ; m=1 mr=3 mc=3
\begin{pmatrix}\frac12&0\\0&\frac13\end{pmatrix} ; 120013 ; m=1 f=2
\begin{pmatrix}a_{11}&a_{12}\\a_{21}&a_{22}\end{pmatrix} ; a11a12a21a22 ; m=1 sSub=4
\begin{pmatrix}\cos t&-\sin t\\\sin t&\cos t\end{pmatrix} ; cost−sintsintcost ; m=1 mr=2
A\vec{x}=\lambda\vec{x} ; Ax=λx ; acc=2 chr:⃗
A^{-1}A=I ; A−1A=I ; sSup=1
A^TA ; ATA ; sSup=1
A^\dagger=\overline A^T ; A†=AT ; sSup=2 bar=1
\mathbb{R}^n ; Rn ; sSup=1 scr:double-struck
\mathbf{u}\cdot\mathbf{v} ; u⋅v ; sty:b
\left\|\vec{v}\right\| ; v ; acc=1 begChr:‖ endChr:‖
\left\langle u,v\right\rangle ; u,v ; d=1 begChr:⟨ endChr:⟩
\vec{u}\times\vec{v} ; u×v ; acc=2
\sum_{i=1}^n a_{ii} ; i=1naii ; nary=1 sSub=1 chr:∑
\begin{aligned}x+y&=3\\x-y&=1\end{aligned} ; x+y=3x−y=1 ; eqArr=1 aln=2
\begin{gathered}x=2\\y=1\end{gathered} ; x=2y=1 ; eqArr=1 aln=0
\begin{alignedat}{2}x&=y&y&=z\\x&=2&y&=2\end{alignedat} ; x=yy=zx=2y=2 ; eqArr=1 aln=4
\overrightarrow{AB}=\vec{b}-\vec{a} ; AB=b−a ; acc=3
`,
  Physics: String.raw`
\vec{F}=m\vec{a} ; F=ma ; acc=2
\vec{p}=m\vec{v} ; p=mv ; acc=2
E=mc^2 ; E=mc2 ; sSup=1
K=\frac12 mv^2 ; K=12mv2 ; f=1 sSup=1
F=G\frac{m_1m_2}{r^2} ; F=Gm1m2r2 ; f=1 sSub=2 sSup=1
\omega=\sqrt{\frac{k}{m}} ; ω=km ; rad=1 f=1
\ddot x+\omega^2 x=0 ; x+ω2x=0 ; acc=1 chr:̈ sSup=1
\dot{\vec{r}}=\vec{v} ; r=v ; acc=3 chr:̇
\hat{n}\cdot\vec{E} ; n⋅E ; acc=2 chr:̂
\tilde{\psi}(k) ; ψ(k) ; acc=1 chr:̃
\bar{v}=\frac{\Delta x}{\Delta t} ; v=ΔxΔt ; acc=1 f=1
\vec{F}=q(\vec{E}+\vec v\times\vec B) ; F=q(E+v×B) ; acc=4
\nabla\cdot\vec{B}=0 ; ∇⋅B=0 ; acc=1
\nabla\times\vec{E}=-\frac{\partial\vec B}{\partial t} ; ∇×E=−∂B∂t ; acc=2 f=1
\epsilon_0\mu_0c^2=1 ; ϵ0μ0c2=1 ; sSub=2 sSup=1
\lambda=\frac{h}{p} ; λ=hp ; f=1
E_n=\hbar\omega(n+\frac12) ; En=ℏω(n+12) ; sSub=1 f=1
i\hbar\frac{\partial\psi}{\partial t}=\hat{H}\psi ; iℏ∂ψ∂t=Hψ ; f=1 acc=1
\gamma=\frac1{\sqrt{1-v^2/c^2}} ; γ=11−v2/c2 ; rad=1 sSup=2
PV=Nk_BT ; PV=NkBT ; sSub=1
S=k_B\ln\Omega ; S=kBlnΩ ; sSub=1
\Delta U=Q-W ; ΔU=Q−W ; sty:p
P=I^2R ; P=I2R ; sSup=1
v(t)=V_0e^{-t/RC} ; v(t)=V0e−t/RC ; sSub=1 sSup=1
\mathcal{L}=T-V ; L=T−V ; scr:script
`,
  Chemistry: String.raw`
\ce{H2O} ; H2O ; sSub=1
\ce{CO2} ; CO2 ; sSub=1
\ce{C6H12O6} ; C6H12O6 ; sSub=3
\ce{Ca(OH)2} ; Ca(OH)2 ; sSub=1
\ce{NH4+} ; NH4+ ; sSubSup=1
\ce{SO4^2-} ; SO42− ; sSubSup=1
\ce{Fe^3+} ; Fe3+ ; sSup=1
\ce{Cl-} ; Cl− ; sSup=1
\ce{CuSO4 * 5H2O} ; CuSO4⋅5H2O ; sSub=2
\ce{^14C} ; 14C ; sPre=1
\ce{^{14}_{6}C} ; 614C ; sPre=1
\ce{^{12}_{6}C} ; 612C ; sPre=1
\ce{2H2 + O2 -> 2H2O} ; 2H2+O2→2H2O ; sSub=3
\ce{CH4 + 2O2 -> CO2 + 2H2O} ; CH4+2O2→CO2+2H2O ; sSub=4
\ce{C2H5OH + 3O2 -> 2CO2 + 3H2O} ; C2H5OH+3O2→2CO2+3H2O ; sSub=5
\ce{2Na(s) + Cl2(g) -> 2NaCl(s)} ; 2Na(s)+Cl2(g)→2NaCl(s) ; sSub=1
\ce{H+ + OH- -> H2O} ; H++OH−→H2O ; sSup=2 sSub=1
\ce{Ag+ + Cl- -> AgCl v} ; Ag++Cl−→AgCl↓ ; sSup=2
\ce{Zn + Cu^2+ -> Zn^2+ + Cu} ; Zn+Cu2+→Zn2++Cu ; sSup=2
\ce{N2 + 3H2 <=> 2NH3} ; N2+3H2⇌2NH3 ; sSub=3
\ce{2SO2 + O2 <=> 2SO3} ; 2SO2+O2⇌2SO3 ; sSub=3
\ce{H2O(l) <=> H+(aq) + OH-(aq)} ; H2O(l)⇌H+(aq)+OH−(aq) ; sSup=2 sSub=1
\ce{2H2O2 ->[catalase] 2H2O + O2} ; 2H2O2→catalase2H2O+O2 ; limUpp=1 sSub=4
\ce{N2 + 3H2 <=>[Fe][p] 2NH3} ; N2+3H2⇌pFe2NH3 ; limUpp=1 limLow=1
\ce{H2 + Cl2 ->[h\nu] 2HCl} ; H2+Cl2→hν2HCl ; limUpp=1
\ce{CaCO3 ->[\Delta] CaO + CO2} ; CaCO3→ΔCaO+CO2 ; limUpp=1
\ce{2H2O <- 2H2 + O2} ; 2H2O←2H2+O2 ; sSub=3
\ce{O3} ; O3 ; sSub=1
\ce{Fe^2+ -> Fe^3+ + e-} ; Fe2+→Fe3++e− ; sSup=3
\ce{2KClO3 ->[\Delta] 2KCl + 3O2} ; 2KClO3→Δ2KCl+3O2 ; limUpp=1 sSub=2
`,
};
const all = Object.values(cases).flatMap((group) =>
  group
    .trim()
    .split("\n")
    .map((s) => s.split(" ; ")),
);
for (const [domain, group] of Object.entries(cases)) {
  describe(domain, () => {
    const examples = group
      .trim()
      .split("\n")
      .map((s) => s.split(" ; "));
    it.each(examples)("%s", (tex, expected, checks) => {
      const root = xml(convert(tex));
      expect(root.textContent?.replace(/\s/g, "")).toBe(expected);
      for (const check of checks.split(" ")) {
        if (check.includes(":")) {
          const [name, value] = check.split(":");
          const props = Array.from(
            root.getElementsByTagName("m:" + name),
            (el) => el.getAttribute("m:val"),
          );
          expect(props, check).toContain(value);
        } else {
          const [name, num] = check.split("=");
          expect(count(root, name), check).toBe(Number(num));
        }
      }
    });
  });
}
it("roundtrips every reference through an actual Word package", async () => {
  expect(all.length).toBe(110);
  const output = await renderDocx(
    {
      title: "Native equation references",
      url: "",
      capturedAt: "2026-12-29T00:00:00Z",
      turns: [
        {
          id: "test",
          role: "assistant",
          warnings: [],
          blocks: all.map(([tex]) => equation(tex)),
        },
      ],
    },
    format,
  );
  const reader = new FileReader();
  const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = reject;
    reader.readAsArrayBuffer(output.value);
  });
  const bytes = new Uint8Array(buffer);
  if (process.env.SAVE_WORD_PROBE) {
    mkdirSync("artifacts", { recursive: true });
    writeFileSync("artifacts/word-corpus.docx", bytes);
  }
  const files = unzipSync(bytes);
  const doc = new DOMParser().parseFromString(
    strFromU8(files["word/document.xml"]),
    "application/xml",
  );
  const equations = Array.from(doc.getElementsByTagName("m:oMath"));
  expect(equations.length, JSON.stringify(output.warnings)).toBe(110);
  equations.forEach((node, i) =>
    expect(node.textContent?.replace(/\s/g, ""), all[i][0]).toBe(all[i][1]),
  );
});
