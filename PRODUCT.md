# BootFlow

## Product Truth
- **Name:** BootFlow
- **Platform:** Windows 10/11 desktop application (Tauri v2 / Rust + React / TypeScript / Tailwind CSS), running persistently in the system tray with single-instance enforcement.
- **Core Mechanism:** Replaces Windows' all-or-nothing startup with a time-window, sequential, state-aware routine engine. Launches apps strictly one-by-one in continuous order (`#1, #2, #3...`), closes them gracefully (`WM_CLOSE`) with snoozeable pre-action notifications, isolates desktop apps for Gamer/Focus profiles, and watches primary executables (e.g. games) to launch/close companion tools with configurable CLI args and delays.
- **Primary User & Scene:** Windows power user / developer / gamer who shares one PC between work weekdays and personal/gaming evenings and weekends. Opens BootFlow to audit what runs when, tweak schedules or launch order, trigger Gamer Isolation or Holiday Mode, manage native Windows Startup entries (including HKLM when elevated), and attach companion apps to games.
- **Surface Mode:** Operate (dense, calm, high-trust desktop utility where scanability, direct manipulation, and state clarity beat marketing flourish).
- **Anti-Reference (Discarded Look):** Generic dark-mode SaaS dashboard with neon purple/indigo gradient cards, excessive pill badges, glowing borders, and modal-heavy forms.
