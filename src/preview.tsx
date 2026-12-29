import {
  createElement,
  useLayoutEffect,
  useRef,
  type CSSProperties,
} from "react";
import katex from "katex";
import "katex/contrib/mhchem";
import "katex/dist/katex.min.css";
import { sanitizeMath } from "./extract/markup";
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
      if (node.tex)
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
      const safe = node.mathml && sanitizeMath(node.mathml);
      if (safe)
        el.append(
          document.importNode(
            new DOMParser().parseFromString(safe, "application/xml")
              .documentElement,
            true,
          ),
        );
      else el.textContent = "[Equation source: " + node.tex + "]";
    }
    const fit = () => {
      el.style.zoom = "1";
      const width = el.parentElement!.clientWidth;
      if (width && el.scrollWidth > width)
        el.style.zoom = String((width - 2) / el.scrollWidth);
    };
    fit();
    void document.fonts.ready.then(() => {
      if (el.isConnected) fit();
    });
    if (typeof ResizeObserver !== "undefined") {
      let width = el.parentElement!.clientWidth;
      const observer = new ResizeObserver(() => {
        if (el.parentElement && width !== el.parentElement.clientWidth) {
          width = el.parentElement.clientWidth;
          fit();
        }
      });
      observer.observe(el.parentElement!);
      return () => observer.disconnect();
    }
  }, [node, style]);
  const formula = (
    <span
      title={node.tex}
      className="formula"
      ref={ref}
      style={type(style, true)}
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
function Illustration({ node }: { node: Media }) {
  const src =
    node.kind === "svg"
      ? "data:image/svg+xml;charset=utf-8," + encodeURIComponent(node.data)
      : node.data;
  return <img alt={node.alt} src={src} width={node.width || undefined} />;
}
export function Preview({
  doc,
  format,
}: {
  doc: ExportDocument;
  format: Format;
}) {
  const { styles: s, page } = format;
  const [w, h] =
    page.size === "A4"
      ? [210, 297]
      : [215.9, page.size === "Legal" ? 355.6 : 279.4];
  const width = page.landscape ? h : w,
    height = page.landscape ? w : h;
  function inline(n: Inline, i: number) {
    if (n.type === "break") return <br key={i} />;
    if (n.type === "media") return <Illustration key={i} node={n} />;
    if (n.type === "math")
      return <Formula key={i} node={n} style={s.inlineMath} />;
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
  function blocks(items: Block[], category: Category): React.ReactNode {
    return items.map((b, i) => {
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
              className={category === "prompt" ? "prompt" : undefined}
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
            <pre key={i} style={type(s.code)}>
              {b.text}
            </pre>
          );
        case "media":
          return (
            <div key={i} className="illustration">
              <Illustration node={b} />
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
        case "table":
          return (
            <table key={i}>
              <tbody>
                {b.rows.map((row, j) => (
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
                ))}
              </tbody>
            </table>
          );
      }
    });
  }
  return (
    <>
      <style>{`@page{size:${page.size} ${page.landscape ? "landscape" : "portrait"};margin:${page.margin}mm}`}</style>
      <article
        className="paper"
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
          <section key={turn.id}>
            {blocks(turn.blocks, turn.role === "user" ? "prompt" : "body")}
          </section>
        ))}
      </article>
    </>
  );
}
