import { Monitor } from "lucide-react";
import {
  PLACEMENT_LABELS,
  type MonitorInfo,
  type WindowPlacement,
  type WindowPlacementMode,
} from "../types";

interface MonitorPlacementPickerProps {
  placement: WindowPlacement;
  monitors: MonitorInfo[];
  onChange: (patch: Partial<WindowPlacement>) => void;
}

const QUICK_MODES: Array<{ mode: WindowPlacementMode; label: string }> = [
  { mode: "none", label: "Padrão" },
  { mode: "leftHalf", label: "50% Esq." },
  { mode: "rightHalf", label: "50% Dir." },
  { mode: "topHalf", label: "50% Sup." },
  { mode: "bottomHalf", label: "50% Inf." },
  { mode: "maximized", label: "Maximizado" },
  { mode: "center", label: "Centro" },
  { mode: "minimized", label: "Minimizado" },
  { mode: "topLeft", label: "Sup. Esq." },
  { mode: "topRight", label: "Sup. Dir." },
  { mode: "bottomLeft", label: "Inf. Esq." },
  { mode: "bottomRight", label: "Inf. Dir." },
  { mode: "custom", label: "Custom" },
];

function getPreviewBox(mode: WindowPlacementMode): {
  left: string;
  top: string;
  width: string;
  height: string;
  label: string;
} | null {
  switch (mode) {
    case "maximized":
      return { left: "3%", top: "5%", width: "94%", height: "90%", label: "MAX" };
    case "minimized":
      return { left: "32%", top: "76%", width: "36%", height: "18%", label: "MIN" };
    case "leftHalf":
      return { left: "3%", top: "5%", width: "45.5%", height: "90%", label: "50% ESQ" };
    case "rightHalf":
      return { left: "51.5%", top: "5%", width: "45.5%", height: "90%", label: "50% DIR" };
    case "topHalf":
      return { left: "3%", top: "5%", width: "94%", height: "43%", label: "50% SUP" };
    case "bottomHalf":
      return { left: "3%", top: "52%", width: "94%", height: "43%", label: "50% INF" };
    case "topLeft":
      return { left: "3%", top: "5%", width: "45.5%", height: "43%", label: "Q1" };
    case "topRight":
      return { left: "51.5%", top: "5%", width: "45.5%", height: "43%", label: "Q2" };
    case "bottomLeft":
      return { left: "3%", top: "52%", width: "45.5%", height: "43%", label: "Q3" };
    case "bottomRight":
      return { left: "51.5%", top: "52%", width: "45.5%", height: "43%", label: "Q4" };
    case "center":
      return { left: "14%", top: "11%", width: "72%", height: "78%", label: "72% × 78%" };
    case "custom":
      return { left: "12%", top: "12%", width: "64%", height: "68%", label: "CUSTOM" };
    default:
      return null;
  }
}

export function MonitorPlacementPicker({
  placement,
  monitors,
  onChange,
}: MonitorPlacementPickerProps) {
  const mode = placement.mode ?? "none";
  const box = getPreviewBox(mode);

  return (
    <div
      className="rounded-xl p-4 space-y-3"
      style={{
        backgroundColor: "var(--bf-surface)",
        border: "1px solid var(--bf-border)",
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Monitor className="w-4 h-4" style={{ color: "var(--bf-accent)" }} />
          <span className="text-xs font-semibold" style={{ color: "var(--bf-text)" }}>
            Posição da Janela
          </span>
          <span
            className="font-mono text-[11px] tabular"
            style={{ color: "var(--bf-accent)" }}
          >
            {PLACEMENT_LABELS[mode]}
          </span>
        </div>

        <select
          disabled={mode === "none"}
          value={placement.monitorIndex ?? ""}
          onChange={(e) =>
            onChange({
              monitorIndex: e.target.value === "" ? null : Number(e.target.value),
            })
          }
          aria-label="Monitor de destino"
          className="bf-input px-2.5 py-1 text-xs disabled:opacity-45"
        >
          <option value="">Monitor principal</option>
          {monitors.map((m) => (
            <option key={m.index} value={m.index}>
              {m.name}
            </option>
          ))}
        </select>
      </div>

      {/* Tactile Visual Monitor Preview + Clickable Halves/Quadrants */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-stretch">
        <div
          className="md:col-span-5 relative h-28 rounded-lg overflow-hidden select-none"
          style={{
            backgroundColor: "var(--bf-field)",
            border: "1px solid var(--bf-border-strong)",
          }}
        >
          {/* Subtle interactive quadrant hit areas */}
          <div className="absolute inset-1.5 grid grid-cols-2 grid-rows-2 gap-1">
            <button
              type="button"
              onClick={() => onChange({ mode: "topLeft" })}
              title="Canto superior esquerdo"
              className="rounded transition cursor-pointer hover:bg-white/5"
              style={{ border: "1px dashed var(--bf-border)" }}
            />
            <button
              type="button"
              onClick={() => onChange({ mode: "topRight" })}
              title="Canto superior direito"
              className="rounded transition cursor-pointer hover:bg-white/5"
              style={{ border: "1px dashed var(--bf-border)" }}
            />
            <button
              type="button"
              onClick={() => onChange({ mode: "bottomLeft" })}
              title="Canto inferior esquerdo"
              className="rounded transition cursor-pointer hover:bg-white/5"
              style={{ border: "1px dashed var(--bf-border)" }}
            />
            <button
              type="button"
              onClick={() => onChange({ mode: "bottomRight" })}
              title="Canto inferior direito"
              className="rounded transition cursor-pointer hover:bg-white/5"
              style={{ border: "1px dashed var(--bf-border)" }}
            />
          </div>

          {box ? (
            <div
              className="absolute rounded flex items-center justify-center font-mono text-[10px] font-bold pointer-events-none transition-all duration-150"
              style={{
                left: box.left,
                top: box.top,
                width: box.width,
                height: box.height,
                backgroundColor: "var(--bf-accent-soft)",
                border: "2px solid var(--bf-accent)",
                color: "var(--bf-accent)",
              }}
            >
              {box.label}
            </div>
          ) : (
            <div
              className="absolute inset-0 flex items-center justify-center text-[11px] pointer-events-none"
              style={{ color: "var(--bf-text-muted)" }}
            >
              Posição nativa do app
            </div>
          )}
        </div>

        {/* Preset tactile buttons */}
        <div className="md:col-span-7 flex flex-wrap gap-1.5 content-start">
          {QUICK_MODES.map((item) => {
            const active = mode === item.mode;
            return (
              <button
                key={item.mode}
                type="button"
                onClick={() => onChange({ mode: item.mode })}
                className="px-2.5 py-1.5 rounded-md text-[11px] font-medium transition cursor-pointer"
                style={
                  active
                    ? {
                        backgroundColor: "var(--bf-accent)",
                        color: "var(--bf-accent-ink)",
                        fontWeight: 700,
                      }
                    : {
                        backgroundColor: "var(--bf-field)",
                        border: "1px solid var(--bf-border)",
                        color: "var(--bf-text-secondary)",
                      }
                }
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {mode === "custom" && (
        <div className="grid grid-cols-4 gap-2 pt-1">
          {(
            [
              ["x", "X (px)", 0],
              ["y", "Y (px)", 0],
              ["width", "Largura", 1200],
              ["height", "Altura", 800],
            ] as const
          ).map(([field, label, fallback]) => (
            <div key={field}>
              <label
                className="block text-[11px] mb-1"
                style={{ color: "var(--bf-text-muted)" }}
              >
                {label}
              </label>
              <input
                type="number"
                value={placement[field] ?? fallback}
                onChange={(e) =>
                  onChange({
                    [field]: Number(e.target.value) || 0,
                  })
                }
                className="bf-input w-full px-2.5 py-1.5 text-xs font-mono tabular"
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
