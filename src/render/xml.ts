// XML 1.0 forbids most C0 controls and isolated UTF-16 surrogates.
export function escapeXml(value: string) {
  return value
    .replace(/[^\t\n\r\x20-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "�")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("\r", "&#13;");
}
export const office = "http://schemas.openxmlformats.org/officeDocument/2006";
export const wp =
  "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
export const pkg = "http://schemas.openxmlformats.org/package/2006";
export const drawing = "http://schemas.openxmlformats.org/drawingml/2006";
export function relationships(entries: string[]) {
  return `<Relationships xmlns="${pkg}/relationships">${entries.join("")}</Relationships>`;
}
export function relation(
  id: string,
  type: string,
  target: string,
  external = false,
) {
  return `<Relationship Id="${id}" Type="${office}/relationships/${type}" Target="${escapeXml(target)}"${external ? ' TargetMode="External"' : ""}/>`;
}
