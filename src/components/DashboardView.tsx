import { useMemo } from "react";
import {
  Play,
  Square,
  Plus,
  PauseCircle,
  PlayCircle,
  Clock,
  Activity,
  Layers,
  AlarmClockPlus,
  ShieldCheck,
  Sparkles,
  Palmtree,
  Rocket,
  FastForward,
  PowerOff,
} from "lucide-react";
import {
  DAYS_PT,
  formatCountdown,
  type AppRule,
  type AppSnapshot,
} from "../types";

interface DashboardViewProps {
  snapshot: AppSnapshot;
  onNewRule: () => void;
  onRunRule: (id: string) => void;
  onCloseRule: (id: string) => void;
  onToggleHoliday: () => void;
  onTogglePauseAll: () => void;
  onSnooze: (ruleId: string, mins: number) => void;
  onDismissClose: (ruleId: string) => void;
  onLaunchQueuedNow: (ruleId: string) => void;
  onSnoozeLaunch: (ruleId: string, mins: number) => void;
  onSkipLaunchToday: (ruleId: string) => void;
  onGoToScanner: () => void;
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function DashboardView({
  snapshot,
  onNewRule,
  onRunRule,
  onCloseRule,
  onToggleHoliday,
  onTogglePauseAll,
  onSnooze,
  onDismissClose,
  onLaunchQueuedNow,
  onSnoozeLaunch,
  onSkipLaunchToday,
  onGoToScanner,
}: DashboardViewProps) {
  const { config, statuses, pendingWarnings, pendingLaunches } = snapshot;
  const now = new Date();
  const todayIsoWeekday = now.getDay() === 0 ? 7 : now.getDay();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const nowPercent = (nowMinutes / 1440) * 100;

  const statusMap = useMemo(() => {
    const m = new Map<string, (typeof statuses)[number]>();
    for (const s of statuses) m.set(s.ruleId, s);
    return m;
  }, [statuses]);

  const profileMap = useMemo(() => {
    const m = new Map<string, (typeof config.profiles)[number]>();
    for (const p of config.profiles) m.set(p.id, p);
    return m;
  }, [config.profiles]);

  const holidayProfilesNames = config.profiles
    .filter((p) => p.pauseInHolidayMode)
    .map((p) => p.name);

  const activeWindowRules = config.rules.filter(
    (r) => statusMap.get(r.id)?.inActiveWindow
  );
  const runningRules = config.rules.filter(
    (r) => statusMap.get(r.id)?.isRunning
  );

  const sortedRules = useMemo(
    () =>
      [...config.rules].sort(
        (a, b) =>
          a.launchOrder - b.launchOrder ||
          a.name.toLowerCase().localeCompare(b.name.toLowerCase())
      ),
    [config.rules]
  );

  const todayTimeline = useMemo(() => {
    const items: Array<{
      rule: AppRule;
      color: string;
      startPct: number;
      widthPct: number;
      label: string;
    }> = [];

    for (const rule of sortedRules) {
      if (!rule.enabled || rule.scheduleMode === "manualOnly") continue;
      const prof = rule.profileId ? profileMap.get(rule.profileId) : null;
      if (prof && !prof.enabled) continue;
      const color = prof?.color ?? "#6366f1";

      if (rule.scheduleMode === "alwaysOnStartup") {
        const w = rule.schedules[0];
        if (w && w.days.length > 0 && !w.days.includes(todayIsoWeekday)) continue;
        const endM = w?.endTime ? toMinutes(w.endTime) : 1440;
        items.push({
          rule,
          color,
          startPct: 0,
          widthPct: Math.max(4, (endM / 1440) * 100),
          label: w?.endTime ? `Boot → ${w.endTime}` : "Sempre no boot",
        });
        continue;
      }

      for (const win of rule.schedules) {
        if (!win.days.includes(todayIsoWeekday)) continue;
        const startM = toMinutes(win.startTime);
        const endM = win.endTime
          ? toMinutes(win.endTime) > startM
            ? toMinutes(win.endTime)
            : 1440
          : rule.scheduleMode === "exactTime"
            ? Math.min(1440, startM + 45)
            : 1440;
        const startPct = (startM / 1440) * 100;
        const widthPct = Math.max(3, ((endM - startM) / 1440) * 100);
        items.push({
          rule,
          color,
          startPct,
          widthPct,
          label:
            rule.scheduleMode === "exactTime"
              ? `Pontual ${win.startTime}`
              : win.endTime
                ? `${win.startTime}–${win.endTime}`
                : `${win.startTime}+`,
        });
      }
    }
    return items.sort((a, b) => a.startPct - b.startPct);
  }, [sortedRules, profileMap, todayIsoWeekday]);

  const dayLabel = DAYS_PT.find((d) => d.id === todayIsoWeekday)?.label ?? "";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
            Painel da Rotina
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            {dayLabel}, {now.toLocaleDateString("pt-BR")} ·{" "}
            {now.toLocaleTimeString("pt-BR", {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onToggleHoliday}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
              config.settings.holidayMode
                ? "bg-amber-500/15 border-amber-500/40 text-amber-600 dark:text-amber-300"
                : "bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-zinc-700"
            }`}
            title="Pausa apenas os perfis marcados como Trabalho (ex.: feriados)"
          >
            <Palmtree className="w-4 h-4" />
            {config.settings.holidayMode ? "Feriado: ON" : "Modo Feriado"}
          </button>

          <button
            onClick={onTogglePauseAll}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
              config.settings.pauseAllMode
                ? "bg-rose-500/15 border-rose-500/40 text-rose-600 dark:text-rose-300"
                : "bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-zinc-700"
            }`}
            title="Pausa todos os perfis e todas as automações"
          >
            {config.settings.pauseAllMode ? (
              <>
                <PlayCircle className="w-4 h-4" />
                Pausa Total: ON
              </>
            ) : (
              <>
                <PowerOff className="w-4 h-4" />
                Pausar Tudo
              </>
            )}
          </button>

          <button
            onClick={onNewRule}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Nova Regra
          </button>
        </div>
      </div>

      {/* Pause All Banner */}
      {config.settings.pauseAllMode && (
        <div className="rounded-2xl bg-rose-500/10 border border-rose-500/35 p-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <PauseCircle className="w-6 h-6 text-rose-500 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-rose-600 dark:text-rose-300">
                Pausa Total ativada — todos os perfis estão pausados
              </p>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                {config.settings.pauseAllUntil
                  ? `Nenhuma regra automática será executada até ${config.settings.pauseAllUntil}.`
                  : "Nenhuma abertura ou fechamento automático será executado até você retomar."}
              </p>
            </div>
          </div>
          <button
            onClick={onTogglePauseAll}
            className="px-3.5 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-xs font-semibold transition cursor-pointer shrink-0"
          >
            Retomar tudo
          </button>
        </div>
      )}

      {/* Holiday Banner (Work-only pause) */}
      {config.settings.holidayMode && !config.settings.pauseAllMode && (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Palmtree className="w-6 h-6 text-amber-500 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-amber-700 dark:text-amber-300">
                Modo Feriado ativado — apenas {holidayProfilesNames.join(", ") || "perfis de Trabalho"} pausados
              </p>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                Seus demais perfis (como Pessoal e Estudos) continuam abrindo normalmente!
                {config.settings.holidayUntil
                  ? ` Retorno automático após ${config.settings.holidayUntil}.`
                  : ""}
              </p>
            </div>
          </div>
          <button
            onClick={onToggleHoliday}
            className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold transition cursor-pointer shrink-0"
          >
            Encerrar feriado
          </button>
        </div>
      )}

      {/* Pending Sequential Launches */}
      {pendingLaunches.length > 0 && (
        <div className="space-y-2.5">
          {pendingLaunches.map((l) => (
            <div
              key={l.ruleId}
              className="rounded-2xl bg-indigo-500/10 border border-indigo-500/35 p-4 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3">
                <div className="px-2.5 py-1.5 rounded-xl bg-indigo-500/20 text-indigo-600 dark:text-indigo-300 font-mono text-sm font-bold">
                  {formatCountdown(l.remainingSecs)}
                </div>
                <div>
                  <p className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                    <Rocket className="w-4 h-4 text-indigo-500" />
                    Abrindo {l.ruleName}
                    {l.queueTotal > 1 && (
                      <span className="text-xs font-normal text-indigo-500">
                        (Fila {l.queuePosition}/{l.queueTotal})
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {l.reason}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => onLaunchQueuedNow(l.ruleId)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  Abrir agora
                </button>
                <button
                  onClick={() =>
                    onSnoozeLaunch(
                      l.ruleId,
                      config.settings.defaultSnoozeMins || 15
                    )
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-zinc-200 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-semibold cursor-pointer"
                >
                  <AlarmClockPlus className="w-3.5 h-3.5" />+
                  {config.settings.defaultSnoozeMins || 15}m
                </button>
                <button
                  onClick={() => onSkipLaunchToday(l.ruleId)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-300 text-xs font-semibold cursor-pointer"
                >
                  <FastForward className="w-3.5 h-3.5" />
                  Pular hoje
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pending Close Warnings */}
      {pendingWarnings.length > 0 && (
        <div className="space-y-2.5">
          {pendingWarnings.map((w) => (
            <div
              key={w.ruleId}
              className="rounded-2xl bg-amber-500/10 border border-amber-500/35 p-4 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3">
                <div className="px-2.5 py-1.5 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-300 font-mono text-sm font-bold">
                  {formatCountdown(w.remainingSecs)}
                </div>
                <div>
                  <p className="text-sm font-semibold text-zinc-900 dark:text-white">
                    {w.ruleName} será encerrado às {w.scheduledCloseAt}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Você pode adiar o fechamento ou manter aberto pelo restante do turno.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() =>
                    onSnooze(w.ruleId, config.settings.defaultSnoozeMins || 15)
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
                >
                  <AlarmClockPlus className="w-3.5 h-3.5" />+
                  {config.settings.defaultSnoozeMins || 15} min
                </button>
                <button
                  onClick={() => onDismissClose(w.ruleId)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-600 dark:text-emerald-300 text-xs font-semibold cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Manter hoje
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 p-4">
          <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400 mb-2">
            <span className="text-xs font-medium">Na janela agora</span>
            <Clock className="w-4 h-4 text-indigo-500" />
          </div>
          <p className="text-2xl font-bold text-zinc-900 dark:text-white">
            {activeWindowRules.length}
            <span className="text-sm font-normal text-zinc-400">
              {" "}
              / {config.rules.length} regras
            </span>
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 p-4">
          <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400 mb-2">
            <span className="text-xs font-medium">Apps em execução</span>
            <Activity className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-bold text-zinc-900 dark:text-white">
            {runningRules.length}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 p-4">
          <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400 mb-2">
            <span className="text-xs font-medium">Perfis ativos</span>
            <Layers className="w-4 h-4 text-violet-500" />
          </div>
          <p className="text-2xl font-bold text-zinc-900 dark:text-white">
            {config.profiles.filter((p) => p.enabled).length}
            <span className="text-sm font-normal text-zinc-400">
              {" "}
              / {config.profiles.length}
            </span>
          </p>
        </div>
      </div>

      {config.rules.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-zinc-900/80 border border-dashed border-zinc-300 dark:border-zinc-800 p-10 text-center space-y-4">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-indigo-500/15 text-indigo-500 flex items-center justify-center">
            <Sparkles className="w-6 h-6" />
          </div>
          <div className="max-w-md mx-auto space-y-1">
            <h3 className="text-base font-semibold text-zinc-900 dark:text-white">
              Configure sua primeira rotina de inicialização
            </h3>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Crie regras com abertura sequencial ordenada, posição de janela ou PowerToys Workspaces — ou importe do Startup nativo do Windows.
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 pt-1">
            <button
              onClick={onNewRule}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold cursor-pointer"
            >
              Criar Primeira Regra
            </button>
            <button
              onClick={onGoToScanner}
              className="px-4 py-2 rounded-xl bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 text-sm font-medium cursor-pointer"
            >
              Escanear Startup do Windows
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* 24h Timeline */}
          <div className="rounded-2xl bg-white dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                Linha do Tempo de Hoje ({dayLabel})
              </h2>
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                00:00 — 23:59 · intervalo da fila: {config.settings.launchGapSecs}s
              </span>
            </div>

            {todayTimeline.length === 0 ? (
              <p className="text-xs text-zinc-500 py-4 text-center">
                Nenhuma janela agendada para {dayLabel.toLowerCase()}.
              </p>
            ) : (
              <div className="relative space-y-2.5 pt-5 pb-1">
                <div className="absolute top-0 left-0 right-0 flex justify-between text-[10px] font-mono text-zinc-400 pointer-events-none">
                  {["00h", "04h", "08h", "12h", "16h", "20h", "24h"].map((h) => (
                    <span key={h}>{h}</span>
                  ))}
                </div>

                <div
                  className="absolute top-4 bottom-0 w-0.5 bg-rose-500/80 z-10 pointer-events-none"
                  style={{ left: `${nowPercent}%` }}
                >
                  <div className="w-2 h-2 rounded-full bg-rose-500 -translate-x-[3px] -translate-y-1" />
                </div>

                {todayTimeline.map((item, idx) => (
                  <div
                    key={`${item.rule.id}-${idx}`}
                    className="relative h-8 rounded-lg bg-zinc-100 dark:bg-zinc-950/80 overflow-hidden"
                  >
                    <div
                      className="absolute top-1 bottom-1 rounded-md px-2 flex items-center justify-between text-[11px] font-medium text-white shadow-sm truncate"
                      style={{
                        left: `${item.startPct}%`,
                        width: `${Math.min(100 - item.startPct, item.widthPct)}%`,
                        backgroundColor: item.color,
                      }}
                      title={`${item.rule.name} (${item.label})`}
                    >
                      <span className="truncate">
                        #{item.rule.launchOrder} {item.rule.name}
                      </span>
                      <span className="text-[10px] opacity-85 ml-2 shrink-0 hidden sm:inline">
                        {item.label}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Live Status List */}
          <div className="rounded-2xl bg-white dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
              Status Atual (em ordem de abertura)
            </h2>
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800/80">
              {sortedRules.map((rule) => {
                const st = statusMap.get(rule.id);
                const prof = rule.profileId ? profileMap.get(rule.profileId) : null;
                return (
                  <div
                    key={rule.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-[11px] font-mono text-zinc-400 w-7 shrink-0">
                        #{rule.launchOrder}
                      </span>
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                          st?.isRunning
                            ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]"
                            : st?.queuedForLaunch
                              ? "bg-indigo-400 animate-pulse"
                              : st?.inActiveWindow
                                ? "bg-indigo-500"
                                : "bg-zinc-400 dark:bg-zinc-600"
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                            {rule.name}
                          </span>
                          {prof && (
                            <span
                              className="px-2 py-0.5 rounded-full text-[10px] font-semibold text-white"
                              style={{ backgroundColor: prof.color }}
                            >
                              {prof.name}
                            </span>
                          )}
                          {st?.isRunning && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                              Rodando
                            </span>
                          )}
                          {st?.pausedByHoliday && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-500/15 text-amber-600 dark:text-amber-300">
                              Feriado
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          {st?.nextEventLabel ?? "Sem agendamento ativo"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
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
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
