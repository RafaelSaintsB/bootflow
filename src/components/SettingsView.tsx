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
} from "lucide-react";
import { api } from "../api";
import type { AppSettings } from "../types";

interface SettingsViewProps {
  settings: AppSettings;
  onSaveSettings: (settings: AppSettings) => Promise<void>;
  onToggleHoliday: (enabled: boolean, until?: string | null) => Promise<void>;
  onTogglePauseAll: (enabled: boolean, until?: string | null) => Promise<void>;
  onTestWarning: () => Promise<void>;
  onTestLaunchWarning: () => Promise<void>;
  onImportJson: (json: string) => Promise<void>;
}

export function SettingsView({
  settings,
  onSaveSettings,
  onToggleHoliday,
  onTogglePauseAll,
  onTestWarning,
  onTestLaunchWarning,
  onImportJson,
}: SettingsViewProps) {
  const [draft, setDraft] = useState<AppSettings>({ ...settings });
  const [savedToast, setSavedToast] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [holidayUntil, setHolidayUntil] = useState(settings.holidayUntil ?? "");
  const [pauseAllUntil, setPauseAllUntil] = useState(
    settings.pauseAllUntil ?? ""
  );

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
            Inicialização com o Windows, fila sequencial, Modo Feriado, Pausa Total e backup.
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

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div>
            <label className="block text-xs text-zinc-500 mb-1">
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
              className="w-full rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800 px-3 py-2 text-sm font-mono"
            />
          </div>

          <div>
            <label className="block text-xs text-zinc-500 mb-1">
              Aviso padrão abertura (seg)
            </label>
            <input
              type="number"
              min={0}
              max={120}
              value={draft.defaultLaunchWarnSecs}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  defaultLaunchWarnSecs: Math.max(
                    0,
                    Number(e.target.value) || 0
                  ),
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
              Veja na prática como aparecem os popups no canto inferior direito antes de abrir ou encerrar um app.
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
            Exporte ou restaure suas regras e perfis em formato JSON.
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
