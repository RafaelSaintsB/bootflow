import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  PanelLeft,
  PanelLeftOpen,
  PanelLeftClose,
  Cpu,
  Gamepad2,
  HardDrive,
  History,
  Settings,
  Loader2,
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
import { BrandMark } from "./components/BrandMark";
import { WorkbenchView } from "./components/WorkbenchView";
import { CompanionsView } from "./components/CompanionsView";
import { ProfilesView } from "./components/ProfilesView";
import { StartupScannerView } from "./components/StartupScannerView";
import { ActivityView } from "./components/ActivityView";
import { SettingsView } from "./components/SettingsView";
import { makeEmptyRule } from "./components/RuleInspector";

type NavTab =
  | "workbench"
  | "companions"
  | "profiles"
  | "scanner"
  | "activity"
  | "settings";

export default function App() {
  const [tab, setTab] = useState<NavTab>("workbench");
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null);
  const [selectedRuleId, setSelectedRuleId] = useState<string | null>(null);
  const [draftNewRule, setDraftNewRule] = useState<AppRule | null>(null);
  const [migrationHint, setMigrationHint] = useState<{
    entryId: string;
    entryName: string;
  } | null>(null);
  const [scannerRefresh, setScannerRefresh] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [railExpanded, setRailExpanded] = useState<boolean>(() => {
    try {
      return localStorage.getItem("bootflow-rail-expanded") === "1";
    } catch {
      return false;
    }
  });

  const toggleRail = () => {
    setRailExpanded((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("bootflow-rail-expanded", next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3800);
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
      <div
        className="h-screen w-screen flex items-center justify-center gap-2.5"
        style={{ backgroundColor: "var(--bf-canvas)", color: "var(--bf-text-muted)" }}
      >
        <Loader2 className="w-4 h-4 animate-spin" style={{ color: "var(--bf-accent)" }} />
        <span className="text-xs font-mono">Carregando BootFlow...</span>
      </div>
    );
  }

  const nextLaunchOrder = snapshot.config.rules.length + 1;
  const defaultTemplate = snapshot.config.settings.defaultRuleTemplate;

  const startNewRule = () => {
    setMigrationHint(null);
    setDraftNewRule(
      makeEmptyRule(snapshot.config.profiles, defaultTemplate, nextLaunchOrder)
    );
    setTab("workbench");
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
    setDraftNewRule(prefilled);
    setTab("workbench");
  };

  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: typeof PanelLeft;
    count?: number;
  }> = [
    {
      id: "workbench",
      label: "Bancada & Fila",
      icon: PanelLeft,
      count: snapshot.config.rules.length,
    },
    {
      id: "companions",
      label: "Gatilhos por App",
      icon: Cpu,
      count: snapshot.config.processTriggers.length,
    },
    {
      id: "profiles",
      label: "Perfis & Gamer",
      icon: Gamepad2,
      count: snapshot.config.profiles.length,
    },
    { id: "scanner", label: "Startup Windows", icon: HardDrive },
    { id: "activity", label: "Histórico", icon: History },
    { id: "settings", label: "Configurações", icon: Settings },
  ];

  const isPausedAll = snapshot.config.settings.pauseAllMode;
  const isHoliday = snapshot.config.settings.holidayMode;

  const engineLedColor = isPausedAll
    ? "var(--bf-coral)"
    : isHoliday
      ? "var(--bf-amber)"
      : "var(--bf-mint)";

  const engineStatusLabel = isPausedAll
    ? "Pausa Total ativa"
    : isHoliday
      ? "Modo Feriado (Trabalho pausado)"
      : `Agendador ativo · fila ${snapshot.config.settings.launchGapSecs}s`;

  return (
    <div
      className="h-screen w-screen flex overflow-hidden"
      style={{ backgroundColor: "var(--bf-canvas)", color: "var(--bf-text)" }}
    >
      {/* Expandable Anodized Sidebar Rail (56px collapsed <-> 212px expanded) */}
      <aside
        className={`${
          railExpanded ? "w-[212px] px-2.5" : "w-14 items-center"
        } shrink-0 py-3.5 flex flex-col justify-between select-none transition-[width] duration-150 ease-out overflow-hidden`}
        style={{
          backgroundColor: "var(--bf-rail)",
          borderRight: "1px solid var(--bf-border)",
        }}
      >
        <div className={`flex flex-col gap-4 ${railExpanded ? "w-full" : "items-center"}`}>
          {/* Brand + Expand/Collapse Button */}
          <div
            className={`flex items-center ${
              railExpanded ? "justify-between px-1" : "flex-col gap-2"
            }`}
          >
            <button
              type="button"
              onClick={() => setTab("workbench")}
              title="BootFlow — Bancada Tátil"
              className="flex items-center gap-2.5 min-w-0 cursor-pointer transition hover:opacity-90"
            >
              <BrandMark size={32} className="shrink-0" />
              {railExpanded && (
                <div className="text-left min-w-0">
                  <div
                    className="text-sm font-bold tracking-tight truncate leading-tight"
                    style={{ color: "var(--bf-text)" }}
                  >
                    BootFlow
                  </div>
                  <div
                    className="text-[10px] font-mono truncate"
                    style={{ color: "var(--bf-text-muted)" }}
                  >
                    Startup Engine
                  </div>
                </div>
              )}
            </button>

            <button
              type="button"
              onClick={toggleRail}
              title={railExpanded ? "Recolher barra lateral" : "Expandir barra lateral"}
              aria-label={railExpanded ? "Recolher barra lateral" : "Expandir barra lateral"}
              className="bf-btn-ghost w-7 h-7 flex items-center justify-center cursor-pointer shrink-0"
            >
              {railExpanded ? (
                <PanelLeftClose className="w-4 h-4" />
              ) : (
                <PanelLeftOpen className="w-4 h-4" />
              )}
            </button>
          </div>

          <nav
            className={`flex flex-col gap-1 ${railExpanded ? "w-full" : "items-center"}`}
            aria-label="Navegação principal"
          >
            {navItems.map(({ id, label, icon: Icon, count }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  title={
                    !railExpanded
                      ? count !== undefined
                        ? `${label} (${count})`
                        : label
                      : undefined
                  }
                  aria-label={label}
                  className={`relative rounded-lg flex items-center transition cursor-pointer ${
                    railExpanded
                      ? "w-full px-2.5 py-2 justify-between gap-2"
                      : "w-10 h-10 justify-center"
                  }`}
                  style={
                    active
                      ? {
                          backgroundColor: "var(--bf-elevated)",
                          border: "1px solid var(--bf-accent-border)",
                          color: "var(--bf-accent)",
                        }
                      : {
                          backgroundColor: "transparent",
                          border: "1px solid transparent",
                          color: "var(--bf-text-muted)",
                        }
                  }
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={1.85} />
                    {railExpanded && (
                      <span
                        className="text-xs font-semibold truncate"
                        style={{
                          color: active ? "var(--bf-accent)" : "var(--bf-text-secondary)",
                        }}
                      >
                        {label}
                      </span>
                    )}
                  </span>
                  {railExpanded && count !== undefined && (
                    <span
                      className="font-mono text-[10px] tabular px-1.5 py-0.5 rounded shrink-0"
                      style={{
                        backgroundColor: "var(--bf-canvas)",
                        color: active ? "var(--bf-accent)" : "var(--bf-text-muted)",
                      }}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Hardware Status LEDs */}
        <div
          className={`flex ${
            railExpanded ? "w-full flex-col gap-2" : "flex-col items-center gap-2.5"
          }`}
        >
          {railExpanded ? (
            <button
              type="button"
              onClick={() => setTab("settings")}
              className="w-full rounded-lg p-2.5 text-left flex items-center justify-between gap-2 cursor-pointer"
              style={{
                backgroundColor: "var(--bf-canvas)",
                border: "1px solid var(--bf-border)",
              }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: engineLedColor }}
                />
                <span
                  className="text-[11px] font-medium truncate"
                  style={{ color: "var(--bf-text-secondary)" }}
                >
                  {isPausedAll
                    ? "Pausa Total"
                    : isHoliday
                      ? "Modo Feriado"
                      : "Agendador Ativo"}
                </span>
              </div>
              {snapshot.isAdmin && (
                <span title="Executando como Administrador" style={{ color: "var(--bf-mint)" }}>
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                </span>
              )}
            </button>
          ) : (
            <>
              {snapshot.isAdmin && (
                <div
                  title="Executando como Administrador"
                  className="p-1"
                  style={{ color: "var(--bf-mint)" }}
                >
                  <ShieldCheck className="w-4 h-4" />
                </div>
              )}
              <button
                type="button"
                onClick={() => setTab("settings")}
                title={engineStatusLabel}
                aria-label={engineStatusLabel}
                className="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer"
                style={{
                  backgroundColor: "var(--bf-canvas)",
                  border: "1px solid var(--bf-border)",
                }}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: engineLedColor }}
                />
              </button>
            </>
          )}
        </div>
      </aside>

      {/* Primary Workspace */}
      <main className="flex-1 min-w-0 h-full overflow-hidden">
        {tab === "workbench" && (
          <WorkbenchView
            snapshot={snapshot}
            selectedRuleId={selectedRuleId}
            draftNewRule={draftNewRule}
            migrationHint={migrationHint}
            onSelectRule={setSelectedRuleId}
            onStartNewRule={startNewRule}
            onCancelNewRule={() => {
              setDraftNewRule(null);
              setMigrationHint(null);
            }}
            onSaveRule={async (rule) => {
              const prevIds = new Set(snapshot.config.rules.map((r) => r.id));
              const snap = await api.saveRule(rule);
              setSnapshot(snap);
              setDraftNewRule(null);
              setMigrationHint(null);
              setScannerRefresh((n) => n + 1);
              if (rule.id) {
                setSelectedRuleId(rule.id);
              } else {
                const created = snap.config.rules.find((r) => !prevIds.has(r.id));
                if (created) setSelectedRuleId(created.id);
              }
              showToast(`Regra "${rule.name}" salva`);
            }}
            onDeleteRule={async (id) => {
              const snap = await api.deleteRule(id);
              setSnapshot(snap);
              setSelectedRuleId(snap.config.rules[0]?.id ?? null);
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
            onToggleHoliday={async () => {
              const snap = await api.toggleHolidayMode(!isHoliday, null);
              setSnapshot(snap);
            }}
            onTogglePauseAll={async () => {
              const snap = await api.togglePauseAllMode(!isPausedAll, null);
              setSnapshot(snap);
            }}
            onActivateIsolation={async (id) => {
              const res = await api.activateIsolationProfile(id);
              showToast(
                res.closedApps.length > 0
                  ? `Isolamento: ${res.closedApps.length} encerrado(s), ${res.keptCount} mantido(s)`
                  : `Isolamento ativo (${res.keptCount} mantido(s))`
              );
            }}
            onSnoozeClose={async (ruleId, mins) => {
              const snap = await api.snoozeClose(ruleId, mins);
              setSnapshot(snap);
              showToast(`Encerramento adiado em +${mins} min`);
            }}
            onDismissClose={async (ruleId) => {
              const snap = await api.dismissCloseToday(ruleId);
              setSnapshot(snap);
              showToast("Aplicativo mantido aberto nesta janela");
            }}
            onLaunchQueuedNow={async (ruleId) => {
              const snap = await api.launchQueuedNow(ruleId);
              setSnapshot(snap);
            }}
            onSnoozeLaunch={async (ruleId, mins) => {
              const snap = await api.snoozeLaunch(ruleId, mins);
              setSnapshot(snap);
              showToast(`Abertura adiada em +${mins} min`);
            }}
            onSkipLaunchToday={async (ruleId) => {
              const snap = await api.skipLaunchToday(ruleId);
              setSnapshot(snap);
              showToast("Abertura pulada neste turno");
            }}
            onGoToScanner={() => setTab("scanner")}
            onGoToCompanions={() => setTab("companions")}
            onAfterMigrateDisable={async (entryId) => {
              await api.toggleStartupEntry(entryId, false);
              setScannerRefresh((n) => n + 1);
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
              showToast(`${count} aplicativo(s) na fila de abertura`);
            }}
            onActivateIsolation={async (id) => {
              const res = await api.activateIsolationProfile(id);
              showToast(
                res.closedApps.length > 0
                  ? `Isolamento ativado: ${res.closedApps.length} encerrado(s), ${res.keptCount} mantido(s)`
                  : `Isolamento ativado (${res.keptCount} mantido(s))`
              );
            }}
            onCloseProfile={async (id) => {
              const count = await api.closeProfileNow(id);
              showToast(`Sinal de encerramento enviado para ${count} app(s)`);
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

      {/* Tactile Toast */}
      {toast && (
        <div
          className="fixed bottom-4 right-4 z-50 rounded-lg px-3.5 py-2 text-xs font-medium shadow-lg"
          style={{
            backgroundColor: "var(--bf-elevated)",
            border: "1px solid var(--bf-accent-border)",
            color: "var(--bf-text)",
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
