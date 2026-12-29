import { useState } from "react";
import { Plus, Play, Square, Pencil, Trash2, X, Palmtree } from "lucide-react";
import type { AppSnapshot, Profile } from "../types";

const PALETTE = [
  "#6366f1",
  "#10b981",
  "#f59e0b",
  "#ec4899",
  "#06b6d4",
  "#8b5cf6",
  "#ef4444",
  "#3b82f6",
];

interface ProfilesViewProps {
  snapshot: AppSnapshot;
  onSaveProfile: (profile: Profile) => Promise<void>;
  onDeleteProfile: (id: string) => Promise<void>;
  onToggleProfile: (id: string, enabled: boolean) => Promise<void>;
  onRunProfile: (id: string) => Promise<void>;
  onCloseProfile: (id: string) => Promise<void>;
}

export function ProfilesView({
  snapshot,
  onSaveProfile,
  onDeleteProfile,
  onToggleProfile,
  onRunProfile,
  onCloseProfile,
}: ProfilesViewProps) {
  const [editing, setEditing] = useState<Profile | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.name.trim()) return;
    setSaving(true);
    try {
      await onSaveProfile(editing);
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
            Perfis & Grupos
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Agrupe apps por contexto e escolha quais perfis devem ser pausados automaticamente no Modo Feriado.
          </p>
        </div>

        <button
          onClick={() =>
            setEditing({
              id: "",
              name: "",
              color: PALETTE[0],
              description: "",
              enabled: true,
              pauseInHolidayMode: false,
            })
          }
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Novo Perfil
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {snapshot.config.profiles.map((prof) => {
          const rulesInProfile = snapshot.config.rules.filter(
            (r) => r.profileId === prof.id
          );
          return (
            <div
              key={prof.id}
              className={`rounded-2xl bg-white dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 p-5 flex flex-col justify-between gap-4 transition ${
                !prof.enabled ? "opacity-65" : ""
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-3.5 h-3.5 rounded-full shrink-0"
                      style={{ backgroundColor: prof.color }}
                    />
                    <h3 className="text-base font-semibold text-zinc-900 dark:text-white truncate">
                      {prof.name}
                    </h3>
                  </div>

                  <button
                    onClick={() => onToggleProfile(prof.id, !prof.enabled)}
                    className={`relative w-10 h-6 rounded-full transition cursor-pointer shrink-0 ${
                      prof.enabled
                        ? "bg-indigo-600"
                        : "bg-zinc-300 dark:bg-zinc-700"
                    }`}
                    title={prof.enabled ? "Pausar perfil" : "Ativar perfil"}
                  >
                    <span
                      className={`block w-4 h-4 rounded-full bg-white shadow transform transition ${
                        prof.enabled ? "translate-x-5" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>

                {prof.description && (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {prof.description}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                    {rulesInProfile.length}{" "}
                    {rulesInProfile.length === 1
                      ? "aplicativo"
                      : "aplicativos"}
                  </span>
                  {prof.pauseInHolidayMode && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-300">
                      <Palmtree className="w-3 h-3" />
                      Pausa no Feriado
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-zinc-200 dark:border-zinc-800">
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => onRunProfile(prof.id)}
                    disabled={rulesInProfile.length === 0}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-40 text-emerald-600 dark:text-emerald-300 text-xs font-medium cursor-pointer"
                    title="Abre os apps do perfil na ordem da fila"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Abrir em fila
                  </button>
                  <button
                    onClick={() => onCloseProfile(prof.id)}
                    disabled={rulesInProfile.length === 0}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-40 text-rose-600 dark:text-rose-300 text-xs font-medium cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5" />
                    Fechar
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setEditing(structuredClone(prof))}
                    className="p-1.5 rounded-lg text-zinc-400 hover:text-indigo-500 hover:bg-indigo-500/10 cursor-pointer"
                    title="Editar perfil"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => onDeleteProfile(prof.id)}
                    className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                    title="Excluir perfil"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Edit/Create Profile Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-200 dark:border-zinc-800">
              <h2 className="text-base font-semibold text-zinc-900 dark:text-white">
                {editing.id ? "Editar Perfil" : "Novo Perfil"}
              </h2>
              <button
                onClick={() => setEditing(null)}
                className="p-1 rounded-lg text-zinc-400 hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-500 mb-1">
                  Nome do perfil
                </label>
                <input
                  type="text"
                  required
                  value={editing.name}
                  onChange={(e) =>
                    setEditing({ ...editing, name: e.target.value })
                  }
                  placeholder="Ex: Trabalho, Jogos, Freelance..."
                  className="w-full rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800 px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-500 mb-1">
                  Descrição (opcional)
                </label>
                <input
                  type="text"
                  value={editing.description ?? ""}
                  onChange={(e) =>
                    setEditing({ ...editing, description: e.target.value })
                  }
                  placeholder="Breve descrição deste grupo"
                  className="w-full rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800 px-3.5 py-2 text-sm"
                />
              </div>

              <label className="flex items-start gap-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.pauseInHolidayMode}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      pauseInHolidayMode: e.target.checked,
                    })
                  }
                  className="mt-0.5 accent-amber-500"
                />
                <div className="text-xs">
                  <p className="font-semibold text-amber-700 dark:text-amber-300">
                    Pausar este perfil no Modo Feriado
                  </p>
                  <p className="text-zinc-600 dark:text-zinc-400 mt-0.5">
                    Quando o Modo Feriado estiver ligado, apenas perfis com esta opção marcada ficam pausados.
                  </p>
                </div>
              </label>

              <div>
                <label className="block text-xs font-medium text-zinc-500 mb-2">
                  Cor de identificação
                </label>
                <div className="flex items-center gap-2">
                  {PALETTE.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setEditing({ ...editing, color: c })}
                      className={`w-7 h-7 rounded-full transition cursor-pointer ${
                        editing.color === c
                          ? "ring-2 ring-offset-2 ring-offset-zinc-900 ring-white scale-110"
                          : ""
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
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
                  className="px-4 py-2 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer"
                >
                  {saving ? "Salvando..." : "Salvar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
