use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Profile {
    pub id: String,
    pub name: String,
    pub color: String,
    #[serde(default)]
    pub description: Option<String>,
    #[serde(default = "default_true")]
    pub enabled: bool,
    /// When true, this profile is paused when Holiday Mode is active.
    #[serde(default)]
    pub pause_in_holiday_mode: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ScheduleMode {
    /// Active inside start..end windows; launches at boot if inside window and can auto-close at end.
    TimeWindow,
    /// Launches every time Windows/BootFlow starts (optionally restricted to selected weekdays).
    AlwaysOnStartup,
    /// Launches only when the clock crosses the exact start time (never retroactively on late boot).
    ExactTime,
    /// Never launches automatically; only started/closed manually or via Profile batch actions.
    ManualOnly,
}

impl Default for ScheduleMode {
    fn default() -> Self {
        Self::TimeWindow
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum WindowPlacementMode {
    None,
    Maximized,
    Minimized,
    LeftHalf,
    RightHalf,
    TopHalf,
    BottomHalf,
    TopLeft,
    TopRight,
    BottomLeft,
    BottomRight,
    Center,
    Custom,
}

impl Default for WindowPlacementMode {
    fn default() -> Self {
        Self::None
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct WindowPlacement {
    #[serde(default)]
    pub mode: WindowPlacementMode,
    #[serde(default)]
    pub monitor_index: Option<u32>,
    #[serde(default)]
    pub x: Option<i32>,
    #[serde(default)]
    pub y: Option<i32>,
    #[serde(default)]
    pub width: Option<i32>,
    #[serde(default)]
    pub height: Option<i32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum AppTarget {
    #[serde(rename_all = "camelCase")]
    Desktop {
        path: String,
        #[serde(default)]
        args: Option<String>,
        #[serde(default)]
        working_dir: Option<String>,
        #[serde(default)]
        process_name: Option<String>,
    },
    #[serde(rename_all = "camelCase")]
    StoreApp {
        app_user_model_id: String,
        display_name: String,
        #[serde(default)]
        process_name: Option<String>,
    },
    #[serde(rename_all = "camelCase")]
    WebUrl {
        url: String,
        #[serde(default)]
        browser_path: Option<String>,
        #[serde(default)]
        browser_profile: Option<String>,
        #[serde(default)]
        app_mode: bool,
        #[serde(default)]
        process_name: Option<String>,
    },
    #[serde(rename_all = "camelCase")]
    PowerToysWorkspace {
        workspace_id: String,
        workspace_name: String,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScheduleWindow {
    pub id: String,
    /// ISO weekday numbers: 1 = Monday .. 7 = Sunday
    pub days: Vec<u8>,
    /// "HH:MM" in 24-hour format
    pub start_time: String,
    /// Optional "HH:MM" in 24-hour format. Defines end of active window / close time.
    #[serde(default)]
    pub end_time: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppRule {
    pub id: String,
    pub name: String,
    #[serde(default = "default_true")]
    pub enabled: bool,
    #[serde(default)]
    pub profile_id: Option<String>,
    pub target: AppTarget,
    #[serde(default)]
    pub schedule_mode: ScheduleMode,
    #[serde(default)]
    pub schedules: Vec<ScheduleWindow>,
    /// Lower number launches earlier when multiple apps start together.
    #[serde(default = "default_launch_order")]
    pub launch_order: i32,
    #[serde(default = "default_true")]
    pub launch_on_boot_if_in_window: bool,
    #[serde(default)]
    pub launch_delay_secs: u32,
    /// Countdown notification before launching (0 = launch immediately without warning).
    #[serde(default = "default_launch_warn_secs")]
    pub warn_before_launch_secs: u32,
    #[serde(default)]
    pub window_placement: Option<WindowPlacement>,
    #[serde(default)]
    pub auto_close: bool,
    #[serde(default = "default_true")]
    pub close_graceful_first: bool,
    #[serde(default)]
    pub force_close_after_secs: Option<u32>,
    #[serde(default = "default_warn_mins")]
    pub warn_before_close_mins: u32,
    #[serde(default = "default_true")]
    pub only_launch_once_per_window: bool,
    #[serde(default)]
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    #[serde(default)]
    pub start_with_windows: bool,
    #[serde(default = "default_true")]
    pub start_minimized_to_tray: bool,
    #[serde(default = "default_true")]
    pub close_to_tray: bool,
    /// Pauses only profiles marked with `pause_in_holiday_mode = true` (e.g. Trabalho).
    #[serde(default)]
    pub holiday_mode: bool,
    #[serde(default)]
    pub holiday_until: Option<String>,
    /// Pauses ALL profiles and ALL automatic rules.
    #[serde(default)]
    pub pause_all_mode: bool,
    #[serde(default)]
    pub pause_all_until: Option<String>,
    #[serde(default = "default_check_interval")]
    pub check_interval_secs: u64,
    /// Minimum sequential spacing (seconds) between opening consecutive apps in the launch queue.
    #[serde(default = "default_launch_gap_secs")]
    pub launch_gap_secs: u32,
    /// Default pre-launch notification countdown (seconds) for new rules.
    #[serde(default = "default_launch_warn_secs")]
    pub default_launch_warn_secs: u32,
    #[serde(default = "default_snooze_mins")]
    pub default_snooze_mins: u32,
    #[serde(default = "default_theme")]
    pub theme: String,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            start_with_windows: false,
            start_minimized_to_tray: true,
            close_to_tray: true,
            holiday_mode: false,
            holiday_until: None,
            pause_all_mode: false,
            pause_all_until: None,
            check_interval_secs: default_check_interval(),
            launch_gap_secs: default_launch_gap_secs(),
            default_launch_warn_secs: default_launch_warn_secs(),
            default_snooze_mins: default_snooze_mins(),
            theme: default_theme(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppConfig {
    #[serde(default = "default_version")]
    pub version: u32,
    #[serde(default)]
    pub profiles: Vec<Profile>,
    #[serde(default)]
    pub rules: Vec<AppRule>,
    #[serde(default)]
    pub settings: AppSettings,
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            version: 2,
            profiles: vec![
                Profile {
                    id: "profile-trabalho".to_string(),
                    name: "Trabalho".to_string(),
                    color: "#6366f1".to_string(),
                    description: Some("E-mail, reuniões e ferramentas do expediente".to_string()),
                    enabled: true,
                    pause_in_holiday_mode: true,
                },
                Profile {
                    id: "profile-pessoal".to_string(),
                    name: "Pessoal".to_string(),
                    color: "#10b981".to_string(),
                    description: Some("Apps de uso pessoal, música e mensagens".to_string()),
                    enabled: true,
                    pause_in_holiday_mode: false,
                },
                Profile {
                    id: "profile-estudos".to_string(),
                    name: "Estudos".to_string(),
                    color: "#f59e0b".to_string(),
                    description: Some("Leitura, anotações e cursos".to_string()),
                    enabled: true,
                    pause_in_holiday_mode: false,
                },
            ],
            rules: vec![],
            settings: AppSettings::default(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActivityLogEntry {
    pub id: String,
    pub timestamp: String,
    pub rule_id: Option<String>,
    pub rule_name: String,
    pub action: String,
    pub details: String,
    pub success: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PendingCloseWarning {
    pub rule_id: String,
    pub rule_name: String,
    pub profile_name: Option<String>,
    pub scheduled_close_at: String,
    pub remaining_secs: i64,
    pub snoozed_count: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PendingLaunchNotification {
    pub rule_id: String,
    pub rule_name: String,
    pub profile_name: Option<String>,
    pub reason: String,
    pub remaining_secs: i64,
    pub queue_position: usize,
    pub queue_total: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RuleRuntimeStatus {
    pub rule_id: String,
    pub is_running: bool,
    pub in_active_window: bool,
    pub active_window_label: Option<String>,
    pub next_event_label: Option<String>,
    pub snoozed_until: Option<String>,
    pub dismissed_today: bool,
    pub paused_by_holiday: bool,
    pub queued_for_launch: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StartupEntry {
    pub id: String,
    pub name: String,
    pub command: String,
    pub executable_path: String,
    pub args: Option<String>,
    pub source: String,
    pub source_label: String,
    pub enabled: bool,
    pub can_toggle: bool,
    pub already_imported: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstalledStartApp {
    pub name: String,
    pub app_id: String,
    pub is_store_app: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BrowserProfile {
    pub directory: String,
    pub display_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BrowserInfo {
    pub name: String,
    pub executable_path: String,
    pub supports_profiles: bool,
    pub profiles: Vec<BrowserProfile>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MonitorInfo {
    pub index: u32,
    pub name: String,
    pub width: i32,
    pub height: i32,
    pub work_left: i32,
    pub work_top: i32,
    pub work_width: i32,
    pub work_height: i32,
    pub is_primary: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PowerToysWorkspaceItem {
    pub id: String,
    pub name: String,
    pub app_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PowerToysInfo {
    pub installed: bool,
    pub launcher_path: Option<String>,
    pub editor_path: Option<String>,
    pub workspaces: Vec<PowerToysWorkspaceItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSnapshot {
    pub config: AppConfig,
    pub statuses: Vec<RuleRuntimeStatus>,
    pub pending_warnings: Vec<PendingCloseWarning>,
    pub pending_launches: Vec<PendingLaunchNotification>,
    pub logs: Vec<ActivityLogEntry>,
    pub now_iso: String,
}

fn default_true() -> bool {
    true
}

fn default_warn_mins() -> u32 {
    5
}

fn default_launch_warn_secs() -> u32 {
    10
}

fn default_launch_gap_secs() -> u32 {
    5
}

fn default_launch_order() -> i32 {
    10
}

fn default_check_interval() -> u64 {
    15
}

fn default_snooze_mins() -> u32 {
    15
}

fn default_theme() -> String {
    "dark".to_string()
}

fn default_version() -> u32 {
    2
}
