mod models;
mod scheduler;
mod storage;
mod windows_api;

use chrono::{DateTime, Duration, Local};
use models::{
    ActivityLogEntry, AppConfig, AppRule, AppSettings, AppSnapshot, BrowserInfo, InstalledStartApp,
    MonitorInfo, PendingCloseWarning, PendingLaunchNotification, PowerToysInfo, Profile,
    RuleRuntimeStatus, StartupEntry,
};
use scheduler::{
    check_pause_modes_expired, evaluate_tick, QueuedLaunch, RuleRuntimeMemory, SchedulerAction,
};
use std::collections::HashMap;
use std::sync::Arc;
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, State, WebviewUrl, WebviewWindowBuilder,
    WindowEvent,
};
use tokio::sync::Mutex;
use uuid::Uuid;

const TRAY_ID: &str = "bootflow-tray";
const ALERT_WINDOW_LABEL: &str = "close-alert";

pub struct InnerState {
    pub config: AppConfig,
    pub memory: HashMap<String, RuleRuntimeMemory>,
    pub launch_queue: Vec<QueuedLaunch>,
    pub last_launch_completed_at: Option<DateTime<Local>>,
    pub logs: Vec<ActivityLogEntry>,
    pub statuses: Vec<RuleRuntimeStatus>,
    pub pending_warnings: Vec<PendingCloseWarning>,
    pub pending_launches: Vec<PendingLaunchNotification>,
    pub test_warning: Option<PendingCloseWarning>,
    pub test_launch: Option<PendingLaunchNotification>,
}

pub struct SharedState(pub Arc<Mutex<InnerState>>);

fn make_log(
    rule_id: Option<String>,
    rule_name: impl Into<String>,
    action: impl Into<String>,
    details: impl Into<String>,
    success: bool,
) -> ActivityLogEntry {
    ActivityLogEntry {
        id: Uuid::new_v4().to_string(),
        timestamp: Local::now().to_rfc3339(),
        rule_id,
        rule_name: rule_name.into(),
        action: action.into(),
        details: details.into(),
        success,
    }
}

fn push_log(inner: &mut InnerState, entry: ActivityLogEntry) {
    inner.logs.insert(0, entry);
    if inner.logs.len() > 300 {
        inner.logs.truncate(300);
    }
    let _ = storage::save_logs(&inner.logs);
}

fn build_snapshot(inner: &InnerState) -> AppSnapshot {
    let mut warnings = inner.pending_warnings.clone();
    if let Some(ref tw) = inner.test_warning {
        if !warnings.iter().any(|w| w.rule_id == tw.rule_id) {
            warnings.push(tw.clone());
        }
    }
    let mut launches = inner.pending_launches.clone();
    if let Some(ref tl) = inner.test_launch {
        if !launches.iter().any(|l| l.rule_id == tl.rule_id) {
            launches.push(tl.clone());
        }
    }
    AppSnapshot {
        config: inner.config.clone(),
        statuses: inner.statuses.clone(),
        pending_warnings: warnings,
        pending_launches: launches,
        logs: inner.logs.clone(),
        now_iso: Local::now().to_rfc3339(),
    }
}

fn show_main_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
    }
}

fn sync_alert_window(app: &AppHandle, total_cards: usize) {
    if total_cards > 0 {
        let alert_height = (176 + (total_cards.min(3) - 1) * 124) as f64;
        let alert_width = 400.0;

        if let Some(win) = app.get_webview_window(ALERT_WINDOW_LABEL) {
            let _ = win.set_size(tauri::LogicalSize::new(alert_width, alert_height));
            position_bottom_right(app, &win, alert_width, alert_height);
            let _ = win.show();
        } else {
            let builder = WebviewWindowBuilder::new(
                app,
                ALERT_WINDOW_LABEL,
                WebviewUrl::App("index.html#close-alert".into()),
            )
            .title("Notificação BootFlow")
            .inner_size(alert_width, alert_height)
            .resizable(false)
            .decorations(false)
            .always_on_top(true)
            .skip_taskbar(true)
            .focused(false)
            .visible(false);

            if let Ok(win) = builder.build() {
                position_bottom_right(app, &win, alert_width, alert_height);
                let _ = win.show();
            }
        }
    } else if let Some(win) = app.get_webview_window(ALERT_WINDOW_LABEL) {
        let _ = win.hide();
    }
}

fn position_bottom_right(
    app: &AppHandle,
    win: &tauri::WebviewWindow,
    logical_w: f64,
    logical_h: f64,
) {
    if let Ok(Some(monitor)) = app.primary_monitor() {
        let scale = monitor.scale_factor();
        let size = monitor.size();
        let pos = monitor.position();
        let phys_w = (logical_w * scale) as i32;
        let phys_h = (logical_h * scale) as i32;
        let margin_x = (16.0 * scale) as i32;
        let margin_bottom = (64.0 * scale) as i32;
        let x = pos.x + (size.width as i32) - phys_w - margin_x;
        let y = pos.y + (size.height as i32) - phys_h - margin_bottom;
        let _ = win.set_position(PhysicalPosition::new(x.max(0), y.max(0)));
    }
}

fn rebuild_tray_menu(app: &AppHandle, config: &AppConfig) {
    let Some(tray) = app.tray_by_id(TRAY_ID) else {
        return;
    };

    let Ok(open_item) =
        MenuItem::with_id(app, "tray_open", "Abrir BootFlow", true, None::<&str>)
    else {
        return;
    };
    let holiday_label = if config.settings.holiday_mode {
        "Modo Feriado — Trabalho pausado"
    } else {
        "Modo Feriado (pausar Trabalho)"
    };
    let Ok(holiday_item) = CheckMenuItem::with_id(
        app,
        "tray_holiday",
        holiday_label,
        true,
        config.settings.holiday_mode,
        None::<&str>,
    ) else {
        return;
    };
    let pause_all_label = if config.settings.pause_all_mode {
        "Pausa Total — Tudo pausado"
    } else {
        "Pausar Tudo (todos os perfis)"
    };
    let Ok(pause_all_item) = CheckMenuItem::with_id(
        app,
        "tray_pause_all",
        pause_all_label,
        true,
        config.settings.pause_all_mode,
        None::<&str>,
    ) else {
        return;
    };

    let Ok(sep1) = PredefinedMenuItem::separator(app) else {
        return;
    };
    let Ok(sep2) = PredefinedMenuItem::separator(app) else {
        return;
    };
    let Ok(quit_item) =
        MenuItem::with_id(app, "tray_quit", "Sair completamente", true, None::<&str>)
    else {
        return;
    };

    let mut profile_items: Vec<MenuItem<tauri::Wry>> = Vec::new();
    for p in &config.profiles {
        if let Ok(item) = MenuItem::with_id(
            app,
            format!("tray_profile_run::{}", p.id),
            format!("Iniciar perfil: {}", p.name),
            true,
            None::<&str>,
        ) {
            profile_items.push(item);
        }
    }

    let menu_res = if !profile_items.is_empty() {
        let refs: Vec<&dyn tauri::menu::IsMenuItem<tauri::Wry>> = profile_items
            .iter()
            .map(|i| i as &dyn tauri::menu::IsMenuItem<tauri::Wry>)
            .collect();
        if let Ok(sub) = Submenu::with_items(app, "Executar Perfil Agora", true, &refs) {
            Menu::with_items(
                app,
                &[
                    &open_item,
                    &sep1,
                    &holiday_item,
                    &pause_all_item,
                    &sub,
                    &sep2,
                    &quit_item,
                ],
            )
        } else {
            Menu::with_items(
                app,
                &[&open_item, &sep1, &holiday_item, &pause_all_item, &sep2, &quit_item],
            )
        }
    } else {
        Menu::with_items(
            app,
            &[&open_item, &sep1, &holiday_item, &pause_all_item, &sep2, &quit_item],
        )
    };

    if let Ok(menu) = menu_res {
        let _ = tray.set_menu(Some(menu));
    }

    let tooltip = if config.settings.pause_all_mode {
        "BootFlow — Pausa Total (Tudo pausado)"
    } else if config.settings.holiday_mode {
        "BootFlow — Modo Feriado (Trabalho pausado)"
    } else {
        "BootFlow — Ativo"
    };
    let _ = tray.set_tooltip(Some(tooltip));
}

async fn emit_update(app: &AppHandle, shared: &Arc<Mutex<InnerState>>) {
    let snap = {
        let inner = shared.lock().await;
        build_snapshot(&inner)
    };
    let total_alerts = snap.pending_warnings.len() + snap.pending_launches.len();
    sync_alert_window(app, total_alerts);
    let _ = app.emit("planner-state-updated", &snap);
}

async fn execute_rule_launch(
    shared: &Arc<Mutex<InnerState>>,
    rule: AppRule,
    action_type: &str,
    reason: &str,
) -> Result<String, String> {
    let rule_clone = rule.clone();
    let res = tokio::task::spawn_blocking(move || windows_api::launch_rule(&rule_clone))
        .await
        .unwrap_or_else(|e| Err(format!("Falha interna: {e}")));

    if res.is_ok() {
        let rule_for_pos = rule.clone();
        tauri::async_runtime::spawn(async move {
            windows_api::apply_window_placement_after_launch(rule_for_pos).await;
        });
    }

    let mut inner = shared.lock().await;
    inner.last_launch_completed_at = Some(Local::now());
    match &res {
        Ok(msg) => push_log(
            &mut inner,
            make_log(
                Some(rule.id),
                rule.name,
                action_type,
                format!("{reason} — {msg}"),
                true,
            ),
        ),
        Err(err) => push_log(
            &mut inner,
            make_log(
                Some(rule.id),
                rule.name,
                action_type,
                format!("{reason} — Erro: {err}"),
                false,
            ),
        ),
    }
    res
}

async fn run_scheduler_cycle(
    app: &AppHandle,
    shared: &Arc<Mutex<InnerState>>,
    is_initial_boot_tick: bool,
    elapsed_secs: i64,
) {
    let rules_clone = {
        let inner = shared.lock().await;
        inner.config.rules.clone()
    };

    let running_map =
        tokio::task::spawn_blocking(move || windows_api::check_running_rules(&rules_clone))
            .await
            .unwrap_or_default();

    let (actions, tray_config_update) = {
        let mut inner = shared.lock().await;
        let now = Local::now();
        let (holiday_resumed, pause_all_resumed) =
            check_pause_modes_expired(&mut inner.config, now);
        if holiday_resumed || pause_all_resumed {
            let _ = storage::save_config(&inner.config);
            if holiday_resumed {
                push_log(
                    &mut inner,
                    make_log(
                        None,
                        "Sistema",
                        "holiday_resumed",
                        "Modo Feriado encerrado automaticamente pela data programada",
                        true,
                    ),
                );
            }
            if pause_all_resumed {
                push_log(
                    &mut inner,
                    make_log(
                        None,
                        "Sistema",
                        "pause_all_resumed",
                        "Pausa Total encerrada automaticamente pela data programada",
                        true,
                    ),
                );
            }
        }

        // Countdown simulated test popups if active
        if let Some(ref mut tw) = inner.test_warning {
            tw.remaining_secs -= elapsed_secs;
            if tw.remaining_secs <= 0 {
                inner.test_warning = None;
            }
        }
        if let Some(ref mut tl) = inner.test_launch {
            tl.remaining_secs -= elapsed_secs;
            if tl.remaining_secs <= 0 {
                inner.test_launch = None;
            }
        }

        let last_launch = inner.last_launch_completed_at;
        let InnerState {
            ref config,
            ref mut memory,
            ref mut launch_queue,
            ..
        } = *inner;

        let (acts, statuses, warnings, launches) = evaluate_tick(
            config,
            memory,
            launch_queue,
            last_launch,
            &running_map,
            now,
            is_initial_boot_tick,
        );
        inner.statuses = statuses;
        inner.pending_warnings = warnings;
        inner.pending_launches = launches;

        let cfg_for_tray = if holiday_resumed || pause_all_resumed {
            Some(inner.config.clone())
        } else {
            None
        };
        (acts, cfg_for_tray)
    };

    if let Some(cfg) = tray_config_update {
        rebuild_tray_menu(app, &cfg);
    }

    for action in actions {
        match action {
            SchedulerAction::Launch { rule_id, reason } => {
                let rule_opt = {
                    let inner = shared.lock().await;
                    inner.config.rules.iter().find(|r| r.id == rule_id).cloned()
                };
                if let Some(rule) = rule_opt {
                    let _ = execute_rule_launch(shared, rule, "auto_launch", &reason).await;
                }
            }
            SchedulerAction::Close { rule_id, reason } => {
                let rule_opt = {
                    let inner = shared.lock().await;
                    inner.config.rules.iter().find(|r| r.id == rule_id).cloned()
                };
                if let Some(rule) = rule_opt {
                    let res = windows_api::close_rule(&rule).await;
                    let mut inner = shared.lock().await;
                    match res {
                        Ok(msg) => push_log(
                            &mut inner,
                            make_log(
                                Some(rule.id),
                                rule.name,
                                "auto_close",
                                format!("{reason} — {msg}"),
                                true,
                            ),
                        ),
                        Err(err) => push_log(
                            &mut inner,
                            make_log(
                                Some(rule.id),
                                rule.name,
                                "auto_close",
                                format!("{reason} — Erro: {err}"),
                                false,
                            ),
                        ),
                    }
                }
            }
        }
    }

    emit_update(app, shared).await;
}

// =============================================================================
// Tauri Commands
// =============================================================================

#[tauri::command]
async fn get_snapshot(state: State<'_, SharedState>) -> Result<AppSnapshot, String> {
    let inner = state.0.lock().await;
    Ok(build_snapshot(&inner))
}

#[tauri::command]
async fn refresh_now(app: AppHandle, state: State<'_, SharedState>) -> Result<AppSnapshot, String> {
    run_scheduler_cycle(&app, &state.0, false, 0).await;
    let inner = state.0.lock().await;
    Ok(build_snapshot(&inner))
}

#[tauri::command]
async fn save_rule(
    app: AppHandle,
    state: State<'_, SharedState>,
    mut rule: AppRule,
) -> Result<AppSnapshot, String> {
    if rule.id.trim().is_empty() {
        rule.id = Uuid::new_v4().to_string();
    }
    for win in &mut rule.schedules {
        if win.id.trim().is_empty() {
            win.id = Uuid::new_v4().to_string();
        }
    }

    {
        let mut inner = state.0.lock().await;
        if let Some(pos) = inner.config.rules.iter().position(|r| r.id == rule.id) {
            inner.config.rules[pos] = rule.clone();
        } else {
            inner.config.rules.push(rule.clone());
        }
        inner.memory.remove(&rule.id);
        inner.launch_queue.retain(|q| q.rule_id != rule.id);
        storage::save_config(&inner.config)?;
    }

    run_scheduler_cycle(&app, &state.0, false, 0).await;
    let inner = state.0.lock().await;
    Ok(build_snapshot(&inner))
}

#[tauri::command]
async fn delete_rule(
    app: AppHandle,
    state: State<'_, SharedState>,
    rule_id: String,
) -> Result<AppSnapshot, String> {
    {
        let mut inner = state.0.lock().await;
        inner.config.rules.retain(|r| r.id != rule_id);
        inner.memory.remove(&rule_id);
        inner.launch_queue.retain(|q| q.rule_id != rule_id);
        inner.pending_warnings.retain(|w| w.rule_id != rule_id);
        inner.pending_launches.retain(|l| l.rule_id != rule_id);
        storage::save_config(&inner.config)?;
    }
    run_scheduler_cycle(&app, &state.0, false, 0).await;
    let inner = state.0.lock().await;
    Ok(build_snapshot(&inner))
}

#[tauri::command]
async fn toggle_rule(
    app: AppHandle,
    state: State<'_, SharedState>,
    rule_id: String,
    enabled: bool,
) -> Result<AppSnapshot, String> {
    {
        let mut inner = state.0.lock().await;
        if let Some(r) = inner.config.rules.iter_mut().find(|r| r.id == rule_id) {
            r.enabled = enabled;
        }
        if !enabled {
            inner.launch_queue.retain(|q| q.rule_id != rule_id);
        }
        storage::save_config(&inner.config)?;
    }
    run_scheduler_cycle(&app, &state.0, false, 0).await;
    let inner = state.0.lock().await;
    Ok(build_snapshot(&inner))
}

#[tauri::command]
async fn reorder_rule(
    app: AppHandle,
    state: State<'_, SharedState>,
    rule_id: String,
    new_order: i32,
) -> Result<AppSnapshot, String> {
    {
        let mut inner = state.0.lock().await;
        if let Some(r) = inner.config.rules.iter_mut().find(|r| r.id == rule_id) {
            r.launch_order = new_order;
        }
        storage::save_config(&inner.config)?;
    }
    run_scheduler_cycle(&app, &state.0, false, 0).await;
    let inner = state.0.lock().await;
    Ok(build_snapshot(&inner))
}

#[tauri::command]
async fn run_rule_now(
    app: AppHandle,
    state: State<'_, SharedState>,
    rule_id: String,
) -> Result<String, String> {
    let rule = {
        let inner = state.0.lock().await;
        inner
            .config
            .rules
            .iter()
            .find(|r| r.id == rule_id)
            .cloned()
            .ok_or_else(|| "Regra não encontrada".to_string())?
    };

    let res = execute_rule_launch(&state.0, rule, "manual_launch", "Execução manual").await;
    run_scheduler_cycle(&app, &state.0, false, 0).await;
    res
}

#[tauri::command]
async fn close_rule_now(
    app: AppHandle,
    state: State<'_, SharedState>,
    rule_id: String,
) -> Result<String, String> {
    if rule_id == "__test_warning__" {
        let mut inner = state.0.lock().await;
        inner.test_warning = None;
        drop(inner);
        emit_update(&app, &state.0).await;
        return Ok("Aviso de teste encerrado".to_string());
    }

    let rule = {
        let inner = state.0.lock().await;
        inner
            .config
            .rules
            .iter()
            .find(|r| r.id == rule_id)
            .cloned()
            .ok_or_else(|| "Regra não encontrada".to_string())?
    };

    let res = windows_api::close_rule(&rule).await;
    {
        let mut inner = state.0.lock().await;
        if let Some(mem) = inner.memory.get_mut(&rule.id) {
            mem.pending_warning = None;
            mem.snoozed_until = None;
            if let Some(ref k) = mem.last_active_window_key {
                mem.closed_for_window = Some(k.clone());
            }
        }
        match &res {
            Ok(msg) => push_log(
                &mut inner,
                make_log(Some(rule.id), rule.name, "manual_close", msg, true),
            ),
            Err(err) => push_log(
                &mut inner,
                make_log(Some(rule.id), rule.name, "manual_close", err, false),
            ),
        }
    }

    run_scheduler_cycle(&app, &state.0, false, 0).await;
    res
}

#[tauri::command]
async fn launch_queued_now(
    app: AppHandle,
    state: State<'_, SharedState>,
    rule_id: String,
) -> Result<AppSnapshot, String> {
    if rule_id == "__test_launch__" {
        let mut inner = state.0.lock().await;
        inner.test_launch = None;
        push_log(
            &mut inner,
            make_log(
                None,
                "Aviso de Teste (Abertura)",
                "manual_launch",
                "Abertura antecipada confirmada (simulação)",
                true,
            ),
        );
        drop(inner);
        emit_update(&app, &state.0).await;
        let inner = state.0.lock().await;
        return Ok(build_snapshot(&inner));
    }

    let (rule_opt, reason) = {
        let mut inner = state.0.lock().await;
        let mut reason = "Abertura antecipada da fila".to_string();
        if let Some(pos) = inner.launch_queue.iter().position(|q| q.rule_id == rule_id) {
            let item = inner.launch_queue.remove(pos);
            reason = item.reason;
            let mem = inner.memory.entry(item.rule_id.clone()).or_default();
            mem.launched_for_window = Some(item.window_key);
        }
        inner.pending_launches.retain(|l| l.rule_id != rule_id);
        let r = inner.config.rules.iter().find(|r| r.id == rule_id).cloned();
        (r, reason)
    };

    if let Some(rule) = rule_opt {
        let _ = execute_rule_launch(&state.0, rule, "auto_launch", &reason).await;
    }

    run_scheduler_cycle(&app, &state.0, false, 0).await;
    let inner = state.0.lock().await;
    Ok(build_snapshot(&inner))
}

#[tauri::command]
async fn snooze_launch(
    app: AppHandle,
    state: State<'_, SharedState>,
    rule_id: String,
    minutes: u32,
) -> Result<AppSnapshot, String> {
    {
        let mut inner = state.0.lock().await;
        if rule_id == "__test_launch__" {
            inner.test_launch = None;
            push_log(
                &mut inner,
                make_log(
                    None,
                    "Aviso de Teste (Abertura)",
                    "snooze_launch",
                    format!("Abertura adiada em +{minutes} min (simulação)"),
                    true,
                ),
            );
        } else {
            let rule_name = inner
                .config
                .rules
                .iter()
                .find(|r| r.id == rule_id)
                .map(|r| r.name.clone())
                .unwrap_or_else(|| "Aplicativo".to_string());
            inner.launch_queue.retain(|q| q.rule_id != rule_id);
            inner.pending_launches.retain(|l| l.rule_id != rule_id);
            let until = Local::now() + Duration::minutes(minutes as i64);
            let mem = inner.memory.entry(rule_id.clone()).or_default();
            mem.launch_snoozed_until = Some(until);
            push_log(
                &mut inner,
                make_log(
                    Some(rule_id),
                    rule_name,
                    "snooze_launch",
                    format!(
                        "Abertura adiada em +{minutes} min (novo horário: {})",
                        until.format("%H:%M")
                    ),
                    true,
                ),
            );
        }
    }

    run_scheduler_cycle(&app, &state.0, false, 0).await;
    let inner = state.0.lock().await;
    Ok(build_snapshot(&inner))
}

#[tauri::command]
async fn skip_launch_today(
    app: AppHandle,
    state: State<'_, SharedState>,
    rule_id: String,
) -> Result<AppSnapshot, String> {
    {
        let mut inner = state.0.lock().await;
        if rule_id == "__test_launch__" {
            inner.test_launch = None;
        } else {
            let rule_name = inner
                .config
                .rules
                .iter()
                .find(|r| r.id == rule_id)
                .map(|r| r.name.clone())
                .unwrap_or_else(|| "Aplicativo".to_string());
            let removed = inner
                .launch_queue
                .iter()
                .position(|q| q.rule_id == rule_id)
                .map(|pos| inner.launch_queue.remove(pos));
            inner.pending_launches.retain(|l| l.rule_id != rule_id);
            let mem = inner.memory.entry(rule_id.clone()).or_default();
            if let Some(item) = removed {
                mem.skipped_launch_for_window = Some(item.window_key);
            } else if let Some(ref k) = mem.last_active_window_key {
                mem.skipped_launch_for_window = Some(k.clone());
            }
            mem.launch_snoozed_until = None;
            push_log(
                &mut inner,
                make_log(
                    Some(rule_id),
                    rule_name,
                    "skip_launch",
                    "Abertura pulada pelo usuário neste turno",
                    true,
                ),
            );
        }
    }

    run_scheduler_cycle(&app, &state.0, false, 0).await;
    let inner = state.0.lock().await;
    Ok(build_snapshot(&inner))
}

#[tauri::command]
async fn save_profile(
    app: AppHandle,
    state: State<'_, SharedState>,
    mut profile: Profile,
) -> Result<AppSnapshot, String> {
    if profile.id.trim().is_empty() {
        profile.id = format!("profile-{}", Uuid::new_v4());
    }
    let cfg_clone = {
        let mut inner = state.0.lock().await;
        if let Some(pos) = inner.config.profiles.iter().position(|p| p.id == profile.id) {
            inner.config.profiles[pos] = profile;
        } else {
            inner.config.profiles.push(profile);
        }
        storage::save_config(&inner.config)?;
        inner.config.clone()
    };
    rebuild_tray_menu(&app, &cfg_clone);
    run_scheduler_cycle(&app, &state.0, false, 0).await;
    let inner = state.0.lock().await;
    Ok(build_snapshot(&inner))
}

#[tauri::command]
async fn delete_profile(
    app: AppHandle,
    state: State<'_, SharedState>,
    profile_id: String,
) -> Result<AppSnapshot, String> {
    let cfg_clone = {
        let mut inner = state.0.lock().await;
        inner.config.profiles.retain(|p| p.id != profile_id);
        for rule in &mut inner.config.rules {
            if rule.profile_id.as_deref() == Some(profile_id.as_str()) {
                rule.profile_id = None;
            }
        }
        storage::save_config(&inner.config)?;
        inner.config.clone()
    };
    rebuild_tray_menu(&app, &cfg_clone);
    run_scheduler_cycle(&app, &state.0, false, 0).await;
    let inner = state.0.lock().await;
    Ok(build_snapshot(&inner))
}

#[tauri::command]
async fn toggle_profile(
    app: AppHandle,
    state: State<'_, SharedState>,
    profile_id: String,
    enabled: bool,
) -> Result<AppSnapshot, String> {
    let cfg_clone = {
        let mut inner = state.0.lock().await;
        if let Some(p) = inner.config.profiles.iter_mut().find(|p| p.id == profile_id) {
            p.enabled = enabled;
        }
        storage::save_config(&inner.config)?;
        inner.config.clone()
    };
    rebuild_tray_menu(&app, &cfg_clone);
    run_scheduler_cycle(&app, &state.0, false, 0).await;
    let inner = state.0.lock().await;
    Ok(build_snapshot(&inner))
}

async fn run_profile_internal(
    app: &AppHandle,
    shared: &Arc<Mutex<InnerState>>,
    profile_id: &str,
) -> Result<usize, String> {
    let (profile_name, mut rules, gap_secs) = {
        let inner = shared.lock().await;
        let pname = inner
            .config
            .profiles
            .iter()
            .find(|p| p.id == profile_id)
            .map(|p| p.name.clone())
            .ok_or_else(|| "Perfil não encontrado".to_string())?;
        let rules: Vec<AppRule> = inner
            .config
            .rules
            .iter()
            .filter(|r| r.profile_id.as_deref() == Some(profile_id))
            .cloned()
            .collect();
        (pname, rules, inner.config.settings.launch_gap_secs)
    };

    // Respect launch_order sequentially!
    rules.sort_by(|a, b| {
        a.launch_order
            .cmp(&b.launch_order)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });

    let total = rules.len();
    let app_clone = app.clone();
    let shared_clone = shared.clone();

    // Enqueue all profile rules sequentially so they open cleanly one-by-one without freezing PC
    {
        let mut inner = shared_clone.lock().await;
        for rule in rules {
            if !inner.launch_queue.iter().any(|q| q.rule_id == rule.id) {
                inner.launch_queue.push(QueuedLaunch {
                    rule_id: rule.id.clone(),
                    rule_name: rule.name.clone(),
                    profile_name: Some(profile_name.clone()),
                    reason: format!("Execução do perfil '{profile_name}'"),
                    window_key: format!("manual-profile|{}", Local::now().format("%Y-%m-%d")),
                    launch_order: rule.launch_order,
                    extra_delay_secs: 0,
                    warn_secs: rule.warn_before_launch_secs.min(gap_secs.max(3)),
                    execute_at: None,
                });
            }
        }
    }

    run_scheduler_cycle(&app_clone, &shared_clone, false, 0).await;
    Ok(total)
}

#[tauri::command]
async fn run_profile_now(
    app: AppHandle,
    state: State<'_, SharedState>,
    profile_id: String,
) -> Result<usize, String> {
    run_profile_internal(&app, &state.0, &profile_id).await
}

#[tauri::command]
async fn close_profile_now(
    app: AppHandle,
    state: State<'_, SharedState>,
    profile_id: String,
) -> Result<usize, String> {
    let (profile_name, rules) = {
        let inner = state.0.lock().await;
        let pname = inner
            .config
            .profiles
            .iter()
            .find(|p| p.id == profile_id)
            .map(|p| p.name.clone())
            .ok_or_else(|| "Perfil não encontrado".to_string())?;
        let rules: Vec<AppRule> = inner
            .config
            .rules
            .iter()
            .filter(|r| r.profile_id.as_deref() == Some(profile_id.as_str()))
            .cloned()
            .collect();
        (pname, rules)
    };

    let mut closed = 0;
    for rule in rules {
        let res = windows_api::close_rule(&rule).await;
        let mut inner = state.0.lock().await;
        match res {
            Ok(msg) => {
                closed += 1;
                push_log(
                    &mut inner,
                    make_log(
                        Some(rule.id),
                        rule.name,
                        "profile_close",
                        format!("Perfil '{}' — {}", profile_name, msg),
                        true,
                    ),
                );
            }
            Err(err) => {
                push_log(
                    &mut inner,
                    make_log(
                        Some(rule.id),
                        rule.name,
                        "profile_close",
                        format!("Perfil '{}' — Erro: {}", profile_name, err),
                        false,
                    ),
                );
            }
        }
    }

    run_scheduler_cycle(&app, &state.0, false, 0).await;
    Ok(closed)
}

#[tauri::command]
async fn update_settings(
    app: AppHandle,
    state: State<'_, SharedState>,
    settings: AppSettings,
) -> Result<AppSnapshot, String> {
    windows_api::set_self_autostart(
        settings.start_with_windows,
        settings.start_minimized_to_tray,
    )?;

    let cfg_clone = {
        let mut inner = state.0.lock().await;
        inner.config.settings = settings;
        storage::save_config(&inner.config)?;
        inner.config.clone()
    };

    rebuild_tray_menu(&app, &cfg_clone);
    run_scheduler_cycle(&app, &state.0, false, 0).await;
    let inner = state.0.lock().await;
    Ok(build_snapshot(&inner))
}

#[tauri::command]
async fn toggle_holiday_mode(
    app: AppHandle,
    state: State<'_, SharedState>,
    enabled: bool,
    until: Option<String>,
) -> Result<AppSnapshot, String> {
    let cfg_clone = {
        let mut inner = state.0.lock().await;
        inner.config.settings.holiday_mode = enabled;
        inner.config.settings.holiday_until = if enabled { until.clone() } else { None };
        storage::save_config(&inner.config)?;
        push_log(
            &mut inner,
            make_log(
                None,
                "Modo Feriado",
                if enabled { "holiday_on" } else { "holiday_off" },
                if enabled {
                    match until {
                        Some(d) if !d.is_empty() => {
                            format!("Perfis de trabalho pausados até {d}")
                        }
                        _ => "Perfis marcados como Trabalho pausados".to_string(),
                    }
                } else {
                    "Modo Feriado desativado — perfis de trabalho retomados".to_string()
                },
                true,
            ),
        );
        inner.config.clone()
    };

    rebuild_tray_menu(&app, &cfg_clone);
    run_scheduler_cycle(&app, &state.0, false, 0).await;
    let inner = state.0.lock().await;
    Ok(build_snapshot(&inner))
}

#[tauri::command]
async fn toggle_pause_all_mode(
    app: AppHandle,
    state: State<'_, SharedState>,
    enabled: bool,
    until: Option<String>,
) -> Result<AppSnapshot, String> {
    let cfg_clone = {
        let mut inner = state.0.lock().await;
        inner.config.settings.pause_all_mode = enabled;
        inner.config.settings.pause_all_until = if enabled { until.clone() } else { None };
        if enabled {
            inner.launch_queue.clear();
            inner.pending_launches.clear();
        }
        storage::save_config(&inner.config)?;
        push_log(
            &mut inner,
            make_log(
                None,
                "Pausa Total",
                if enabled {
                    "pause_all_on"
                } else {
                    "pause_all_off"
                },
                if enabled {
                    match until {
                        Some(d) if !d.is_empty() => {
                            format!("Todos os perfis pausados até {d}")
                        }
                        _ => "Todos os perfis e automações pausados".to_string(),
                    }
                } else {
                    "Pausa Total desativada — automação retomada".to_string()
                },
                true,
            ),
        );
        inner.config.clone()
    };

    rebuild_tray_menu(&app, &cfg_clone);
    run_scheduler_cycle(&app, &state.0, false, 0).await;
    let inner = state.0.lock().await;
    Ok(build_snapshot(&inner))
}

#[tauri::command]
async fn snooze_close(
    app: AppHandle,
    state: State<'_, SharedState>,
    rule_id: String,
    minutes: u32,
) -> Result<AppSnapshot, String> {
    {
        let mut inner = state.0.lock().await;
        if rule_id == "__test_warning__" {
            inner.test_warning = None;
            push_log(
                &mut inner,
                make_log(
                    None,
                    "Aviso de Teste",
                    "snooze",
                    format!("Encerramento adiado em +{minutes} min (simulação)"),
                    true,
                ),
            );
        } else {
            let rule_name = inner
                .config
                .rules
                .iter()
                .find(|r| r.id == rule_id)
                .map(|r| r.name.clone())
                .unwrap_or_else(|| "Aplicativo".to_string());
            let now = Local::now();
            let mem = inner.memory.entry(rule_id.clone()).or_default();
            let base = mem
                .snoozed_until
                .filter(|dt| *dt > now)
                .or(mem.last_window_end.filter(|dt| *dt > now))
                .unwrap_or(now);
            let new_until = base + Duration::minutes(minutes as i64);
            mem.snoozed_until = Some(new_until);
            mem.snoozed_count += 1;
            mem.pending_warning = None;
            inner.pending_warnings.retain(|w| w.rule_id != rule_id);
            push_log(
                &mut inner,
                make_log(
                    Some(rule_id),
                    rule_name,
                    "snooze",
                    format!(
                        "Encerramento adiado em +{minutes} min (novo horário: {})",
                        new_until.format("%H:%M")
                    ),
                    true,
                ),
            );
        }
    }

    run_scheduler_cycle(&app, &state.0, false, 0).await;
    let inner = state.0.lock().await;
    Ok(build_snapshot(&inner))
}

#[tauri::command]
async fn dismiss_close_today(
    app: AppHandle,
    state: State<'_, SharedState>,
    rule_id: String,
) -> Result<AppSnapshot, String> {
    {
        let mut inner = state.0.lock().await;
        if rule_id == "__test_warning__" {
            inner.test_warning = None;
        } else {
            let rule_name = inner
                .config
                .rules
                .iter()
                .find(|r| r.id == rule_id)
                .map(|r| r.name.clone())
                .unwrap_or_else(|| "Aplicativo".to_string());
            let mem = inner.memory.entry(rule_id.clone()).or_default();
            if let Some(ref k) = mem.last_active_window_key {
                mem.dismissed_close_for_window = Some(k.clone());
            }
            mem.snoozed_until = None;
            mem.pending_warning = None;
            inner.pending_warnings.retain(|w| w.rule_id != rule_id);
            push_log(
                &mut inner,
                make_log(
                    Some(rule_id),
                    rule_name,
                    "dismiss_close",
                    "Encerramento cancelado para esta janela (mantido aberto hoje)",
                    true,
                ),
            );
        }
    }

    run_scheduler_cycle(&app, &state.0, false, 0).await;
    let inner = state.0.lock().await;
    Ok(build_snapshot(&inner))
}

#[tauri::command]
async fn trigger_test_warning(
    app: AppHandle,
    state: State<'_, SharedState>,
) -> Result<AppSnapshot, String> {
    {
        let mut inner = state.0.lock().await;
        let close_at = (Local::now() + Duration::minutes(5))
            .format("%H:%M")
            .to_string();
        inner.test_warning = Some(PendingCloseWarning {
            rule_id: "__test_warning__".to_string(),
            rule_name: "E-mail de Trabalho (Teste)".to_string(),
            profile_name: Some("Trabalho".to_string()),
            scheduled_close_at: close_at,
            remaining_secs: 300,
            snoozed_count: 0,
        });
    }
    emit_update(&app, &state.0).await;
    let inner = state.0.lock().await;
    Ok(build_snapshot(&inner))
}

#[tauri::command]
async fn trigger_test_launch_warning(
    app: AppHandle,
    state: State<'_, SharedState>,
) -> Result<AppSnapshot, String> {
    {
        let mut inner = state.0.lock().await;
        inner.test_launch = Some(PendingLaunchNotification {
            rule_id: "__test_launch__".to_string(),
            rule_name: "Outlook Trabalho (Teste)".to_string(),
            profile_name: Some("Trabalho".to_string()),
            reason: "Inicialização sequencial do Windows".to_string(),
            remaining_secs: 15,
            queue_position: 1,
            queue_total: 3,
        });
    }
    emit_update(&app, &state.0).await;
    let inner = state.0.lock().await;
    Ok(build_snapshot(&inner))
}

#[tauri::command]
async fn scan_startup(state: State<'_, SharedState>) -> Result<Vec<StartupEntry>, String> {
    let rules = {
        let inner = state.0.lock().await;
        inner.config.rules.clone()
    };
    tokio::task::spawn_blocking(move || windows_api::scan_windows_startup(&rules))
        .await
        .map_err(|e| format!("Erro ao escanear inicialização: {e}"))
}

#[tauri::command]
async fn toggle_startup_entry(
    state: State<'_, SharedState>,
    entry_id: String,
    enabled: bool,
) -> Result<Vec<StartupEntry>, String> {
    let eid = entry_id.clone();
    tokio::task::spawn_blocking(move || windows_api::toggle_windows_startup_entry(&eid, enabled))
        .await
        .map_err(|e| format!("Erro interno: {e}"))??;

    let rules = {
        let mut inner = state.0.lock().await;
        push_log(
            &mut inner,
            make_log(
                None,
                entry_id.clone(),
                if enabled {
                    "startup_enable"
                } else {
                    "startup_disable"
                },
                if enabled {
                    "Entrada reativada no Startup do Windows"
                } else {
                    "Entrada desativada no Startup do Windows"
                },
                true,
            ),
        );
        inner.config.rules.clone()
    };

    tokio::task::spawn_blocking(move || windows_api::scan_windows_startup(&rules))
        .await
        .map_err(|e| format!("Erro ao atualizar lista: {e}"))
}

#[tauri::command]
async fn list_start_apps() -> Result<Vec<InstalledStartApp>, String> {
    tokio::task::spawn_blocking(windows_api::list_start_apps)
        .await
        .map_err(|e| format!("Erro ao listar apps: {e}"))?
}

#[tauri::command]
async fn list_browsers() -> Result<Vec<BrowserInfo>, String> {
    tokio::task::spawn_blocking(windows_api::list_browsers)
        .await
        .map_err(|e| format!("Erro ao listar navegadores: {e}"))
}

#[tauri::command]
async fn list_monitors() -> Result<Vec<MonitorInfo>, String> {
    tokio::task::spawn_blocking(windows_api::list_monitors)
        .await
        .map_err(|e| format!("Erro ao listar monitores: {e}"))
}

#[tauri::command]
async fn get_powertoys_info() -> Result<PowerToysInfo, String> {
    tokio::task::spawn_blocking(windows_api::get_powertoys_info)
        .await
        .map_err(|e| format!("Erro ao consultar PowerToys: {e}"))
}

#[tauri::command]
async fn open_powertoys_editor() -> Result<(), String> {
    tokio::task::spawn_blocking(windows_api::open_powertoys_workspaces_editor)
        .await
        .map_err(|e| format!("Erro interno: {e}"))?
}

#[tauri::command]
async fn clear_logs(app: AppHandle, state: State<'_, SharedState>) -> Result<AppSnapshot, String> {
    {
        let mut inner = state.0.lock().await;
        inner.logs.clear();
        let _ = storage::save_logs(&inner.logs);
    }
    emit_update(&app, &state.0).await;
    let inner = state.0.lock().await;
    Ok(build_snapshot(&inner))
}

#[tauri::command]
async fn export_config_json(state: State<'_, SharedState>) -> Result<String, String> {
    let inner = state.0.lock().await;
    serde_json::to_string_pretty(&inner.config)
        .map_err(|e| format!("Erro ao exportar JSON: {e}"))
}

#[tauri::command]
async fn import_config_json(
    app: AppHandle,
    state: State<'_, SharedState>,
    json: String,
) -> Result<AppSnapshot, String> {
    let parsed: AppConfig =
        serde_json::from_str(&json).map_err(|e| format!("JSON inválido: {e}"))?;
    let _ = windows_api::set_self_autostart(
        parsed.settings.start_with_windows,
        parsed.settings.start_minimized_to_tray,
    );
    {
        let mut inner = state.0.lock().await;
        inner.config = parsed.clone();
        inner.memory.clear();
        inner.launch_queue.clear();
        storage::save_config(&inner.config)?;
        push_log(
            &mut inner,
            make_log(
                None,
                "Backup",
                "import_config",
                "Configurações importadas com sucesso",
                true,
            ),
        );
    }
    rebuild_tray_menu(&app, &parsed);
    run_scheduler_cycle(&app, &state.0, false, 0).await;
    let inner = state.0.lock().await;
    Ok(build_snapshot(&inner))
}

// =============================================================================
// App Entrypoint
// =============================================================================

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let initial_config = storage::load_config();
    let initial_logs = storage::load_logs();

    let shared = Arc::new(Mutex::new(InnerState {
        config: initial_config.clone(),
        memory: HashMap::new(),
        launch_queue: Vec::new(),
        last_launch_completed_at: None,
        logs: initial_logs,
        statuses: vec![],
        pending_warnings: vec![],
        pending_launches: vec![],
        test_warning: None,
        test_launch: None,
    }));

    let launched_minimized = std::env::args().any(|a| a == "--minimized");

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_main_window(app);
        }))
        .plugin(tauri_plugin_dialog::init())
        .manage(SharedState(shared.clone()))
        .setup(move |app| {
            if launched_minimized {
                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.hide();
                }
            }

            let tray_builder = TrayIconBuilder::with_id(TRAY_ID)
                .tooltip("BootFlow")
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_main_window(tray.app_handle());
                    }
                })
                .on_menu_event(|app, event| {
                    let id = event.id.as_ref().to_string();
                    if id == "tray_open" {
                        show_main_window(app);
                    } else if id == "tray_quit" {
                        app.exit(0);
                    } else if id == "tray_holiday" {
                        let app_handle = app.clone();
                        let state = app.state::<SharedState>().0.clone();
                        tauri::async_runtime::spawn(async move {
                            let cfg = {
                                let mut inner = state.lock().await;
                                let next = !inner.config.settings.holiday_mode;
                                inner.config.settings.holiday_mode = next;
                                if !next {
                                    inner.config.settings.holiday_until = None;
                                }
                                let _ = storage::save_config(&inner.config);
                                push_log(
                                    &mut inner,
                                    make_log(
                                        None,
                                        "Modo Feriado",
                                        if next { "holiday_on" } else { "holiday_off" },
                                        if next {
                                            "Perfis de trabalho pausados pela bandeja"
                                        } else {
                                            "Perfis de trabalho retomados pela bandeja"
                                        },
                                        true,
                                    ),
                                );
                                inner.config.clone()
                            };
                            rebuild_tray_menu(&app_handle, &cfg);
                            run_scheduler_cycle(&app_handle, &state, false, 0).await;
                        });
                    } else if id == "tray_pause_all" {
                        let app_handle = app.clone();
                        let state = app.state::<SharedState>().0.clone();
                        tauri::async_runtime::spawn(async move {
                            let cfg = {
                                let mut inner = state.lock().await;
                                let next = !inner.config.settings.pause_all_mode;
                                inner.config.settings.pause_all_mode = next;
                                if next {
                                    inner.launch_queue.clear();
                                    inner.pending_launches.clear();
                                } else {
                                    inner.config.settings.pause_all_until = None;
                                }
                                let _ = storage::save_config(&inner.config);
                                push_log(
                                    &mut inner,
                                    make_log(
                                        None,
                                        "Pausa Total",
                                        if next {
                                            "pause_all_on"
                                        } else {
                                            "pause_all_off"
                                        },
                                        if next {
                                            "Todos os perfis pausados pela bandeja"
                                        } else {
                                            "Automação retomada pela bandeja"
                                        },
                                        true,
                                    ),
                                );
                                inner.config.clone()
                            };
                            rebuild_tray_menu(&app_handle, &cfg);
                            run_scheduler_cycle(&app_handle, &state, false, 0).await;
                        });
                    } else if let Some(pid) = id.strip_prefix("tray_profile_run::") {
                        let pid = pid.to_string();
                        let app_handle = app.clone();
                        let state = app.state::<SharedState>().0.clone();
                        tauri::async_runtime::spawn(async move {
                            let _ = run_profile_internal(&app_handle, &state, &pid).await;
                        });
                    }
                });

            let tray_builder = if let Some(icon) = app.default_window_icon() {
                tray_builder.icon(icon.clone())
            } else {
                tray_builder
            };
            let _ = tray_builder.build(app);
            rebuild_tray_menu(app.handle(), &initial_config);

            // Adaptive background scheduler loop:
            // ticks every 1s when a sequential launch or close countdown is active,
            // and every `check_interval_secs` when idle.
            let app_handle = app.handle().clone();
            let bg_state = shared.clone();
            tauri::async_runtime::spawn(async move {
                tokio::time::sleep(std::time::Duration::from_secs(2)).await;
                run_scheduler_cycle(&app_handle, &bg_state, true, 0).await;

                loop {
                    let sleep_secs = {
                        let inner = bg_state.lock().await;
                        let fast_mode = !inner.launch_queue.is_empty()
                            || !inner.pending_warnings.is_empty()
                            || inner.test_warning.is_some()
                            || inner.test_launch.is_some();
                        if fast_mode {
                            1
                        } else {
                            inner.config.settings.check_interval_secs.clamp(5, 300)
                        }
                    };
                    tokio::time::sleep(std::time::Duration::from_secs(sleep_secs)).await;
                    run_scheduler_cycle(&app_handle, &bg_state, false, sleep_secs as i64).await;
                }
            });

            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == "main" {
                if let WindowEvent::CloseRequested { api, .. } = event {
                    let state = window.app_handle().state::<SharedState>().0.clone();
                    let close_to_tray = tauri::async_runtime::block_on(async {
                        state.lock().await.config.settings.close_to_tray
                    });
                    if close_to_tray {
                        api.prevent_close();
                        let _ = window.hide();
                    }
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_snapshot,
            refresh_now,
            save_rule,
            delete_rule,
            toggle_rule,
            reorder_rule,
            run_rule_now,
            close_rule_now,
            launch_queued_now,
            snooze_launch,
            skip_launch_today,
            save_profile,
            delete_profile,
            toggle_profile,
            run_profile_now,
            close_profile_now,
            update_settings,
            toggle_holiday_mode,
            toggle_pause_all_mode,
            snooze_close,
            dismiss_close_today,
            trigger_test_warning,
            trigger_test_launch_warning,
            scan_startup,
            toggle_startup_entry,
            list_start_apps,
            list_browsers,
            list_monitors,
            get_powertoys_info,
            open_powertoys_editor,
            clear_logs,
            export_config_json,
            import_config_json,
        ])
        .run(tauri::generate_context!())
        .expect("Erro ao executar BootFlow");
}
