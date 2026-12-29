import { Sidebar } from "./sidebar";
import { usePageView } from "./page-view";
import { useEffect, useState, useMemo } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUpRight,
  ChevronRight,
  FileText,
  Download,
  Printer,
  FolderPlus,
  RefreshCw,
  ShieldCheck,
  LoaderCircle,
  CheckCircle2,
} from "lucide-react";
import { equationLabel } from "./native-math";
import { extractDocument } from "./extract";
import sample from "../tests/fixtures/science.html?raw";
import {
  type Snapshot,
  selectTurns,
  paperSize,
  responsePairs,
  destinations,
} from "./presets";
import { usePrefs, download } from "./prefs";
import { Check, Settings, Preset } from "./settings";
import { Preview } from "./preview";
import { renderDocx } from "./render";
import { exportGoogle, listFolders, createFolder } from "./google";
import { appendix, equationSources } from "./equations";
import type { Block, ExportDocument } from "./model";
import "./ui.css";
import "./editor.css";
function excerpt(blocks: Block[], limit = 100): string {
  const text = blocks
    .map((b) => {
      switch (b.type) {
        case "code":
          return b.text;
        case "math":
          return equationLabel(b);
        case "list":
          return excerpt(b.items.flat());
        case "quote":
          return excerpt(b.blocks);
        case "media":
          return b.alt;
        case "table":
          return "Table";
        case "rule":
          return "";
        default:
          return b.children
            .map((n) =>
              n.type === "text"
                ? n.text
                : n.type === "math"
                  ? equationLabel(n)
                  : "",
            )
            .join("");
      }
    })
    .join(" ")
    .trim();
  if (text.length <= limit) return text;
  const prefix = text
    .slice(0, limit)
    .replace(/[\uD800-\uDBFF]$/, "")
    .trimEnd();
  const clipped =
    /\S/.test(text[limit]) && /\S/.test(text[limit - 1])
      ? prefix.replace(/\s+\S{1,15}$/, "")
      : prefix;
  return clipped + "\u2026";
}
function snippet(blocks: Block[], fallback: string) {
  const text = excerpt(blocks);
  if (!text.endsWith("\u2026")) return text || fallback;
  return (
    <>
      <span className="excerpt-fade">{text.slice(0, -1)}</span>
      <strong className="excerpt-end">{"\u2026"}</strong>
    </>
  );
}

async function receive(): Promise<Snapshot> {
  if (location.hash === "#sample") {
    const source = new DOMParser().parseFromString(sample, "text/html");
    return {
      doc: { ...extractDocument(source), url: "https://chatgpt.com/" },
      destination: "Google Docs",
    };
  }
  const [id, key] = location.hash.slice(1).split("/");
  history.replaceState(null, "", location.pathname);
  if (id && key) {
    const snapshot = await chrome.tabs.sendMessage(+id, {
      type: "snapshot",
      key,
    });
    if (snapshot) return { ...snapshot, sourceTab: +id };
  }
  throw Error("No capture");
}
const configured = !!chrome.runtime.getManifest().oauth2?.client_id;
function Editor({ snapshot }: { snapshot: Snapshot }) {
  const { prefs, save, ready, error } = usePrefs();
  const { focus, selection } = snapshot;
  const [doc, setDoc] = useState(snapshot.doc);
  const [pageBreaks, setPageBreaks] = useState<string[]>([]);
  const [layoutNotes, setLayoutNotes] = useState<string[]>([]);
  const [pages, setPages] = useState(0);
  const responses = useMemo(() => responsePairs(doc), [doc]);
  const all = responses.map(({ response }) => response.id);
  const [ids, pick] = useState(focus ? [focus] : all);
  const [range, useRange] = useState(!!selection);
  const [prompts, include] = useState<boolean>();
  const [destination, choose] = useState(snapshot.destination);
  const [title, rename] = useState(doc.title.slice(0, 220));
  const [folders, load] = useState<{ id: string; name: string }[]>([]);
  const [folderId, folder] = useState("");
  const [newName, name] = useState("");
  const [progress, busy] = useState("");
  const [failure, fail] = useState("");
  const [warnings, warn] = useState<string[]>([]);
  const [success, done] = useState("");
  const [url, link] = useState("");

  const [sourceList, showSources] = useState(false);
  useEffect(() => {
    if (ready && focus)
      document
        .querySelector(".choices label:has(:checked)")
        ?.scrollIntoView({ block: "nearest" });
  }, [ready, focus]);
  async function selectResponses(next: string[]) {
    if (
      doc === snapshot.doc &&
      snapshot.expandKey &&
      next.some((id) => id !== focus)
    ) {
      await task("Loading responses...", async () => {
        const expanded: ExportDocument | undefined = await chrome.tabs
          .sendMessage(snapshot.sourceTab!, {
            type: "expand",
            key: snapshot.expandKey,
          })
          .catch(() => null);
        if (
          !expanded ||
          expanded.turns.length !== doc.turns.length ||
          expanded.turns.some(
            (t, i) => t.id !== doc.turns[i].id || t.role !== doc.turns[i].role,
          )
        )
          throw Error(
            "The chat changed, expired or is too large. Return to ChatGPT and use Choose responses.",
          );
        // Preserve the original clicked turn and prompt if the page is still streaming.
        const captured = new Map(
          selectTurns(snapshot.doc, focus ? [focus] : [], true).map((turn) => [
            turn.id,
            turn,
          ]),
        );
        setDoc({
          ...doc,
          turns: expanded.turns.map((t) => captured.get(t.id) ?? t),
        });
        pick(next);
      });
    } else pick(next);
  }
  const prompt =
    prompts ?? !(ids.length === 1 ? prefs.omitSingle : prefs.omitAll);
  const selected = useMemo(
    () => ({
      ...doc,
      title: title.trim(),
      turns:
        range && selection
          ? [selection]
          : selectTurns(
              doc,
              ids,
              prompt,
              destination === "Google Docs" ? [] : pageBreaks,
            ),
    }),
    [range, selection, doc, ids, prompt, title, pageBreaks, destination],
  );
  const preset = prefs.destinationPresets?.[destination] ?? prefs.preset;
  const activePrefs = { ...prefs, preset };
  const format = prefs.formats[preset];
  const sheet = paperSize(format.page);
  const google = destination === "Google Docs",
    word = destination === "Word";
  const sources = useMemo(() => equationSources(selected), [selected]);
  const preview = useMemo(
    () =>
      destination === "PDF" && sourceList && sources.length
        ? {
            ...selected,
            turns: [
              ...selected.turns,
              {
                id: "source-appendix",
                role: "assistant" as const,
                blocks: appendix(sources),
                warnings: [],
              },
            ],
          }
        : selected,
    [destination, sourceList, sources, selected],
  );
  const [loadedImages, setLoadedImages] = useState<Set<string>>(
    () => new Set(),
  );
  const pdfImages = [
    ...new Set(selected.turns.flatMap((t) => t.pdfImages ?? [])),
  ];
  const missing = pdfImages.filter((url) => !loadedImages.has(url));
  async function loadImages() {
    await task("Loading linked images...", async () => {
      const loaded = new Set(loadedImages);
      for (const url of missing) {
        const img = new Image();
        img.referrerPolicy = "no-referrer";
        img.src = url;
        try {
          await img.decode();
          if (img.naturalWidth) loaded.add(url);
        } catch {
          /* A failed load leaves its existing placeholder in place. */
        }
      }
      setLoadedImages(loaded);
      if (missing.some((url) => !loaded.has(url)))
        throw Error(
          "Some sites declined the image request. Try Print original reply for a single response.",
        );
    });
  }
  const notes = [
    ...new Set([
      ...selected.turns.flatMap((t) => t.warnings),
      ...(destination !== "PDF" && pdfImages.length
        ? ["Some linked images are unavailable in this format."]
        : []),
      ...(selected.turns.length ? layoutNotes : []),
      ...warnings,
    ]),
  ];
  const pageCount = selected.turns.length ? pages : 0;
  const { canvas, bar, controls, gap, zoom } = usePageView(
    sheet.width,
    sheet.height,
    pageCount,
    ready,
  );
  useEffect(() => {
    done("");
    fail("");
    link("");
    warn([]);
  }, [selected, destination, format, prefs.google, folderId]);
  useEffect(() => {
    document.title = title || "ChatGPT Exporter";
  }, [title]);
  async function task(label: string, action: () => Promise<void>) {
    busy(label);
    fail("");
    done("");
    warn([]);
    link("");
    try {
      await action();
    } catch (e) {
      fail(
        e instanceof Error
          ? e.message
          : "Export failed. Try a smaller selection.",
      );
    } finally {
      busy("");
    }
  }
  async function run() {
    await task("Preparing export…", async () => {
      if (google) {
        const result = await exportGoogle(
          selected,
          format,
          { ...prefs.google, folderId: folderId || undefined },
          busy,
        );
        warn(result.warnings);
        done("Google Doc created");
        link(result.value);
        await chrome.tabs.create({ url: result.value });
      } else if (word) {
        busy("Building editable Word document…");
        const result = await renderDocx(selected, format);
        warn(result.warnings);
        download(result.value, selected.title + ".docx");
        done("Word download requested");
      } else {
        busy("Preparing print layout…");
        await document.fonts.ready;
        await Promise.all(
          [...document.querySelectorAll(".paper img")].map((img) =>
            (img as HTMLImageElement).decode().catch(() => {
              throw Error(
                "A preview image failed to load. Check the selection before printing.",
              );
            }),
          ),
        );
        const issue = document.querySelector<HTMLElement>(
          ".paper[data-layout-error]",
        )?.dataset.layoutError;
        if (issue) throw Error(issue);
        window.print();
        done("Print dialog requested. Choose Save as PDF.");
      }
    });
  }
  if (!ready) return <p className="empty">{error || "Loading settings…"}</p>;
  return (
    <main className="workspace">
      <Sidebar>
        <header className="row">
          <span className="logo">
            <FileText />
          </span>
          <strong>ChatGPT Exporter</strong>
          <span className="version">
            v{chrome.runtime.getManifest().version}
          </span>
        </header>
        <fieldset disabled={!!progress} className="panel stack">
          <div className="tabs">
            {destinations.map((d) => (
              <button
                key={d}
                aria-pressed={destination === d}
                onClick={() => choose(d)}
              >
                {d}
              </button>
            ))}
          </div>
          <label>
            Document title
            <input
              value={title}
              onChange={(e) => rename(e.target.value)}
              maxLength={220}
              placeholder="Enter a title"
            />
          </label>
          <details
            className="scope"
            open={!!selection || !!focus || !!snapshot.picker}
          >
            <summary>
              {range
                ? "Selected text"
                : ids.length + " of " + all.length + " responses"}
              <ChevronRight />
            </summary>
            <div className="group">
              {selection && (
                <Check value={range} onChange={useRange}>
                  Use highlighted{" "}
                  {selection.role === "user" ? "prompt" : "text"} only
                </Check>
              )}
              {!range && (
                <>
                  <div className="row">
                    <button onClick={() => void selectResponses(all)}>
                      Select all
                    </button>
                    <button onClick={() => pick([])}>Clear</button>
                  </div>
                  <div className="choices">
                    {responses.map(({ response: t, prompts: questions }, i) => (
                      <Check
                        key={t.id}
                        value={ids.includes(t.id)}
                        onChange={(v) =>
                          void selectResponses(
                            v
                              ? [...ids, t.id]
                              : ids.filter((id) => id !== t.id),
                          )
                        }
                      >
                        <span className="pair">
                          <span className="question">
                            <b>Prompt {i + 1}</b>{" "}
                            {snippet(
                              questions.flatMap((q) => q.blocks),
                              "Unavailable",
                            )}
                          </span>
                          <span>
                            <b>Response</b> {snippet(t.blocks, "Response")}
                          </span>
                        </span>
                      </Check>
                    ))}
                  </div>
                  <Check value={prompt} onChange={include}>
                    Include matching prompts
                  </Check>
                  <p>Only messages loaded on the page are available.</p>
                </>
              )}
            </div>
          </details>
          <Preset prefs={activePrefs} save={save} destination={destination} />
          {!range && !google && ids.length > 1 && (
            <details>
              <summary>
                Manual page breaks
                <ChevronRight />
              </summary>
              <div className="group">
                {responses
                  .filter((p) => ids.includes(p.response.id))
                  .slice(1)
                  .map(({ response }) => {
                    const key = response.id;
                    return (
                      <Check
                        key={key}
                        value={pageBreaks.includes(key)}
                        onChange={(v) =>
                          setPageBreaks(
                            v
                              ? [...pageBreaks, key]
                              : pageBreaks.filter((id) => id !== key),
                          )
                        }
                      >
                        New page before {excerpt(response.blocks, 52)}
                      </Check>
                    );
                  })}
              </div>
            </details>
          )}
          {destination === "PDF" && missing.length > 0 && (
            <div className="stack">
              <button
                type="button"
                className="secondary"
                disabled={!!progress}
                onClick={loadImages}
              >
                Load linked images ({missing.length})
              </button>
              <p style={{ overflowWrap: "anywhere" }}>
                Requests missing images from{" "}
                {[...new Set(missing.map((url) => new URL(url).hostname))].join(
                  ", ",
                )}{" "}
                for this PDF.
              </p>
            </div>
          )}
          {destination === "PDF" &&
            snapshot.printKey &&
            snapshot.sourceTab &&
            !range &&
            selected.turns.length === 1 &&
            selected.turns[0].id === focus && (
              <details>
                <summary>
                  Original chat layout
                  <ChevronRight />
                </summary>
                <div className="group">
                  <p>
                    Print this reply directly from the open chat to keep its
                    cards and visible images. This uses ChatGPT styling and
                    Chrome print settings. Enable background graphics.
                  </p>
                  <button
                    type="button"
                    disabled={!!progress}
                    onClick={() =>
                      task("Opening chat print dialog...", async () => {
                        await chrome.tabs.update(snapshot.sourceTab!, {
                          active: true,
                        });
                        const ok = await chrome.tabs
                          .sendMessage(snapshot.sourceTab!, {
                            type: "print-chat",
                            key: snapshot.printKey,
                          })
                          .catch(() => false);
                        if (!ok)
                          throw Error(
                            "Reopen PDF from the reply in ChatGPT. Its original layout has changed or expired.",
                          );
                      })
                    }
                  >
                    Print original reply
                  </button>
                </div>
              </details>
            )}
          {destination === "PDF" && sources.length > 0 && (
            <Check value={sourceList} onChange={showSources}>
              Include equation source appendix
            </Check>
          )}
          {google && (
            <div className="stack">
              <label>
                Equation handling
                <select
                  value={prefs.google.mode}
                  onChange={(e) =>
                    save({
                      google: {
                        ...prefs.google,
                        mode:
                          e.target.value === "source" ? "source" : "convert",
                      },
                    })
                  }
                >
                  <option value="convert">
                    Word conversion + source appendix
                  </option>
                  <option value="source">Editable LaTeX source</option>
                </select>
              </label>
              <p>
                {prefs.google.mode === "convert"
                  ? "Google may flatten equations. Compare them with the included source appendix."
                  : "Text mode writes literal equations, table rows and image descriptions."}
              </p>
              <Check
                value={prefs.google.pageless}
                onChange={(pageless) =>
                  save({ google: { ...prefs.google, pageless } })
                }
              >
                Pageless document
              </Check>
              {configured ? (
                <details>
                  <summary>
                    Drive folder ·{" "}
                    {folders.find((f) => f.id === folderId)?.name || "My Drive"}
                    <ChevronRight />
                  </summary>
                  <div className="group">
                    <button
                      onClick={() =>
                        task("Loading folders…", async () =>
                          load(await listFolders()),
                        )
                      }
                    >
                      <RefreshCw />
                      Load app folders
                    </button>
                    <label>
                      Destination folder
                      <select
                        value={folderId}
                        onChange={(e) => folder(e.target.value)}
                      >
                        <option value="">My Drive</option>
                        {folders.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      New folder
                      <input
                        value={newName}
                        onChange={(e) => name(e.target.value)}
                        maxLength={150}
                      />
                    </label>
                    <button
                      disabled={!newName.trim()}
                      onClick={() =>
                        task("Creating folder…", async () => {
                          const f = await createFolder(newName.trim());
                          load([...folders, f]);
                          folder(f.id);
                          name("");
                        })
                      }
                    >
                      <FolderPlus />
                      Create and select
                    </button>
                  </div>
                </details>
              ) : (
                <p className="notice">
                  Google setup required. Set GOOGLE_CLIENT_ID in .env.local and
                  rebuild. See docs/GOOGLE.md. Word and PDF work offline.
                </p>
              )}
            </div>
          )}
          <Settings
            prefs={activePrefs}
            save={save}
            compact
            destination={destination}
          />
          {sources.length > 0 && (
            <button
              onClick={() =>
                download(
                  new Blob([sources.join("\n\n")], {
                    type: "text/plain;charset=utf-8",
                  }),
                  selected.title + " - equations.txt",
                )
              }
            >
              <Download />
              Save equation sources ({sources.length})
            </button>
          )}
        </fieldset>
        <footer className="stack">
          {notes.length > 0 && (
            <div className="notice">
              <p>{notes[0]}</p>
              {notes.length > 1 && (
                <details open={warnings.length > 0}>
                  <summary>
                    {notes.length - 1} more export{" "}
                    {notes.length === 2 ? "note" : "notes"}
                    <ChevronRight />
                  </summary>
                  {notes.slice(1).map((note) => (
                    <p key={note}>{note}</p>
                  ))}
                </details>
              )}
            </div>
          )}
          {(failure || error) && (
            <p role="alert" className="failure">
              {failure || error}
            </p>
          )}
          {success && (
            <div role="status" className="row">
              <CheckCircle2 />
              {success}
              {url && (
                <a href={url} target="_blank" rel="noreferrer">
                  Open Doc
                </a>
              )}
            </div>
          )}
          <p className="row">
            <ShieldCheck />
            {google
              ? "Creating a Doc sends the title and selected content to Google."
              : word
                ? "Local file includes source URL and equation data."
                : "In Chrome, select Save as PDF and disable headers and footers."}
          </p>
          <button
            className="primary"
            disabled={
              !!progress ||
              !selected.title ||
              !selected.turns.some((t) => t.blocks.length) ||
              (google && !configured)
            }
            onClick={run}
          >
            {progress ? (
              <>
                <LoaderCircle className="spinner" />
                {progress}
              </>
            ) : google ? (
              <>
                Create Google Doc
                <ArrowUpRight />
              </>
            ) : word ? (
              <>
                Download Word
                <Download />
              </>
            ) : (
              <>
                Print / Save as PDF
                <Printer />
              </>
            )}
          </button>
        </footer>
      </Sidebar>
      <div ref={canvas} className="canvas">
        <div
          ref={bar}
          className={
            "ui no-print sheetbar" + (pageCount ? " reader-tools" : "")
          }
        >
          {pageCount ? controls : <strong>Document preview</strong>}
          <span>
            {format.page.size} ·{" "}
            {format.page.landscape ? "Landscape" : "Portrait"} ·{" "}
            {Math.round(zoom * 100)}%
          </span>
        </div>
        <div
          className="sheet-frame"
          style={
            pageCount
              ? {
                  ["--preview-gap" as string]: gap / zoom + "px",
                  width: sheet.width * zoom + "mm",
                  height:
                    "calc(" +
                    sheet.height * zoom * pages +
                    "mm + " +
                    (pages - 1) * gap +
                    "px)",
                }
              : undefined
          }
        >
          <div
            className="sheet-wrap"
            style={
              pageCount
                ? {
                    transform: "scale(" + zoom + ")",
                    transformOrigin: "top left",
                    width: "max-content",
                  }
                : { zoom }
            }
          >
            {selected.turns.length ? (
              <Preview
                loadedImages={loadedImages}
                doc={preview}
                format={format}
                paginated
                pdf={destination === "PDF"}
                onPages={setPages}
                onNotes={setLayoutNotes}
              />
            ) : (
              <p className="empty">Select a response to preview it here.</p>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
const root = createRoot(document.getElementById("root")!);
receive()
  .then((snapshot) => root.render(<Editor snapshot={snapshot} />))
  .catch(() =>
    root.render(
      <div className="empty">
        This preview has expired. Return to ChatGPT and start a new export. Keep
        the source tab open until the preview loads.
      </div>,
    ),
  );
