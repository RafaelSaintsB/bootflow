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
      setStatusMsg("Backup exportado com sucesso!");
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
      setStatusMsg("Configurações importadas com sucesso!");
    } catch (err) {
      setStatusMsg(`Erro ao importar backup: ${String(err)}`);
    }
    e.target.value = "";
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
            Configurações
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Inicialização, regra padrão, fila sequencial, Modo Feriado, Pausa Total e backup.
          </p>
        </div>

        <button
          onClick={handleSave}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm transition cursor-pointer"
        >
          {savedToast ? (
            <>
              <Check className="w-4 h-4" />
              Salvo!
            </>
          ) : (
            <>
              <Save className="w-4 h-4" />
              Salvar Alterações
            </>
          )}
        </button>
      </div>

      {statusMsg && (
        <div className="rounded-xl bg-indigo-500/10 border border-indigo-500/30 px-4 py-2.5 text-sm text-indigo-600 dark:text-indigo-300">
          {statusMsg}
        </div>
      )}

      {/* Default Rule Template */}
      <div className="rounded-2xl bg-white dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-indigo-500" />
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
              Modelo de Regra Padrão
            </h2>
            <p className="text-xs text-zinc-500">
              Toda vez que você criar uma nova regra (ou migrar do Startup), esses valores serão pré-preenchidos automaticamente.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div>
            <label className="block text-xs text-zinc-500 mb-1">
              Perfil padrão
            </label>
            <select
              value={tpl.profileId ?? ""}
              onChange={(e) =>
                updateTpl({ profileId: e.target.value || null })
              }
              className="w-full rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800 px-3 py-2 text-xs"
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
            <label className="block text-xs text-zinc-500 mb-1">
              Tipo de gatilho padrão
            </label>
            <select
              value={tpl.scheduleMode}
              onChange={(e) =>
                updateTpl({ scheduleMode: e.target.value as ScheduleMode })
              }
              className="w-full rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800 px-3 py-2 text-xs"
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
            <label className="block text-xs text-zinc-500 mb-1">
              Posição de janela padrão
            </label>
            <select
              value={tpl.windowPlacementMode}
              onChange={(e) =>
                updateTpl({
                  windowPlacementMode: e.target.value as WindowPlacementMode,
                })
              }
              className="w-full rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800 px-3 py-2 text-xs"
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

        {/* Default Days + Hours */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {DAYS_PT.map((d) => {
              const on = tpl.days.includes(d.id);
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => toggleTplDay(d.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                    on
                      ? "bg-indigo-600 text-white"
                      : "bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
                  }`}
                >
                  {d.short}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs text-zinc-500">Início:</label>
            <input
              type="time"
              value={tpl.startTime}
              onChange={(e) => updateTpl({ startTime: e.target.value })}
              className="rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800 px-2.5 py-1 text-xs font-mono"
            />
            <label className="text-xs text-zinc-500">Fim:</label>
            <input
              type="time"
              value={tpl.endTime ?? ""}
              onChange={(e) =>
                updateTpl({ endTime: e.target.value || null })
              }
              className="rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800 px-2.5 py-1 text-xs font-mono"
            />
          </div>
        </div>

        {/* Default Notification & Auto-Close Toggles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-zinc-200 dark:border-zinc-800">
          <div className="space-y-2.5">
            <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={tpl.notifyOnLaunch}
                onChange={(e) =>
                  updateTpl({ notifyOnLaunch: e.target.checked })
                }
                className="accent-indigo-500"
              />
              <span>Notificar antes de abrir</span>
              {tpl.notifyOnLaunch && (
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
                  className="w-16 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800 px-2 py-0.5 text-xs font-mono"
                />
              )}
              {tpl.notifyOnLaunch && <span className="text-zinc-400">seg</span>}
            </label>

            <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={tpl.launchOnBootIfInWindow}
                onChange={(e) =>
                  updateTpl({ launchOnBootIfInWindow: e.target.checked })
                }
                className="accent-indigo-500"
              />
              <span>Abrir ao ligar o PC se dentro da janela</span>
            </label>
          </div>

          <div className="space-y-2.5">
            <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={tpl.autoClose}
                onChange={(e) => updateTpl({ autoClose: e.target.checked })}
                className="accent-indigo-500"
              />
              <span>Ativar encerramento automático por padrão</span>
            </label>

            <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={tpl.notifyOnClose}
                onChange={(e) => updateTpl({ notifyOnClose: e.target.checked })}
                className="accent-indigo-500"
              />
              <span>Notificar antes de encerrar</span>
              {tpl.notifyOnClose && (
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
                  className="w-16 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800 px-2 py-0.5 text-xs font-mono"
                />
              )}
              {tpl.notifyOnClose && <span className="text-zinc-400">min</span>}
            </label>
          </div>
        </div>
      </div>

      {/* Windows & Tray */}
      <div className="rounded-2xl bg-white dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
        <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
          Inicialização e Bandeja do Sistema
        </h2>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
              Iniciar o BootFlow junto com o Windows
            </p>
            <p className="text-xs text-zinc-500">
              Essencial para gerenciar seus apps automaticamente assim que o computador liga.
            </p>
          </div>
          <input
            type="checkbox"
            checked={draft.startWithWindows}
            onChange={(e) =>
              setDraft({ ...draft, startWithWindows: e.target.checked })
            }
            className="w-4 h-4 accent-indigo-600"
          />
        </label>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
              Iniciar minimizado na bandeja do sistema (System Tray)
            </p>
            <p className="text-xs text-zinc-500">
              Ao ligar o PC, roda silenciosamente no relógio do Windows sem abrir a janela principal.
            </p>
          </div>
          <input
            type="checkbox"
            checked={draft.startMinimizedToTray}
            onChange={(e) =>
              setDraft({ ...draft, startMinimizedToTray: e.target.checked })
            }
            className="w-4 h-4 accent-indigo-600"
          />
        </label>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
              Ao clicar no "X", minimizar para a bandeja em vez de encerrar
            </p>
            <p className="text-xs text-zinc-500">
              Mantém o agendador ativo em segundo plano. Para sair totalmente, use o menu da bandeja.
            </p>
          </div>
          <input
            type="checkbox"
            checked={draft.closeToTray}
            onChange={(e) =>
              setDraft({ ...draft, closeToTray: e.target.checked })
            }
            className="w-4 h-4 accent-indigo-600"
          />
        </label>
      </div>

      {/* Holiday Mode & Pause All Mode */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-white dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 p-5 space-y-3.5">
          <div className="flex items-center gap-2">
            <Palmtree className="w-4 h-4 text-amber-500" />
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
              Modo Feriado (Só Trabalho)
            </h2>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Pausa apenas os perfis marcados como <strong>Pausa no Feriado</strong> (ex.: Trabalho). Apps pessoais continuam normais.
          </p>
          <div className="space-y-2.5">
            <div>
              <label className="block text-[11px] text-zinc-500 mb-1">
                Pausar até (opcional)
              </label>
              <input
                type="date"
                value={holidayUntil}
                onChange={(e) => setHolidayUntil(e.target.value)}
                className="w-full rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800 px-3 py-1.5 text-xs"
              />
            </div>
            <button
              onClick={() =>
                onToggleHoliday(!settings.holidayMode, holidayUntil || null)
              }
              className={`w-full px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                settings.holidayMode
                  ? "bg-emerald-600 hover:bg-emerald-500 text-white"
                  : "bg-amber-500 hover:bg-amber-400 text-zinc-950"
              }`}
            >
              {settings.holidayMode
                ? "Desativar Modo Feriado"
                : "Ativar Modo Feriado"}
            </button>
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 p-5 space-y-3.5">
          <div className="flex items-center gap-2">
            <PowerOff className="w-4 h-4 text-rose-500" />
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
              Pausa Total (Todos os Perfis)
            </h2>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Desabilita absolutamente <strong>todos os perfis e regras automáticas</strong> (trabalho, pessoal, estudos, boot).
          </p>
          <div className="space-y-2.5">
            <div>
              <label className="block text-[11px] text-zinc-500 mb-1">
                Pausar tudo até (opcional)
              </label>
              <input
                type="date"
                value={pauseAllUntil}
                onChange={(e) => setPauseAllUntil(e.target.value)}
                className="w-full rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800 px-3 py-1.5 text-xs"
              />
            </div>
            <button
              onClick={() =>
                onTogglePauseAll(!settings.pauseAllMode, pauseAllUntil || null)
              }
              className={`w-full px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                settings.pauseAllMode
                  ? "bg-emerald-600 hover:bg-emerald-500 text-white"
                  : "bg-rose-600 hover:bg-rose-500 text-white"
              }`}
            >
              {settings.pauseAllMode
                ? "Desativar Pausa Total"
                : "Ativar Pausa Total"}
            </button>
          </div>
        </div>
      </div>

      {/* Scheduler, Sequential Queue & Appearance */}
      <div className="rounded-2xl bg-white dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
        <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
          Fila Sequencial, Notificações e Tema
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div>
            <label className="block text-xs text-zinc-500 mb-1">
              Intervalo entre apps na fila (seg)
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
              className="w-full rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800 px-3 py-2 text-sm font-mono"
            />
          </div>

          <div>
            <label className="block text-xs text-zinc-500 mb-1">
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
              className="w-full rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800 px-3 py-2 text-sm font-mono"
            />
          </div>

          <div>
            <label className="block text-xs text-zinc-500 mb-1">
              Aparência
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setDraft({ ...draft, theme: "dark" })}
                className={`inline-flex items-center justify-center gap-1 py-2 rounded-xl text-xs font-medium border cursor-pointer ${
                  draft.theme === "dark"
                    ? "bg-indigo-600 border-indigo-500 text-white"
                    : "bg-zinc-50 dark:bg-zinc-950 border-zinc-300 dark:border-zinc-800"
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                Escuro
              </button>
              <button
                type="button"
                onClick={() => setDraft({ ...draft, theme: "light" })}
                className={`inline-flex items-center justify-center gap-1 py-2 rounded-xl text-xs font-medium border cursor-pointer ${
                  draft.theme === "light"
                    ? "bg-indigo-600 border-indigo-500 text-white"
                    : "bg-zinc-50 dark:bg-zinc-950 border-zinc-300 dark:border-zinc-800"
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                Claro
              </button>
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Testar janelas flutuantes de notificação
            </p>
            <p className="text-[11px] text-zinc-500">
              Veja na prática os popups no canto inferior direito antes de abrir ou encerrar um app.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onTestLaunchWarning}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-indigo-600 dark:text-indigo-300 text-xs font-semibold cursor-pointer"
            >
              <Rocket className="w-3.5 h-3.5" />
              Testar Abertura
            </button>
            <button
              type="button"
              onClick={onTestWarning}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-600 dark:text-amber-300 text-xs font-semibold cursor-pointer"
            >
              <BellRing className="w-3.5 h-3.5" />
              Testar Encerramento
            </button>
          </div>
        </div>
      </div>

      {/* Backup */}
      <div className="rounded-2xl bg-white dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
            Backup das Configurações
          </h2>
          <p className="text-xs text-zinc-500">
            Exporte ou restaure suas regras, perfis e gatilhos em formato JSON.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-medium cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar JSON
          </button>
          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-medium cursor-pointer">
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
  );
}
