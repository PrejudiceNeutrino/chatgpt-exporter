import { paperInk } from "../diagram";
import { captureCard } from "./card";
import type { Block, ExportDocument, Inline, Turn } from "../model";
import { equationElement, mathSelector, splitMath } from "./math";
import { media } from "./media";
export { mathSelector, readMath } from "./math";
export { sanitizeSvg } from "./markup";
const userSelector =
  '[data-message-author-role="user"],[data-turn="user"],[data-testid="user-message"],[data-role="user"],.user-message-bubble,[data-user-message]';
const assistantSelector =
  '[data-message-author-role="assistant"],[data-testid="assistant-message"],[data-turn="assistant"],[data-role="assistant"]';
const message = userSelector + "," + assistantSelector;
const fallback = ".markdown,.prose,[data-message-content]";
const inferredUsers = new WeakSet<Element>();
export function messageRole(el: Element): Turn["role"] {
  return el.matches(userSelector) || inferredUsers.has(el)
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
const excluded =
  'pre,code,nav,aside,form,[hidden],[inert],[aria-hidden="true"],[role="dialog"],[contenteditable="true"],[data-exporter-ignore]';
const actionSelector = 'button,[role="button"]';
const prose =
  "p,ol,ul,pre,table,math,h1,h2,h3,blockquote,.markdown,.prose,[data-message-content]";
const turnSelector =
  '[data-testid^="conversation-turn-"],article,[data-turn-id],[data-turn]';
const rows = new WeakMap<Element, Element>();
export function actionRow(root: Element) {
  return rows.get(root);
}
function responseRows(doc: Document) {
  const found = new Set<Element>();
  for (const button of doc.querySelectorAll(actionSelector)) {
    if (button.closest(excluded + ",p,table")) continue;
    const item = button.closest("li");
    if (
      item &&
      !item.matches(turnSelector + ',[role="listitem"]') &&
      !button.matches('[data-testid*="turn-action"]')
    )
      continue;
    const name = [
      button.getAttribute("aria-label"),
      button.getAttribute("title"),
      button.getAttribute("data-testid"),
    ].join(" ");
    const labeled =
      /copy|good response|bad response|thumb|read aloud|feedback/i.test(name);
    if (!labeled && !button.querySelector("svg")) continue;
    let row = button.parentElement;
    while (
      row &&
      row !== doc.body &&
      !row.matches("main,article") &&
      !row.querySelector(prose)
    ) {
      const actions = row.querySelectorAll(actionSelector);
      if (actions.length >= 2 && (labeled || actions.length >= 4)) {
        if (
          !row.querySelector("textarea,input,[contenteditable=true]") &&
          !Array.from(actions).some((a) => a.matches(editSelector))
        )
          found.add(row);
        break;
      }
      row = row.parentElement;
    }
  }
  return [...found].filter(
    (row) =>
      !Array.from(found).some((other) => other !== row && row.contains(other)),
  );
}
// Only associate an action row with the content preceding it in its own turn.
// A prompt can be the only explicitly marked node in a question/answer pair.
function connectRows(doc: Document, roots: Element[]) {
  const groups = responseRows(doc);
  for (const row of groups) {
    const explicitFooter = row.querySelector(
      '[data-testid*="copy-turn"],[aria-label="Copy response" i]',
    );
    // Code widgets acquire editable descendants after hydration. A native
    // answer footer still identifies the reply even without author attributes.
    const replyFooter =
      explicitFooter ||
      row.querySelector(
        '[aria-label="Feedback" i],[aria-label="Read aloud" i],[aria-label="Good response" i]',
      );
    let branch = row;
    while (branch.parentElement) {
      const parent = branch.parentElement;
      if (parent.matches("body,html")) break;
      let content = branch.previousElementSibling;
      while (
        content &&
        !(
          explicitFooter &&
          !parent.querySelector(prose + "," + message) &&
          content.matches("div,section") &&
          !content.closest(excluded) &&
          !content.querySelector(actionSelector) &&
          content.textContent?.trim()
        ) &&
        !content.matches(prose + "," + message) &&
        !content.querySelector(prose + "," + message)
      )
        content = content.previousElementSibling;
      if (content) {
        if (
          content.closest(excluded) ||
          content.matches("textarea,[contenteditable=true]") ||
          content.querySelector(
            "#prompt-textarea,form [contenteditable=true]",
          ) ||
          (!replyFooter &&
            content.querySelector("textarea,[contenteditable=true]"))
        )
          break;
        const candidate = content;
        // A rich answer may have its own copy buttons or media controls.
        // Only a separate conversation turn should prevent matching its footer.
        if (
          groups.some(
            (other) =>
              candidate.contains(other) &&
              other.closest(turnSelector) !== row.closest(turnSelector),
          )
        )
          break;
        const known = roots.filter(
          (el) => candidate.contains(el) || el.contains(candidate),
        );
        let answer = known
          .filter((el) => messageRole(el) === "assistant")
          .at(-1);
        if (!answer) {
          if (
            candidate.matches(userSelector) ||
            candidate.closest(userSelector)
          )
            break;
          const prompt = known
            .filter((el) => messageRole(el) === "user")
            .at(-1);
          if (prompt) {
            if (prompt.contains(candidate)) break;
            let child = prompt;
            while (child.parentElement && child.parentElement !== candidate)
              child = child.parentElement;
            // A turn can contain hidden spacers, progress and collapsed
            // reasoning between the prompt and the final response.
            let next = candidate.lastElementChild;
            while (next && next !== child) {
              if (
                !next.matches(excluded) &&
                !hidden(next) &&
                (next.matches(prose) || next.querySelector(prose))
              )
                break;
              next = next.previousElementSibling;
            }
            if (!next || next === child) break;
            answer = next;
          } else {
            const flat = candidate.matches("p,h1,h2,h3,ul,ol,pre");
            if (
              flat &&
              groups.some((other) => other !== row && parent.contains(other))
            )
              break;
            answer = flat ? parent : candidate;
          }
          roots.push(answer);
        }
        // The final strip belongs to the answer. Earlier ones may be media controls.
        rows.set(answer, branch);
        break;
      }
      if (parent.matches(turnSelector + ',main,[role="main"]')) break;
      branch = parent;
    }
  }
}
const editSelector =
  '[aria-label*="edit message" i],[aria-label*="edit prompt" i],[aria-label="edit" i],[data-testid*="edit-message"],[data-testid*="edit-turn"]';
function promptElements(doc: Document) {
  const prompts = new Set<Element>();
  for (const edit of doc.querySelectorAll(editSelector)) {
    const turn = edit.closest(turnSelector);
    if (!turn || turn.querySelector(message) || turn.closest(excluded))
      continue;
    const text = turn.querySelector(
      ".whitespace-pre-wrap,[data-message-content],.markdown,.prose",
    );
    if (text) prompts.add(text);
  }
  for (const text of doc.querySelectorAll(".whitespace-pre-wrap")) {
    if (
      text.closest(message + ",pre,code,form," + fallback) ||
      text.querySelector(message)
    )
      continue;
    if (text.closest(".justify-end,.items-end,.self-end,[class*=user-message]"))
      prompts.add(text);
  }
  for (const el of prompts) inferredUsers.add(el);
  return prompts;
}
// Some ChatGPT layouts give the prompt and answer one shared wrapper.
// Each speaker's screen-reader heading is immediately followed by their
// content. Prefer this boundary over individual whitespace spans and over
// the native action bar, which only appears after generation completes.
function speakerBodies(doc: Document) {
  const bodies = new Set<Element>();
  for (const heading of doc.querySelectorAll("h4.sr-only")) {
    const body = heading.nextElementSibling;
    if (
      !body ||
      body.closest(excluded) ||
      hidden(body) ||
      body.querySelector(message) ||
      body.closest(message) ||
      body.matches(actionSelector)
    )
      continue;
    const label = (
      heading.querySelector("span") ?? heading
    ).textContent?.trim();
    if (/^you said\s*[:\uFF1A]?$/i.test(label ?? "")) inferredUsers.add(body);
    else if (!/^chatgpt said\s*[:\uFF1A]?$/i.test(label ?? "")) continue;
    bodies.add(body);
  }
  return bodies;
}
export function messageElements(doc: Document): Element[] {
  const speakers = [...speakerBodies(doc)];
  const prompts = promptElements(doc);
  const roots = Array.from(
    new Set([
      ...speakers,
      ...doc.querySelectorAll(message + "," + fallback),
      ...prompts,
    ]),
  ).filter(
    (el) =>
      speakers.includes(el) ||
      (!speakers.some((body) => body.contains(el) || el.contains(body)) &&
        (el.matches(message)
          ? !el.querySelector(message)
          : !el.closest(message) &&
            !el.querySelector(message) &&
            !el.closest(excluded) &&
            !el.parentElement?.closest(fallback) &&
            !el.closest(
              'nav,aside,form,[contenteditable="true"],[role="dialog"]',
            )) &&
        !el.closest(
          '[hidden],[inert],[aria-hidden="true"],[data-exporter-ignore]',
        ) &&
        !hidden(el)),
  );
  roots.forEach((root) => rows.delete(root));
  connectRows(doc, roots);
  return roots.sort((a, b) =>
    (rows.get(a) ?? a).compareDocumentPosition(rows.get(b) ?? b) & 4 ? -1 : 1,
  );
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
  const pdfImages = new Set<string>();
  const warn = (value: string) => {
    warnings.add(value);
  };
  const role = messageRole(root);
  const ink = paperInk();
  const baseline = getComputedStyle(
    root.querySelector(".markdown,.prose") ?? root,
  ).color;
  const colors = new WeakMap<Element, string | undefined>();
  function textInk(el: Element) {
    if (!colors.has(el)) {
      const color = getComputedStyle(el).color;
      colors.set(el, color && color !== baseline ? ink(color) : undefined);
    }
    return colors.get(el);
  }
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
  function parse(parent: Element, insideCard = false): Block[] {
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
              if (text.trim() || pending.length) {
                const color =
                  !style.href && !style.citation && node.parentElement
                    ? textInk(node.parentElement)
                    : undefined;
                append({
                  type: "text",
                  text,
                  ...style,
                  ...(color ? { ink: color } : {}),
                });
              }
            }
          }
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const el = node as Element;
      if (
        hidden(el) ||
        el === rows.get(root) ||
        (role === "assistant" && messageRole(el) === "user")
      )
        return;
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
        !el.querySelector("a,img,canvas") &&
        !el.closest(citation)
      )
        return;
      if (el.localName === "br") {
        append({ type: "break" });
        return;
      }
      if (el.matches("svg,img,canvas,iframe,video,object,embed")) {
        let pdfImage: string | undefined;
        if (el instanceof HTMLImageElement) {
          const { width, height } = el.getBoundingClientRect();
          const tiny = width > 0 && height > 0 && width <= 32 && height <= 32;
          if (
            (tiny && (el.closest("a,button," + citation) || !el.alt)) ||
            (!el.alt && /favicon/i.test(el.currentSrc || el.src))
          )
            return;
          if (
            el.complete &&
            el.naturalWidth &&
            /^https:\/\//i.test(el.currentSrc) &&
            el.currentSrc.length < 16384
          ) {
            const url = new URL(el.currentSrc);
            if (!url.username && !url.password) pdfImage = url.href;
          }
        }
        const visual = media(el, pdfImage ? () => {} : warn);
        if (!visual && pdfImage) pdfImages.add(pdfImage);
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
            ...(pdfImage ? { pdfImage } : {}),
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
        // Recognize code editors built from styled divs before capturing a card.
        if (
          el.matches("div,section,figure") &&
          el.children.length === 2 &&
          !el.querySelector("pre,p,table,ul,ol,figure,img,math,.katex,h1,h2,h3")
        ) {
          const [heading, body] = el.children;
          const label = selectedText(heading).trim();
          const plain = /^plain text$/i.test(label);
          if (
            (plain || heading.querySelector("button,[role=button]")) &&
            /^[\w+#.-][\w +#.-]{0,31}$/.test(label) &&
            includes(body)
          ) {
            const selector =
              "code,.cm-content,.view-lines,.font-mono,[data-code-block]";
            const code = body.matches(selector)
              ? body
              : body.querySelector(selector);
            if (
              plain ||
              code ||
              /mono|consolas|courier/i.test(getComputedStyle(body).fontFamily)
            ) {
              const content = code ?? body;
              const lines = content.querySelectorAll(".cm-line,.view-line");
              const text = lines.length
                ? Array.from(lines)
                    .filter(includes)
                    .map(selectedText)
                    .join("\n")
                : selectedText(content);
              if (text) {
                blocks.push({ type: "code", text, language: label });
                return;
              }
            }
          }
        }
        // Some chat layouts put the language and toolbar outside the pre.
        const pre = el.matches("pre") ? el : el.querySelector("pre");
        if (
          pre &&
          pre !== el &&
          !el.querySelector("p,ul,ol,table,figure,img,h1,h2,h3") &&
          el.querySelectorAll("pre").length === 1
        ) {
          const header = Array.from(el.children).find(
            (child) =>
              !child.contains(pre) &&
              child !== pre &&
              child.querySelector("button"),
          );
          if (header && el.children.length === 2 && includes(pre)) {
            const label = selectedText(header).trim();
            if (/^[\w+#.-][\w +#.-]{0,31}$/.test(label)) {
              visit(pre, style);
              const block = blocks.at(-1);
              if (block?.type === "code") block.language ??= label;
              return;
            }
          }
        }
        const startIndex = blocks.length;
        const card =
          !range && !insideCard && role === "assistant"
            ? captureCard(el)
            : undefined;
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
                items: selected.map((item) => parse(item)),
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
            blocks.push(...parse(el, insideCard || !!card));
        }
        if (card && blocks.length > startIndex) {
          const parts = blocks.slice(startIndex);
          if (parts.some((block) => block.type === "code")) return;
          // Extra wrappers and toolbar spacers can separate the title from the editor.
          const editor = el.querySelector(
            ".cm-content,.view-lines,code,.font-mono",
          );
          if (
            editor &&
            !el.querySelector("math,.katex,img") &&
            selectedText(el).trim() ===
              ("Plain text" + selectedText(editor)).trim()
          ) {
            const lines = editor.querySelectorAll(".cm-line,.view-line");
            const text = lines.length
              ? Array.from(lines, selectedText).join("\n")
              : selectedText(editor);
            blocks.splice(startIndex, parts.length, {
              type: "code",
              language: "Plain text",
              text,
            });
            return;
          }
          card.count = blocks.length - startIndex;
          blocks[startIndex].pdfCard = card;
        }
        return;
      }
      const next = styled(el, style);
      for (const child of el.childNodes) visit(child, next);
    }
    for (const node of parent.childNodes) {
      const start = blocks.length;
      const prior = pending;
      const length = prior.length;
      try {
        visit(node, {});
      } catch (error) {
        if (range || node.nodeType !== Node.ELEMENT_NODE) throw error;
        blocks.length = start;
        pending = prior;
        pending.length = length;
        warn("A block could not be formatted. Check its text fallback.");
        const fallback = selectedText(node).trim();
        append({ type: "text", text: fallback || "[Block unavailable]" });
      }
    }
    flush();
    return blocks;
  }
  const blocks = parse(root);
  return {
    id: messageId(root, index),
    role,
    blocks,
    warnings: [...warnings],
    ...(pdfImages.size ? { pdfImages: [...pdfImages] } : {}),
  };
}
export function extractDocument(
  doc: Document,
  roots = messageElements(doc),
  focus?: Element,
): ExportDocument {
  const target = focus ? roots.indexOf(focus) : -1;
  let start = target;
  while (start > 0 && messageRole(roots[start - 1]) === "user") start--;
  const turns = roots.map((root, index): Turn => {
    if (target < 0 || (index >= start && index <= target))
      return capture(root, index);
    // Only the picker needs a snippet. Avoid parsing unrelated equations and
    // serializing media until the user actually expands the selection.
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let text = "";
    for (
      let n = walker.nextNode();
      // One extra character tells the picker when to show an ellipsis.
      n && text.length < 101;
      n = walker.nextNode()
    ) {
      if (
        !n.parentElement?.closest(
          controls + ",button,script,[aria-hidden=true]",
        )
      )
        text += (n.textContent ?? "").slice(0, 101);
    }
    return {
      id: messageId(root, index),
      role: messageRole(root),
      warnings: [],
      blocks: [
        {
          type: "paragraph",
          children: [{ type: "text", text: text.slice(0, 101) }],
        },
      ],
    };
  });
  const used = new Set<string>();
  for (const turn of turns) {
    const original = turn.id;
    let suffix = 1;
    while (used.has(turn.id)) turn.id = original + "-" + suffix++;
    used.add(turn.id);
  }
  return {
    title: doc.title.trim() || "ChatGPT conversation",
    url: doc.URL.split(/[?#]/)[0],
    capturedAt: new Date().toISOString(),
    turns,
  };
}
// A user can point to one block when automatic turn recognition fails.
// Stop at the nearest prose group and never select the conversation shell.
export function pointedAnswer(target: Element) {
  if (
    target.closest(
      'button,a,nav,aside,form,[role="button"],[contenteditable=true],[data-exporter-ignore],.user-message-bubble,' +
        message,
    )
  )
    return;
  const boundary = 'body,html,main,[role="main"],[role="log"]';
  let node = target.closest(prose) ?? target;
  if (node.matches(boundary)) return;
  while (node.parentElement && !node.matches(turnSelector)) {
    const parent = node.parentElement;
    if (
      parent.matches(boundary) ||
      parent.querySelector(
        message +
          ',.user-message-bubble,textarea,button,[role="button"],[contenteditable=true]',
      )
    )
      break;
    if (parent.querySelectorAll(prose).length > 1) {
      node = parent;
      break;
    }
    if (parent.children.length > 1) break;
    node = parent;
  }
  return node.textContent?.trim() ? node : undefined;
}
export function capturePointedAnswer(root: Element) {
  const turn = capture(root, 0);
  turn.warnings.push(
    "Manually selected content. Check the response boundaries before exporting.",
  );
  return turn;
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
