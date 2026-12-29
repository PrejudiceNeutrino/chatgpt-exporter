import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import type { ExportDocument, GoogleOptions } from "../src/model";
import { exportGoogle, createFolder, listFolders } from "../src/google";
import { authorize, createDoc } from "../src/google/api";
import { defaultFormat } from "../src/presets";

const scope = "https://www.googleapis.com/auth/drive.file";
const sample: ExportDocument = {
  title: "Orbit",
  url: "https://chatgpt.com/c/private-id",
  capturedAt: "2026-02-01T00:00:00Z",
  turns: [
    {
      role: "assistant",
      id: "private-turn-id",
      warnings: [],
      blocks: [{ type: "math", tex: "x^2", display: true }],
    },
  ],
};
const format = defaultFormat();
const source: GoogleOptions = {
  mode: "source",
  folderId: "folder_1",
  pageless: true,
};
const convert: GoogleOptions = { mode: "convert", pageless: false };
const run = (options = source) =>
  exportGoogle(sample, format, options, vi.fn());

const send = vi.fn<typeof fetch>();
const token = vi.fn(async () => ({
  token: "ephemeral",
  grantedScopes: [scope],
}));
const clear = vi.fn(async () => {});
const chromeMock = {
  runtime: { getManifest: vi.fn(() => ({ oauth2: { client_id: "test" } })) },
  identity: { getAuthToken: token, removeCachedAuthToken: clear },
};
const newFile = () =>
  Response.json({
    id: "document-1",
    mimeType: "application/vnd.google-apps.document",
  });
const saved = (text: string, mode = "PAGELESS") =>
  Response.json({
    documentStyle: { documentFormat: { documentMode: mode } },
    body: {
      content: [
        { paragraph: { elements: [{ textRun: { content: text + "\n" } }] } },
      ],
    },
  });
const body = (index: number) =>
  JSON.parse(String(send.mock.calls[index][1]?.body));
function bytes(blob: Blob): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

beforeEach(() => {
  send.mockReset();
  vi.stubGlobal("fetch", send);
  vi.stubGlobal("chrome", chromeMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it("requires configured, interactive drive.file consent before transmitting anything", async () => {
  chromeMock.runtime.getManifest.mockReturnValueOnce({
    oauth2: { client_id: "" },
  });
  await expect(run()).rejects.toThrow(/GOOGLE_CLIENT_ID/);
  token.mockRejectedValueOnce(new Error("denied"));
  await expect(run()).rejects.toThrow(/sign-in/);
  token.mockResolvedValueOnce({ token: "fake", grantedScopes: [] });
  await expect(run()).rejects.toThrow(/Grant access/);
  expect(send).not.toHaveBeenCalled();
});
it("uses scoped folder creation and paginated writable folder selection", async () => {
  send
    .mockResolvedValueOnce(Response.json({ id: "f", name: "Notes" }))
    .mockResolvedValueOnce(Response.json({ files: [], nextPageToken: "A+B" }))
    .mockResolvedValueOnce(
      Response.json({
        files: [
          { name: "Notes", id: "f", capabilities: { canAddChildren: true } },
          { name: "skip", id: "s", capabilities: { canAddChildren: false } },
        ],
      }),
    );
  expect(await createFolder(" Notes ")).toEqual({ id: "f", name: "Notes" });
  expect(body(0)).toEqual({
    mimeType: "application/vnd.google-apps.folder",
    name: "Notes",
  });
  expect(await listFolders()).toEqual([{ name: "Notes", id: "f" }]);
  expect(send.mock.calls[2][0]).toContain("pageToken=A%2BB");
});
it("creates one native Doc in the chosen folder, writes styled text, applies pageless and validates the saved result", async () => {
  send
    .mockResolvedValueOnce(newFile())
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(saved("Orbit\n\\[x^2\\]"));
  const result = await run();
  expect(result.value).toBe(
    "https://docs.google.com/document/d/document-1/edit",
  );
  expect(token).toHaveBeenCalledWith({ interactive: true, scopes: [scope] });
  expect(body(0)).toEqual({
    name: "Orbit",
    mimeType: "application/vnd.google-apps.document",
    parents: ["folder_1"],
  });
  expect(body(1).requests[0].insertText.text).toBe("Orbit\n\\[x^2\\]");
  expect(body(2).requests[0].updateDocumentStyle).toEqual({
    documentStyle: { documentFormat: { documentMode: "PAGELESS" } },
    fields: "documentFormat.documentMode",
  });
  expect(send.mock.calls[3][0]).toContain(
    "https://docs.googleapis.com/v1/documents/document-1?",
  );
  expect(result.warnings.join()).not.toMatch(/Pageless/);
  for (const [url, init] of send.mock.calls) {
    expect(String(url)).not.toContain("ephemeral");
    expect(init?.redirect).toBe("error");
    expect(new Headers(init?.headers).get("Authorization")).toBe(
      "Bearer ephemeral",
    );
  }
});
it("warns if Google responds successfully but does not confirm pageless mode", async () => {
  send
    .mockResolvedValueOnce(newFile())
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(saved("Orbit\n\\[x^2\\]", "PAGES"));
  expect((await run()).warnings.join()).toContain("Pageless");
});
it("invalidates rejected tokens without replaying writes or exposing error bodies", async () => {
  send.mockResolvedValueOnce(
    new Response("should never be shown", { status: 401 }),
  );
  await expect(run()).rejects.toThrow(
    "Google 401. Google authorization expired. Please sign in again.",
  );
  expect(clear).toHaveBeenCalledWith({ token: "ephemeral" });
  expect(send).toHaveBeenCalledTimes(1);
});
it("sanitizes malformed Drive responses and stops on a pagination loop", async () => {
  send.mockResolvedValueOnce(new Response("Sensitive response"));
  await expect(run()).rejects.toThrow(
    "Google returned an unreadable response. Check Drive before retrying.",
  );
  send
    .mockResolvedValueOnce(Response.json({ nextPageToken: "same" }))
    .mockResolvedValueOnce(Response.json({ nextPageToken: "same" }));
  await expect(listFolders()).rejects.toThrow(/repeated folder page/);
  expect(send).toHaveBeenCalledTimes(3);
});
it("does not treat a failed batch or a mismatched source readback as a successful export", async () => {
  send
    .mockResolvedValueOnce(newFile())
    .mockResolvedValueOnce(new Response("", { status: 403 }));
  await expect(run()).rejects.toThrow(/document-1\/edit.*403/);
  send
    .mockResolvedValueOnce(newFile())
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(saved("missing math"));
  await expect(run()).rejects.toThrow(/differs/);
});
it("uploads the generated Word package, retaining a visible source appendix even if zero equations return", async () => {
  send
    .mockResolvedValueOnce(newFile())
    .mockResolvedValueOnce(saved("Orbit\nEquation sources\n[1] \\[x^2\\]"));
  const report = await run(convert);
  expect(report.warnings.join()).toContain("0 equation object(s) for 1");
  expect(report.warnings.join()).toContain("missing or flattened");
  expect(send.mock.calls[0][0]).toContain("uploadType=multipart");
  const blob = send.mock.calls[0][1]?.body as Blob;
  expect(blob.type).toContain("multipart/related");
  const payload = await bytes(blob);
  const start = payload.findIndex(
    (v, i) =>
      v === 80 &&
      payload[i + 1] === 75 &&
      payload[i + 2] === 3 &&
      payload[i + 3] === 4,
  );
  expect(start).toBeGreaterThan(0);
  expect(strFromU8(payload.slice(0, start))).toContain(
    "application/vnd.google-apps.document",
  );
  const files = unzipSync(payload.slice(start));
  expect(strFromU8(files["customXml/item1.xml"])).not.toContain("private-");
  const xml = strFromU8(files["word/document.xml"]);
  expect(xml).toContain("Equation sources");
  expect(xml).toContain("[1] \\[x^2\\]");
  expect(xml).toContain("<m:oMath");
});
it("retains the recovery URL and only the status code on a failed readback", async () => {
  send
    .mockResolvedValueOnce(newFile())
    .mockResolvedValueOnce(new Response("sensitive", { status: 403 }));
  await expect(run(convert)).rejects.toThrow(
    /document-1\/edit before retrying\. Google 403\.$/,
  );
  expect(send).toHaveBeenCalledTimes(2);
});
it("rejects an unreadable document after creation with its recovery URL", async () => {
  send
    .mockResolvedValueOnce(newFile())
    .mockResolvedValueOnce(Response.json({ body: { content: "sensitive" } }));
  await expect(run(convert)).rejects.toThrow(
    /could not be checked.*document-1\/edit before retrying\.$/,
  );
  expect(send).toHaveBeenCalledTimes(2);
});
it("excludes deliberate source fallbacks from the expected native object count", async () => {
  const tex = "\\begin{matrix}a&b\\end{matrix}";
  const input: ExportDocument = {
    ...sample,
    turns: [
      { ...sample.turns[0], blocks: [{ type: "math", tex, display: true }] },
    ],
  };
  send
    .mockResolvedValueOnce(newFile())
    .mockResolvedValueOnce(
      saved(
        "Orbit\n[Equation source: " +
          tex +
          "]\nEquation sources\n[1] \\[" +
          tex +
          "\\]",
      ),
    );
  const report = await exportGoogle(
    input,
    { ...format, equationFallback: "source" },
    convert,
    vi.fn(),
  );
  const warnings = report.warnings.join(" ");
  expect(warnings).toContain("source is visible");
  expect(warnings).toContain("0 equation object(s) for 1");
  expect(warnings).not.toMatch(
    /missing or flattened|additional body text|inline source could not/,
  );
});
it("rejects missing sources even when an equation object is reported", async () => {
  send.mockResolvedValueOnce(newFile()).mockResolvedValueOnce(
    Response.json({
      body: { content: [{ paragraph: { elements: [{ equation: {} }] } }] },
    }),
  );
  await expect(run(convert)).rejects.toThrow(/1 equation source/);
});
it("rejects a non-Google resumable URL before any file bytes or authorization can reach it", async () => {
  const request = await authorize();
  send.mockResolvedValueOnce(
    new Response(null, {
      headers: { Location: "https://example.org/?upload_id=foo" },
    }),
  );
  await expect(
    createDoc(request, "Large", undefined, new Blob([new Uint8Array(5000001)])),
  ).rejects.toThrow(/upload session/);
  expect(send).toHaveBeenCalledTimes(1);
});
it("uses a single binary PUT for a large Google Drive upload", async () => {
  const request = await authorize();
  const endpoint =
    "https://www.googleapis.com/upload/drive/v3/files?upload_id=test";
  const blob = new Blob([new Uint8Array(5000001)]);
  send
    .mockResolvedValueOnce(
      new Response(null, { headers: { Location: endpoint } }),
    )
    .mockResolvedValueOnce(newFile());
  await createDoc(request, "Large", "folder", blob);
  expect(body(0)).toMatchObject({ parents: ["folder"], name: "Large" });
  expect(send.mock.calls[1][0]).toBe(endpoint);
  expect(send.mock.calls[1][1]).toMatchObject({ method: "PUT", body: blob });
});
it("counts equations in tables but never infers editability from their presence", async () => {
  send.mockResolvedValueOnce(newFile()).mockResolvedValueOnce(
    Response.json({
      body: {
        content: [
          {
            table: {
              tableRows: [
                {
                  tableCells: [
                    {
                      content: [
                        { paragraph: { elements: [{ equation: {} }] } },
                      ],
                    },
                  ],
                },
              ],
            },
          },
          {
            paragraph: {
              elements: [
                { textRun: { content: "Orbit\nEquation sources\n[1] \\[x" } },
                { textRun: { content: "^2\\]\n" } },
              ],
            },
          },
        ],
      },
    }),
  );
  const report = await run(convert);
  expect(report.warnings.join()).toMatch(
    /1 equation object\(s\) for 1.*test editability/,
  );
});
it("rejects a matching expression outside the appendix or a changed equation source", async () => {
  for (const text of [
    "Orbit\n[1] \\[x^2\\]\nEquation sources",
    "Orbit\nEquation sources\n[1] \\[x^2\\] changed",
  ]) {
    send.mockResolvedValueOnce(newFile()).mockResolvedValueOnce(saved(text));
    await expect(run(convert)).rejects.toThrow(/1 equation source/);
  }
});
it("rejects a title-only result for an imported document with body text", async () => {
  const plain: ExportDocument = {
    ...sample,
    turns: [
      {
        ...sample.turns[0],
        blocks: [
          {
            type: "paragraph",
            children: [{ type: "text", text: "Solar orbit" }],
          },
        ],
      },
    ],
  };
  send.mockResolvedValueOnce(newFile()).mockResolvedValueOnce(saved("Orbit"));
  await expect(exportGoogle(plain, format, convert, vi.fn())).rejects.toThrow(
    /lost or changed/,
  );
});
