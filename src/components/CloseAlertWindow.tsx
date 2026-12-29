import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  Clock,
  AlarmClockPlus,
  ShieldCheck,
  XCircle,
  FastForward,
  Play,
} from "lucide-react";
import { api } from "../api";
import {
  formatCountdown,
  type AppSnapshot,
  type PendingCloseWarning,
  type PendingLaunchNotification,
} from "../types";
import { BrandMark } from "./BrandMark";

export function CloseAlertWindow() {
  const [warnings, setWarnings] = useState<PendingCloseWarning[]>([]);
  const [launches, setLaunches] = useState<PendingLaunchNotification[]>([]);
  const [defaultSnooze, setDefaultSnooze] = useState(15);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.classList.add("dark");
    api.getSnapshot().then((snap) => {
      setWarnings(snap.pendingWarnings);
      setLaunches(snap.pendingLaunches);
      setDefaultSnooze(snap.config.settings.defaultSnoozeMins || 15);
    });

    const unlistenPromise = listen<AppSnapshot>("planner-state-updated", (ev) => {
      setWarnings(ev.payload.pendingWarnings);
      setLaunches(ev.payload.pendingLaunches);
      setDefaultSnooze(ev.payload.config.settings.defaultSnoozeMins || 15);
    });

    const timer = setInterval(() => {
      setWarnings((prev) =>
        prev.map((w) => ({
          ...w,
          remainingSecs: Math.max(0, w.remainingSecs - 1),
        }))
      );
      setLaunches((prev) =>
        prev.map((l) => ({
          ...l,
          remainingSecs: Math.max(0, l.remainingSecs - 1),
        }))
      );
    }, 1000);

    return () => {
      clearInterval(timer);
      unlistenPromise.then((fn) => fn());
    };
  }, []);

  const runAction = async (ruleId: string, fn: () => Promise<unknown>) => {
    setBusyId(ruleId);
    try {
      await fn();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      className="min-h-screen w-full max-w-full overflow-x-hidden box-border p-2.5 flex flex-col gap-2"
      style={{
        backgroundColor: "var(--bf-canvas)",
        color: "var(--bf-text)",
        border: "1px solid var(--bf-border-strong)",
      }}
    >
      <div className="flex items-center justify-between px-0.5 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <BrandMark size={20} className="shrink-0" />
          <span
            className="text-xs font-semibold tracking-tight shrink-0"
            style={{ color: "var(--bf-text)" }}
          >
            BootFlow
          </span>
          <span
            className="text-[11px] font-mono truncate"
            style={{
              color: launches.length > 0 ? "var(--bf-accent)" : "var(--bf-coral)",
            }}
          >
            {launches.length > 0 && warnings.length > 0
              ? "Fila & Encerramento"
              : launches.length > 0
                ? "Fila de Abertura"
                : "Encerramento"}
          </span>
        </div>
      </div>

      {/* Upcoming Launch Notifications */}
      {launches.map((l) => {
        const disabled = busyId === l.ruleId;
        return (
          <div
            key={`launch-${l.ruleId}`}
            className="rounded-xl p-2.5 flex flex-col gap-2 min-w-0"
            style={{
              backgroundColor: "var(--bf-surface)",
              border: "1px solid var(--bf-accent-border)",
            }}
          >
            <div className="flex items-start justify-between gap-2 min-w-0">
              <div className="min-w-0 flex-1">
                <p
                  className="text-xs font-semibold truncate"
                  style={{ color: "var(--bf-text)" }}
                >
                  {l.ruleName}
                </p>
                <p
                  className="text-[11px] truncate mt-0.5"
                  style={{ color: "var(--bf-text-muted)" }}
                >
                  {l.profileName ? `${l.profileName} · ` : ""}
                  {l.queueTotal > 1
                    ? `Fila ${l.queuePosition}/${l.queueTotal} · `
                    : ""}
                  {l.reason}
                </p>
              </div>
              <div
                className="flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[11px] font-bold tabular shrink-0"
                style={{
                  backgroundColor: "var(--bf-accent-soft)",
                  border: "1px solid var(--bf-accent-border)",
                  color: "var(--bf-accent)",
                }}
              >
                <Clock className="w-3 h-3 shrink-0" />
                {formatCountdown(l.remainingSecs)}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                disabled={disabled}
                onClick={() =>
                  runAction(l.ruleId, () => api.launchQueuedNow(l.ruleId))
                }
                className="bf-btn-primary flex items-center justify-center gap-1 px-1.5 py-1.5 text-[11px] truncate cursor-pointer disabled:opacity-50"
              >
                <Play className="w-3 h-3 shrink-0" />
                <span className="truncate">Abrir</span>
              </button>
              <button
                disabled={disabled}
                onClick={() =>
                  runAction(l.ruleId, () =>
                    api.snoozeLaunch(l.ruleId, defaultSnooze)
                  )
                }
                className="bf-btn-secondary flex items-center justify-center gap-1 px-1.5 py-1.5 text-[11px] truncate cursor-pointer disabled:opacity-50"
              >
                <AlarmClockPlus className="w-3 h-3 shrink-0" />
                <span>+{defaultSnooze}m</span>
              </button>
              <button
                disabled={disabled}
                onClick={() =>
                  runAction(l.ruleId, () => api.skipLaunchToday(l.ruleId))
                }
                className="flex items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 text-[11px] font-semibold truncate cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor: "var(--bf-coral-soft)",
                  border: "1px solid var(--bf-coral-border)",
                  color: "var(--bf-coral)",
                }}
              >
                <FastForward className="w-3 h-3 shrink-0" />
                <span className="truncate">Pular</span>
              </button>
            </div>
          </div>
        );
      })}

      {/* Pending Close Warnings */}
      {warnings.map((w) => {
        const disabled = busyId === w.ruleId;
        return (
          <div
            key={`close-${w.ruleId}`}
            className="rounded-xl p-2.5 flex flex-col gap-2 min-w-0"
            style={{
              backgroundColor: "var(--bf-surface)",
              border: "1px solid var(--bf-coral-border)",
            }}
          >
            <div className="flex items-start justify-between gap-2 min-w-0">
              <div className="min-w-0 flex-1">
                <p
                  className="text-xs font-semibold truncate"
                  style={{ color: "var(--bf-text)" }}
                >
                  {w.ruleName}
                </p>
                <p
                  className="text-[11px] truncate"
                  style={{ color: "var(--bf-text-muted)" }}
                >
                  {w.profileName ? `${w.profileName} · ` : ""}
                  Fecha às {w.scheduledCloseAt}
                </p>
              </div>
              <div
                className="flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[11px] font-bold tabular shrink-0"
                style={{
                  backgroundColor: "var(--bf-coral-soft)",
                  border: "1px solid var(--bf-coral-border)",
                  color: "var(--bf-coral)",
                }}
              >
                <Clock className="w-3 h-3 shrink-0" />
                {formatCountdown(w.remainingSecs)}
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1">
              <button
                disabled={disabled}
                onClick={() =>
                  runAction(w.ruleId, () =>
                    api.snoozeClose(w.ruleId, defaultSnooze)
                  )
                }
                className="bf-btn-primary flex items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] cursor-pointer disabled:opacity-50"
              >
                <AlarmClockPlus className="w-3 h-3 shrink-0" />
                <span>+{defaultSnooze}m</span>
              </button>
              <button
                disabled={disabled}
                onClick={() =>
                  runAction(w.ruleId, () => api.snoozeClose(w.ruleId, 30))
                }
                className="bf-btn-secondary px-1 py-1.5 text-[11px] cursor-pointer disabled:opacity-50"
              >
                +30m
              </button>
              <button
                disabled={disabled}
                onClick={() =>
                  runAction(w.ruleId, () => api.dismissCloseToday(w.ruleId))
                }
                className="flex items-center justify-center gap-0.5 rounded-lg px-1 py-1.5 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor: "var(--bf-mint-soft)",
                  border: "1px solid var(--bf-mint-border)",
                  color: "var(--bf-mint)",
                }}
              >
                <ShieldCheck className="w-3 h-3 shrink-0" />
                <span className="truncate">Manter</span>
              </button>
              <button
                disabled={disabled}
                onClick={() =>
                  runAction(w.ruleId, () => api.closeRuleNow(w.ruleId))
                }
                className="flex items-center justify-center gap-0.5 rounded-lg px-1 py-1.5 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor: "var(--bf-coral-soft)",
                  border: "1px solid var(--bf-coral-border)",
                  color: "var(--bf-coral)",
                }}
              >
                <XCircle className="w-3 h-3 shrink-0" />
                <span className="truncate">Fechar</span>
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
