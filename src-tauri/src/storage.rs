use crate::models::{ActivityLogEntry, AppConfig};
use std::fs;
use std::path::PathBuf;

const MAX_LOG_ENTRIES: usize = 300;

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
            if cfg.version < 2 {
                // v1 -> v2 migration: mark Trabalho profile to pause in Holiday Mode by default
                for p in &mut cfg.profiles {
                    if p.id == "profile-trabalho"
                        || p.name.to_lowercase().contains("trabalho")
                        || p.name.to_lowercase().contains("work")
                    {
                        p.pause_in_holiday_mode = true;
                    }
                }
                cfg.version = 2;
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
