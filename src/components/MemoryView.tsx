import { FormEvent, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import {
  MEMORY_CATEGORIES,
  MEMORY_CATEGORY_LABELS,
} from "../constants/may";
import { MemoryCategory, MemoryItem } from "../types/may";

interface MemoryViewProps {
  memories: MemoryItem[];
  memoryEnabled: boolean;
  onToggleMemoryEnabled: () => void;
  onAddMemory: (category: MemoryCategory, fact: string) => void;
  onUpdateMemory: (id: string, category: MemoryCategory, fact: string) => void;
  onDeleteMemory: (id: string) => void;
  onClearAllMemories: () => void;
}

export function MemoryView({
  memories,
  memoryEnabled,
  onToggleMemoryEnabled,
  onAddMemory,
  onUpdateMemory,
  onDeleteMemory,
  onClearAllMemories,
}: MemoryViewProps) {
  const [filter, setFilter] = useState<"todas" | MemoryCategory>("todas");
  const [newFact, setNewFact] = useState("");
  const [newCategory, setNewCategory] = useState<MemoryCategory>("preferencias");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingFact, setEditingFact] = useState("");
  const [editingCategory, setEditingCategory] =
    useState<MemoryCategory>("preferencias");
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const visibleMemories =
    filter === "todas"
      ? memories
      : memories.filter((item) => item.category === filter);

  const handleAdd = (event: FormEvent) => {
    event.preventDefault();
    const cleaned = newFact.trim();
    if (!cleaned) return;
    onAddMemory(newCategory, cleaned);
    setNewFact("");
  };

  const startEdit = (item: MemoryItem) => {
    setEditingId(item.id);
    setEditingFact(item.fact);
    setEditingCategory(item.category);
  };

  const saveEdit = (id: string) => {
    const cleaned = editingFact.trim();
    if (!cleaned) return;
    onUpdateMemory(id, editingCategory, cleaned);
    setEditingId(null);
  };

  return (
    <div className="may-scroll h-full overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl pb-10">
        <div className="flex flex-col gap-4 border-b border-indigo-200/12 pb-6 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="font-display text-3xl font-medium text-indigo-50">
              Memoria autorizada
            </h2>
            <p className="mt-2 max-w-lg text-[14.5px] leading-relaxed text-indigo-100/70">
              MAY solo recuerda lo que apruebas o escribes aquí. Puedes pausar,
              corregir o eliminar cualquier recuerdo cuando quieras.
            </p>
          </div>

          <button
            type="button"
            onClick={onToggleMemoryEnabled}
            role="switch"
            aria-checked={memoryEnabled}
            className={`inline-flex min-h-[44px] items-center justify-center rounded-xl px-4 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 ${
              memoryEnabled
                ? "bg-violet-600/90 text-white hover:bg-violet-500"
                : "border border-indigo-200/20 bg-transparent text-indigo-200/80 hover:text-white"
            }`}
          >
            {memoryEnabled ? "Memoria activa" : "Memoria pausada"}
          </button>
        </div>

        {/* Manual add form */}
        <form
          onSubmit={handleAdd}
          className="mt-6 border-b border-indigo-200/12 pb-6"
        >
          <label
            htmlFor="new-memory-input"
            className="text-sm font-medium text-indigo-100/90"
          >
            Añadir un recuerdo manualmente
          </label>
          <div className="mt-3 flex flex-col gap-3 sm:flex-row">
            <select
              value={newCategory}
              onChange={(event) =>
                setNewCategory(event.target.value as MemoryCategory)
              }
              aria-label="Categoría del recuerdo"
              className="min-h-[44px] rounded-xl border border-indigo-200/15 bg-[#0d152e] px-3 text-sm text-indigo-100 focus:border-violet-400/60 focus:outline-none"
            >
              {MEMORY_CATEGORIES.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.label}
                </option>
              ))}
            </select>

            <input
              id="new-memory-input"
              type="text"
              maxLength={240}
              value={newFact}
              onChange={(event) => setNewFact(event.target.value)}
              placeholder="Ej. Me gusta leer ciencia ficción antes de dormir"
              className="min-h-[44px] flex-1 rounded-xl border border-indigo-200/15 bg-[#0d152e] px-4 text-sm text-indigo-50 placeholder:text-indigo-200/40 focus:border-violet-400/60 focus:outline-none"
            />

            <button
              type="submit"
              disabled={!newFact.trim()}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-4 text-sm font-medium text-white transition-colors hover:bg-violet-500 disabled:bg-indigo-200/10 disabled:text-indigo-200/35 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>Guardar</span>
            </button>
          </div>
        </form>

        {/* Interactive filter bar */}
        <div className="mt-6 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFilter("todas")}
            className={`min-h-[36px] rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              filter === "todas"
                ? "bg-indigo-200/16 text-white"
                : "text-indigo-200/60 hover:text-indigo-100"
            }`}
          >
            Todas ({memories.length})
          </button>
          {MEMORY_CATEGORIES.map((category) => {
            const count = memories.filter(
              (item) => item.category === category.id,
            ).length;
            return (
              <button
                key={category.id}
                type="button"
                onClick={() => setFilter(category.id)}
                className={`min-h-[36px] rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  filter === category.id
                    ? "bg-indigo-200/16 text-white"
                    : "text-indigo-200/60 hover:text-indigo-100"
                }`}
              >
                {category.label}
                {count > 0 ? ` (${count})` : ""}
              </button>
            );
          })}
        </div>

        {/* Memory list */}
        <div className="mt-4 divide-y divide-indigo-200/10 border-t border-b border-indigo-200/10">
          {visibleMemories.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-[14.5px] text-indigo-100/70">
                {memories.length === 0
                  ? "Aún no hay recuerdos guardados."
                  : "No hay recuerdos en esta categoría."}
              </p>
              <p className="mt-1.5 text-xs text-indigo-200/50">
                Cuando compartas algo importante en el chat, MAY te pedirá
                permiso antes de guardarlo.
              </p>
            </div>
          ) : (
            visibleMemories.map((item) => {
              const isEditing = editingId === item.id;

              return (
                <div key={item.id} className="py-4">
                  {isEditing ? (
                    <div className="flex flex-col gap-3">
                      <select
                        value={editingCategory}
                        onChange={(event) =>
                          setEditingCategory(
                            event.target.value as MemoryCategory,
                          )
                        }
                        aria-label="Editar categoría"
                        className="min-h-[40px] self-start rounded-lg border border-indigo-200/15 bg-[#0d152e] px-3 text-xs text-indigo-100 focus:border-violet-400/60 focus:outline-none"
                      >
                        {MEMORY_CATEGORIES.map((category) => (
                          <option key={category.id} value={category.id}>
                            {category.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        maxLength={240}
                        value={editingFact}
                        onChange={(event) => setEditingFact(event.target.value)}
                        className="min-h-[44px] w-full rounded-lg border border-indigo-200/20 bg-[#0d152e] px-3 text-sm text-indigo-50 focus:border-violet-400/60 focus:outline-none"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => saveEdit(item.id)}
                          className="min-h-[38px] rounded-lg bg-violet-600 px-3.5 text-xs font-semibold text-white hover:bg-violet-500"
                        >
                          Guardar cambio
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="min-h-[38px] rounded-lg border border-indigo-200/15 px-3.5 text-xs text-indigo-200/80 hover:text-white"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <p className="text-[14.5px] leading-relaxed text-indigo-50">
                          {item.fact}
                        </p>
                        <p className="mt-1 text-xs text-indigo-200/48">
                          <span>{MEMORY_CATEGORY_LABELS[item.category]}</span>
                          <span className="mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          <span className="tabular-nums">
                            {new Date(item.updatedAt).toLocaleDateString(
                              "es-ES",
                              {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              },
                            )}
                          </span>
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          aria-label="Editar recuerdo"
                          className="flex h-10 w-10 items-center justify-center rounded-lg text-indigo-200/60 transition-colors hover:bg-indigo-200/10 hover:text-white"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteMemory(item.id)}
                          aria-label="Eliminar recuerdo"
                          className="flex h-10 w-10 items-center justify-center rounded-lg text-indigo-200/60 transition-colors hover:bg-rose-500/15 hover:text-rose-200"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Clear all memories with inline confirmation */}
        {memories.length > 0 && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            {!confirmClearAll ? (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="min-h-[42px] rounded-lg px-2 text-xs font-medium text-rose-300/85 transition-colors hover:text-rose-200"
              >
                Borrar toda la memoria
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs text-rose-200/90">
                  ¿Eliminar los {memories.length} recuerdos guardados?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClearAllMemories();
                    setConfirmClearAll(false);
                  }}
                  className="min-h-[38px] rounded-lg bg-rose-600/90 px-3.5 text-xs font-semibold text-white hover:bg-rose-500"
                >
                  Sí, borrar todo
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="min-h-[38px] rounded-lg border border-indigo-200/20 px-3.5 text-xs text-indigo-100 hover:text-white"
                >
                  Cancelar
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
