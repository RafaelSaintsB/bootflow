use crate::models::{
    AppConfig, AppRule, PendingCloseWarning, PendingLaunchNotification, ProcessTriggerStatus,
    RuleRuntimeStatus, ScheduleMode,
};
use chrono::{DateTime, Datelike, Duration, Local, NaiveDate, NaiveTime, TimeZone};
use std::collections::{HashMap, HashSet};

#[derive(Debug, Clone)]
pub struct ActiveWindowMatch {
    pub window_key: String,
    pub label: String,
    pub start_dt: DateTime<Local>,
    pub end_dt: Option<DateTime<Local>>,
}

#[derive(Debug, Clone)]
pub struct QueuedLaunch {
    pub rule_id: String,
    pub rule_name: String,
    pub profile_name: Option<String>,
    pub reason: String,
    pub window_key: String,
    pub launch_order: i32,
    pub extra_delay_secs: u32,
    pub notify_on_launch: bool,
    pub warn_secs: u32,
    pub execute_at: Option<DateTime<Local>>,
}

#[derive(Debug, Clone, Default)]
pub struct RuleRuntimeMemory {
    pub launched_for_window: Option<String>,
    pub skipped_launch_for_window: Option<String>,
    pub launch_snoozed_until: Option<DateTime<Local>>,
    pub closed_for_window: Option<String>,
    pub dismissed_close_for_window: Option<String>,
    pub last_active_window_key: Option<String>,
    pub last_window_end: Option<DateTime<Local>>,
    pub snoozed_until: Option<DateTime<Local>>,
    pub snoozed_count: u32,
    pub pending_warning: Option<PendingCloseWarning>,
}

#[derive(Debug, Clone, Default)]
pub struct TriggerRuntimeMemory {
    pub was_running: bool,
    pub pending_launches: HashMap<String, DateTime<Local>>,
    pub pending_closes: HashMap<String, DateTime<Local>>,
    pub launched_in_session: HashSet<String>,
}

#[derive(Debug, Clone)]
pub enum SchedulerAction {
    Launch { rule_id: String, reason: String },
    Close { rule_id: String, reason: String },
}

#[derive(Debug, Clone)]
pub enum CompanionAction {
    Launch {
        trigger_id: String,
        trigger_name: String,
        companion_id: String,
    },
    Close {
        trigger_id: String,
        trigger_name: String,
        companion_id: String,
    },
}

pub fn parse_hhmm(value: &str) -> Option<NaiveTime> {
    NaiveTime::parse_from_str(value.trim(), "%H:%M").ok()
}

fn local_dt(date: NaiveDate, time: NaiveTime) -> Option<DateTime<Local>> {
    let naive = date.and_time(time);
    Local
        .from_local_datetime(&naive)
        .earliest()
        .or_else(|| Local.from_local_datetime(&naive).latest())
}

pub fn find_active_window(rule: &AppRule, now: DateTime<Local>) -> Option<ActiveWindowMatch> {
    let today = now.date_naive();
    let yesterday = today - Duration::days(1);
    let today_wd = today.weekday().number_from_monday() as u8;
    let yesterday_wd = yesterday.weekday().number_from_monday() as u8;

    match rule.schedule_mode {
        ScheduleMode::ManualOnly => return None,
        ScheduleMode::AlwaysOnStartup => {
            let day_allowed = rule
                .schedules
                .first()
                .map(|w| w.days.is_empty() || w.days.contains(&today_wd))
                .unwrap_or(true);
            if !day_allowed {
                return None;
            }
            let end_dt = if rule.auto_close {
                rule.schedules
                    .first()
                    .and_then(|w| w.end_time.as_deref())
                    .and_then(parse_hhmm)
                    .and_then(|t| local_dt(today, t))
            } else {
                None
            };

            if let Some(edt) = end_dt {
                if now >= edt {
                    return None;
                }
            }

            let start_dt = local_dt(today, NaiveTime::from_hms_opt(0, 0, 0).unwrap())?;
            return Some(ActiveWindowMatch {
                window_key: format!("boot|{}", today.format("%Y-%m-%d")),
                label: match end_dt {
                    Some(edt) => format!("Ao iniciar (até {})", edt.format("%H:%M")),
                    None => "Sempre ao iniciar o Windows".to_string(),
                },
                start_dt,
                end_dt,
            });
        }
        ScheduleMode::ExactTime => {
            for win in &rule.schedules {
                if !win.days.contains(&today_wd) {
                    continue;
                }
                let Some(start_t) = parse_hhmm(&win.start_time) else {
                    continue;
                };
                let Some(start_dt) = local_dt(today, start_t) else {
                    continue;
                };
                let end_dt = win
                    .end_time
                    .as_deref()
                    .and_then(parse_hhmm)
                    .and_then(|t| {
                        if t > start_t {
                            local_dt(today, t)
                        } else {
                            local_dt(today + Duration::days(1), t)
                        }
                    });
                let active_end = end_dt.unwrap_or_else(|| start_dt + Duration::minutes(2));
                if now >= start_dt && now < active_end {
                    return Some(ActiveWindowMatch {
                        window_key: format!(
                            "exact|{}|{}|{}",
                            today.format("%Y-%m-%d"),
                            win.id,
                            win.start_time
                        ),
                        label: format!("Pontual às {}", win.start_time),
                        start_dt,
                        end_dt,
                    });
                }
            }
            return None;
        }
        ScheduleMode::TimeWindow => {}
    }

    for win in &rule.schedules {
        let Some(start_t) = parse_hhmm(&win.start_time) else {
            continue;
        };

        if let Some(ref end_str) = win.end_time {
            let Some(end_t) = parse_hhmm(end_str) else {
                continue;
            };

            if end_t > start_t {
                if win.days.contains(&today_wd) {
                    if let (Some(start_dt), Some(end_dt)) =
                        (local_dt(today, start_t), local_dt(today, end_t))
                    {
                        if now >= start_dt && now < end_dt {
                            return Some(ActiveWindowMatch {
                                window_key: format!(
                                    "{}|{}|{}",
                                    today.format("%Y-%m-%d"),
                                    win.id,
                                    win.start_time
                                ),
                                label: format!("{} – {}", win.start_time, end_str),
                                start_dt,
                                end_dt: Some(end_dt),
                            });
                        }
                    }
                }
            } else if end_t < start_t {
                if win.days.contains(&today_wd) {
                    if let (Some(start_dt), Some(end_dt)) = (
                        local_dt(today, start_t),
                        local_dt(today + Duration::days(1), end_t),
                    ) {
                        if now >= start_dt && now < end_dt {
                            return Some(ActiveWindowMatch {
                                window_key: format!(
                                    "{}|{}|{}",
                                    today.format("%Y-%m-%d"),
                                    win.id,
                                    win.start_time
                                ),
                                label: format!("{} – {} (+1d)", win.start_time, end_str),
                                start_dt,
                                end_dt: Some(end_dt),
                            });
                        }
                    }
                }
                if win.days.contains(&yesterday_wd) {
                    if let (Some(start_dt), Some(end_dt)) =
                        (local_dt(yesterday, start_t), local_dt(today, end_t))
                    {
                        if now >= start_dt && now < end_dt {
                            return Some(ActiveWindowMatch {
                                window_key: format!(
                                    "{}|{}|{}",
                                    yesterday.format("%Y-%m-%d"),
                                    win.id,
                                    win.start_time
                                ),
                                label: format!("{} – {}", win.start_time, end_str),
                                start_dt,
                                end_dt: Some(end_dt),
                            });
                        }
                    }
                }
            }
        } else if win.days.contains(&today_wd) {
            if let Some(start_dt) = local_dt(today, start_t) {
                if now >= start_dt {
                    return Some(ActiveWindowMatch {
                        window_key: format!(
                            "{}|{}|{}",
                            today.format("%Y-%m-%d"),
                            win.id,
                            win.start_time
                        ),
                        label: format!("A partir das {}", win.start_time),
                        start_dt,
                        end_dt: None,
                    });
                }
            }
        }
    }

    None
}

fn weekday_short_pt(wd: u8) -> &'static str {
    match wd {
        1 => "Seg",
        2 => "Ter",
        3 => "Qua",
        4 => "Qui",
        5 => "Sex",
        6 => "Sáb",
        7 => "Dom",
        _ => "",
    }
}

pub fn compute_next_event_label(
    rule: &AppRule,
    active: Option<&ActiveWindowMatch>,
    mem: &RuleRuntimeMemory,
    now: DateTime<Local>,
) -> Option<String> {
    if rule.schedule_mode == ScheduleMode::ManualOnly {
        return Some("Apenas manual (sob demanda)".to_string());
    }

    if let Some(l_snooze) = mem.launch_snoozed_until {
        if l_snooze > now {
            return Some(format!("Abertura adiada para {}", l_snooze.format("%H:%M")));
        }
    }

    if let Some(snooze) = mem.snoozed_until {
        if snooze > now && rule.auto_close {
            return Some(format!("Encerra (adiado) às {}", snooze.format("%H:%M")));
        }
    }

    if let Some(act) = active {
        if mem.skipped_launch_for_window.as_deref() == Some(&act.window_key) {
            return Some("Abertura pulada hoje".to_string());
        }
        if let Some(end_dt) = act.end_dt {
            if rule.auto_close {
                if mem.dismissed_close_for_window.as_deref() == Some(&act.window_key) {
                    return Some("Mantido aberto hoje".to_string());
                }
                return Some(format!("Encerra às {}", end_dt.format("%H:%M")));
            } else {
                return Some(format!("Janela até {}", end_dt.format("%H:%M")));
            }
        }
        if rule.schedule_mode == ScheduleMode::AlwaysOnStartup {
            return Some("Abre sempre ao iniciar o Windows".to_string());
        }
        return Some("Ativo hoje".to_string());
    }

    if rule.schedule_mode == ScheduleMode::AlwaysOnStartup {
        return Some("Abre na próxima inicialização".to_string());
    }

    let today = now.date_naive();
    let mut best: Option<DateTime<Local>> = None;

    for offset in 0..=7 {
        let candidate_date = today + Duration::days(offset);
        let wd = candidate_date.weekday().number_from_monday() as u8;
        for win in &rule.schedules {
            if !win.days.contains(&wd) {
                continue;
            }
            let Some(start_t) = parse_hhmm(&win.start_time) else {
                continue;
            };
            let Some(dt) = local_dt(candidate_date, start_t) else {
                continue;
            };
            if dt > now && best.map_or(true, |b| dt < b) {
                best = Some(dt);
            }
        }
        if best.is_some() {
            break;
        }
    }

    best.map(|dt| {
        if dt.date_naive() == today {
            format!("Abre hoje às {}", dt.format("%H:%M"))
        } else if dt.date_naive() == today + Duration::days(1) {
            format!("Abre amanhã às {}", dt.format("%H:%M"))
        } else {
            let wd = dt.weekday().number_from_monday() as u8;
            format!("Abre {} às {}", weekday_short_pt(wd), dt.format("%H:%M"))
        }
    })
}

pub fn is_rule_paused_by_holiday(rule: &AppRule, config: &AppConfig) -> bool {
    if !config.settings.holiday_mode {
        return false;
    }
    if let Some(ref pid) = rule.profile_id {
        if let Some(profile) = config.profiles.iter().find(|p| &p.id == pid) {
            return profile.pause_in_holiday_mode;
        }
    }
    false
}

pub fn is_rule_effectively_enabled(rule: &AppRule, config: &AppConfig) -> bool {
    if !rule.enabled {
        return false;
    }
    if let Some(ref pid) = rule.profile_id {
        if let Some(profile) = config.profiles.iter().find(|p| &p.id == pid) {
            if !profile.enabled {
                return false;
            }
        }
    }
    true
}

pub fn check_pause_modes_expired(config: &mut AppConfig, now: DateTime<Local>) -> (bool, bool) {
    let mut holiday_resumed = false;
    let mut pause_all_resumed = false;

    if config.settings.holiday_mode {
        if let Some(ref until_str) = config.settings.holiday_until {
            if let Ok(until_date) = NaiveDate::parse_from_str(until_str, "%Y-%m-%d") {
                if now.date_naive() > until_date {
                    config.settings.holiday_mode = false;
                    config.settings.holiday_until = None;
                    holiday_resumed = true;
                }
            }
        }
    }

    if config.settings.pause_all_mode {
        if let Some(ref until_str) = config.settings.pause_all_until {
            if let Ok(until_date) = NaiveDate::parse_from_str(until_str, "%Y-%m-%d") {
                if now.date_naive() > until_date {
                    config.settings.pause_all_mode = false;
                    config.settings.pause_all_until = None;
                    pause_all_resumed = true;
                }
            }
        }
    }

    (holiday_resumed, pause_all_resumed)
}

pub fn evaluate_tick(
    config: &AppConfig,
    memory: &mut HashMap<String, RuleRuntimeMemory>,
    launch_queue: &mut Vec<QueuedLaunch>,
    last_launch_completed_at: Option<DateTime<Local>>,
    running_map: &HashMap<String, bool>,
    now: DateTime<Local>,
    is_initial_boot_tick: bool,
) -> (
    Vec<SchedulerAction>,
    Vec<RuleRuntimeStatus>,
    Vec<PendingCloseWarning>,
    Vec<PendingLaunchNotification>,
) {
    let mut actions = Vec::new();
    let mut statuses = Vec::new();
    let mut close_warnings = Vec::new();
    let mut launch_notifications = Vec::new();

    let pause_all = config.settings.pause_all_mode;

    launch_queue.retain(|q| {
        if pause_all {
            return false;
        }
        let Some(rule) = config.rules.iter().find(|r| r.id == q.rule_id) else {
            return false;
        };
        if !is_rule_effectively_enabled(rule, config) || is_rule_paused_by_holiday(rule, config) {
            return false;
        }
        let is_running = *running_map.get(&rule.id).unwrap_or(&false);
        !is_running
    });

    let mut newly_due: Vec<QueuedLaunch> = Vec::new();

    for rule in &config.rules {
        let mem = memory.entry(rule.id.clone()).or_default();
        let is_running = *running_map.get(&rule.id).unwrap_or(&false);
        let effectively_enabled = is_rule_effectively_enabled(rule, config);
        let paused_by_holiday = is_rule_paused_by_holiday(rule, config);
        let active_window = find_active_window(rule, now);

        let profile_name = rule
            .profile_id
            .as_ref()
            .and_then(|pid| config.profiles.iter().find(|p| &p.id == pid))
            .map(|p| p.name.clone());

        mem.pending_warning = None;

        if !pause_all && !paused_by_holiday && effectively_enabled {
            if let Some(ref act) = active_window {
                if mem.last_active_window_key.as_deref() != Some(&act.window_key) {
                    mem.last_active_window_key = Some(act.window_key.clone());
                    mem.last_window_end = act.end_dt;
                    mem.snoozed_until = None;
                    mem.snoozed_count = 0;
                    mem.launch_snoozed_until = None;
                } else {
                    mem.last_window_end = act.end_dt;
                }

                let already_launched =
                    mem.launched_for_window.as_deref() == Some(&act.window_key);
                let skipped =
                    mem.skipped_launch_for_window.as_deref() == Some(&act.window_key);
                let already_queued = launch_queue.iter().any(|q| q.rule_id == rule.id);
                let launch_snoozed = mem.launch_snoozed_until.map_or(false, |dt| now < dt);

                let should_consider_launch = !skipped
                    && !already_queued
                    && !launch_snoozed
                    && if rule.only_launch_once_per_window {
                        !already_launched
                    } else {
                        !is_running
                    };

                if should_consider_launch {
                    if is_running {
                        mem.launched_for_window = Some(act.window_key.clone());
                    } else {
                        let started_recently = (now - act.start_dt) <= Duration::seconds(90);
                        let allow_launch = match rule.schedule_mode {
                            ScheduleMode::ManualOnly => false,
                            ScheduleMode::AlwaysOnStartup => {
                                is_initial_boot_tick || mem.launch_snoozed_until.is_some()
                            }
                            ScheduleMode::ExactTime => {
                                started_recently || mem.launch_snoozed_until.is_some()
                            }
                            ScheduleMode::TimeWindow => {
                                if is_initial_boot_tick {
                                    rule.launch_on_boot_if_in_window
                                } else {
                                    started_recently
                                        || rule.launch_on_boot_if_in_window
                                        || mem.launch_snoozed_until.is_some()
                                }
                            }
                        };

                        if allow_launch {
                            mem.launch_snoozed_until = None;
                            let reason = match rule.schedule_mode {
                                ScheduleMode::AlwaysOnStartup => {
                                    "Inicialização do Windows".to_string()
                                }
                                ScheduleMode::ExactTime => {
                                    format!("Horário pontual ({})", act.label)
                                }
                                _ => {
                                    if is_initial_boot_tick {
                                        format!("Inicialização dentro da janela ({})", act.label)
                                    } else {
                                        format!("Janela ativa ({})", act.label)
                                    }
                                }
                            };

                            let effective_warn_secs = if rule.notify_on_launch {
                                rule.warn_before_launch_secs
                            } else {
                                0
                            };

                            newly_due.push(QueuedLaunch {
                                rule_id: rule.id.clone(),
                                rule_name: rule.name.clone(),
                                profile_name: profile_name.clone(),
                                reason,
                                window_key: act.window_key.clone(),
                                launch_order: rule.launch_order,
                                extra_delay_secs: rule.launch_delay_secs,
                                notify_on_launch: rule.notify_on_launch,
                                warn_secs: effective_warn_secs,
                                execute_at: None,
                            });
                        } else if is_initial_boot_tick {
                            mem.launched_for_window = Some(act.window_key.clone());
                        }
                    }
                }

                // Pre-close warning (only if notify_on_close is enabled!)
                if rule.auto_close && rule.notify_on_close && is_running {
                    let dismissed =
                        mem.dismissed_close_for_window.as_deref() == Some(&act.window_key);
                    if !dismissed {
                        if let Some(end_dt) = act.end_dt {
                            let effective_close = match mem.snoozed_until {
                                Some(s) if s > end_dt => s,
                                _ => end_dt,
                            };
                            let remaining = (effective_close - now).num_seconds();
                            let warn_secs = (rule.warn_before_close_mins as i64) * 60;
                            if warn_secs > 0 && remaining > 0 && remaining <= warn_secs {
                                let w = PendingCloseWarning {
                                    rule_id: rule.id.clone(),
                                    rule_name: rule.name.clone(),
                                    profile_name: profile_name.clone(),
                                    scheduled_close_at: effective_close
                                        .format("%H:%M")
                                        .to_string(),
                                    remaining_secs: remaining,
                                    snoozed_count: mem.snoozed_count,
                                };
                                mem.pending_warning = Some(w.clone());
                                close_warnings.push(w);
                            }
                        }
                    }
                }
            } else if rule.auto_close && is_running {
                if let Some(ref last_key) = mem.last_active_window_key.clone() {
                    let dismissed =
                        mem.dismissed_close_for_window.as_deref() == Some(last_key.as_str());
                    let already_closed =
                        mem.closed_for_window.as_deref() == Some(last_key.as_str());

                    if !dismissed && !already_closed {
                        if let Some(snooze_dt) = mem.snoozed_until {
                            let remaining = (snooze_dt - now).num_seconds();
                            if remaining > 0 {
                                if rule.notify_on_close {
                                    let warn_secs =
                                        ((rule.warn_before_close_mins.max(1)) as i64) * 60;
                                    if remaining <= warn_secs {
                                        let w = PendingCloseWarning {
                                            rule_id: rule.id.clone(),
                                            rule_name: rule.name.clone(),
                                            profile_name: profile_name.clone(),
                                            scheduled_close_at: snooze_dt
                                                .format("%H:%M")
                                                .to_string(),
                                            remaining_secs: remaining,
                                            snoozed_count: mem.snoozed_count,
                                        };
                                        mem.pending_warning = Some(w.clone());
                                        close_warnings.push(w);
                                    }
                                }
                            } else {
                                mem.closed_for_window = Some(last_key.clone());
                                mem.snoozed_until = None;
                                actions.push(SchedulerAction::Close {
                                    rule_id: rule.id.clone(),
                                    reason: "Fim do adiamento de encerramento".to_string(),
                                });
                            }
                        } else if let Some(end_dt) = mem.last_window_end {
                            if now >= end_dt && (now - end_dt) <= Duration::minutes(15) {
                                mem.closed_for_window = Some(last_key.clone());
                                actions.push(SchedulerAction::Close {
                                    rule_id: rule.id.clone(),
                                    reason: format!(
                                        "Fim da janela às {}",
                                        end_dt.format("%H:%M")
                                    ),
                                });
                            }
                        }
                    }
                }
            } else if !is_running {
                mem.snoozed_until = None;
            }
        }
    }

    if !newly_due.is_empty() {
        let head_active = launch_queue.first().map_or(false, |q| q.execute_at.is_some());
        launch_queue.extend(newly_due);
        let sort_from = if head_active { 1 } else { 0 };
        if launch_queue.len() > sort_from {
            launch_queue[sort_from..].sort_by(|a, b| {
                a.launch_order
                    .cmp(&b.launch_order)
                    .then_with(|| a.rule_name.to_lowercase().cmp(&b.rule_name.to_lowercase()))
            });
        }
    }

    if !launch_queue.is_empty() {
        let gap_secs = config.settings.launch_gap_secs as i64;
        let total = launch_queue.len();
        let head = &mut launch_queue[0];

        if head.execute_at.is_none() {
            let gap_remaining = last_launch_completed_at
                .map(|last| (last + Duration::seconds(gap_secs) - now).num_seconds().max(0))
                .unwrap_or(0);
            let wait_secs = (head.warn_secs as i64)
                .max(head.extra_delay_secs as i64)
                .max(gap_remaining);
            head.execute_at = Some(now + Duration::seconds(wait_secs));
        }

        let exec_at = head.execute_at.unwrap();
        let remaining = (exec_at - now).num_seconds();

        if remaining <= 0 {
            let item = launch_queue.remove(0);
            let mem = memory.entry(item.rule_id.clone()).or_default();
            mem.launched_for_window = Some(item.window_key);
            actions.push(SchedulerAction::Launch {
                rule_id: item.rule_id,
                reason: item.reason,
            });
        } else if head.notify_on_launch && head.warn_secs > 0 {
            launch_notifications.push(PendingLaunchNotification {
                rule_id: head.rule_id.clone(),
                rule_name: head.rule_name.clone(),
                profile_name: head.profile_name.clone(),
                reason: head.reason.clone(),
                remaining_secs: remaining,
                queue_position: 1,
                queue_total: total,
            });
        }
    }

    for rule in &config.rules {
        let mem = memory.entry(rule.id.clone()).or_default();
        let is_running = *running_map.get(&rule.id).unwrap_or(&false);
        let effectively_enabled = is_rule_effectively_enabled(rule, config);
        let paused_by_holiday = is_rule_paused_by_holiday(rule, config);
        let active_window = find_active_window(rule, now);
        let queued_for_launch = launch_queue.iter().any(|q| q.rule_id == rule.id);

        let dismissed_today = active_window.as_ref().map_or(false, |act| {
            mem.dismissed_close_for_window.as_deref() == Some(&act.window_key)
        }) || mem.last_active_window_key.as_ref().map_or(false, |k| {
            mem.dismissed_close_for_window.as_deref() == Some(k.as_str())
        });

        let next_event_label = if pause_all {
            Some("Pausado (Pausa Total)".to_string())
        } else if paused_by_holiday {
            Some("Pausado (Modo Feriado)".to_string())
        } else if !effectively_enabled {
            Some("Regra ou perfil desativado".to_string())
        } else if queued_for_launch {
            let pos = launch_queue
                .iter()
                .position(|q| q.rule_id == rule.id)
                .map(|i| i + 1)
                .unwrap_or(1);
            Some(format!("Na fila de abertura (#{pos})"))
        } else {
            compute_next_event_label(rule, active_window.as_ref(), mem, now)
        };

        statuses.push(RuleRuntimeStatus {
            rule_id: rule.id.clone(),
            is_running,
            in_active_window: active_window.is_some(),
            active_window_label: active_window.map(|w| w.label),
            next_event_label,
            snoozed_until: mem
                .snoozed_until
                .filter(|dt| *dt > now)
                .map(|dt| dt.format("%H:%M").to_string()),
            dismissed_today,
            paused_by_holiday,
            queued_for_launch,
        });
    }

    (actions, statuses, close_warnings, launch_notifications)
}

/// Evaluates process-triggered companion apps (when primary `.exe` starts -> open companions with delay;
/// when primary `.exe` exits -> close companions with delay).
pub fn evaluate_process_triggers(
    config: &AppConfig,
    trigger_memory: &mut HashMap<String, TriggerRuntimeMemory>,
    trigger_running_map: &HashMap<String, bool>,
    companion_running_map: &HashMap<String, bool>,
    now: DateTime<Local>,
) -> (Vec<CompanionAction>, Vec<ProcessTriggerStatus>, bool) {
    let mut actions = Vec::new();
    let mut statuses = Vec::new();
    let mut has_pending_timers = false;

    let pause_all = config.settings.pause_all_mode;

    for trig in &config.process_triggers {
        let mem = trigger_memory.entry(trig.id.clone()).or_default();
        let is_running = *trigger_running_map.get(&trig.id).unwrap_or(&false);

        let profile_enabled = trig
            .profile_id
            .as_ref()
            .and_then(|pid| config.profiles.iter().find(|p| &p.id == pid))
            .map(|p| p.enabled && !(config.settings.holiday_mode && p.pause_in_holiday_mode))
            .unwrap_or(true);

        let active = trig.enabled && profile_enabled && !pause_all;

        if active {
            if is_running && !mem.was_running {
                // Trigger process just started!
                mem.was_running = true;
                mem.pending_closes.clear();
                mem.launched_in_session.clear();

                for comp in &trig.companions {
                    if !comp.enabled || !comp.auto_launch {
                        continue;
                    }
                    let comp_running = *companion_running_map.get(&comp.id).unwrap_or(&false);
                    if !comp_running {
                        let exec_at = now + Duration::seconds(comp.launch_delay_secs as i64);
                        mem.pending_launches.insert(comp.id.clone(), exec_at);
                    }
                }
            } else if !is_running && mem.was_running {
                // Trigger process just exited!
                mem.was_running = false;
                mem.pending_launches.clear();

                for comp in &trig.companions {
                    if !comp.enabled || !comp.auto_close_on_exit {
                        continue;
                    }
                    let comp_running = *companion_running_map.get(&comp.id).unwrap_or(&false);
                    if comp_running {
                        let close_at = now + Duration::seconds(comp.close_delay_secs as i64);
                        mem.pending_closes.insert(comp.id.clone(), close_at);
                    }
                }
            }

            // Fire due companion launches
            let due_launches: Vec<String> = mem
                .pending_launches
                .iter()
                .filter(|(_, dt)| now >= **dt)
                .map(|(cid, _)| cid.clone())
                .collect();
            for cid in due_launches {
                mem.pending_launches.remove(&cid);
                let comp_running = *companion_running_map.get(&cid).unwrap_or(&false);
                if !comp_running && is_running {
                    mem.launched_in_session.insert(cid.clone());
                    actions.push(CompanionAction::Launch {
                        trigger_id: trig.id.clone(),
                        trigger_name: trig.name.clone(),
                        companion_id: cid,
                    });
                }
            }

            // Fire due companion closes
            let due_closes: Vec<String> = mem
                .pending_closes
                .iter()
                .filter(|(_, dt)| now >= **dt)
                .map(|(cid, _)| cid.clone())
                .collect();
            for cid in due_closes {
                mem.pending_closes.remove(&cid);
                let comp_running = *companion_running_map.get(&cid).unwrap_or(&false);
                if comp_running && !is_running {
                    actions.push(CompanionAction::Close {
                        trigger_id: trig.id.clone(),
                        trigger_name: trig.name.clone(),
                        companion_id: cid,
                    });
                }
            }
        } else {
            mem.was_running = is_running;
            mem.pending_launches.clear();
            mem.pending_closes.clear();
        }

        if !mem.pending_launches.is_empty() || !mem.pending_closes.is_empty() {
            has_pending_timers = true;
        }

        let running_companions = trig
            .companions
            .iter()
            .filter(|c| *companion_running_map.get(&c.id).unwrap_or(&false))
            .count();

        let pending_label = if !mem.pending_launches.is_empty() {
            let next_secs = mem
                .pending_launches
                .values()
                .map(|dt| (*dt - now).num_seconds().max(0))
                .min()
                .unwrap_or(0);
            Some(format!(
                "Abrindo {} auxiliar(es) em {}s",
                mem.pending_launches.len(),
                next_secs
            ))
        } else if !mem.pending_closes.is_empty() {
            let next_secs = mem
                .pending_closes
                .values()
                .map(|dt| (*dt - now).num_seconds().max(0))
                .min()
                .unwrap_or(0);
            Some(format!(
                "Encerrando {} auxiliar(es) em {}s",
                mem.pending_closes.len(),
                next_secs
            ))
        } else {
            None
        };

        statuses.push(ProcessTriggerStatus {
            trigger_id: trig.id.clone(),
            trigger_is_running: is_running,
            running_companions,
            pending_label,
        });
    }

    (actions, statuses, has_pending_timers)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{AppTarget, CompanionApp, ProcessTriggerRule, ScheduleWindow};

    fn sample_rule(
        id: &str,
        name: &str,
        profile_id: Option<&str>,
        mode: ScheduleMode,
        order: i32,
        notify_launch: bool,
        warn_launch: u32,
        days: Vec<u8>,
        start: &str,
        end: Option<&str>,
    ) -> AppRule {
        AppRule {
            id: id.to_string(),
            name: name.to_string(),
            enabled: true,
            profile_id: profile_id.map(|s| s.to_string()),
            target: AppTarget::Desktop {
                path: "C:\\app.exe".to_string(),
                args: None,
                working_dir: None,
                process_name: Some("app.exe".to_string()),
            },
            schedule_mode: mode,
            schedules: vec![ScheduleWindow {
                id: "w1".to_string(),
                days,
                start_time: start.to_string(),
                end_time: end.map(|s| s.to_string()),
            }],
            launch_order: order,
            launch_on_boot_if_in_window: true,
            launch_delay_secs: 0,
            notify_on_launch: notify_launch,
            warn_before_launch_secs: warn_launch,
            window_placement: None,
            auto_close: true,
            notify_on_close: true,
            close_graceful_first: true,
            force_close_after_secs: Some(10),
            warn_before_close_mins: 5,
            only_launch_once_per_window: true,
            notes: None,
        }
    }

    #[test]
    fn holiday_mode_pauses_only_work_profile_while_pause_all_pauses_everything() {
        let mut cfg = AppConfig::default();
        cfg.rules = vec![
            sample_rule(
                "work",
                "Email",
                Some("profile-trabalho"),
                ScheduleMode::TimeWindow,
                1,
                false,
                0,
                vec![2],
                "08:00",
                Some("18:00"),
            ),
            sample_rule(
                "personal",
                "Spotify",
                Some("profile-pessoal"),
                ScheduleMode::TimeWindow,
                2,
                false,
                0,
                vec![2],
                "08:00",
                Some("18:00"),
            ),
        ];

        cfg.settings.holiday_mode = true;
        let mut memory = HashMap::new();
        let mut queue = Vec::new();
        let running = HashMap::new();
        let t = local_dt(
            NaiveDate::from_ymd_opt(2026, 12, 29).unwrap(),
            NaiveTime::from_hms_opt(9, 0, 0).unwrap(),
        )
        .unwrap();

        let (acts, _, _, _) =
            evaluate_tick(&cfg, &mut memory, &mut queue, None, &running, t, true);
        assert_eq!(acts.len(), 1);
        match &acts[0] {
            SchedulerAction::Launch { rule_id, .. } => assert_eq!(rule_id, "personal"),
            _ => panic!("expected personal app to launch"),
        }

        cfg.settings.pause_all_mode = true;
        let mut mem2 = HashMap::new();
        let mut q2 = Vec::new();
        let (acts2, _, _, _) =
            evaluate_tick(&cfg, &mut mem2, &mut q2, None, &running, t, true);
        assert!(acts2.is_empty());
    }

    #[test]
    fn sequential_queue_respects_order_and_notification_toggle() {
        let mut cfg = AppConfig::default();
        cfg.settings.launch_gap_secs = 5;
        cfg.rules = vec![
            sample_rule(
                "second",
                "App B",
                None,
                ScheduleMode::AlwaysOnStartup,
                2,
                false, // silenced launch notification
                10,
                vec![1, 2, 3, 4, 5, 6, 7],
                "00:00",
                None,
            ),
            sample_rule(
                "first",
                "App A",
                None,
                ScheduleMode::AlwaysOnStartup,
                1,
                true,
                10,
                vec![1, 2, 3, 4, 5, 6, 7],
                "00:00",
                None,
            ),
        ];

        let mut memory = HashMap::new();
        let mut queue = Vec::new();
        let running = HashMap::new();
        let t0 = local_dt(
            NaiveDate::from_ymd_opt(2026, 12, 29).unwrap(),
            NaiveTime::from_hms_opt(9, 0, 0).unwrap(),
        )
        .unwrap();

        let (acts0, _, _, notifs0) =
            evaluate_tick(&cfg, &mut memory, &mut queue, None, &running, t0, true);
        assert!(acts0.is_empty());
        assert_eq!(notifs0.len(), 1);
        assert_eq!(notifs0[0].rule_id, "first");

        let t1 = t0 + Duration::seconds(11);
        let (acts1, _, _, _) =
            evaluate_tick(&cfg, &mut memory, &mut queue, None, &running, t1, false);
        assert_eq!(acts1.len(), 1);
        assert_eq!(queue.len(), 1);

        // Next tick for "second": notify_on_launch is false, so NO popup notification during gap wait!
        let (acts2, _, _, notifs2) =
            evaluate_tick(&cfg, &mut memory, &mut queue, Some(t1), &running, t1 + Duration::seconds(1), false);
        assert!(acts2.is_empty());
        assert!(notifs2.is_empty());
    }

    #[test]
    fn companion_apps_launch_after_delay_and_close_after_exit_delay() {
        let mut cfg = AppConfig::default();
        cfg.process_triggers = vec![ProcessTriggerRule {
            id: "trig1".into(),
            name: "CS2 Auxiliares".into(),
            enabled: true,
            profile_id: None,
            trigger_process_name: "cs2.exe".into(),
            trigger_executable_path: None,
            companions: vec![CompanionApp {
                id: "comp1".into(),
                name: "Discord".into(),
                enabled: true,
                target: AppTarget::Desktop {
                    path: "C:\\Discord.exe".into(),
                    args: Some("--minimized".into()),
                    working_dir: None,
                    process_name: Some("discord.exe".into()),
                },
                auto_launch: true,
                launch_delay_secs: 5,
                auto_close_on_exit: true,
                close_delay_secs: 10,
                close_graceful_first: true,
                force_close_after_secs: Some(5),
            }],
            notes: None,
        }];

        let mut tmem = HashMap::new();
        let mut trig_run = HashMap::new();
        let mut comp_run = HashMap::new();
        trig_run.insert("trig1".into(), true);
        comp_run.insert("comp1".into(), false);

        let t0 = local_dt(
            NaiveDate::from_ymd_opt(2026, 12, 29).unwrap(),
            NaiveTime::from_hms_opt(20, 0, 0).unwrap(),
        )
        .unwrap();

        // Game starts -> companion scheduled for +5s
        let (acts0, _, pending0) =
            evaluate_process_triggers(&cfg, &mut tmem, &trig_run, &comp_run, t0);
        assert!(acts0.is_empty());
        assert!(pending0);

        // +6s -> companion launches!
        let (acts1, _, _) = evaluate_process_triggers(
            &cfg,
            &mut tmem,
            &trig_run,
            &comp_run,
            t0 + Duration::seconds(6),
        );
        assert_eq!(acts1.len(), 1);
        assert!(matches!(acts1[0], CompanionAction::Launch { .. }));

        // Game exits while companion is running -> scheduled to close in +10s
        trig_run.insert("trig1".into(), false);
        comp_run.insert("comp1".into(), true);
        let t_exit = t0 + Duration::seconds(60);
        let (acts2, _, pending2) =
            evaluate_process_triggers(&cfg, &mut tmem, &trig_run, &comp_run, t_exit);
        assert!(acts2.is_empty());
        assert!(pending2);

        // +11s after exit -> companion closes!
        let (acts3, _, _) = evaluate_process_triggers(
            &cfg,
            &mut tmem,
            &trig_run,
            &comp_run,
            t_exit + Duration::seconds(11),
        );
        assert_eq!(acts3.len(), 1);
        assert!(matches!(acts3[0], CompanionAction::Close { .. }));
    }
}
