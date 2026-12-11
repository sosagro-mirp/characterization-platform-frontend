"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Dialog, dialogAutoFocus } from "@/components/ui/Dialog";
import { FieldError } from "@/components/ui/FieldError";
import { focusFirstInvalid } from "@/lib/forms/focusFirstInvalid";
import { ApiError } from "@/lib/apiClient";
import {
  CORRECTION_REASON_MAX,
  CORRECTION_REASON_MIN,
  buildCorrectionPayload,
  isCorrectable,
  type CorrectableQuestion,
  type CorrectionValue,
} from "@/lib/responses/correction";
import { formatResponseValue } from "@/lib/responses/formatResponseValue";
import { getQuestion } from "@/services/questions.service";
import { correctSurveyResponse } from "@/services/surveys.service";
import type {
  CorrectionResult,
  QuestionDetail,
  SurveyResponseItem,
} from "@/app/(admin)/types";

interface CorrectResponseDialogProps {
  surveyId: string;
  /** Todas las filas de la pregunta (varias si es de selección múltiple). */
  rows: SurveyResponseItem[];
  /** `correctionRevision` leído con las respuestas. */
  revision: number;
  onClose: () => void;
  onSaved: (result: CorrectionResult) => void;
  /** 409: recarga las respuestas y devuelve la revisión vigente y las filas actuales de la pregunta (o `null` si falló). */
  onReload: () => Promise<{
    revision: number;
    rows: SurveyResponseItem[];
  } | null>;
}

const RADIO_LIMIT = 5;
const inputClass =
  "w-full rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand)] aria-[invalid=true]:border-[var(--danger-fg)]";

function bodyOf(err: unknown): { code?: string; currentRevision?: number } {
  if (err instanceof ApiError && err.body && typeof err.body === "object") {
    return err.body as { code?: string; currentRevision?: number };
  }
  return {};
}

/**
 * Spec 118 — corregir la respuesta de UNA pregunta de una encuesta ya
 * sincronizada. Carga la pregunta (opciones vigentes), arma el campo según su
 * tipo, exige el motivo (10 a 500) y envía el PATCH con la revisión leída. El
 * padre lo monta condicionalmente: cada apertura es un montaje nuevo.
 */
export function CorrectResponseDialog({
  surveyId,
  rows: initialRows,
  revision: initialRevision,
  onClose,
  onSaved,
  onReload,
}: CorrectResponseDialogProps) {
  const [rows, setRows] = useState(initialRows);
  const first = rows[0];
  const formId = useId();
  const [question, setQuestion] = useState<QuestionDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [revision, setRevision] = useState(initialRevision);
  const [value, setValue] = useState<CorrectionValue>({});
  const [reason, setReason] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  // El error de valor recae en el selector de unidad (y no en el número) cuando falta la unidad.
  const [unitInvalid, setUnitInvalid] = useState(false);
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [saving, setSaving] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  // Cada intento fallido de validación pide mover el foco al primer campo inválido.
  const [focusTick, setFocusTick] = useState(0);

  useEffect(() => {
    if (focusTick > 0) focusFirstInvalid(formRef.current);
  }, [focusTick]);

  useEffect(() => {
    let cancelled = false;
    if (!first.sectionId) {
      setLoadError("No se pudo identificar la sección de la pregunta.");
      return;
    }
    getQuestion(first.sectionId, first.questionId)
      .then((q) => {
        if (cancelled) return;
        setQuestion(q);
        setValue(prefill(q, rows));
      })
      .catch((err: unknown) => {
        if (!cancelled)
          setLoadError(
            err instanceof Error
              ? err.message
              : "No se pudo cargar la pregunta.",
          );
      });
    return () => {
      cancelled = true;
    };
    // Se carga una vez por apertura.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const correctable: CorrectableQuestion | null = useMemo(
    () =>
      question && {
        questionType: question.type.name,
        systemField: question.systemField ?? null,
        archivedAt: question.archivedAt ?? null,
        options: question.options.map((o) => ({
          optionId: o.optionId,
          isOther: o.isOther,
          archivedAt: o.archivedAt ?? null,
        })),
      },
    [question],
  );

  const currentText = rows.map((r) => formatResponseValue(r)).join(" · ");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!correctable || saving) return;
    setServerError(null);
    const built = buildCorrectionPayload(correctable, value, reason, revision);
    if (!built.ok) {
      // El motivo se distingue del valor para marcar el campo que falla.
      const length = reason.trim().length;
      if (length < CORRECTION_REASON_MIN || length > CORRECTION_REASON_MAX) {
        setFieldError(null);
        setReasonError(built.error);
      } else {
        setReasonError(null);
        setFieldError(built.error);
        setUnitInvalid(
          question?.type.name === "numeric_with_unit" && !value.optionId,
        );
      }
      setFocusTick((n) => n + 1);
      return;
    }
    setFieldError(null);
    setReasonError(null);
    setSaving(true);
    try {
      const result = await correctSurveyResponse(
        surveyId,
        first.questionId,
        built.payload,
      );
      onSaved(result);
    } catch (err) {
      const body = bodyOf(err);
      if (body.code === "CORRECTION_REVISION_CONFLICT") {
        setConflict(true);
        setServerError(
          "La encuesta se corrigió mientras editabas. Recarga para ver el valor actual y vuelve a intentar.",
        );
      } else {
        setServerError(
          err instanceof Error
            ? err.message
            : "No se pudo guardar la corrección.",
        );
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleReload() {
    setSaving(true);
    const fresh = await onReload();
    setSaving(false);
    if (!fresh) {
      setServerError(
        "No se pudo recargar la encuesta. Cierra este diálogo y vuelve a abrirlo.",
      );
      return;
    }
    setRevision(fresh.revision);
    if (fresh.rows.length > 0) {
      // El valor actual y la precarga pasan a ser los de la corrección ajena.
      setRows(fresh.rows);
      if (question) setValue(prefill(question, fresh.rows));
    }
    setConflict(false);
    setFieldError(null);
    setReasonError(null);
    setServerError(
      "Datos recargados: revisa el valor actual y guarda de nuevo.",
    );
  }

  const type = question?.type.name;
  const options = question?.options.filter((o) => !o.archivedAt) ?? [];
  const otherSelected =
    (value.optionId &&
      options.find((o) => o.optionId === value.optionId)?.isOther) ||
    (value.optionIds ?? []).some(
      (id) => options.find((o) => o.optionId === id)?.isOther,
    );

  return (
    <Dialog
      open
      onClose={onClose}
      blocked={saving}
      size="lg"
      title="Corregir respuesta"
      description="Reemplaza la respuesta de esta pregunta. Queda un registro con el valor anterior; la ficha del productor no cambia."
    >
      <form
        id={formId}
        ref={formRef}
        onSubmit={handleSubmit}
        noValidate
        className="mt-4 space-y-4"
      >
        <div className="rounded-md border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2">
          <p className="text-xs text-[var(--text-muted)]">
            {first.questionText}
          </p>
          <p className="mt-1 text-sm text-[var(--text-primary)]">
            <span className="text-[var(--text-muted)]">Valor actual: </span>
            {currentText}
          </p>
        </div>

        {loadError && (
          <p
            role="alert"
            className="rounded-md bg-[var(--danger-bg)] px-3 py-2 text-sm text-[var(--danger-fg)]"
          >
            {loadError}
          </p>
        )}
        {!question && !loadError && (
          <p className="text-sm text-[var(--text-muted)]">
            Cargando la pregunta…
          </p>
        )}
        {correctable && !isCorrectable(correctable) && (
          <p
            role="alert"
            className="rounded-md bg-[var(--warning-bg)] px-3 py-2 text-sm text-[var(--warning-fg)]"
          >
            Esta pregunta no se puede corregir.
          </p>
        )}

        {question && correctable && isCorrectable(correctable) && (
          <>
            <div>
              <ValueField
                formId={formId}
                type={type!}
                options={options}
                value={value}
                onChange={setValue}
                error={fieldError}
                unitInvalid={unitInvalid}
                otherSelected={!!otherSelected}
              />
            </div>

            <div>
              <label
                htmlFor={`${formId}-reason`}
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                Motivo de la corrección <span aria-hidden="true">*</span>
              </label>
              <textarea
                id={`${formId}-reason`}
                name="reason"
                rows={3}
                required
                minLength={CORRECTION_REASON_MIN}
                maxLength={CORRECTION_REASON_MAX}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  if (reasonError) setReasonError(null);
                }}
                aria-invalid={reasonError ? true : undefined}
                aria-describedby={`${formId}-reason-help${reasonError ? ` ${formId}-reason-error` : ""}`}
                className={`mt-1 ${inputClass}`}
              />
              <p
                id={`${formId}-reason-help`}
                className="mt-1 text-xs text-[var(--text-muted)]"
              >
                De {CORRECTION_REASON_MIN} a {CORRECTION_REASON_MAX} caracteres
                ({reason.trim().length} escritos). Quedará en el historial.
              </p>
              <FieldError id={`${formId}-reason-error`} message={reasonError} />
            </div>
          </>
        )}

        {serverError && (
          <p
            role="alert"
            className={`rounded-md px-3 py-2 text-sm ${
              conflict || serverError.startsWith("Datos recargados")
                ? "bg-[var(--warning-bg)] text-[var(--warning-fg)]"
                : "bg-[var(--danger-bg)] text-[var(--danger-fg)]"
            }`}
          >
            {serverError}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-md border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--surface-muted)] disabled:opacity-50"
          >
            Cancelar
          </button>
          {conflict ? (
            <button
              type="button"
              onClick={handleReload}
              disabled={saving}
              {...dialogAutoFocus}
              className="rounded-md bg-[var(--brand)] px-4 py-2 text-sm font-medium text-[var(--brand-foreground)] hover:bg-[var(--brand-hover)] disabled:opacity-50"
            >
              {saving ? "Recargando…" : "Recargar"}
            </button>
          ) : (
            <button
              type="submit"
              disabled={
                saving ||
                !question ||
                !correctable ||
                !isCorrectable(correctable)
              }
              className="rounded-md bg-[var(--brand)] px-4 py-2 text-sm font-medium text-[var(--brand-foreground)] hover:bg-[var(--brand-hover)] disabled:opacity-50"
            >
              {saving ? "Guardando…" : "Guardar corrección"}
            </button>
          )}
        </div>
      </form>
    </Dialog>
  );
}

/** Valor inicial: lo que la encuesta tiene hoy. */
function prefill(
  question: QuestionDetail,
  rows: SurveyResponseItem[],
): CorrectionValue {
  const type = question.type.name;
  // Una opción hoy archivada no se puede volver a enviar: se precarga como «sin elegir».
  const byText = (text: string | null) =>
    question.options.find((o) => o.text === text && !o.archivedAt);
  const row = rows[0];
  switch (type) {
    case "open_text":
      return { textValue: row.textValue ?? "" };
    case "numeric":
      return { numericValue: row.numericValue };
    case "numeric_with_unit":
      return {
        numericValue: row.numericValue,
        optionId: byText(row.optionText)?.optionId ?? null,
      };
    case "yes_no":
      return { booleanValue: row.booleanValue };
    case "multiple_choice": {
      const ids = rows
        .map((r) => byText(r.optionText)?.optionId)
        .filter((id): id is string => !!id);
      const other = rows.find((r) => r.isOther);
      return { optionIds: ids, textValue: other?.textValue ?? "" };
    }
    default:
      return {
        optionId: byText(row.optionText)?.optionId ?? null,
        textValue: row.isOther ? (row.textValue ?? "") : "",
      };
  }
}

interface ValueFieldProps {
  formId: string;
  type: string;
  options: QuestionDetail["options"];
  value: CorrectionValue;
  onChange: (v: CorrectionValue) => void;
  error: string | null;
  unitInvalid: boolean;
  otherSelected: boolean;
}

function ValueField({
  formId,
  type,
  options,
  value,
  onChange,
  error,
  unitInvalid,
  otherSelected,
}: ValueFieldProps) {
  const errorId = `${formId}-value-error`;
  const common = {
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? errorId : undefined,
  } as const;
  const numberProps = unitInvalid ? {} : common;
  const unitProps = unitInvalid ? common : {};
  const label = (text: string) => (
    <label
      htmlFor={`${formId}-value`}
      className="block text-sm font-medium text-[var(--text-primary)]"
    >
      {text} <span aria-hidden="true">*</span>
    </label>
  );
  const errorNode = <FieldError id={errorId} message={error} />;
  const otherInput = otherSelected && (
    <div className="mt-2">
      <label
        htmlFor={`${formId}-other`}
        className="block text-xs text-[var(--text-muted)]"
      >
        Texto de «Otros»
      </label>
      <input
        id={`${formId}-other`}
        name="otherText"
        type="text"
        maxLength={255}
        value={value.textValue ?? ""}
        onChange={(e) => onChange({ ...value, textValue: e.target.value })}
        className={`mt-1 ${inputClass}`}
      />
    </div>
  );

  if (type === "open_text") {
    return (
      <div>
        {label("Nuevo valor")}
        <textarea
          id={`${formId}-value`}
          name="textValue"
          rows={3}
          value={value.textValue ?? ""}
          onChange={(e) => onChange({ ...value, textValue: e.target.value })}
          className={`mt-1 ${inputClass}`}
          {...common}
        />
        {errorNode}
      </div>
    );
  }

  if (type === "numeric" || type === "numeric_with_unit") {
    return (
      <div>
        {label("Nuevo valor")}
        <div className="mt-1 flex gap-2">
          <input
            id={`${formId}-value`}
            name="numericValue"
            type="number"
            inputMode="decimal"
            step="any"
            value={value.numericValue ?? ""}
            onChange={(e) =>
              onChange({
                ...value,
                numericValue:
                  e.target.value === "" ? null : Number(e.target.value),
              })
            }
            className={inputClass}
            {...numberProps}
          />
          {type === "numeric_with_unit" && (
            <select
              name="unit"
              aria-label="Unidad"
              value={value.optionId ?? ""}
              onChange={(e) =>
                onChange({ ...value, optionId: e.target.value || null })
              }
              className={`${inputClass} max-w-40`}
              {...unitProps}
            >
              <option value="">Unidad…</option>
              {options.map((o) => (
                <option key={o.optionId} value={o.optionId}>
                  {o.text}
                </option>
              ))}
            </select>
          )}
        </div>
        {errorNode}
      </div>
    );
  }

  if (type === "yes_no") {
    return (
      <fieldset>
        <legend className="text-sm font-medium text-[var(--text-primary)]">
          Nuevo valor <span aria-hidden="true">*</span>
        </legend>
        <div
          role="radiogroup"
          tabIndex={-1}
          aria-label="Nuevo valor"
          className="mt-1 flex gap-4"
          {...common}
        >
          {[
            { label: "Sí", v: true },
            { label: "No", v: false },
          ].map((o) => (
            <label
              key={o.label}
              className="flex items-center gap-2 text-sm text-[var(--text-primary)]"
            >
              <input
                type="radio"
                name="booleanValue"
                checked={value.booleanValue === o.v}
                onChange={() => onChange({ ...value, booleanValue: o.v })}
                className="accent-[var(--brand)]"
              />
              {o.label}
            </label>
          ))}
        </div>
        {errorNode}
      </fieldset>
    );
  }

  if (type === "multiple_choice") {
    const selected = new Set(value.optionIds ?? []);
    return (
      <fieldset>
        <legend className="text-sm font-medium text-[var(--text-primary)]">
          Nuevas opciones <span aria-hidden="true">*</span>
        </legend>
        <div className="mt-1 space-y-1.5">
          {options.map((o) => (
            <label
              key={o.optionId}
              className="flex items-center gap-2 text-sm text-[var(--text-primary)]"
            >
              <input
                type="checkbox"
                name="optionIds"
                value={o.optionId}
                {...common}
                checked={selected.has(o.optionId)}
                onChange={(e) => {
                  const next = new Set(selected);
                  if (e.target.checked) next.add(o.optionId);
                  else next.delete(o.optionId);
                  onChange({ ...value, optionIds: [...next] });
                }}
                className="accent-[var(--brand)]"
              />
              {o.text}
            </label>
          ))}
        </div>
        {otherInput}
        {errorNode}
      </fieldset>
    );
  }

  // single_choice, likert, compliance
  const useRadios = options.length <= RADIO_LIMIT;
  return (
    <fieldset>
      <legend className="text-sm font-medium text-[var(--text-primary)]">
        Nueva opción <span aria-hidden="true">*</span>
      </legend>
      {useRadios ? (
        <div
          role="radiogroup"
          tabIndex={-1}
          aria-label="Nueva opción"
          className="mt-1 space-y-1.5"
          {...common}
        >
          {options.map((o) => (
            <label
              key={o.optionId}
              className="flex items-center gap-2 text-sm text-[var(--text-primary)]"
            >
              <input
                type="radio"
                name="optionId"
                value={o.optionId}
                checked={value.optionId === o.optionId}
                onChange={() => onChange({ ...value, optionId: o.optionId })}
                className="accent-[var(--brand)]"
              />
              {o.text}
            </label>
          ))}
        </div>
      ) : (
        <select
          name="optionId"
          aria-label="Nueva opción"
          value={value.optionId ?? ""}
          onChange={(e) =>
            onChange({ ...value, optionId: e.target.value || null })
          }
          className={`mt-1 ${inputClass}`}
          {...common}
        >
          <option value="">Elige una opción…</option>
          {options.map((o) => (
            <option key={o.optionId} value={o.optionId}>
              {o.text}
            </option>
          ))}
        </select>
      )}
      {otherInput}
      {errorNode}
    </fieldset>
  );
}
