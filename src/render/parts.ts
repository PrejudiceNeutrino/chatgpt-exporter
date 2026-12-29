import {
  categories,
  type Format,
  type Category,
  type Typography,
} from "../model";
import { escapeXml as x, office, pkg, wp } from "./xml";

export const contentTypes = `<Types xmlns="${pkg}/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Default Extension="svg" ContentType="image/svg+xml"/>
<Default Extension="png" ContentType="image/png"/>
<Default Extension="jpeg" ContentType="image/jpeg"/>
<Override PartName="/customXml/itemProps1.xml" ContentType="application/vnd.openxmlformats-officedocument.customXmlProperties+xml"/>
${["document", "styles", "settings", "numbering"].map((file) => `<Override PartName="/word/${file}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${file === "document" ? "document.main" : file}+xml"/>`).join("")}
</Types>`;

export function dimensions({ page }: Format) {
  const [w, h] = {
    A4: [210, 297],
    Letter: [215.9, 279.4],
    Legal: [215.9, 355.6],
  }[page.size];
  const twips = (mm: number) => Math.round((mm * 1440) / 25.4);
  const width = twips(page.landscape ? h : w),
    height = twips(page.landscape ? w : h),
    margin = twips(page.margin);
  return {
    width: (width - margin * 2) / 15,
    height: (height - margin * 2) / 15,
    xml: `<w:sectPr><w:pgSz w:w="${width}" w:h="${height}" w:orient="${page.landscape ? "landscape" : "portrait"}"/><w:pgMar w:top="${margin}" w:right="${margin}" w:bottom="${margin}" w:left="${margin}" w:header="240" w:footer="240" w:gutter="0"/></w:sectPr>`,
  };
}
export function settings(format: Format) {
  return `<w:settings xmlns:w="${wp}" xmlns:m="${office}/math"><w:view w:val="${format.webLayout ? "web" : "print"}"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat><m:mathPr><m:mathFont m:val="Cambria Math"/></m:mathPr></w:settings>`;
}

export const styleId = (category: Category) =>
  category === "body"
    ? "Normal"
    : category === "title"
      ? "Title"
      : category.startsWith("h")
        ? "Heading" + category[1]
        : "Exporter" + category;
export function runProps(
  t: Typography,
  bold = false,
  italic = false,
  underline = false,
  strike = false,
  script?: "sub" | "sup",
) {
  const font = x(t.font);
  return `<w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}"/>${bold || t.weight >= 600 ? "<w:b/>" : ""}${italic ? "<w:i/>" : ""}${strike ? "<w:strike/>" : ""}<w:color w:val="${x(t.color.slice(1))}"/><w:sz w:val="${Math.round(2 * t.size)}"/>${underline ? '<w:u w:val="single"/>' : ""}${script ? `<w:vertAlign w:val="${script === "sup" ? "superscript" : "subscript"}"/>` : ""}</w:rPr>`;
}
export function styles(format: Format) {
  const definitions = categories
    .map((category) => {
      const t = format.styles[category],
        id = styleId(category),
        heading = category.startsWith("h");
      const name = heading ? "heading " + category[1] : id;
      return `<w:style w:type="paragraph" w:styleId="${id}"${category === "body" ? ' w:default="1"' : ""}>
 <w:name w:val="${name}"/><w:qFormat/><w:pPr>
 ${heading || category === "title" ? "<w:keepNext/>" : ""}
 <w:spacing w:before="${Math.round(t.before * 20)}" w:after="${Math.round(t.after * 20)}" w:line="${Math.round(t.line * 240)}" w:lineRule="auto"/>
 <w:jc w:val="${t.align === "justify" ? "both" : t.align}"/>
 ${heading ? `<w:outlineLvl w:val="${Number(category[1]) - 1}"/>` : ""}
 </w:pPr>${runProps(t)}</w:style>`;
    })
    .join("");
  return `<w:styles xmlns:w="${wp}">${definitions}</w:styles>`;
}
export function numbering(instances: string[]) {
  const definitions = [false, true]
    .map((ordered, id) => {
      const levels = Array.from(
        { length: 9 },
        (_, i) =>
          `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${ordered ? "decimal" : "bullet"}"/><w:lvlText w:val="${ordered ? "%" + (i + 1) + "." : ["•", "○", "▪"][i % 3]}"/><w:lvlJc w:val="left"/><w:pPr><w:tabs><w:tab w:val="num" w:pos="${(i + 1) * 360}"/></w:tabs><w:ind w:left="${(i + 1) * 360}" w:hanging="300"/></w:pPr></w:lvl>`,
      ).join("");
      return `<w:abstractNum w:abstractNumId="${id}"><w:multiLevelType w:val="multilevel"/>${levels}</w:abstractNum>`;
    })
    .join("");
  return `<w:numbering xmlns:w="${wp}">${definitions}${instances.join("")}</w:numbering>`;
}
export function listDefinition(
  id: number,
  ordered: boolean,
  level: number,
  start: number,
) {
  return `<w:num w:numId="${id}"><w:abstractNumId w:val="${ordered ? 1 : 0}"/><w:lvlOverride w:ilvl="${level}"><w:startOverride w:val="${Math.trunc(start)}"/></w:lvlOverride></w:num>`;
}
