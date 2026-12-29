import { useEffect, useMemo, useState } from "react";
import {
  X,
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
  Monitor,
  Power,
  AlarmClock,
  Hand,
  ExternalLink,
  RefreshCw,
  Bell,
  BellOff,
} from "lucide-react";
import { api } from "../api";
import {
  DAYS_PT,
  PLACEMENT_LABELS,
  type AppRule,
  type AppTarget,
  type BrowserInfo,
  type DefaultRuleTemplate,
  type InstalledStartApp,
  type MonitorInfo,
  type PowerToysInfo,
  type Profile,
  type ScheduleMode,
  type ScheduleWindow,
  type WindowPlacementMode,
} from "../types";

interface RuleModalProps {
  initialRule: AppRule | null;
  profiles: Profile[];
  defaultTemplate: DefaultRuleTemplate;
  nextLaunchOrder: number;
  onClose: () => void;
  onSave: (rule: AppRule) => Promise<void>;
  migrationHint?: { entryId: string; entryName: string } | null;
  onAfterMigrateDisable?: (entryId: string) => Promise<void>;
}

const SCHEDULE_PRESETS = [
  {
    label: "Expediente (08:00–18:00)",
    days: [1, 2, 3, 4, 5],
    startTime: "08:00",
    endTime: "18:00",
  },
  {
    label: "Manhã útil (08:00–12:00)",
    days: [1, 2, 3, 4, 5],
    startTime: "08:00",
    endTime: "12:00",
  },
  {
    label: "Tarde útil (13:30–18:00)",
    days: [1, 2, 3, 4, 5],
    startTime: "13:30",
    endTime: "18:00",
  },
  {
    label: "Noite / Lazer (19:00–23:30)",
    days: [1, 2, 3, 4, 5, 6, 7],
    startTime: "19:00",
    endTime: "23:30",
  },
  {
    label: "Fim de semana (09:00–22:00)",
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

function makeEmptyRule(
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

export function RuleModal({
  initialRule,
  profiles,
  defaultTemplate,
  nextLaunchOrder,
  onClose,
  onSave,
  migrationHint,
  onAfterMigrateDisable,
}: RuleModalProps) {
  const [rule, setRule] = useState<AppRule>(() => {
    if (initialRule) {
      const cloned = structuredClone(initialRule);
      if (!cloned.windowPlacement) {
        cloned.windowPlacement = { mode: "none", monitorIndex: null };
      }
      return cloned;
    }
    return makeEmptyRule(profiles, defaultTemplate, nextLaunchOrder);
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [disableNativeOnSave, setDisableNativeOnSave] = useState(
    Boolean(migrationHint)
  );

  // Store apps picker
  const [startApps, setStartApps] = useState<InstalledStartApp[]>([]);
  const [loadingApps, setLoadingApps] = useState(false);
  const [appSearch, setAppSearch] = useState("");
  const [onlyStoreFilter, setOnlyStoreFilter] = useState(true);

  // Browsers, Monitors & PowerToys discovery
  const [browsers, setBrowsers] = useState<BrowserInfo[]>([]);
  const [monitors, setMonitors] = useState<MonitorInfo[]>([]);
  const [powerToys, setPowerToys] = useState<PowerToysInfo | null>(null);
  const [loadingPT, setLoadingPT] = useState(false);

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
      onClose();
    } catch (err) {
      setError(String(err));
    } finally {
      setSaving(false);
    }
  };

  const placementMode: WindowPlacementMode =
    rule.windowPlacement?.mode ?? "none";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-3xl max-h-[92vh] flex flex-col rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200 dark:border-zinc-800">
          <div>
            <h2 className="text-lg font-semibold text-zinc-900 dark:text-white">
              {initialRule?.id ? "Editar Regra" : "Nova Regra de Aplicativo"}
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Escolha o aplicativo, gatilho, ordem sequencial, posição da janela e notificações individuais.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-6">
          {error && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-2.5 text-sm text-rose-500 dark:text-rose-300">
              {error}
            </div>
          )}

          {migrationHint && (
            <label className="flex items-start gap-3 rounded-xl bg-indigo-500/10 border border-indigo-500/30 p-3.5 cursor-pointer">
              <input
                type="checkbox"
                checked={disableNativeOnSave}
                onChange={(e) => setDisableNativeOnSave(e.target.checked)}
                className="mt-0.5 rounded accent-indigo-500"
              />
              <div className="text-xs">
                <p className="font-semibold text-indigo-700 dark:text-indigo-300">
                  Desativar "{migrationHint.entryName}" no Startup nativo do Windows ao salvar
                </p>
                <p className="text-zinc-600 dark:text-zinc-400 mt-0.5">
                  Evita que o Windows abra o programa fora da fila/horário do BootFlow.
                </p>
              </div>
            </label>
          )}

          {/* Basic info + Strict Order */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
            <div className="sm:col-span-6">
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                Nome da regra
              </label>
              <input
                type="text"
                value={rule.name}
                onChange={(e) => setRule({ ...rule, name: e.target.value })}
                placeholder="Ex: E-mail de Trabalho, Spotify, Slack..."
                className="w-full rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800 px-3.5 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                Perfil / Grupo
              </label>
              <select
                value={rule.profileId ?? ""}
                onChange={(e) =>
                  setRule({ ...rule, profileId: e.target.value || null })
                }
                className="w-full rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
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
                className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5"
                title="Ordem contínua (1, 2, 3...) — itens adjacentes são reajustados automaticamente"
              >
                Posição (#)
              </label>
              <input
                type="number"
                min={1}
                max={nextLaunchOrder}
                value={rule.launchOrder}
                onChange={(e) =>
                  setRule({
                    ...rule,
                    launchOrder: Math.max(1, Number(e.target.value) || 1),
                  })
                }
                className="w-full rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800 px-3 py-2 text-sm font-mono text-zinc-900 dark:text-zinc-100"
              />
            </div>
          </div>

          {/* Target Type Tabs */}
          <div className="space-y-3">
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Tipo de aplicativo / destino
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  {
                    kind: "desktop",
                    label: "App Desktop",
                    sub: ".exe / .lnk",
                    icon: AppWindow,
                  },
                  {
                    kind: "storeApp",
                    label: "Microsoft Store",
                    sub: "Outlook, WhatsApp",
                    icon: Store,
                  },
                  {
                    kind: "webUrl",
                    label: "Site / Web App",
                    sub: "URL + Perfil",
                    icon: Globe,
                  },
                  {
                    kind: "powerToysWorkspace",
                    label: "PowerToys",
                    sub: "Workspaces",
                    icon: LayoutGrid,
                  },
                ] as const
              ).map(({ kind, label, sub, icon: Icon }) => {
                const active = rule.target.kind === kind;
                return (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => setTargetKind(kind)}
                    className={`flex items-center gap-2 p-2.5 rounded-xl border text-left transition cursor-pointer ${
                      active
                        ? "bg-indigo-500/10 border-indigo-500 text-indigo-700 dark:text-indigo-300"
                        : "bg-zinc-50 dark:bg-zinc-950/60 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-zinc-700"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{label}</p>
                      <p className="text-[10px] opacity-70 truncate">{sub}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            {rule.target.kind === "desktop" && (
              <div className="rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
                <div>
                  <label className="block text-xs text-zinc-500 dark:text-zinc-400 mb-1">
                    Caminho do executável ou atalho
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
                      className="flex-1 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 px-3 py-2 text-xs font-mono text-zinc-900 dark:text-zinc-100"
                    />
                    <button
                      type="button"
                      onClick={handleBrowseExe}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 px-3 py-2 text-xs font-medium text-zinc-800 dark:text-zinc-200 transition cursor-pointer"
                    >
                      <FolderOpen className="w-4 h-4" />
                      Procurar
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-zinc-500 dark:text-zinc-400 mb-1">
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
                      className="w-full rounded-lg bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 px-3 py-1.5 text-xs font-mono text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-zinc-500 dark:text-zinc-400 mb-1">
                      Nome do processo p/ fechar/posicionar (opcional)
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
                      placeholder="Ex: outlook.exe (automático)"
                      className="w-full rounded-lg bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 px-3 py-1.5 text-xs font-mono text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                </div>
              </div>
            )}

            {rule.target.kind === "storeApp" && (
              <div className="rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={appSearch}
                      onChange={(e) => setAppSearch(e.target.value)}
                      placeholder="Buscar app instalado (WhatsApp, Outlook, Teams, Spotify...)"
                      className="w-full rounded-lg bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 pl-9 pr-3 py-2 text-xs text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400 cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={onlyStoreFilter}
                      onChange={(e) => setOnlyStoreFilter(e.target.checked)}
                      className="accent-indigo-500"
                    />
                    Só Store
                  </label>
                </div>

                {loadingApps ? (
                  <div className="flex items-center justify-center py-6 text-xs text-zinc-400 gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Consultando aplicativos instalados no Windows...
                  </div>
                ) : (
                  <div className="max-h-40 overflow-y-auto rounded-lg border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-200 dark:divide-zinc-800/80 bg-white dark:bg-zinc-900">
                    {filteredStartApps.length === 0 ? (
                      <p className="p-3 text-xs text-zinc-500 text-center">
                        Nenhum app encontrado. Desmarque "Só Store" para ver todos do Menu Iniciar.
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
                            onClick={() =>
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
                              }))
                            }
                            className={`w-full px-3 py-2 text-left flex items-center justify-between text-xs transition cursor-pointer ${
                              selected
                                ? "bg-indigo-600/20 text-indigo-700 dark:text-indigo-200"
                                : "hover:bg-zinc-100 dark:hover:bg-zinc-800/70 text-zinc-800 dark:text-zinc-200"
                            }`}
                          >
                            <span className="font-medium truncate">{a.name}</span>
                            <span className="text-[10px] font-mono text-zinc-400 ml-2 truncate max-w-[45%]">
                              {a.isStoreApp ? "Store" : "Menu Iniciar"}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}

                {rule.target.appUserModelId && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <p className="text-[11px] text-zinc-500">AppID selecionado:</p>
                      <p className="text-[11px] font-mono text-indigo-500 dark:text-indigo-300 truncate">
                        {rule.target.appUserModelId}
                      </p>
                    </div>
                    <div>
                      <label className="block text-xs text-zinc-500 dark:text-zinc-400 mb-1">
                        Processo p/ fechar/posicionar (opcional)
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
                        placeholder="Ex: olk.exe, WhatsApp.exe (auto)"
                        className="w-full rounded-lg bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 px-2.5 py-1.5 text-xs font-mono"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {rule.target.kind === "webUrl" && (
              <div className="rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
                <div>
                  <label className="block text-xs text-zinc-500 dark:text-zinc-400 mb-1">
                    Endereço do Site / Web App (URL)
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
                    placeholder="https://mail.google.com ou https://outlook.office.com"
                    className="w-full rounded-lg bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 px-3 py-2 text-xs font-mono text-zinc-900 dark:text-zinc-100"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-zinc-500 dark:text-zinc-400 mb-1">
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
                      className="w-full rounded-lg bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100"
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
                    <label className="block text-xs text-zinc-500 dark:text-zinc-400 mb-1">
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
                        className="w-full rounded-lg bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100"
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
                        className="w-full rounded-lg bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 px-3 py-2 text-xs disabled:opacity-50"
                      />
                    )}
                  </div>
                </div>

                {rule.target.browserPath && (
                  <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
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
                      className="accent-indigo-500"
                    />
                    Abrir como janela dedicada (modo PWA / <code className="font-mono">--app</code>) — permite posicionar e fechar sem afetar outras abas!
                  </label>
                )}
              </div>
            )}

            {rule.target.kind === "powerToysWorkspace" && (
              <div className="rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                      Integração Microsoft PowerToys Workspaces
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      Agende um Workspace salvo no PowerToys para abrir seus apps já nas posições e monitores exatos!
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={refreshPowerToys}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-200 dark:bg-zinc-800 text-xs hover:bg-zinc-300 dark:hover:bg-zinc-700 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loadingPT ? "animate-spin" : ""}`} />
                      Atualizar
                    </button>
                    {powerToys?.editorPath && (
                      <button
                        type="button"
                        onClick={() => api.openPowerToysEditor().catch(() => {})}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600/15 border border-indigo-500/30 text-indigo-600 dark:text-indigo-300 text-xs font-medium hover:bg-indigo-600/25 cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Abrir Editor PowerToys
                      </button>
                    )}
                  </div>
                </div>

                {loadingPT ? (
                  <div className="flex items-center justify-center py-5 text-xs text-zinc-400 gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Detectando PowerToys Workspaces...
                  </div>
                ) : !powerToys?.installed ? (
                  <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 p-3 text-xs text-amber-600 dark:text-amber-300">
                    Microsoft PowerToys não detectado neste computador.
                  </div>
                ) : powerToys.workspaces.length === 0 ? (
                  <div className="rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-3 text-xs text-zinc-500 space-y-1">
                    <p>
                      <strong>PowerToys detectado!</strong> Crie seu primeiro Workspace clicando em <strong>Abrir Editor PowerToys</strong> acima e depois clique em <strong>Atualizar</strong>.
                    </p>
                  </div>
                ) : (
                  <div className="max-h-36 overflow-y-auto rounded-lg border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-200 dark:divide-zinc-800 bg-white dark:bg-zinc-900">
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
                          className={`w-full px-3 py-2 text-left flex items-center justify-between text-xs cursor-pointer ${
                            selected
                              ? "bg-indigo-600/20 text-indigo-700 dark:text-indigo-200"
                              : "hover:bg-zinc-100 dark:hover:bg-zinc-800/70"
                          }`}
                        >
                          <span className="font-semibold">{ws.name}</span>
                          <span className="text-[11px] text-zinc-400">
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

          {/* Trigger / Schedule Mode Selector */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-indigo-500" />
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Tipo de Gatilho / Janela
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  {
                    mode: "alwaysOnStartup",
                    label: "Sempre ao ligar",
                    sub: "Todo boot do Windows",
                    icon: Power,
                  },
                  {
                    mode: "timeWindow",
                    label: "Janela de horário",
                    sub: "Dias + início e fim",
                    icon: Clock,
                  },
                  {
                    mode: "exactTime",
                    label: "Horário pontual",
                    sub: "Só na hora exata",
                    icon: AlarmClock,
                  },
                  {
                    mode: "manualOnly",
                    label: "Apenas manual",
                    sub: "Sob demanda / Perfil",
                    icon: Hand,
                  },
                ] as const
              ).map(({ mode, label, sub, icon: Icon }) => {
                const active = rule.scheduleMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setScheduleMode(mode)}
                    className={`flex items-center gap-2 p-2.5 rounded-xl border text-left transition cursor-pointer ${
                      active
                        ? "bg-indigo-500/10 border-indigo-500 text-indigo-700 dark:text-indigo-300"
                        : "bg-zinc-50 dark:bg-zinc-950/60 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-zinc-700"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{label}</p>
                      <p className="text-[10px] opacity-70 truncate">{sub}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            {rule.scheduleMode === "alwaysOnStartup" && rule.schedules[0] && (
              <div className="rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
                <p className="text-xs text-zinc-600 dark:text-zinc-300">
                  Abre automaticamente sempre que o Windows iniciar (seguindo a fila ordenada). Restrinja aos dias desejados:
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
                          className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                            on
                              ? "bg-indigo-600 text-white"
                              : "bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
                          }`}
                        >
                          {d.short}
                        </button>
                      );
                    })}
                  </div>
                  {rule.autoClose && (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-amber-600 dark:text-amber-300 font-medium">
                        Encerrar às:
                      </span>
                      <input
                        type="time"
                        value={rule.schedules[0].endTime ?? ""}
                        onChange={(e) =>
                          updateSchedule(0, { endTime: e.target.value || null })
                        }
                        className="rounded-lg bg-white dark:bg-zinc-900 border border-amber-500/40 px-2.5 py-1 text-xs font-mono"
                      />
                    </div>
                  )}
                </div>
              </div>
            )}

            {(rule.scheduleMode === "timeWindow" ||
              rule.scheduleMode === "exactTime") && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-zinc-500 mr-1">
                    Modelos rápidos:
                  </span>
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
                      className="px-2 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-indigo-500/15 hover:text-indigo-500 text-[11px] text-zinc-600 dark:text-zinc-300 transition cursor-pointer"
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
                    className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />+ Turno
                  </button>
                </div>

                {rule.schedules.map((win, idx) => (
                  <div
                    key={win.id}
                    className="rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-1.5">
                        {DAYS_PT.map((d) => {
                          const on = win.days.includes(d.id);
                          return (
                            <button
                              key={d.id}
                              type="button"
                              onClick={() => toggleDay(idx, d.id)}
                              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                                on
                                  ? "bg-indigo-600 text-white shadow-sm"
                                  : "bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
                              }`}
                            >
                              {d.short}
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex items-center gap-1.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() =>
                            updateSchedule(idx, { days: [1, 2, 3, 4, 5] })
                          }
                          className="px-2 py-0.5 rounded bg-zinc-200/80 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:text-indigo-500 cursor-pointer"
                        >
                          Seg–Sex
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateSchedule(idx, { days: [1, 2, 3, 4, 5, 6, 7] })
                          }
                          className="px-2 py-0.5 rounded bg-zinc-200/80 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:text-indigo-500 cursor-pointer"
                        >
                          Todos
                        </button>
                        <button
                          type="button"
                          onClick={() => updateSchedule(idx, { days: [6, 7] })}
                          className="px-2 py-0.5 rounded bg-zinc-200/80 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:text-indigo-500 cursor-pointer"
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
                            className="p-1 text-rose-500 hover:bg-rose-500/10 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div
                      className={`grid gap-3 ${
                        rule.autoClose ? "grid-cols-2" : "grid-cols-1 sm:grid-cols-2"
                      }`}
                    >
                      <div>
                        <label className="block text-xs text-zinc-500 dark:text-zinc-400 mb-1">
                          Horário de início
                        </label>
                        <input
                          type="time"
                          value={win.startTime}
                          onChange={(e) =>
                            updateSchedule(idx, { startTime: e.target.value })
                          }
                          className="w-full rounded-lg bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 px-3 py-1.5 text-sm font-mono"
                        />
                      </div>

                      {rule.autoClose ? (
                        <div>
                          <label className="block text-xs text-amber-600 dark:text-amber-300 font-medium mb-1">
                            Horário de encerramento
                          </label>
                          <input
                            type="time"
                            value={win.endTime ?? ""}
                            onChange={(e) =>
                              updateSchedule(idx, {
                                endTime: e.target.value || null,
                              })
                            }
                            className="w-full rounded-lg bg-white dark:bg-zinc-900 border border-amber-500/40 px-3 py-1.5 text-sm font-mono"
                          />
                        </div>
                      ) : (
                        <div className="flex items-end">
                          <p className="text-[11px] text-zinc-500 leading-snug pb-1.5">
                            Ative <strong>Encerramento Automático</strong> abaixo para definir o horário de fechamento.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {rule.scheduleMode === "manualOnly" && (
              <div className="rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 p-3.5 text-xs text-zinc-500">
                Esta regra não abrirá sozinha — fica disponível para execução rápida no <strong>Painel</strong>, nos <strong>Perfis</strong> e na <strong>Bandeja do Sistema</strong>.
              </div>
            )}
          </div>

          {/* Native Window Placement */}
          {rule.target.kind !== "powerToysWorkspace" && (
            <div className="rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
              <div className="flex items-center gap-2">
                <Monitor className="w-4 h-4 text-indigo-500" />
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Posição da Janela ao Abrir (Multi-Monitor)
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-zinc-500 mb-1">
                    Posição / Layout
                  </label>
                  <select
                    value={placementMode}
                    onChange={(e) =>
                      updatePlacement({
                        mode: e.target.value as WindowPlacementMode,
                      })
                    }
                    className="w-full rounded-lg bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 px-3 py-2 text-xs"
                  >
                    {(
                      Object.entries(PLACEMENT_LABELS) as Array<
                        [WindowPlacementMode, string]
                      >
                    ).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-zinc-500 mb-1">
                    Monitor de destino
                  </label>
                  <select
                    disabled={placementMode === "none"}
                    value={rule.windowPlacement?.monitorIndex ?? ""}
                    onChange={(e) =>
                      updatePlacement({
                        monitorIndex:
                          e.target.value === "" ? null : Number(e.target.value),
                      })
                    }
                    className="w-full rounded-lg bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 px-3 py-2 text-xs disabled:opacity-50"
                  >
                    <option value="">Monitor principal</option>
                    {monitors.map((m) => (
                      <option key={m.index} value={m.index}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {placementMode === "custom" && (
                <div className="grid grid-cols-4 gap-2.5 pt-1">
                  {(
                    [
                      ["x", "X (px)", 0],
                      ["y", "Y (px)", 0],
                      ["width", "Largura", 1200],
                      ["height", "Altura", 800],
                    ] as const
                  ).map(([field, label, fallback]) => (
                    <div key={field}>
                      <label className="block text-[11px] text-zinc-500 mb-1">
                        {label}
                      </label>
                      <input
                        type="number"
                        value={rule.windowPlacement?.[field] ?? fallback}
                        onChange={(e) =>
                          updatePlacement({
                            [field]: Number(e.target.value) || 0,
                          })
                        }
                        className="w-full rounded-lg bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 px-2.5 py-1.5 text-xs font-mono"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Granular Notifications & Closing Behavior */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Launch section */}
            <div className="rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                  {rule.notifyOnLaunch ? (
                    <Bell className="w-3.5 h-3.5 text-indigo-500" />
                  ) : (
                    <BellOff className="w-3.5 h-3.5 text-zinc-400" />
                  )}
                  Abertura & Notificação
                </p>
              </div>

              <label className="flex items-center justify-between gap-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 px-3 py-2 cursor-pointer">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-200">
                  Mostrar notificação antes de abrir
                </span>
                <input
                  type="checkbox"
                  checked={rule.notifyOnLaunch}
                  onChange={(e) =>
                    setRule({ ...rule, notifyOnLaunch: e.target.checked })
                  }
                  className="accent-indigo-500 w-4 h-4"
                />
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                {rule.notifyOnLaunch && (
                  <div>
                    <label className="block text-[11px] text-zinc-500 mb-1">
                      Tempo de aviso (seg)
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
                      className="w-full rounded-lg bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 px-2.5 py-1.5 text-xs font-mono"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[11px] text-zinc-500 mb-1">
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
                        launchDelaySecs: Math.max(
                          0,
                          Number(e.target.value) || 0
                        ),
                      })
                    }
                    className="w-full rounded-lg bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
              </div>

              {rule.scheduleMode === "timeWindow" && (
                <label className="flex items-start gap-2.5 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rule.launchOnBootIfInWindow}
                    onChange={(e) =>
                      setRule({
                        ...rule,
                        launchOnBootIfInWindow: e.target.checked,
                      })
                    }
                    className="mt-0.5 accent-indigo-500"
                  />
                  <span>
                    <strong>Abrir ao ligar o PC</strong> se dentro da janela
                  </span>
                </label>
              )}

              <label className="flex items-start gap-2.5 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rule.onlyLaunchOncePerWindow}
                  onChange={(e) =>
                    setRule({
                      ...rule,
                      onlyLaunchOncePerWindow: e.target.checked,
                    })
                  }
                  className="mt-0.5 accent-indigo-500"
                />
                <span>Não reabrir se eu fechar manualmente no mesmo turno</span>
              </label>
            </div>

            {/* Close section */}
            <div className="rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5 text-amber-500" />
                  Encerramento Automático
                </p>
                <input
                  type="checkbox"
                  checked={rule.autoClose}
                  onChange={(e) => handleToggleAutoClose(e.target.checked)}
                  className="accent-indigo-500 w-4 h-4 cursor-pointer"
                />
              </div>

              {rule.autoClose ? (
                <div className="space-y-3">
                  <label className="flex items-center justify-between gap-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 px-3 py-2 cursor-pointer">
                    <span className="text-xs font-medium text-zinc-700 dark:text-zinc-200">
                      Mostrar notificação antes de encerrar
                    </span>
                    <input
                      type="checkbox"
                      checked={rule.notifyOnClose}
                      onChange={(e) =>
                        setRule({ ...rule, notifyOnClose: e.target.checked })
                      }
                      className="accent-amber-500 w-4 h-4"
                    />
                  </label>

                  {rule.notifyOnClose && (
                    <div>
                      <label className="block text-xs text-zinc-500 mb-1">
                        Avisar quantos minutos antes?
                      </label>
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
                        className="w-28 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 px-3 py-1.5 text-xs font-mono"
                      />
                    </div>
                  )}

                  <label className="flex items-start gap-2.5 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rule.closeGracefulFirst}
                      onChange={(e) =>
                        setRule({ ...rule, closeGracefulFirst: e.target.checked })
                      }
                      className="mt-0.5 accent-indigo-500"
                    />
                    <span>Tentar fechar suavemente (WM_CLOSE) primeiro</span>
                  </label>

                  <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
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
                      className="accent-indigo-500"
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
                            className="w-16 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 px-2 py-1 text-xs font-mono"
                          />
                          <span>seg</span>
                        </>
                      )}
                  </label>
                </div>
              ) : (
                <p className="text-xs text-zinc-500 leading-relaxed">
                  Ative para liberar o campo de horário de encerramento e fechar este app automaticamente no fim do turno.
                </p>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-zinc-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white shadow-sm transition cursor-pointer"
            >
              {saving ? "Salvando..." : "Salvar Regra"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
