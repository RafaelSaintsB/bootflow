import { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Cpu,
  Trash2,
  FolderOpen,
  Play,
  Square,
  RefreshCw,
  Terminal,
  Save,
  X,
} from "lucide-react";
import { api } from "../api";
import type {
  AppSnapshot,
  CompanionApp,
  ProcessTriggerRule,
  RunningAppInfo,
} from "../types";

interface CompanionsViewProps {
  snapshot: AppSnapshot;
  onSaveTrigger: (trigger: ProcessTriggerRule) => Promise<void>;
  onDeleteTrigger: (id: string) => Promise<void>;
  onToggleTrigger: (id: string, enabled: boolean) => Promise<void>;
  onRunCompanion: (triggerId: string, companionId: string) => Promise<void>;
  onCloseCompanion: (triggerId: string, companionId: string) => Promise<void>;
}

function makeEmptyCompanion(): CompanionApp {
  return {
    id: crypto.randomUUID(),
    name: "",
    enabled: true,
    target: {
      kind: "desktop",
      path: "",
      args: null,
      workingDir: null,
      processName: null,
    },
    autoLaunch: true,
    launchDelaySecs: 5,
    autoCloseOnExit: true,
    closeDelaySecs: 10,
    closeGracefulFirst: true,
    forceCloseAfterSecs: 10,
  };
}

function makeEmptyTrigger(defaultProfileId: string | null): ProcessTriggerRule {
  return {
    id: "",
    name: "",
    enabled: true,
    profileId: defaultProfileId,
    triggerProcessName: "",
    triggerExecutablePath: null,
    companions: [makeEmptyCompanion()],
    notes: null,
  };
}

export function CompanionsView({
  snapshot,
  onSaveTrigger,
  onDeleteTrigger,
  onToggleTrigger,
  onRunCompanion,
  onCloseCompanion,
}: CompanionsViewProps) {
  const [selectedId, setSelectedId] = useState<string | null>(
    snapshot.config.processTriggers[0]?.id ?? null
  );
  const [creatingNew, setCreatingNew] = useState(false);
  const [draft, setDraft] = useState<ProcessTriggerRule | null>(() =>
    snapshot.config.processTriggers[0]
      ? structuredClone(snapshot.config.processTriggers[0])
      : null
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [runningApps, setRunningApps] = useState<RunningAppInfo[]>([]);
  const [showRunningPicker, setShowRunningPicker] = useState(false);

  const statusMap = useMemo(() => {
    const m = new Map<string, (typeof snapshot.processTriggerStatuses)[number]>();
    for (const s of snapshot.processTriggerStatuses) m.set(s.triggerId, s);
    return m;
  }, [snapshot.processTriggerStatuses]);

  // Keep draft synced when selecting another trigger
  useEffect(() => {
    if (creatingNew) return;
    const found =
      snapshot.config.processTriggers.find((t) => t.id === selectedId) ??
      snapshot.config.processTriggers[0] ??
      null;
    if (found) {
      setSelectedId(found.id);
      setDraft(structuredClone(found));
    } else {
      setDraft(null);
    }
    setError(null);
  }, [selectedId, creatingNew, snapshot.config.processTriggers.length]);

  useEffect(() => {
    if (showRunningPicker) {
      api.listRunningUserApps().then(setRunningApps).catch(() => {});
    }
  }, [showRunningPicker]);

  const startNew = () => {
    setCreatingNew(true);
    setError(null);
    setShowRunningPicker(false);
    setDraft(makeEmptyTrigger(snapshot.config.profiles[0]?.id ?? null));
  };

  const handleBrowseTriggerExe = async () => {
    const picked = await api.pickExecutableFile();
    if (!picked || !draft) return;
    const base = picked.split(/[/\\]/).pop() ?? "";
    const cleanName = base.replace(/\.(exe|lnk)$/i, "");
    setDraft({
      ...draft,
      name: draft.name.trim() ? draft.name : `Auxiliares de ${cleanName}`,
      triggerProcessName: base,
      triggerExecutablePath: picked,
    });
  };

  const handleBrowseCompanionExe = async (idx: number) => {
    const picked = await api.pickExecutableFile();
    if (!picked || !draft) return;
    const base = picked.split(/[/\\]/).pop() ?? "";
    const cleanName = base.replace(/\.(exe|lnk|bat|cmd)$/i, "");
    setDraft({
      ...draft,
      companions: draft.companions.map((c, i) => {
        if (i !== idx) return c;
        return {
          ...c,
          name: c.name.trim() ? c.name : cleanName,
          target: {
            kind: "desktop",
            path: picked,
            args: c.target.kind === "desktop" ? c.target.args : null,
            workingDir: null,
            processName: base.toLowerCase().endsWith(".exe") ? base : null,
          },
        };
      }),
    });
  };

  const updateCompanion = (idx: number, patch: Partial<CompanionApp>) => {
    if (!draft) return;
    setDraft({
      ...draft,
      companions: draft.companions.map((c, i) =>
        i === idx ? { ...c, ...patch } : c
      ),
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    setError(null);

    if (!draft.name.trim()) {
      setError("Informe um nome para este gatilho.");
      return;
    }
    if (!draft.triggerProcessName.trim()) {
      setError("Informe ou selecione o .exe do programa principal.");
      return;
    }
    if (draft.companions.length === 0) {
      setError("Adicione pelo menos um programa auxiliar.");
      return;
    }
    for (const c of draft.companions) {
      if (!c.name.trim()) {
        setError("Informe o nome de todos os auxiliares.");
        return;
      }
      if (c.target.kind === "desktop" && !c.target.path.trim()) {
        setError(`Selecione o executável do auxiliar "${c.name}".`);
        return;
      }
    }

    setSaving(true);
    try {
      await onSaveTrigger(draft);
      setCreatingNew(false);
      setShowRunningPicker(false);
    } catch (err) {
      setError(String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex h-full w-full min-w-0 overflow-hidden">
      {/* Master Pane */}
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
              Gatilhos por Processo
            </h1>
            <p className="text-[11px] truncate" style={{ color: "var(--bf-text-muted)" }}>
              Abre e fecha auxiliares com o app principal
            </p>
          </div>
          <button
            type="button"
            onClick={startNew}
            className="bf-btn-primary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Novo
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
          {snapshot.config.processTriggers.length === 0 ? (
            <div
              className="rounded-lg p-6 text-center space-y-2"
              style={{
                backgroundColor: "var(--bf-canvas)",
                border: "1px dashed var(--bf-border-strong)",
              }}
            >
              <p className="text-xs" style={{ color: "var(--bf-text-muted)" }}>
                Nenhum gatilho configurado. Crie um para abrir Discord, OBS ou trackers ao iniciar um jogo.
              </p>
            </div>
          ) : (
            snapshot.config.processTriggers.map((trig) => {
              const st = statusMap.get(trig.id);
              const isSelected = !creatingNew && selectedId === trig.id;
              return (
                <div
                  key={trig.id}
                  onClick={() => {
                    setCreatingNew(false);
                    setSelectedId(trig.id);
                  }}
                  className="rounded-lg p-3 transition cursor-pointer flex items-center justify-between gap-2"
                  style={{
                    backgroundColor: isSelected
                      ? "var(--bf-elevated)"
                      : "var(--bf-canvas)",
                    border: `1px solid ${
                      isSelected ? "var(--bf-accent-border)" : "var(--bf-border)"
                    }`,
                    opacity: trig.enabled ? 1 : 0.55,
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{
                          backgroundColor: st?.triggerIsRunning
                            ? "var(--bf-mint)"
                            : "var(--bf-border-strong)",
                        }}
                      />
                      <span
                        className="text-xs font-semibold truncate"
                        style={{ color: "var(--bf-text)" }}
                      >
                        {trig.name}
                      </span>
                    </div>
                    <p
                      className="font-mono text-[11px] truncate mt-0.5"
                      style={{ color: "var(--bf-accent)" }}
                    >
                      {trig.triggerProcessName} → {trig.companions.length} aux.
                    </p>
                    {st?.pendingLabel && (
                      <p
                        className="text-[10px] truncate mt-0.5"
                        style={{ color: "var(--bf-mint)" }}
                      >
                        {st.pendingLabel}
                      </p>
                    )}
                  </div>

                  <div onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={trig.enabled}
                      data-checked={trig.enabled}
                      onClick={() => onToggleTrigger(trig.id, !trig.enabled)}
                      className="bf-switch scale-[0.82]"
                    >
                      <span className="bf-switch-thumb" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Right Live Inspector */}
      <section className="flex-1 min-w-0 h-full overflow-hidden flex flex-col">
        {draft ? (
          <form onSubmit={handleSave} className="flex flex-col h-full min-h-0">
            <div
              className="px-6 py-4 flex items-center justify-between gap-3 shrink-0"
              style={{ borderBottom: "1px solid var(--bf-border)" }}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Cpu className="w-4 h-4 shrink-0" style={{ color: "var(--bf-accent)" }} />
                  <h2
                    className="text-lg font-semibold tracking-tight truncate"
                    style={{ color: "var(--bf-text)" }}
                  >
                    {draft.name.trim() || "Novo Gatilho por App"}
                  </h2>
                </div>
                <p
                  className="text-xs font-mono truncate mt-0.5"
                  style={{ color: "var(--bf-text-muted)" }}
                >
                  {draft.triggerProcessName
                    ? `Monitorando ${draft.triggerProcessName}`
                    : "Escolha o processo principal para monitorar"}
                </p>
              </div>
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

            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {error && (
                <div
                  className="rounded-lg px-3.5 py-2.5 text-xs font-medium"
                  style={{
                    backgroundColor: "var(--bf-coral-soft)",
                    border: "1px solid var(--bf-coral-border)",
                    color: "var(--bf-coral)",
                  }}
                >
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label
                    className="block text-xs font-medium mb-1.5"
                    style={{ color: "var(--bf-text-secondary)" }}
                  >
                    Nome do gatilho
                  </label>
                  <input
                    type="text"
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    placeholder="Ex: Auxiliares do CS2, Ferramentas de Live..."
                    className="bf-input w-full px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label
                    className="block text-xs font-medium mb-1.5"
                    style={{ color: "var(--bf-text-secondary)" }}
                  >
                    Perfil (opcional)
                  </label>
                  <select
                    value={draft.profileId ?? ""}
                    onChange={(e) =>
                      setDraft({ ...draft, profileId: e.target.value || null })
                    }
                    className="bf-input w-full px-3 py-2 text-sm"
                  >
                    <option value="">Sem perfil</option>
                    {snapshot.config.profiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Primary Trigger */}
              <div
                className="rounded-xl p-4 space-y-3"
                style={{
                  backgroundColor: "var(--bf-surface)",
                  border: "1px solid var(--bf-border)",
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold" style={{ color: "var(--bf-text)" }}>
                    Programa Principal Monitorado (.exe)
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowRunningPicker((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-semibold cursor-pointer"
                    style={{ color: "var(--bf-accent)" }}
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    {showRunningPicker
                      ? "Ocultar processos"
                      : "Escolher de apps rodando agora"}
                  </button>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={draft.triggerProcessName}
                    onChange={(e) =>
                      setDraft({ ...draft, triggerProcessName: e.target.value })
                    }
                    placeholder="Ex: cs2.exe, eldenring.exe"
                    className="bf-input flex-1 px-3 py-2 text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={handleBrowseTriggerExe}
                    className="bf-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs cursor-pointer"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    Selecionar .exe
                  </button>
                </div>

                {showRunningPicker && (
                  <div
                    className="max-h-40 overflow-y-auto rounded-lg divide-y"
                    style={{
                      backgroundColor: "var(--bf-field)",
                      border: "1px solid var(--bf-border)",
                    }}
                  >
                    {runningApps.map((app) => (
                      <button
                        key={app.processName}
                        type="button"
                        onClick={() => {
                          setDraft({
                            ...draft,
                            triggerProcessName: app.processName,
                            triggerExecutablePath: app.executablePath ?? null,
                            name: draft.name.trim()
                              ? draft.name
                              : `Auxiliares de ${app.processName.replace(/\.exe$/i, "")}`,
                          });
                          setShowRunningPicker(false);
                        }}
                        className="w-full px-3 py-2 text-left text-xs flex items-center justify-between cursor-pointer hover:opacity-90"
                        style={{ borderColor: "var(--bf-border)" }}
                      >
                        <span
                          className="font-mono font-semibold"
                          style={{ color: "var(--bf-text)" }}
                        >
                          {app.processName}
                        </span>
                        <span
                          className="text-[11px] truncate max-w-[55%]"
                          style={{ color: "var(--bf-text-muted)" }}
                        >
                          {app.windowTitle ?? app.executablePath ?? ""}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Companions */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold" style={{ color: "var(--bf-text)" }}>
                    Programas Auxiliares ({draft.companions.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        companions: [...draft.companions, makeEmptyCompanion()],
                      })
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold cursor-pointer"
                    style={{ color: "var(--bf-accent)" }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Adicionar auxiliar
                  </button>
                </div>

                {draft.companions.map((comp, idx) => (
                  <div
                    key={comp.id}
                    className="rounded-xl p-4 space-y-3"
                    style={{
                      backgroundColor: "var(--bf-surface)",
                      border: "1px solid var(--bf-border)",
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="font-mono text-xs font-bold"
                        style={{ color: "var(--bf-accent)" }}
                      >
                        Auxiliar #{idx + 1}
                      </span>

                      <div className="flex items-center gap-1">
                        {draft.id && (
                          <>
                            <button
                              type="button"
                              onClick={() => onRunCompanion(draft.id, comp.id)}
                              className="bf-btn-ghost p-1.5 cursor-pointer"
                              style={{ color: "var(--bf-mint)" }}
                              title="Testar abertura"
                            >
                              <Play className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onCloseCompanion(draft.id, comp.id)}
                              className="bf-btn-ghost p-1.5 cursor-pointer"
                              style={{ color: "var(--bf-coral)" }}
                              title="Encerrar auxiliar"
                            >
                              <Square className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        {draft.companions.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setDraft({
                                ...draft,
                                companions: draft.companions.filter(
                                  (_, i) => i !== idx
                                ),
                              })
                            }
                            className="bf-btn-ghost p-1.5 cursor-pointer"
                            style={{ color: "var(--bf-coral)" }}
                            title="Remover auxiliar"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label
                          className="block text-[11px] mb-1"
                          style={{ color: "var(--bf-text-muted)" }}
                        >
                          Nome
                        </label>
                        <input
                          type="text"
                          value={comp.name}
                          onChange={(e) =>
                            updateCompanion(idx, { name: e.target.value })
                          }
                          placeholder="Discord, OBS..."
                          className="bf-input w-full px-2.5 py-1.5 text-xs"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label
                          className="block text-[11px] mb-1"
                          style={{ color: "var(--bf-text-muted)" }}
                        >
                          Executável (.exe / .lnk)
                        </label>
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={
                              comp.target.kind === "desktop" ? comp.target.path : ""
                            }
                            onChange={(e) =>
                              updateCompanion(idx, {
                                target: {
                                  kind: "desktop",
                                  path: e.target.value,
                                  args:
                                    comp.target.kind === "desktop"
                                      ? comp.target.args
                                      : null,
                                  workingDir: null,
                                  processName:
                                    comp.target.kind === "desktop"
                                      ? comp.target.processName
                                      : null,
                                },
                              })
                            }
                            placeholder="C:\Program Files\...\app.exe"
                            className="bf-input flex-1 px-2.5 py-1.5 text-xs font-mono"
                          />
                          <button
                            type="button"
                            onClick={() => handleBrowseCompanionExe(idx)}
                            className="bf-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs cursor-pointer"
                          >
                            <FolderOpen className="w-3.5 h-3.5" />
                            Procurar
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label
                          className="flex items-center gap-1 text-[11px] mb-1"
                          style={{ color: "var(--bf-text-muted)" }}
                        >
                          <Terminal className="w-3 h-3" />
                          Argumentos (opcional)
                        </label>
                        <input
                          type="text"
                          value={
                            comp.target.kind === "desktop"
                              ? comp.target.args ?? ""
                              : ""
                          }
                          onChange={(e) =>
                            updateCompanion(idx, {
                              target: {
                                kind: "desktop",
                                path:
                                  comp.target.kind === "desktop"
                                    ? comp.target.path
                                    : "",
                                args: e.target.value || null,
                                workingDir: null,
                                processName:
                                  comp.target.kind === "desktop"
                                    ? comp.target.processName
                                    : null,
                              },
                            })
                          }
                          placeholder="--minimized --start-replay-buffer"
                          className="bf-input w-full px-2.5 py-1.5 text-xs font-mono"
                        />
                      </div>

                      <div>
                        <label
                          className="block text-[11px] mb-1"
                          style={{ color: "var(--bf-text-muted)" }}
                        >
                          Processo p/ encerrar (opcional)
                        </label>
                        <input
                          type="text"
                          value={
                            comp.target.kind === "desktop"
                              ? comp.target.processName ?? ""
                              : ""
                          }
                          onChange={(e) =>
                            updateCompanion(idx, {
                              target: {
                                kind: "desktop",
                                path:
                                  comp.target.kind === "desktop"
                                    ? comp.target.path
                                    : "",
                                args:
                                  comp.target.kind === "desktop"
                                    ? comp.target.args
                                    : null,
                                workingDir: null,
                                processName: e.target.value || null,
                              },
                            })
                          }
                          placeholder="Automático (ex: obs64.exe)"
                          className="bf-input w-full px-2.5 py-1.5 text-xs font-mono"
                        />
                      </div>
                    </div>

                    <div
                      className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2.5"
                      style={{ borderTop: "1px solid var(--bf-border)" }}
                    >
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <label
                          className="inline-flex items-center gap-1.5 cursor-pointer"
                          style={{ color: "var(--bf-text-secondary)" }}
                        >
                          <input
                            type="checkbox"
                            checked={comp.autoLaunch}
                            onChange={(e) =>
                              updateCompanion(idx, {
                                autoLaunch: e.target.checked,
                              })
                            }
                            className="accent-[#E5A91A]"
                          />
                          Iniciar junto
                        </label>
                        {comp.autoLaunch && (
                          <div
                            className="inline-flex items-center gap-1"
                            style={{ color: "var(--bf-text-muted)" }}
                          >
                            <span>delay</span>
                            <input
                              type="number"
                              min={0}
                              max={300}
                              value={comp.launchDelaySecs}
                              onChange={(e) =>
                                updateCompanion(idx, {
                                  launchDelaySecs: Math.max(
                                    0,
                                    Number(e.target.value) || 0
                                  ),
                                })
                              }
                              className="bf-input w-14 px-1.5 py-0.5 text-xs font-mono tabular"
                            />
                            <span>s</span>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <label
                          className="inline-flex items-center gap-1.5 cursor-pointer"
                          style={{ color: "var(--bf-text-secondary)" }}
                        >
                          <input
                            type="checkbox"
                            checked={comp.autoCloseOnExit}
                            onChange={(e) =>
                              updateCompanion(idx, {
                                autoCloseOnExit: e.target.checked,
                              })
                            }
                            className="accent-[#E5A91A]"
                          />
                          Fechar ao sair
                        </label>
                        {comp.autoCloseOnExit && (
                          <div
                            className="inline-flex items-center gap-1"
                            style={{ color: "var(--bf-text-muted)" }}
                          >
                            <span>delay</span>
                            <input
                              type="number"
                              min={0}
                              max={300}
                              value={comp.closeDelaySecs}
                              onChange={(e) =>
                                updateCompanion(idx, {
                                  closeDelaySecs: Math.max(
                                    0,
                                    Number(e.target.value) || 0
                                  ),
                                })
                              }
                              className="bf-input w-14 px-1.5 py-0.5 text-xs font-mono tabular"
                            />
                            <span>s</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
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
                      await onDeleteTrigger(draft.id);
                      setSelectedId(null);
                    }}
                    className="bf-btn-ghost inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs cursor-pointer"
                    style={{ color: "var(--bf-coral)" }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Excluir gatilho
                  </button>
                )}
              </div>

              <button
                type="submit"
                disabled={saving}
                className="bf-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? "Salvando..." : "Salvar Gatilho"}
              </button>
            </div>
          </form>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-10 text-center space-y-3">
            <h2
              className="text-lg font-semibold tracking-tight"
              style={{ color: "var(--bf-text)" }}
            >
              Automatize auxiliares de jogos e ferramentas
            </h2>
            <p
              className="text-sm max-w-md"
              style={{ color: "var(--bf-text-muted)" }}
            >
              Detecte quando <code className="font-mono">cs2.exe</code> ou outro programa abre e dispare Discord, OBS ou overlays com atraso e fechamento automático.
            </p>
            <button
              type="button"
              onClick={startNew}
              className="bf-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Criar Primeiro Gatilho
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
