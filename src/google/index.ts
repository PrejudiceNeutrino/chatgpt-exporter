import type {
  ExportDocument,
  Format,
  GoogleOptions,
  Progress,
  Report,
} from "../model";
import { renderDocx } from "../render";
import { authorize, createDoc, json } from "./api";
import { describe, checkConversion, sourcePlan } from "./source";
import { appendix } from "../equations";
export { createFolder, listFolders } from "./api";

interface Element {
  paragraph?: {
    elements?: {
      textRun?: { content?: string };
      equation?: object;
      inlineObjectElement?: object;
    }[];
  };
  table?: { tableRows?: { tableCells?: { content?: Element[] }[] }[] };
}
type Snapshot = {
  documentStyle?: { documentFormat?: { documentMode?: string } };
  body?: { content?: Element[] };
};

function scan(elements: Element[]) {
  let text = "",
    images = 0,
    equations = 0;
  for (const block of elements) {
    for (const item of block.paragraph?.elements ?? []) {
      if (item.equation) equations++;
      if (item.inlineObjectElement) images++;
      text += item.textRun?.content ?? "";
    }
    for (const row of block.table?.tableRows ?? [])
      for (const cell of row.tableCells ?? []) {
        const sub = scan(cell.content ?? []);
        text += sub.text;
        images += sub.images;
        equations += sub.equations;
      }
  }
  return { text, images, equations };
}

export async function exportGoogle(
  doc: ExportDocument,
  format: Format,
  options: GoogleOptions,
  progress: Progress,
): Promise<Report<string>> {
  if (!doc.title.trim() || !doc.turns.length)
    throw new Error("Enter a title and select a response.");
  const description = describe(doc);
  progress("Authorizing Google Drive…");
  const request = await authorize();
  const warnings: string[] = [];
  const { sources, media } = description;
  const plan =
    options.mode === "source"
      ? sourcePlan(description, format.styles)
      : undefined;
  let blob: Blob | undefined;
  let equationImages = 0;
  if (plan) warnings.push(...plan.warnings);
  else {
    progress("Preparing DOCX for Google Drive…");
    // Keep private conversation identifiers out of the uploaded DOCX metadata.
    const input: ExportDocument = {
      ...doc,
      url: "",
      turns: doc.turns.map((t, i) => ({ ...t, id: String(i + 1) })),
    };
    if (sources.length)
      input.turns.push({
        id: "equation-sources",
        role: "assistant",
        warnings: [],
        blocks: appendix(sources),
      });
    const result = await renderDocx(input, format, "docs");
    blob = result.value;
    equationImages = result.equationImages;
    warnings.push(...result.warnings);
  }
  progress(plan ? "Creating Google Doc…" : "Importing DOCX into Google Docs…");
  const { api, url } = await createDoc(
    request,
    doc.title,
    options.folderId,
    blob,
  );
  const update = (requests: object[]) =>
    request(api + ":batchUpdate", json({ requests }));
  if (plan) {
    progress("Writing text and styles…");
    try {
      await update(plan.requests);
    } catch (error) {
      throw new Error(
        "The new Doc may be empty. Check " +
          url +
          " before retrying. " +
          (error instanceof Error ? error.message : ""),
      );
    }
  }
  if (options.pageless) {
    progress("Applying pageless layout…");
    try {
      await update([
        {
          updateDocumentStyle: {
            documentStyle: { documentFormat: { documentMode: "PAGELESS" } },
            fields: "documentFormat.documentMode",
          },
        },
      ]);
    } catch {
      // Read back the actual layout. Some accounts already default to pageless.
    }
  }
  progress("Checking the saved document…");
  let snapshot: Snapshot;
  try {
    const response = await request(
      api + "?fields=documentStyle(documentFormat),body(content)",
    );
    snapshot = await response.json();
    if (!snapshot.body?.content) throw new Error("Missing document body.");
  } catch {
    throw new Error(
      "Google created a document, but its contents could not be checked. Inspect " +
        url +
        " before retrying.",
    );
  }
  if (
    options.pageless &&
    snapshot.documentStyle?.documentFormat?.documentMode !== "PAGELESS"
  ) {
    warnings.push(
      "Pageless layout could not be confirmed. In the Doc choose File → Page setup → Pageless.",
    );
  }
  const saved = scan(snapshot.body.content);
  if (plan) {
    if (saved.text.replace(/\n$/, "") !== plan.text) {
      throw new Error(
        "The saved text differs from the selection. Review " +
          url +
          " before using it.",
      );
    }
  } else {
    if (!saved.text.trim() && !saved.images && !saved.equations)
      throw new Error(
        "Google returned an empty document. Inspect " +
          url +
          " and try source mode.",
      );
    checkConversion(description, saved.text, url);
    if (sources.length) {
      warnings.push(
        "Google reported " +
          saved.equations +
          " equation object(s) for " +
          sources.length +
          " expression(s). Check notation against the source appendix and test editability in Docs.",
      );
    }
    if (saved.images < media + equationImages)
      warnings.push(
        "Google reported " +
          saved.images +
          " inline object(s) for " +
          media +
          " original visual(s) and " +
          equationImages +
          " equation image(s). Check for missing visuals.",
      );
  }
  return { value: url, warnings: [...new Set(warnings)] };
}
