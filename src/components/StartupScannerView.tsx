import { useEffect, useState } from "react";
import {
  RefreshCw,
  ArrowRightCircle,
  CheckCircle2,
  Shield,
  Loader2,
  Power,
} from "lucide-react";
import { api } from "../api";
import type { StartupEntry } from "../types";

interface StartupScannerViewProps {
  onImportEntry: (entry: StartupEntry) => void;
  refreshSignal: number;
}

export function StartupScannerView({
  onImportEntry,
  refreshSignal,
}: StartupScannerViewProps) {
  const [entries, setEntries] = useState<StartupEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await api.scanStartup();
      setEntries(list);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [refreshSignal]);

  const handleToggle = async (entry: StartupEntry) => {
    setBusyId(entry.id);
    setError(null);
    try {
      const updated = await api.toggleStartupEntry(entry.id, !entry.enabled);
      setEntries(updated);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
            Startup Nativo do Windows
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Veja o que inicia automaticamente com o Windows, importe para o BootFlow e desative o nativo para evitar duplicação.
          </p>
        </div>

        <button
          onClick={load}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-zinc-700 transition cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          Reescanear
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-sm text-rose-500 dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="rounded-2xl bg-indigo-500/5 border border-indigo-500/20 p-4 flex items-start gap-3">
        <Shield className="w-5 h-5 text-indigo-500 shrink-0 mt-0.5" />
        <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
          <strong>Desativação segura e reversível:</strong> para entradas do Registro (Usuário), o BootFlow usa o mesmo registro <code className="font-mono">StartupApproved</code> do Gerenciador de Tarefas do Windows. Para atalhos da pasta Inicializar, o arquivo é movido para uma pasta de backup e pode ser restaurado com um clique.
        </p>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16 text-sm text-zinc-400 gap-2">
          <Loader2 className="w-5 h-5 animate-spin" />
          Escaneando Registro e pastas de inicialização do Windows...
        </div>
      ) : entries.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-zinc-900/70 border border-dashed border-zinc-300 dark:border-zinc-800 p-10 text-center">
          <p className="text-sm text-zinc-500">
            Nenhuma entrada encontrada no Startup do Windows.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {entries.map((entry) => (
            <div
              key={entry.id}
              className={`rounded-2xl bg-white dark:bg-zinc-900/90 border p-4 flex flex-wrap items-center justify-between gap-4 transition ${
                entry.enabled
                  ? "border-zinc-200 dark:border-zinc-800"
                  : "border-zinc-200/60 dark:border-zinc-800/50 opacity-75"
              }`}
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-white truncate">
                    {entry.name}
                  </h3>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                    {entry.sourceLabel}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      entry.enabled
                        ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                        : "bg-zinc-500/15 text-zinc-500 dark:text-zinc-400"
                    }`}
                  >
                    {entry.enabled ? "Ativo no Windows" : "Desativado no Windows"}
                  </span>
                  {entry.alreadyImported && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
                      <CheckCircle2 className="w-3 h-3" />
                      No BootFlow
                    </span>
                  )}
                </div>
                <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400 truncate">
                  {entry.command}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => onImportEntry(entry)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition cursor-pointer"
                >
                  <ArrowRightCircle className="w-3.5 h-3.5" />
                  {entry.alreadyImported ? "Criar outra regra" : "Migrar para BootFlow"}
                </button>

                <button
                  disabled={!entry.canToggle || busyId === entry.id}
                  onClick={() => handleToggle(entry)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    entry.enabled
                      ? "bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-300 hover:bg-rose-500/20"
                      : "bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-300 hover:bg-emerald-500/20"
                  }`}
                  title={
                    !entry.canToggle
                      ? "Entrada do sistema (requer Administrador / Gerenciador de Tarefas)"
                      : entry.enabled
                        ? "Desativar inicialização nativa no Windows"
                        : "Reativar inicialização nativa no Windows"
                  }
                >
                  <Power className="w-3.5 h-3.5" />
                  {entry.enabled ? "Desativar" : "Reativar"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
