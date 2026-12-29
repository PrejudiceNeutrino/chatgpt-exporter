import { printChat } from "./print-chat";
import { UnsupportedEquation } from "./docs-clipboard";
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Check,
  CodeXml,
  Image as ImageIcon,
  GripVertical,
  MessagesSquare,
  Settings as Gear,
  X,
} from "lucide-react";
import {
  extractDocument,
  extractSelection,
  pointedAnswer,
  capturePointedAnswer,
  mathSelector,
  readMath,
  messageElements,
  messageRole,
  actionRow,
} from "./extract";
import {
  destinations,
  type Destination,
  type Snapshot,
  type Preferences,
} from "./presets";
import { usePrefs } from "./prefs";
import { Settings } from "./settings";
import { copyEquation, type CopyKind } from "./copy";
import ui from "./ui.css?inline";
import dock from "./dock.css?inline";
const pending = new Map<string, Snapshot>();
const deferred = new Map<string, { roots: WeakRef<Element>[]; url: string }>();
const printTargets = new Map<
  string,
  { url: string; answer: WeakRef<Element>; text: string }
>();
chrome.runtime.onMessage.addListener((m, sender, respond) => {
  if (
    m.type === "print-chat" &&
    sender.url?.startsWith(chrome.runtime.getURL("editor.html"))
  ) {
    const entry = printTargets.get(m.key);
    const answer = entry?.answer.deref();
    if (
      !entry ||
      !answer ||
      entry.url !== location.href ||
      document.hidden ||
      answer.textContent !== entry.text ||
      messageRole(answer) !== "assistant" ||
      !messageElements(document).includes(answer)
    ) {
      respond(false);
      return;
    }
    respond(printChat(answer));
    return;
  }
  if (
    m.type === "expand" &&
    sender.url?.startsWith(chrome.runtime.getURL("editor.html"))
  ) {
    const entry = deferred.get(m.key);
    if (!entry || entry.url !== location.href) return respond(null);
    const now = messageElements(document);
    if (
      now.length !== entry.roots.length ||
      now.some((el, i) => entry.roots[i].deref() !== el)
    )
      return respond(null);
    const doc = extractDocument(document, now);
    if (new Blob([JSON.stringify(doc)]).size > 56_000_000) return respond(null);
    deferred.delete(m.key);
    respond(doc);
    return;
  }
  if (
    m.type === "snapshot" &&
    sender.url?.startsWith(chrome.runtime.getURL("editor.html"))
  ) {
    const data = pending.get(m.key);
    pending.delete(m.key);
    respond(data);
  }
});
function FileIcon({ letter }: { letter: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      aria-hidden="true"
    >
      <path
        strokeLinejoin="round"
        d="M5 2h9l6 6v12q0 2-2 2H5q-1 0-1-2V4q0-2 1-2Zm9 0v6h6"
      />
      <text
        x="12"
        y="18.7"
        textAnchor="middle"
        strokeWidth=".45"
        fontFamily="Arial"
        fontWeight="bold"
        fontSize={letter === "PDF" ? 7 : 11}
        fill="currentColor"
      >
        {letter}
      </text>
    </svg>
  );
}
function HoverCopy({ mode }: { mode: Preferences["copy"] }) {
  const [target, set] = useState<Element>();
  const [feedback, say] = useState("");
  const timer = useRef<number>(0);
  useEffect(() => {
    if (mode === "off") {
      set(undefined);
      return;
    }
    function hide() {
      set(undefined);
      say("");
    }
    function move(e: PointerEvent) {
      if (!(e.target instanceof Element)) return;
      if (e.target === host) {
        if (target) {
          const el = hostRoot.elementFromPoint(e.clientX, e.clientY);
          if (!el?.closest(".copy")) hide();
        }
        return;
      }
      const el = e.target.closest(mathSelector);
      if (
        el &&
        el.closest(
          'main,article,[role="main"],[data-message-author-role="assistant"],[data-turn="assistant"]',
        ) &&
        !el.closest(
          '[data-message-author-role="user"],[data-turn="user"],[contenteditable="true"]',
        )
      ) {
        clearTimeout(timer.current);
        timer.current = 0;
        const next = el.closest(".katex-display") ?? el.closest(".katex") ?? el;
        if (target !== next) {
          say("");
          set(next);
        }
      } else if (target && !timer.current) {
        timer.current = window.setTimeout(() => {
          timer.current = 0;
          hide();
        }, 220);
      }
    }
    document.addEventListener("pointermove", move);
    window.addEventListener("scroll", hide, true);
    window.addEventListener("blur", hide);
    return () => {
      document.removeEventListener("pointermove", move);
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("blur", hide);
      clearTimeout(timer.current);
      timer.current = 0;
    };
  }, [mode, target]);
  if (!target || mode === "off") return null;
  const node = readMath(target);
  if (!node) return null;
  const bases = Array.from(
    target.querySelectorAll(".katex-html > :is(.base,.katex-base)"),
    (el) => el.getBoundingClientRect(),
  );
  const rect = bases.length
    ? {
        right: Math.max(...bases.map((b) => b.right)),
        top: Math.min(...bases.map((b) => b.top)),
      }
    : target.getBoundingClientRect();
  const tools = {
    word: ["Copy for Word (editable MathML)", <FileIcon letter="W" />],
    docs: [
      "Copy for Google Docs (experimental native equation)",
      <FileIcon letter="G" />,
    ],
    image: ["Copy high-resolution transparent PNG", <ImageIcon />],
    latex: ["Copy LaTeX source", <CodeXml />],
  } as const;
  const order: CopyKind[] =
    mode === "image"
      ? ["word", "docs", "image", "latex"]
      : ["word", "docs", "latex", "image"];
  const toolbarLeft = rect.right + 12;
  const beside = toolbarLeft + 138 <= innerWidth;
  return (
    <div
      className="ui copy"
      data-beside={beside}
      data-message-above={rect.top > innerHeight - 145}
      data-message-left={rect.right < 240}
      style={{
        left: Math.max(2, Math.min(innerWidth - 138, toolbarLeft)),
        top: Math.max(
          2,
          Math.min(innerHeight - 40, rect.top - (beside ? 16 : 40)),
        ),
      }}
      onPointerEnter={() => {
        clearTimeout(timer.current);
        timer.current = 0;
      }}
    >
      {order.map((kind) => {
        const [title, icon] = tools[kind];
        const disabled =
          kind === "latex" ? !node.tex : kind === "word" && !node.mathml;
        return (
          <button
            key={kind}
            data-copy={kind}
            disabled={disabled}
            title={disabled ? title + " unavailable" : title}
            aria-label={title}
            onClick={async (e) => {
              if (!e.isTrusted) return;
              say("");
              try {
                // Validate the original tree for native Docs. The general
                // sanitizer removes attributes before other export paths.
                const original =
                  kind === "docs"
                    ? target.localName === "math"
                      ? target
                      : target.querySelector("math")
                    : null;
                await copyEquation(
                  original
                    ? {
                        ...node,
                        mathml: new XMLSerializer().serializeToString(original),
                      }
                    : node,
                  kind,
                );
                say(kind);
              } catch (err) {
                say(
                  err instanceof UnsupportedEquation
                    ? "unsupported: " + err.message
                    : "failed",
                );
              }
            }}
          >
            {feedback === kind ? <Check /> : icon}
          </button>
        );
      })}
      {feedback.startsWith("unsupported:") && (
        <span role="alert">
          Docs copy stopped. {feedback.slice(13)}. Clipboard unchanged.
        </span>
      )}
      {feedback === "docs" && (
        <span role="status">
          Copied for Docs. Check notation after pasting.
        </span>
      )}
      {feedback === "failed" && (
        <span role="alert">Copy failed. Try another format.</span>
      )}
    </div>
  );
}
function App() {
  const { prefs, save, error, ready } = usePrefs();
  const [open, toggle] = useState(false);
  const [status, show] = useState("");
  const [selected, mark] = useState(false);
  const [pos, position] = useState<{ x: number; y: number }>();
  const [viewport, resize] = useState([innerWidth, innerHeight]);
  const drag = useRef<{ x: number; y: number } | undefined>(undefined);
  const width = Math.round(95.4 + prefs.visible.length * 27.8);
  const height = 36;
  const x = Math.max(
    6,
    Math.min(pos?.x ?? viewport[0] - width - 22, viewport[0] - width - 9),
  );
  const y = Math.max(6, Math.min(pos?.y ?? 68, viewport[1] - height - 9));
  const above = y > viewport[1] / 2;
  const panelWidth = Math.min(370, viewport[0] - 24);
  const panelLeft = Math.max(
    12,
    Math.min(
      viewport[0] - panelWidth - 12,
      (pos?.x ?? viewport[0] - 201) + 179 - panelWidth,
    ),
  );
  const side = { left: panelLeft - x };
  const offset = above ? { bottom: height + 5 } : { top: height + 5 };
  useEffect(() => {
    const scale = () => resize([innerWidth, innerHeight]);
    const check = () => mark(!!window.getSelection()?.toString().trim());
    const close = (e: Event) => {
      if (!e.composedPath().includes(host)) toggle(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (
        CSS.supports("selector(select:open)") &&
        hostRoot.querySelector("select:open")
      )
        return;
      toggle(false);
    };
    const action = (m: { type: string }) => {
      if (m.type === "settings") toggle((s) => !s);
    };
    chrome.storage.local.get("position").then((r) => {
      if (r.position) position(r.position as { x: number; y: number });
    });
    chrome.runtime.onMessage.addListener(action);
    window.addEventListener("resize", scale);
    document.addEventListener("selectionchange", check);
    document.addEventListener("pointerdown", close, true);
    window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("resize", scale);
      document.removeEventListener("selectionchange", check);
      document.removeEventListener("pointerdown", close, true);
      window.removeEventListener("keydown", key, true);
      chrome.runtime.onMessage.removeListener(action);
    };
  }, []);
  const [pointing, setPointing] = useState<Destination>();
  useEffect(() => {
    if (!pointing) return;
    const controller = new AbortController();
    const options = { capture: true, signal: controller.signal };
    const outline = document.createElement("div");
    outline.dataset.exporterIgnore = "";
    outline.style.cssText =
      "position:fixed;pointer-events:none;z-index:2147483644;outline:2px solid #70b2ff;background:#70b2ff14;border-radius:6px;display:none";
    document.body.append(outline);
    function cancel() {
      setPointing(undefined);
      show("");
    }
    document.addEventListener(
      "keydown",
      (e) => {
        if (e.key === "Escape") cancel();
      },
      options,
    );
    document.addEventListener(
      "pointermove",
      (e) => {
        const target = e.target instanceof Element && pointedAnswer(e.target);
        if (!target) {
          outline.style.display = "none";
          return;
        }
        const rect = target.getBoundingClientRect();
        Object.assign(outline.style, {
          display: "block",
          left: rect.left + "px",
          top: rect.top + "px",
          width: rect.width + "px",
          height: rect.height + "px",
        });
      },
      options,
    );
    document.addEventListener(
      "click",
      (e) => {
        if (!e.isTrusted || !(e.target instanceof Element)) return;
        cancel();
        const target = pointedAnswer(e.target);
        if (!target) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        void launch(pointing, target, true, true);
      },
      options,
    );
    return () => {
      controller.abort();
      outline.remove();
    };
  }, [pointing]);
  async function launch(
    destination: Destination,
    root?: Element,
    picker = false,
    manual = false,
  ) {
    toggle(false);
    show("Preparing preview…");
    try {
      const range = picker ? null : window.getSelection();
      const selection =
        !root && range && !range.isCollapsed
          ? extractSelection(range)
          : undefined;
      if (!root && range && !range.isCollapsed && !selection)
        throw Error("Select text within one message or clear the selection.");
      const roots = messageElements(document);
      const doc = extractDocument(document, manual ? [] : roots, root);
      if (manual && root) doc.turns = [capturePointedAnswer(root)];
      const clicked = root
        ? doc.turns[manual ? 0 : roots.indexOf(root)]
        : undefined;
      if (root && clicked?.role !== "assistant")
        throw Error("This response changed. Click its export button again.");
      const focus = clicked?.id;
      if (!doc.turns.some((t) => t.role === "assistant") && !selection) {
        setPointing(destination);
        show(
          "Click an answer to preview the outlined content. Press Esc to cancel.",
        );
        return;
      }
      const key = crypto.randomUUID();
      const snapshot: Snapshot = { doc, focus, selection, destination, picker };
      if (
        focus &&
        !manual &&
        doc.turns.some((t) => t.role === "assistant" && t.id !== focus)
      ) {
        const expandKey = crypto.randomUUID();
        snapshot.expandKey = expandKey;
        deferred.set(expandKey, {
          roots: roots.map((el) => new WeakRef(el)),
          url: location.href,
        });
        window.setTimeout(() => deferred.delete(expandKey), 600000);
      }
      if (new Blob([JSON.stringify(snapshot)]).size > 56_000_000) {
        if (selection) doc.turns = [selection];
        else if (focus) {
          const index = doc.turns.findIndex((t) => t.id === focus);
          doc.turns = doc.turns.slice(
            index > 0 && doc.turns[index - 1].role === "user"
              ? index - 1
              : index,
            index + 1,
          );
        }
        if (new Blob([JSON.stringify(snapshot)]).size > 56_000_000)
          throw Error(
            "Chat too large. Export one response or a smaller selection.",
          );
      }
      if (root && !manual && focus && root.textContent) {
        snapshot.printKey = key;
        printTargets.set(key, {
          url: location.href,
          answer: new WeakRef(root),
          text: root.textContent,
        });
        window.setTimeout(() => printTargets.delete(key), 600000);
      }
      pending.set(key, snapshot);
      window.setTimeout(() => pending.delete(key), 60000);
      if (!(await chrome.runtime.sendMessage({ type: "preview", key })))
        throw Error("Could not open preview.");
      show("");
    } catch (e) {
      show(e instanceof Error ? e.message : "Reload this tab to reconnect.");
    }
  }
  useEffect(() => {
    const mounted = new Map<Element, HTMLElement>();
    const floating = new Set<Element>();
    let frame = 0;
    const sizes = new ResizeObserver(() => schedulePosition());
    function positionButtons() {
      frame = 0;
      for (const [answer, anchor] of mounted) {
        if (!anchor.isConnected || !answer.isConnected) continue;
        const strip = actionRow(answer);
        const control = strip?.querySelector('button,[role="button"]');
        const line = control?.getBoundingClientRect();
        const box = answer.getBoundingClientRect();
        // A display:contents wrapper has no box of its own.
        const bounds = box.width
          ? box
          : (answer
              .querySelector(".markdown,.prose,p")
              ?.getBoundingClientRect() ?? box);
        const y = line?.height
          ? line.top + line.height / 2
          : bounds.bottom + 18;
        if (!floating.has(answer)) {
          const button = anchor.shadowRoot?.querySelector("button:last-child");
          if (!button || y < 0 || y > innerHeight) continue;
          const rect = button.getBoundingClientRect();
          const center = rect.top + rect.height / 2;
          const nearStrip = !line?.height || Math.abs(center - y) < 95;
          if (nearStrip && rect.height && (center < 0 || center >= innerHeight))
            continue;
          if (
            nearStrip &&
            rect.width &&
            anchor.checkVisibility({
              checkOpacity: true,
              checkVisibilityCSS: true,
            }) &&
            document
              .elementsFromPoint(
                rect.left + rect.width / 2,
                rect.top + rect.height / 2,
              )
              .includes(anchor)
          )
            continue;
          // A hidden or clipped host can still have a full layout box.
          floating.add(answer);
          document.body.append(anchor);
          anchor.style.cssText =
            "position:fixed!important;z-index:2147483645;width:100px;pointer-events:auto";
        }
        const right = Math.min(
          innerWidth - 8,
          bounds.right || strip?.getBoundingClientRect().right || 0,
        );
        const visible =
          y > 0 &&
          y < innerHeight &&
          right >= 100 &&
          (line?.height || bounds.height);
        anchor.style.display = visible ? "block" : "none";
        anchor.style.left = right - 100 + "px";
        anchor.style.top = y - 19 + "px";
      }
    }
    const schedulePosition = () => {
      if (!frame) frame = requestAnimationFrame(positionButtons);
    };
    let queued = 0;
    const scan = () => {
      queued = 0;
      const answers = new Set(
        messageElements(document).filter(
          (el) => messageRole(el) === "assistant",
        ),
      );
      for (const [el, anchor] of mounted) {
        if (answers.has(el)) continue;
        sizes.unobserve(el);
        sizes.unobserve(anchor);
        anchor.remove();
        floating.delete(el);
        mounted.delete(el);
      }
      let ordinal = 0;
      for (const el of answers) {
        let anchor = mounted.get(el);
        if (!anchor) {
          anchor = document.createElement("div");
          anchor.dataset.exporterIgnore = "";
          anchor.dataset.exporterResponse = "";
          // Keep page rules for empty markdown children from hiding the shadow host.
          anchor.textContent = "\u200b";
          anchor.style.cssText =
            "display:block!important;width:100%;min-height:38px;flex:none;grid-column:1/-1;clear:both;color:inherit;pointer-events:auto";
          const shadow = anchor.attachShadow({ mode: "open" });
          const style = document.createElement("style");
          style.textContent = ui + dock;
          const wrapper = document.createElement("div");
          wrapper.className = "ui single";
          shadow.append(style, wrapper);
          createRoot(wrapper).render(
            <>
              {destinations.map((d) => (
                <button
                  key={d}
                  title={"Export this response to " + d}
                  aria-label={"Export this response to " + d}
                  onClick={(e) => {
                    if (e.isTrusted) void launch(d, el);
                  }}
                >
                  <FileIcon letter={d === "PDF" ? d : d[0]} />
                </button>
              ))}
            </>,
          );
          sizes.observe(el);
          sizes.observe(anchor);
          mounted.set(el, anchor);
        }
        anchor.dataset.exporterResponse = String(++ordinal);
        if (floating.has(el)) {
          if (!anchor.isConnected) document.body.append(anchor);
          continue;
        }
        // Reserve a real line under the answer, before any nested action strip.
        // External strips already follow the answer in document order.
        const before = actionRow(el);
        if (before && el.contains(before)) {
          if (before.previousElementSibling !== anchor) before.before(anchor);
        } else if (el.lastElementChild !== anchor) el.append(anchor);
      }
      schedulePosition();
    };
    const rescan = () => {
      if (!queued) queued = window.setTimeout(scan, 150);
    };
    const observer = new MutationObserver((records) => {
      if (
        queued ||
        records.every(
          (record) =>
            record.target instanceof Element &&
            record.target.closest("[data-exporter-ignore]"),
        )
      )
        return;
      rescan();
    });
    window.addEventListener("scrollend", rescan, true);
    scan();
    window.addEventListener("scroll", schedulePosition, true);
    window.addEventListener("resize", schedulePosition);
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributeFilter: [
        "data-message-author-role",
        "data-turn",
        "data-testid",
        "aria-label",
        "aria-hidden",
        "class",
        "style",
        "data-role",
        "data-message-content",
        "data-turn-id",
        "hidden",
        "inert",
      ],
    });
    return () => {
      observer.disconnect();
      window.removeEventListener("scrollend", rescan, true);
      sizes.disconnect();
      clearTimeout(queued);
      window.removeEventListener("scroll", schedulePosition, true);
      window.removeEventListener("resize", schedulePosition);
      cancelAnimationFrame(frame);
      for (const anchor of mounted.values()) anchor.remove();
    };
  }, []);
  if (!ready && !error) return null;
  const tip = (text: string) => (
    <span className="tip" style={above ? { bottom: 31 } : { top: 31 }}>
      {text}
    </span>
  );
  return (
    <>
      <div
        className="ui dock"
        style={{ left: x, top: y }}
        onKeyDown={(e) => {
          if (e.key !== "Escape") e.stopPropagation();
        }}
        onMouseDown={(e) => {
          if ((e.target as Element).closest(".dock>button")) e.preventDefault();
        }}
      >
        {destinations
          .filter((d) => prefs.visible.includes(d))
          .map((d) => (
            <button
              key={d}
              aria-label={d}
              onClick={(e) => {
                if (e.isTrusted) void launch(d);
              }}
            >
              <FileIcon letter={d === "PDF" ? d : d[0]} />
              {tip((selected ? "Selection · " : "") + d)}
            </button>
          ))}
        <button
          aria-label="Settings"
          aria-expanded={open}
          className={open ? "gear active" : "gear"}
          onClick={() => {
            show("");
            toggle(!open);
          }}
        >
          <Gear />
          {tip("Settings")}
        </button>
        <span className="sep" />
        <button
          aria-label="Choose responses"
          className={selected ? "hasSelection" : ""}
          onClick={(e) => {
            if (e.isTrusted)
              void launch(
                chrome.runtime.getManifest().oauth2 ? "Google Docs" : "Word",
                undefined,
                true,
              );
          }}
        >
          <MessagesSquare />
          {tip("Choose responses")}
        </button>
        <button
          aria-label="Move toolbar"
          title="Drag to move · double-click to reset"
          className="handle"
          onDoubleClick={() => {
            position(undefined);
            void chrome.storage.local.remove("position");
          }}
          onPointerDown={(e) => {
            drag.current = { x: e.clientX - x, y: e.clientY - y };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (drag.current)
              position({
                x: e.clientX - drag.current.x,
                y: e.clientY - drag.current.y,
              });
          }}
          onLostPointerCapture={() => {
            drag.current = undefined;
            void chrome.storage.local.set({ position: { x, y } });
          }}
        >
          <GripVertical />
        </button>
        {open && (
          <div
            className="pop"
            style={{
              ...offset,
              ...side,
              maxHeight: (above ? y : viewport[1] - y - height) - 16,
            }}
          >
            <div className="top row">
              Export settings
              <button aria-label="Close settings" onClick={() => toggle(false)}>
                <X />
              </button>
            </div>
            <Settings prefs={prefs} save={save} />
            <button
              style={{ marginTop: 12 }}
              onClick={(e) => {
                if (e.isTrusted)
                  void chrome.runtime.sendMessage({ type: "sample" });
              }}
            >
              Try sample
            </button>
          </div>
        )}
        {(status || error) && (
          <div
            role="status"
            className="toast"
            style={{
              ...offset,
              left:
                Math.max(12, Math.min(viewport[0] - 257, x + width - 245)) - x,
            }}
            onClick={() => show("")}
          >
            {status || error}
          </div>
        )}
      </div>
      <HoverCopy mode={prefs.copy} />
    </>
  );
}
const host = document.createElement("div");
host.dataset.exporterIgnore = "";
const hostRoot = host.attachShadow({ mode: "closed" });
const style = document.createElement("style");
style.textContent = ui + dock;
hostRoot.append(style);
const mount = document.createElement("div");
hostRoot.append(mount);
document.body.append(host);
createRoot(mount).render(<App />);
