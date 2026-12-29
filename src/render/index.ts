import { strToU8, zipSync } from "fflate";
import type {
  Block,
  Category,
  ExportDocument,
  Format,
  Inline,
  Report,
} from "../model";
import { docsEquation } from "../docs-clipboard";
import { mathTree, toOmml, equationWidthEm } from "./math";
import { diagram } from "../diagram";
import { equationPng } from "../copy";
import { useTypesetSource } from "../extract/math";
import { sanitizeSvg } from "../extract/markup";
import { picture } from "./media";
import { table } from "./table";
import {
  contentTypes,
  dimensions,
  listDefinition,
  numbering,
  runProps,
  settings,
  styleId,
  styles,
} from "./parts";
import {
  drawing,
  escapeXml as x,
  office,
  relation,
  relationships,
  wp,
} from "./xml";

const mime =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
type Context = {
  category: Category;
  width: number;
  level: number;
  header?: boolean;
  keepNext?: boolean;
  listId?: number;
};

function text(value: string) {
  return value
    .split(/(\r\n|\r|\n|\t)/)
    .map((part) =>
      part === "\t"
        ? "<w:tab/>"
        : /^[\r\n]/.test(part)
          ? "<w:br/>"
          : part
            ? `<w:t xml:space="preserve">${x(part)}</w:t>`
            : "",
    )
    .join("");
}

function paragraph(ctx: Context, body: string, rule = false) {
  const { level, category, listId } = ctx;
  const numbering = listId
    ? `<w:numPr><w:ilvl w:val="${Math.min(level - 1, 8)}"/><w:numId w:val="${listId}"/></w:numPr>`
    : "";
  const edge = rule ? "bottom" : category === "quote" ? "left" : null;
  const border = edge
    ? `<w:pBdr><w:${edge} w:val="single" w:color="${category === "title" ? "B8C8D4" : "94B2B6"}" w:sz="${category === "title" ? 6 : 10}" w:space="5"/></w:pBdr>`
    : "";
  const shade =
    category === "code" ? '<w:shd w:val="clear" w:fill="F0F4F7"/>' : "";
  const indent =
    !listId && (level || category === "quote")
      ? `<w:ind w:left="${Math.min(9, level) * 360 + (category === "quote" ? 240 : 0)}"/>`
      : "";
  return `<w:p><w:pPr><w:pStyle w:val="${styleId(category)}"/>${ctx.keepNext ? "<w:keepNext/>" : ""}${numbering}${border}${shade}${indent}</w:pPr>${body}</w:p>`;
}

export async function renderDocx(
  doc: ExportDocument,
  format: Format,
  destination: "word" | "docs" = "word",
): Promise<
  Report<Blob> & {
    equationImages: number;
    sourceEquations?: number[];
    imageEquations?: number[];
  }
> {
  const imageNumbers: number[] = [];
  const sourceNumbers: number[] = [];
  const files: Record<string, Uint8Array> = {};
  const warnings: string[] = [],
    lists: string[] = [],
    equations: string[] = [];
  const page = dimensions(format);
  const rels = ["settings", "styles", "numbering"].map((key) =>
    relation(key, key, key + ".xml"),
  );
  rels.push(relation("sources", "customXml", "../customXml/item1.xml"));
  let graphics = 0;
  const diagrams: string[] = [];
  const embed = (ext: string, bytes: Uint8Array) => {
    const id = "media" + rels.length,
      name = "media/" + id + "." + ext;
    files["word/" + name] = bytes;
    rels.push(relation(id, "image", name));
    return id;
  };
  const run = (category: Category, value: string) =>
    "<w:r>" + runProps(format.styles[category]) + text(value) + "</w:r>";
  async function inline(item: Inline, ctx: Context, standalone = false) {
    if (item.type === "break") return "<w:r><w:br/></w:r>";
    if (item.type === "media") {
      if (item.kind === "svg") {
        const svg = sanitizeSvg(item.data);
        if (svg)
          diagrams.push(`<diagram index="${graphics + 1}">${x(svg)}</diagram>`);
      }
      try {
        return await picture(
          diagram(item, format.diagramMode ?? "print"),
          ++graphics,
          ctx.width,
          page.height * 0.93,
          embed,
        );
      } catch {
        warnings.push(
          "An illustration could not be embedded in Word. Its description is shown instead.",
        );
        return run("caption", "[" + (item.alt || "Missing image") + "]");
      }
    }
    if (item.type === "math") {
      const n = equations.length + 1;
      equations.push(
        `<equation index="${n}" display="${item.display}"><tex>${x(item.tex)}</tex><mathml>${x(item.mathml || "")}</mathml></equation>`,
      );
      const category = item.display ? "displayMath" : "inlineMath";
      const style = { ...format.styles[category], weight: 400 };
      const available = ctx.width * 0.75;
      const minSize = Math.min(style.size, format.minEquationSize ?? 9);
      const notice = (reason: string) =>
        warnings.push("Equation " + n + ": " + reason);
      try {
        if (destination === "docs") {
          // Drive imports OMML independently. Use native clipboard support as a
          // conservative screen, never as proof of import fidelity.
          const root = mathTree(item);
          docsEquation(new XMLSerializer().serializeToString(root));
          if (
            root.querySelector(
              'mtable,mmultiscripts,munderover mo[stretchy="true"],[mathvariant]:not([mathvariant="italic"])',
            )
          )
            throw Error("Google import may change notation");
        }
        const width = equationWidthEm(item, style.size);
        if (width * style.size > available) {
          style.size = Math.max(
            minSize,
            Math.floor((2 * available) / width) / 2,
          );
          notice("Wide expression. Check layout at " + style.size + " pt.");
        }
        const equation = toOmml(
          item,
          style,
          (reason, changesNotation) => {
            if (changesNotation) throw Error(reason);
            notice(reason);
          },
          available / style.size,
        );
        if (!standalone || !item.display) return equation;
        const { align } = format.styles.displayMath;
        return `<m:oMathPara><m:oMathParaPr><m:jc m:val="${align === "justify" ? "centerGroup" : align}"/></m:oMathParaPr>${equation}</m:oMathPara>`;
      } catch {
        const compatible = useTypesetSource(item);
        if (
          format.equationFallback !== "source" &&
          typeof createImageBitmap === "function"
        ) {
          try {
            const png = await equationPng(item);
            const image = await createImageBitmap(png);
            const width = (image.width * style.size) / 31.5,
              height = (image.height * style.size) / 31.5;
            image.close();
            // Fit just the drawing. Preserve the configured legibility floor.
            const fit = Math.min(
              1,
              ctx.width / width,
              (page.height * 0.93) / height,
            );
            if (style.size * fit < minSize - 0.01)
              throw Error("Fallback would be unreadable");
            const data = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result));
              reader.onerror = () => reject(reader.error);
              reader.readAsDataURL(png);
            });
            const drawing = await picture(
              {
                type: "media",
                kind: "image",
                data,
                width: width * fit,
                height: height * fit,
                alt: compatible ? item.tex : "Equation " + n,
              },
              ++graphics,
              ctx.width,
              page.height,
              embed,
            );
            notice(
              "Embedded as a high-resolution image. The original source is retained.",
            );
            imageNumbers.push(n);
            return drawing;
          } catch {
            // A failed or oversized image must fall back to the complete source.
          }
        }
        sourceNumbers.push(n);
        warnings.push(
          `Equation ${n} could not be represented safely in ${destination === "docs" ? "Google Docs" : "Word"}. Its source is visible in the document.`,
        );
        return run(
          "code",
          "[Equation source: " +
            ((compatible && item.tex) ||
              item.mathml ||
              item.tex ||
              "unavailable") +
            "]",
        );
      }
    }
    const style =
      format.styles[
        item.citation ? "citation" : item.code ? "code" : ctx.category
      ];
    const valid =
      item.href &&
      /^(?:https?:\/\/|mailto:)\S+$/i.test(item.href) &&
      !Array.from(item.href).some((c) => c.charCodeAt(0) < 32);
    const props = runProps(
      item.ink && /^#[a-f0-9]{6}$/i.test(item.ink)
        ? { ...style, color: item.ink }
        : style,
      item.bold || ctx.header,
      item.italic,
      item.underline || !!valid,
      item.strike,
      item.script,
    );
    const value = "<w:r>" + props + text(item.text) + "</w:r>";
    if (item.href && valid) {
      const id = "link" + rels.length;
      rels.push(relation(id, "hyperlink", item.href, true));
      return `<w:hyperlink r:id="${id}">${value}</w:hyperlink>`;
    }
    return value;
  }

  async function blocks(items: Block[], ctx: Context): Promise<string> {
    let out = "";
    for (const [index, item] of items.entries()) {
      const here = { ...ctx, listId: index === 0 ? ctx.listId : undefined };
      if (here.listId && ["list", "table"].includes(item.type))
        out += paragraph(here, "");
      switch (item.type) {
        case "list": {
          const id = lists.length + 1;
          lists.push(
            listDefinition(
              id,
              item.ordered,
              Math.min(8, ctx.level),
              item.start ?? 1,
            ),
          );
          const nested = {
            ...here,
            listId: id,
            level: ctx.level + 1,
            width: Math.max(1, ctx.width - 24),
          };
          for (const group of item.items)
            out += group.length
              ? await blocks(group, nested)
              : paragraph(nested, "");
          break;
        }
        case "table":
          out += await table(item.rows, ctx.width, (cell, width) =>
            blocks(cell.blocks, {
              category: "table",
              level: 0,
              width,
              header: cell.header,
            }),
          );
          break;
        case "quote":
          out += await blocks(item.blocks, { ...here, category: "quote" });
          break;
        case "rule":
          out += paragraph(here, "", true);
          break;
        case "code":
          out += paragraph(
            { ...here, category: "code" },
            run("code", item.text),
          );
          break;
        case "math":
        case "media":
          out += paragraph(
            {
              ...here,
              keepNext:
                item.type === "media" && items[index + 1]?.type === "caption",
              category:
                item.type === "media"
                  ? "caption"
                  : item.display
                    ? "displayMath"
                    : here.category,
            },
            await inline(item, here, true),
          );
          break;
        default: {
          if (item.type === "heading") here.category = `h${item.level}`;
          if (item.type === "caption") here.category = "caption";
          let body = "";
          for (const child of item.children) body += await inline(child, here);
          out += paragraph(
            {
              ...here,
              keepNext:
                item.type === "caption" && items[index + 1]?.type === "table",
            },
            body,
          );
        }
      }
    }
    return out;
  }
  let content = paragraph(
    { category: "title", width: page.width, level: 0 },
    run("title", doc.title),
    true,
  );
  for (const turn of doc.turns) {
    if (turn.pageBreak && turn.blocks.length)
      content += '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
    content += await blocks(turn.blocks, {
      category: turn.role === "user" ? "prompt" : "body",
      level: 0,
      width: page.width,
    });
  }
  if (imageNumbers.length) {
    const label =
      imageNumbers.length === 1
        ? "Equation " + imageNumbers[0] + " is"
        : "Equations " + imageNumbers.join(", ") + " are";
    content += paragraph(
      { category: "caption", width: page.width, level: 0 },
      run(
        "caption",
        label +
          " embedded as " +
          (imageNumbers.length === 1 ? "an image" : "images") +
          " to preserve notation. Equation numbers follow document order.",
      ),
    );
  }
  const source = `<export xmlns="urn:chatgpt-exporter:sources:v1" capturedAt="${x(doc.capturedAt)}"><title>${x(doc.title)}</title><url>${x(doc.url)}</url>${doc.turns.map((t) => `<turn id="${x(t.id)}" role="${x(t.role)}"/>`).join("")}${equations.join("")}${diagrams.join("")}</export>`;
  const main = `<w:document xmlns:w="${wp}" xmlns:m="${office}/math" xmlns:r="${office}/relationships" xmlns:wp="${drawing}/wordprocessingDrawing" xmlns:a="${drawing}/main" xmlns:pic="${drawing}/picture"><w:body>${content}${page.xml}</w:body></w:document>`;
  const xml: Record<string, string> = {
    "[Content_Types].xml": contentTypes,
    "_rels/.rels": relationships([
      relation("main", "officeDocument", "word/document.xml"),
    ]),
    "word/document.xml": main,
    "word/_rels/document.xml.rels": relationships(rels),
    "word/styles.xml": styles(format),
    "word/numbering.xml": numbering(lists),
    "word/settings.xml": settings(format),
    "customXml/item1.xml": source,
    "customXml/_rels/item1.xml.rels": relationships([
      relation("properties", "customXmlProps", "itemProps1.xml"),
    ]),
    "customXml/itemProps1.xml": `<ds:datastoreItem ds:itemID="{${crypto.randomUUID().toUpperCase()}}" xmlns:ds="${office}/customXml"><ds:schemaRefs><ds:schemaRef ds:uri="urn:chatgpt-exporter:sources:v1"/></ds:schemaRefs></ds:datastoreItem>`,
  };
  for (const [name, value] of Object.entries(xml))
    files[name] = strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + value,
    );
  const bytes = zipSync(files, { level: 6 });
  return {
    equationImages: imageNumbers.length,
    imageEquations: imageNumbers,
    sourceEquations: sourceNumbers,
    value: new Blob([new Uint8Array(bytes)], { type: mime }),
    warnings: [...new Set(warnings)],
  };
}
