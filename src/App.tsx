import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  LayoutDashboard,
  Clock,
  Layers,
  HardDrive,
  History,
  Settings,
  PauseCircle,
  Loader2,
  Link2,
  ShieldCheck,
} from "lucide-react";
import { api } from "./api";
import type {
  AppRule,
  AppSettings,
  AppSnapshot,
  ProcessTriggerRule,
  Profile,
  StartupEntry,
} from "./types";
import { DashboardView } from "./components/DashboardView";
import { RulesView } from "./components/RulesView";
import { ProfilesView } from "./components/ProfilesView";
import { CompanionsView } from "./components/CompanionsView";
import { StartupScannerView } from "./components/StartupScannerView";
import { ActivityView } from "./components/ActivityView";
import { SettingsView } from "./components/SettingsView";
import { RuleModal } from "./components/RuleModal";

type NavTab =
  | "dashboard"
  | "rules"
  | "companions"
  | "profiles"
  | "scanner"
  | "activity"
  | "settings";

export default function App() {
  const [tab, setTab] = useState<NavTab>("dashboard");
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null);
  const [modalRule, setModalRule] = useState<AppRule | null | undefined>(
    undefined
  );
  const [migrationHint, setMigrationHint] = useState<{
    entryId: string;
    entryName: string;
  } | null>(null);
  const [scannerRefresh, setScannerRefresh] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 4000);
  };

  useEffect(() => {
    api.getSnapshot().then(setSnapshot);
    const unlistenPromise = listen<AppSnapshot>(
      "planner-state-updated",
      (ev) => {
        setSnapshot(ev.payload);
      }
    );
    return () => {
      unlistenPromise.then((fn) => fn());
    };
  }, []);

  useEffect(() => {
    if (!snapshot) return;
    const isLight = snapshot.config.settings.theme === "light";
    document.documentElement.classList.toggle("dark", !isLight);
  }, [snapshot?.config.settings.theme]);

  if (!snapshot) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-zinc-950 text-zinc-400 gap-2">
        <Loader2 className="w-5 h-5 animate-spin text-indigo-500" />
        <span className="text-sm">Carregando BootFlow...</span>
      </div>
    );
  }

  const nextLaunchOrder = snapshot.config.rules.length + 1;
  const defaultTemplate = snapshot.config.settings.defaultRuleTemplate;

  const openNewRuleModal = () => {
    setMigrationHint(null);
    setModalRule(null);
  };

  const openImportFromStartup = (entry: StartupEntry) => {
    const validProfileId =
      defaultTemplate.profileId &&
      snapshot.config.profiles.some((p) => p.id === defaultTemplate.profileId)
        ? defaultTemplate.profileId
        : snapshot.config.profiles[0]?.id ?? null;

    const prefilled: AppRule = {
      id: "",
      name: entry.name,
      enabled: true,
      profileId: validProfileId,
      target: {
        kind: "desktop",
        path: entry.executablePath,
        args: entry.args ?? null,
        workingDir: null,
        processName: null,
      },
      scheduleMode: defaultTemplate.scheduleMode ?? "timeWindow",
      schedules: [
        {
          id: crypto.randomUUID(),
          days:
            defaultTemplate.days?.length > 0
              ? [...defaultTemplate.days]
              : [1, 2, 3, 4, 5],
          startTime: defaultTemplate.startTime || "08:00",
          endTime: defaultTemplate.endTime ?? "18:00",
        },
      ],
      launchOrder: nextLaunchOrder,
      launchOnBootIfInWindow: defaultTemplate.launchOnBootIfInWindow ?? true,
      launchDelaySecs: defaultTemplate.launchDelaySecs ?? 0,
      notifyOnLaunch: defaultTemplate.notifyOnLaunch ?? true,
      warnBeforeLaunchSecs: defaultTemplate.warnBeforeLaunchSecs ?? 10,
      windowPlacement: {
        mode: defaultTemplate.windowPlacementMode ?? "none",
        monitorIndex: null,
      },
      autoClose: defaultTemplate.autoClose ?? false,
      notifyOnClose: defaultTemplate.notifyOnClose ?? true,
      closeGracefulFirst: defaultTemplate.closeGracefulFirst ?? true,
      forceCloseAfterSecs: defaultTemplate.forceCloseAfterSecs ?? 10,
      warnBeforeCloseMins: defaultTemplate.warnBeforeCloseMins ?? 5,
      onlyLaunchOncePerWindow: defaultTemplate.onlyLaunchOncePerWindow ?? true,
      notes: `Importado de ${entry.sourceLabel}`,
    };
    setMigrationHint(
      entry.canToggle && entry.enabled
        ? { entryId: entry.id, entryName: entry.name }
        : null
    );
    setModalRule(prefilled);
  };

  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }> = [
    { id: "dashboard", label: "Painel", icon: LayoutDashboard },
    {
      id: "rules",
      label: "Regras & Apps",
      icon: Clock,
      badge: snapshot.config.rules.length,
    },
    {
      id: "companions",
      label: "Gatilhos por App",
      icon: Link2,
      badge: snapshot.config.processTriggers.length,
    },
    {
      id: "profiles",
      label: "Perfis & Gamer",
      icon: Layers,
      badge: snapshot.config.profiles.length,
    },
    { id: "scanner", label: "Startup Windows", icon: HardDrive },
    { id: "activity", label: "Atividade", icon: History },
    { id: "settings", label: "Configurações", icon: Settings },
  ];

  const isPausedAll = snapshot.config.settings.pauseAllMode;
  const isHoliday = snapshot.config.settings.holidayMode;

  return (
    <div className="h-screen w-screen flex bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 overflow-hidden">
      {/* Sidebar */}
      <aside className="w-60 shrink-0 border-r border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-950/90 flex flex-col justify-between p-4">
        <div className="space-y-6">
          {/* Brand */}
          <div className="flex items-center gap-3 px-2 pt-1">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center text-white shadow-md shadow-indigo-500/20">
              <Clock className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="text-sm font-bold tracking-tight text-zinc-900 dark:text-white truncate">
                  BootFlow
                </h1>
                {snapshot.isAdmin && (
                  <span
                    className="text-emerald-500"
                    title="Executando como Administrador"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                  </span>
                )}
              </div>
              <p className="text-[11px] text-zinc-500 truncate">
                Startup Inteligente
              </p>
            </div>
          </div>

          {/* Nav */}
          <nav className="space-y-1">
            {navItems.map(({ id, label, icon: Icon, badge }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  onClick={() => setTab(id)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer ${
                    active
                      ? "bg-indigo-600/12 text-indigo-600 dark:text-indigo-300"
                      : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-zinc-200"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4" />
                    {label}
                  </span>
                  {badge !== undefined && badge > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-zinc-200/80 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Status Pill */}
        <div className="rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-3 space-y-1.5">
          <div className="flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full ${
                isPausedAll
                  ? "bg-rose-500"
                  : isHoliday
                    ? "bg-amber-500"
                    : "bg-emerald-500 animate-pulse"
              }`}
            />
            <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
              {isPausedAll
                ? "Pausa Total"
                : isHoliday
                  ? "Modo Feriado"
                  : "Agendador Ativo"}
            </span>
          </div>
          <p className="text-[11px] text-zinc-500">
            {isPausedAll
              ? "Todos os perfis pausados"
              : isHoliday
                ? "Perfis de Trabalho pausados"
                : `Fila sequencial (${snapshot.config.settings.launchGapSecs}s)`}
          </p>
          {(isPausedAll || isHoliday) && (
            <button
              onClick={async () => {
                const snap = isPausedAll
                  ? await api.togglePauseAllMode(false, null)
                  : await api.toggleHolidayMode(false, null);
                setSnapshot(snap);
              }}
              className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
            >
              <PauseCircle className="w-3.5 h-3.5" />
              Retomar agora
            </button>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto p-6 lg:p-8">
        {tab === "dashboard" && (
          <DashboardView
            snapshot={snapshot}
            onNewRule={openNewRuleModal}
            onRunRule={async (id) => {
              try {
                const msg = await api.runRuleNow(id);
                showToast(msg);
              } catch (e) {
                showToast(`Erro: ${String(e)}`);
              }
            }}
            onCloseRule={async (id) => {
              try {
                const msg = await api.closeRuleNow(id);
                showToast(msg);
              } catch (e) {
                showToast(`Erro: ${String(e)}`);
              }
            }}
            onToggleHoliday={async () => {
              const snap = await api.toggleHolidayMode(!isHoliday, null);
              setSnapshot(snap);
            }}
            onTogglePauseAll={async () => {
              const snap = await api.togglePauseAllMode(!isPausedAll, null);
              setSnapshot(snap);
            }}
            onSnooze={async (ruleId, mins) => {
              const snap = await api.snoozeClose(ruleId, mins);
              setSnapshot(snap);
              showToast(`Encerramento adiado em +${mins} minutos`);
            }}
            onDismissClose={async (ruleId) => {
              const snap = await api.dismissCloseToday(ruleId);
              setSnapshot(snap);
              showToast("Aplicativo mantido aberto para esta janela");
            }}
            onLaunchQueuedNow={async (ruleId) => {
              const snap = await api.launchQueuedNow(ruleId);
              setSnapshot(snap);
            }}
            onSnoozeLaunch={async (ruleId, mins) => {
              const snap = await api.snoozeLaunch(ruleId, mins);
              setSnapshot(snap);
              showToast(`Abertura adiada em +${mins} minutos`);
            }}
            onSkipLaunchToday={async (ruleId) => {
              const snap = await api.skipLaunchToday(ruleId);
              setSnapshot(snap);
              showToast("Abertura pulada para este turno");
            }}
            onGoToScanner={() => setTab("scanner")}
          />
        )}

        {tab === "rules" && (
          <RulesView
            snapshot={snapshot}
            onNewRule={openNewRuleModal}
            onEditRule={(rule) => {
              setMigrationHint(null);
              setModalRule(rule);
            }}
            onDeleteRule={async (id) => {
              const snap = await api.deleteRule(id);
              setSnapshot(snap);
              showToast("Regra removida e ordem ajustada");
            }}
            onToggleRule={async (id, enabled) => {
              const snap = await api.toggleRule(id, enabled);
              setSnapshot(snap);
            }}
            onReorderRule={async (id, newOrder) => {
              const snap = await api.reorderRule(id, newOrder);
              setSnapshot(snap);
            }}
            onRunRule={async (id) => {
              try {
                const msg = await api.runRuleNow(id);
                showToast(msg);
              } catch (e) {
                showToast(`Erro: ${String(e)}`);
              }
            }}
            onCloseRule={async (id) => {
              try {
                const msg = await api.closeRuleNow(id);
                showToast(msg);
              } catch (e) {
                showToast(`Erro: ${String(e)}`);
              }
            }}
          />
        )}

        {tab === "companions" && (
          <CompanionsView
            snapshot={snapshot}
            onSaveTrigger={async (trigger: ProcessTriggerRule) => {
              const snap = await api.saveProcessTrigger(trigger);
              setSnapshot(snap);
              showToast(`Gatilho "${trigger.name}" salvo`);
            }}
            onDeleteTrigger={async (id) => {
              const snap = await api.deleteProcessTrigger(id);
              setSnapshot(snap);
              showToast("Gatilho removido");
            }}
            onToggleTrigger={async (id, enabled) => {
              const snap = await api.toggleProcessTrigger(id, enabled);
              setSnapshot(snap);
            }}
            onRunCompanion={async (tid, cid) => {
              try {
                const msg = await api.runCompanionNow(tid, cid);
                showToast(msg);
              } catch (e) {
                showToast(`Erro: ${String(e)}`);
              }
            }}
            onCloseCompanion={async (tid, cid) => {
              try {
                const msg = await api.closeCompanionNow(tid, cid);
                showToast(msg);
              } catch (e) {
                showToast(`Erro: ${String(e)}`);
              }
            }}
          />
        )}

        {tab === "profiles" && (
          <ProfilesView
            snapshot={snapshot}
            onSaveProfile={async (profile: Profile) => {
              const snap = await api.saveProfile(profile);
              setSnapshot(snap);
              showToast("Perfil salvo");
            }}
            onDeleteProfile={async (id) => {
              const snap = await api.deleteProfile(id);
              setSnapshot(snap);
              showToast("Perfil removido");
            }}
            onToggleProfile={async (id, enabled) => {
              const snap = await api.toggleProfile(id, enabled);
              setSnapshot(snap);
            }}
            onRunProfile={async (id) => {
              const count = await api.runProfileNow(id);
              showToast(
                `${count} aplicativo(s) adicionado(s) à fila de abertura`
              );
            }}
            onActivateIsolation={async (id) => {
              const res = await api.activateIsolationProfile(id);
              showToast(
                res.closedApps.length > 0
                  ? `Isolamento ativado: ${res.closedApps.length} app(s) encerrado(s), ${res.keptCount} mantido(s)`
                  : `Isolamento ativado (${res.keptCount} mantido(s), nenhum externo aberto)`
              );
            }}
            onCloseProfile={async (id) => {
              const count = await api.closeProfileNow(id);
              showToast(
                `Sinal de encerramento enviado para ${count} aplicativo(s)`
              );
            }}
          />
        )}

        {tab === "scanner" && (
          <StartupScannerView
            isAdmin={snapshot.isAdmin}
            onImportEntry={openImportFromStartup}
            refreshSignal={scannerRefresh}
          />
        )}

        {tab === "activity" && (
          <ActivityView
            logs={snapshot.logs}
            onClear={async () => {
              const snap = await api.clearLogs();
              setSnapshot(snap);
            }}
          />
        )}

        {tab === "settings" && (
          <SettingsView
            settings={snapshot.config.settings}
            profiles={snapshot.config.profiles}
            onSaveSettings={async (s: AppSettings) => {
              const snap = await api.updateSettings(s);
              setSnapshot(snap);
            }}
            onToggleHoliday={async (enabled, until) => {
              const snap = await api.toggleHolidayMode(enabled, until);
              setSnapshot(snap);
            }}
            onTogglePauseAll={async (enabled, until) => {
              const snap = await api.togglePauseAllMode(enabled, until);
              setSnapshot(snap);
            }}
            onTestWarning={async () => {
              const snap = await api.triggerTestWarning();
              setSnapshot(snap);
            }}
            onTestLaunchWarning={async () => {
              const snap = await api.triggerTestLaunchWarning();
              setSnapshot(snap);
            }}
            onImportJson={async (json) => {
              const snap = await api.importConfigJson(json);
              setSnapshot(snap);
            }}
          />
        )}
      </main>

      {/* Rule Modal */}
      {modalRule !== undefined && (
        <RuleModal
          initialRule={modalRule}
          profiles={snapshot.config.profiles}
          defaultTemplate={defaultTemplate}
          nextLaunchOrder={nextLaunchOrder}
          onClose={() => {
            setModalRule(undefined);
            setMigrationHint(null);
          }}
          onSave={async (rule) => {
            const snap = await api.saveRule(rule);
            setSnapshot(snap);
            setScannerRefresh((n) => n + 1);
            showToast(`Regra "${rule.name}" salva com sucesso`);
          }}
          migrationHint={migrationHint}
          onAfterMigrateDisable={async (entryId) => {
            await api.toggleStartupEntry(entryId, false);
            setScannerRefresh((n) => n + 1);
          }}
        />
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl bg-zinc-900 dark:bg-zinc-800 border border-zinc-700 text-zinc-100 px-4 py-2.5 text-xs font-medium shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}
