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
            Startup Nativo do Windows
          </h1>
          <p className="text-xs mt-0.5" style={{ color: "var(--bf-text-muted)" }}>
            Audite registros HKCU/HKLM e pastas Inicializar, desative itens lentos ou migre para a fila do BootFlow.
          </p>
        </div>

        <button
          onClick={load}
          disabled={loading}
          className="bf-btn-secondary inline-flex items-center gap-2 px-3.5 py-2 text-xs cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Reescanear
        </button>
      </div>

      {error && (
        <div
          className="rounded-lg px-4 py-2.5 text-xs font-medium"
          style={{
            backgroundColor: "var(--bf-coral-soft)",
            border: "1px solid var(--bf-coral-border)",
            color: "var(--bf-coral)",
          }}
        >
          {error}
        </div>
      )}

      {/* Privilege Strip */}
      {isAdmin ? (
        <div
          className="rounded-xl p-3.5 flex items-center gap-3"
          style={{
            backgroundColor: "var(--bf-mint-soft)",
            border: "1px solid var(--bf-mint-border)",
          }}
        >
          <ShieldCheck className="w-4 h-4 shrink-0" style={{ color: "var(--bf-mint)" }} />
          <p className="text-xs" style={{ color: "var(--bf-text)" }}>
            <strong>Modo Administrador ativo:</strong> controle liberado também para chaves de sistema (<code className="font-mono">HKLM</code>) e Startup global.
          </p>
        </div>
      ) : (
        <div
          className="rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3"
          style={{
            backgroundColor: "var(--bf-surface)",
            border: "1px solid var(--bf-border-strong)",
          }}
        >
          <div className="flex items-center gap-3 flex-1 min-w-[260px]">
            <Shield className="w-4 h-4 shrink-0" style={{ color: "var(--bf-accent)" }} />
            <p className="text-xs" style={{ color: "var(--bf-text-secondary)" }}>
              <strong>Usuário padrão:</strong> entradas do seu usuário já podem ser alteradas. Para itens de sistema (<code className="font-mono">HKLM</code>), reinicie elevado.
            </p>
          </div>
          <button
            onClick={handleElevate}
            className="bf-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer shrink-0"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            Reiniciar como Administrador
          </button>
        </div>
      )}

      {/* Search & Filter Strip */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search
            className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2"
            style={{ color: "var(--bf-text-muted)" }}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome, executável, comando ou origem..."
            className="bf-input w-full pl-9 pr-3 py-2 text-xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {filterPills.map((p) => {
            const active = filter === p.id;
            return (
              <button
                key={p.id}
                onClick={() => setFilter(p.id)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer"
                style={
                  active
                    ? {
                        backgroundColor: "var(--bf-accent)",
                        color: "var(--bf-accent-ink)",
                        fontWeight: 700,
                      }
                    : {
                        backgroundColor: "var(--bf-surface)",
                        border: "1px solid var(--bf-border)",
                        color: "var(--bf-text-secondary)",
                      }
                }
              >
                <span>{p.label}</span>
                <span className="font-mono text-[10px] opacity-80 tabular">
                  {p.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Ledger Table */}
      {loading ? (
        <div
          className="flex items-center justify-center py-16 text-xs gap-2"
          style={{ color: "var(--bf-text-muted)" }}
        >
          <Loader2 className="w-4 h-4 animate-spin" />
          Escaneando Registro e pastas de inicialização do Windows...
        </div>
      ) : filtered.length === 0 ? (
        <div
          className="rounded-xl p-10 text-center"
          style={{
            backgroundColor: "var(--bf-surface)",
            border: "1px dashed var(--bf-border-strong)",
          }}
        >
          <p className="text-xs" style={{ color: "var(--bf-text-muted)" }}>
            Nenhuma entrada encontrada com os filtros atuais.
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
          {filtered.map((entry) => (
            <div
              key={entry.id}
              className="px-4 py-3 flex flex-wrap items-center justify-between gap-4"
              style={{
                borderColor: "var(--bf-border)",
                opacity: entry.enabled ? 1 : 0.65,
              }}
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{
                      backgroundColor: entry.enabled
                        ? "var(--bf-mint)"
                        : "var(--bf-border-strong)",
                    }}
                  />
                  <span
                    className="text-sm font-semibold truncate"
                    style={{ color: "var(--bf-text)" }}
                  >
                    {entry.name}
                  </span>
                  <span
                    className="font-mono text-[10px] px-1.5 py-0.5 rounded"
                    style={{
                      backgroundColor: "var(--bf-field)",
                      border: "1px solid var(--bf-border)",
                      color: "var(--bf-text-muted)",
                    }}
                  >
                    {entry.sourceLabel}
                  </span>
                  {entry.requiresAdmin && (
                    <span
                      className="inline-flex items-center gap-1 font-mono text-[10px] px-1.5 py-0.5 rounded"
                      style={{
                        backgroundColor: isAdmin
                          ? "var(--bf-mint-soft)"
                          : "var(--bf-amber-soft)",
                        color: isAdmin ? "var(--bf-mint)" : "var(--bf-amber)",
                      }}
                    >
                      <ShieldAlert className="w-3 h-3" />
                      {isAdmin ? "Admin OK" : "Requer Admin"}
                    </span>
                  )}
                  {entry.alreadyImported && (
                    <span
                      className="inline-flex items-center gap-1 font-mono text-[10px] px-1.5 py-0.5 rounded"
                      style={{
                        backgroundColor: "var(--bf-accent-soft)",
                        color: "var(--bf-accent)",
                      }}
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      No BootFlow
                    </span>
                  )}
                </div>
                <p
                  className="text-xs font-mono truncate pl-4"
                  style={{ color: "var(--bf-text-muted)" }}
                >
                  {entry.command}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => onImportEntry(entry)}
                  className="bf-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
                >
                  <ArrowRightCircle className="w-3.5 h-3.5" />
                  {entry.alreadyImported ? "Nova regra" : "Migrar"}
                </button>

                <button
                  disabled={!entry.canToggle || busyId === entry.id}
                  onClick={() => handleToggle(entry)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                  style={
                    entry.enabled
                      ? {
                          backgroundColor: "var(--bf-coral-soft)",
                          border: "1px solid var(--bf-coral-border)",
                          color: "var(--bf-coral)",
                        }
                      : {
                          backgroundColor: "var(--bf-mint-soft)",
                          border: "1px solid var(--bf-mint-border)",
                          color: "var(--bf-mint)",
                        }
                  }
                  title={
                    !entry.canToggle
                      ? "Reinicie como Administrador para alterar este item"
                      : entry.enabled
                        ? "Desativar no Windows"
                        : "Reativar no Windows"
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
