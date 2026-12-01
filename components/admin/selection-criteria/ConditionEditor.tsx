"use client";

import { useId } from "react";
import { ArrowDown, ArrowUp, Trash2, X } from "lucide-react";
import {
  NUMERIC_OPERATORS,
  OPTION_OPERATORS,
  operatorsForType,
} from "@/lib/selection-criteria/condition-validation";
import {
  OPERATOR_LABEL,
  QUANTIFIER_LABEL,
  questionTypeLabel,
} from "@/lib/selection-criteria/labels";
import type { FieldMeta } from "@/lib/selection-criteria/record-fields";
import {
  optionGroups,
  switchSource,
  type EditorCondition,
  type EditorQuestion,
} from "./editor-state";
import { FieldConditionFields } from "./FieldConditionFields";
import { inputClass } from "./ModalShell";
import { QuestionPicker } from "./QuestionPicker";

/** Una condición: preguntas equivalentes, operador según el tipo y operandos. */
export function ConditionEditor({
  index,
  condition,
  errors,
  fields,
  fieldsError,
  onChange,
  onRemove,
  onMove,
  isFirst,
  isLast,
  moveRef,
}: {
  index: number;
  condition: EditorCondition;
  errors: string[];
  /** Spec 115: catálogo de campos de la ficha; vacío si no cargó. */
  fields: FieldMeta[];
  fieldsError: string | null;
  onChange: (c: EditorCondition) => void;
  onRemove?: () => void;
  /** Spec 114: sube (-1) o baja (1) la condición; el orden importa en «primera con información». */
  onMove?: (delta: -1 | 1) => void;
  isFirst?: boolean;
  isLast?: boolean;
  /** Para devolver el foco al botón correcto tras mover. */
  moveRef?: (dir: -1 | 1, el: HTMLButtonElement | null) => void;
}) {
  const id = useId();
  const type = condition.questions[0]?.typeName ?? null;
  const operators = type ? operatorsForType(type) : [];
  const isOption = OPTION_OPERATORS.includes(condition.operator);
  const isNumeric = NUMERIC_OPERATORS.includes(condition.operator);
  const groups = optionGroups(condition.questions);
  const set = (patch: Partial<EditorCondition>) =>
    onChange({ ...condition, ...patch });

  const addQuestion = (q: EditorQuestion) => {
    const questions = [...condition.questions, q];
    const ops = operatorsForType(q.typeName);
    set({
      questions,
      operator: ops.includes(condition.operator) ? condition.operator : ops[0],
    });
  };
  const removeQuestion = (questionId: string) => {
    const questions = condition.questions.filter((q) => q.questionId !== questionId);
    const valid = new Set(questions.flatMap((q) => q.options.map((o) => o.optionId)));
    set({
      questions,
      optionIds: condition.optionIds.filter((o) => valid.has(o)),
      unitOptionIds: condition.unitOptionIds.filter((o) => valid.has(o)),
      operator: questions.length ? condition.operator : "",
    });
  };
  const toggleGroup = (
    field: "optionIds" | "unitOptionIds",
    optionIds: string[],
    on: boolean,
  ) => {
    const current = new Set(condition[field]);
    for (const o of optionIds) {
      if (on) current.add(o);
      else current.delete(o);
    }
    set({ [field]: [...current] });
  };

  const errorId = `${id}-errors`;
  return (
    <fieldset
      className="space-y-3 rounded-md border border-[var(--border)] p-3"
      aria-describedby={errors.length ? errorId : undefined}
    >
      <legend className="px-1 text-xs font-semibold">Condición {index + 1}</legend>
      {(onRemove || onMove) && (
        <div className="flex items-center justify-end gap-3">
          {onMove && (
            <>
              <button
                type="button"
                ref={(el) => moveRef?.(-1, el)}
                onClick={() => onMove(-1)}
                disabled={isFirst}
                aria-label={`Subir la condición ${index + 1}`}
                className="flex items-center gap-1 text-[11px] hover:underline disabled:opacity-40 disabled:no-underline"
              >
                <ArrowUp className="size-3" aria-hidden="true" /> Subir
              </button>
              <button
                type="button"
                ref={(el) => moveRef?.(1, el)}
                onClick={() => onMove(1)}
                disabled={isLast}
                aria-label={`Bajar la condición ${index + 1}`}
                className="flex items-center gap-1 text-[11px] hover:underline disabled:opacity-40 disabled:no-underline"
              >
                <ArrowDown className="size-3" aria-hidden="true" /> Bajar
              </button>
            </>
          )}
          {onRemove && (
            <button
              type="button"
              onClick={onRemove}
              className="flex items-center gap-1 text-[11px] text-[var(--danger-fg)] hover:underline"
            >
              <Trash2 className="size-3" aria-hidden="true" /> Quitar condición
            </button>
          )}
        </div>
      )}

      <fieldset>
        <legend className="text-xs font-medium">Fuente del dato</legend>
        {(
          [
            ["question", "Respuestas de encuesta"],
            ["field", "Ficha de la finca o del productor"],
          ] as const
        ).map(([src, text]) => (
          <label key={src} className="mr-4 inline-flex items-center gap-1.5 text-xs">
            <input
              type="radio"
              name={`${id}-source`}
              checked={condition.source === src}
              disabled={src === "field" && fields.length === 0}
              onChange={() => condition.source !== src && onChange(switchSource(condition, src))}
              className="accent-[var(--brand)]"
            />
            {text}
          </label>
        ))}
        {fieldsError && (
          <p role="alert" className="text-[11px] text-[var(--danger-fg)]">
            {fieldsError} No se puede elegir «Ficha».
          </p>
        )}
      </fieldset>

      {condition.source === "field" && (
        <FieldConditionFields condition={condition} fields={fields} onChange={set} />
      )}

      {condition.source === "question" && condition.questions.length > 0 && (
        <ul className="space-y-1">
          {condition.questions.map((q) => (
            <li
              key={q.questionId}
              className="flex items-start justify-between gap-2 rounded bg-[var(--surface-muted)] px-2 py-1 text-xs"
            >
              <span>
                {q.text}
                <span className="block text-[10.5px] text-[var(--text-muted)]">
                  {q.instrumentLabel} · {questionTypeLabel(q.typeName)}
                  {q.archived ? " · archivada (se sigue evaluando)" : ""}
                  {q.isSensitive ? " · dato sensible" : ""}
                </span>
              </span>
              <button
                type="button"
                onClick={() => removeQuestion(q.questionId)}
                aria-label={`Quitar la pregunta «${q.text}»`}
                className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--surface)]"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {condition.source === "question" && condition.questions.length > 1 && (
        <p className="text-[10.5px] text-[var(--text-muted)]">
          Preguntas equivalentes: se usa la que respondió la encuesta más reciente.
        </p>
      )}

      {condition.source === "question" && (
        <QuestionPicker selected={condition.questions} onAdd={addQuestion} />
      )}

      {condition.source === "question" && type && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor={`${id}-op`} className="block text-xs font-medium">
              Operador
            </label>
            <select
              id={`${id}-op`}
              value={condition.operator}
              onChange={(e) => set({ operator: e.target.value })}
              className={inputClass}
            >
              {operators.map((op) => (
                <option key={op} value={op}>
                  {OPERATOR_LABEL[op] ?? op}
                </option>
              ))}
            </select>
          </div>
          <fieldset>
            <legend className="text-xs font-medium">Si hay varias unidades</legend>
            {(["any", "all"] as const).map((qn) => (
              <label key={qn} className="mr-3 inline-flex items-center gap-1.5 text-xs">
                <input
                  type="radio"
                  name={`${id}-quantifier`}
                  checked={condition.quantifier === qn}
                  onChange={() => set({ quantifier: qn })}
                  className="accent-[var(--brand)]"
                />
                {QUANTIFIER_LABEL[qn]}
              </label>
            ))}
            <p className="text-[10.5px] text-[var(--text-muted)]">
              Productores o cultivos de la finca, según el alcance del instrumento.
            </p>
          </fieldset>
        </div>
      )}

      {condition.source === "question" && isOption && (
        <fieldset>
          <legend className="text-xs font-medium">Opciones</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {groups.map((g) => {
              const on = g.optionIds.every((o) => condition.optionIds.includes(o));
              return (
                <label key={g.text} className="inline-flex items-center gap-1.5 text-xs">
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={(e) => toggleGroup("optionIds", g.optionIds, e.target.checked)}
                    className="accent-[var(--brand)]"
                  />
                  {g.text}
                </label>
              );
            })}
          </div>
        </fieldset>
      )}

      {condition.source === "question" && isNumeric && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor={`${id}-v`} className="block text-xs font-medium">
              {condition.operator === "between" ? "Desde" : "Valor"}
            </label>
            <input
              id={`${id}-v`}
              type="text"
              inputMode="decimal"
              value={condition.value}
              onChange={(e) => set({ value: e.target.value })}
              className={inputClass}
            />
          </div>
          {condition.operator === "between" && (
            <div>
              <label htmlFor={`${id}-vt`} className="block text-xs font-medium">
                Hasta
              </label>
              <input
                id={`${id}-vt`}
                type="text"
                inputMode="decimal"
                value={condition.valueTo}
                onChange={(e) => set({ valueTo: e.target.value })}
                className={inputClass}
              />
            </div>
          )}
          {type === "numeric_with_unit" && (
            <fieldset className="sm:col-span-2">
              <legend className="text-xs font-medium">
                Unidad aceptada (una respuesta en otra unidad de la misma dimensión se convierte a esta)
              </legend>
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                {groups.map((g) => (
                  <label key={g.text} className="inline-flex items-center gap-1.5 text-xs">
                    <input
                      type="checkbox"
                      checked={g.optionIds.every((o) => condition.unitOptionIds.includes(o))}
                      onChange={(e) =>
                        toggleGroup("unitOptionIds", g.optionIds, e.target.checked)
                      }
                      className="accent-[var(--brand)]"
                    />
                    {g.text}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
        </div>
      )}

      {errors.length > 0 && (
        <ul id={errorId} className="list-disc pl-5 text-xs text-[var(--danger-fg)]">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
    </fieldset>
  );
}
