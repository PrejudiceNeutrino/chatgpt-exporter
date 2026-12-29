import type { MathNode, Media } from "../model";
import { mathSelector, equationElement } from "./math";
import { media } from "./media";

export interface CardPart {
  style: Record<string, string>;
  children?: (CardPart | string)[];
  visual?: MathNode | Media;
}
export interface PrintCard {
  root: CardPart;
  width: number;
  count: number;
}

// Keep layout and paint only. Never move source HTML, URLs or active controls
// into the privileged extension editor.
const properties = [
  "display",
  "boxSizing",
  "color",
  "backgroundColor",
  "borderRadius",
  "borderTop",
  "borderBottom",
  "borderLeft",
  "borderRight",
  "fontFamily",
  "fontSize",
  "fontWeight",
  "fontStyle",
  "lineHeight",
  "letterSpacing",
  "whiteSpace",
  "textAlign",
  "textTransform",
  "padding",
  "margin",
  "columnGap",
  "rowGap",
  "gridTemplateColumns",
  "gridColumn",
  "flexDirection",
  "flexWrap",
  "alignItems",
  "alignSelf",
  "justifyContent",
  "verticalAlign",
  "overflowWrap",
  "wordBreak",
  "objectFit",
] as const;

export function captureCard(el: Element): PrintCard | undefined {
  if (
    !el.matches("div,section,figure,article") ||
    el.matches(".markdown,.prose") ||
    el.parentElement?.closest("pre,table") ||
    el.querySelector(
      "pre,textarea,form,iframe,video,table,li,[data-message-author-role],[data-exporter-ignore]",
    )
  )
    return;
  const bounds = el.getBoundingClientRect();
  if (
    bounds.width < 130 ||
    bounds.height < 28 ||
    bounds.height > 1050 ||
    bounds.width > 1800
  )
    return;
  const css = getComputedStyle(el);
  const painted =
    css.backgroundColor !== "rgba(0, 0, 0, 0)" &&
    css.backgroundColor !== "transparent";
  const frame =
    parseFloat(css.borderTopWidth) > 0 || parseFloat(css.borderRadius) > 0;
  if (!frame || (!painted && !parseFloat(css.borderTopWidth))) return;
  if (
    el.querySelectorAll("*").length > 1000 ||
    el.scrollWidth > el.clientWidth + 2 ||
    el.scrollHeight > el.clientHeight + 2
  )
    return;

  let invalid = false;
  function part(node: Element): CardPart | undefined {
    if (
      node.matches(
        "script,style,noscript,template,input,select,:is(button,[role=button]):not(:has(img,canvas)),[hidden],[inert],.sr-only,[data-exporter-ignore]",
      )
    )
      return;
    const c = getComputedStyle(node);
    if (c.display === "none" || c.visibility === "hidden" || c.opacity === "0")
      return;
    const style: Record<string, string> = {};
    for (const key of properties)
      if (c[key] && !c[key].includes("url(")) style[key] = c[key];
    if (c.display !== "inline" && c.width.endsWith("px")) style.width = c.width;
    if (parseFloat(c.borderRadius) && ["hidden", "clip"].includes(c.overflow))
      style.overflow = "clip";
    if (node === el) style.margin = "0";
    if (node.matches(mathSelector)) {
      const visual = equationElement(node, () => {});
      if (!visual.tex && !visual.mathml) invalid = true;
      return { style, visual };
    }
    if (node.matches("img,svg,canvas")) {
      const visual = media(node, () => {});
      if (!visual) invalid = true;
      style.height = c.height;
      return { style, visual };
    }
    if (node.matches('[aria-hidden="true"]')) return;
    if (node.matches("br"))
      return { style: { whiteSpace: "pre" }, children: ["\n"] };
    const children: (CardPart | string)[] = [];
    for (const child of node.childNodes) {
      if (child instanceof Text) children.push(child.data);
      else if (child instanceof Element) {
        const nested = part(child);
        if (nested) children.push(nested);
      }
    }
    return { style, children };
  }
  const root = part(el);
  if (invalid || !root) return;
  if (!painted) {
    for (let parent = el.parentElement; parent; parent = parent.parentElement) {
      const bg = getComputedStyle(parent).backgroundColor;
      if (bg !== "rgba(0, 0, 0, 0)") {
        root.style.backgroundColor = bg;
        break;
      }
    }
  }
  return { root, width: bounds.width, count: 0 };
}
