import { it, expect } from "vitest";
import { defaults, selectTurns, validateFormat } from "../src/presets";
import type { ExportDocument } from "../src/model";
it("round trips all presets and rejects unsafe config", () => {
  for (const format of defaults().formats) {
    expect(validateFormat(JSON.parse(JSON.stringify(format)))).toEqual(format);
    for (const patch of [
      { size: NaN },
      { color: "red" },
      { line: 0 },
      { font: "url(https://example.org)" },
      { before: 900 },
    ]) {
      const data = structuredClone(format);
      Object.assign(data.styles.h4, patch);
      expect(() => validateFormat(data)).toThrow();
    }
  }
});
it("pairs only relevant prompts and preserves chronology", () => {
  const doc: ExportDocument = {
    title: "",
    url: "",
    capturedAt: "",
    turns: ["q1", "a1", "q2", "a2", "a3"].map((id) => ({
      id,
      role: id.startsWith("q") ? "user" : "assistant",
      blocks: [],
      warnings: [],
    })),
  };
  expect(selectTurns(doc, ["a3", "a2"], true).map((t) => t.id)).toEqual([
    "q2",
    "a2",
    "a3",
  ]);
  expect(selectTurns(doc, ["a1"], false)).toEqual([doc.turns[1]]);
});
