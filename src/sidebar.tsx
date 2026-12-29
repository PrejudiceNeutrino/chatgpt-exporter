import { useEffect, useRef, useState, type ReactNode } from "react";

const key = "export-sidebar-width";
const initial = 336;
const minimum = 288;
const limit = () => Math.max(minimum, Math.min(640, window.innerWidth - 440));
const clamp = (n: number, max: number) =>
  Math.min(max, Math.max(minimum, Math.round(n)));

export function Sidebar({ children }: { children: ReactNode }) {
  const [preferred, setPreferred] = useState(
    () => Number(localStorage.getItem(key)) || initial,
  );
  const [max, setMax] = useState(limit);
  const width = clamp(preferred, max);
  const offset = useRef(0);
  useEffect(() => {
    const resize = () => setMax(limit());
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  function save(value: number) {
    const next = clamp(value, max);
    setPreferred(next);
    localStorage.setItem(key, String(next));
  }
  return (
    <>
      <aside id="export-settings" className="ui no-print" style={{ width }}>
        {children}
      </aside>
      <div
        className="splitter no-print"
        role="separator"
        tabIndex={0}
        aria-label="Settings panel width"
        aria-orientation="vertical"
        aria-controls="export-settings"
        aria-valuemin={minimum}
        aria-valuemax={max}
        aria-valuenow={width}
        title="Drag to resize settings or double-click to reset"
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          offset.current = e.clientX - width;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            setPreferred(clamp(e.clientX - offset.current, max));
        }}
        onLostPointerCapture={() => save(width)}
        onDoubleClick={() => save(initial)}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 40 : 10;
          const actions: Record<string, number> = {
            ArrowLeft: width - step,
            ArrowRight: width + step,
            Home: minimum,
            End: max,
            Enter: initial,
          };
          if (Object.hasOwn(actions, e.key)) {
            e.preventDefault();
            save(actions[e.key]);
          }
        }}
      />
    </>
  );
}
