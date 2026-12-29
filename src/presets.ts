import {
  categories,
  type Format,
  type Styles,
  type Typography,
  type GoogleOptions,
  type ExportDocument,
  type Turn,
} from "./model";
export function paperSize(page: Format["page"]) {
  const [width, height] = {
    A4: [210, 297],
    Letter: [215.9, 279.4],
    Legal: [215.9, 355.6],
  }[page.size];
  return page.landscape ? { width: height, height: width } : { width, height };
}

export const names = [
  "Standard",
  "Math-focused",
  "Traditional",
  "Compact",
  "Large print",
] as const;
export function presetLabel(format: Format, index: number) {
  const { font, size } = format.styles.body;
  return `${names[index]} — ${font}, ${size} pt`;
}
export const fonts = [
  "Arial",
  "Calibri",
  "Cambria",
  "Cambria Math",
  "Consolas",
  "Courier New",
  "Georgia",
  "Segoe UI",
  "Times New Roman",
  "Verdana",
];
export const labels = [
  "Document title",
  "Heading 1",
  "Heading 2",
  "Heading 3",
  "Heading 4",
  "Heading 5",
  "Heading 6",
  "Body text",
  "Inline equations",
  "Display equations",
  "Tables",
  "Captions",
  "Quotations",
  "Code blocks",
  "User prompts",
  "Citations",
];
export function defaultFormat(index = 0): Format {
  const compact = index === 3,
    academic = index === 2,
    visual = index === 4,
    math = index === 1;
  const size = compact ? 9 : academic || visual ? 12 : 11;
  const base: Typography = {
    font: academic
      ? "Times New Roman"
      : math
        ? "Cambria"
        : visual
          ? "Segoe UI"
          : "Calibri",
    size,
    weight: 400,
    color: "#202b38",
    align: "left",
    line: compact ? 1.15 : academic ? 1.6 : 1.35,
    before: 0,
    after: compact ? 3 : 7,
  };
  const styles = Object.fromEntries(
    categories.map((key) => [key, { ...base }]),
  ) as Styles;
  const accent = academic ? "#182134" : visual ? "#8b4121" : "#116864";
  const change = (key: keyof Styles, attrs: Partial<Typography>) =>
    Object.assign(styles[key], attrs);
  change("title", {
    size: size + (visual ? 19 : 12),
    weight: 700,
    after: 12,
    color: "#162e44",
    line: 1.16,
    align: academic ? "center" : "left",
  });
  for (const [i, key] of (
    ["h1", "h2", "h3", "h4", "h5", "h6"] as const
  ).entries())
    change(key, {
      size: size + [8, 5, 3, 2, 1, 0][i],
      weight: 700,
      color: i % 2 ? accent : "#162e44",
      before: compact ? 5 : 10,
      after: 4,
      line: 1.2,
    });
  change("inlineMath", { font: "Cambria Math" });
  change("displayMath", {
    size: size + (math ? 4 : 1),
    font: "Cambria Math",
    align: "center",
    before: math ? 11 : 4,
    after: math ? 13 : 8,
  });
  change("table", { size: size - 1, after: 1 });
  change("code", { font: "Consolas", size: size - 1, color: "#163963" });
  change("quote", { color: "#4c5668" });
  change("caption", { size: size - 1, color: "#475869", align: "center" });
  change("citation", { size: size - 1, color: "#215795" });
  change("prompt", { color: accent, weight: 700, before: 8 });
  return {
    styles,
    page: { size: "A4", landscape: false, margin: compact ? 12 : 19 },
    webLayout: false,
    minEquationSize: 9,
    diagramMode: "print",
    equationFallback: "image",
  };
}
export const destinations = ["Google Docs", "Word", "PDF"] as const;
export type Destination = (typeof destinations)[number];
export interface Preferences {
  formats: Format[];
  preset: number;
  destinationPresets?: Partial<Record<Destination, number>>;
  omitSingle: boolean;
  omitAll: boolean;
  copy: "latex" | "image" | "off";
  visible: Destination[];
  google: GoogleOptions;
}
export function defaults(): Preferences {
  return {
    formats: names.map((_, i) => defaultFormat(i)),
    preset: 0,
    omitSingle: true,
    omitAll: false,
    copy: "latex",
    visible: [...destinations],
    google: { mode: "convert", pageless: true },
  };
}
function within(n: unknown, min: number, max: number) {
  return typeof n === "number" && Number.isFinite(n) && n >= min && n <= max;
}
export function validateFormat(data: unknown): Format {
  const error = new Error(
    "Invalid preset. Import a formatting file created by ChatGPT Exporter.",
  );
  const f = data as Format;
  if (
    !f?.styles ||
    !["A4", "Letter", "Legal"].includes(f.page?.size) ||
    !within(f.page.margin, 5, 40) ||
    typeof f.page.landscape !== "boolean" ||
    typeof f.webLayout !== "boolean"
  )
    throw error;
  const out = defaultFormat();
  if (f.diagramMode !== undefined) {
    if (!["original", "print", "grayscale"].includes(f.diagramMode))
      throw error;
    out.diagramMode = f.diagramMode;
  }
  if (f.minEquationSize !== undefined) {
    if (!within(f.minEquationSize, 6, 24)) throw error;
    out.minEquationSize = f.minEquationSize;
  }
  if (f.equationFallback !== undefined) {
    if (!["image", "source"].includes(f.equationFallback)) throw error;
    out.equationFallback = f.equationFallback;
  }
  for (const key of categories) {
    const t = f.styles[key];
    if (
      !t ||
      !fonts.includes(t.font) ||
      !within(t.size, 6, 72) ||
      ![400, 700].includes(t.weight) ||
      typeof t.color !== "string" ||
      !/^#[a-f0-9]{6}$/i.test(t.color) ||
      !["left", "center", "right", "justify"].includes(t.align) ||
      !within(t.line, 1, 3) ||
      !within(t.before, 0, 80) ||
      !within(t.after, 0, 80)
    )
      throw error;
    const { font, size, weight, color, align, line, before, after } = t;
    out.styles[key] = { font, size, weight, color, align, line, before, after };
  }
  const { size, margin, landscape } = f.page;
  return { ...out, page: { size, margin, landscape }, webLayout: f.webLayout };
}
export interface Snapshot {
  doc: ExportDocument;
  expandKey?: string;
  printKey?: string;
  sourceTab?: number;
  focus?: string;
  picker?: boolean;
  selection?: Turn;
  destination: Destination;
}
export function responsePairs(doc: ExportDocument) {
  const pairs: { response: Turn; prompts: Turn[] }[] = [];
  let prompts: Turn[] = [];
  for (const turn of doc.turns) {
    if (turn.role === "user") prompts.push(turn);
    else {
      pairs.push({ response: turn, prompts });
      prompts = [];
    }
  }
  return pairs;
}
export function selectTurns(
  doc: ExportDocument,
  ids: string[],
  includePrompts: boolean,
  breaks: string[] = [],
) {
  const chosen = new Set(ids);
  return responsePairs(doc)
    .filter(({ response }) => chosen.has(response.id))
    .flatMap(({ response, prompts }, i) => {
      const pair = includePrompts ? [...prompts, response] : [response];
      if (i > 0 && breaks.includes(response.id))
        pair[0] = { ...pair[0], pageBreak: true };
      return pair;
    });
}
