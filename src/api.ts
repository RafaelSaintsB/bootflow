import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import type {
  AppRule,
  AppSettings,
  AppSnapshot,
  BrowserInfo,
  InstalledStartApp,
  IsolationResult,
  MonitorInfo,
  PowerToysInfo,
  ProcessTriggerRule,
  Profile,
  RunningAppInfo,
  StartupEntry,
} from "./types";

export const api = {
  getSnapshot: () => invoke<AppSnapshot>("get_snapshot"),
  refreshNow: () => invoke<AppSnapshot>("refresh_now"),

  saveRule: (rule: AppRule) => invoke<AppSnapshot>("save_rule", { rule }),
  deleteRule: (ruleId: string) => invoke<AppSnapshot>("delete_rule", { ruleId }),
  toggleRule: (ruleId: string, enabled: boolean) =>
    invoke<AppSnapshot>("toggle_rule", { ruleId, enabled }),
  reorderRule: (ruleId: string, newOrder: number) =>
    invoke<AppSnapshot>("reorder_rule", { ruleId, newOrder }),
  runRuleNow: (ruleId: string) => invoke<string>("run_rule_now", { ruleId }),
  closeRuleNow: (ruleId: string) => invoke<string>("close_rule_now", { ruleId }),

  launchQueuedNow: (ruleId: string) =>
    invoke<AppSnapshot>("launch_queued_now", { ruleId }),
  snoozeLaunch: (ruleId: string, minutes: number) =>
    invoke<AppSnapshot>("snooze_launch", { ruleId, minutes }),
  skipLaunchToday: (ruleId: string) =>
    invoke<AppSnapshot>("skip_launch_today", { ruleId }),

  saveProfile: (profile: Profile) => invoke<AppSnapshot>("save_profile", { profile }),
  deleteProfile: (profileId: string) => invoke<AppSnapshot>("delete_profile", { profileId }),
  toggleProfile: (profileId: string, enabled: boolean) =>
    invoke<AppSnapshot>("toggle_profile", { profileId, enabled }),
  runProfileNow: (profileId: string) => invoke<number>("run_profile_now", { profileId }),
  activateIsolationProfile: (profileId: string) =>
    invoke<IsolationResult>("activate_isolation_profile", { profileId }),
  closeProfileNow: (profileId: string) => invoke<number>("close_profile_now", { profileId }),

  saveProcessTrigger: (trigger: ProcessTriggerRule) =>
    invoke<AppSnapshot>("save_process_trigger", { trigger }),
  deleteProcessTrigger: (triggerId: string) =>
    invoke<AppSnapshot>("delete_process_trigger", { triggerId }),
  toggleProcessTrigger: (triggerId: string, enabled: boolean) =>
    invoke<AppSnapshot>("toggle_process_trigger", { triggerId, enabled }),
  runCompanionNow: (triggerId: string, companionId: string) =>
    invoke<string>("run_companion_now", { triggerId, companionId }),
  closeCompanionNow: (triggerId: string, companionId: string) =>
    invoke<string>("close_companion_now", { triggerId, companionId }),

  updateSettings: (settings: AppSettings) =>
    invoke<AppSnapshot>("update_settings", { settings }),
  toggleHolidayMode: (enabled: boolean, until?: string | null) =>
    invoke<AppSnapshot>("toggle_holiday_mode", { enabled, until: until ?? null }),
  togglePauseAllMode: (enabled: boolean, until?: string | null) =>
    invoke<AppSnapshot>("toggle_pause_all_mode", { enabled, until: until ?? null }),

  snoozeClose: (ruleId: string, minutes: number) =>
    invoke<AppSnapshot>("snooze_close", { ruleId, minutes }),
  dismissCloseToday: (ruleId: string) =>
    invoke<AppSnapshot>("dismiss_close_today", { ruleId }),
  triggerTestWarning: () => invoke<AppSnapshot>("trigger_test_warning"),
  triggerTestLaunchWarning: () => invoke<AppSnapshot>("trigger_test_launch_warning"),

  restartAsAdmin: () => invoke<void>("restart_as_admin"),
  scanStartup: () => invoke<StartupEntry[]>("scan_startup"),
  toggleStartupEntry: (entryId: string, enabled: boolean) =>
    invoke<StartupEntry[]>("toggle_startup_entry", { entryId, enabled }),

  listRunningUserApps: () => invoke<RunningAppInfo[]>("list_running_user_apps"),
  listStartApps: () => invoke<InstalledStartApp[]>("list_start_apps"),
  listBrowsers: () => invoke<BrowserInfo[]>("list_browsers"),
  listMonitors: () => invoke<MonitorInfo[]>("list_monitors"),
  getPowerToysInfo: () => invoke<PowerToysInfo>("get_powertoys_info"),
  openPowerToysEditor: () => invoke<void>("open_powertoys_editor"),

  clearLogs: () => invoke<AppSnapshot>("clear_logs"),
  exportConfigJson: () => invoke<string>("export_config_json"),
  importConfigJson: (json: string) => invoke<AppSnapshot>("import_config_json", { json }),

  pickExecutableFile: async (): Promise<string | null> => {
    const selected = await open({
      multiple: false,
      title: "Selecionar aplicativo ou atalho",
      filters: [
        {
          name: "Aplicativos e Atalhos",
          extensions: ["exe", "lnk", "bat", "cmd", "url"],
        },
        { name: "Todos os arquivos", extensions: ["*"] },
      ],
    });
    return typeof selected === "string" ? selected : null;
  },
};
