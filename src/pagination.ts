// This operates on a mounted, disposable copy. All dimensions come from the
// browser after font and image loading, using the exact print column width.
type Fits = () => boolean;
type Part = { node: HTMLElement; section?: HTMLElement; pageBreak?: boolean };
const heading = "h1,h2,h3,h4,h5,h6";
const children = (node: Element) => Array.from(node.children) as HTMLElement[];
const copy = (node: HTMLElement) => node.cloneNode(false) as HTMLElement;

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
    if (line && initialHeight > 3.5 * line) {
      node.after(tail);
      const short = tail.offsetHeight < 1.5 * line;
      tail.remove();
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
    for (const cell of Array.from(row.cells)) {
      const remainder = split(cell, fits, fresh);
      if (!remainder) continue;
      continuation = copy(row);
      for (const c of Array.from(row.cells))
        continuation.append(c === cell ? remainder : copy(c));
      break;
    }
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
  if (node.matches("p,pre")) return splitText(node, fits, fresh);
  if (node instanceof HTMLTableElement) return splitTable(node, fits, fresh);
  if (!node.matches("ol,ul,li,blockquote,td,th")) return;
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

export function paginate(paper: HTMLElement): number {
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
      // An indivisible element (e.g. a very tall matrix or merged row) is
      // larger than an empty printable area. Scale that page only.
      const scale = lastFit(100, (n) => {
        body.style.zoom = String(n / 100);
        return fits();
      });
      body.style.zoom = String(Math.max(1, scale) / 100);
      body.dataset.scaled = "true";
    }
    if (tail) {
      nextPage();
      return [{ section: last.section, node: tail }];
    }
  }
  nextPage();
  for (const batch of batches) {
    if ((batch[0].pageBreak || body!.dataset.scaled) && body!.childElementCount)
      nextPage();
    let group: Part[] | undefined = batch;
    while (group) group = place(group);
  }
  return paper.childElementCount;
}
