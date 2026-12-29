use crate::models::{ActivityLogEntry, AppConfig, AppRule, ScheduleMode};
use std::fs;
use std::path::PathBuf;

const MAX_LOG_ENTRIES: usize = 300;

fn parse_time_minutes(hhmm: &str) -> Option<u16> {
    let mut parts = hhmm.trim().split(':');
    let h: u16 = parts.next()?.parse().ok()?;
    let m: u16 = parts.next()?.parse().ok()?;
    if h < 24 && m < 60 {
        Some(h * 60 + m)
    } else {
        None
    }
}

/// Canonical trigger-time slot key:
/// - `(0, 0)`       => AlwaysOnStartup (always runs first on Windows boot)
/// - `(1, minutes)` => TimeWindow / ExactTime grouped by earliest start_time (0..=1440)
/// - `(2, 0)`       => ManualOnly (always after scheduled rules)
/// Rules can only change relative launch_order among peers sharing the exact same trigger slot.
pub fn trigger_slot_key(rule: &AppRule) -> (u8, u16) {
    match rule.schedule_mode {
        ScheduleMode::AlwaysOnStartup => (0, 0),
        ScheduleMode::ManualOnly => (2, 0),
        ScheduleMode::TimeWindow | ScheduleMode::ExactTime => {
            let earliest = rule
                .schedules
                .iter()
                .filter_map(|w| parse_time_minutes(&w.start_time))
                .min()
                .unwrap_or(1440);
            (1, earliest)
        }
    }
}

/// Guarantees chronological trigger-time ordering first, then strict continuous 1..=N launch_order.
pub fn normalize_launch_orders(rules: &mut Vec<AppRule>) {
    rules.sort_by(|a, b| {
        trigger_slot_key(a)
            .cmp(&trigger_slot_key(b))
            .then_with(|| a.launch_order.cmp(&b.launch_order))
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });
    for (idx, rule) in rules.iter_mut().enumerate() {
        rule.launch_order = (idx + 1) as i32;
    }
}

/// Moves a rule to `desired_order` (1-based) strictly clamped within its own trigger-time slot,
/// then re-numbers all rules continuously (1..=N).
pub fn reorder_rule_strict(rules: &mut Vec<AppRule>, rule_id: &str, desired_order: i32) {
    normalize_launch_orders(rules);
    let Some(cur_pos) = rules.iter().position(|r| r.id == rule_id) else {
        return;
    };
    let slot = trigger_slot_key(&rules[cur_pos]);
    let slot_start = rules
        .iter()
        .position(|r| trigger_slot_key(r) == slot)
        .unwrap_or(cur_pos);
    let slot_end = rules
        .iter()
        .rposition(|r| trigger_slot_key(r) == slot)
        .unwrap_or(cur_pos);

    if slot_start == slot_end {
        return;
    }

    let desired_idx = (desired_order.max(1) - 1) as usize;
    let target_idx = desired_idx.clamp(slot_start, slot_end);
    if target_idx == cur_pos {
        return;
    }

    let rule = rules.remove(cur_pos);
    rules.insert(target_idx, rule);
    for (idx, r) in rules.iter_mut().enumerate() {
        r.launch_order = (idx + 1) as i32;
    }
}

pub fn data_dir() -> Result<PathBuf, String> {
    let base = dirs::config_dir()
        .ok_or_else(|| "Não foi possível localizar a pasta de configuração do usuário".to_string())?;
    let dir = base.join("BootFlow");
    if !dir.exists() {
        fs::create_dir_all(&dir).map_err(|e| format!("Falha ao criar pasta de dados: {e}"))?;
    }
    Ok(dir)
}

fn config_path() -> Result<PathBuf, String> {
    Ok(data_dir()?.join("config.json"))
}

fn logs_path() -> Result<PathBuf, String> {
    Ok(data_dir()?.join("activity.json"))
}

pub fn load_config() -> AppConfig {
    let Ok(path) = config_path() else {
        return AppConfig::default();
    };
    if !path.exists() {
        let default_cfg = AppConfig::default();
        let _ = save_config(&default_cfg);
        return default_cfg;
    }
    match fs::read_to_string(&path) {
        Ok(content) => {
            let mut cfg: AppConfig =
                serde_json::from_str(&content).unwrap_or_else(|_| AppConfig::default());
            let mut dirty = false;
            if cfg.version < 2 {
                for p in &mut cfg.profiles {
                    if p.id == "profile-trabalho"
                        || p.name.to_lowercase().contains("trabalho")
                        || p.name.to_lowercase().contains("work")
                    {
                        p.pause_in_holiday_mode = true;
                    }
                }
                cfg.version = 2;
                dirty = true;
            }
            if cfg.version < 4 {
                normalize_launch_orders(&mut cfg.rules);
                cfg.version = 4;
                dirty = true;
            }
            if dirty {
                let _ = save_config(&cfg);
            }
            cfg
        }
        Err(_) => AppConfig::default(),
    }
}

pub fn save_config(config: &AppConfig) -> Result<(), String> {
    let path = config_path()?;
    let tmp = path.with_extension("json.tmp");
    let json = serde_json::to_string_pretty(config)
        .map_err(|e| format!("Erro ao serializar configuração: {e}"))?;
    fs::write(&tmp, json).map_err(|e| format!("Erro ao salvar arquivo temporário: {e}"))?;
    fs::rename(&tmp, &path).map_err(|e| format!("Erro ao atualizar config.json: {e}"))?;
    Ok(())
}

pub fn load_logs() -> Vec<ActivityLogEntry> {
    let Ok(path) = logs_path() else {
        return vec![];
    };
    if !path.exists() {
        return vec![];
    }
    fs::read_to_string(&path)
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

pub fn save_logs(logs: &[ActivityLogEntry]) -> Result<(), String> {
    let path = logs_path()?;
    let tmp = path.with_extension("json.tmp");
    let trimmed = if logs.len() > MAX_LOG_ENTRIES {
        &logs[..MAX_LOG_ENTRIES]
    } else {
        logs
    };
    let json = serde_json::to_string_pretty(trimmed)
        .map_err(|e| format!("Erro ao serializar logs: {e}"))?;
    fs::write(&tmp, json).map_err(|e| format!("Erro ao salvar log temporário: {e}"))?;
    fs::rename(&tmp, &path).map_err(|e| format!("Erro ao atualizar activity.json: {e}"))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{AppTarget, ScheduleMode, ScheduleWindow};

    fn dummy_rule(id: &str, name: &str, order: i32, mode: ScheduleMode, start: Option<&str>) -> AppRule {
        AppRule {
            id: id.to_string(),
            name: name.to_string(),
            enabled: true,
            profile_id: None,
            target: AppTarget::Desktop {
                path: "C:\\a.exe".into(),
                args: None,
                working_dir: None,
                process_name: None,
            },
            schedule_mode: mode,
            schedules: start
                .map(|s| {
                    vec![ScheduleWindow {
                        id: format!("w-{id}"),
                        days: vec![1, 2, 3, 4, 5],
                        start_time: s.to_string(),
                        end_time: None,
                    }]
                })
                .unwrap_or_default(),
            launch_order: order,
            launch_on_boot_if_in_window: true,
            launch_delay_secs: 0,
            notify_on_launch: true,
            warn_before_launch_secs: 0,
            window_placement: None,
            auto_close: false,
            notify_on_close: true,
            close_graceful_first: true,
            force_close_after_secs: None,
            warn_before_close_mins: 5,
            only_launch_once_per_window: true,
            notes: None,
        }
    }

    #[test]
    fn strict_ordering_removes_gaps_and_duplicates_and_shifts_adjacent() {
        let mut rules = vec![
            dummy_rule("a", "Alpha", 10, ScheduleMode::ManualOnly, None),
            dummy_rule("b", "Beta", 10, ScheduleMode::ManualOnly, None),
            dummy_rule("c", "Gamma", 99, ScheduleMode::ManualOnly, None),
        ];
        normalize_launch_orders(&mut rules);
        assert_eq!(
            rules.iter().map(|r| (r.id.as_str(), r.launch_order)).collect::<Vec<_>>(),
            vec![("a", 1), ("b", 2), ("c", 3)]
        );

        // Move "c" to position 1 -> shifts "a" to 2 and "b" to 3 (same slot: ManualOnly)
        reorder_rule_strict(&mut rules, "c", 1);
        assert_eq!(
            rules.iter().map(|r| (r.id.as_str(), r.launch_order)).collect::<Vec<_>>(),
            vec![("c", 1), ("a", 2), ("b", 3)]
        );
    }

    #[test]
    fn time_slot_ordering_enforces_chronology_and_limits_reorder_to_same_time() {
        let mut rules = vec![
            dummy_rule("late", "Evening", 1, ScheduleMode::TimeWindow, Some("19:00")),
            dummy_rule("m2", "Morning B", 2, ScheduleMode::TimeWindow, Some("08:00")),
            dummy_rule("m1", "Morning A", 1, ScheduleMode::TimeWindow, Some("08:00")),
            dummy_rule("boot", "Boot App", 9, ScheduleMode::AlwaysOnStartup, None),
        ];

        normalize_launch_orders(&mut rules);
        assert_eq!(
            rules.iter().map(|r| (r.id.as_str(), r.launch_order)).collect::<Vec<_>>(),
            vec![("boot", 1), ("m1", 2), ("m2", 3), ("late", 4)]
        );

        // Attempting to move "late" (19:00) to position 1 is blocked (alone in 19:00 slot)
        reorder_rule_strict(&mut rules, "late", 1);
        assert_eq!(
            rules.iter().map(|r| (r.id.as_str(), r.launch_order)).collect::<Vec<_>>(),
            vec![("boot", 1), ("m1", 2), ("m2", 3), ("late", 4)]
        );

        // Moving "m2" (08:00) to position 1 clamps inside the 08:00 slot [2..=3] -> swaps ahead of "m1"
        reorder_rule_strict(&mut rules, "m2", 1);
        assert_eq!(
            rules.iter().map(|r| (r.id.as_str(), r.launch_order)).collect::<Vec<_>>(),
            vec![("boot", 1), ("m2", 2), ("m1", 3), ("late", 4)]
        );
    }
}
