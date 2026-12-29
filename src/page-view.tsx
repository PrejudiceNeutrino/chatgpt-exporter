import { useLayoutEffect, useRef, useState } from "react";
import { ChevronUp, ChevronDown, Minus, Plus } from "lucide-react";

const levels = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];
const gaps = [0, 2, 4, 6, 8, 24];

export function usePageView(
  width: number,
  height: number,
  pages: number,
  ready: boolean,
) {
  const canvas = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [viewport, resize] = useState({ width: 800, height: 900 });
  const [view, setView] = useState("auto");
  const [gap, setGap] = useState(() => {
    const saved = Number(localStorage.getItem("pdf-page-gap") ?? 24);
    return gaps.includes(saved) ? saved : 24;
  });
  const [current, setCurrent] = useState(1);
  const [draft, setDraft] = useState<string>();
  const previousStep = useRef(0);
  const fitWidth = Math.max(0.1, ((viewport.width - 8) * 25.4) / 96 / width);
  const fitPage = Math.min(
    fitWidth,
    Math.max(0.1, ((viewport.height - 16) * 25.4) / 96 / height),
  );
  const zoom =
    !pages || view === "auto"
      ? Math.min(1, fitWidth)
      : view === "width"
        ? fitWidth
        : view === "page"
          ? fitPage
          : Number(view);
  const step = (height * zoom * 96) / 25.4 + gap;
  const smaller = levels.filter((x) => x < zoom - 0.001).at(-1);
  const larger = levels.find((x) => x > zoom + 0.001);
  useLayoutEffect(() => {
    const container = canvas.current;
    if (!container || !pages) return;
    function wheel(event: WheelEvent) {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const level =
        event.deltaY < 0 ? larger : event.deltaY > 0 ? smaller : undefined;
      if (level !== undefined) setView(String(level));
    }
    container.addEventListener("wheel", wheel, { passive: false });
    return () => container.removeEventListener("wheel", wheel);
  }, [pages, smaller, larger]);
  function go(page: number) {
    const target = Math.min(pages, Math.max(1, page));
    setCurrent(target);
    if (canvas.current) canvas.current.scrollTop = (target - 1) * step;
  }
  useLayoutEffect(() => {
    const container = canvas.current,
      toolbar = bar.current;
    if (!container || !toolbar) return;
    const observer = new ResizeObserver(() => {
      const css = getComputedStyle(container);
      resize({
        width:
          container.clientWidth -
          parseFloat(css.paddingLeft) -
          parseFloat(css.paddingRight),
        height: container.clientHeight - toolbar.offsetHeight,
      });
    });
    observer.observe(container);
    observer.observe(toolbar);
    return () => observer.disconnect();
  }, [ready]);
  useLayoutEffect(() => {
    const container = canvas.current;
    if (!container || !pages) {
      previousStep.current = 0;
      return;
    }
    // Leave enough room to align the final sheet even at low zoom.
    container.style.paddingBottom =
      Math.max(24, viewport.height - step + gap) + "px";
    if (previousStep.current)
      container.scrollTop = (container.scrollTop / previousStep.current) * step;
    previousStep.current = step;
    const track = () => {
      const top = container.scrollTop;
      const bottom = top + container.clientHeight >= container.scrollHeight - 1;
      const index = Math.floor(
        (top + Math.min(step, viewport.height) * 0.45) / step,
      );
      setCurrent(bottom && top > 0 ? pages : Math.min(pages, 1 + index));
    };
    track();
    container.addEventListener("scroll", track);
    return () => {
      container.removeEventListener("scroll", track);
      container.style.removeProperty("padding-bottom");
    };
  }, [step, pages, viewport.height, gap]);
  const controls = (
    <>
      <div className="tool-group">
        <button
          title="Previous page"
          aria-label="Previous page"
          disabled={current <= 1}
          onClick={() => go(current - 1)}
        >
          <ChevronUp />
        </button>
        <input
          aria-label="Page number"
          inputMode="numeric"
          value={draft ?? current}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setDraft(e.target.value.replace(/\D/g, ""))}
          onBlur={() => {
            if (draft) go(Number(draft));
            setDraft(undefined);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") setDraft(undefined);
          }}
        />
        <span>/ {pages}</span>
        <button
          title="Next page"
          aria-label="Next page"
          disabled={current >= pages}
          onClick={() => go(current + 1)}
        >
          <ChevronDown />
        </button>
      </div>
      <div className="tool-group">
        <button
          title="Zoom out"
          aria-label="Zoom out"
          disabled={!smaller}
          onClick={() => setView(String(smaller))}
        >
          <Minus />
        </button>
        <select
          aria-label="Preview zoom"
          value={view}
          onChange={(e) => setView(e.target.value)}
        >
          {[
            ["auto", "Auto"],
            ["width", "Fit width"],
            ["page", "Fit page"],
          ].map(([id, name]) => (
            <option key={id} value={id}>
              {name}
              {view === id ? " (" + Math.round(zoom * 100) + "%)" : ""}
            </option>
          ))}
          {levels.map((n) => (
            <option key={n} value={n}>
              {n * 100}%
            </option>
          ))}
        </select>
        <button
          title="Zoom in"
          aria-label="Zoom in"
          disabled={!larger}
          onClick={() => setView(String(larger))}
        >
          <Plus />
        </button>
      </div>
      <select
        aria-label="Page gap"
        title="Space between preview pages"
        value={gap}
        onChange={(e) => {
          setGap(+e.target.value);
          localStorage.setItem("pdf-page-gap", e.target.value);
        }}
      >
        {gaps.map((n) => (
          <option key={n} value={n}>
            {n ? "Gap " + n + " px" : "None"}
          </option>
        ))}
      </select>
    </>
  );
  return { zoom, canvas, bar, gap, controls };
}
