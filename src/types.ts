export interface Profile {
  id: string;
  name: string;
  color: string;
  description?: string | null;
  enabled: boolean;
  pauseInHolidayMode: boolean;
  isIsolationMode: boolean;
  allowedProcesses: string[];
}

export type ScheduleMode =
  | "timeWindow"
  | "alwaysOnStartup"
  | "exactTime"
  | "manualOnly";

export type WindowPlacementMode =
  | "none"
  | "maximized"
  | "minimized"
  | "leftHalf"
  | "rightHalf"
  | "topHalf"
  | "bottomHalf"
  | "topLeft"
  | "topRight"
  | "bottomLeft"
  | "bottomRight"
  | "center"
  | "custom";

export interface WindowPlacement {
  mode: WindowPlacementMode;
  monitorIndex?: number | null;
  x?: number | null;
  y?: number | null;
  width?: number | null;
  height?: number | null;
}

export type AppTarget =
  | {
      kind: "desktop";
      path: string;
      args?: string | null;
      workingDir?: string | null;
      processName?: string | null;
    }
  | {
      kind: "storeApp";
      appUserModelId: string;
      displayName: string;
      processName?: string | null;
    }
  | {
      kind: "webUrl";
      url: string;
      browserPath?: string | null;
      browserProfile?: string | null;
      appMode: boolean;
      processName?: string | null;
    }
  | {
      kind: "powerToysWorkspace";
      workspaceId: string;
      workspaceName: string;
    };

export interface ScheduleWindow {
  id: string;
  /** ISO weekday: 1 = Seg .. 7 = Dom */
  days: number[];
  startTime: string;
  endTime?: string | null;
}

export interface AppRule {
  id: string;
  name: string;
  enabled: boolean;
  profileId?: string | null;
  target: AppTarget;
  scheduleMode: ScheduleMode;
  schedules: ScheduleWindow[];
  launchOrder: number;
  launchOnBootIfInWindow: boolean;
  launchDelaySecs: number;
  notifyOnLaunch: boolean;
  warnBeforeLaunchSecs: number;
  windowPlacement?: WindowPlacement | null;
  autoClose: boolean;
  notifyOnClose: boolean;
  closeGracefulFirst: boolean;
  forceCloseAfterSecs?: number | null;
  warnBeforeCloseMins: number;
  onlyLaunchOncePerWindow: boolean;
  notes?: string | null;
}

export interface DefaultRuleTemplate {
  profileId?: string | null;
  scheduleMode: ScheduleMode;
  days: number[];
  startTime: string;
  endTime?: string | null;
  launchOnBootIfInWindow: boolean;
  onlyLaunchOncePerWindow: boolean;
  launchDelaySecs: number;
  notifyOnLaunch: boolean;
  warnBeforeLaunchSecs: number;
  autoClose: boolean;
  notifyOnClose: boolean;
  warnBeforeCloseMins: number;
  closeGracefulFirst: boolean;
  forceCloseAfterSecs?: number | null;
  windowPlacementMode: WindowPlacementMode;
}

export interface CompanionApp {
  id: string;
  name: string;
  enabled: boolean;
  target: AppTarget;
  autoLaunch: boolean;
  launchDelaySecs: number;
  autoCloseOnExit: boolean;
  closeDelaySecs: number;
  closeGracefulFirst: boolean;
  forceCloseAfterSecs?: number | null;
}

export interface ProcessTriggerRule {
  id: string;
  name: string;
  enabled: boolean;
  profileId?: string | null;
  triggerProcessName: string;
  triggerExecutablePath?: string | null;
  companions: CompanionApp[];
  notes?: string | null;
}

export interface ProcessTriggerStatus {
  triggerId: string;
  triggerIsRunning: boolean;
  runningCompanions: number;
  pendingLabel?: string | null;
}

export interface RunningAppInfo {
  processName: string;
  windowTitle?: string | null;
  executablePath?: string | null;
  pidCount: number;
  hasVisibleWindow: boolean;
}

export interface IsolationResult {
  closedApps: string[];
  keptCount: number;
  queuedToLaunch: number;
}

export interface AppSettings {
  startWithWindows: boolean;
  startMinimizedToTray: boolean;
  closeToTray: boolean;
  holidayMode: boolean;
  holidayUntil?: string | null;
  pauseAllMode: boolean;
  pauseAllUntil?: string | null;
  checkIntervalSecs: number;
  launchGapSecs: number;
  defaultLaunchWarnSecs: number;
  defaultSnoozeMins: number;
  theme: "dark" | "light" | string;
  defaultRuleTemplate: DefaultRuleTemplate;
}

export interface AppConfig {
  version: number;
  profiles: Profile[];
  rules: AppRule[];
  processTriggers: ProcessTriggerRule[];
  settings: AppSettings;
}

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  ruleId?: string | null;
  ruleName: string;
  action: string;
  details: string;
  success: boolean;
}

export interface PendingCloseWarning {
  ruleId: string;
  ruleName: string;
  profileName?: string | null;
  scheduledCloseAt: string;
  remainingSecs: number;
  snoozedCount: number;
}

export interface PendingLaunchNotification {
  ruleId: string;
  ruleName: string;
  profileName?: string | null;
  reason: string;
  remainingSecs: number;
  queuePosition: number;
  queueTotal: number;
}

export interface RuleRuntimeStatus {
  ruleId: string;
  isRunning: boolean;
  inActiveWindow: boolean;
  activeWindowLabel?: string | null;
  nextEventLabel?: string | null;
  snoozedUntil?: string | null;
  dismissedToday: boolean;
  pausedByHoliday: boolean;
  queuedForLaunch: boolean;
}

export interface StartupEntry {
  id: string;
  name: string;
  command: string;
  executablePath: string;
  args?: string | null;
  source: string;
  sourceLabel: string;
  enabled: boolean;
  canToggle: boolean;
  requiresAdmin: boolean;
  alreadyImported: boolean;
}

export interface InstalledStartApp {
  name: string;
  appId: string;
  isStoreApp: boolean;
}

export interface BrowserProfile {
  directory: string;
  displayName: string;
}

export interface BrowserInfo {
  name: string;
  executablePath: string;
  supportsProfiles: boolean;
  profiles: BrowserProfile[];
}

export interface MonitorInfo {
  index: number;
  name: string;
  width: number;
  height: number;
  workLeft: number;
  workTop: number;
  workWidth: number;
  workHeight: number;
  isPrimary: boolean;
}

export interface PowerToysWorkspaceItem {
  id: string;
  name: string;
  appCount: number;
}

export interface PowerToysInfo {
  installed: boolean;
  launcherPath?: string | null;
  editorPath?: string | null;
  workspaces: PowerToysWorkspaceItem[];
}

export interface AppSnapshot {
  config: AppConfig;
  statuses: RuleRuntimeStatus[];
  processTriggerStatuses: ProcessTriggerStatus[];
  pendingWarnings: PendingCloseWarning[];
  pendingLaunches: PendingLaunchNotification[];
  logs: ActivityLogEntry[];
  isAdmin: boolean;
  nowIso: string;
}

export const DAYS_PT = [
  { id: 1, short: "Seg", label: "Segunda" },
  { id: 2, short: "Ter", label: "Terça" },
  { id: 3, short: "Qua", label: "Quarta" },
  { id: 4, short: "Qui", label: "Quinta" },
  { id: 5, short: "Sex", label: "Sexta" },
  { id: 6, short: "Sáb", label: "Sábado" },
  { id: 7, short: "Dom", label: "Domingo" },
] as const;

export const PLACEMENT_LABELS: Record<WindowPlacementMode, string> = {
  none: "Padrão do aplicativo",
  maximized: "Maximizado",
  minimized: "Minimizado",
  leftHalf: "Metade esquerda",
  rightHalf: "Metade direita",
  topHalf: "Metade superior",
  bottomHalf: "Metade inferior",
  topLeft: "Canto superior esquerdo",
  topRight: "Canto superior direito",
  bottomLeft: "Canto inferior esquerdo",
  bottomRight: "Canto inferior direito",
  center: "Centralizado (72% × 78%)",
  custom: "Coordenadas personalizadas",
};

export const SCHEDULE_MODE_LABELS: Record<ScheduleMode, string> = {
  timeWindow: "Janela de horário",
  alwaysOnStartup: "Sempre ao iniciar o Windows",
  exactTime: "Horário pontual",
  manualOnly: "Apenas manual",
};

export function formatDaysSummary(days: number[]): string {
  const sorted = [...new Set(days)].sort((a, b) => a - b);
  if (sorted.length === 0 || sorted.length === 7) return "Todos os dias";
  if (sorted.join(",") === "1,2,3,4,5") return "Seg – Sex";
  if (sorted.join(",") === "6,7") return "Fim de semana";
  return sorted
    .map((d) => DAYS_PT.find((x) => x.id === d)?.short ?? "")
    .filter(Boolean)
    .join(", ");
}

export function formatCountdown(secs: number): string {
  const clamped = Math.max(0, Math.floor(secs));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export interface TriggerSlotInfo {
  key: string;
  groupRank: number;
  minutes: number;
  label: string;
}

export function getRuleTriggerSlot(rule: AppRule): TriggerSlotInfo {
  if (rule.scheduleMode === "alwaysOnStartup") {
    return {
      key: "boot",
      groupRank: 0,
      minutes: 0,
      label: "Ao iniciar",
    };
  }
  if (rule.scheduleMode === "manualOnly") {
    return {
      key: "manual",
      groupRank: 2,
      minutes: 0,
      label: "Manual",
    };
  }
  let bestMins = 1440;
  let bestStr = "24:00";
  for (const w of rule.schedules) {
    const [hStr, mStr] = (w.startTime || "").trim().split(":");
    const h = Number(hStr);
    const m = Number(mStr);
    if (!Number.isNaN(h) && !Number.isNaN(m) && h >= 0 && h < 24 && m >= 0 && m < 60) {
      const total = h * 60 + m;
      if (total < bestMins) {
        bestMins = total;
        bestStr = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
      }
    }
  }
  return {
    key: `time:${bestStr}`,
    groupRank: 1,
    minutes: bestMins,
    label: bestMins < 1440 ? bestStr : "Sem horário",
  };
}
