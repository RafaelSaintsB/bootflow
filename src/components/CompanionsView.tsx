import { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Cpu,
  Pencil,
  Trash2,
  X,
  FolderOpen,
  Play,
  Square,
  RefreshCw,
  Clock,
  Terminal,
  Link2,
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
  const [editing, setEditing] = useState<ProcessTriggerRule | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [runningApps, setRunningApps] = useState<RunningAppInfo[]>([]);
  const [showRunningPicker, setShowRunningPicker] = useState(false);

  const statusMap = useMemo(() => {
    const m = new Map<string, (typeof snapshot.processTriggerStatuses)[number]>();
    for (const s of snapshot.processTriggerStatuses) m.set(s.triggerId, s);
    return m;
  }, [snapshot.processTriggerStatuses]);

  const profileMap = useMemo(() => {
    const m = new Map<string, (typeof snapshot.config.profiles)[number]>();
    for (const p of snapshot.config.profiles) m.set(p.id, p);
    return m;
  }, [snapshot.config.profiles]);

  useEffect(() => {
    if (showRunningPicker) {
      api.listRunningUserApps().then(setRunningApps).catch(() => {});
    }
  }, [showRunningPicker]);

  const handleBrowseTriggerExe = async () => {
    const picked = await api.pickExecutableFile();
    if (!picked || !editing) return;
    const base = picked.split(/[/\\]/).pop() ?? "";
    const cleanName = base.replace(/\.(exe|lnk)$/i, "");
    setEditing({
      ...editing,
      name: editing.name.trim() ? editing.name : `Auxiliares de ${cleanName}`,
      triggerProcessName: base,
      triggerExecutablePath: picked,
    });
  };

  const handleBrowseCompanionExe = async (idx: number) => {
    const picked = await api.pickExecutableFile();
    if (!picked || !editing) return;
    const base = picked.split(/[/\\]/).pop() ?? "";
    const cleanName = base.replace(/\.(exe|lnk|bat|cmd)$/i, "");
    setEditing({
      ...editing,
      companions: editing.companions.map((c, i) => {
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
    if (!editing) return;
    setEditing({
      ...editing,
      companions: editing.companions.map((c, i) =>
        i === idx ? { ...c, ...patch } : c
      ),
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setError(null);

    if (!editing.name.trim()) {
      setError("Informe um nome para este grupo de gatilho.");
      return;
    }
    if (!editing.triggerProcessName.trim()) {
      setError("Informe ou selecione o .exe do programa principal (gatilho).");
      return;
    }
    if (editing.companions.length === 0) {
      setError("Adicione pelo menos um programa auxiliar.");
      return;
    }
    for (const c of editing.companions) {
      if (!c.name.trim()) {
        setError("Informe o nome de todos os programas auxiliares.");
        return;
      }
      if (c.target.kind === "desktop" && !c.target.path.trim()) {
        setError(`Selecione o executável do auxiliar "${c.name}".`);
        return;
      }
    }

    setSaving(true);
    try {
      await onSaveTrigger(editing);
      setEditing(null);
      setShowRunningPicker(false);
    } catch (err) {
      setError(String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
            Gatilhos por App (Companheiros)
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Detecte quando um jogo ou programa principal abre e inicie/encerre automaticamente seus aplicativos auxiliares com argumentos e atrasos personalizados.
          </p>
        </div>

        <button
          onClick={() => {
            setError(null);
            setEditing(
              makeEmptyTrigger(snapshot.config.profiles[0]?.id ?? null)
            );
          }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Novo Gatilho por App
        </button>
      </div>

      {snapshot.config.processTriggers.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-zinc-900/80 border border-dashed border-zinc-300 dark:border-zinc-800 p-10 text-center space-y-3">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-indigo-500/15 text-indigo-500 flex items-center justify-center">
            <Link2 className="w-6 h-6" />
          </div>
          <h3 className="text-base font-semibold text-zinc-900 dark:text-white">
            Automatize programas auxiliares de jogos e ferramentas
          </h3>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-lg mx-auto">
            Exemplo: ao detectar <code className="font-mono">cs2.exe</code> rodando, abrir automaticamente o Discord (após 5s) e um overlay/tracker (com argumentos customizados) — e encerrá-los automaticamente 10s depois de fechar o jogo.
          </p>
          <button
            onClick={() =>
              setEditing(
                makeEmptyTrigger(snapshot.config.profiles[0]?.id ?? null)
              )
            }
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold cursor-pointer"
          >
            Criar Primeiro Gatilho
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {snapshot.config.processTriggers.map((trig) => {
            const st = statusMap.get(trig.id);
            const prof = trig.profileId ? profileMap.get(trig.profileId) : null;
            return (
              <div
                key={trig.id}
                className={`rounded-2xl bg-white dark:bg-zinc-900/90 border p-5 space-y-4 transition ${
                  st?.triggerIsRunning
                    ? "border-emerald-500/40"
                    : "border-zinc-200 dark:border-zinc-800"
                } ${!trig.enabled ? "opacity-65" : ""}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
                      style={{ backgroundColor: prof?.color ?? "#6366f1" }}
                    >
                      <Cpu className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-semibold text-zinc-900 dark:text-white">
                          {trig.name}
                        </h3>
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-mono bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-indigo-500">
                          Quando rodar: {trig.triggerProcessName}
                        </span>
                        {st?.triggerIsRunning ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                            ● Principal rodando
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-zinc-500/15 text-zinc-500">
                            Aguardando processo
                          </span>
                        )}
                      </div>
                      {st?.pendingLabel && (
                        <p className="text-xs text-indigo-500 font-medium mt-1">
                          {st.pendingLabel}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => onToggleTrigger(trig.id, !trig.enabled)}
                      className={`relative w-10 h-6 rounded-full transition cursor-pointer mr-1 ${
                        trig.enabled
                          ? "bg-indigo-600"
                          : "bg-zinc-300 dark:bg-zinc-700"
                      }`}
                    >
                      <span
                        className={`block w-4 h-4 rounded-full bg-white shadow transform transition ${
                          trig.enabled ? "translate-x-5" : "translate-x-1"
                        }`}
                      />
                    </button>
                    <button
                      onClick={() => {
                        setError(null);
                        setEditing(structuredClone(trig));
                      }}
                      className="p-2 rounded-lg text-zinc-500 hover:text-indigo-500 hover:bg-indigo-500/10 cursor-pointer"
                      title="Editar gatilho"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => onDeleteTrigger(trig.id)}
                      className="p-2 rounded-lg text-zinc-500 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                      title="Excluir gatilho"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Companion Apps List */}
                <div className="space-y-2 pl-2 border-l-2 border-indigo-500/30">
                  {trig.companions.map((comp) => (
                    <div
                      key={comp.id}
                      className="rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-zinc-800 dark:text-zinc-100">
                            {comp.name}
                          </span>
                          {comp.autoLaunch && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 text-[10px] font-medium">
                              <Clock className="w-3 h-3" />
                              Abre (+{comp.launchDelaySecs}s)
                            </span>
                          )}
                          {comp.autoCloseOnExit && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-300 text-[10px] font-medium">
                              Fecha ao sair (+{comp.closeDelaySecs}s)
                            </span>
                          )}
                        </div>
                        {comp.target.kind === "desktop" && (
                          <p className="text-[11px] font-mono text-zinc-500 truncate mt-0.5">
                            {comp.target.path}
                            {comp.target.args ? ` ${comp.target.args}` : ""}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => onRunCompanion(trig.id, comp.id)}
                          className="p-1.5 rounded-lg text-zinc-500 hover:text-emerald-500 hover:bg-emerald-500/10 cursor-pointer"
                          title="Testar abertura agora"
                        >
                          <Play className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => onCloseCompanion(trig.id, comp.id)}
                          className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                          title="Encerrar agora"
                        >
                          <Square className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Process Trigger Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-3xl max-h-[92vh] flex flex-col rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200 dark:border-zinc-800">
              <div>
                <h2 className="text-lg font-semibold text-zinc-900 dark:text-white">
                  {editing.id
                    ? "Editar Gatilho por App"
                    : "Novo Gatilho por App (Companheiros)"}
                </h2>
                <p className="text-xs text-zinc-500">
                  Escolha o executável principal (ex: jogo) e configure os auxiliares que abrem e fecham junto com ele.
                </p>
              </div>
              <button
                onClick={() => setEditing(null)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSave}
              className="overflow-y-auto px-6 py-5 space-y-5"
            >
              {error && (
                <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-2.5 text-sm text-rose-500 dark:text-rose-300">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-zinc-500 mb-1">
                    Nome do gatilho
                  </label>
                  <input
                    type="text"
                    value={editing.name}
                    onChange={(e) =>
                      setEditing({ ...editing, name: e.target.value })
                    }
                    placeholder="Ex: Auxiliares do CS2, Ferramentas de Live..."
                    className="w-full rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800 px-3.5 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-500 mb-1">
                    Perfil (opcional)
                  </label>
                  <select
                    value={editing.profileId ?? ""}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        profileId: e.target.value || null,
                      })
                    }
                    className="w-full rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800 px-3 py-2 text-sm"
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

              {/* Primary Trigger Process */}
              <div className="rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                    Programa Principal Monitorado (.exe)
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowRunningPicker((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-500 hover:underline cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    {showRunningPicker
                      ? "Ocultar processos abertos"
                      : "Escolher de apps rodando agora"}
                  </button>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={editing.triggerProcessName}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        triggerProcessName: e.target.value,
                      })
                    }
                    placeholder="Ex: cs2.exe, VALORANT-Win64-Shipping.exe, eldenring.exe"
                    className="flex-1 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 px-3 py-2 text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={handleBrowseTriggerExe}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 px-3 py-2 text-xs font-medium cursor-pointer"
                  >
                    <FolderOpen className="w-4 h-4" />
                    Selecionar .exe
                  </button>
                </div>

                {showRunningPicker && (
                  <div className="max-h-36 overflow-y-auto rounded-lg border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-200 dark:divide-zinc-800 bg-white dark:bg-zinc-900">
                    {runningApps.map((app) => (
                      <button
                        key={app.processName}
                        type="button"
                        onClick={() => {
                          setEditing({
                            ...editing,
                            triggerProcessName: app.processName,
                            triggerExecutablePath: app.executablePath ?? null,
                            name: editing.name.trim()
                              ? editing.name
                              : `Auxiliares de ${app.processName.replace(/\.exe$/i, "")}`,
                          });
                          setShowRunningPicker(false);
                        }}
                        className="w-full px-3 py-2 text-left text-xs hover:bg-indigo-500/15 flex items-center justify-between cursor-pointer"
                      >
                        <span className="font-mono font-semibold">
                          {app.processName}
                        </span>
                        <span className="text-[11px] text-zinc-400 truncate max-w-[55%]">
                          {app.windowTitle ?? app.executablePath ?? ""}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Companions list */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                    Programas Auxiliares (abrem/fecham junto com o principal)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setEditing({
                        ...editing,
                        companions: [
                          ...editing.companions,
                          makeEmptyCompanion(),
                        ],
                      })
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-500 hover:underline cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Adicionar auxiliar
                  </button>
                </div>

                {editing.companions.map((comp, idx) => (
                  <div
                    key={comp.id}
                    className="rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-indigo-500">
                        Auxiliar #{idx + 1}
                      </span>
                      {editing.companions.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setEditing({
                              ...editing,
                              companions: editing.companions.filter(
                                (_, i) => i !== idx
                              ),
                            })
                          }
                          className="p-1 text-rose-500 hover:bg-rose-500/10 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-[11px] text-zinc-500 mb-1">
                          Nome do auxiliar
                        </label>
                        <input
                          type="text"
                          value={comp.name}
                          onChange={(e) =>
                            updateCompanion(idx, { name: e.target.value })
                          }
                          placeholder="Ex: Discord, Overwolf, OBS..."
                          className="w-full rounded-lg bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 px-2.5 py-1.5 text-xs"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[11px] text-zinc-500 mb-1">
                          Executável (.exe / .lnk)
                        </label>
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={
                              comp.target.kind === "desktop"
                                ? comp.target.path
                                : ""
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
                            placeholder="C:\Program Files\...\auxiliar.exe"
                            className="flex-1 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 px-2.5 py-1.5 text-xs font-mono"
                          />
                          <button
                            type="button"
                            onClick={() => handleBrowseCompanionExe(idx)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-200 dark:bg-zinc-800 text-xs cursor-pointer"
                          >
                            <FolderOpen className="w-3.5 h-3.5" />
                            Procurar
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="flex items-center gap-1 text-[11px] text-zinc-500 mb-1">
                          <Terminal className="w-3 h-3" />
                          Linha de comando / argumentos (opcional)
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
                          className="w-full rounded-lg bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 px-2.5 py-1.5 text-xs font-mono"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] text-zinc-500 mb-1">
                          Processo p/ encerrar (opcional — auto)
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
                          placeholder="Ex: obs64.exe"
                          className="w-full rounded-lg bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 px-2.5 py-1.5 text-xs font-mono"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-zinc-200 dark:border-zinc-800">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={comp.autoLaunch}
                            onChange={(e) =>
                              updateCompanion(idx, {
                                autoLaunch: e.target.checked,
                              })
                            }
                            className="accent-emerald-500"
                          />
                          <span>Iniciar junto</span>
                        </label>
                        {comp.autoLaunch && (
                          <div className="inline-flex items-center gap-1 text-zinc-500">
                            <span>delay:</span>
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
                              className="w-14 rounded bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 px-1.5 py-0.5 text-xs font-mono text-zinc-900 dark:text-zinc-100"
                            />
                            <span>s</span>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={comp.autoCloseOnExit}
                            onChange={(e) =>
                              updateCompanion(idx, {
                                autoCloseOnExit: e.target.checked,
                              })
                            }
                            className="accent-amber-500"
                          />
                          <span>Fechar ao sair</span>
                        </label>
                        {comp.autoCloseOnExit && (
                          <div className="inline-flex items-center gap-1 text-zinc-500">
                            <span>delay:</span>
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
                              className="w-14 rounded bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 px-1.5 py-0.5 text-xs font-mono text-zinc-900 dark:text-zinc-100"
                            />
                            <span>s</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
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
                  className="px-5 py-2 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer"
                >
                  {saving ? "Salvando..." : "Salvar Gatilho"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
