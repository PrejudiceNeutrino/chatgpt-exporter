export type MathNode = {
  type: "math";
  tex: string;
  mathml?: string;
  display: boolean;
};
export type Media = {
  type: "media";
  kind: "svg" | "image";
  data: string;
  alt: string;
  width?: number;
  height?: number;
  background?: string;
};
export type Inline =
  | {
      type: "text";
      text: string;
      bold?: boolean;
      italic?: boolean;
      strike?: boolean;
      underline?: boolean;
      code?: boolean;
      pdfImage?: string;
      ink?: string;
      href?: string;
      citation?: boolean;
      script?: "sub" | "sup";
    }
  | MathNode
  | Media
  | { type: "break" };
export type Cell = {
  blocks: Block[];
  header: boolean;
  rowSpan?: number;
  colSpan?: number;
};
export type Block = { pdfCard?: import("./extract/card").PrintCard } & (
  | { type: "paragraph" | "caption"; children: Inline[] }
  | { type: "heading"; level: 1 | 2 | 3 | 4 | 5 | 6; children: Inline[] }
  | { type: "quote"; blocks: Block[] }
  | { type: "list"; ordered: boolean; start?: number; items: Block[][] }
  | { type: "table"; rows: Cell[][] }
  | { type: "code"; text: string; language?: string }
  | { type: "rule" }
  | MathNode
  | Media
);
export interface Turn {
  id: string;
  pageBreak?: boolean;
  pdfImages?: string[];
  role: "assistant" | "user";
  blocks: Block[];
  warnings: string[];
}
export interface ExportDocument {
  title: string;
  url: string;
  capturedAt: string;
  turns: Turn[];
}
export const categories = [
  "title",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "body",
  "inlineMath",
  "displayMath",
  "table",
  "caption",
  "quote",
  "code",
  "prompt",
  "citation",
] as const;
export type Category = (typeof categories)[number];
export interface Typography {
  font: string;
  size: number;
  weight: number;
  color: string;
  align: "left" | "center" | "right" | "justify";
  line: number;
  before: number;
  after: number;
}
export type Styles = Record<Category, Typography>;
export interface Format {
  diagramMode?: "original" | "print" | "grayscale";
  minEquationSize?: number;
  equationFallback?: "image" | "source";
  styles: Styles;
  page: { size: "A4" | "Letter" | "Legal"; landscape: boolean; margin: number };
  webLayout: boolean;
}
export type Report<T> = { value: T; warnings: string[] };
export interface GoogleOptions {
  folderId?: string;
  mode: "source" | "convert";
  pageless: boolean;
}
export type Progress = (message: string) => void;
