// Print the mounted answer in place so the browser can paint cross-origin
// images without reading pixels or requesting any new host permissions.
export function printChat(answer: Element) {
  if (
    !answer.isConnected ||
    answer.matches("html,body,main") ||
    answer.querySelector(
      '[data-message-author-role="user"],[data-turn=user],.user-message-bubble,form,textarea,[contenteditable=true]',
    )
  )
    return false;
  const path: Element[] = [];
  for (let node = answer.parentElement; node; node = node.parentElement)
    path.push(node);
  const background =
    [answer, ...path]
      .map((el) => getComputedStyle(el).backgroundColor)
      .find((color) => color !== "rgba(0, 0, 0, 0)") ?? "white";
  const style = document.createElement("style");
  const marker = "data-print-" + crypto.randomUUID();
  const ancestor = "[" + marker + "]";
  const target = "[" + marker + "-answer]";
  style.textContent = `@media print {
    ${ancestor} > :not(${ancestor},${target}),
    ${target} :is([data-exporter-ignore],button:not(:has(img,canvas)),[role=toolbar],nav,script,video,iframe) { display:none!important }
    ${ancestor}::before,${ancestor}::after {content:none!important}
    ${ancestor},${target} {
      display:block!important;position:static!important;transform:none!important;
      overflow:visible!important;contain:none!important;content-visibility:visible!important;
      height:auto!important;min-height:0!important;max-height:none!important;
      width:auto!important;max-width:none!important;padding:0!important;margin:0!important;
      box-shadow:none!important;border:0!important;
    }
    ${target},${target} * {print-color-adjust:exact!important}
    ${target} :is(pre,figure,img,svg,canvas,.katex-display,[class*="rounded"]) {break-inside:avoid}
    ${target} :is(img,svg,canvas) {max-width:100%!important}
    ${target} pre {white-space:pre-wrap!important;overflow-wrap:anywhere;overflow:clip!important}
    ${target} :is([class*="rounded"],[style*="border-radius"]):has(pre,code) {overflow:clip!important}
    ${target} {padding:12px!important;background-color:${background}!important}
  }`;
  function restore() {
    style.remove();
    for (const node of path) node.removeAttribute(marker);
    answer.removeAttribute(marker + "-answer");
    window.removeEventListener("afterprint", restore);
  }
  for (const node of path) node.setAttribute(marker, "");
  answer.setAttribute(marker + "-answer", "");
  document.head.append(style);
  window.addEventListener("afterprint", restore);
  try {
    if (!style.sheet) return false;
    window.print();
    return true;
  } finally {
    restore();
  }
}
