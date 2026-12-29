// This operates on a mounted, disposable copy. All dimensions come from the
// browser after font and image loading, using the exact print column width.
type Fits = () => boolean;
type Part = { node: HTMLElement; section?: HTMLElement; pageBreak?: boolean };
const heading = "h1,h2,h3,h4,h5,h6";
const children = (node: Element) => Array.from(node.children) as HTMLElement[];
const copy = (node: HTMLElement) => node.cloneNode(false) as HTMLElement;
type Warn = (note: string) => void;

// Use CSS pixel measurements throughout. A preview transform, page spacing
// or browser zoom must not influence where a paper copy will break.
function prepareCards(paper: HTMLElement, height: number, warn: Warn) {
  for (const frame of paper.querySelectorAll<HTMLElement>(".chat-card")) {
    const card = frame.firstElementChild as HTMLElement;
    const alternate = frame.querySelector<HTMLElement>(
      ":scope > [data-card-alternate]",
    );
    if (!card || !alternate) continue;
    const original = Number(card.style.zoom) || 1;
    const scale = Math.min(
      original,
      (height - 36) / Math.max(1, card.offsetHeight),
      (frame.clientWidth - 1) / Math.max(1, card.offsetWidth),
    );
    const text = [card, ...card.querySelectorAll<HTMLElement>("div")].filter(
      (el) =>
        !el.closest(".formula") &&
        Array.from(el.childNodes).some(
          (n) => n instanceof Text && n.data.trim(),
        ),
    );
    const smallest = Math.min(
      ...text.map((el) => parseFloat(getComputedStyle(el).fontSize)),
    );
    const minScale = Math.max(0.6, Math.min(1, 9.34 / smallest));
    const clipped = [card, ...card.querySelectorAll<HTMLElement>("div")].some(
      (el) => el.clientWidth && el.scrollWidth > el.clientWidth + 2,
    );
    if (scale < minScale || clipped) {
      frame.replaceWith(...alternate.childNodes);
      warn(
        "A framed panel was reflowed into document blocks to keep its contents readable.",
      );
    } else {
      alternate.remove();
      card.style.zoom = String(scale);
      if (scale < original)
        warn("A framed panel was resized to fit the printable area.");
    }
  }
}

function fitEquations(
  paper: HTMLElement,
  height: number,
  minPt: number,
  warn: Warn,
) {
  for (const el of paper.querySelectorAll<HTMLElement>(".formula")) {
    const parent = el.parentElement!;
    const css = getComputedStyle(parent);
    const width =
      parent.clientWidth -
      parseFloat(css.paddingLeft) -
      parseFloat(css.paddingRight);
    if (width <= 0) continue;
    const maxHeight = height - (el.closest("td,th") ? 100 : 40);
    const size = parseFloat(getComputedStyle(el).fontSize) * 0.75;
    const floor = Math.min(1, Math.max(0.7, minPt / size));
    el.style.zoom = "1";
    const ratio = () =>
      Math.min(
        width / Math.max(1, el.scrollWidth),
        maxHeight / Math.max(1, el.offsetHeight),
      );
    if (ratio() >= 1) continue;
    // KaTeX emits indivisible bases separated at relation/binary operators.
    // Wrap these before shrinking, never split a fraction or matrix.
    if (
      el.scrollWidth > width &&
      el.querySelectorAll(".katex-html > .katex-base").length > 1
    )
      el.classList.add("wrap-math");
    if (ratio() >= 1) continue;
    const zoom = Math.max(floor, ratio() * 0.99);
    el.style.zoom = String(zoom);
    if (
      el.scrollWidth * zoom <= width + 2 &&
      el.offsetHeight * zoom <= maxHeight + 1
    ) {
      if (zoom < 1) el.dataset.scaled = String(zoom);
      continue;
    }
    const source =
      el.dataset.mathSource ||
      el.querySelector("annotation")?.textContent ||
      el.querySelector("math")?.outerHTML ||
      el.title;
    if (!source) continue;
    // The fallback must itself be splittable across sheets. Keeping a
    // multi-page MathML string inside an atomic formula would defeat reflow.
    const literal = document.createElement("span");
    literal.className = "equation-source";
    // Prefer row, cell and XML tag boundaries over breaking up numbers or
    // commands in the source. WBR introduces no characters into copied text.
    literal.append("[Equation source: ");
    const chunks = source.split(/(?<=\\\\)|(?<=&)|(?<=>)(?=<)/u);
    for (const [index, chunk] of chunks.entries()) {
      if (index) literal.append(document.createElement("wbr"));
      literal.append(chunk);
    }
    literal.append("]");
    el.replaceWith(literal);
    if (parent.matches(".equation")) parent.classList.add("source-block");
    warn(
      "An equation could not fit at a readable size. Its complete source is shown. Try landscape, a larger sheet or smaller margins.",
    );
  }
}

function prepareTables(paper: HTMLElement, height: number, warn: Warn) {
  for (const table of paper.querySelectorAll("table")) {
    const body = table.tBodies[0];
    if (!body) continue;
    const head = table.tHead?.offsetHeight || 0;
    const cells = Array.from(table.querySelectorAll("td,th")) as HTMLElement[];
    // Very wide tables and headers taller than a sheet cannot repeat as a
    // conventional grid. Keep every cell in row order with its column index.
    if (
      head > height * 0.4 ||
      cells.some((c) => c.clientWidth < 48 || c.scrollWidth > c.clientWidth + 2)
    ) {
      const container = document.createElement("div");
      container.className = "table-stack";
      for (const row of Array.from(table.rows)) {
        const line = document.createElement("div");
        line.className = "table-record";
        for (const cell of Array.from(row.cells)) {
          const part = document.createElement("div");
          part.className = "table-field";
          part.dataset.field =
            (cell.matches("th")
              ? "Header "
              : "Row " + (row.rowIndex + 1) + " · Cell ") +
            (cell.cellIndex + 1);
          part.append(...cell.childNodes);
          line.append(part);
        }
        container.append(line);
      }
      table.replaceWith(container);
      warn(
        "A table had too many narrow columns or a very tall header. Its cells are listed in row order.",
      );
      continue;
    }
    // Expand only oversized rowspan groups. Empty continuation cells preserve
    // the same column positions while allowing sheet breaks between rows.
    const rows = Array.from(body.rows);
    let end = 0,
      start = 0,
      used = 0;
    rows.forEach((row, i) => {
      used += row.offsetHeight;
      for (const cell of Array.from(row.cells))
        end = Math.max(end, cell.rowSpan ? i + cell.rowSpan : rows.length);
      if (i + 1 < end && i + 1 < rows.length) return;
      if (i > start && used + head > height - 60) {
        for (let j = start; j <= i; j++) {
          for (const cell of Array.from(rows[j].cells)) {
            const until = Math.min(
              i + 1,
              cell.rowSpan ? j + cell.rowSpan : i + 1,
            );
            if (until <= j + 1) continue;
            cell.rowSpan = 1;
            for (let k = j + 1; k < until; k++) {
              const continuation = copy(cell);
              continuation.classList.add("continued-cell");
              rows[k].insertBefore(
                continuation,
                rows[k].cells.item(cell.cellIndex),
              );
            }
          }
        }
        warn(
          "A merged table cell continues across pages. Its contents appear in the first row of the group.",
        );
      }
      start = i + 1;
      used = 0;
    });
  }
}

function prepare(paper: HTMLElement, warn: Warn, minPt: number) {
  const sheet = document.createElement("div");
  sheet.className = "page-sheet";
  paper.append(sheet);
  const css = getComputedStyle(sheet);
  const height =
    sheet.clientHeight -
    parseFloat(css.paddingTop) -
    parseFloat(css.paddingBottom) -
    5;
  sheet.remove();
  if (height <= 0) return;
  prepareCards(paper, height, warn);
  prepareTables(paper, height, warn);
  fitEquations(paper, height, minPt, warn);
  for (const image of paper.querySelectorAll<HTMLImageElement>("img")) {
    if (image.closest(".chat-card")) continue;
    const maxHeight = height - (image.closest("td,th") ? 120 : 72);
    if (image.offsetHeight > maxHeight)
      image.style.maxHeight = Math.max(1, maxHeight) + "px";
    if (
      image.naturalWidth > image.offsetWidth * 3 ||
      image.naturalHeight > image.offsetHeight * 3
    )
      warn(
        "A large illustration was reduced to the printable area. Check small labels before printing.",
      );
  }
}

function groups(paper: HTMLElement) {
  const parts: Part[] = [];
  for (const root of children(paper)) {
    if (!root.matches("section")) parts.push({ node: root });
    else
      children(root).forEach((node, i) =>
        parts.push({
          node,
          section: root,
          pageBreak: i === 0 && root.matches(".page-break"),
        }),
      );
  }
  const result: Part[][] = [];
  for (let i = 0; i < parts.length; i++) {
    const start = i;
    while (
      i + 1 < parts.length &&
      !parts[i + 1].pageBreak &&
      (parts[i].node.matches(heading) ||
        (parts[i].node.matches("p.caption") &&
          parts[i + 1].node.matches("table")))
    )
      i++;
    if (
      parts[i].node.matches(".illustration") &&
      parts[i + 1]?.node.matches("p.caption") &&
      !parts[i + 1].pageBreak
    )
      i++;
    result.push(parts.slice(start, i + 1));
  }
  return result;
}

// Binary search by measuring actual candidate fragments. The callback mounts
// its candidate each time. Zero means even the first unit did not fit.
function lastFit(n: number, test: (count: number) => boolean) {
  let lo = 0,
    hi = n;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (test(mid)) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

type Boundary = [Node, number];
function boundaries(root: Element, graphemes: boolean) {
  const points: Boundary[] = [];
  const segmenter = graphemes
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : undefined;
  function visit(parent: Element) {
    parent.childNodes.forEach((item, index) => {
      if (item instanceof Text) {
        if (segmenter) {
          for (const { index, segment } of segmenter.segment(item.data))
            points.push([item, index + segment.length]);
        } else {
          for (const match of item.data.matchAll(/\s+|[‐‑–—-]/gu))
            points.push([item, match.index + match[0].length]);
          points.push([item, item.length]);
        }
      } else if (item instanceof Element) {
        // Never cut KaTeX's accessibility tree, a math expression or a graphic.
        if (item.matches(".formula,math,img,svg,br"))
          points.push([parent, index + 1]);
        else visit(item);
      }
    });
  }
  visit(root);
  return points;
}

function splitText(node: HTMLElement, fits: Fits, fresh: boolean) {
  const source = node.cloneNode(true) as HTMLElement;
  const range = document.createRange();
  let points = boundaries(source, false);
  const render = (count: number) => {
    range.selectNodeContents(source);
    range.setEnd(...points[count - 1]);
    node.replaceChildren(range.cloneContents());
    return fits();
  };
  const line = parseFloat(getComputedStyle(node).lineHeight) || 0;
  let count = lastFit(points.length, render);
  if (!count && fresh) {
    points = boundaries(source, true);
    count = lastFit(points.length, render);
  }
  if (count) {
    render(count);
    const initialHeight = node.offsetHeight;
    const tail = copy(node);
    function remainder() {
      range.selectNodeContents(source);
      range.setStart(...points[count - 1]);
      tail.replaceChildren(range.cloneContents());
    }
    remainder();
    // Avoid a single orphan/widow line when the layout allows two on each side.
    if (line && initialHeight > 1.5 * line) {
      node.after(tail);
      const short = tail.offsetHeight < 1.5 * line;
      tail.remove();
      if (short && !fresh && initialHeight < 3.5 * line) {
        node.replaceChildren(...source.childNodes);
        return;
      }
      if (short) {
        const fewer = lastFit(
          count - 1,
          (n) => render(n) && node.offsetHeight < initialHeight - line / 2,
        );
        if (fewer) count = fewer;
        render(count);
        remainder();
      }
    }
    const useful = (n: HTMLElement) =>
      !!(n.textContent?.length || n.querySelector("img,br,math,.formula"));
    if (
      (fresh || node.offsetHeight >= 1.5 * line) &&
      useful(node) &&
      useful(tail)
    ) {
      node.style.marginBottom = "0";
      tail.style.marginTop = "0";
      return tail;
    }
  }
  node.replaceChildren(...source.childNodes);
}

function splitTable(table: HTMLTableElement, fits: Fits, fresh: boolean) {
  const body = table.tBodies[0];
  if (!body) return;
  const rows = Array.from(body.rows);
  // A group of rows joined by rowspan cannot be broken independently.
  const cuts: number[] = [];
  let end = 0;
  rows.forEach((row, i) => {
    for (const cell of Array.from(row.cells))
      end = Math.max(end, cell.rowSpan ? i + cell.rowSpan : rows.length);
    if (i + 1 >= end && i + 1 < rows.length) cuts.push(i + 1);
  });
  if (!rows.length || (!cuts.length && !fresh)) return;
  const count = lastFit(cuts.length, (n) => {
    body.replaceChildren(...rows.slice(0, cuts[n - 1]));
    return fits();
  });
  if (!count && !fresh) {
    body.replaceChildren(...rows);
    return;
  }
  const cut = cuts[Math.max(count - 1, 0)] ?? rows.length;
  body.replaceChildren(...rows.slice(0, cut));
  // Prefer continuing a long text cell to shrinking the entire row. Only split
  // unmerged rows, and preserve each column's width with empty continuation cells.
  let continuation: HTMLElement | undefined;
  if (!count && cut === 1) {
    const row = rows[0];
    const cells = Array.from(row.cells);
    const blanks = cells.map(copy);
    const rest = cells.map(copy);
    // Measure one column at a time. Otherwise a second long cell keeps
    // the row too tall even while testing the shortest possible first cell.
    row.replaceChildren(...blanks);
    for (const [i, cell] of cells.entries()) {
      blanks[i].replaceWith(cell);
      if (!fits()) {
        const remainder = split(cell, fits, fresh);
        if (remainder) {
          continuation ??= copy(row);
          rest[i] = remainder;
        }
      }
      cell.replaceWith(blanks[i]);
    }
    row.replaceChildren(...cells);
    continuation?.append(...rest);
  }
  if (!continuation && cut === rows.length) return;
  const tail = copy(table);
  // Repeat the complete (possibly multi-row) column header on each sheet.
  if (table.tHead) tail.append(table.tHead.cloneNode(true));
  const rest = copy(body);
  if (continuation) rest.append(continuation);
  rest.append(...rows.slice(cut));
  tail.append(rest);
  return tail;
}

function split(
  node: HTMLElement,
  fits: Fits,
  fresh: boolean,
): HTMLElement | undefined {
  if (
    node.matches("p,pre,.source-block") ||
    (node.matches("td,th,.table-field") && !node.children.length)
  )
    return splitText(node, fits, fresh);
  if (node instanceof HTMLTableElement) return splitTable(node, fits, fresh);
  if (
    !node.matches(
      "ol,ul,li,blockquote,td,th,.table-stack,.table-record,.table-field",
    )
  )
    return;
  const units = children(node);
  if (!units.length) return;
  const cuts = units
    .map((_, i) => i + 1)
    .filter(
      (i) =>
        i < units.length &&
        !units[i - 1].matches(heading) &&
        !(
          units[i - 1].matches(".illustration") && units[i].matches(".caption")
        ),
    );
  const count = lastFit(cuts.length, (n) => {
    node.replaceChildren(...units.slice(0, cuts[n - 1]));
    return fits();
  });
  const cut = count ? cuts[count - 1] : 0;
  const tail = copy(node);
  if (cut) {
    node.replaceChildren(...units.slice(0, cut));
    tail.append(...units.slice(cut));
  } else {
    const firstEnd = cuts[0] ?? units.length;
    node.replaceChildren(...units.slice(0, firstEnd));
    const remainder =
      firstEnd > 1 && units[firstEnd - 2].matches(".illustration")
        ? undefined
        : split(units[firstEnd - 1], fits, fresh);
    if (!remainder) {
      node.replaceChildren(...units);
      return;
    }
    tail.append(remainder, ...units.slice(firstEnd));
  }
  if (tail instanceof HTMLOListElement)
    tail.start = (node as HTMLOListElement).start + cut;
  if (tail.matches("li")) tail.classList.add("continued");
  return tail;
}

export function paginate(
  paper: HTMLElement,
  warn: Warn = () => {},
  minPt = 9,
): number {
  prepare(paper, warn, minPt);
  const batches = groups(paper);
  paper.replaceChildren();
  paper.classList.add("paginated");
  let body: HTMLElement,
    limit = 0;
  const owners = new WeakMap<HTMLElement, HTMLElement>();
  function nextPage() {
    const page = document.createElement("div");
    page.className = "page-sheet";
    page.dataset.page = String(paper.childElementCount + 1);
    body = document.createElement("div");
    body.className = "page-body";
    page.append(body);
    paper.append(page);
    body.style.height = "100%";
    // Reserve a small fraction for print layout rounding at any preview scale.
    limit = body.getBoundingClientRect().height * 0.997;
    body.style.removeProperty("height");
  }
  const fits = () => body.getBoundingClientRect().height <= limit;
  function append({ section, node }: Part) {
    if (!section) {
      body.append(node);
      return;
    }
    let wrapper = body.lastElementChild as HTMLElement | null;
    if (!wrapper || owners.get(wrapper) !== section) {
      wrapper = copy(section);
      owners.set(wrapper, section);
      body.append(wrapper);
    }
    wrapper.append(node);
  }
  function place(group: Part[]) {
    const occupied = body.childElementCount > 0;
    group.forEach(append);
    if (fits()) return;
    const last = group.at(-1)!;
    const tail = group.some(({ node }) => node.matches(".illustration"))
      ? undefined
      : split(last.node, fits, !occupied);
    if (!tail && occupied) {
      // Move the whole unit to the next sheet, including its heading(s).
      for (const { node } of group) {
        const parent = node.parentElement!;
        node.remove();
        if (parent !== body && !parent.childElementCount) parent.remove();
      }
      nextPage();
      return group;
    }
    if (!fits()) {
      // A grouped heading or caption can leave insufficient room for an
      // otherwise valid figure. Resize only the figure, never its siblings.
      const item =
        group.find(({ node }) => node.matches(".illustration"))?.node ??
        last.node;
      const fixed = item.querySelector<HTMLElement>('td [style*="height"]');
      const element = item.querySelector<HTMLElement>("img") ?? fixed ?? item;
      const graphic = element instanceof HTMLImageElement;
      const floor = graphic
        ? 0.65
        : Math.min(
            1,
            Math.max(
              0.62,
              9.34 / parseFloat(getComputedStyle(element).fontSize),
            ),
          );
      const scale =
        lastFit(100, (n) => {
          if (n / 100 < floor) return true;
          element.style.zoom = String(n / 100);
          return fits();
        }) / 100;
      if (
        scale >= floor &&
        !element.matches("table,.source-block,.chat-card") &&
        !element.querySelector(".formula")
      ) {
        element.style.zoom = String(scale);
        element.dataset.scaled = String(scale);
        warn(
          "A tall item was resized independently. Check its readability before printing.",
        );
      } else {
        element.style.removeProperty("zoom");
        // Preserve content and margins if a grouping rule alone prevented
        // the item from fitting. Place the heading on a separate sheet.
        if (group.length > 1 && !tail && !occupied) {
          const first = group[0];
          for (const { node } of group.slice(1)) {
            const parent = node.parentElement!;
            node.remove();
            if (parent !== body && !parent.childElementCount) parent.remove();
          }
          if (fits()) {
            nextPage();
            return group.slice(1);
          }
          group.slice(1).forEach(append);
          if (first.node.matches(heading)) first.node.style.marginTop = "0";
        }
      }
    }
    if (tail) {
      nextPage();
      return [{ section: last.section, node: tail }];
    }
  }
  nextPage();
  for (const batch of batches) {
    if (batch[0].pageBreak && body!.childElementCount) nextPage();
    let group: Part[] | undefined = batch;
    while (group) group = place(group);
  }
  for (const page of children(paper)) {
    const area = page.firstElementChild as HTMLElement;
    if (
      area.scrollWidth > area.clientWidth + 2 ||
      area.getBoundingClientRect().height > limit + 1
    ) {
      const issue =
        "Content on page " +
        page.dataset.page +
        " cannot fit at a readable size. Try larger paper, landscape, or narrower margins before printing.";
      paper.dataset.layoutError = issue;
      warn(issue);
    }
  }
  return paper.childElementCount;
}
