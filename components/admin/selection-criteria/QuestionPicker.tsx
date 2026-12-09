"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { Plus, Star } from "lucide-react";
import { questionTypeLabel } from "@/lib/selection-criteria/labels";
import { getQuestion } from "@/services/questions.service";
import {
  searchQuestions,
  type QuestionSearchItem,
} from "@/services/selection-criteria.service";
import {
  instrumentLabel,
  type EditorQuestion,
} from "./editor-state";
import { inputClass } from "./ModalShell";

/**
 * Spec 113 — busca preguntas entre instrumentos (`GET /questions/search`),
 * agrupadas por instrumento y con las marcadas como criterio de selección
 * destacadas. Con una pregunta ya elegida, sugiere las equivalentes (mismo
 * texto y tipo) de otros instrumentos, sin agregarlas solas (D113-10).
 */
export function QuestionPicker({
  selected,
  onAdd,
}: {
  selected: EditorQuestion[];
  onAdd: (q: EditorQuestion) => void;
}) {
  const inputId = useId();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<QuestionSearchItem[]>([]);
  const [suggestions, setSuggestions] = useState<QuestionSearchItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requiredType = selected[0]?.typeName ?? null;
  const selectedIds = useMemo(
    () => new Set(selected.map((s) => s.questionId)),
    [selected],
  );

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    const timer = setTimeout(() => {
      setLoading(true);
      searchQuestions(term)
        .then((r) => {
          setResults(r.items);
          setError(null);
        })
        .catch((e) =>
          setError(e instanceof Error ? e.message : "No se pudo buscar."),
        )
        .finally(() => setLoading(false));
    }, 300);
    return () => clearTimeout(timer);
  }, [q]);

  // Sugerencias: mismo texto que la primera pregunta, en otros instrumentos.
  const first = selected[0];
  useEffect(() => {
    if (!first) return;
    let alive = true;
    searchQuestions(first.text.slice(0, 255))
      .then((r) => {
        if (!alive) return;
        const norm = (s: string) => s.trim().toLocaleLowerCase("es");
        setSuggestions(
          r.items.filter(
            (i) =>
              norm(i.text) === norm(first.text) &&
              i.type === first.typeName &&
              i.instrumentId !== first.instrumentId,
          ),
        );
      })
      .catch(() => alive && setSuggestions([]));
    return () => {
      alive = false;
    };
  }, [first]);

  const add = async (item: QuestionSearchItem) => {
    try {
      const detail = await getQuestion(item.sectionId, item.questionId);
      onAdd({
        questionId: item.questionId,
        text: item.text,
        typeName: item.type,
        instrumentLabel: instrumentLabel(item.instrumentCode, item.instrumentName),
        instrumentId: item.instrumentId,
        archived: item.archivedAt !== null,
        isSensitive: item.isSensitive,
        options: detail.options
          .filter((o) => !o.archivedAt)
          .map((o) => ({ optionId: o.optionId, text: o.text, isOther: o.isOther })),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cargar la pregunta.");
    }
  };

  // Derivados: sin término o sin pregunta elegida no se muestra nada.
  const searching = q.trim().length >= 2;
  const visibleSuggestions = first ? suggestions : [];

  const byInstrument = useMemo(() => {
    const groups = new Map<string, QuestionSearchItem[]>();
    for (const r of searching ? results : []) {
      const key = instrumentLabel(r.instrumentCode, r.instrumentName);
      groups.set(key, [...(groups.get(key) ?? []), r]);
    }
    return [...groups];
  }, [results, searching]);

  const row = (item: QuestionSearchItem) => {
    const taken = selectedIds.has(item.questionId);
    const wrongType = requiredType !== null && item.type !== requiredType;
    return (
      <li key={item.questionId} className="flex items-start justify-between gap-2 py-1.5">
        <span className="text-xs">
          {item.isSelectionCriteria && (
            <Star
              className="mr-1 inline size-3 text-[var(--warning-fg)]"
              aria-label="Marcada como criterio de selección"
            />
          )}
          {item.text}
          <span className="block text-[10.5px] text-[var(--text-muted)]">
            {item.sectionName} · {questionTypeLabel(item.type)}
            {item.archivedAt ? " · archivada" : ""}
            {item.isSensitive ? " · dato sensible" : ""}
          </span>
        </span>
        <button
          type="button"
          disabled={taken || wrongType}
          onClick={() => void add(item)}
          title={wrongType ? `Debe ser de tipo ${questionTypeLabel(requiredType)}` : undefined}
          className="flex shrink-0 items-center gap-1 rounded-md border border-[var(--border)] px-2 py-1 text-[11px] hover:bg-[var(--surface-muted)] disabled:opacity-40"
        >
          <Plus className="size-3" aria-hidden="true" />
          {taken ? "Agregada" : "Agregar"}
        </button>
      </li>
    );
  };

  return (
    <div className="space-y-2">
      <label htmlFor={inputId} className="block text-xs font-medium">
        Buscar pregunta (en todos los instrumentos)
      </label>
      <input
        id={inputId}
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        // Está dentro del formulario del criterio: Enter no debe guardarlo.
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) e.preventDefault();
        }}
        placeholder="Ej. área sembrada"
        autoComplete="off"
        spellCheck={false}
        className={inputClass}
      />
      {error && <p className="text-xs text-[var(--danger-fg)]">{error}</p>}
      {loading && <p className="text-xs text-[var(--text-muted)]">Buscando…</p>}
      {byInstrument.length > 0 && (
        <div className="max-h-56 overflow-auto rounded-md border border-[var(--border)] px-3">
          {byInstrument.map(([label, items]) => (
            <section key={label} className="py-1">
              <h3 className="pt-1 text-[10.5px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                {label}
              </h3>
              <ul className="divide-y divide-[var(--border)]">{items.map(row)}</ul>
            </section>
          ))}
        </div>
      )}
      {visibleSuggestions.some((s) => !selectedIds.has(s.questionId)) && (
        <div className="rounded-md bg-[var(--info-bg)] px-3 py-2 text-[var(--info-fg)]">
          <p className="text-xs font-medium">
            Preguntas equivalentes en otros instrumentos (no se agregan solas):
          </p>
          <ul>
            {visibleSuggestions
              .filter((s) => !selectedIds.has(s.questionId))
              .map((s) => (
                <li key={s.questionId} className="flex items-center justify-between gap-2 py-1 text-xs">
                  <span>{instrumentLabel(s.instrumentCode, s.instrumentName)}</span>
                  <button
                    type="button"
                    onClick={() => void add(s)}
                    className="rounded-md border border-current px-2 py-0.5 text-[11px]"
                  >
                    Agregar
                  </button>
                </li>
              ))}
          </ul>
        </div>
      )}
    </div>
  );
}
