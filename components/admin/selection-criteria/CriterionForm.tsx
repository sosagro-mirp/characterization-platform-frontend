"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { ApiError } from "@/lib/apiClient";
import { useRecordFields } from "@/hooks/useRecordFields";
import { moveCondition } from "@/lib/selection-criteria/condition-order";
import { validateFieldCondition } from "@/lib/selection-criteria/record-fields";
import {
  combinationWarning,
  validateCondition,
  validateCriterion,
} from "@/lib/selection-criteria/condition-validation";
import {
  COMBINATION_HELP,
  COMBINATION_LABEL,
  KIND_LABEL,
  PHASE_LABEL,
  WEIGHT_LABEL,
} from "@/lib/selection-criteria/labels";
import { draftAsCriterion } from "@/lib/selection-criteria/drafts";
import type { CriterionView, DraftView } from "@/lib/selection-criteria/types";
import {
  createCriterion,
  createDraft,
  updateCriterion,
  updateDraft,
} from "@/services/selection-criteria.service";
import { ConditionEditor } from "./ConditionEditor";
import {
  emptyCondition,
  emptyState,
  fromView,
  toConditionInput,
  toInput,
  type EditorState,
} from "./editor-state";
import {
  ghostButton,
  inputClass,
  ModalShell,
  primaryButton,
  secondaryButton,
} from "./ModalShell";

interface Catalog {
  departments: { departmentId: string; name: string }[];
  crops: { cropId: string; name: string }[];
}

/**
 * Editor de un criterio (nuevo o existente) dentro de un diálogo modal.
 * Spec 116: también edita un borrador (`draft`) y puede guardar como borrador;
 * `openDraft` es el borrador abierto del criterio que se edita, si lo hay.
 */
export function CriterionForm({
  criterion,
  draft = null,
  openDraft = null,
  catalog,
  onClose,
  onSaved,
}: {
  criterion: CriterionView | null;
  draft?: DraftView | null;
  openDraft?: DraftView | null;
  catalog: Catalog;
  onClose: () => void;
  onSaved: (kind: "criterion" | "draft") => void;
}) {
  const id = useId();
  const summaryRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<EditorState>(() =>
    draft
      ? fromView(draftAsCriterion(draft))
      : criterion
        ? fromView(criterion)
        : emptyState(),
  );
  const [note, setNote] = useState(draft?.note ?? "");
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const { fields, error: fieldsError } = useRecordFields();

  const set = (patch: Partial<EditorState>) => setState((s) => ({ ...s, ...patch }));

  // Spec 114 — reordenar condiciones con teclado. Tras mover, el foco sigue a la
  // condición; en un extremo pasa al botón opuesto (el pulsado queda deshabilitado).
  const moveButtons = useRef(
    new Map<string, Partial<Record<-1 | 1, HTMLButtonElement | null>>>(),
  );
  const pendingFocus = useRef<{ key: string; dir: -1 | 1 } | null>(null);
  const [moveStatus, setMoveStatus] = useState("");
  const moveAt = (index: number, delta: -1 | 1) => {
    const moved = state.conditions[index];
    const target = index + delta;
    if (!moved || target < 0 || target >= state.conditions.length) return;
    const atEdge = target === 0 || target === state.conditions.length - 1;
    pendingFocus.current = {
      key: moved.key,
      dir: atEdge ? ((delta * -1) as -1 | 1) : delta,
    };
    set({ conditions: moveCondition(state.conditions, index, delta) });
    setMoveStatus(
      `Condición movida a la posición ${target + 1} de ${state.conditions.length}.`,
    );
  };
  useEffect(() => {
    const p = pendingFocus.current;
    if (!p) return;
    pendingFocus.current = null;
    moveButtons.current.get(p.key)?.[p.dir]?.focus();
  }, [state.conditions]);
  const modeWarning = combinationWarning(state.kind, state.combination);

  const conditionErrors = state.conditions.map((c) =>
    c.source === "field"
      ? validateFieldCondition(
          {
            source: "field",
            field: c.field,
            operator: c.operator,
            catalogIds: c.catalogIds,
            value: toConditionInput(c).value ?? null,
            valueTo: toConditionInput(c).valueTo ?? null,
          },
          fields,
        )
      : validateCondition(
          toConditionInput(c),
          c.questions.map((q) => ({
            questionId: q.questionId,
            typeName: q.typeName,
            optionIds: q.options.map((o) => o.optionId),
          })),
        ),
  );
  const generalErrors = [
    ...(state.name.trim() ? [] : ["El nombre es obligatorio."]),
    ...validateCriterion(state),
    ...(state.conditions.length ? [] : ["Agrega al menos una condición."]),
  ];
  const hasErrors =
    generalErrors.length > 0 || conditionErrors.some((e) => e.length > 0);

  const save = async (asDraft: boolean) => {
    setSubmitted(true);
    setServerError(null);
    if (hasErrors) {
      summaryRef.current?.focus();
      return;
    }
    setSaving(true);
    try {
      const body = toInput(state);
      const noteValue = note.trim() ? note.trim() : null;
      if (draft) {
        await updateDraft(draft.draftId, {
          definition: body,
          note: noteValue,
          expectedVersion: draft.version,
        });
        onSaved("draft");
      } else if (asDraft) {
        await createDraft({
          criterionId: criterion?.criterionId,
          definition: body,
          note: noteValue,
        });
        onSaved("draft");
      } else {
        if (criterion) {
          await updateCriterion(criterion.criterionId, {
            ...body,
            expectedVersion: criterion.version,
          });
        } else {
          await createCriterion(body);
        }
        onSaved("criterion");
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setConflict(true);
        setServerError(
          draft || asDraft
            ? err.message
            : "Otra persona editó este criterio. Cierra y vuelve a abrirlo para ver la versión actual.",
        );
      } else {
        setServerError(err instanceof Error ? err.message : "No se pudo guardar.");
      }
      summaryRef.current?.focus();
    } finally {
      setSaving(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    return save(false);
  };

  const toggle = (field: "departmentIds" | "cropIds", value: string) =>
    set({
      [field]: state[field].includes(value)
        ? state[field].filter((x) => x !== value)
        : [...state[field], value],
    });

  const radios = <K extends "phase" | "kind" | "weight" | "combination">(
    field: K,
    labels: Record<EditorState[K], string>,
    legend: string,
    disabled?: (v: EditorState[K]) => boolean,
  ) => (
    <fieldset>
      <legend className="text-xs font-medium">{legend}</legend>
      {(Object.keys(labels) as EditorState[K][]).map((v) => (
        <label key={v} className="mr-3 inline-flex items-center gap-1.5 text-xs">
          <input
            type="radio"
            name={`${id}-${field}`}
            checked={state[field] === v}
            disabled={disabled?.(v)}
            onChange={() =>
              set({
                [field]: v,
                // Una exclusión siempre es obligatoria.
                ...(field === "kind" && v === "exclusion" ? { weight: "mandatory" } : {}),
              } as Partial<EditorState>)
            }
            className="accent-[var(--brand)]"
          />
          {labels[v]}
        </label>
      ))}
    </fieldset>
  );

  const showErrors = submitted && hasErrors;
  return (
    <ModalShell
      title={
        draft
          ? `Editar borrador de «${draft.definition.name}»`
          : criterion
            ? `Editar «${criterion.name}»`
            : "Nuevo criterio"
      }
      subtitle={
        draft
          ? "Guardar actualiza el borrador. No cambia la evaluación hasta que una persona lo publique."
          : criterion
          ? `Versión ${criterion.definitionVersion} de la definición. Guardar crea la versión ${criterion.definitionVersion + 1} y cambia de inmediato la evaluación de todas las fincas; los ajustes manuales quedan marcados como desactualizados.`
          : "Los criterios son informativos: no deciden ni bloquean la selección."
      }
      onClose={onClose}
      wide
    >
      <form onSubmit={(e) => void submit(e)} noValidate className="space-y-4">
        <div
          ref={summaryRef}
          tabIndex={-1}
          role="alert"
          className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand)]"
        >
          {(showErrors || serverError) && (
            <div className="rounded-lg bg-[var(--danger-bg)] px-3 py-2 text-xs text-[var(--danger-fg)]">
              {serverError ?? "Revisa los campos marcados antes de guardar."}
              {showErrors && generalErrors.length > 0 && (
                <ul className="mt-1 list-disc pl-5">
                  {generalErrors.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <div className="space-y-1">
          <label htmlFor={`${id}-name`} className="block text-xs font-medium">
            Nombre <span aria-hidden="true">*</span>
          </label>
          <input
            id={`${id}-name`}
            required
            maxLength={255}
            value={state.name}
            onChange={(e) => set({ name: e.target.value })}
            aria-invalid={submitted && !state.name.trim()}
            autoFocus
            className={inputClass}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor={`${id}-desc`} className="block text-xs font-medium">
            Descripción
          </label>
          <textarea
            id={`${id}-desc`}
            rows={2}
            value={state.description}
            onChange={(e) => set({ description: e.target.value })}
            className={inputClass}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {radios("phase", PHASE_LABEL, "Fase")}
          {radios("kind", KIND_LABEL, "Tipo")}
          {radios(
            "weight",
            WEIGHT_LABEL,
            "Peso",
            (v) => state.kind === "exclusion" && v === "desirable",
          )}
        </div>
        <fieldset aria-describedby={`${id}-combination-help${modeWarning ? ` ${id}-combination-warning` : ""}`}>
          <legend className="text-xs font-medium">Combinar condiciones</legend>
          {(Object.keys(COMBINATION_LABEL) as EditorState["combination"][]).map((v) => (
            <label key={v} className="mr-3 inline-flex items-center gap-1.5 text-xs">
              <input
                type="radio"
                name={`${id}-combination`}
                checked={state.combination === v}
                onChange={() => set({ combination: v })}
                className="accent-[var(--brand)]"
              />
              {COMBINATION_LABEL[v]}
            </label>
          ))}
          <p id={`${id}-combination-help`} className="mt-1 text-[11px] text-[var(--text-muted)]">
            {COMBINATION_HELP[state.combination]}
            {state.combination === "fallback" &&
              " Puedes reordenar las condiciones con Subir y Bajar."}
          </p>
          {modeWarning && (
            <p id={`${id}-combination-warning`} role="status" className="mt-1 text-[11px] text-[var(--warning-fg)]">
              {modeWarning}
            </p>
          )}
        </fieldset>
        {state.kind === "exclusion" && (
          <p className="text-[11px] text-[var(--text-muted)]">
            Exclusión: describe la condición que excluye. Si se cumple, la finca
            queda excluida («Excluye», en rojo).
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <fieldset>
            <legend className="text-xs font-medium">
              Departamentos (ninguno = todos)
            </legend>
            {catalog.departments.map((d) => (
              <label key={d.departmentId} className="mr-3 inline-flex items-center gap-1.5 text-xs">
                <input
                  type="checkbox"
                  checked={state.departmentIds.includes(d.departmentId)}
                  onChange={() => toggle("departmentIds", d.departmentId)}
                  className="accent-[var(--brand)]"
                />
                {d.name}
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend className="text-xs font-medium">Cultivos (ninguno = todos)</legend>
            {catalog.crops.map((c) => (
              <label key={c.cropId} className="mr-3 inline-flex items-center gap-1.5 text-xs">
                <input
                  type="checkbox"
                  checked={state.cropIds.includes(c.cropId)}
                  onChange={() => toggle("cropIds", c.cropId)}
                  className="accent-[var(--brand)]"
                />
                {c.name}
              </label>
            ))}
          </fieldset>
        </div>

        <div className="space-y-3">
          <p role="status" className="sr-only">
            {moveStatus}
          </p>
          {state.conditions.map((c, i) => (
            <ConditionEditor
              key={c.key}
              index={i}
              condition={c}
              errors={submitted ? conditionErrors[i] : []}
              fields={fields}
              fieldsError={fieldsError}
              onChange={(next) =>
                set({
                  conditions: state.conditions.map((x) => (x.key === c.key ? next : x)),
                })
              }
              isFirst={i === 0}
              isLast={i === state.conditions.length - 1}
              onMove={state.conditions.length > 1 ? (d) => moveAt(i, d) : undefined}
              moveRef={(dir, el) => {
                const cur = moveButtons.current.get(c.key) ?? {};
                cur[dir] = el;
                moveButtons.current.set(c.key, cur);
              }}
              onRemove={
                state.conditions.length > 1
                  ? () =>
                      set({ conditions: state.conditions.filter((x) => x.key !== c.key) })
                  : undefined
              }
            />
          ))}
          <button
            type="button"
            onClick={() => set({ conditions: [...state.conditions, emptyCondition()] })}
            className={`${secondaryButton} flex items-center gap-1`}
          >
            <Plus className="size-3.5" aria-hidden="true" /> Agregar condición
          </button>
        </div>

        {/* Solo cuenta al guardar como borrador: plegada, para no confundir el guardado directo. */}
        <details className="space-y-1" open={!!draft}>
          <summary className="cursor-pointer text-xs font-medium">
            Nota para «Guardar como borrador» (opcional)
          </summary>
          <label htmlFor={`${id}-note`} className="sr-only">
            Nota del borrador
          </label>
          <textarea
            id={`${id}-note`}
            rows={2}
            maxLength={1000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            aria-describedby={`${id}-note-help`}
            className={inputClass}
          />
          <p id={`${id}-note-help`} className="text-[11px] text-[var(--text-muted)]">
            Por qué se propone el cambio. Solo se guarda con un borrador; el guardado
            directo la ignora. No pongas datos personales.
          </p>
        </details>

        {openDraft && !draft && (
          <p role="status" className="text-[11px] text-[var(--warning-fg)]">
            Este criterio ya tiene un borrador abierto. Guardar directamente lo dejará
            desactualizado y solo podrá descartarse; no se puede abrir otro borrador
            hasta entonces.
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--border)] pt-3">
          <button type="button" onClick={onClose} className={ghostButton}>
            {conflict ? "Cerrar" : "Cancelar"}
          </button>
          {!conflict && !draft && (
            <button
              type="button"
              disabled={saving || !!openDraft}
              onClick={() => void save(true)}
              className={secondaryButton}
            >
              Guardar como borrador
            </button>
          )}
          {!conflict && (
            <button type="submit" disabled={saving} className={primaryButton}>
              {saving
                ? "Guardando…"
                : draft
                  ? "Guardar borrador"
                  : criterion
                    ? "Guardar nueva versión"
                    : "Crear criterio"}
            </button>
          )}
        </div>
      </form>
    </ModalShell>
  );
}
