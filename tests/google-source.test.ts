import { readFileSync } from "node:fs";
import { describe as suite, it, expect } from "vitest";
import { describe, sourcePlan } from "../src/google/source";
import { defaultFormat } from "../src/presets";
import { extractDocument } from "../src/extract";
import type { Block, ExportDocument } from "../src/model";

const doc = (blocks: Block[]): ExportDocument => ({
  title: "Sample 🚲",
  turns: [{ id: "1", role: "assistant", warnings: [], blocks }],
  url: "",
  capturedAt: "",
});
const styles = defaultFormat().styles;
suite("Google Docs source mapping", () => {
  it("maintains UTF-16 style ranges even after emoji, protected characters, mixed math and paragraph boundaries", () => {
    const input = doc([
      {
        type: "heading",
        level: 3,
        children: [{ type: "text", text: "Ion \ue400" }],
      },
      {
        type: "paragraph",
        children: [
          { type: "text", text: "👁 " },
          { type: "math", tex: "f_i", display: false },
          {
            type: "text",
            text: "Paper",
            href: "https://example.org",
            citation: true,
          },
        ],
      },
    ]);
    const plan = sourcePlan(describe(input), styles);
    expect(plan.text).toBe("Sample 🚲\nIon �\n👁 \\(f_i\\)Paper");
    expect(JSON.stringify(plan.requests)).toContain("HEADING_3");
    const read = (text: string) => ({
      startIndex: plan.text.indexOf(text) + 1,
      endIndex: plan.text.indexOf(text) + text.length + 1,
    });
    expect(plan.requests).toContainEqual({
      updateTextStyle: expect.objectContaining({
        range: read("Paper"),
        textStyle: expect.objectContaining({
          link: { url: "https://example.org" },
          fontSize: { unit: "PT", magnitude: styles.citation.size },
        }),
      }),
    });
    expect(plan.requests).toContainEqual({
      updateTextStyle: expect.objectContaining({
        range: read("\\(f_i\\)"),
        textStyle: expect.objectContaining({
          weightedFontFamily: {
            fontFamily: styles.inlineMath.font,
            weight: 400,
          },
        }),
      }),
    });
    expect(plan.warnings.join()).toMatch(/private-use/);
  });
  it("retains math from all science fixture turns and describes downgraded visuals and tables", () => {
    const fixture = readFileSync("tests/fixtures/science.html", "utf8");
    const input = extractDocument(
      new DOMParser().parseFromString(fixture, "text/html"),
    );
    const details = describe(input);
    const plan = sourcePlan(details, styles);
    expect(details.sources).toHaveLength(9);
    expect(details.sources.join()).toContain("\\ce{2H2 + O2 -> 2H2O}");
    expect(details.sources).toContain("\\(V_0\\)");
    expect(details.media).toBe(1);
    for (const source of details.sources) expect(plan.text).toContain(source);
    expect(plan.text).toContain("2. Set initial conditions");
    expect(plan.text).toContain("• Check units");
    expect(plan.text).toContain("def flux(D, grad):");
    expect(plan.warnings.join()).toMatch(/media/);
    expect(plan.warnings.join()).toMatch(/tables/);
    expect(JSON.stringify(plan.requests)).not.toContain("<svg");
  });
  it("retains MathML-only source and refuses equations without source", () => {
    const mathml = "<math><mi>q</mi></math>";
    expect(
      describe(doc([{ type: "math", display: true, tex: "", mathml }])).sources,
    ).toEqual([mathml]);
    expect(() =>
      describe(doc([{ type: "math", display: true, tex: "" }])),
    ).toThrow(/missing/);
    expect(() =>
      describe(doc([{ type: "math", display: true, tex: "x\ue004" }])),
    ).toThrow(/unsupported/);
  });
});
