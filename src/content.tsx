import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Check,
  Copy,
  GripVertical,
  MessagesSquare,
  Settings as Gear,
  X,
} from "lucide-react";
import {
  extractDocument,
  extractSelection,
  mathSelector,
  readMath,
  messageElements,
  messageRole,
  copySelector,
  turnSelector,
  messageId,
} from "./extract";
import {
  destinations,
  type Destination,
  type Snapshot,
  type Preferences,
} from "./presets";
import { usePrefs } from "./prefs";
import { Settings } from "./settings";
import { equationPng } from "./copy";
import ui from "./ui.css?inline";
import dock from "./dock.css?inline";

const pending = new Map<string, Snapshot>();
chrome.runtime.onMessage.addListener((m, sender, respond) => {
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
  if (!node?.tex) return null;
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
  const title = mode === "image" ? "Copy equation image" : "Copy LaTeX";
  return (
    <div
      className="ui copy"
      style={{
        left: Math.max(
          4,
          Math.min(innerWidth - (feedback ? 175 : 44), rect.right + 1),
        ),
        top: Math.max(1, rect.top - 22),
      }}
      onPointerEnter={() => {
        clearTimeout(timer.current);
        timer.current = 0;
      }}
    >
      <button
        title={title}
        aria-label={title}
        onClick={async (e) => {
          if (!e.isTrusted) return;
          try {
            if (mode === "image")
              await navigator.clipboard.write([
                new ClipboardItem({ "image/png": equationPng(node) }),
              ]);
            else await navigator.clipboard.writeText(node.tex);
            say("Copied");
          } catch {
            say(mode === "image" ? "Image failed · try LaTeX" : "Copy failed");
          }
        }}
      >
        {feedback === "Copied" ? <Check /> : <Copy />}
        {feedback}
      </button>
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
  const side =
    x + width / 2 > viewport[0] / 2
      ? { right: Math.min(0, x + width - Math.min(370, viewport[0] - 24) - 12) }
      : {
          left: Math.min(
            0,
            viewport[0] - x - Math.min(370, viewport[0] - 24) - 12,
          ),
        };
  const offset = above ? { bottom: height + 5 } : { top: height + 5 };
  useEffect(() => {
    const scale = () => resize([innerWidth, innerHeight]);
    const check = () => mark(!!window.getSelection()?.toString().trim());
    const close = (e: Event) => {
      if (!e.composedPath().includes(host)) toggle(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") toggle(false);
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
  async function launch(destination: Destination, root?: Element) {
    toggle(false);
    show("Preparing preview…");
    try {
      const range = window.getSelection();
      const selection =
        !root && range && !range.isCollapsed
          ? extractSelection(range)
          : undefined;
      if (!root && range && !range.isCollapsed && !selection)
        throw Error("Select text within one message or clear the selection.");
      const doc = extractDocument(document);
      const focus = root
        ? messageId(root, messageElements(document).indexOf(root))
        : undefined;
      if (!doc.turns.some((t) => t.role === "assistant") && !selection)
        throw Error(
          "No responses detected. Highlight the answer and click Word or PDF to export the selected text.",
        );
      const key = crypto.randomUUID();
      const snapshot = { doc, focus, selection, destination };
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
    const mounted = new WeakMap<Element, HTMLElement>();
    let queued = false;
    const scan = () => {
      queued = false;
      for (const el of messageElements(document)) {
        if (messageRole(el) !== "assistant") continue;
        const turn = el.closest(turnSelector) ?? el;
        const copy = Array.from(turn.querySelectorAll(copySelector)).find(
          (button) => !button.closest("pre,code"),
        );
        let row = copy?.parentElement;
        while (row && row !== turn && row.querySelectorAll("button").length < 2)
          row = row.parentElement;
        const actions =
          row && row !== turn && !row.querySelector("p,pre,article,.markdown")
            ? row
            : null;
        const parent = actions ?? el;
        const existing = mounted.get(el);
        if (existing?.parentElement === parent) continue;
        const anchor = existing ?? document.createElement("div");
        anchor.dataset.exporterIgnore = "";
        anchor.style.cssText = actions
          ? "display:flex;margin-inline-start:auto;align-self:center;flex:none;color:inherit"
          : "display:flex;justify-content:flex-end;width:100%;color:inherit;margin-top:4px";
        if (!existing) {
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
          mounted.set(el, anchor);
        }
        parent.append(anchor);
      }
    };
    const observer = new MutationObserver(() => {
      if (!queued) {
        queued = true;
        window.setTimeout(scan, 300);
      }
    });
    scan();
    observer.observe(document.body, { subtree: true, childList: true });
    return () => observer.disconnect();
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
            if (e.isTrusted) void launch("Google Docs");
          }}
        >
          <MessagesSquare />
          {tip(selected ? "Export selection" : "Choose responses")}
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
            style={{ ...offset, ...side }}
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
