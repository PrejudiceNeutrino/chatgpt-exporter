import { useState, type ReactNode } from "react";
import {
  ChevronRight,
  FileInput,
  FileOutput,
  RotateCcw,
  Type,
  LayoutTemplate,
  FileCog,
  Settings2,
} from "lucide-react";
import {
  categories,
  type Category,
  type Typography,
  type Format,
} from "./model";
import {
  fonts,
  labels,
  names,
  defaultFormat,
  destinations,
  validateFormat,
} from "./presets";
import { download, type PrefProps } from "./prefs";

export function Check({
  value,
  onChange,
  children,
}: {
  value: boolean;
  onChange: (v: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label className="check">
      <input
        type="checkbox"
        checked={value}
        onChange={(e) => onChange(e.target.checked)}
      />
      {children}
    </label>
  );
}
function NumberBox({
  label,
  value,
  min,
  max,
  step = 1,
  change,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  change: (n: number) => void;
}) {
  const [draft, set] = useState<string>();
  function finish() {
    if (draft !== undefined && draft !== "" && Number.isFinite(+draft))
      change(Math.min(max, Math.max(min, +draft)));
    set(undefined);
  }
  return (
    <label>
      {label}
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={draft ?? value}
        onChange={(e) => set(e.target.value)}
        onBlur={finish}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
    </label>
  );
}
export function Preset({ prefs, save }: PrefProps) {
  return (
    <label>
      Formatting preset
      <select
        value={prefs.preset}
        onChange={(e) => save({ preset: +e.target.value })}
      >
        {names.map((n, i) => (
          <option key={n} value={i}>
            {n}
          </option>
        ))}
      </select>
    </label>
  );
}
function Group({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <details>
      <summary>
        {icon}
        {title}
        <ChevronRight size={18} />
      </summary>
      <div className="group">{children}</div>
    </details>
  );
}
export function Settings({
  prefs,
  save,
  compact = false,
}: PrefProps & { compact?: boolean }) {
  const [category, choose] = useState<Category>("body");
  const [status, notify] = useState("");
  const { formats, preset, google } = prefs;
  const format = formats[preset],
    { styles, page } = format,
    t = styles[category];
  function update(patch: Partial<Format>) {
    save({
      formats: formats.map((f, i) => (i === preset ? { ...f, ...patch } : f)),
    });
  }
  const style = (patch: Partial<Typography>) =>
    update({ styles: { ...styles, [category]: { ...t, ...patch } } });
  return (
    <div className="settings stack">
      {!compact && (
        <>
          <fieldset>
            <legend>Only include ChatGPT responses</legend>
            <Check value={prefs.omitAll} onChange={(v) => save({ omitAll: v })}>
              Entire conversation exports
            </Check>
            <Check
              value={prefs.omitSingle}
              onChange={(v) => save({ omitSingle: v })}
            >
              Single response exports
            </Check>
            <p>When checked, your prompts stay out of the exported file.</p>
          </fieldset>
          <Preset prefs={prefs} save={save} />
        </>
      )}
      <Group title="Typography" icon={<Type />}>
        <label>
          Content style
          <select
            value={category}
            onChange={(e) => choose(e.target.value as Category)}
          >
            {categories.map((k, i) => (
              <option key={k} value={k}>
                {labels[i]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Font family
          <select
            value={t.font}
            onChange={(e) => style({ font: e.target.value })}
          >
            {fonts.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </label>
        <div className="grid2" key={category + preset}>
          <NumberBox
            label="Size (pt)"
            min={6}
            max={72}
            step={0.5}
            value={t.size}
            change={(size) => style({ size })}
          />
          <label>
            Weight
            <select
              value={t.weight}
              onChange={(e) => style({ weight: +e.target.value })}
            >
              <option value="400">Regular</option>
              <option value="700">Bold</option>
            </select>
          </label>
          <label>
            Alignment
            <select
              value={t.align}
              onChange={(e) =>
                style({ align: e.target.value as Typography["align"] })
              }
            >
              {["left", "center", "right", "justify"].map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </label>
          <label>
            Text color
            <input
              type="color"
              value={t.color}
              onChange={(e) => style({ color: e.target.value })}
            />
          </label>
          <NumberBox
            label="Line spacing"
            min={1}
            max={3}
            step={0.05}
            value={t.line}
            change={(line) => style({ line })}
          />
          <div />
          <NumberBox
            label="Before (pt)"
            min={0}
            max={80}
            value={t.before}
            change={(before) => style({ before })}
          />
          <NumberBox
            label="After (pt)"
            min={0}
            max={80}
            value={t.after}
            change={(after) => style({ after })}
          />
        </div>
        <p>
          Inline elements follow their paragraph. Rendered equations use
          dedicated math fonts.
        </p>
      </Group>
      <Group title="Page layout" icon={<LayoutTemplate />}>
        <div className="grid2">
          <label>
            Paper
            <select
              value={page.size}
              onChange={(e) =>
                update({
                  page: { ...page, size: e.target.value as typeof page.size },
                })
              }
            >
              {["A4", "Letter", "Legal"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <NumberBox
            label="Margin (mm)"
            value={page.margin}
            min={5}
            max={40}
            change={(margin) => update({ page: { ...page, margin } })}
          />
        </div>
        <Check
          value={page.landscape}
          onChange={(landscape) => update({ page: { ...page, landscape } })}
        >
          Landscape
        </Check>
        <Check
          value={format.webLayout}
          onChange={(webLayout) => update({ webLayout })}
        >
          Request Web Layout in Word
        </Check>
      </Group>
      {!compact && (
        <Group title="Google Docs" icon={<FileCog />}>
          <Check
            value={google.pageless}
            onChange={(pageless) => save({ google: { ...google, pageless } })}
          >
            Use pageless mode
          </Check>
          <label>
            Equations
            <select
              value={google.mode}
              onChange={(e) =>
                save({
                  google: {
                    ...google,
                    mode: e.target.value as typeof google.mode,
                  },
                })
              }
            >
              <option value="convert">Convert Word + source appendix</option>
              <option value="source">Editable LaTeX source</option>
            </select>
          </label>
          <p>
            Google may flatten converted equations. Choose a folder in the
            export preview.
          </p>
        </Group>
      )}
      <Group title="Manage preset" icon={<Settings2 />}>
        <button
          onClick={() =>
            download(
              new Blob([JSON.stringify(format, null, 2)], {
                type: "application/json",
              }),
              names[preset] + ".json",
            )
          }
        >
          <FileOutput />
          Export formatting
        </button>
        <label className="file">
          <FileInput />
          Import into current preset
          <input
            type="file"
            accept=".json,application/json"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              try {
                if (file.size > 50000) throw Error();
                update(validateFormat(JSON.parse(await file.text())));
                notify("Formatting imported.");
              } catch {
                notify("Invalid formatting file. Your preset is unchanged.");
              }
            }}
          />
        </label>
        <button
          onClick={() => {
            update(defaultFormat(preset));
            notify("Preset reset.");
          }}
        >
          <RotateCcw />
          Reset this preset
        </button>
        {status && <p role="status">{status}</p>}
      </Group>
      {!compact && (
        <Group title="Toolbar & equation copy" icon={<Settings2 />}>
          {destinations.map((d) => (
            <Check
              key={d}
              value={prefs.visible.includes(d)}
              onChange={(v) =>
                save({
                  visible: v
                    ? [...prefs.visible, d]
                    : prefs.visible.filter((x) => x !== d),
                })
              }
            >
              {d}
            </Check>
          ))}
          <label>
            Copy on equation hover
            <select
              value={prefs.copy}
              onChange={(e) =>
                save({ copy: e.target.value as typeof prefs.copy })
              }
            >
              <option value="latex">LaTeX source</option>
              <option value="image">Rendered image (PNG)</option>
              <option value="off">Off</option>
            </select>
          </label>
        </Group>
      )}
    </div>
  );
}
