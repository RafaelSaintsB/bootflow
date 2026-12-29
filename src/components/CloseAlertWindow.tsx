import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  Clock,
  AlarmClockPlus,
  ShieldCheck,
  XCircle,
  Rocket,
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
    <div className="min-h-screen bg-zinc-950 text-zinc-100 p-2.5 flex flex-col gap-2.5 border border-zinc-800/90">
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex h-2 w-2 rounded-full animate-pulse ${
              launches.length > 0 ? "bg-indigo-400" : "bg-amber-400"
            }`}
          />
          <span
            className={`text-xs font-semibold tracking-wide uppercase ${
              launches.length > 0 ? "text-indigo-400" : "text-amber-400"
            }`}
          >
            BootFlow ·{" "}
            {launches.length > 0 && warnings.length > 0
              ? "Abertura e encerramento"
              : launches.length > 0
                ? "Abrindo aplicativo"
                : "Encerramento próximo"}
          </span>
        </div>
      </div>

      {/* Upcoming Launch Notifications */}
      {launches.map((l) => {
        const disabled = busyId === l.ruleId;
        return (
          <div
            key={`launch-${l.ruleId}`}
            className="rounded-xl bg-zinc-900/95 border border-indigo-500/35 p-3 shadow-lg flex flex-col gap-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <Rocket className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                  <p className="text-sm font-semibold text-white truncate">
                    {l.ruleName}
                  </p>
                </div>
                <p className="text-xs text-zinc-400 truncate mt-0.5">
                  {l.profileName ? `${l.profileName} · ` : ""}
                  {l.queueTotal > 1
                    ? `Fila ${l.queuePosition} de ${l.queueTotal} · `
                    : ""}
                  {l.reason}
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-lg bg-indigo-500/15 border border-indigo-500/35 px-2 py-1 text-indigo-300 font-mono text-xs font-semibold shrink-0">
                <Clock className="w-3.5 h-3.5" />
                {formatCountdown(l.remainingSecs)}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                disabled={disabled}
                onClick={() =>
                  runAction(l.ruleId, () => api.launchQueuedNow(l.ruleId))
                }
                className="flex items-center justify-center gap-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 px-2 py-1.5 text-[11px] font-medium text-white transition cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                Abrir agora
              </button>
              <button
                disabled={disabled}
                onClick={() =>
                  runAction(l.ruleId, () =>
                    api.snoozeLaunch(l.ruleId, defaultSnooze)
                  )
                }
                className="flex items-center justify-center gap-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-50 px-2 py-1.5 text-[11px] font-medium text-zinc-200 transition cursor-pointer"
              >
                <AlarmClockPlus className="w-3.5 h-3.5" />
                +{defaultSnooze}m
              </button>
              <button
                disabled={disabled}
                onClick={() =>
                  runAction(l.ruleId, () => api.skipLaunchToday(l.ruleId))
                }
                className="flex items-center justify-center gap-1 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/30 disabled:opacity-50 px-2 py-1.5 text-[11px] font-medium text-rose-300 transition cursor-pointer"
              >
                <FastForward className="w-3.5 h-3.5" />
                Pular hoje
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
            className="rounded-xl bg-zinc-900/95 border border-amber-500/30 p-3 shadow-lg flex flex-col gap-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white truncate">
                  {w.ruleName}
                </p>
                <p className="text-xs text-zinc-400">
                  {w.profileName ? `${w.profileName} · ` : ""}
                  Fecha às {w.scheduledCloseAt}
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-lg bg-amber-500/15 border border-amber-500/30 px-2 py-1 text-amber-300 font-mono text-xs font-semibold shrink-0">
                <Clock className="w-3.5 h-3.5" />
                {formatCountdown(w.remainingSecs)}
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              <button
                disabled={disabled}
                onClick={() =>
                  runAction(w.ruleId, () =>
                    api.snoozeClose(w.ruleId, defaultSnooze)
                  )
                }
                className="flex items-center justify-center gap-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 px-2 py-1.5 text-[11px] font-medium text-white transition cursor-pointer"
                title={`Adiar encerramento em ${defaultSnooze} minutos`}
              >
                <AlarmClockPlus className="w-3.5 h-3.5" />
                +{defaultSnooze}m
              </button>
              <button
                disabled={disabled}
                onClick={() =>
                  runAction(w.ruleId, () => api.snoozeClose(w.ruleId, 30))
                }
                className="rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-50 px-2 py-1.5 text-[11px] font-medium text-zinc-200 transition cursor-pointer"
              >
                +30m
              </button>
              <button
                disabled={disabled}
                onClick={() =>
                  runAction(w.ruleId, () => api.dismissCloseToday(w.ruleId))
                }
                className="flex items-center justify-center gap-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 disabled:opacity-50 px-2 py-1.5 text-[11px] font-medium text-emerald-300 transition cursor-pointer"
                title="Manter aberto hoje"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Manter
              </button>
              <button
                disabled={disabled}
                onClick={() =>
                  runAction(w.ruleId, () => api.closeRuleNow(w.ruleId))
                }
                className="flex items-center justify-center gap-1 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/30 disabled:opacity-50 px-2 py-1.5 text-[11px] font-medium text-rose-300 transition cursor-pointer"
                title="Encerrar agora"
              >
                <XCircle className="w-3.5 h-3.5" />
                Fechar
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
