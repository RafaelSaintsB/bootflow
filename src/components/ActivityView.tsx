import { Trash2, History } from "lucide-react";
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
  isolation_activate: "Isolamento ativado",
  companion_launch: "Auxiliar aberto",
  companion_close: "Auxiliar fechado",
  snooze: "Encerramento adiado",
  snooze_launch: "Abertura adiada",
  skip_launch: "Abertura pulada",
  dismiss_close: "Mantido aberto",
  holiday_on: "Feriado ligado",
  holiday_off: "Feriado desligado",
  holiday_resumed: "Feriado encerrado",
  pause_all_on: "Pausa Total ligada",
  pause_all_off: "Pausa Total desligada",
  pause_all_resumed: "Pausa Total encerrada",
  startup_disable: "Startup desativado",
  startup_enable: "Startup reativado",
  import_config: "Backup importado",
};

export function ActivityView({ logs, onClear }: ActivityViewProps) {
  return (
    <div className="h-full overflow-y-auto p-6 space-y-5">
      <div
        className="flex flex-wrap items-center justify-between gap-4 pb-4"
        style={{ borderBottom: "1px solid var(--bf-border)" }}
      >
        <div>
          <h1
            className="text-xl font-bold tracking-tight"
            style={{ color: "var(--bf-text)" }}
          >
            Histórico de Atividades
          </h1>
          <p className="text-xs mt-0.5" style={{ color: "var(--bf-text-muted)" }}>
            Registro cronológico das ações do agendador, fila sequencial e gatilhos.
          </p>
        </div>

        {logs.length > 0 && (
          <button
            onClick={onClear}
            className="bf-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
            style={{ color: "var(--bf-coral)" }}
          >
            <Trash2 className="w-3.5 h-3.5" />
            Limpar histórico
          </button>
        )}
      </div>

      {logs.length === 0 ? (
        <div
          className="rounded-xl p-12 text-center space-y-2"
          style={{
            backgroundColor: "var(--bf-surface)",
            border: "1px dashed var(--bf-border-strong)",
          }}
        >
          <History
            className="w-7 h-7 mx-auto"
            style={{ color: "var(--bf-text-muted)" }}
          />
          <p className="text-xs" style={{ color: "var(--bf-text-muted)" }}>
            Nenhuma atividade registrada ainda.
          </p>
        </div>
      ) : (
        <div
          className="rounded-xl overflow-hidden divide-y"
          style={{
            backgroundColor: "var(--bf-surface)",
            border: "1px solid var(--bf-border)",
          }}
        >
          {logs.map((entry) => {
            const dt = new Date(entry.timestamp);
            return (
              <div
                key={entry.id}
                className="px-4 py-3 flex items-start justify-between gap-4"
                style={{ borderColor: "var(--bf-border)" }}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span
                    className="w-2 h-2 rounded-full mt-1.5 shrink-0"
                    style={{
                      backgroundColor: entry.success
                        ? "var(--bf-mint)"
                        : "var(--bf-coral)",
                    }}
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="text-xs font-semibold"
                        style={{ color: "var(--bf-text)" }}
                      >
                        {entry.ruleName}
                      </span>
                      <span
                        className="font-mono text-[10px] px-1.5 py-0.5 rounded"
                        style={{
                          backgroundColor: "var(--bf-field)",
                          border: "1px solid var(--bf-border)",
                          color: "var(--bf-text-secondary)",
                        }}
                      >
                        {ACTION_LABELS[entry.action] ?? entry.action}
                      </span>
                    </div>
                    <p
                      className="text-xs mt-0.5 break-all"
                      style={{ color: "var(--bf-text-muted)" }}
                    >
                      {entry.details}
                    </p>
                  </div>
                </div>

                <span
                  className="text-[11px] font-mono tabular shrink-0"
                  style={{ color: "var(--bf-text-muted)" }}
                >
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
