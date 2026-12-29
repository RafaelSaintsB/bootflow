use crate::models::{
    AppRule, AppTarget, BrowserInfo, BrowserProfile, InstalledStartApp, MonitorInfo,
    PowerToysInfo, PowerToysWorkspaceItem, StartupEntry, WindowPlacement, WindowPlacementMode,
};
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use sysinfo::{Pid, ProcessesToUpdate, System};

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

const SELF_RUN_NAME: &str = "BootFlow";

/// Splits a Windows registry command string like `"C:\Program Files\Foo\foo.exe" --arg1`
/// into `(executable_path, optional_args)`.
pub fn parse_command_line(cmd: &str) -> (String, Option<String>) {
    let trimmed = cmd.trim();
    if trimmed.is_empty() {
        return (String::new(), None);
    }

    if let Some(rest) = trimmed.strip_prefix('"') {
        if let Some(end_quote) = rest.find('"') {
            let exe = rest[..end_quote].trim().to_string();
            let args = rest[end_quote + 1..].trim();
            return (
                exe,
                if args.is_empty() {
                    None
                } else {
                    Some(args.to_string())
                },
            );
        }
    }

    let lower = trimmed.to_lowercase();
    for ext in [".exe", ".lnk", ".bat", ".cmd", ".msc"] {
        if let Some(pos) = lower.find(ext) {
            let end = pos + ext.len();
            let after = &trimmed[end..];
            if after.is_empty() || after.starts_with(' ') || after.starts_with('\t') {
                let exe = trimmed[..end].trim().to_string();
                let args = after.trim();
                return (
                    exe,
                    if args.is_empty() {
                        None
                    } else {
                        Some(args.to_string())
                    },
                );
            }
        }
    }

    match trimmed.split_once(char::is_whitespace) {
        Some((exe, args)) => (
            exe.trim().to_string(),
            if args.trim().is_empty() {
                None
            } else {
                Some(args.trim().to_string())
            },
        ),
        None => (trimmed.to_string(), None),
    }
}

fn infer_store_process_names(aumid: &str, display_name: &str) -> Vec<String> {
    let lower = format!("{} {}", aumid, display_name).to_lowercase();
    let mut candidates = Vec::new();
    if lower.contains("outlookforwindows") {
        candidates.push("olk.exe".to_string());
    }
    if lower.contains("whatsapp") {
        candidates.push("whatsapp.exe".to_string());
    }
    if lower.contains("msteams") || lower.contains("teams") {
        candidates.push("ms-teams.exe".to_string());
        candidates.push("teams.exe".to_string());
    }
    if lower.contains("spotify") {
        candidates.push("spotify.exe".to_string());
    }
    if lower.contains("telegram") {
        candidates.push("telegram.exe".to_string());
    }
    if lower.contains("slack") {
        candidates.push("slack.exe".to_string());
    }
    if lower.contains("notion") {
        candidates.push("notion.exe".to_string());
    }
    if lower.contains("discord") {
        candidates.push("discord.exe".to_string());
    }
    if lower.contains("todo") {
        candidates.push("todo.exe".to_string());
    }
    if lower.contains("onenote") {
        candidates.push("onenote.exe".to_string());
    }
    if lower.contains("thunderbird") {
        candidates.push("thunderbird.exe".to_string());
    }

    let clean: String = display_name
        .chars()
        .filter(|c| c.is_alphanumeric())
        .collect::<String>()
        .to_lowercase();
    if !clean.is_empty() {
        candidates.push(format!("{clean}.exe"));
    }
    candidates
}

fn normalize_exe_name(name: &str) -> String {
    let trimmed = name.trim().to_lowercase();
    if trimmed.ends_with(".exe") {
        trimmed
    } else if !trimmed.is_empty() {
        format!("{trimmed}.exe")
    } else {
        String::new()
    }
}

fn matching_pids_in_system(sys: &System, rule: &AppRule) -> Vec<Pid> {
    let mut pids = Vec::new();

    match &rule.target {
        AppTarget::Desktop {
            path,
            process_name,
            ..
        } => {
            let mut target_names: HashSet<String> = HashSet::new();
            if let Some(pn) = process_name {
                let norm = normalize_exe_name(pn);
                if !norm.is_empty() {
                    target_names.insert(norm);
                }
            }
            if target_names.is_empty() {
                if let Some(fname) = Path::new(path).file_name().and_then(|s| s.to_str()) {
                    let lower = fname.to_lowercase();
                    if lower.ends_with(".exe") {
                        target_names.insert(lower);
                    }
                }
            }

            let target_path_lower = path.trim().to_lowercase();

            for (pid, proc_) in sys.processes() {
                let pname = proc_.name().to_string_lossy().to_lowercase();
                if target_names.contains(&pname) {
                    pids.push(*pid);
                    continue;
                }
                if let Some(exe) = proc_.exe() {
                    if exe.to_string_lossy().to_lowercase() == target_path_lower {
                        pids.push(*pid);
                    }
                }
            }
        }
        AppTarget::StoreApp {
            app_user_model_id,
            display_name,
            process_name,
        } => {
            let mut target_names: HashSet<String> = HashSet::new();
            if let Some(pn) = process_name {
                let norm = normalize_exe_name(pn);
                if !norm.is_empty() {
                    target_names.insert(norm);
                }
            }
            if target_names.is_empty() {
                for cand in infer_store_process_names(app_user_model_id, display_name) {
                    target_names.insert(cand);
                }
            }

            let pkg_prefix = app_user_model_id
                .split('_')
                .next()
                .unwrap_or("")
                .to_lowercase();

            for (pid, proc_) in sys.processes() {
                let pname = proc_.name().to_string_lossy().to_lowercase();
                if target_names.contains(&pname) {
                    pids.push(*pid);
                    continue;
                }
                if !pkg_prefix.is_empty() && pkg_prefix.len() >= 5 {
                    if let Some(exe) = proc_.exe() {
                        let exe_lower = exe.to_string_lossy().to_lowercase();
                        if exe_lower.contains("windowsapps") && exe_lower.contains(&pkg_prefix) {
                            pids.push(*pid);
                        }
                    }
                }
            }
        }
        AppTarget::WebUrl {
            url,
            app_mode,
            process_name,
            ..
        } => {
            if let Some(pn) = process_name {
                let norm = normalize_exe_name(pn);
                if !norm.is_empty() {
                    for (pid, proc_) in sys.processes() {
                        if proc_.name().to_string_lossy().to_lowercase() == norm {
                            pids.push(*pid);
                        }
                    }
                }
            } else if *app_mode {
                let needle = url.trim().to_lowercase();
                if !needle.is_empty() {
                    for (pid, proc_) in sys.processes() {
                        let cmd_joined = proc_
                            .cmd()
                            .iter()
                            .map(|s| s.to_string_lossy().to_lowercase())
                            .collect::<Vec<_>>()
                            .join(" ");
                        if cmd_joined.contains("--app=") && cmd_joined.contains(&needle) {
                            pids.push(*pid);
                        }
                    }
                }
            }
        }
        AppTarget::PowerToysWorkspace { .. } => {
            // Workspaces launch multiple apps managed by PowerToys itself.
        }
    }

    pids
}

pub fn check_running_rules(rules: &[AppRule]) -> std::collections::HashMap<String, bool> {
    let mut sys = System::new();
    sys.refresh_processes(ProcessesToUpdate::All, true);
    let mut map = std::collections::HashMap::new();
    for rule in rules {
        let running = !matching_pids_in_system(&sys, rule).is_empty();
        map.insert(rule.id.clone(), running);
    }
    map
}

#[cfg(windows)]
fn shell_open(target: &str, args: Option<&str>, working_dir: Option<&str>) -> Result<(), String> {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::UI::Shell::ShellExecuteW;
    use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

    fn to_wide(s: &str) -> Vec<u16> {
        OsStr::new(s).encode_wide().chain(Some(0)).collect()
    }

    let op = to_wide("open");
    let file = to_wide(target);
    let params = args.map(to_wide);
    let dir = working_dir.map(to_wide);

    let res = unsafe {
        ShellExecuteW(
            std::ptr::null_mut(),
            op.as_ptr(),
            file.as_ptr(),
            params.as_ref().map_or(std::ptr::null(), |v| v.as_ptr()),
            dir.as_ref().map_or(std::ptr::null(), |v| v.as_ptr()),
            SW_SHOWNORMAL,
        )
    };

    if (res as isize) <= 32 {
        Err(format!(
            "Falha ao abrir '{}' (código Windows {})",
            target, res as isize
        ))
    } else {
        Ok(())
    }
}

#[cfg(not(windows))]
fn shell_open(_target: &str, _args: Option<&str>, _working_dir: Option<&str>) -> Result<(), String> {
    Err("Suportado apenas no Windows".to_string())
}

pub fn launch_rule(rule: &AppRule) -> Result<String, String> {
    match &rule.target {
        AppTarget::Desktop {
            path,
            args,
            working_dir,
            ..
        } => {
            let trimmed = path.trim();
            if trimmed.is_empty() {
                return Err("Caminho do executável está vazio".to_string());
            }

            let lower = trimmed.to_lowercase();
            let wd = working_dir
                .as_deref()
                .filter(|s| !s.trim().is_empty())
                .or_else(|| Path::new(trimmed).parent().and_then(|p| p.to_str()));

            if lower.ends_with(".exe") {
                #[cfg(windows)]
                {
                    let mut cmd = Command::new(trimmed);
                    if let Some(a) = args.as_deref().filter(|s| !s.trim().is_empty()) {
                        cmd.raw_arg(a);
                    }
                    if let Some(dir) = wd {
                        if Path::new(dir).exists() {
                            cmd.current_dir(dir);
                        }
                    }
                    cmd.spawn()
                        .map_err(|e| format!("Erro ao iniciar '{}': {e}", trimmed))?;
                    Ok(format!("Iniciado: {trimmed}"))
                }
                #[cfg(not(windows))]
                {
                    Err("Suportado apenas no Windows".to_string())
                }
            } else {
                shell_open(trimmed, args.as_deref(), wd)?;
                Ok(format!("Aberto via Windows Shell: {trimmed}"))
            }
        }
        AppTarget::StoreApp {
            app_user_model_id,
            display_name,
            ..
        } => {
            let aumid = app_user_model_id.trim();
            if aumid.is_empty() {
                return Err("AppID da Microsoft Store está vazio".to_string());
            }
            let target = format!("shell:AppsFolder\\{aumid}");
            #[cfg(windows)]
            {
                Command::new("explorer.exe")
                    .arg(&target)
                    .spawn()
                    .map_err(|e| format!("Erro ao abrir app da Store '{display_name}': {e}"))?;
                Ok(format!("App da Store iniciado: {display_name}"))
            }
            #[cfg(not(windows))]
            {
                Err("Suportado apenas no Windows".to_string())
            }
        }
        AppTarget::WebUrl {
            url,
            browser_path,
            browser_profile,
            app_mode,
            ..
        } => {
            let clean_url = url.trim();
            if clean_url.is_empty() {
                return Err("URL está vazia".to_string());
            }

            if let Some(bp) = browser_path.as_deref().filter(|s| !s.trim().is_empty()) {
                let mut cmd = Command::new(bp);
                let is_firefox = bp.to_lowercase().contains("firefox");

                if let Some(prof) = browser_profile.as_deref().filter(|s| !s.trim().is_empty()) {
                    if is_firefox {
                        cmd.arg("-P").arg(prof);
                    } else {
                        cmd.arg(format!("--profile-directory={prof}"));
                    }
                }

                if *app_mode && !is_firefox {
                    cmd.arg(format!("--app={clean_url}"));
                } else {
                    cmd.arg(clean_url);
                }

                cmd.spawn()
                    .map_err(|e| format!("Erro ao abrir navegador '{bp}': {e}"))?;
                Ok(format!("URL aberta no navegador: {clean_url}"))
            } else {
                shell_open(clean_url, None, None)?;
                Ok(format!("URL aberta no navegador padrão: {clean_url}"))
            }
        }
        AppTarget::PowerToysWorkspace {
            workspace_id,
            workspace_name,
        } => {
            let pt = get_powertoys_info();
            let launcher = pt.launcher_path.ok_or_else(|| {
                "PowerToys Workspaces não encontrado. Verifique se o Microsoft PowerToys está instalado."
                    .to_string()
            })?;
            let id_clean = workspace_id.trim();
            if id_clean.is_empty() {
                return Err("ID do PowerToys Workspace está vazio".to_string());
            }
            Command::new(&launcher)
                .arg(id_clean)
                .arg("1")
                .spawn()
                .map_err(|e| {
                    format!("Erro ao abrir PowerToys Workspace '{workspace_name}': {e}")
                })?;
            Ok(format!("PowerToys Workspace iniciado: {workspace_name}"))
        }
    }
}

// =============================================================================
// Win32 Multi-Monitor & Window Positioning
// =============================================================================

#[cfg(windows)]
pub fn list_monitors() -> Vec<MonitorInfo> {
    use windows_sys::Win32::Foundation::{BOOL, LPARAM, RECT};
    use windows_sys::Win32::Graphics::Gdi::{
        EnumDisplayMonitors, GetMonitorInfoW, HDC, HMONITOR, MONITORINFO,
    };

    const MONITORINFOF_PRIMARY: u32 = 1;

    unsafe extern "system" fn enum_monitor(
        hmon: HMONITOR,
        _hdc: HDC,
        _rect: *mut RECT,
        lparam: LPARAM,
    ) -> BOOL {
        let list = &mut *(lparam as *mut Vec<MonitorInfo>);
        let mut info: MONITORINFO = std::mem::zeroed();
        info.cbSize = std::mem::size_of::<MONITORINFO>() as u32;
        if GetMonitorInfoW(hmon, &mut info) != 0 {
            let is_primary = (info.dwFlags & MONITORINFOF_PRIMARY) != 0;
            let width = info.rcMonitor.right - info.rcMonitor.left;
            let height = info.rcMonitor.bottom - info.rcMonitor.top;
            let work_left = info.rcWork.left;
            let work_top = info.rcWork.top;
            let work_width = info.rcWork.right - info.rcWork.left;
            let work_height = info.rcWork.bottom - info.rcWork.top;
            let idx = list.len() as u32;
            list.push(MonitorInfo {
                index: idx,
                name: if is_primary {
                    format!("Monitor {} (Principal · {}×{})", idx + 1, width, height)
                } else {
                    format!("Monitor {} ({}×{})", idx + 1, width, height)
                },
                width,
                height,
                work_left,
                work_top,
                work_width,
                work_height,
                is_primary,
            });
        }
        1
    }

    let mut monitors: Vec<MonitorInfo> = Vec::new();
    unsafe {
        EnumDisplayMonitors(
            std::ptr::null_mut(),
            std::ptr::null(),
            Some(enum_monitor),
            &mut monitors as *mut Vec<MonitorInfo> as LPARAM,
        );
    }
    // Sort so primary is first, then re-index cleanly
    monitors.sort_by(|a, b| b.is_primary.cmp(&a.is_primary).then(a.work_left.cmp(&b.work_left)));
    for (i, m) in monitors.iter_mut().enumerate() {
        m.index = i as u32;
        m.name = if m.is_primary {
            format!("Monitor {} (Principal · {}×{})", i + 1, m.width, m.height)
        } else {
            format!("Monitor {} ({}×{})", i + 1, m.width, m.height)
        };
    }
    monitors
}

#[cfg(not(windows))]
pub fn list_monitors() -> Vec<MonitorInfo> {
    vec![]
}

#[cfg(windows)]
fn apply_placement_to_pids(target_pids: &HashSet<u32>, placement: &WindowPlacement) -> usize {
    use windows_sys::Win32::Foundation::{BOOL, HWND, LPARAM};
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetWindow, GetWindowThreadProcessId, IsWindowVisible, SetWindowPos,
        ShowWindow, GW_OWNER, SWP_NOACTIVATE, SWP_NOZORDER, SWP_SHOWWINDOW, SW_MAXIMIZE,
        SW_MINIMIZE, SW_RESTORE,
    };

    if placement.mode == WindowPlacementMode::None {
        return 0;
    }

    let monitors = list_monitors();
    let mon = placement
        .monitor_index
        .and_then(|idx| monitors.iter().find(|m| m.index == idx))
        .or_else(|| monitors.iter().find(|m| m.is_primary))
        .or_else(|| monitors.first());

    let Some(m) = mon else {
        return 0;
    };

    let (x, y, w, h) = match placement.mode {
        WindowPlacementMode::LeftHalf => (m.work_left, m.work_top, m.work_width / 2, m.work_height),
        WindowPlacementMode::RightHalf => (
            m.work_left + m.work_width / 2,
            m.work_top,
            m.work_width / 2,
            m.work_height,
        ),
        WindowPlacementMode::TopHalf => (m.work_left, m.work_top, m.work_width, m.work_height / 2),
        WindowPlacementMode::BottomHalf => (
            m.work_left,
            m.work_top + m.work_height / 2,
            m.work_width,
            m.work_height / 2,
        ),
        WindowPlacementMode::TopLeft => (
            m.work_left,
            m.work_top,
            m.work_width / 2,
            m.work_height / 2,
        ),
        WindowPlacementMode::TopRight => (
            m.work_left + m.work_width / 2,
            m.work_top,
            m.work_width / 2,
            m.work_height / 2,
        ),
        WindowPlacementMode::BottomLeft => (
            m.work_left,
            m.work_top + m.work_height / 2,
            m.work_width / 2,
            m.work_height / 2,
        ),
        WindowPlacementMode::BottomRight => (
            m.work_left + m.work_width / 2,
            m.work_top + m.work_height / 2,
            m.work_width / 2,
            m.work_height / 2,
        ),
        WindowPlacementMode::Center => {
            let cw = (m.work_width as f64 * 0.72) as i32;
            let ch = (m.work_height as f64 * 0.78) as i32;
            (
                m.work_left + (m.work_width - cw) / 2,
                m.work_top + (m.work_height - ch) / 2,
                cw,
                ch,
            )
        }
        WindowPlacementMode::Custom => (
            m.work_left + placement.x.unwrap_or(0),
            m.work_top + placement.y.unwrap_or(0),
            placement.width.unwrap_or(1024).max(320),
            placement.height.unwrap_or(720).max(240),
        ),
        WindowPlacementMode::Maximized | WindowPlacementMode::Minimized => {
            (m.work_left + 40, m.work_top + 40, m.work_width - 80, m.work_height - 80)
        }
        WindowPlacementMode::None => return 0,
    };

    struct Ctx<'a> {
        pids: &'a HashSet<u32>,
        mode: &'a WindowPlacementMode,
        x: i32,
        y: i32,
        w: i32,
        h: i32,
        moved: usize,
    }

    unsafe extern "system" fn enum_proc(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let ctx = &mut *(lparam as *mut Ctx);
        let mut pid: u32 = 0;
        GetWindowThreadProcessId(hwnd, &mut pid);
        if pid != 0
            && ctx.pids.contains(&pid)
            && IsWindowVisible(hwnd) != 0
            && GetWindow(hwnd, GW_OWNER).is_null()
        {
            match ctx.mode {
                WindowPlacementMode::Maximized => {
                    ShowWindow(hwnd, SW_RESTORE);
                    SetWindowPos(
                        hwnd,
                        std::ptr::null_mut(),
                        ctx.x,
                        ctx.y,
                        ctx.w,
                        ctx.h,
                        SWP_NOZORDER | SWP_NOACTIVATE,
                    );
                    ShowWindow(hwnd, SW_MAXIMIZE);
                }
                WindowPlacementMode::Minimized => {
                    ShowWindow(hwnd, SW_MINIMIZE);
                }
                _ => {
                    ShowWindow(hwnd, SW_RESTORE);
                    SetWindowPos(
                        hwnd,
                        std::ptr::null_mut(),
                        ctx.x,
                        ctx.y,
                        ctx.w,
                        ctx.h,
                        SWP_NOZORDER | SWP_SHOWWINDOW,
                    );
                }
            }
            ctx.moved += 1;
        }
        1
    }

    let mut ctx = Ctx {
        pids: target_pids,
        mode: &placement.mode,
        x,
        y,
        w,
        h,
        moved: 0,
    };
    unsafe {
        EnumWindows(Some(enum_proc), &mut ctx as *mut Ctx as LPARAM);
    }
    ctx.moved
}

#[cfg(not(windows))]
fn apply_placement_to_pids(_target_pids: &HashSet<u32>, _placement: &WindowPlacement) -> usize {
    0
}

/// Waits up to 15 seconds for the launched rule's main visible window to appear,
/// then applies the configured Win32 window placement.
pub async fn apply_window_placement_after_launch(rule: AppRule) {
    let Some(placement) = rule.window_placement.clone() else {
        return;
    };
    if placement.mode == WindowPlacementMode::None {
        return;
    }
    if matches!(rule.target, AppTarget::PowerToysWorkspace { .. }) {
        return;
    }

    for attempt in 0..30 {
        tokio::time::sleep(std::time::Duration::from_millis(if attempt == 0 {
            900
        } else {
            500
        }))
        .await;

        let rule_clone = rule.clone();
        let placement_clone = placement.clone();
        let moved = tokio::task::spawn_blocking(move || {
            let mut sys = System::new();
            sys.refresh_processes(ProcessesToUpdate::All, true);
            let pids = matching_pids_in_system(&sys, &rule_clone);
            if pids.is_empty() {
                return 0;
            }
            let pid_set: HashSet<u32> = pids.into_iter().map(|p| p.as_u32()).collect();
            apply_placement_to_pids(&pid_set, &placement_clone)
        })
        .await
        .unwrap_or(0);

        if moved > 0 {
            break;
        }
    }
}

// =============================================================================
// PowerToys Workspaces Integration
// =============================================================================

pub fn get_powertoys_info() -> PowerToysInfo {
    let program_files =
        std::env::var("ProgramFiles").unwrap_or_else(|_| "C:\\Program Files".to_string());
    let local_app = std::env::var("LOCALAPPDATA").unwrap_or_default();

    let launcher_candidates = [
        format!("{program_files}\\PowerToys\\PowerToys.WorkspacesLauncher.exe"),
        format!("{local_app}\\PowerToys\\PowerToys.WorkspacesLauncher.exe"),
    ];
    let editor_candidates = [
        format!("{program_files}\\PowerToys\\PowerToys.WorkspacesEditor.exe"),
        format!("{local_app}\\PowerToys\\PowerToys.WorkspacesEditor.exe"),
    ];

    let launcher_path = launcher_candidates
        .into_iter()
        .find(|p| Path::new(p).exists());
    let editor_path = editor_candidates
        .into_iter()
        .find(|p| Path::new(p).exists());

    let installed = launcher_path.is_some();
    let mut workspaces = Vec::new();

    if !local_app.is_empty() {
        let ws_json = PathBuf::from(&local_app)
            .join("Microsoft")
            .join("PowerToys")
            .join("Workspaces")
            .join("workspaces.json");
        if let Ok(content) = fs::read_to_string(&ws_json) {
            if let Ok(val) = serde_json::from_str::<serde_json::Value>(&content) {
                if let Some(arr) = val.get("workspaces").and_then(|v| v.as_array()) {
                    for item in arr {
                        let id = item
                            .get("id")
                            .and_then(|v| v.as_str())
                            .unwrap_or("")
                            .trim()
                            .to_string();
                        let name = item
                            .get("name")
                            .and_then(|v| v.as_str())
                            .unwrap_or("")
                            .trim()
                            .to_string();
                        let app_count = item
                            .get("applications")
                            .and_then(|v| v.as_array())
                            .map(|a| a.len())
                            .unwrap_or(0);
                        if !id.is_empty() && !name.is_empty() {
                            workspaces.push(PowerToysWorkspaceItem {
                                id,
                                name,
                                app_count,
                            });
                        }
                    }
                }
            }
        }
    }

    workspaces.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));

    PowerToysInfo {
        installed,
        launcher_path,
        editor_path,
        workspaces,
    }
}

pub fn open_powertoys_workspaces_editor() -> Result<(), String> {
    let pt = get_powertoys_info();
    let editor = pt.editor_path.ok_or_else(|| {
        "PowerToys Workspaces Editor não encontrado. Instale o Microsoft PowerToys.".to_string()
    })?;
    Command::new(&editor)
        .spawn()
        .map_err(|e| format!("Falha ao abrir PowerToys Workspaces Editor: {e}"))?;
    Ok(())
}

// =============================================================================
// Graceful + Optional Force Close
// =============================================================================

#[cfg(windows)]
fn send_wm_close_to_pids(target_pids: &HashSet<u32>) -> usize {
    use windows_sys::Win32::Foundation::{BOOL, HWND, LPARAM};
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetWindowThreadProcessId, IsWindowVisible, PostMessageW, WM_CLOSE,
    };

    struct Ctx<'a> {
        pids: &'a HashSet<u32>,
        sent: usize,
    }

    unsafe extern "system" fn enum_proc(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let ctx = &mut *(lparam as *mut Ctx);
        let mut pid: u32 = 0;
        GetWindowThreadProcessId(hwnd, &mut pid);
        if pid != 0 && ctx.pids.contains(&pid) && IsWindowVisible(hwnd) != 0 {
            PostMessageW(hwnd, WM_CLOSE, 0, 0);
            ctx.sent += 1;
        }
        1
    }

    let mut ctx = Ctx {
        pids: target_pids,
        sent: 0,
    };
    unsafe {
        EnumWindows(Some(enum_proc), &mut ctx as *mut Ctx as LPARAM);
    }
    ctx.sent
}

#[cfg(not(windows))]
fn send_wm_close_to_pids(_target_pids: &HashSet<u32>) -> usize {
    0
}

pub async fn close_rule(rule: &AppRule) -> Result<String, String> {
    let mut sys = System::new();
    sys.refresh_processes(ProcessesToUpdate::All, true);
    let pids = matching_pids_in_system(&sys, rule);

    if pids.is_empty() {
        return Ok("Processo já não estava em execução".to_string());
    }

    let pid_set: HashSet<u32> = pids.iter().map(|p| p.as_u32()).collect();
    let mut graceful_sent = 0;

    if rule.close_graceful_first {
        graceful_sent = send_wm_close_to_pids(&pid_set);
        let wait_secs = rule.force_close_after_secs.unwrap_or(5).min(60);
        if wait_secs > 0 {
            for _ in 0..(wait_secs * 2) {
                tokio::time::sleep(std::time::Duration::from_millis(500)).await;
                sys.refresh_processes(ProcessesToUpdate::All, true);
                if matching_pids_in_system(&sys, rule).is_empty() {
                    return Ok(format!(
                        "Encerrado suavemente ({graceful_sent} janela(s) fechada(s))"
                    ));
                }
            }
        }
    }

    if !rule.close_graceful_first || rule.force_close_after_secs.is_some() {
        sys.refresh_processes(ProcessesToUpdate::All, true);
        let remaining = matching_pids_in_system(&sys, rule);
        let mut killed = 0;
        for pid in remaining {
            if let Some(proc_) = sys.process(pid) {
                if proc_.kill() {
                    killed += 1;
                }
            }
        }
        if killed > 0 {
            return Ok(format!("Encerrado ({killed} processo(s) finalizado(s))"));
        }
    }

    Ok(format!(
        "Sinal de fechamento enviado ({graceful_sent} janela(s))"
    ))
}

// =============================================================================
// Self Auto-Start (HKCU\Software\Microsoft\Windows\CurrentVersion\Run)
// =============================================================================

#[cfg(windows)]
pub fn set_self_autostart(enabled: bool, start_minimized: bool) -> Result<(), String> {
    use winreg::enums::*;
    use winreg::RegKey;

    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let (key, _) = hkcu
        .create_subkey("Software\\Microsoft\\Windows\\CurrentVersion\\Run")
        .map_err(|e| format!("Falha ao abrir Registro do Windows: {e}"))?;

    if enabled {
        let exe = std::env::current_exe()
            .map_err(|e| format!("Não foi possível obter caminho do executável: {e}"))?;
        let val = if start_minimized {
            format!("\"{}\" --minimized", exe.display())
        } else {
            format!("\"{}\"", exe.display())
        };
        key.set_value(SELF_RUN_NAME, &val)
            .map_err(|e| format!("Falha ao registrar inicialização automática: {e}"))?;
    } else {
        let _ = key.delete_value(SELF_RUN_NAME);
    }
    Ok(())
}

#[cfg(not(windows))]
pub fn set_self_autostart(_enabled: bool, _start_minimized: bool) -> Result<(), String> {
    Ok(())
}

// =============================================================================
// Windows Startup Scanner & Toggle
// =============================================================================

#[cfg(windows)]
fn is_startup_approved_enabled(root: winreg::HKEY, subkey: &str, name: &str) -> bool {
    use winreg::enums::*;
    use winreg::RegKey;

    let predef = RegKey::predef(root);
    if let Ok(key) = predef.open_subkey_with_flags(subkey, KEY_READ) {
        if let Ok(val) = key.get_raw_value(name) {
            if let Some(first) = val.bytes.first() {
                return first % 2 == 0;
            }
        }
    }
    true
}

#[cfg(windows)]
fn set_startup_approved_state(
    root: winreg::HKEY,
    subkey: &str,
    name: &str,
    enabled: bool,
) -> Result<(), String> {
    use winreg::enums::*;
    use winreg::{RegKey, RegValue};

    let predef = RegKey::predef(root);
    let (key, _) = predef
        .create_subkey(subkey)
        .map_err(|e| format!("Sem permissão para alterar StartupApproved: {e}"))?;

    let bytes: Vec<u8> = if enabled {
        vec![0x02, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]
    } else {
        vec![0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]
    };

    let reg_val = RegValue {
        bytes,
        vtype: REG_BINARY,
    };

    key.set_raw_value(name, &reg_val)
        .map_err(|e| format!("Erro ao gravar estado no Registro: {e}"))?;
    Ok(())
}

fn disabled_shortcuts_dir() -> Result<PathBuf, String> {
    let dir = crate::storage::data_dir()?.join("disabled-startup-shortcuts");
    if !dir.exists() {
        fs::create_dir_all(&dir)
            .map_err(|e| format!("Falha ao criar pasta de backup de atalhos: {e}"))?;
    }
    Ok(dir)
}

fn user_startup_folder() -> Option<PathBuf> {
    dirs::config_dir().map(|d| {
        d.join("Microsoft")
            .join("Windows")
            .join("Start Menu")
            .join("Programs")
            .join("Startup")
    })
}

fn common_startup_folder() -> PathBuf {
    PathBuf::from(
        std::env::var("ProgramData").unwrap_or_else(|_| "C:\\ProgramData".to_string()),
    )
    .join("Microsoft")
    .join("Windows")
    .join("Start Menu")
    .join("Programs")
    .join("Startup")
}

pub fn scan_windows_startup(existing_rules: &[AppRule]) -> Vec<StartupEntry> {
    let mut entries = Vec::new();

    let imported_paths: HashSet<String> = existing_rules
        .iter()
        .filter_map(|r| match &r.target {
            AppTarget::Desktop { path, .. } => Some(path.trim().to_lowercase()),
            _ => None,
        })
        .collect();

    #[cfg(windows)]
    {
        use winreg::enums::*;
        use winreg::RegKey;

        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        if let Ok(run_key) = hkcu.open_subkey_with_flags(
            "Software\\Microsoft\\Windows\\CurrentVersion\\Run",
            KEY_READ,
        ) {
            for item in run_key.enum_values().flatten() {
                let (name, val) = item;
                if name.eq_ignore_ascii_case(SELF_RUN_NAME) {
                    continue;
                }
                let cmd = val.to_string();
                let (exe, args) = parse_command_line(&cmd);
                let enabled = is_startup_approved_enabled(
                    HKEY_CURRENT_USER,
                    "Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run",
                    &name,
                );
                let already_imported = imported_paths.contains(&exe.to_lowercase());
                entries.push(StartupEntry {
                    id: format!("hkcu_run::{name}"),
                    name,
                    command: cmd,
                    executable_path: exe,
                    args,
                    source: "hkcu_run".to_string(),
                    source_label: "Registro (Usuário)".to_string(),
                    enabled,
                    can_toggle: true,
                    already_imported,
                });
            }
        }

        let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
        if let Ok(run_key) = hklm.open_subkey_with_flags(
            "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run",
            KEY_READ,
        ) {
            for item in run_key.enum_values().flatten() {
                let (name, val) = item;
                let cmd = val.to_string();
                let (exe, args) = parse_command_line(&cmd);
                let enabled = is_startup_approved_enabled(
                    HKEY_LOCAL_MACHINE,
                    "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run",
                    &name,
                );
                let already_imported = imported_paths.contains(&exe.to_lowercase());
                entries.push(StartupEntry {
                    id: format!("hklm_run::{name}"),
                    name,
                    command: cmd,
                    executable_path: exe,
                    args,
                    source: "hklm_run".to_string(),
                    source_label: "Registro (Sistema)".to_string(),
                    enabled,
                    can_toggle: false,
                    already_imported,
                });
            }
        }
    }

    if let Some(folder) = user_startup_folder() {
        if let Ok(read_dir) = fs::read_dir(&folder) {
            for entry in read_dir.flatten() {
                let path = entry.path();
                if path.is_file() {
                    let fname = entry.file_name().to_string_lossy().to_string();
                    if fname.eq_ignore_ascii_case("desktop.ini") {
                        continue;
                    }
                    let path_str = path.to_string_lossy().to_string();
                    let name = path
                        .file_stem()
                        .map(|s| s.to_string_lossy().to_string())
                        .unwrap_or_else(|| fname.clone());
                    let already_imported = imported_paths.contains(&path_str.to_lowercase());
                    entries.push(StartupEntry {
                        id: format!("user_startup_folder::{fname}"),
                        name,
                        command: path_str.clone(),
                        executable_path: path_str,
                        args: None,
                        source: "user_startup_folder".to_string(),
                        source_label: "Pasta Inicializar (Usuário)".to_string(),
                        enabled: true,
                        can_toggle: true,
                        already_imported,
                    });
                }
            }
        }
    }

    if let Ok(backup_dir) = disabled_shortcuts_dir() {
        if let Ok(read_dir) = fs::read_dir(&backup_dir) {
            for entry in read_dir.flatten() {
                let path = entry.path();
                if path.is_file() {
                    let fname = entry.file_name().to_string_lossy().to_string();
                    let path_str = path.to_string_lossy().to_string();
                    let name = path
                        .file_stem()
                        .map(|s| s.to_string_lossy().to_string())
                        .unwrap_or_else(|| fname.clone());
                    let already_imported = imported_paths.contains(&path_str.to_lowercase());
                    entries.push(StartupEntry {
                        id: format!("user_startup_folder::{fname}"),
                        name,
                        command: path_str.clone(),
                        executable_path: path_str,
                        args: None,
                        source: "user_startup_folder".to_string(),
                        source_label: "Pasta Inicializar (Desativado)".to_string(),
                        enabled: false,
                        can_toggle: true,
                        already_imported,
                    });
                }
            }
        }
    }

    let common = common_startup_folder();
    if let Ok(read_dir) = fs::read_dir(&common) {
        for entry in read_dir.flatten() {
            let path = entry.path();
            if path.is_file() {
                let fname = entry.file_name().to_string_lossy().to_string();
                if fname.eq_ignore_ascii_case("desktop.ini") {
                    continue;
                }
                let path_str = path.to_string_lossy().to_string();
                let name = path
                    .file_stem()
                    .map(|s| s.to_string_lossy().to_string())
                    .unwrap_or_else(|| fname.clone());
                let already_imported = imported_paths.contains(&path_str.to_lowercase());
                entries.push(StartupEntry {
                    id: format!("common_startup_folder::{fname}"),
                    name,
                    command: path_str.clone(),
                    executable_path: path_str,
                    args: None,
                    source: "common_startup_folder".to_string(),
                    source_label: "Pasta Inicializar (Todos os usuários)".to_string(),
                    enabled: true,
                    can_toggle: false,
                    already_imported,
                });
            }
        }
    }

    entries.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    entries
}

pub fn toggle_windows_startup_entry(entry_id: &str, enabled: bool) -> Result<(), String> {
    let Some((source, key_name)) = entry_id.split_once("::") else {
        return Err("Identificador de entrada inválido".to_string());
    };

    match source {
        "hkcu_run" => {
            #[cfg(windows)]
            {
                use winreg::enums::HKEY_CURRENT_USER;
                set_startup_approved_state(
                    HKEY_CURRENT_USER,
                    "Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run",
                    key_name,
                    enabled,
                )
            }
            #[cfg(not(windows))]
            {
                Err("Suportado apenas no Windows".to_string())
            }
        }
        "user_startup_folder" => {
            let folder = user_startup_folder()
                .ok_or_else(|| "Pasta Inicializar do usuário não encontrada".to_string())?;
            let backup = disabled_shortcuts_dir()?;
            let active_path = folder.join(key_name);
            let backup_path = backup.join(key_name);

            if enabled {
                if backup_path.exists() {
                    fs::rename(&backup_path, &active_path)
                        .map_err(|e| format!("Falha ao restaurar atalho: {e}"))?;
                }
            } else if active_path.exists() {
                fs::rename(&active_path, &backup_path)
                    .map_err(|e| format!("Falha ao mover atalho para backup: {e}"))?;
            }
            Ok(())
        }
        _ => Err(
            "Esta entrada pertence ao sistema (HKLM/Todos os usuários) e requer privilégios de Administrador ou alteração pelo Gerenciador de Tarefas."
                .to_string(),
        ),
    }
}

// =============================================================================
// Microsoft Store / Start Menu Apps Discovery
// =============================================================================

pub fn list_start_apps() -> Result<Vec<InstalledStartApp>, String> {
    #[cfg(windows)]
    {
        let script = "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; Get-StartApps | Select-Object Name, AppID | ConvertTo-Json -Compress";
        let output = Command::new("powershell")
            .args(["-NoProfile", "-NonInteractive", "-Command", script])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .map_err(|e| format!("Erro ao consultar apps instalados: {e}"))?;

        if !output.status.success() {
            let err = String::from_utf8_lossy(&output.stderr);
            return Err(format!("Falha ao listar apps do Windows: {err}"));
        }

        let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
        if stdout.is_empty() {
            return Ok(vec![]);
        }

        #[derive(serde::Deserialize)]
        struct RawStartApp {
            #[serde(rename = "Name")]
            name: Option<String>,
            #[serde(rename = "AppID")]
            app_id: Option<String>,
        }

        let raw_list: Vec<RawStartApp> = if stdout.starts_with('[') {
            serde_json::from_str(&stdout)
                .map_err(|e| format!("Erro ao interpretar lista de apps: {e}"))?
        } else {
            let single: RawStartApp = serde_json::from_str(&stdout)
                .map_err(|e| format!("Erro ao interpretar app: {e}"))?;
            vec![single]
        };

        let mut seen = HashSet::new();
        let mut apps: Vec<InstalledStartApp> = raw_list
            .into_iter()
            .filter_map(|r| {
                let name = r.name?.trim().to_string();
                let app_id = r.app_id?.trim().to_string();
                if name.is_empty() || app_id.is_empty() || !seen.insert(app_id.clone()) {
                    return None;
                }
                let is_store_app = app_id.contains('!');
                Some(InstalledStartApp {
                    name,
                    app_id,
                    is_store_app,
                })
            })
            .collect();

        apps.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
        Ok(apps)
    }

    #[cfg(not(windows))]
    {
        Ok(vec![])
    }
}

// =============================================================================
// Installed Browsers & Profiles Discovery
// =============================================================================

fn read_chromium_profiles(user_data_dir: &Path) -> Vec<BrowserProfile> {
    let local_state = user_data_dir.join("Local State");
    let Ok(content) = fs::read_to_string(&local_state) else {
        return vec![];
    };
    let Ok(json) = serde_json::from_str::<serde_json::Value>(&content) else {
        return vec![];
    };

    let mut profiles = Vec::new();
    if let Some(info_cache) = json
        .get("profile")
        .and_then(|p| p.get("info_cache"))
        .and_then(|c| c.as_object())
    {
        for (dir_name, val) in info_cache {
            let display = val
                .get("name")
                .and_then(|n| n.as_str())
                .map(|s| s.to_string())
                .unwrap_or_else(|| dir_name.clone());
            let user_email = val
                .get("user_name")
                .and_then(|u| u.as_str())
                .filter(|s| !s.is_empty());
            let label = match user_email {
                Some(email) => format!("{display} ({email})"),
                None => display,
            };
            profiles.push(BrowserProfile {
                directory: dir_name.clone(),
                display_name: label,
            });
        }
    }

    profiles.sort_by(|a, b| a.display_name.to_lowercase().cmp(&b.display_name.to_lowercase()));
    profiles
}

pub fn list_browsers() -> Vec<BrowserInfo> {
    let local_app = std::env::var("LOCALAPPDATA").unwrap_or_default();
    let program_files =
        std::env::var("ProgramFiles").unwrap_or_else(|_| "C:\\Program Files".into());
    let program_files_x86 =
        std::env::var("ProgramFiles(x86)").unwrap_or_else(|_| "C:\\Program Files (x86)".into());

    let candidates: Vec<(&str, Vec<String>, Option<PathBuf>, bool)> = vec![
        (
            "Microsoft Edge",
            vec![
                format!("{program_files_x86}\\Microsoft\\Edge\\Application\\msedge.exe"),
                format!("{program_files}\\Microsoft\\Edge\\Application\\msedge.exe"),
            ],
            Some(PathBuf::from(&local_app).join("Microsoft\\Edge\\User Data")),
            true,
        ),
        (
            "Google Chrome",
            vec![
                format!("{program_files}\\Google\\Chrome\\Application\\chrome.exe"),
                format!("{program_files_x86}\\Google\\Chrome\\Application\\chrome.exe"),
                format!("{local_app}\\Google\\Chrome\\Application\\chrome.exe"),
            ],
            Some(PathBuf::from(&local_app).join("Google\\Chrome\\User Data")),
            true,
        ),
        (
            "Brave",
            vec![
                format!("{program_files}\\BraveSoftware\\Brave-Browser\\Application\\brave.exe"),
                format!("{local_app}\\BraveSoftware\\Brave-Browser\\Application\\brave.exe"),
            ],
            Some(PathBuf::from(&local_app).join("BraveSoftware\\Brave-Browser\\User Data")),
            true,
        ),
        (
            "Vivaldi",
            vec![
                format!("{local_app}\\Vivaldi\\Application\\vivaldi.exe"),
                format!("{program_files}\\Vivaldi\\Application\\vivaldi.exe"),
            ],
            Some(PathBuf::from(&local_app).join("Vivaldi\\User Data")),
            true,
        ),
        (
            "Mozilla Firefox",
            vec![
                format!("{program_files}\\Mozilla Firefox\\firefox.exe"),
                format!("{program_files_x86}\\Mozilla Firefox\\firefox.exe"),
            ],
            None,
            false,
        ),
    ];

    let mut found = Vec::new();
    for (name, paths, user_data, supports_profiles) in candidates {
        if let Some(exe) = paths.into_iter().find(|p| Path::new(p).exists()) {
            let profiles = user_data
                .as_deref()
                .map(read_chromium_profiles)
                .unwrap_or_default();
            found.push(BrowserInfo {
                name: name.to_string(),
                executable_path: exe,
                supports_profiles,
                profiles,
            });
        }
    }

    found
}
