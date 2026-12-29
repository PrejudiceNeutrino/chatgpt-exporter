import type { Block, ExportDocument, Inline, Turn } from "../model";
import { equationElement, mathSelector, splitMath } from "./math";
import { media } from "./media";
export { mathSelector, readMath } from "./math";
export { sanitizeSvg } from "./markup";

const message =
  '[data-message-author-role="user"],[data-message-author-role="assistant"],[data-testid="user-message"],[data-testid="assistant-message"],[data-turn="assistant"],[data-turn="user"]';
const fallback =
  'main .markdown, [role="main"] .markdown, article .markdown, [data-testid^="conversation-turn-"] .markdown, main .user-message-bubble';
export function messageRole(el: Element): Turn["role"] {
  return el.matches(
    '[data-message-author-role="user"],[data-turn="user"],[data-testid="user-message"],.user-message-bubble',
  )
    ? "user"
    : "assistant";
}
const controls =
  '[data-exporter-ignore], [hidden], [inert], .sr-only, .katex-html, style, noscript, template, textarea, input, select, nav, [role="toolbar"], [data-testid*="copy-"], [data-testid*="feedback-"]';
const containers =
  "p,div,section,article,figure,details,summary,header,footer,dl,dt,dd,address";
const citation =
  '[data-testid*="citation"],[data-citation],.citation,[data-state] a[target="_blank"]';
type InlineStyle = Omit<Extract<Inline, { type: "text" }>, "type" | "text">;
type Heading = Extract<Block, { type: "heading" }>["level"];

function hidden(el: Element) {
  return el.matches(controls) || (el as HTMLElement).style?.display === "none";
}
export const copySelector =
  'button[data-testid="copy-turn-action-button"],button[aria-label="Copy response" i],button[aria-label="Copy" i]';
export const turnSelector =
  '[data-testid^="conversation-turn-"],article,[data-turn-id],section[data-turn]';
export function messageElements(doc: Document): Element[] {
  const roots = Array.from(
    doc.querySelectorAll(message + "," + fallback),
  ).filter(
    (el) =>
      (el.matches(message)
        ? !el.querySelector(message)
        : !el.closest(message) &&
          !el.parentElement?.closest(fallback) &&
          !el.closest(
            'nav,aside,form,[contenteditable="true"],[role="dialog"]',
          )) &&
      !el.closest(
        '[hidden],[inert],[aria-hidden="true"],[data-exporter-ignore]',
      ) &&
      !hidden(el),
  );
  for (const copy of doc.querySelectorAll(copySelector)) {
    if (copy.closest("pre,code,nav,aside,form,[hidden],[data-exporter-ignore]"))
      continue;
    const turn = copy.closest(turnSelector);
    if (
      !turn ||
      turn.querySelector(message) ||
      turn.matches(message) ||
      turn.querySelector(".user-message-bubble") ||
      turn.closest('[aria-hidden="true"],[inert],[hidden]')
    )
      continue;
    if (roots.some((root) => turn.contains(root) || root.contains(turn)))
      continue;
    const body =
      turn.querySelector(
        ".markdown,.prose,[data-message-id],[data-message-content]",
      ) ?? turn;
    if (body.querySelector("p,ol,ul,pre,table,math")) roots.push(body);
  }
  return roots.sort((a, b) => (a.compareDocumentPosition(b) & 4 ? -1 : 1));
}
export function messageId(el: Element, index: number) {
  return el.getAttribute("data-message-id") || "turn-" + index;
}

function href(el: Element) {
  const value = el.getAttribute("href");
  if (!value) return;
  try {
    const url = new URL(
      value,
      el.ownerDocument.baseURI === "about:blank"
        ? "https://chatgpt.com/"
        : el.ownerDocument.baseURI,
    );
    if (["http:", "https:", "mailto:"].includes(url.protocol)) return url.href;
  } catch {
    /* Preserve the link label. */
  }
}

function styled(el: Element, style: InlineStyle) {
  const next = { ...style };
  if (el.matches("strong,b")) next.bold = true;
  if (el.matches("i,em")) next.italic = true;
  if (el.matches("del,s,strike")) next.strike = true;
  if (el.matches("u,ins")) next.underline = true;
  if (el.matches("code,kbd,samp")) next.code = true;
  if (el.matches("sub,sup")) next.script = el.localName as "sub" | "sup";
  if (el.matches("a")) next.href = href(el);
  if (el.matches(citation)) next.citation = true;
  return next;
}

function capture(root: Element, index: number, range?: Range): Turn {
  const warnings = new Set<string>();
  const warn = (value: string) => {
    warnings.add(value);
  };
  const role = messageRole(root);
  const includes = (node: Node) => !range || range.intersectsNode(node);

  // Traverse live nodes for both selection and whole-message extraction.
  // A partial selection in a rendered equation expands to the entire atom.
  function selectedText(node: Node): string {
    if (!includes(node)) return "";
    if (node.nodeType === Node.TEXT_NODE) {
      return (node.textContent ?? "").slice(
        range?.startContainer === node ? range.startOffset : 0,
        range?.endContainer === node ? range.endOffset : undefined,
      );
    }
    if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as Element;
      if (hidden(el) || el.matches('script,button,[aria-hidden="true"]'))
        return "";
      if (el.localName === "br") return "\n";
    }
    return Array.from(node.childNodes, selectedText).join("");
  }

  function parse(parent: Element): Block[] {
    const blocks: Block[] = [];
    let pending: Inline[] = [];
    function flush() {
      if (!pending.length) return;
      if (
        pending.every((piece) => piece.type === "text" && !piece.text.trim())
      ) {
        pending = [];
        return;
      }
      const children = pending;
      pending = [];
      if (/^h[1-6]$/.test(parent.localName)) {
        blocks.push({
          type: "heading",
          level: Number(parent.localName[1]) as Heading,
          children,
        });
      } else if (parent.matches("caption,figcaption")) {
        blocks.push({ type: "caption", children });
      } else if (children.length === 1 && children[0].type === "media") {
        blocks.push(children[0]);
      } else blocks.push({ type: "paragraph", children });
    }
    function append(item: Inline) {
      if (item.type === "math" && item.display) {
        flush();
        blocks.push(item);
      } else pending.push(item);
    }
    function visit(node: Node, style: InlineStyle) {
      if (!includes(node)) return;
      if (node.nodeType === Node.TEXT_NODE) {
        const value = selectedText(node);
        if (style.code) append({ type: "text", text: value, ...style });
        else
          for (const piece of splitMath(value, warn)) {
            if (typeof piece !== "string") append(piece);
            else {
              const text =
                role === "user" || parent.closest(".whitespace-pre-wrap")
                  ? piece
                  : piece.replace(/[ \t\r\n]+/g, " ");
              if (text.trim() || pending.length)
                append({ type: "text", text, ...style });
            }
          }
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const el = node as Element;
      if (hidden(el)) return;
      if (el.matches(mathSelector)) {
        const math = equationElement(el, warn);
        if (math.mathml || math.tex) append(math);
        else {
          warn("No usable equation source. Check the literal representation.");
          const native =
            el.localName === "math" ? el : el.querySelector("math");
          const text = native
            ? new XMLSerializer().serializeToString(native)
            : el.textContent?.trim() || "[Equation unavailable]";
          append({ type: "text", text, code: true });
        }
        return;
      }
      if (el.matches('[aria-hidden="true"],script')) return;
      if (
        el.matches('button,[role="button"]') &&
        !el.matches(citation) &&
        !el.querySelector("a") &&
        !el.closest(citation)
      )
        return;
      if (el.localName === "br") {
        append({ type: "break" });
        return;
      }
      if (el.matches("svg,img,canvas,iframe,video,object,embed")) {
        const visual = media(el, warn);
        if (visual) append(visual);
        else
          append({
            type: "text",
            text:
              "[" +
              (el.getAttribute("alt") ||
                el.getAttribute("title") ||
                el.localName) +
              " unavailable]",
            italic: true,
          });
        return;
      }
      if (
        el.matches(
          containers +
            ",h1,h2,h3,h4,h5,h6,figcaption,caption,hr,pre,blockquote,ul,ol,table",
        )
      ) {
        flush();
        switch (el.localName) {
          case "hr":
            blocks.push({ type: "rule" });
            break;
          case "pre": {
            const code = el.querySelector("code") ?? el;
            const language =
              code.className.match(/\b(?:language|lang)-([\w#+.-]+)/)?.[1] ||
              el.getAttribute("data-language") ||
              undefined;
            const text = selectedText(code);
            if (text) blocks.push({ type: "code", text, language });
            break;
          }
          case "blockquote":
            blocks.push({ type: "quote", blocks: parse(el) });
            break;
          case "ol":
          case "ul": {
            const ordered = el.localName === "ol";
            const all = Array.from(el.children).filter(
              (item) => item.localName === "li" && !hidden(item),
            );
            const selected = all.filter(includes);
            const start = ordered
              ? (el as HTMLOListElement).start +
                Math.max(0, all.indexOf(selected[0]))
              : undefined;
            if (selected.length)
              blocks.push({
                type: "list",
                ordered,
                start,
                items: selected.map(parse),
              });
            break;
          }
          case "table": {
            const table = el as HTMLTableElement;
            if (table.caption && includes(table.caption))
              blocks.push(...parse(table.caption));
            const rows = Array.from(table.rows).filter(
              (row) => includes(row) && !hidden(row),
            );
            const result = rows
              .map((row, i) =>
                Array.from(row.cells)
                  .filter((cell) => includes(cell) && !hidden(cell))
                  .map((cell) => ({
                    blocks: parse(cell),
                    header: cell.localName === "th",
                    colSpan: cell.colSpan,
                    rowSpan: Math.min(
                      rows.length - i,
                      cell.rowSpan || rows.length - i,
                    ),
                  })),
              )
              .filter((row) => row.length);
            if (result.length) blocks.push({ type: "table", rows: result });
            break;
          }
          default:
            blocks.push(...parse(el));
        }
        return;
      }
      const next = styled(el, style);
      for (const child of el.childNodes) visit(child, next);
    }
    for (const node of parent.childNodes) visit(node, {});
    flush();
    return blocks;
  }
  const blocks = parse(root);
  return { id: messageId(root, index), role, blocks, warnings: [...warnings] };
}

export function extractDocument(doc: Document): ExportDocument {
  const turns = messageElements(doc).map((root, index) => capture(root, index));
  return {
    title: doc.title.trim() || "ChatGPT conversation",
    url: doc.URL.split(/[?#]/)[0],
    capturedAt: new Date().toISOString(),
    turns,
  };
}

export function extractSelection(selection: Selection): Turn | undefined {
  if (selection.isCollapsed || selection.rangeCount !== 1) return;
  const range = selection.getRangeAt(0);
  const doc = range.startContainer.ownerDocument;
  if (!doc) return;
  const roots = messageElements(doc);
  const selected = roots.filter((root) => range.intersectsNode(root));
  if (!selected.length) {
    const node = range.commonAncestorContainer;
    const el =
      node.nodeType === Node.ELEMENT_NODE
        ? (node as Element)
        : node.parentElement;
    if (
      !el ||
      el.closest(
        'nav,aside,form,[contenteditable="true"],[data-exporter-ignore]',
      )
    )
      return;
    const text = selection.toString().trim();
    if (text)
      return {
        id: "highlight",
        role: "assistant",
        warnings: [
          "Message layout unrecognized. Only your highlighted plain text is included.",
        ],
        blocks: [{ type: "paragraph", children: [{ type: "text", text }] }],
      };
  }
  if (selected.length !== 1) return;
  const turn = capture(selected[0], roots.indexOf(selected[0]), range);
  if (turn.blocks.length) return turn;
}
