import { useEffect, useState } from "react";
import {
  Plus,
  Play,
  Square,
  Pencil,
  Trash2,
  X,
  Palmtree,
  Gamepad2,
  Shield,
  RefreshCw,
  Loader2,
  Zap,
} from "lucide-react";
import { api } from "../api";
import type { AppSnapshot, Profile, RunningAppInfo } from "../types";

const PALETTE = [
  "#6366f1",
  "#10b981",
  "#f59e0b",
  "#ec4899",
  "#06b6d4",
  "#8b5cf6",
  "#ef4444",
  "#3b82f6",
];

const GAMER_PRESETS: Array<Omit<Profile, "id">> = [
  {
    name: "Gamer Competitivo",
    color: "#ec4899",
    description:
      "Fecha apps de trabalho e extras, mantendo apenas launchers de jogos e Discord",
    enabled: true,
    pauseInHolidayMode: false,
    isIsolationMode: true,
    allowedProcesses: [
      "steam.exe",
      "steamwebhelper.exe",
      "discord.exe",
      "epicgameslauncher.exe",
      "riotclientservices.exe",
      "battle.net.exe",
      "xboxpcapp.exe",
      "lghub.exe",
      "msiafterburner.exe",
    ],
  },
  {
    name: "Gamer + Streaming",
    color: "#8b5cf6",
    description:
      "Mantém jogos, Discord, OBS Studio e utilitários de áudio/live rodando",
    enabled: true,
    pauseInHolidayMode: false,
    isIsolationMode: true,
    allowedProcesses: [
      "steam.exe",
      "steamwebhelper.exe",
      "discord.exe",
      "obs64.exe",
      "voicemeeter8.exe",
      "streamdeck.exe",
      "spotify.exe",
      "epicgameslauncher.exe",
    ],
  },
  {
    name: "Foco Profundo",
    color: "#06b6d4",
    description:
      "Encerra jogos, mensageiros e distrações, mantendo só ferramentas de trabalho",
    enabled: true,
    pauseInHolidayMode: true,
    isIsolationMode: true,
    allowedProcesses: [
      "code.exe",
      "windowsterminal.exe",
      "olk.exe",
      "msedge.exe",
      "chrome.exe",
      "notion.exe",
    ],
  },
];

interface ProfilesViewProps {
  snapshot: AppSnapshot;
  onSaveProfile: (profile: Profile) => Promise<void>;
  onDeleteProfile: (id: string) => Promise<void>;
  onToggleProfile: (id: string, enabled: boolean) => Promise<void>;
  onRunProfile: (id: string) => Promise<void>;
  onActivateIsolation: (id: string) => Promise<void>;
  onCloseProfile: (id: string) => Promise<void>;
}

export function ProfilesView({
  snapshot,
  onSaveProfile,
  onDeleteProfile,
  onToggleProfile,
  onRunProfile,
  onActivateIsolation,
  onCloseProfile,
}: ProfilesViewProps) {
  const [editing, setEditing] = useState<Profile | null>(null);
  const [saving, setSaving] = useState(false);
  const [runningApps, setRunningApps] = useState<RunningAppInfo[]>([]);
  const [loadingApps, setLoadingApps] = useState(false);
  const [customProcInput, setCustomProcInput] = useState("");
  const [activatingId, setActivatingId] = useState<string | null>(null);

  const loadRunningApps = () => {
    setLoadingApps(true);
    api
      .listRunningUserApps()
      .then(setRunningApps)
      .catch(() => {})
      .finally(() => setLoadingApps(false));
  };

  useEffect(() => {
    if (editing?.isIsolationMode) {
      loadRunningApps();
    }
  }, [editing?.isIsolationMode]);

  const toggleAllowedProc = (procName: string) => {
    if (!editing) return;
    const norm = procName.trim().toLowerCase();
    const exists = editing.allowedProcesses.some(
      (p) => p.toLowerCase() === norm
    );
    setEditing({
      ...editing,
      allowedProcesses: exists
        ? editing.allowedProcesses.filter((p) => p.toLowerCase() !== norm)
        : [...editing.allowedProcesses, norm],
    });
  };

  const addCustomProc = () => {
    if (!editing) return;
    let clean = customProcInput.trim().toLowerCase();
    if (!clean) return;
    if (!clean.endsWith(".exe")) clean = `${clean}.exe`;
    if (!editing.allowedProcesses.some((p) => p.toLowerCase() === clean)) {
      setEditing({
        ...editing,
        allowedProcesses: [...editing.allowedProcesses, clean],
      });
    }
    setCustomProcInput("");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.name.trim()) return;
    setSaving(true);
    try {
      await onSaveProfile(editing);
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
            Perfis & Modo Isolamento (Gamer)
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Agrupe apps por contexto ou crie perfis de isolamento que encerram tudo que não estiver na lista permitida.
          </p>
        </div>

        <button
          onClick={() =>
            setEditing({
              id: "",
              name: "",
              color: PALETTE[0],
              description: "",
              enabled: true,
              pauseInHolidayMode: false,
              isIsolationMode: false,
              allowedProcesses: [],
            })
          }
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Novo Perfil
        </button>
      </div>

      {/* Quick Gamer / Isolation Presets */}
      <div className="rounded-2xl bg-gradient-to-r from-pink-500/10 via-violet-500/10 to-indigo-500/10 border border-pink-500/20 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Gamepad2 className="w-5 h-5 text-pink-500 shrink-0" />
          <div>
            <p className="text-xs font-semibold text-zinc-900 dark:text-white">
              Criar perfil de isolamento com predefinição pronta:
            </p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Você pode revisar e marcar/desmarcar os apps rodando agora antes de salvar.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {GAMER_PRESETS.map((preset) => (
            <button
              key={preset.name}
              onClick={() =>
                setEditing({
                  id: "",
                  ...structuredClone(preset),
                })
              }
              className="px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-pink-500/50 text-xs font-medium text-zinc-800 dark:text-zinc-200 transition cursor-pointer"
            >
              + {preset.name}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {snapshot.config.profiles.map((prof) => {
          const rulesInProfile = snapshot.config.rules.filter(
            (r) => r.profileId === prof.id
          );
          const busy = activatingId === prof.id;
          return (
            <div
              key={prof.id}
              className={`rounded-2xl bg-white dark:bg-zinc-900/90 border p-5 flex flex-col justify-between gap-4 transition ${
                prof.isIsolationMode
                  ? "border-pink-500/35"
                  : "border-zinc-200 dark:border-zinc-800"
              } ${!prof.enabled ? "opacity-65" : ""}`}
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-3.5 h-3.5 rounded-full shrink-0"
                      style={{ backgroundColor: prof.color }}
                    />
                    <h3 className="text-base font-semibold text-zinc-900 dark:text-white truncate">
                      {prof.name}
                    </h3>
                  </div>

                  <button
                    onClick={() => onToggleProfile(prof.id, !prof.enabled)}
                    className={`relative w-10 h-6 rounded-full transition cursor-pointer shrink-0 ${
                      prof.enabled
                        ? "bg-indigo-600"
                        : "bg-zinc-300 dark:bg-zinc-700"
                    }`}
                    title={prof.enabled ? "Pausar perfil" : "Ativar perfil"}
                  >
                    <span
                      className={`block w-4 h-4 rounded-full bg-white shadow transform transition ${
                        prof.enabled ? "translate-x-5" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>

                {prof.description && (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {prof.description}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                    {rulesInProfile.length}{" "}
                    {rulesInProfile.length === 1 ? "regra" : "regras"}
                  </span>

                  {prof.isIsolationMode && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-pink-500/15 text-pink-600 dark:text-pink-300">
                      <Gamepad2 className="w-3 h-3" />
                      Isolamento ({prof.allowedProcesses.length} permitidos)
                    </span>
                  )}

                  {prof.pauseInHolidayMode && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-300">
                      <Palmtree className="w-3 h-3" />
                      Pausa no Feriado
                    </span>
                  )}
                </div>

                {prof.isIsolationMode && prof.allowedProcesses.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {prof.allowedProcesses.slice(0, 6).map((p) => (
                      <span
                        key={p}
                        className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-[10px] font-mono text-zinc-500 dark:text-zinc-400"
                      >
                        {p}
                      </span>
                    ))}
                    {prof.allowedProcesses.length > 6 && (
                      <span className="text-[10px] text-zinc-400 px-1">
                        +{prof.allowedProcesses.length - 6}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-zinc-200 dark:border-zinc-800">
                <div className="flex items-center gap-1.5">
                  {prof.isIsolationMode ? (
                    <button
                      disabled={busy}
                      onClick={async () => {
                        setActivatingId(prof.id);
                        try {
                          await onActivateIsolation(prof.id);
                        } finally {
                          setActivatingId(null);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-pink-600 hover:bg-pink-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                      title="Fecha todos os apps externos não permitidos e abre os apps deste perfil"
                    >
                      {busy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Zap className="w-3.5 h-3.5" />
                      )}
                      Ativar Isolamento
                    </button>
                  ) : (
                    <>
                      <button
                        onClick={() => onRunProfile(prof.id)}
                        disabled={rulesInProfile.length === 0}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-40 text-emerald-600 dark:text-emerald-300 text-xs font-medium cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        Abrir em fila
                      </button>
                      <button
                        onClick={() => onCloseProfile(prof.id)}
                        disabled={rulesInProfile.length === 0}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-40 text-rose-600 dark:text-rose-300 text-xs font-medium cursor-pointer"
                      >
                        <Square className="w-3.5 h-3.5" />
                        Fechar
                      </button>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setEditing(structuredClone(prof))}
                    className="p-1.5 rounded-lg text-zinc-400 hover:text-indigo-500 hover:bg-indigo-500/10 cursor-pointer"
                    title="Editar perfil"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => onDeleteProfile(prof.id)}
                    className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                    title="Excluir perfil"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Edit/Create Profile Modal with Isolation Process Whitelist */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-200 dark:border-zinc-800">
              <h2 className="text-base font-semibold text-zinc-900 dark:text-white">
                {editing.id ? "Editar Perfil" : "Novo Perfil"}
              </h2>
              <button
                onClick={() => setEditing(null)}
                className="p-1 rounded-lg text-zinc-400 hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSave}
              className="overflow-y-auto p-5 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-zinc-500 mb-1">
                    Nome do perfil
                  </label>
                  <input
                    type="text"
                    required
                    value={editing.name}
                    onChange={(e) =>
                      setEditing({ ...editing, name: e.target.value })
                    }
                    placeholder="Ex: Gamer, Trabalho, Streaming..."
                    className="w-full rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-500 mb-1">
                    Descrição (opcional)
                  </label>
                  <input
                    type="text"
                    value={editing.description ?? ""}
                    onChange={(e) =>
                      setEditing({ ...editing, description: e.target.value })
                    }
                    placeholder="Breve descrição deste perfil"
                    className="w-full rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800 px-3.5 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex items-start gap-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 p-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editing.pauseInHolidayMode}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        pauseInHolidayMode: e.target.checked,
                      })
                    }
                    className="mt-0.5 accent-amber-500"
                  />
                  <div className="text-xs">
                    <p className="font-semibold text-amber-700 dark:text-amber-300">
                      Pausar no Modo Feriado
                    </p>
                    <p className="text-zinc-600 dark:text-zinc-400 mt-0.5">
                      Fica pausado quando o Modo Feriado estiver ligado.
                    </p>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 rounded-xl bg-pink-500/10 border border-pink-500/30 p-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editing.isIsolationMode}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        isIsolationMode: e.target.checked,
                      })
                    }
                    className="mt-0.5 accent-pink-500"
                  />
                  <div className="text-xs">
                    <p className="font-semibold text-pink-600 dark:text-pink-300">
                      Modo Isolamento (Gamer)
                    </p>
                    <p className="text-zinc-600 dark:text-zinc-400 mt-0.5">
                      Encerra apps abertos que não estiverem permitidos abaixo.
                    </p>
                  </div>
                </label>
              </div>

              {/* Isolation Whitelist Picker */}
              {editing.isIsolationMode && (
                <div className="rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Shield className="w-4 h-4 text-emerald-500" />
                      <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                        Apps permitidos (continuam rodando)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={loadRunningApps}
                      className="inline-flex items-center gap-1 text-[11px] text-indigo-500 hover:underline cursor-pointer"
                    >
                      <RefreshCw
                        className={`w-3 h-3 ${loadingApps ? "animate-spin" : ""}`}
                      />
                      Atualizar rodando agora
                    </button>
                  </div>

                  <p className="text-[11px] text-zinc-500">
                    Processos críticos do Windows, drivers de GPU, anti-cheat e apps vinculados às regras deste perfil são sempre protegidos automaticamente.
                  </p>

                  {/* Running apps checkboxes */}
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-medium text-zinc-500">
                      Aplicativos rodando agora no PC (marque o que deve ficar aberto):
                    </p>
                    {loadingApps ? (
                      <div className="flex items-center justify-center py-4 text-xs text-zinc-400 gap-2">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Lendo processos em execução...
                      </div>
                    ) : (
                      <div className="max-h-40 overflow-y-auto rounded-lg border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-200 dark:divide-zinc-800/80 bg-white dark:bg-zinc-900">
                        {runningApps.map((app) => {
                          const checked = editing.allowedProcesses.some(
                            (p) =>
                              p.toLowerCase() === app.processName.toLowerCase()
                          );
                          return (
                            <label
                              key={app.processName}
                              className="flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800/60 cursor-pointer"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    toggleAllowedProc(app.processName)
                                  }
                                  className="accent-emerald-500"
                                />
                                <div className="min-w-0">
                                  <span className="font-mono font-semibold text-zinc-800 dark:text-zinc-200">
                                    {app.processName}
                                  </span>
                                  {app.windowTitle && (
                                    <p className="text-[10px] text-zinc-400 truncate max-w-[300px]">
                                      {app.windowTitle}
                                    </p>
                                  )}
                                </div>
                              </div>
                              {app.hasVisibleWindow && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-500 shrink-0">
                                  Janela ativa
                                </span>
                              )}
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Manual add process */}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={customProcInput}
                      onChange={(e) => setCustomProcInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addCustomProc();
                        }
                      }}
                      placeholder="Adicionar processo manualmente (ex: obs64.exe)"
                      className="flex-1 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 px-3 py-1.5 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={addCustomProc}
                      className="px-3 py-1.5 rounded-lg bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-xs font-medium cursor-pointer"
                    >
                      Adicionar
                    </button>
                  </div>

                  {/* Whitelist tags */}
                  {editing.allowedProcesses.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {editing.allowedProcesses.map((proc) => (
                        <span
                          key={proc}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-mono"
                        >
                          {proc}
                          <button
                            type="button"
                            onClick={() => toggleAllowedProc(proc)}
                            className="hover:text-rose-400 cursor-pointer"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-zinc-500 mb-2">
                  Cor de identificação
                </label>
                <div className="flex items-center gap-2">
                  {PALETTE.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setEditing({ ...editing, color: c })}
                      className={`w-7 h-7 rounded-full transition cursor-pointer ${
                        editing.color === c
                          ? "ring-2 ring-offset-2 ring-offset-zinc-900 ring-white scale-110"
                          : ""
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-4 py-2 rounded-xl text-sm text-zinc-500 hover:bg-zinc-800 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer"
                >
                  {saving ? "Salvando..." : "Salvar Perfil"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
