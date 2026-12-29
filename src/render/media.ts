import { strToU8 } from "fflate";
import { sanitizeSvg } from "../extract/markup";
import type { Media } from "../model";
import { drawing, escapeXml as x } from "./xml";

type Embed = (extension: string, data: Uint8Array) => string;

// A DrawingML SVG reference supplements a PNG for pre-2016 readers and importers.
export async function picture(
  media: Media,
  id: number,
  maxWidth: number,
  maxHeight: number,
  embed: Embed,
) {
  const svg = media.kind === "svg" ? sanitizeSvg(media.data) : "";
  const source = svg
    ? "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg)
    : media.data;
  if (
    !svg &&
    !/^data:image\/(png|jpe?g|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(source)
  )
    throw Error("Invalid image");
  const image = new Image();
  image.src = source;
  await image.decode();
  const width = media.width || image.naturalWidth,
    height = media.height || image.naturalHeight;
  if (
    !width ||
    !height ||
    !Number.isFinite(width + height) ||
    width < 0 ||
    height < 0
  )
    throw Error("Invalid dimensions");
  const scale = Math.min(1, maxWidth / width, maxHeight / height);
  const cx = Math.max(1, Math.round(width * 9525 * scale)),
    cy = Math.max(1, Math.round(height * 9525 * scale));
  let raster = source;
  if (svg || !/^data:image\/(png|jpe?g);/i.test(source)) {
    const canvas = document.createElement("canvas");
    const multiplier = Math.min(
      2,
      4096 / Math.max(width, height),
      Math.sqrt(8_000_000 / (width * height)),
    );
    canvas.width = Math.max(1, Math.round(width * multiplier));
    canvas.height = Math.max(1, Math.round(height * multiplier));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error("Canvas unavailable");
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    raster = canvas.toDataURL("image/png");
  }
  const bytes = Uint8Array.from(atob(raster.split(",")[1]), (c) =>
    c.charCodeAt(0),
  );
  const fallback = embed(
    /^data:image\/jpe?g/i.test(raster) ? "jpeg" : "png",
    bytes,
  );
  const vector = svg
    ? `<a:extLst><a:ext uri="{96DAC541-7B7A-43D3-8B79-37D633B846F1}"><asvg:svgBlip xmlns:asvg="http://schemas.microsoft.com/office/drawing/2016/SVG/main" r:embed="${embed("svg", strToU8(svg))}"/></a:ext></a:extLst>`
    : "";
  const name = x(media.alt || "Illustration");
  return `<w:r><w:drawing><wp:inline>
  <wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Figure ${id}" descr="${name}"/>
  <wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>
  <a:graphic><a:graphicData uri="${drawing}/picture"><pic:pic>
   <pic:nvPicPr><pic:cNvPr id="${id}" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr>
   <pic:blipFill><a:blip r:embed="${fallback}">${vector}</a:blip><a:stretch><a:fillRect/></a:stretch></pic:blipFill>
   <pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>
  </pic:pic></a:graphicData></a:graphic>
 </wp:inline></w:drawing></w:r>`;
}
