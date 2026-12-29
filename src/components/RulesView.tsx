import { useMemo, useState } from "react";
import {
  Plus,
  Search,
  Play,
  Square,
  Pencil,
  Trash2,
  AppWindow,
  Store,
  Globe,
  LayoutGrid,
  Clock,
  ShieldAlert,
  ChevronUp,
  ChevronDown,
  Monitor,
  Power,
  Bell,
} from "lucide-react";
import {
  formatDaysSummary,
  PLACEMENT_LABELS,
  SCHEDULE_MODE_LABELS,
  type AppRule,
  type AppSnapshot,
} from "../types";

interface RulesViewProps {
  snapshot: AppSnapshot;
  onNewRule: () => void;
  onEditRule: (rule: AppRule) => void;
  onDeleteRule: (id: string) => void;
  onToggleRule: (id: string, enabled: boolean) => void;
  onReorderRule: (id: string, newOrder: number) => void;
  onRunRule: (id: string) => void;
  onCloseRule: (id: string) => void;
}

export function RulesView({
  snapshot,
  onNewRule,
  onEditRule,
  onDeleteRule,
  onToggleRule,
  onReorderRule,
  onRunRule,
  onCloseRule,
}: RulesViewProps) {
  const [search, setSearch] = useState("");
  const [profileFilter, setProfileFilter] = useState<string>("all");

  const statusMap = useMemo(() => {
    const m = new Map<string, (typeof snapshot.statuses)[number]>();
    for (const s of snapshot.statuses) m.set(s.ruleId, s);
    return m;
  }, [snapshot.statuses]);

  const profileMap = useMemo(() => {
    const m = new Map<string, (typeof snapshot.config.profiles)[number]>();
    for (const p of snapshot.config.profiles) m.set(p.id, p);
    return m;
  }, [snapshot.config.profiles]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshot.config.rules
      .filter((r) => {
        if (profileFilter !== "all") {
          if (profileFilter === "none" && r.profileId) return false;
          if (profileFilter !== "none" && r.profileId !== profileFilter)
            return false;
        }
        if (!q) return true;
        return r.name.toLowerCase().includes(q);
      })
      .sort(
        (a, b) =>
          a.launchOrder - b.launchOrder ||
          a.name.toLowerCase().localeCompare(b.name.toLowerCase())
      );
  }, [snapshot.config.rules, search, profileFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
            Regras & Aplicativos
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Ordenados pela sequência de abertura (#1 abre primeiro, com intervalo de{" "}
            {snapshot.config.settings.launchGapSecs}s entre apps).
          </p>
        </div>

        <button
          onClick={onNewRule}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Nova Regra
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar regras por nome..."
            className="w-full rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 pl-10 pr-4 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setProfileFilter("all")}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium transition cursor-pointer ${
              profileFilter === "all"
                ? "bg-indigo-600 text-white"
                : "bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400"
            }`}
          >
            Todos
          </button>
          {snapshot.config.profiles.map((p) => (
            <button
              key={p.id}
              onClick={() => setProfileFilter(p.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition cursor-pointer ${
                profileFilter === p.id
                  ? "bg-indigo-600 text-white"
                  : "bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400"
              }`}
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: p.color }}
              />
              {p.name}
            </button>
          ))}
        </div>
      </div>

      {/* List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-zinc-900/70 border border-dashed border-zinc-300 dark:border-zinc-800 p-10 text-center">
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Nenhuma regra encontrada. Clique em <strong>Nova Regra</strong> para adicionar.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {filtered.map((rule) => {
            const st = statusMap.get(rule.id);
            const prof = rule.profileId ? profileMap.get(rule.profileId) : null;
            const TargetIcon =
              rule.target.kind === "storeApp"
                ? Store
                : rule.target.kind === "webUrl"
                  ? Globe
                  : rule.target.kind === "powerToysWorkspace"
                    ? LayoutGrid
                    : AppWindow;
            const targetSummary =
              rule.target.kind === "desktop"
                ? rule.target.path
                : rule.target.kind === "storeApp"
                  ? `${rule.target.displayName} (Microsoft Store)`
                  : rule.target.kind === "powerToysWorkspace"
                    ? `PowerToys Workspace: ${rule.target.workspaceName}`
                    : rule.target.url;

            const placementMode = rule.windowPlacement?.mode ?? "none";

            return (
              <div
                key={rule.id}
                className={`rounded-2xl bg-white dark:bg-zinc-900/90 border p-4 transition ${
                  rule.enabled
                    ? "border-zinc-200 dark:border-zinc-800"
                    : "border-zinc-200/60 dark:border-zinc-800/50 opacity-65"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    {/* Order Controls (continuous 1..N without duplicates) */}
                    <div className="flex flex-col items-center gap-0.5 shrink-0 pt-0.5">
                      <button
                        disabled={rule.launchOrder <= 1}
                        onClick={() =>
                          onReorderRule(rule.id, Math.max(1, rule.launchOrder - 1))
                        }
                        className="p-0.5 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-400 hover:text-zinc-800 dark:hover:text-white disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                        title="Subir na ordem de abertura"
                      >
                        <ChevronUp className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-[11px] font-mono font-bold text-indigo-500">
                        #{rule.launchOrder}
                      </span>
                      <button
                        disabled={rule.launchOrder >= snapshot.config.rules.length}
                        onClick={() => onReorderRule(rule.id, rule.launchOrder + 1)}
                        className="p-0.5 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-400 hover:text-zinc-800 dark:hover:text-white disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                        title="Descer na ordem de abertura"
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-white shadow-sm"
                      style={{ backgroundColor: prof?.color ?? "#6366f1" }}
                    >
                      <TargetIcon className="w-5 h-5" />
                    </div>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-semibold text-zinc-900 dark:text-white truncate">
                          {rule.name}
                        </h3>
                        {prof && (
                          <span
                            className="px-2 py-0.5 rounded-full text-[10px] font-semibold text-white"
                            style={{ backgroundColor: prof.color }}
                          >
                            {prof.name}
                          </span>
                        )}
                        {st?.isRunning && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                            ● Em execução
                          </span>
                        )}
                        {st?.queuedForLaunch && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
                            Na fila de abertura
                          </span>
                        )}
                      </div>

                      <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400 truncate">
                        {targetSummary}
                      </p>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {rule.scheduleMode === "alwaysOnStartup" ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-700 dark:text-emerald-300">
                            <Power className="w-3.5 h-3.5" />
                            Sempre ao ligar
                            {rule.schedules[0]?.days?.length
                              ? ` (${formatDaysSummary(rule.schedules[0].days)})`
                              : ""}
                          </span>
                        ) : rule.scheduleMode === "manualOnly" ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-xs text-zinc-600 dark:text-zinc-300">
                            {SCHEDULE_MODE_LABELS.manualOnly}
                          </span>
                        ) : (
                          rule.schedules.map((s) => (
                            <span
                              key={s.id}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-700 dark:text-zinc-300"
                            >
                              <Clock className="w-3.5 h-3.5 text-indigo-500" />
                              {rule.scheduleMode === "exactTime" && (
                                <span className="text-indigo-500 font-semibold">
                                  Pontual
                                </span>
                              )}
                              <span>{formatDaysSummary(s.days)}</span>
                              <span className="font-mono font-semibold">
                                {s.startTime}
                                {s.endTime ? ` – ${s.endTime}` : "+"}
                              </span>
                            </span>
                          ))
                        )}

                        {rule.notifyOnLaunch && rule.warnBeforeLaunchSecs > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 text-xs">
                            <Bell className="w-3.5 h-3.5" />
                            Aviso {rule.warnBeforeLaunchSecs}s
                          </span>
                        )}

                        {placementMode !== "none" && (
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-300 text-xs">
                            <Monitor className="w-3.5 h-3.5" />
                            {PLACEMENT_LABELS[placementMode]}
                          </span>
                        )}

                        {rule.autoClose && (
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-300 text-xs">
                            <ShieldAlert className="w-3.5 h-3.5" />
                            Auto-fechar
                            {rule.notifyOnClose && rule.warnBeforeCloseMins > 0
                              ? ` (${rule.warnBeforeCloseMins}m antes)`
                              : " (silencioso)"}
                          </span>
                        )}
                      </div>

                      {st?.nextEventLabel && (
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {st.nextEventLabel}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Controls */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => onToggleRule(rule.id, !rule.enabled)}
                      className={`relative w-10 h-6 rounded-full transition cursor-pointer mr-1 ${
                        rule.enabled
                          ? "bg-indigo-600"
                          : "bg-zinc-300 dark:bg-zinc-700"
                      }`}
                      title={rule.enabled ? "Desativar regra" : "Ativar regra"}
                    >
                      <span
                        className={`block w-4 h-4 rounded-full bg-white shadow transform transition ${
                          rule.enabled ? "translate-x-5" : "translate-x-1"
                        }`}
                      />
                    </button>

                    <button
                      onClick={() => onRunRule(rule.id)}
                      className="p-2 rounded-lg text-zinc-500 hover:text-emerald-500 hover:bg-emerald-500/10 transition cursor-pointer"
                      title="Abrir agora"
                    >
                      <Play className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => onCloseRule(rule.id)}
                      className="p-2 rounded-lg text-zinc-500 hover:text-rose-500 hover:bg-rose-500/10 transition cursor-pointer"
                      title="Encerrar agora"
                    >
                      <Square className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => onEditRule(rule)}
                      className="p-2 rounded-lg text-zinc-500 hover:text-indigo-500 hover:bg-indigo-500/10 transition cursor-pointer"
                      title="Editar"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => onDeleteRule(rule.id)}
                      className="p-2 rounded-lg text-zinc-500 hover:text-rose-500 hover:bg-rose-500/10 transition cursor-pointer"
                      title="Excluir"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
