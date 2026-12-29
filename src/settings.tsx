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
  presetLabel,
  defaultFormat,
  destinations,
  type Destination,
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
export function Preset({
  prefs,
  save,
  destination,
}: PrefProps & { destination?: Destination }) {
  const { styles, page } = prefs.formats[prefs.preset];
  return (
    <label>
      Formatting preset
      <select
        value={prefs.preset}
        onChange={(e) =>
          save(
            destination
              ? {
                  destinationPresets: {
                    ...prefs.destinationPresets,
                    [destination]: +e.target.value,
                  },
                }
              : { preset: +e.target.value },
          )
        }
      >
        {prefs.formats.map((format, i) => (
          <option key={i} value={i}>
            {presetLabel(format, i)}
          </option>
        ))}
      </select>
      <small>
        {styles.displayMath.size} pt display equations · {page.margin} mm
        margins
      </small>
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
  destination,
}: PrefProps & { compact?: boolean; destination?: Destination }) {
  const [category, choose] = useState<Category>("body");
  const [status, notify] = useState("");
  const { formats, preset, google } = prefs;
  const equation = category === "inlineMath" || category === "displayMath";
  const inline = category === "inlineMath";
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
          <Group title="Destination defaults" icon={<FileCog />}>
            {destinations.map((d) => (
              <label key={d}>
                {d}
                <select
                  value={prefs.destinationPresets?.[d] ?? ""}
                  onChange={(e) =>
                    save({
                      destinationPresets: {
                        ...prefs.destinationPresets,
                        [d]:
                          e.target.value === ""
                            ? undefined
                            : Number(e.target.value),
                      },
                    })
                  }
                >
                  <option value="">Use formatting preset</option>
                  {formats.map((item, i) => (
                    <option key={i} value={i}>
                      {presetLabel(item, i)}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <p>
              Selecting a preset in the editor saves it for that destination.
              Edits apply wherever that preset is used.
            </p>
          </Group>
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
        {equation ? (
          <p>
            {destination === "PDF"
              ? "PDF uses KaTeX or the browser math font."
              : destination === "Word"
                ? "Word uses Cambria Math for editable equations."
                : destination === "Google Docs"
                  ? "Google Docs controls converted equation fonts."
                  : "Word uses Cambria Math. PDF uses KaTeX or the browser math font. Google Docs controls converted equation fonts."}{" "}
            Symbol weight follows the original notation.
          </p>
        ) : (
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
        )}
        <div className="grid2" key={category + preset}>
          <NumberBox
            label="Size (pt)"
            min={6}
            max={72}
            step={0.5}
            value={t.size}
            change={(size) => style({ size })}
          />
          {!equation && (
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
          )}
          {!inline && (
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
          )}
          <label>
            Text color
            <input
              type="color"
              value={t.color}
              onChange={(e) => style({ color: e.target.value })}
            />
          </label>
          {!inline && (
            <>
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
            </>
          )}
        </div>
        <p>
          Inline elements follow their paragraph. Rendered equations use
          dedicated math fonts.
        </p>
      </Group>
      <Group title="Equations & diagrams" icon={<FileCog />}>
        <label>
          Diagram appearance
          <select
            value={format.diagramMode ?? "print"}
            onChange={(e) =>
              update({ diagramMode: e.target.value as Format["diagramMode"] })
            }
          >
            <option value="print">Print optimized</option>
            <option value="original">Original colors and background</option>
            <option value="grayscale">Grayscale</option>
          </select>
        </label>
        <p>
          Applies to vector diagrams. Check color-coded information before
          printing in grayscale.
        </p>
        <NumberBox
          label="Minimum equation size (pt)"
          value={format.minEquationSize ?? 9}
          min={6}
          max={24}
          step={0.5}
          change={(minEquationSize) => update({ minEquationSize })}
        />
        <p>
          Limits automatic shrinking. Very wide equations may need landscape
          paper or a smaller margin.
        </p>
        {destination !== "PDF" && (
          <label>
            Equations at risk of formatting loss
            <select
              value={format.equationFallback ?? "image"}
              onChange={(e) =>
                update({
                  equationFallback:
                    e.target.value === "source" ? "source" : "image",
                })
              }
            >
              <option value="image">High-resolution image if possible</option>
              <option value="source">Show original source</option>
            </select>
          </label>
        )}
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
        {(!destination || destination === "Word") && (
          <Check
            value={format.webLayout}
            onChange={(webLayout) => update({ webLayout })}
          >
            Request Web Layout in Word
          </Check>
        )}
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
              presetLabel(format, preset) + ".json",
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
            Equation hover toolbar
            <select
              value={prefs.copy}
              onChange={(e) =>
                save({ copy: e.target.value as typeof prefs.copy })
              }
            >
              <option value="latex">Word, Docs, LaTeX, PNG</option>
              <option value="image">Word, Docs, PNG, LaTeX</option>
              <option value="off">Off</option>
            </select>
          </label>
        </Group>
      )}
    </div>
  );
}
