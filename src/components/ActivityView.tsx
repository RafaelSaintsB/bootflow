import { CheckCircle2, AlertCircle, Trash2, History } from "lucide-react";
import type { ActivityLogEntry } from "../types";

interface ActivityViewProps {
  logs: ActivityLogEntry[];
  onClear: () => void;
}

const ACTION_LABELS: Record<string, string> = {
  auto_launch: "Abertura automática",
  auto_close: "Encerramento automático",
  manual_launch: "Abertura manual",
  manual_close: "Encerramento manual",
  profile_launch: "Perfil iniciado",
  profile_close: "Perfil encerrado",
  isolation_activate: "Modo Isolamento ativado",
  companion_launch: "Auxiliar aberto (Gatilho)",
  companion_close: "Auxiliar fechado (Gatilho)",
  snooze: "Encerramento adiado",
  snooze_launch: "Abertura adiada",
  skip_launch: "Abertura pulada",
  dismiss_close: "Mantido aberto",
  holiday_on: "Modo Feriado ligado",
  holiday_off: "Modo Feriado desligado",
  holiday_resumed: "Feriado encerrado auto.",
  pause_all_on: "Pausa Total ligada",
  pause_all_off: "Pausa Total desligada",
  pause_all_resumed: "Pausa Total encerrada auto.",
  startup_disable: "Startup desativado",
  startup_enable: "Startup reativado",
  import_config: "Backup importado",
};

export function ActivityView({ logs, onClear }: ActivityViewProps) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
            Histórico de Atividades
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Registro em tempo real de aberturas, encerramentos, adiamentos e alterações de startup.
          </p>
        </div>

        {logs.length > 0 && (
          <button
            onClick={onClear}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:text-rose-500 hover:border-rose-500/40 transition cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Limpar histórico
          </button>
        )}
      </div>

      {logs.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-zinc-900/70 border border-dashed border-zinc-300 dark:border-zinc-800 p-12 text-center space-y-2">
          <History className="w-8 h-8 text-zinc-400 mx-auto" />
          <p className="text-sm text-zinc-500">
            Nenhuma atividade registrada ainda.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl bg-white dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-200 dark:divide-zinc-800/80 overflow-hidden">
          {logs.map((entry) => {
            const dt = new Date(entry.timestamp);
            return (
              <div
                key={entry.id}
                className="px-4 py-3 flex items-start justify-between gap-4"
              >
                <div className="flex items-start gap-3 min-w-0">
                  {entry.success ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-500 mt-0.5 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {entry.ruleName}
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                        {ACTION_LABELS[entry.action] ?? entry.action}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 break-all">
                      {entry.details}
                    </p>
                  </div>
                </div>

                <span className="text-[11px] font-mono text-zinc-400 shrink-0">
                  {dt.toLocaleDateString("pt-BR", {
                    day: "2-digit",
                    month: "2-digit",
                  })}{" "}
                  {dt.toLocaleTimeString("pt-BR", {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  })}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
