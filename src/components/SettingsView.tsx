import { useState } from "react";
import {
  BellRing,
  Download,
  Upload,
  Moon,
  Sun,
  Palmtree,
  PowerOff,
  Save,
  Check,
  Rocket,
  SlidersHorizontal,
} from "lucide-react";
import { api } from "../api";
import {
  DAYS_PT,
  PLACEMENT_LABELS,
  SCHEDULE_MODE_LABELS,
  type AppSettings,
  type DefaultRuleTemplate,
  type Profile,
  type ScheduleMode,
  type WindowPlacementMode,
} from "../types";

interface SettingsViewProps {
  settings: AppSettings;
  profiles: Profile[];
  onSaveSettings: (settings: AppSettings) => Promise<void>;
  onToggleHoliday: (enabled: boolean, until?: string | null) => Promise<void>;
  onTogglePauseAll: (enabled: boolean, until?: string | null) => Promise<void>;
  onTestWarning: () => Promise<void>;
  onTestLaunchWarning: () => Promise<void>;
  onImportJson: (json: string) => Promise<void>;
}

export function SettingsView({
  settings,
  profiles,
  onSaveSettings,
  onToggleHoliday,
  onTogglePauseAll,
  onTestWarning,
  onTestLaunchWarning,
  onImportJson,
}: SettingsViewProps) {
  const [draft, setDraft] = useState<AppSettings>(() =>
    structuredClone(settings)
  );
  const [savedToast, setSavedToast] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [holidayUntil, setHolidayUntil] = useState(settings.holidayUntil ?? "");
  const [pauseAllUntil, setPauseAllUntil] = useState(
    settings.pauseAllUntil ?? ""
  );

  const tpl = draft.defaultRuleTemplate;
  const updateTpl = (patch: Partial<DefaultRuleTemplate>) => {
    setDraft((prev) => ({
      ...prev,
      defaultRuleTemplate: {
        ...prev.defaultRuleTemplate,
        ...patch,
      },
    }));
  };

  const toggleTplDay = (day: number) => {
    const exists = tpl.days.includes(day);
    const next = exists
      ? tpl.days.filter((d) => d !== day)
      : [...tpl.days, day].sort((a, b) => a - b);
    updateTpl({ days: next });
  };

  const handleSave = async () => {
    setStatusMsg(null);
    try {
      await onSaveSettings(draft);
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2000);
    } catch (e) {
      setStatusMsg(`Erro ao salvar: ${String(e)}`);
    }
  };

  const handleExport = async () => {
    try {
      const json = await api.exportConfigJson();
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `bootflow-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMsg("Backup exportado com sucesso.");
    } catch (e) {
      setStatusMsg(`Erro ao exportar: ${String(e)}`);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await onImportJson(text);
      setStatusMsg("Configurações importadas com sucesso.");
    } catch (err) {
      setStatusMsg(`Erro ao importar backup: ${String(err)}`);
    }
    e.target.value = "";
  };

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="max-w-3xl space-y-5">
        <div
          className="flex flex-wrap items-center justify-between gap-4 pb-4"
          style={{ borderBottom: "1px solid var(--bf-border)" }}
        >
          <div>
            <h1
              className="text-xl font-bold tracking-tight"
              style={{ color: "var(--bf-text)" }}
            >
              Configurações
            </h1>
            <p className="text-xs mt-0.5" style={{ color: "var(--bf-text-muted)" }}>
              Inicialização, modelo padrão de regras, fila sequencial, pausas e backup.
            </p>
          </div>

          <button
            onClick={handleSave}
            className="bf-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer"
          >
            {savedToast ? (
              <>
                <Check className="w-3.5 h-3.5" />
                Salvo
              </>
            ) : (
              <>
                <Save className="w-3.5 h-3.5" />
                Salvar Alterações
              </>
            )}
          </button>
        </div>

        {statusMsg && (
          <div
            className="rounded-lg px-4 py-2.5 text-xs font-medium"
            style={{
              backgroundColor: "var(--bf-accent-soft)",
              border: "1px solid var(--bf-accent-border)",
              color: "var(--bf-accent)",
            }}
          >
            {statusMsg}
          </div>
        )}

        {/* Default Rule Template */}
        <div
          className="rounded-xl p-5 space-y-4"
          style={{
            backgroundColor: "var(--bf-surface)",
            border: "1px solid var(--bf-border)",
          }}
        >
          <div className="flex items-center gap-2">
            <SlidersHorizontal
              className="w-4 h-4"
              style={{ color: "var(--bf-accent)" }}
            />
            <div>
              <h2 className="text-sm font-semibold" style={{ color: "var(--bf-text)" }}>
                Modelo de Regra Padrão
              </h2>
              <p className="text-xs" style={{ color: "var(--bf-text-muted)" }}>
                Valores pré-preenchidos ao criar novas regras ou migrar do Startup.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                className="block text-[11px] mb-1"
                style={{ color: "var(--bf-text-muted)" }}
              >
                Perfil padrão
              </label>
              <select
                value={tpl.profileId ?? ""}
                onChange={(e) => updateTpl({ profileId: e.target.value || null })}
                className="bf-input w-full px-3 py-1.5 text-xs"
              >
                <option value="">Sem perfil</option>
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                className="block text-[11px] mb-1"
                style={{ color: "var(--bf-text-muted)" }}
              >
                Tipo de gatilho
              </label>
              <select
                value={tpl.scheduleMode}
                onChange={(e) =>
                  updateTpl({ scheduleMode: e.target.value as ScheduleMode })
                }
                className="bf-input w-full px-3 py-1.5 text-xs"
              >
                {(
                  Object.entries(SCHEDULE_MODE_LABELS) as Array<
                    [ScheduleMode, string]
                  >
                ).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                className="block text-[11px] mb-1"
                style={{ color: "var(--bf-text-muted)" }}
              >
                Posição de janela
              </label>
              <select
                value={tpl.windowPlacementMode}
                onChange={(e) =>
                  updateTpl({
                    windowPlacementMode: e.target.value as WindowPlacementMode,
                  })
                }
                className="bf-input w-full px-3 py-1.5 text-xs"
              >
                {(
                  Object.entries(PLACEMENT_LABELS) as Array<
                    [WindowPlacementMode, string]
                  >
                ).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1">
              {DAYS_PT.map((d) => {
                const on = tpl.days.includes(d.id);
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => toggleTplDay(d.id)}
                    className="px-2.5 py-1 rounded font-mono text-xs font-bold cursor-pointer"
                    style={
                      on
                        ? {
                            backgroundColor: "var(--bf-accent)",
                            color: "var(--bf-accent-ink)",
                          }
                        : {
                            backgroundColor: "var(--bf-field)",
                            border: "1px solid var(--bf-border)",
                            color: "var(--bf-text-muted)",
                          }
                    }
                  >
                    {d.short}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span style={{ color: "var(--bf-text-muted)" }}>Início</span>
              <input
                type="time"
                value={tpl.startTime}
                onChange={(e) => updateTpl({ startTime: e.target.value })}
                className="bf-input px-2.5 py-1 text-xs font-mono tabular"
              />
              <span style={{ color: "var(--bf-text-muted)" }}>Fim</span>
              <input
                type="time"
                value={tpl.endTime ?? ""}
                onChange={(e) => updateTpl({ endTime: e.target.value || null })}
                className="bf-input px-2.5 py-1 text-xs font-mono tabular"
              />
            </div>
          </div>

          <div
            className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3"
            style={{ borderTop: "1px solid var(--bf-border)" }}
          >
            <div className="space-y-2.5">
              <label
                className="flex items-center gap-2 text-xs cursor-pointer"
                style={{ color: "var(--bf-text-secondary)" }}
              >
                <input
                  type="checkbox"
                  checked={tpl.notifyOnLaunch}
                  onChange={(e) =>
                    updateTpl({ notifyOnLaunch: e.target.checked })
                  }
                  className="accent-[#E5A91A]"
                />
                <span>Notificar na abertura</span>
                {tpl.notifyOnLaunch && (
                  <>
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={tpl.warnBeforeLaunchSecs}
                      onChange={(e) =>
                        updateTpl({
                          warnBeforeLaunchSecs: Math.max(
                            1,
                            Number(e.target.value) || 10
                          ),
                        })
                      }
                      className="bf-input w-14 px-2 py-0.5 text-xs font-mono tabular"
                    />
                    <span style={{ color: "var(--bf-text-muted)" }}>s</span>
                  </>
                )}
              </label>

              <label
                className="flex items-center gap-2 text-xs cursor-pointer"
                style={{ color: "var(--bf-text-secondary)" }}
              >
                <input
                  type="checkbox"
                  checked={tpl.launchOnBootIfInWindow}
                  onChange={(e) =>
                    updateTpl({ launchOnBootIfInWindow: e.target.checked })
                  }
                  className="accent-[#E5A91A]"
                />
                <span>Abrir ao ligar o PC se dentro da janela</span>
              </label>
            </div>

            <div className="space-y-2.5">
              <label
                className="flex items-center gap-2 text-xs cursor-pointer"
                style={{ color: "var(--bf-text-secondary)" }}
              >
                <input
                  type="checkbox"
                  checked={tpl.autoClose}
                  onChange={(e) => updateTpl({ autoClose: e.target.checked })}
                  className="accent-[#E5A91A]"
                />
                <span>Auto-fechar ativado por padrão</span>
              </label>

              <label
                className="flex items-center gap-2 text-xs cursor-pointer"
                style={{ color: "var(--bf-text-secondary)" }}
              >
                <input
                  type="checkbox"
                  checked={tpl.notifyOnClose}
                  onChange={(e) => updateTpl({ notifyOnClose: e.target.checked })}
                  className="accent-[#E5A91A]"
                />
                <span>Notificar ao encerrar</span>
                {tpl.notifyOnClose && (
                  <>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={tpl.warnBeforeCloseMins}
                      onChange={(e) =>
                        updateTpl({
                          warnBeforeCloseMins: Math.max(
                            1,
                            Number(e.target.value) || 5
                          ),
                        })
                      }
                      className="bf-input w-14 px-2 py-0.5 text-xs font-mono tabular"
                    />
                    <span style={{ color: "var(--bf-text-muted)" }}>min</span>
                  </>
                )}
              </label>
            </div>
          </div>
        </div>

        {/* Windows & Tray */}
        <div
          className="rounded-xl p-5 space-y-4"
          style={{
            backgroundColor: "var(--bf-surface)",
            border: "1px solid var(--bf-border)",
          }}
        >
          <h2 className="text-sm font-semibold" style={{ color: "var(--bf-text)" }}>
            Inicialização e Bandeja do Sistema
          </h2>

          {[
            {
              title: "Iniciar BootFlow junto com o Windows",
              sub: "Necessário para assumir a fila sequencial assim que o PC ligar.",
              checked: draft.startWithWindows,
              toggle: () =>
                setDraft({ ...draft, startWithWindows: !draft.startWithWindows }),
            },
            {
              title: "Iniciar minimizado na bandeja (System Tray)",
              sub: "Roda silenciosamente ao lado do relógio sem abrir a janela principal.",
              checked: draft.startMinimizedToTray,
              toggle: () =>
                setDraft({
                  ...draft,
                  startMinimizedToTray: !draft.startMinimizedToTray,
                }),
            },
            {
              title: "Ao fechar a janela, manter na bandeja",
              sub: "Mantém o agendador ativo em segundo plano.",
              checked: draft.closeToTray,
              toggle: () =>
                setDraft({ ...draft, closeToTray: !draft.closeToTray }),
            },
          ].map((row) => (
            <div
              key={row.title}
              className="flex items-center justify-between gap-4"
            >
              <div>
                <p className="text-xs font-semibold" style={{ color: "var(--bf-text)" }}>
                  {row.title}
                </p>
                <p className="text-[11px] mt-0.5" style={{ color: "var(--bf-text-muted)" }}>
                  {row.sub}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={row.checked}
                data-checked={row.checked}
                onClick={row.toggle}
                className="bf-switch"
              >
                <span className="bf-switch-thumb" />
              </button>
            </div>
          ))}
        </div>

        {/* Holiday & Pause All */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div
            className="rounded-xl p-5 space-y-3"
            style={{
              backgroundColor: "var(--bf-surface)",
              border: "1px solid var(--bf-border)",
            }}
          >
            <div className="flex items-center gap-2">
              <Palmtree className="w-4 h-4" style={{ color: "var(--bf-amber)" }} />
              <h2 className="text-sm font-semibold" style={{ color: "var(--bf-text)" }}>
                Modo Feriado (Só Trabalho)
              </h2>
            </div>
            <p className="text-xs" style={{ color: "var(--bf-text-muted)" }}>
              Pausa apenas perfis marcados como Trabalho. Pessoal e Estudos seguem ativos.
            </p>
            <div>
              <label
                className="block text-[11px] mb-1"
                style={{ color: "var(--bf-text-muted)" }}
              >
                Retomar automaticamente após (opcional)
              </label>
              <input
                type="date"
                value={holidayUntil}
                onChange={(e) => setHolidayUntil(e.target.value)}
                className="bf-input w-full px-3 py-1.5 text-xs font-mono"
              />
            </div>
            <button
              onClick={() =>
                onToggleHoliday(!settings.holidayMode, holidayUntil || null)
              }
              className="w-full py-2 rounded-lg text-xs font-bold cursor-pointer"
              style={
                settings.holidayMode
                  ? {
                      backgroundColor: "var(--bf-mint-soft)",
                      border: "1px solid var(--bf-mint-border)",
                      color: "var(--bf-mint)",
                    }
                  : {
                      backgroundColor: "var(--bf-accent)",
                      color: "var(--bf-accent-ink)",
                    }
              }
            >
              {settings.holidayMode
                ? "Desativar Modo Feriado"
                : "Ativar Modo Feriado"}
            </button>
          </div>

          <div
            className="rounded-xl p-5 space-y-3"
            style={{
              backgroundColor: "var(--bf-surface)",
              border: "1px solid var(--bf-border)",
            }}
          >
            <div className="flex items-center gap-2">
              <PowerOff className="w-4 h-4" style={{ color: "var(--bf-coral)" }} />
              <h2 className="text-sm font-semibold" style={{ color: "var(--bf-text)" }}>
                Pausa Total (Todos os Perfis)
              </h2>
            </div>
            <p className="text-xs" style={{ color: "var(--bf-text-muted)" }}>
              Suspende todas as aberturas e fechamentos automáticos de qualquer perfil.
            </p>
            <div>
              <label
                className="block text-[11px] mb-1"
                style={{ color: "var(--bf-text-muted)" }}
              >
                Retomar automaticamente após (opcional)
              </label>
              <input
                type="date"
                value={pauseAllUntil}
                onChange={(e) => setPauseAllUntil(e.target.value)}
                className="bf-input w-full px-3 py-1.5 text-xs font-mono"
              />
            </div>
            <button
              onClick={() =>
                onTogglePauseAll(!settings.pauseAllMode, pauseAllUntil || null)
              }
              className="w-full py-2 rounded-lg text-xs font-bold cursor-pointer"
              style={
                settings.pauseAllMode
                  ? {
                      backgroundColor: "var(--bf-mint-soft)",
                      border: "1px solid var(--bf-mint-border)",
                      color: "var(--bf-mint)",
                    }
                  : {
                      backgroundColor: "var(--bf-coral)",
                      color: "#ffffff",
                    }
              }
            >
              {settings.pauseAllMode
                ? "Desativar Pausa Total"
                : "Ativar Pausa Total"}
            </button>
          </div>
        </div>

        {/* Queue, Theme & Notification Tests */}
        <div
          className="rounded-xl p-5 space-y-4"
          style={{
            backgroundColor: "var(--bf-surface)",
            border: "1px solid var(--bf-border)",
          }}
        >
          <h2 className="text-sm font-semibold" style={{ color: "var(--bf-text)" }}>
            Fila Sequencial, Notificações e Aparência
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                className="block text-[11px] mb-1"
                style={{ color: "var(--bf-text-muted)" }}
              >
                Intervalo entre apps (seg)
              </label>
              <input
                type="number"
                min={1}
                max={120}
                value={draft.launchGapSecs}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    launchGapSecs: Math.max(1, Number(e.target.value) || 5),
                  })
                }
                className="bf-input w-full px-3 py-1.5 text-sm font-mono tabular"
              />
            </div>

            <div>
              <label
                className="block text-[11px] mb-1"
                style={{ color: "var(--bf-text-muted)" }}
              >
                Adiamento padrão (min)
              </label>
              <input
                type="number"
                min={5}
                max={120}
                value={draft.defaultSnoozeMins}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    defaultSnoozeMins: Math.max(5, Number(e.target.value) || 15),
                  })
                }
                className="bf-input w-full px-3 py-1.5 text-sm font-mono tabular"
              />
            </div>

            <div>
              <label
                className="block text-[11px] mb-1"
                style={{ color: "var(--bf-text-muted)" }}
              >
                Tema
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setDraft({ ...draft, theme: "dark" })}
                  className="inline-flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                  style={
                    draft.theme !== "light"
                      ? {
                          backgroundColor: "var(--bf-accent)",
                          color: "var(--bf-accent-ink)",
                        }
                      : {
                          backgroundColor: "var(--bf-field)",
                          border: "1px solid var(--bf-border)",
                          color: "var(--bf-text-secondary)",
                        }
                  }
                >
                  <Moon className="w-3.5 h-3.5" />
                  Grafite
                </button>
                <button
                  type="button"
                  onClick={() => setDraft({ ...draft, theme: "light" })}
                  className="inline-flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                  style={
                    draft.theme === "light"
                      ? {
                          backgroundColor: "var(--bf-accent)",
                          color: "var(--bf-accent-ink)",
                        }
                      : {
                          backgroundColor: "var(--bf-field)",
                          border: "1px solid var(--bf-border)",
                          color: "var(--bf-text-secondary)",
                        }
                  }
                >
                  <Sun className="w-3.5 h-3.5" />
                  Claro
                </button>
              </div>
            </div>
          </div>

          <div
            className="pt-3 flex flex-wrap items-center justify-between gap-3"
            style={{ borderTop: "1px solid var(--bf-border)" }}
          >
            <div>
              <p className="text-xs font-semibold" style={{ color: "var(--bf-text)" }}>
                Testar janelas flutuantes de notificação
              </p>
              <p className="text-[11px]" style={{ color: "var(--bf-text-muted)" }}>
                Dispara os popups no canto inferior direito do Windows.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onTestLaunchWarning}
                className="bf-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
                style={{ color: "var(--bf-accent)" }}
              >
                <Rocket className="w-3.5 h-3.5" />
                Testar Abertura
              </button>
              <button
                type="button"
                onClick={onTestWarning}
                className="bf-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
                style={{ color: "var(--bf-coral)" }}
              >
                <BellRing className="w-3.5 h-3.5" />
                Testar Encerramento
              </button>
            </div>
          </div>
        </div>

        {/* Backup */}
        <div
          className="rounded-xl p-5 flex flex-wrap items-center justify-between gap-4"
          style={{
            backgroundColor: "var(--bf-surface)",
            border: "1px solid var(--bf-border)",
          }}
        >
          <div>
            <h2 className="text-sm font-semibold" style={{ color: "var(--bf-text)" }}>
              Backup das Configurações
            </h2>
            <p className="text-xs" style={{ color: "var(--bf-text-muted)" }}>
              Exporte ou restaure regras, perfis e gatilhos em JSON.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="bf-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar JSON
            </button>
            <label className="bf-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              Importar JSON
              <input
                type="file"
                accept=".json"
                onChange={handleImportFile}
                className="hidden"
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
