import { useEffect, useMemo, useState } from "react";
import {
  FolderOpen,
  Globe,
  AppWindow,
  Store,
  Plus,
  Trash2,
  Search,
  Loader2,
  Clock,
  ShieldAlert,
  LayoutGrid,
  Power,
  AlarmClock,
  Hand,
  ExternalLink,
  RefreshCw,
  Play,
  Square,
  Save,
  X,
} from "lucide-react";
import { api } from "../api";
import {
  DAYS_PT,
  type AppRule,
  type AppTarget,
  type BrowserInfo,
  type DefaultRuleTemplate,
  type InstalledStartApp,
  type MonitorInfo,
  type PowerToysInfo,
  type Profile,
  type RuleRuntimeStatus,
  type ScheduleMode,
  type ScheduleWindow,
} from "../types";
import { MonitorPlacementPicker } from "./MonitorPlacementPicker";

interface RuleInspectorProps {
  initialRule: AppRule | null;
  status?: RuleRuntimeStatus | null;
  slotRange?: { min: number; max: number; count: number; label: string } | null;
  profiles: Profile[];
  defaultTemplate: DefaultRuleTemplate;
  nextLaunchOrder: number;
  totalRules: number;
  migrationHint?: { entryId: string; entryName: string } | null;
  onSave: (rule: AppRule) => Promise<void>;
  onDelete?: (ruleId: string) => Promise<void>;
  onRunNow?: (ruleId: string) => Promise<void>;
  onCloseNow?: (ruleId: string) => Promise<void>;
  onCancelNew?: () => void;
  onAfterMigrateDisable?: (entryId: string) => Promise<void>;
}

const SCHEDULE_PRESETS = [
  {
    label: "Expediente 08:00–18:00",
    days: [1, 2, 3, 4, 5],
    startTime: "08:00",
    endTime: "18:00",
  },
  {
    label: "Manhã 08:00–12:00",
    days: [1, 2, 3, 4, 5],
    startTime: "08:00",
    endTime: "12:00",
  },
  {
    label: "Tarde 13:30–18:00",
    days: [1, 2, 3, 4, 5],
    startTime: "13:30",
    endTime: "18:00",
  },
  {
    label: "Noite 19:00–23:30",
    days: [1, 2, 3, 4, 5, 6, 7],
    startTime: "19:00",
    endTime: "23:30",
  },
  {
    label: "Fim de semana",
    days: [6, 7],
    startTime: "09:00",
    endTime: "22:00",
  },
];

function makeScheduleFromTemplate(tpl: DefaultRuleTemplate): ScheduleWindow {
  return {
    id: crypto.randomUUID(),
    days: tpl.days.length > 0 ? [...tpl.days] : [1, 2, 3, 4, 5],
    startTime: tpl.startTime || "08:00",
    endTime: tpl.autoClose ? tpl.endTime ?? "18:00" : tpl.endTime ?? null,
  };
}

export function makeEmptyRule(
  profiles: Profile[],
  tpl: DefaultRuleTemplate,
  nextLaunchOrder: number
): AppRule {
  const validProfileId =
    tpl.profileId && profiles.some((p) => p.id === tpl.profileId)
      ? tpl.profileId
      : profiles[0]?.id ?? null;

  return {
    id: "",
    name: "",
    enabled: true,
    profileId: validProfileId,
    target: {
      kind: "desktop",
      path: "",
      args: null,
      workingDir: null,
      processName: null,
    },
    scheduleMode: tpl.scheduleMode ?? "timeWindow",
    schedules: [makeScheduleFromTemplate(tpl)],
    launchOrder: nextLaunchOrder,
    launchOnBootIfInWindow: tpl.launchOnBootIfInWindow ?? true,
    launchDelaySecs: tpl.launchDelaySecs ?? 0,
    notifyOnLaunch: tpl.notifyOnLaunch ?? true,
    warnBeforeLaunchSecs: tpl.warnBeforeLaunchSecs ?? 10,
    windowPlacement: {
      mode: tpl.windowPlacementMode ?? "none",
      monitorIndex: null,
      x: null,
      y: null,
      width: null,
      height: null,
    },
    autoClose: tpl.autoClose ?? false,
    notifyOnClose: tpl.notifyOnClose ?? true,
    closeGracefulFirst: tpl.closeGracefulFirst ?? true,
    forceCloseAfterSecs: tpl.forceCloseAfterSecs ?? 10,
    warnBeforeCloseMins: tpl.warnBeforeCloseMins ?? 5,
    onlyLaunchOncePerWindow: tpl.onlyLaunchOncePerWindow ?? true,
    notes: null,
  };
}

function buildRuleDraft(
  initialRule: AppRule | null,
  profiles: Profile[],
  defaultTemplate: DefaultRuleTemplate,
  nextLaunchOrder: number
): AppRule {
  if (initialRule) {
    const cloned = structuredClone(initialRule);
    if (!cloned.windowPlacement) {
      cloned.windowPlacement = { mode: "none", monitorIndex: null };
    }
    return cloned;
  }
  return makeEmptyRule(profiles, defaultTemplate, nextLaunchOrder);
}

export function RuleInspector({
  initialRule,
  status,
  slotRange,
  profiles,
  defaultTemplate,
  nextLaunchOrder,
  totalRules: _totalRules,
  migrationHint,
  onSave,
  onDelete,
  onRunNow,
  onCloseNow,
  onCancelNew,
  onAfterMigrateDisable,
}: RuleInspectorProps) {
  const [rule, setRule] = useState<AppRule>(() =>
    buildRuleDraft(initialRule, profiles, defaultTemplate, nextLaunchOrder)
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [disableNativeOnSave, setDisableNativeOnSave] = useState(
    Boolean(migrationHint)
  );
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Store apps, browsers, monitors & PowerToys
  const [startApps, setStartApps] = useState<InstalledStartApp[]>([]);
  const [loadingApps, setLoadingApps] = useState(false);
  const [appSearch, setAppSearch] = useState("");
  const [onlyStoreFilter, setOnlyStoreFilter] = useState(true);
  const [showStorePicker, setShowStorePicker] = useState(false);
  const [browsers, setBrowsers] = useState<BrowserInfo[]>([]);
  const [monitors, setMonitors] = useState<MonitorInfo[]>([]);
  const [powerToys, setPowerToys] = useState<PowerToysInfo | null>(null);
  const [loadingPT, setLoadingPT] = useState(false);

  // Reset form when selected rule changes
  const ruleKey = initialRule?.id || `new:${migrationHint?.entryId ?? "blank"}`;
  useEffect(() => {
    const next = buildRuleDraft(initialRule, profiles, defaultTemplate, nextLaunchOrder);
    setRule(next);
    setError(null);
    setConfirmDelete(false);
    setDisableNativeOnSave(Boolean(migrationHint));
    setShowStorePicker(
      next.target.kind === "storeApp" && !next.target.appUserModelId
    );
  }, [ruleKey, initialRule?.launchOrder, initialRule?.enabled]);

  useEffect(() => {
    api.listMonitors().then(setMonitors).catch(() => {});
  }, []);

  useEffect(() => {
    if (rule.target.kind === "storeApp" && startApps.length === 0 && !loadingApps) {
      setLoadingApps(true);
      api
        .listStartApps()
        .then(setStartApps)
        .catch(() => {})
        .finally(() => setLoadingApps(false));
    }
    if (rule.target.kind === "webUrl" && browsers.length === 0) {
      api
        .listBrowsers()
        .then(setBrowsers)
        .catch(() => {});
    }
    if (rule.target.kind === "powerToysWorkspace" && !powerToys) {
      refreshPowerToys();
    }
  }, [rule.target.kind, startApps.length, loadingApps, browsers.length, powerToys]);

  const refreshPowerToys = () => {
    setLoadingPT(true);
    api
      .getPowerToysInfo()
      .then(setPowerToys)
      .catch(() => {})
      .finally(() => setLoadingPT(false));
  };

  const filteredStartApps = useMemo(() => {
    const q = appSearch.trim().toLowerCase();
    return startApps
      .filter((a) => !onlyStoreFilter || a.isStoreApp)
      .filter(
        (a) =>
          !q ||
          a.name.toLowerCase().includes(q) ||
          a.appId.toLowerCase().includes(q)
      )
      .slice(0, 60);
  }, [startApps, appSearch, onlyStoreFilter]);

  const selectedBrowser = useMemo(() => {
    if (rule.target.kind !== "webUrl" || !rule.target.browserPath) return null;
    const bp = rule.target.browserPath;
    return browsers.find((b) => b.executablePath === bp) ?? null;
  }, [browsers, rule.target]);

  const isExisting = Boolean(rule.id);

  const setTargetKind = (kind: AppTarget["kind"]) => {
    if (rule.target.kind === kind) return;
    if (kind === "desktop") {
      setRule({
        ...rule,
        target: {
          kind: "desktop",
          path: "",
          args: null,
          workingDir: null,
          processName: null,
        },
      });
    } else if (kind === "storeApp") {
      setRule({
        ...rule,
        target: {
          kind: "storeApp",
          appUserModelId: "",
          displayName: "",
          processName: null,
        },
      });
    } else if (kind === "webUrl") {
      setRule({
        ...rule,
        target: {
          kind: "webUrl",
          url: "https://",
          browserPath: null,
          browserProfile: null,
          appMode: true,
          processName: null,
        },
      });
    } else {
      setRule({
        ...rule,
        target: {
          kind: "powerToysWorkspace",
          workspaceId: "",
          workspaceName: "",
        },
      });
    }
  };

  const setScheduleMode = (mode: ScheduleMode) => {
    setRule((prev) => {
      const nextSchedules =
        prev.schedules.length > 0
          ? prev.schedules
          : [makeScheduleFromTemplate(defaultTemplate)];
      return {
        ...prev,
        scheduleMode: mode,
        schedules:
          mode === "alwaysOnStartup"
            ? [
                {
                  ...nextSchedules[0],
                  days:
                    prev.scheduleMode !== "alwaysOnStartup"
                      ? [1, 2, 3, 4, 5, 6, 7]
                      : nextSchedules[0].days,
                },
              ]
            : nextSchedules,
      };
    });
  };

  const handleBrowseExe = async () => {
    try {
      const picked = await api.pickExecutableFile();
      if (!picked || rule.target.kind !== "desktop") return;
      const baseName = picked.split(/[/\\]/).pop() ?? "";
      const cleanName = baseName.replace(/\.(exe|lnk|bat|cmd|url)$/i, "");
      setRule((prev) => {
        if (prev.target.kind !== "desktop") return prev;
        return {
          ...prev,
          name: prev.name.trim() ? prev.name : cleanName,
          target: {
            ...prev.target,
            path: picked,
            processName:
              baseName.toLowerCase().endsWith(".exe") && !prev.target.processName
                ? baseName
                : prev.target.processName,
          },
        };
      });
    } catch (e) {
      setError(String(e));
    }
  };

  const updateSchedule = (idx: number, patch: Partial<ScheduleWindow>) => {
    setRule((prev) => ({
      ...prev,
      schedules: prev.schedules.map((s, i) => (i === idx ? { ...s, ...patch } : s)),
    }));
  };

  const toggleDay = (idx: number, day: number) => {
    const win = rule.schedules[idx];
    const exists = win.days.includes(day);
    const nextDays = exists
      ? win.days.filter((d) => d !== day)
      : [...win.days, day].sort((a, b) => a - b);
    updateSchedule(idx, { days: nextDays });
  };

  const updatePlacement = (
    patch: Partial<NonNullable<AppRule["windowPlacement"]>>
  ) => {
    setRule((prev) => ({
      ...prev,
      windowPlacement: {
        mode: prev.windowPlacement?.mode ?? "none",
        monitorIndex: prev.windowPlacement?.monitorIndex ?? null,
        x: prev.windowPlacement?.x ?? null,
        y: prev.windowPlacement?.y ?? null,
        width: prev.windowPlacement?.width ?? null,
        height: prev.windowPlacement?.height ?? null,
        ...patch,
      },
    }));
  };

  const handleToggleAutoClose = (enabled: boolean) => {
    setRule((prev) => ({
      ...prev,
      autoClose: enabled,
      schedules: enabled
        ? prev.schedules.map((s) => ({
            ...s,
            endTime: s.endTime || defaultTemplate.endTime || "18:00",
          }))
        : prev.schedules,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!rule.name.trim()) {
      setError("Informe um nome para a regra.");
      return;
    }
    if (rule.target.kind === "desktop" && !rule.target.path.trim()) {
      setError("Selecione o caminho do executável ou atalho.");
      return;
    }
    if (rule.target.kind === "storeApp" && !rule.target.appUserModelId.trim()) {
      setError("Selecione um aplicativo da Microsoft Store / Menu Iniciar.");
      return;
    }
    if (rule.target.kind === "webUrl" && !rule.target.url.trim()) {
      setError("Informe a URL do site ou Web App.");
      return;
    }
    if (
      rule.target.kind === "powerToysWorkspace" &&
      !rule.target.workspaceId.trim()
    ) {
      setError("Selecione ou informe o ID de um PowerToys Workspace.");
      return;
    }

    if (
      rule.scheduleMode === "timeWindow" ||
      rule.scheduleMode === "exactTime"
    ) {
      if (rule.schedules.length === 0) {
        setError("Adicione pelo menos uma janela de horário.");
        return;
      }
      for (const s of rule.schedules) {
        if (s.days.length === 0) {
          setError("Selecione pelo menos um dia da semana em cada janela.");
          return;
        }
        if (!s.startTime) {
          setError("Informe o horário de início em todas as janelas.");
          return;
        }
        if (rule.autoClose && !s.endTime) {
          setError(
            "Informe o horário de encerramento quando o fechamento automático estiver ativado."
          );
          return;
        }
      }
    }

    setSaving(true);
    try {
      await onSave(rule);
      if (migrationHint && disableNativeOnSave && onAfterMigrateDisable) {
        await onAfterMigrateDisable(migrationHint.entryId);
      }
    } catch (err) {
      setError(String(err));
    } finally {
      setSaving(false);
    }
  };

  const targetMetaLabel =
    rule.target.kind === "desktop"
      ? rule.target.processName || rule.target.path || "Aplicativo Desktop"
      : rule.target.kind === "storeApp"
        ? rule.target.displayName || "Microsoft Store"
        : rule.target.kind === "webUrl"
          ? rule.target.url
          : rule.target.workspaceName || "PowerToys Workspace";

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col h-full min-h-0"
      style={{ backgroundColor: "var(--bf-canvas)" }}
    >
      {/* Inspector Header Bar */}
      <div
        className="px-6 py-4 flex flex-wrap items-center justify-between gap-3 shrink-0"
        style={{ borderBottom: "1px solid var(--bf-border)" }}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <span
              className="px-2 py-0.5 rounded font-mono text-xs font-bold tabular"
              style={{
                backgroundColor: "var(--bf-accent-soft)",
                color: "var(--bf-accent)",
              }}
            >
              #{String(rule.launchOrder).padStart(2, "0")}
            </span>
            <h2
              className="text-lg font-semibold tracking-tight truncate"
              style={{ color: "var(--bf-text)" }}
            >
              {rule.name.trim() || (isExisting ? "Regra sem nome" : "Nova Regra de Aplicativo")}
            </h2>
            {status?.isRunning && (
              <span
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium"
                style={{
                  backgroundColor: "var(--bf-mint-soft)",
                  color: "var(--bf-mint)",
                }}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: "var(--bf-mint)" }}
                />
                Em execução
              </span>
            )}
          </div>
          <p
            className="text-xs font-mono truncate mt-1"
            style={{ color: "var(--bf-text-muted)" }}
          >
            {targetMetaLabel}
            {status?.nextEventLabel ? ` · ${status.nextEventLabel}` : ""}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isExisting && onRunNow && (
            <button
              type="button"
              onClick={() => onRunNow(rule.id)}
              className="bf-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" style={{ color: "var(--bf-mint)" }} />
              Abrir
            </button>
          )}
          {isExisting && onCloseNow && (
            <button
              type="button"
              onClick={() => onCloseNow(rule.id)}
              className="bf-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
              style={{ color: "var(--bf-coral)" }}
            >
              <Square className="w-3.5 h-3.5" />
              Encerrar
            </button>
          )}
          {!isExisting && onCancelNew && (
            <button
              type="button"
              onClick={onCancelNew}
              className="bf-btn-ghost p-1.5 cursor-pointer"
              title="Cancelar criação"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
        {error && (
          <div
            className="rounded-lg px-3.5 py-2.5 text-xs font-medium"
            style={{
              backgroundColor: "var(--bf-coral-soft)",
              border: "1px solid var(--bf-coral-border)",
              color: "var(--bf-coral)",
            }}
          >
            {error}
          </div>
        )}

        {migrationHint && (
          <label
            className="flex items-start gap-3 rounded-xl p-3.5 cursor-pointer"
            style={{
              backgroundColor: "var(--bf-accent-soft)",
              border: "1px solid var(--bf-accent-border)",
            }}
          >
            <input
              type="checkbox"
              checked={disableNativeOnSave}
              onChange={(e) => setDisableNativeOnSave(e.target.checked)}
              className="mt-0.5 accent-[#E5A91A]"
            />
            <div className="text-xs">
              <p className="font-semibold" style={{ color: "var(--bf-accent)" }}>
                Desativar &ldquo;{migrationHint.entryName}&rdquo; no Startup nativo do Windows ao salvar
              </p>
              <p className="mt-0.5" style={{ color: "var(--bf-text-secondary)" }}>
                Evita que o Windows abra o programa fora da fila sequencial do BootFlow.
              </p>
            </div>
          </label>
        )}

        {/* Identity Row */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-6">
            <label
              className="block text-xs font-medium mb-1.5"
              style={{ color: "var(--bf-text-secondary)" }}
            >
              Nome da regra
            </label>
            <input
              type="text"
              value={rule.name}
              onChange={(e) => setRule({ ...rule, name: e.target.value })}
              placeholder="Ex: Outlook Trabalho, Spotify, Workspace Dev..."
              className="bf-input w-full px-3 py-2 text-sm"
            />
          </div>

          <div className="sm:col-span-4">
            <label
              className="block text-xs font-medium mb-1.5"
              style={{ color: "var(--bf-text-secondary)" }}
            >
              Perfil
            </label>
            <select
              value={rule.profileId ?? ""}
              onChange={(e) =>
                setRule({ ...rule, profileId: e.target.value || null })
              }
              className="bf-input w-full px-3 py-2 text-sm"
            >
              <option value="">Sem perfil</option>
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label
              className="block text-xs font-medium mb-1.5"
              style={{ color: "var(--bf-text-secondary)" }}
              title={
                slotRange && slotRange.count > 1
                  ? `Posição dentro do horário ${slotRange.label} (#${slotRange.min}–#${slotRange.max})`
                  : "Ordem automática definida pelo horário de disparo"
              }
            >
              {slotRange && slotRange.count > 1
                ? `Ordem (#${slotRange.min}–${slotRange.max})`
                : "Ordem (horário)"}
            </label>
            <input
              type="number"
              disabled={!isExisting || !slotRange || slotRange.count <= 1}
              min={slotRange?.min ?? 1}
              max={slotRange?.max ?? nextLaunchOrder}
              value={rule.launchOrder}
              onChange={(e) => {
                const raw = Number(e.target.value) || 1;
                const min = slotRange?.min ?? 1;
                const max = slotRange?.max ?? nextLaunchOrder;
                setRule({
                  ...rule,
                  launchOrder: Math.max(min, Math.min(max, raw)),
                });
              }}
              className="bf-input w-full px-3 py-2 text-sm font-mono tabular disabled:opacity-55 disabled:cursor-not-allowed"
            />
          </div>
        </div>

        {/* Target Section */}
        <div
          className="rounded-xl p-4 space-y-3"
          style={{
            backgroundColor: "var(--bf-surface)",
            border: "1px solid var(--bf-border)",
          }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold" style={{ color: "var(--bf-text)" }}>
              Aplicativo / Destino
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(
              [
                { kind: "desktop", label: "Desktop", sub: ".exe / .lnk", icon: AppWindow },
                { kind: "storeApp", label: "MS Store", sub: "Outlook, Apps", icon: Store },
                { kind: "webUrl", label: "Web App", sub: "URL + Perfil", icon: Globe },
                { kind: "powerToysWorkspace", label: "PowerToys", sub: "Workspaces", icon: LayoutGrid },
              ] as const
            ).map(({ kind, label, sub, icon: Icon }) => {
              const active = rule.target.kind === kind;
              return (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setTargetKind(kind)}
                  className="flex items-center gap-2 p-2.5 rounded-lg text-left transition cursor-pointer"
                  style={
                    active
                      ? {
                          backgroundColor: "var(--bf-elevated)",
                          border: "1px solid var(--bf-accent)",
                          color: "var(--bf-accent)",
                        }
                      : {
                          backgroundColor: "var(--bf-field)",
                          border: "1px solid var(--bf-border)",
                          color: "var(--bf-text-secondary)",
                        }
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">{label}</p>
                    <p className="text-[10px] opacity-75 truncate">{sub}</p>
                  </div>
                </button>
              );
            })}
          </div>

          {rule.target.kind === "desktop" && (
            <div className="space-y-3 pt-1">
              <div>
                <label
                  className="block text-[11px] mb-1"
                  style={{ color: "var(--bf-text-muted)" }}
                >
                  Executável ou atalho
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={rule.target.path}
                    onChange={(e) =>
                      setRule({
                        ...rule,
                        target: {
                          ...(rule.target as Extract<AppTarget, { kind: "desktop" }>),
                          path: e.target.value,
                        },
                      })
                    }
                    placeholder="C:\Program Files\...\app.exe"
                    className="bf-input flex-1 px-3 py-2 text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={handleBrowseExe}
                    className="bf-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs cursor-pointer"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    Procurar
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    className="block text-[11px] mb-1"
                    style={{ color: "var(--bf-text-muted)" }}
                  >
                    Argumentos (opcional)
                  </label>
                  <input
                    type="text"
                    value={rule.target.args ?? ""}
                    onChange={(e) =>
                      setRule({
                        ...rule,
                        target: {
                          ...(rule.target as Extract<AppTarget, { kind: "desktop" }>),
                          args: e.target.value || null,
                        },
                      })
                    }
                    placeholder="--minimized"
                    className="bf-input w-full px-3 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label
                    className="block text-[11px] mb-1"
                    style={{ color: "var(--bf-text-muted)" }}
                  >
                    Processo para monitorar/fechar (opcional)
                  </label>
                  <input
                    type="text"
                    value={rule.target.processName ?? ""}
                    onChange={(e) =>
                      setRule({
                        ...rule,
                        target: {
                          ...(rule.target as Extract<AppTarget, { kind: "desktop" }>),
                          processName: e.target.value || null,
                        },
                      })
                    }
                    placeholder="Automático (ex: outlook.exe)"
                    className="bf-input w-full px-3 py-1.5 text-xs font-mono"
                  />
                </div>
              </div>
            </div>
          )}

          {rule.target.kind === "storeApp" && (
            <div className="space-y-2.5 pt-1">
              {rule.target.appUserModelId && !showStorePicker ? (
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-7 min-w-0">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px]" style={{ color: "var(--bf-text-muted)" }}>
                        App selecionado
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowStorePicker(true)}
                        className="text-[11px] font-semibold cursor-pointer"
                        style={{ color: "var(--bf-accent)" }}
                      >
                        Trocar app
                      </button>
                    </div>
                    <div
                      className="rounded-lg px-3 py-1.5 flex items-center justify-between gap-2"
                      style={{
                        backgroundColor: "var(--bf-field)",
                        border: "1px solid var(--bf-border)",
                      }}
                    >
                      <span
                        className="text-xs font-semibold truncate"
                        style={{ color: "var(--bf-text)" }}
                      >
                        {rule.target.displayName}
                      </span>
                      <span
                        className="text-[10px] font-mono truncate max-w-[45%]"
                        style={{ color: "var(--bf-text-muted)" }}
                      >
                        {rule.target.appUserModelId}
                      </span>
                    </div>
                  </div>
                  <div className="sm:col-span-5">
                    <label
                      className="block text-[11px] mb-1"
                      style={{ color: "var(--bf-text-muted)" }}
                    >
                      Processo p/ fechar/posicionar
                    </label>
                    <input
                      type="text"
                      value={rule.target.processName ?? ""}
                      onChange={(e) =>
                        setRule({
                          ...rule,
                          target: {
                            ...(rule.target as Extract<AppTarget, { kind: "storeApp" }>),
                            processName: e.target.value || null,
                          },
                        })
                      }
                      placeholder="Ex: olk.exe, WhatsApp.exe"
                      className="bf-input w-full px-2.5 py-1.5 text-xs font-mono"
                    />
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Search
                        className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2"
                        style={{ color: "var(--bf-text-muted)" }}
                      />
                      <input
                        type="text"
                        value={appSearch}
                        onChange={(e) => setAppSearch(e.target.value)}
                        placeholder="Buscar app instalado (WhatsApp, Outlook, Teams...)"
                        className="bf-input w-full pl-8 pr-3 py-1.5 text-xs"
                      />
                    </div>
                    <label
                      className="inline-flex items-center gap-1.5 text-xs cursor-pointer shrink-0"
                      style={{ color: "var(--bf-text-secondary)" }}
                    >
                      <input
                        type="checkbox"
                        checked={onlyStoreFilter}
                        onChange={(e) => setOnlyStoreFilter(e.target.checked)}
                        className="accent-[#E5A91A]"
                      />
                      Só Store
                    </label>
                    {rule.target.appUserModelId && (
                      <button
                        type="button"
                        onClick={() => setShowStorePicker(false)}
                        className="bf-btn-ghost px-2 py-1 text-xs cursor-pointer shrink-0"
                      >
                        Fechar
                      </button>
                    )}
                  </div>

                  {loadingApps ? (
                    <div
                      className="flex items-center justify-center py-5 text-xs gap-2"
                      style={{ color: "var(--bf-text-muted)" }}
                    >
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Consultando apps do Windows...
                    </div>
                  ) : (
                    <div
                      className="max-h-36 overflow-y-auto rounded-lg divide-y"
                      style={{
                        backgroundColor: "var(--bf-field)",
                        border: "1px solid var(--bf-border)",
                      }}
                    >
                      {filteredStartApps.length === 0 ? (
                        <p
                          className="p-3 text-xs text-center"
                          style={{ color: "var(--bf-text-muted)" }}
                        >
                          Nenhum app encontrado. Desmarque &ldquo;Só Store&rdquo; para listar todo o Menu Iniciar.
                        </p>
                      ) : (
                        filteredStartApps.map((a) => {
                          const selected =
                            rule.target.kind === "storeApp" &&
                            rule.target.appUserModelId === a.appId;
                          return (
                            <button
                              key={a.appId}
                              type="button"
                              onClick={() => {
                                setRule((prev) => ({
                                  ...prev,
                                  name: prev.name.trim() ? prev.name : a.name,
                                  target: {
                                    kind: "storeApp",
                                    appUserModelId: a.appId,
                                    displayName: a.name,
                                    processName:
                                      prev.target.kind === "storeApp"
                                        ? prev.target.processName
                                        : null,
                                  },
                                }));
                                setShowStorePicker(false);
                              }}
                              className="w-full px-3 py-2 text-left flex items-center justify-between text-xs cursor-pointer"
                              style={{
                                borderColor: "var(--bf-border)",
                                backgroundColor: selected
                                  ? "var(--bf-accent-soft)"
                                  : "transparent",
                                color: selected ? "var(--bf-accent)" : "var(--bf-text)",
                              }}
                            >
                              <span className="font-medium truncate">{a.name}</span>
                              <span
                                className="text-[10px] font-mono ml-2 shrink-0"
                                style={{ color: "var(--bf-text-muted)" }}
                              >
                                {a.isStoreApp ? "Store" : "Iniciar"}
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {rule.target.kind === "webUrl" && (
            <div className="space-y-3 pt-1">
              <div>
                <label
                  className="block text-[11px] mb-1"
                  style={{ color: "var(--bf-text-muted)" }}
                >
                  URL do Site / Web App
                </label>
                <input
                  type="url"
                  value={rule.target.url}
                  onChange={(e) =>
                    setRule({
                      ...rule,
                      target: {
                        ...(rule.target as Extract<AppTarget, { kind: "webUrl" }>),
                        url: e.target.value,
                      },
                    })
                  }
                  placeholder="https://mail.google.com"
                  className="bf-input w-full px-3 py-2 text-xs font-mono"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    className="block text-[11px] mb-1"
                    style={{ color: "var(--bf-text-muted)" }}
                  >
                    Navegador
                  </label>
                  <select
                    value={rule.target.browserPath ?? ""}
                    onChange={(e) =>
                      setRule({
                        ...rule,
                        target: {
                          ...(rule.target as Extract<AppTarget, { kind: "webUrl" }>),
                          browserPath: e.target.value || null,
                          browserProfile: null,
                        },
                      })
                    }
                    className="bf-input w-full px-3 py-1.5 text-xs"
                  >
                    <option value="">Navegador padrão do Windows</option>
                    {browsers.map((b) => (
                      <option key={b.executablePath} value={b.executablePath}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    className="block text-[11px] mb-1"
                    style={{ color: "var(--bf-text-muted)" }}
                  >
                    Perfil do navegador
                  </label>
                  {selectedBrowser && selectedBrowser.profiles.length > 0 ? (
                    <select
                      value={rule.target.browserProfile ?? ""}
                      onChange={(e) =>
                        setRule({
                          ...rule,
                          target: {
                            ...(rule.target as Extract<AppTarget, { kind: "webUrl" }>),
                            browserProfile: e.target.value || null,
                          },
                        })
                      }
                      className="bf-input w-full px-3 py-1.5 text-xs"
                    >
                      <option value="">Perfil padrão</option>
                      {selectedBrowser.profiles.map((p) => (
                        <option key={p.directory} value={p.directory}>
                          {p.displayName} ({p.directory})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      disabled={!rule.target.browserPath}
                      value={rule.target.browserProfile ?? ""}
                      onChange={(e) =>
                        setRule({
                          ...rule,
                          target: {
                            ...(rule.target as Extract<AppTarget, { kind: "webUrl" }>),
                            browserProfile: e.target.value || null,
                          },
                        })
                      }
                      placeholder={
                        rule.target.browserPath
                          ? "Ex: Default, Profile 1"
                          : "Escolha um navegador primeiro"
                      }
                      className="bf-input w-full px-3 py-1.5 text-xs disabled:opacity-45"
                    />
                  )}
                </div>
              </div>

              {rule.target.browserPath && (
                <label
                  className="flex items-center gap-2 text-xs cursor-pointer"
                  style={{ color: "var(--bf-text-secondary)" }}
                >
                  <input
                    type="checkbox"
                    checked={rule.target.appMode}
                    onChange={(e) =>
                      setRule({
                        ...rule,
                        target: {
                          ...(rule.target as Extract<AppTarget, { kind: "webUrl" }>),
                          appMode: e.target.checked,
                        },
                      })
                    }
                    className="accent-[#E5A91A]"
                  />
                  Abrir como janela dedicada (modo PWA / <code className="font-mono">--app</code>)
                </label>
              )}
            </div>
          )}

          {rule.target.kind === "powerToysWorkspace" && (
            <div className="space-y-2.5 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs" style={{ color: "var(--bf-text-secondary)" }}>
                  Abre todos os apps de um Microsoft PowerToys Workspace nas posições exatas.
                </p>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={refreshPowerToys}
                    className="bf-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-xs cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${loadingPT ? "animate-spin" : ""}`} />
                    Atualizar
                  </button>
                  {powerToys?.editorPath && (
                    <button
                      type="button"
                      onClick={() => api.openPowerToysEditor().catch(() => {})}
                      className="bf-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-xs cursor-pointer"
                      style={{ color: "var(--bf-accent)" }}
                    >
                      <ExternalLink className="w-3 h-3" />
                      Editor PowerToys
                    </button>
                  )}
                </div>
              </div>

              {loadingPT ? (
                <div
                  className="flex items-center justify-center py-4 text-xs gap-2"
                  style={{ color: "var(--bf-text-muted)" }}
                >
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Detectando PowerToys Workspaces...
                </div>
              ) : !powerToys?.installed ? (
                <div
                  className="rounded-lg p-3 text-xs"
                  style={{
                    backgroundColor: "var(--bf-amber-soft)",
                    border: "1px solid var(--bf-amber-border)",
                    color: "var(--bf-amber)",
                  }}
                >
                  Microsoft PowerToys não detectado neste computador.
                </div>
              ) : powerToys.workspaces.length === 0 ? (
                <div
                  className="rounded-lg p-3 text-xs"
                  style={{
                    backgroundColor: "var(--bf-field)",
                    border: "1px solid var(--bf-border)",
                    color: "var(--bf-text-muted)",
                  }}
                >
                  PowerToys detectado. Crie um Workspace no Editor e clique em Atualizar.
                </div>
              ) : (
                <div
                  className="max-h-36 overflow-y-auto rounded-lg divide-y"
                  style={{
                    backgroundColor: "var(--bf-field)",
                    border: "1px solid var(--bf-border)",
                  }}
                >
                  {powerToys.workspaces.map((ws) => {
                    const selected =
                      rule.target.kind === "powerToysWorkspace" &&
                      rule.target.workspaceId === ws.id;
                    return (
                      <button
                        key={ws.id}
                        type="button"
                        onClick={() =>
                          setRule((prev) => ({
                            ...prev,
                            name: prev.name.trim() ? prev.name : ws.name,
                            target: {
                              kind: "powerToysWorkspace",
                              workspaceId: ws.id,
                              workspaceName: ws.name,
                            },
                          }))
                        }
                        className="w-full px-3 py-2 text-left flex items-center justify-between text-xs cursor-pointer"
                        style={{
                          borderColor: "var(--bf-border)",
                          backgroundColor: selected
                            ? "var(--bf-accent-soft)"
                            : "transparent",
                          color: selected ? "var(--bf-accent)" : "var(--bf-text)",
                        }}
                      >
                        <span className="font-semibold">{ws.name}</span>
                        <span className="font-mono text-[11px] opacity-70">
                          {ws.appCount} app(s)
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Schedule Block */}
        <div
          className="rounded-xl p-4 space-y-3.5"
          style={{
            backgroundColor: "var(--bf-surface)",
            border: "1px solid var(--bf-border)",
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4" style={{ color: "var(--bf-accent)" }} />
              <span className="text-xs font-semibold" style={{ color: "var(--bf-text)" }}>
                Gatilho e Janela de Horário
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(
              [
                { mode: "alwaysOnStartup", label: "Sempre ao ligar", icon: Power },
                { mode: "timeWindow", label: "Janela", icon: Clock },
                { mode: "exactTime", label: "Pontual", icon: AlarmClock },
                { mode: "manualOnly", label: "Manual", icon: Hand },
              ] as const
            ).map(({ mode, label, icon: Icon }) => {
              const active = rule.scheduleMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setScheduleMode(mode)}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium transition cursor-pointer"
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
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>

          {rule.scheduleMode === "alwaysOnStartup" && rule.schedules[0] && (
            <div className="space-y-3 pt-1">
              <p className="text-xs" style={{ color: "var(--bf-text-secondary)" }}>
                Abre automaticamente ao iniciar o Windows nos dias ativos:
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {DAYS_PT.map((d) => {
                    const on = rule.schedules[0].days.includes(d.id);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => toggleDay(0, d.id)}
                        className="px-2.5 py-1 rounded text-xs font-mono font-bold transition cursor-pointer"
                        style={
                          on
                            ? {
                                backgroundColor: "var(--bf-accent)",
                                color: "var(--bf-accent-ink)",
                              }
                            : {
                                backgroundColor: "var(--bf-field)",
                                border: "1px solid var(--bf-border)",
                                color: "var(--bf-text-muted)",
                              }
                        }
                      >
                        {d.short}
                      </button>
                    );
                  })}
                </div>
                {rule.autoClose && (
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium" style={{ color: "var(--bf-accent)" }}>
                      Encerrar às
                    </span>
                    <input
                      type="time"
                      value={rule.schedules[0].endTime ?? ""}
                      onChange={(e) =>
                        updateSchedule(0, { endTime: e.target.value || null })
                      }
                      className="bf-input px-2.5 py-1 text-xs font-mono tabular"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {(rule.scheduleMode === "timeWindow" ||
            rule.scheduleMode === "exactTime") && (
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center gap-1.5">
                {SCHEDULE_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      setRule((prev) => ({
                        ...prev,
                        schedules: [
                          {
                            id: prev.schedules[0]?.id || crypto.randomUUID(),
                            days: [...preset.days],
                            startTime: preset.startTime,
                            endTime: preset.endTime,
                          },
                        ],
                      }))
                    }
                    className="px-2 py-1 rounded text-[11px] transition cursor-pointer"
                    style={{
                      backgroundColor: "var(--bf-field)",
                      border: "1px solid var(--bf-border)",
                      color: "var(--bf-text-secondary)",
                    }}
                  >
                    {preset.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setRule({
                      ...rule,
                      schedules: [
                        ...rule.schedules,
                        makeScheduleFromTemplate(defaultTemplate),
                      ],
                    })
                  }
                  className="ml-auto inline-flex items-center gap-1 text-xs font-semibold cursor-pointer"
                  style={{ color: "var(--bf-accent)" }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Turno
                </button>
              </div>

              {rule.schedules.map((win, idx) => (
                <div
                  key={win.id}
                  className="rounded-lg p-3 space-y-3"
                  style={{
                    backgroundColor: "var(--bf-field)",
                    border: "1px solid var(--bf-border)",
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1">
                      {DAYS_PT.map((d) => {
                        const on = win.days.includes(d.id);
                        return (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => toggleDay(idx, d.id)}
                            className="px-2 py-1 rounded text-[11px] font-mono font-bold transition cursor-pointer"
                            style={
                              on
                                ? {
                                    backgroundColor: "var(--bf-accent)",
                                    color: "var(--bf-accent-ink)",
                                  }
                                : {
                                    backgroundColor: "var(--bf-surface)",
                                    color: "var(--bf-text-muted)",
                                  }
                            }
                          >
                            {d.short}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-1 text-[11px]">
                      <button
                        type="button"
                        onClick={() => updateSchedule(idx, { days: [1, 2, 3, 4, 5] })}
                        className="bf-btn-ghost px-2 py-0.5 cursor-pointer"
                      >
                        Seg–Sex
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateSchedule(idx, { days: [1, 2, 3, 4, 5, 6, 7] })
                        }
                        className="bf-btn-ghost px-2 py-0.5 cursor-pointer"
                      >
                        Todos
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSchedule(idx, { days: [6, 7] })}
                        className="bf-btn-ghost px-2 py-0.5 cursor-pointer"
                      >
                        FDS
                      </button>
                      {rule.schedules.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setRule({
                              ...rule,
                              schedules: rule.schedules.filter((_, i) => i !== idx),
                            })
                          }
                          className="p-1 rounded cursor-pointer"
                          style={{ color: "var(--bf-coral)" }}
                          title="Remover turno"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        className="block text-[10px] font-mono mb-1"
                        style={{ color: "var(--bf-text-muted)" }}
                      >
                        INÍCIO
                      </label>
                      <input
                        type="time"
                        value={win.startTime}
                        onChange={(e) =>
                          updateSchedule(idx, { startTime: e.target.value })
                        }
                        className="bf-input w-full px-3 py-1.5 text-sm font-mono font-bold tabular"
                      />
                    </div>
                    <div>
                      <label
                        className="block text-[10px] font-mono mb-1"
                        style={{
                          color: rule.autoClose
                            ? "var(--bf-accent)"
                            : "var(--bf-text-muted)",
                        }}
                      >
                        {rule.autoClose ? "ENCERRAR" : "ENCERRAR (DESATIVADO)"}
                      </label>
                      {rule.autoClose ? (
                        <input
                          type="time"
                          value={win.endTime ?? ""}
                          onChange={(e) =>
                            updateSchedule(idx, {
                              endTime: e.target.value || null,
                            })
                          }
                          className="bf-input w-full px-3 py-1.5 text-sm font-mono font-bold tabular"
                          style={{ borderColor: "var(--bf-accent-border)" }}
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleToggleAutoClose(true)}
                          className="w-full px-3 py-1.5 rounded-lg text-xs text-left cursor-pointer"
                          style={{
                            backgroundColor: "var(--bf-surface)",
                            border: "1px dashed var(--bf-border-strong)",
                            color: "var(--bf-text-muted)",
                          }}
                        >
                          Ativar auto-encerramento
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {rule.scheduleMode === "manualOnly" && (
            <p className="text-xs" style={{ color: "var(--bf-text-muted)" }}>
              Regra sob demanda — execute quando quiser pela Bancada, pelos Perfis ou pela Bandeja.
            </p>
          )}
        </div>

        {/* Visual Monitor Placement Grid */}
        {rule.target.kind !== "powerToysWorkspace" && (
          <MonitorPlacementPicker
            placement={
              rule.windowPlacement ?? { mode: "none", monitorIndex: null }
            }
            monitors={monitors}
            onChange={updatePlacement}
          />
        )}

        {/* Tactile Launch & Close Switches */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Launch Notification & Timing */}
          <div
            className="rounded-xl p-4 space-y-3"
            style={{
              backgroundColor: "var(--bf-surface)",
              border: "1px solid var(--bf-border)",
            }}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold" style={{ color: "var(--bf-text)" }}>
                  Notificar na abertura
                </p>
                <p className="text-[11px]" style={{ color: "var(--bf-text-muted)" }}>
                  Popup com contagem e botão pular/adiar
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={rule.notifyOnLaunch}
                data-checked={rule.notifyOnLaunch}
                onClick={() =>
                  setRule({ ...rule, notifyOnLaunch: !rule.notifyOnLaunch })
                }
                className="bf-switch"
              >
                <span className="bf-switch-thumb" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {rule.notifyOnLaunch && (
                <div>
                  <label
                    className="block text-[11px] mb-1"
                    style={{ color: "var(--bf-text-muted)" }}
                  >
                    Aviso (seg)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={rule.warnBeforeLaunchSecs}
                    onChange={(e) =>
                      setRule({
                        ...rule,
                        warnBeforeLaunchSecs: Math.max(
                          1,
                          Number(e.target.value) || 10
                        ),
                      })
                    }
                    className="bf-input w-full px-2.5 py-1.5 text-xs font-mono tabular"
                  />
                </div>
              )}

              <div>
                <label
                  className="block text-[11px] mb-1"
                  style={{ color: "var(--bf-text-muted)" }}
                >
                  Atraso extra (seg)
                </label>
                <input
                  type="number"
                  min={0}
                  max={600}
                  value={rule.launchDelaySecs}
                  onChange={(e) =>
                    setRule({
                      ...rule,
                      launchDelaySecs: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="bf-input w-full px-2.5 py-1.5 text-xs font-mono tabular"
                />
              </div>
            </div>

            <div className="space-y-2 pt-1">
              {rule.scheduleMode === "timeWindow" && (
                <label
                  className="flex items-center gap-2 text-xs cursor-pointer"
                  style={{ color: "var(--bf-text-secondary)" }}
                >
                  <input
                    type="checkbox"
                    checked={rule.launchOnBootIfInWindow}
                    onChange={(e) =>
                      setRule({
                        ...rule,
                        launchOnBootIfInWindow: e.target.checked,
                      })
                    }
                    className="accent-[#E5A91A]"
                  />
                  Abrir ao ligar o PC se já dentro da janela
                </label>
              )}

              <label
                className="flex items-center gap-2 text-xs cursor-pointer"
                style={{ color: "var(--bf-text-secondary)" }}
              >
                <input
                  type="checkbox"
                  checked={rule.onlyLaunchOncePerWindow}
                  onChange={(e) =>
                    setRule({
                      ...rule,
                      onlyLaunchOncePerWindow: e.target.checked,
                    })
                  }
                  className="accent-[#E5A91A]"
                />
                Não reabrir se eu fechar manualmente no turno
              </label>
            </div>
          </div>

          {/* Auto-Close & Close Notification */}
          <div
            className="rounded-xl p-4 space-y-3"
            style={{
              backgroundColor: "var(--bf-surface)",
              border: "1px solid var(--bf-border)",
            }}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldAlert
                  className="w-4 h-4 shrink-0"
                  style={{ color: "var(--bf-accent)" }}
                />
                <div>
                  <p className="text-xs font-semibold" style={{ color: "var(--bf-text)" }}>
                    Encerramento automático
                  </p>
                  <p className="text-[11px]" style={{ color: "var(--bf-text-muted)" }}>
                    Fecha suavemente no fim da janela
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={rule.autoClose}
                data-checked={rule.autoClose}
                onClick={() => handleToggleAutoClose(!rule.autoClose)}
                className="bf-switch"
              >
                <span className="bf-switch-thumb" />
              </button>
            </div>

            {rule.autoClose ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="text-xs"
                    style={{ color: "var(--bf-text-secondary)" }}
                  >
                    Notificar antes de encerrar
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={rule.notifyOnClose}
                    data-checked={rule.notifyOnClose}
                    onClick={() =>
                      setRule({ ...rule, notifyOnClose: !rule.notifyOnClose })
                    }
                    className="bf-switch"
                  >
                    <span className="bf-switch-thumb" />
                  </button>
                </div>

                {rule.notifyOnClose && (
                  <div className="flex items-center gap-2 text-xs">
                    <span style={{ color: "var(--bf-text-muted)" }}>Avisar</span>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={rule.warnBeforeCloseMins}
                      onChange={(e) =>
                        setRule({
                          ...rule,
                          warnBeforeCloseMins: Math.max(
                            1,
                            Number(e.target.value) || 5
                          ),
                        })
                      }
                      className="bf-input w-16 px-2 py-1 text-xs font-mono tabular"
                    />
                    <span style={{ color: "var(--bf-text-muted)" }}>
                      min antes
                    </span>
                  </div>
                )}

                <label
                  className="flex items-center gap-2 text-xs cursor-pointer"
                  style={{ color: "var(--bf-text-secondary)" }}
                >
                  <input
                    type="checkbox"
                    checked={rule.closeGracefulFirst}
                    onChange={(e) =>
                      setRule({ ...rule, closeGracefulFirst: e.target.checked })
                    }
                    className="accent-[#E5A91A]"
                  />
                  Enviar WM_CLOSE suave primeiro
                </label>

                <label
                  className="flex items-center gap-2 text-xs cursor-pointer"
                  style={{ color: "var(--bf-text-secondary)" }}
                >
                  <input
                    type="checkbox"
                    checked={
                      rule.forceCloseAfterSecs !== null &&
                      rule.forceCloseAfterSecs !== undefined
                    }
                    onChange={(e) =>
                      setRule({
                        ...rule,
                        forceCloseAfterSecs: e.target.checked ? 10 : null,
                      })
                    }
                    className="accent-[#E5A91A]"
                  />
                  <span>Forçar após</span>
                  {rule.forceCloseAfterSecs !== null &&
                    rule.forceCloseAfterSecs !== undefined && (
                      <>
                        <input
                          type="number"
                          min={2}
                          max={60}
                          value={rule.forceCloseAfterSecs}
                          onChange={(e) =>
                            setRule({
                              ...rule,
                              forceCloseAfterSecs: Math.max(
                                2,
                                Number(e.target.value) || 10
                              ),
                            })
                          }
                          className="bf-input w-14 px-2 py-0.5 text-xs font-mono tabular"
                        />
                        <span>seg</span>
                      </>
                    )}
                </label>
              </div>
            ) : (
              <p className="text-xs leading-relaxed" style={{ color: "var(--bf-text-muted)" }}>
                Desativado — o aplicativo permanece aberto até você fechá-lo ou ativar um perfil de isolamento.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Tactile Footer Action Bar */}
      <div
        className="px-6 py-3.5 flex items-center justify-between gap-3 shrink-0"
        style={{
          borderTop: "1px solid var(--bf-border)",
          backgroundColor: "var(--bf-pane)",
        }}
      >
        <div className="flex items-center gap-2">
          {isExisting && onDelete && (
            confirmDelete ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onDelete(rule.id)}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer"
                  style={{
                    backgroundColor: "var(--bf-coral)",
                    color: "#ffffff",
                  }}
                >
                  Confirmar exclusão
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="bf-btn-ghost px-2.5 py-1.5 text-xs cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="bf-btn-ghost inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs cursor-pointer"
                style={{ color: "var(--bf-coral)" }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                Excluir regra
              </button>
            )
          )}
          {!isExisting && (
            <span className="text-xs" style={{ color: "var(--bf-text-muted)" }}>
              Regra entrará na fila na posição #{rule.launchOrder}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {!isExisting && onCancelNew && (
            <button
              type="button"
              onClick={onCancelNew}
              className="bf-btn-secondary px-3.5 py-2 text-xs cursor-pointer"
            >
              Cancelar
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            className="bf-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {saving
              ? "Salvando..."
              : isExisting
                ? "Salvar Alterações"
                : "Criar Regra"}
          </button>
        </div>
      </div>
    </form>
  );
}
