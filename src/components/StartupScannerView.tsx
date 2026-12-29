import { useEffect, useMemo, useState } from "react";
import {
  RefreshCw,
  ArrowRightCircle,
  CheckCircle2,
  Shield,
  ShieldCheck,
  ShieldAlert,
  Loader2,
  Power,
  Search,
} from "lucide-react";
import { api } from "../api";
import type { StartupEntry } from "../types";

type StartupFilter =
  | "all"
  | "enabled"
  | "disabled"
  | "admin"
  | "imported"
  | "not_imported";

interface StartupScannerViewProps {
  isAdmin: boolean;
  onImportEntry: (entry: StartupEntry) => void;
  refreshSignal: number;
}

export function StartupScannerView({
  isAdmin,
  onImportEntry,
  refreshSignal,
}: StartupScannerViewProps) {
  const [entries, setEntries] = useState<StartupEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<StartupFilter>("all");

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

  const handleElevate = async () => {
    setError(null);
    try {
      await api.restartAsAdmin();
    } catch (e) {
      setError(String(e));
    }
  };

  const counts = useMemo(
    () => ({
      all: entries.length,
      enabled: entries.filter((e) => e.enabled).length,
      disabled: entries.filter((e) => !e.enabled).length,
      admin: entries.filter((e) => e.requiresAdmin).length,
      imported: entries.filter((e) => e.alreadyImported).length,
      not_imported: entries.filter((e) => !e.alreadyImported).length,
    }),
    [entries]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (filter === "enabled" && !e.enabled) return false;
      if (filter === "disabled" && e.enabled) return false;
      if (filter === "admin" && !e.requiresAdmin) return false;
      if (filter === "imported" && !e.alreadyImported) return false;
      if (filter === "not_imported" && e.alreadyImported) return false;
      if (!q) return true;
      return (
        e.name.toLowerCase().includes(q) ||
        e.command.toLowerCase().includes(q) ||
        e.sourceLabel.toLowerCase().includes(q)
      );
    });
  }, [entries, search, filter]);

  const filterPills: Array<{ id: StartupFilter; label: string; count: number }> = [
    { id: "all", label: "Todos", count: counts.all },
    { id: "enabled", label: "Ativos", count: counts.enabled },
    { id: "disabled", label: "Desativados", count: counts.disabled },
    { id: "admin", label: "Requer Admin", count: counts.admin },
    { id: "imported", label: "No BootFlow", count: counts.imported },
    { id: "not_imported", label: "Não importados", count: counts.not_imported },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
            Startup Nativo do Windows
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Veja o que inicia com o Windows, filtre por status ou permissão e migre o controle para o BootFlow.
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

      {/* Privilege Banner */}
      {isAdmin ? (
        <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-4 flex items-center gap-3">
          <ShieldCheck className="w-5 h-5 text-emerald-500 shrink-0" />
          <p className="text-xs text-emerald-700 dark:text-emerald-300 leading-relaxed">
            <strong>Executando como Administrador:</strong> acesso liberado para ativar e desativar também as entradas de sistema (<code className="font-mono">HKLM</code> e pasta Inicializar de todos os usuários).
          </p>
        </div>
      ) : (
        <div className="rounded-2xl bg-indigo-500/5 border border-indigo-500/25 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3 flex-1 min-w-[260px]">
            <Shield className="w-5 h-5 text-indigo-500 shrink-0 mt-0.5" />
            <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
              <strong>Modo Usuário Padrão:</strong> entradas do seu usuário já podem ser ativadas/desativadas com segurança. Para desbloquear entradas marcadas como <strong>Requer Admin</strong> (<code className="font-mono">HKLM</code> / Sistema), reinicie o BootFlow elevado.
            </p>
          </div>
          <button
            onClick={handleElevate}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold transition cursor-pointer shrink-0"
          >
            <ShieldAlert className="w-4 h-4" />
            Reiniciar como Administrador
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome, executável, comando ou origem..."
            className="w-full rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 pl-10 pr-4 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {filterPills.map((p) => {
            const active = filter === p.id;
            return (
              <button
                key={p.id}
                onClick={() => setFilter(p.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition cursor-pointer ${
                  active
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-zinc-400 dark:hover:border-zinc-700"
                }`}
              >
                <span>{p.label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-semibold ${
                    active
                      ? "bg-white/20 text-white"
                      : "bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400"
                  }`}
                >
                  {p.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16 text-sm text-zinc-400 gap-2">
          <Loader2 className="w-5 h-5 animate-spin" />
          Escaneando Registro e pastas de inicialização do Windows...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-zinc-900/70 border border-dashed border-zinc-300 dark:border-zinc-800 p-10 text-center">
          <p className="text-sm text-zinc-500">
            Nenhuma entrada encontrada com os filtros atuais.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((entry) => (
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
                  {entry.requiresAdmin && (
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        isAdmin
                          ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-300"
                          : "bg-amber-500/15 text-amber-600 dark:text-amber-300"
                      }`}
                    >
                      <ShieldAlert className="w-3 h-3" />
                      {isAdmin ? "Admin liberado" : "Requer Admin"}
                    </span>
                  )}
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
                      ? "Clique em 'Reiniciar como Administrador' acima para ativar/desativar este item do sistema"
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
