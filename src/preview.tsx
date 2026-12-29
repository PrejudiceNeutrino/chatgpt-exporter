import type { CardPart } from "./extract/card";
import {
  createElement,
  useLayoutEffect,
  useRef,
  type CSSProperties,
} from "react";
import katex from "katex";
import "katex/contrib/mhchem";
import "katex/dist/katex.min.css";
import { equationLabel, nativeMath } from "./native-math";
import type {
  Inline,
  Block,
  MathNode,
  Media,
  ExportDocument,
  Format,
  Category,
  Typography,
} from "./model";
import { paperSize } from "./presets";
import { diagram } from "./diagram";
import { useTypesetSource } from "./extract/math";
import { paginate } from "./pagination";
import "./preview.css";

function type(t: Typography, inline = false): CSSProperties {
  return {
    fontFamily:
      '"' +
      t.font +
      '", ' +
      (/Consolas|Courier/.test(t.font)
        ? "monospace"
        : /Times|Cambria|Georgia/.test(t.font)
          ? "serif"
          : "sans-serif"),
    fontSize: t.size + "pt",
    color: t.color,
    fontWeight: t.weight,
    ...(inline
      ? {}
      : {
          lineHeight: t.line,
          textAlign: t.align,
          marginTop: t.before + "pt",
          marginBottom: t.after + "pt",
        }),
  };
}
function Formula({ node, style }: { node: MathNode; style: Typography }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.replaceChildren();
    try {
      if (!node.mathml) throw Error();
      let refused = false;
      if (useTypesetSource(node))
        katex.render(node.tex, el, {
          displayMode: node.display,
          output: "htmlAndMathml",
          strict: "ignore",
          trust: () => {
            refused = true;
            return false;
          },
          maxSize: 50,
          maxExpand: 1000,
          throwOnError: true,
        });
      else throw Error();
      if (refused) {
        el.replaceChildren();
        throw Error();
      }
    } catch {
      const math = nativeMath(node);
      if (math) el.append(math);
      else el.textContent = "[Equation source: " + node.tex + "]";
    }
  }, [node, style]);
  const formula = (
    <span
      title={equationLabel(node)}
      className="formula"
      ref={ref}
      style={{ ...type(style, true), fontWeight: 400 }}
    />
  );
  return node.display ? (
    <div className="equation" style={type(style)}>
      {formula}
    </div>
  ) : (
    formula
  );
}
function Illustration({
  node: original,
  mode,
}: {
  node: Media;
  mode: Format["diagramMode"];
}) {
  const node = diagram(original, mode ?? "print");
  const src =
    node.kind === "svg"
      ? "data:image/svg+xml;charset=utf-8," + encodeURIComponent(node.data)
      : node.data;
  return <img alt={node.alt} src={src} width={node.width || undefined} />;
}
export function Preview({
  doc,
  format,
  paginated = false,
  loadedImages,
  onPages,
  onNotes,
}: {
  doc: ExportDocument;
  format: Format;
  paginated?: boolean;
  loadedImages?: ReadonlySet<string>;
  onPages?: (pages: number) => void;
  onNotes?: (notes: string[]) => void;
}) {
  const source = useRef<HTMLElement>(null);
  const output = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const original = source.current!;
    let cancelled = false;
    function layout() {
      if (cancelled) return;
      const notes = new Set<string>();
      let paper = original;
      if (paginated) {
        paper = original.cloneNode(true) as HTMLElement;
        paper.className = "paper";
        paper.removeAttribute("inert");
        output.current!.replaceChildren(paper);
      }
      for (const el of paper.querySelectorAll<HTMLElement>(".formula")) {
        el.style.zoom = "1";
        el.classList.remove("wrap-math");
        const width = el.parentElement!.clientWidth;
        if (!width || el.scrollWidth <= width + 1) continue;
        const size = parseFloat(el.style.fontSize);
        const floor = Math.min(1, (format.minEquationSize ?? 9) / size);
        const ratio = (width - 2) / el.scrollWidth;
        el.style.zoom = String(Math.max(floor, ratio));
        if (ratio < floor) {
          el.classList.add("wrap-math");
          if (el.scrollWidth * floor > width + 2) {
            notes.add(
              "An equation exceeds the available width. Use landscape or smaller margins. Oversized PDF formulas show their source.",
            );
            if (paginated) {
              const literal = el.querySelector(".katex")
                ? el.title
                : el.querySelector("math")?.outerHTML;
              if (literal) {
                el.textContent = "[Wide equation source: " + literal + "]";
                el.style.zoom = "1";
                el.style.whiteSpace = "pre-wrap";
                el.style.overflowWrap = "anywhere";
              }
            }
          }
        }
      }
      if (paginated) {
        onPages?.(paginate(paper));
        if (paper.querySelector("[data-scaled]"))
          notes.add(
            "A tall item required scaling to fit a page. Check readability before printing.",
          );
      }
      onNotes?.([...notes]);
    }
    layout();
    const images = [...original.querySelectorAll("img")];
    void Promise.all([
      document.fonts.ready,
      ...images.map((img) => img.decode?.().catch(() => {})),
    ]).then(layout);
    return () => {
      cancelled = true;
    };
  }, [doc, format, paginated, onPages, onNotes, loadedImages]);
  const { styles: s, page } = format;
  const { width, height } = paperSize(page);
  function inline(n: Inline, i: number) {
    if (n.type === "break") return <br key={i} />;
    if (n.type === "media")
      return <Illustration mode={format.diagramMode} key={i} node={n} />;
    if (n.type === "math")
      return <Formula key={i} node={n} style={s.inlineMath} />;
    if (paginated && n.pdfImage && loadedImages?.has(n.pdfImage)) {
      return (
        <img
          key={i}
          className="pdf-linked-image"
          referrerPolicy="no-referrer"
          src={n.pdfImage}
          alt={n.text}
        />
      );
    }
    const text = (
      <span
        key={i}
        style={{
          ...(n.code
            ? type(s.code, true)
            : n.citation
              ? type(s.citation, true)
              : {}),
          ...(n.bold ? { fontWeight: 700 } : {}),
          fontStyle: n.italic ? "italic" : undefined,
          textDecoration:
            [n.strike ? "line-through" : "", n.underline ? "underline" : ""]
              .join(" ")
              .trim() || undefined,
          verticalAlign: n.script === "sup" ? "super" : n.script,
          fontSize: n.script
            ? "0.78em"
            : n.code
              ? s.code.size + "pt"
              : n.citation
                ? s.citation.size + "pt"
                : undefined,
        }}
      >
        {n.text}
      </span>
    );
    return n.href && /^(https?:|mailto:)/i.test(n.href) ? (
      <a key={i} href={n.href} target="_blank" rel="noopener noreferrer">
        {text}
      </a>
    ) : (
      text
    );
  }
  function cardPart(part: CardPart | string, index: number): React.ReactNode {
    if (typeof part === "string") return part;
    const { style, visual } = part;
    if (visual?.type === "media") {
      const src =
        visual.kind === "svg"
          ? "data:image/svg+xml;charset=utf-8," +
            encodeURIComponent(visual.data)
          : visual.data;
      return <img key={index} style={style} src={src} alt={visual.alt} />;
    }
    return (
      <div key={index} style={style}>
        {visual ? (
          <Formula
            node={visual}
            style={{
              ...s.displayMath,
              size: parseFloat(style.fontSize) * 0.75,
              color: style.color,
              before: 0,
              after: 0,
            }}
          />
        ) : (
          part.children?.map(cardPart)
        )}
      </div>
    );
  }
  function blocks(items: Block[], category: Category): React.ReactNode {
    let next = 0;
    return items.map((b, i) => {
      if (i < next) return null;
      if (paginated && b.pdfCard) {
        const card = b.pdfCard;
        next = i + card.count;
        const zoom = Math.min(
          1,
          (((width - page.margin * 2) * 96) / 25.4 - 1) / card.width,
        );
        return (
          <div key={i} className="chat-card">
            <div style={{ zoom, width: card.width }}>
              {cardPart(card.root, 0)}
            </div>
          </div>
        );
      }
      switch (b.type) {
        case "heading":
          return createElement(
            "h" + b.level,
            { key: i, style: type(s[`h${b.level}`]) },
            b.children.map(inline),
          );
        case "paragraph":
        case "caption":
          return (
            <p
              key={i}
              className={
                b.type === "caption"
                  ? "caption"
                  : category === "prompt"
                    ? "prompt"
                    : undefined
              }
              style={type(s[b.type === "caption" ? "caption" : category])}
            >
              {b.children.map(inline)}
            </p>
          );
        case "quote":
          return <blockquote key={i}>{blocks(b.blocks, "quote")}</blockquote>;
        case "list": {
          const Tag = b.ordered ? "ol" : "ul";
          return (
            <Tag key={i} start={b.start}>
              {b.items.map((item, j) => (
                <li key={j}>{blocks(item, category)}</li>
              ))}
            </Tag>
          );
        }
        case "code":
          return (
            <pre
              key={i}
              data-language={b.language || "Plain text"}
              style={type(s.code)}
            >
              {b.text}
            </pre>
          );
        case "media":
          return (
            <div key={i} className="illustration">
              <Illustration mode={format.diagramMode} node={b} />
            </div>
          );
        case "math":
          return (
            <Formula
              key={i}
              node={b}
              style={s[b.display ? "displayMath" : "inlineMath"]}
            />
          );
        case "rule":
          return <hr key={i} />;
        case "table": {
          const firstBody = b.rows.findIndex(
            (row) => !row.length || !row.every((cell) => cell.header),
          );
          const header =
            firstBody > 0 &&
            b.rows
              .slice(0, firstBody)
              .every((row, j) =>
                row.every((c) => j + (c.rowSpan ?? 1) <= firstBody),
              )
              ? firstBody
              : 0;
          const rows = b.rows.map((row, j) => (
            <tr key={j}>
              {row.map((c, k) => {
                const Tag = c.header ? "th" : "td";
                return (
                  <Tag key={k} rowSpan={c.rowSpan} colSpan={c.colSpan}>
                    {blocks(c.blocks, "table")}
                  </Tag>
                );
              })}
            </tr>
          ));
          return (
            <table key={i}>
              {header > 0 && <thead>{rows.slice(0, header)}</thead>}
              <tbody>{rows.slice(header)}</tbody>
            </table>
          );
        }
      }
    });
  }
  return (
    <>
      <style>{`@page{size:${page.size} ${page.landscape ? "landscape" : "portrait"};margin:${paginated ? 0 : page.margin}mm}`}</style>
      <article
        ref={source}
        className={paginated ? "measure" : "paper"}
        inert={paginated || undefined}
        style={
          {
            "--sheet": width + "mm",
            "--height": height + "mm",
            "--margin": page.margin + "mm",
            ...type(s.body, true),
          } as CSSProperties
        }
      >
        <h1 style={type(s.title)}>{doc.title}</h1>
        {doc.turns.map((turn) => (
          <section
            key={turn.id}
            className={turn.pageBreak ? "page-break" : undefined}
          >
            {blocks(turn.blocks, turn.role === "user" ? "prompt" : "body")}
          </section>
        ))}
      </article>
      {paginated && <div ref={output} />}
    </>
  );
}
