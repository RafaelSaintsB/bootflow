import { useEffect, useState } from "react";
import {
  Plus,
  Play,
  Square,
  Trash2,
  Palmtree,
  Gamepad2,
  Shield,
  RefreshCw,
  Loader2,
  Zap,
  Save,
  X,
} from "lucide-react";
import { api } from "../api";
import type { AppSnapshot, Profile, RunningAppInfo } from "../types";

const PALETTE = [
  "#E5A91A",
  "#4ADE80",
  "#F05A4F",
  "#38BDF8",
  "#D97706",
  "#2DD4BF",
  "#A3E635",
  "#FB923C",
];

const GAMER_PRESETS: Array<Omit<Profile, "id">> = [
  {
    name: "Gamer Competitivo",
    color: "#F05A4F",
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
    color: "#E5A91A",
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
    color: "#4ADE80",
    description:
      "Encerra jogos e distrações, mantendo só ferramentas de trabalho",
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
  const [selectedId, setSelectedId] = useState<string | null>(
    snapshot.config.profiles[0]?.id ?? null
  );
  const [creatingNew, setCreatingNew] = useState(false);
  const [draft, setDraft] = useState<Profile | null>(() =>
    snapshot.config.profiles[0]
      ? structuredClone(snapshot.config.profiles[0])
      : null
  );
  const [saving, setSaving] = useState(false);
  const [runningApps, setRunningApps] = useState<RunningAppInfo[]>([]);
  const [loadingApps, setLoadingApps] = useState(false);
  const [customProcInput, setCustomProcInput] = useState("");
  const [activatingId, setActivatingId] = useState<string | null>(null);

  useEffect(() => {
    if (creatingNew) return;
    const found =
      snapshot.config.profiles.find((p) => p.id === selectedId) ??
      snapshot.config.profiles[0] ??
      null;
    if (found) {
      setSelectedId(found.id);
      setDraft(structuredClone(found));
    } else {
      setDraft(null);
    }
  }, [selectedId, creatingNew, snapshot.config.profiles.length]);

  const loadRunningApps = () => {
    setLoadingApps(true);
    api
      .listRunningUserApps()
      .then(setRunningApps)
      .catch(() => {})
      .finally(() => setLoadingApps(false));
  };

  useEffect(() => {
    if (draft?.isIsolationMode) {
      loadRunningApps();
    }
  }, [draft?.isIsolationMode, draft?.id]);

  const toggleAllowedProc = (procName: string) => {
    if (!draft) return;
    const norm = procName.trim().toLowerCase();
    const exists = draft.allowedProcesses.some((p) => p.toLowerCase() === norm);
    setDraft({
      ...draft,
      allowedProcesses: exists
        ? draft.allowedProcesses.filter((p) => p.toLowerCase() !== norm)
        : [...draft.allowedProcesses, norm],
    });
  };

  const addCustomProc = () => {
    if (!draft) return;
    let clean = customProcInput.trim().toLowerCase();
    if (!clean) return;
    if (!clean.endsWith(".exe")) clean = `${clean}.exe`;
    if (!draft.allowedProcesses.some((p) => p.toLowerCase() === clean)) {
      setDraft({
        ...draft,
        allowedProcesses: [...draft.allowedProcesses, clean],
      });
    }
    setCustomProcInput("");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft || !draft.name.trim()) return;
    setSaving(true);
    try {
      await onSaveProfile(draft);
      setCreatingNew(false);
    } finally {
      setSaving(false);
    }
  };

  const rulesInDraft = draft?.id
    ? snapshot.config.rules.filter((r) => r.profileId === draft.id)
    : [];

  return (
    <div className="flex h-full w-full min-w-0 overflow-hidden">
      {/* Left Master Pane */}
      <section
        className="w-[340px] xl:w-[375px] shrink-0 flex flex-col h-full min-h-0"
        style={{
          backgroundColor: "var(--bf-pane)",
          borderRight: "1px solid var(--bf-border)",
        }}
      >
        <div
          className="px-4 py-3.5 flex items-center justify-between gap-2 shrink-0"
          style={{ borderBottom: "1px solid var(--bf-border)" }}
        >
          <div className="min-w-0">
            <h1
              className="text-sm font-bold tracking-tight truncate"
              style={{ color: "var(--bf-text)" }}
            >
              Perfis & Isolamento
            </h1>
            <p className="text-[11px] truncate" style={{ color: "var(--bf-text-muted)" }}>
              Contextos de rotina e modo Gamer
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setCreatingNew(true);
              setDraft({
                id: "",
                name: "",
                color: PALETTE[0],
                description: "",
                enabled: true,
                pauseInHolidayMode: false,
                isIsolationMode: false,
                allowedProcesses: [],
              });
            }}
            className="bf-btn-primary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Novo
          </button>
        </div>

        {/* Presets Bar */}
        <div
          className="p-2.5 space-y-1.5 shrink-0"
          style={{ borderBottom: "1px solid var(--bf-border)" }}
        >
          <p
            className="px-1 text-[10px] font-mono tracking-wider"
            style={{ color: "var(--bf-text-muted)" }}
          >
            PREDEFINIÇÕES DE ISOLAMENTO
          </p>
          <div className="flex flex-wrap gap-1.5">
            {GAMER_PRESETS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                onClick={() => {
                  setCreatingNew(true);
                  setDraft({ id: "", ...structuredClone(preset) });
                }}
                className="px-2 py-1 rounded text-[11px] font-medium transition cursor-pointer"
                style={{
                  backgroundColor: "var(--bf-canvas)",
                  border: "1px solid var(--bf-border)",
                  color: "var(--bf-text-secondary)",
                }}
              >
                + {preset.name}
              </button>
            ))}
          </div>
        </div>

        {/* Profiles List */}
        <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
          {snapshot.config.profiles.map((prof) => {
            const count = snapshot.config.rules.filter(
              (r) => r.profileId === prof.id
            ).length;
            const isSelected = !creatingNew && selectedId === prof.id;
            return (
              <div
                key={prof.id}
                onClick={() => {
                  setCreatingNew(false);
                  setSelectedId(prof.id);
                }}
                className="rounded-lg p-3 transition cursor-pointer flex items-center justify-between gap-2"
                style={{
                  backgroundColor: isSelected
                    ? "var(--bf-elevated)"
                    : "var(--bf-canvas)",
                  border: `1px solid ${
                    isSelected ? "var(--bf-accent-border)" : "var(--bf-border)"
                  }`,
                  opacity: prof.enabled ? 1 : 0.55,
                }}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: prof.color }}
                    />
                    <span
                      className="text-xs font-semibold truncate"
                      style={{ color: "var(--bf-text)" }}
                    >
                      {prof.name}
                    </span>
                  </div>
                  <div
                    className="flex items-center gap-2 text-[11px] mt-1"
                    style={{ color: "var(--bf-text-muted)" }}
                  >
                    <span className="font-mono tabular">
                      {count} {count === 1 ? "regra" : "regras"}
                    </span>
                    {prof.isIsolationMode && (
                      <span
                        className="font-mono text-[10px] font-bold"
                        style={{ color: "var(--bf-coral)" }}
                      >
                        ISOLAMENTO
                      </span>
                    )}
                    {prof.pauseInHolidayMode && (
                      <span
                        className="font-mono text-[10px]"
                        style={{ color: "var(--bf-amber)" }}
                      >
                        FERIADO
                      </span>
                    )}
                  </div>
                </div>

                <div onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={prof.enabled}
                    data-checked={prof.enabled}
                    onClick={() => onToggleProfile(prof.id, !prof.enabled)}
                    className="bf-switch scale-[0.82]"
                  >
                    <span className="bf-switch-thumb" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Right Live Inspector */}
      <section className="flex-1 min-w-0 h-full overflow-hidden flex flex-col">
        {draft ? (
          <form onSubmit={handleSave} className="flex flex-col h-full min-h-0">
            <div
              className="px-6 py-4 flex flex-wrap items-center justify-between gap-3 shrink-0"
              style={{ borderBottom: "1px solid var(--bf-border)" }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-3.5 h-3.5 rounded-full shrink-0"
                  style={{ backgroundColor: draft.color }}
                />
                <div className="min-w-0">
                  <h2
                    className="text-lg font-semibold tracking-tight truncate"
                    style={{ color: "var(--bf-text)" }}
                  >
                    {draft.name.trim() || "Novo Perfil"}
                  </h2>
                  <p className="text-xs truncate" style={{ color: "var(--bf-text-muted)" }}>
                    {draft.id
                      ? `${rulesInDraft.length} regra(s) vinculada(s)`
                      : "Defina comportamento, feriado ou isolamento"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {draft.id && draft.isIsolationMode && (
                  <button
                    type="button"
                    disabled={activatingId === draft.id}
                    onClick={async () => {
                      setActivatingId(draft.id);
                      try {
                        await onActivateIsolation(draft.id);
                      } finally {
                        setActivatingId(null);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50"
                    style={{
                      backgroundColor: "var(--bf-coral)",
                      color: "#ffffff",
                    }}
                  >
                    {activatingId === draft.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Zap className="w-3.5 h-3.5" />
                    )}
                    Ativar Isolamento
                  </button>
                )}

                {draft.id && !draft.isIsolationMode && (
                  <>
                    <button
                      type="button"
                      disabled={rulesInDraft.length === 0}
                      onClick={() => onRunProfile(draft.id)}
                      className="bf-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer disabled:opacity-40"
                    >
                      <Play className="w-3.5 h-3.5" style={{ color: "var(--bf-mint)" }} />
                      Abrir fila
                    </button>
                    <button
                      type="button"
                      disabled={rulesInDraft.length === 0}
                      onClick={() => onCloseProfile(draft.id)}
                      className="bf-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer disabled:opacity-40"
                      style={{ color: "var(--bf-coral)" }}
                    >
                      <Square className="w-3.5 h-3.5" />
                      Fechar
                    </button>
                  </>
                )}

                {creatingNew && (
                  <button
                    type="button"
                    onClick={() => setCreatingNew(false)}
                    className="bf-btn-ghost p-1.5 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    className="block text-xs font-medium mb-1.5"
                    style={{ color: "var(--bf-text-secondary)" }}
                  >
                    Nome do perfil
                  </label>
                  <input
                    type="text"
                    required
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    placeholder="Ex: Trabalho, Gamer, Estudos..."
                    className="bf-input w-full px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label
                    className="block text-xs font-medium mb-1.5"
                    style={{ color: "var(--bf-text-secondary)" }}
                  >
                    Descrição (opcional)
                  </label>
                  <input
                    type="text"
                    value={draft.description ?? ""}
                    onChange={(e) =>
                      setDraft({ ...draft, description: e.target.value })
                    }
                    placeholder="Objetivo deste perfil"
                    className="bf-input w-full px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {/* Color Swatches */}
              <div className="space-y-2">
                <label
                  className="block text-xs font-medium"
                  style={{ color: "var(--bf-text-secondary)" }}
                >
                  Cor de identificação
                </label>
                <div className="flex items-center gap-2">
                  {PALETTE.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setDraft({ ...draft, color: c })}
                      className="w-6 h-6 rounded-full transition cursor-pointer"
                      style={{
                        backgroundColor: c,
                        outline:
                          draft.color === c ? "2px solid var(--bf-text)" : "none",
                        outlineOffset: "2px",
                      }}
                    />
                  ))}
                </div>
              </div>

              {/* Behavior Switches */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div
                  className="rounded-xl p-4 flex items-center justify-between gap-3"
                  style={{
                    backgroundColor: "var(--bf-surface)",
                    border: "1px solid var(--bf-border)",
                  }}
                >
                  <div className="flex items-start gap-2.5">
                    <Palmtree
                      className="w-4 h-4 shrink-0 mt-0.5"
                      style={{ color: "var(--bf-amber)" }}
                    />
                    <div>
                      <p className="text-xs font-semibold" style={{ color: "var(--bf-text)" }}>
                        Pausar no Modo Feriado
                      </p>
                      <p className="text-[11px] mt-0.5" style={{ color: "var(--bf-text-muted)" }}>
                        Desabilitado quando o Feriado está ligado
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={draft.pauseInHolidayMode}
                    data-checked={draft.pauseInHolidayMode}
                    onClick={() =>
                      setDraft({
                        ...draft,
                        pauseInHolidayMode: !draft.pauseInHolidayMode,
                      })
                    }
                    className="bf-switch"
                  >
                    <span className="bf-switch-thumb" />
                  </button>
                </div>

                <div
                  className="rounded-xl p-4 flex items-center justify-between gap-3"
                  style={{
                    backgroundColor: "var(--bf-surface)",
                    border: "1px solid var(--bf-border)",
                  }}
                >
                  <div className="flex items-start gap-2.5">
                    <Gamepad2
                      className="w-4 h-4 shrink-0 mt-0.5"
                      style={{ color: "var(--bf-coral)" }}
                    />
                    <div>
                      <p className="text-xs font-semibold" style={{ color: "var(--bf-text)" }}>
                        Modo Isolamento (Gamer)
                      </p>
                      <p className="text-[11px] mt-0.5" style={{ color: "var(--bf-text-muted)" }}>
                        Encerra apps fora da lista permitida
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={draft.isIsolationMode}
                    data-checked={draft.isIsolationMode}
                    onClick={() =>
                      setDraft({
                        ...draft,
                        isIsolationMode: !draft.isIsolationMode,
                      })
                    }
                    className="bf-switch"
                  >
                    <span className="bf-switch-thumb" />
                  </button>
                </div>
              </div>

              {/* Whitelist Editor */}
              {draft.isIsolationMode && (
                <div
                  className="rounded-xl p-4 space-y-3"
                  style={{
                    backgroundColor: "var(--bf-surface)",
                    border: "1px solid var(--bf-border)",
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Shield className="w-4 h-4" style={{ color: "var(--bf-mint)" }} />
                      <span className="text-xs font-semibold" style={{ color: "var(--bf-text)" }}>
                        Processos Permitidos ({draft.allowedProcesses.length})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={loadRunningApps}
                      className="inline-flex items-center gap-1 text-xs font-semibold cursor-pointer"
                      style={{ color: "var(--bf-accent)" }}
                    >
                      <RefreshCw
                        className={`w-3 h-3 ${loadingApps ? "animate-spin" : ""}`}
                      />
                      Atualizar rodando agora
                    </button>
                  </div>

                  <p className="text-[11px]" style={{ color: "var(--bf-text-muted)" }}>
                    Processos críticos do Windows, drivers de GPU, anti-cheat e regras deste perfil são sempre protegidos.
                  </p>

                  {loadingApps ? (
                    <div
                      className="flex items-center justify-center py-5 text-xs gap-2"
                      style={{ color: "var(--bf-text-muted)" }}
                    >
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Lendo processos ativos...
                    </div>
                  ) : (
                    <div
                      className="max-h-44 overflow-y-auto rounded-lg divide-y"
                      style={{
                        backgroundColor: "var(--bf-field)",
                        border: "1px solid var(--bf-border)",
                      }}
                    >
                      {runningApps.map((app) => {
                        const checked = draft.allowedProcesses.some(
                          (p) => p.toLowerCase() === app.processName.toLowerCase()
                        );
                        return (
                          <label
                            key={app.processName}
                            className="flex items-center justify-between gap-2 px-3 py-2 text-xs cursor-pointer"
                            style={{ borderColor: "var(--bf-border)" }}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleAllowedProc(app.processName)}
                                className="accent-[#E5A91A]"
                              />
                              <div className="min-w-0">
                                <span
                                  className="font-mono font-semibold"
                                  style={{ color: "var(--bf-text)" }}
                                >
                                  {app.processName}
                                </span>
                                {app.windowTitle && (
                                  <p
                                    className="text-[10px] truncate max-w-[320px]"
                                    style={{ color: "var(--bf-text-muted)" }}
                                  >
                                    {app.windowTitle}
                                  </p>
                                )}
                              </div>
                            </div>
                            {app.hasVisibleWindow && (
                              <span
                                className="text-[10px] font-mono shrink-0"
                                style={{ color: "var(--bf-accent)" }}
                              >
                                Janela
                              </span>
                            )}
                          </label>
                        );
                      })}
                    </div>
                  )}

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
                      placeholder="Adicionar manualmente (ex: obs64.exe)"
                      className="bf-input flex-1 px-3 py-1.5 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={addCustomProc}
                      className="bf-btn-secondary px-3 py-1.5 text-xs cursor-pointer"
                    >
                      Adicionar
                    </button>
                  </div>

                  {draft.allowedProcesses.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {draft.allowedProcesses.map((proc) => (
                        <span
                          key={proc}
                          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded font-mono text-[11px]"
                          style={{
                            backgroundColor: "var(--bf-mint-soft)",
                            border: "1px solid var(--bf-mint-border)",
                            color: "var(--bf-mint)",
                          }}
                        >
                          {proc}
                          <button
                            type="button"
                            onClick={() => toggleAllowedProc(proc)}
                            className="hover:opacity-70 cursor-pointer"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div
              className="px-6 py-3.5 flex items-center justify-between gap-3 shrink-0"
              style={{
                borderTop: "1px solid var(--bf-border)",
                backgroundColor: "var(--bf-pane)",
              }}
            >
              <div>
                {draft.id && (
                  <button
                    type="button"
                    onClick={async () => {
                      await onDeleteProfile(draft.id);
                      setSelectedId(null);
                    }}
                    className="bf-btn-ghost inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs cursor-pointer"
                    style={{ color: "var(--bf-coral)" }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Excluir perfil
                  </button>
                )}
              </div>

              <button
                type="submit"
                disabled={saving}
                className="bf-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? "Salvando..." : "Salvar Perfil"}
              </button>
            </div>
          </form>
        ) : null}
      </section>
    </div>
  );
}
