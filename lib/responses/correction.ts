/**
 * Spec 118 — corrección de respuestas de encuestas ya sincronizadas (panel web).
 * Funciones puras: qué preguntas se corrigen, cómo se arma el cuerpo del PATCH
 * `/surveys/:surveyId/responses/:questionId` y cómo se valida el motivo. El
 * servidor repite todas estas reglas; aquí solo se evita un viaje inútil.
 */

export const CORRECTION_REASON_MIN = 10;
export const CORRECTION_REASON_MAX = 500;

/** Tipos multimedia: no se corrigen (D3). */
const MULTIMEDIA_TYPES: ReadonlySet<string> = new Set([
  "image",
  "voice_recording",
  "document",
  "video",
]);

/** Identidad del productor: sigue el camino del spec 68 (D3). */
const IDENTITY_SYSTEM_FIELDS: ReadonlySet<string> = new Set([
  "farmer.name",
  "farmer.documentId",
  "farmer.documentType",
  "farmer.isRespondent",
  "farmer.producerName",
  "farmer.producerDocumentId",
]);

export interface CorrectableQuestion {
  /** Nombre de `types_of_questions`. */
  questionType: string;
  systemField: string | null;
  archivedAt: string | null;
  options: { optionId: string; isOther: boolean; archivedAt: string | null }[];
}

/** Lo que captura el diálogo. */
export interface CorrectionValue {
  textValue?: string | null;
  numericValue?: number | null;
  booleanValue?: boolean | null;
  /** Opción única, likert, compliance o unidad. */
  optionId?: string | null;
  /** Selección múltiple. */
  optionIds?: string[];
}

/** Cuerpo del PATCH. */
export interface CorrectionPayload {
  textValue?: string;
  numericValue?: number;
  booleanValue?: boolean;
  optionId?: string;
  optionIds?: string[];
  reason: string;
  expectedRevision: number;
}

export type CorrectionPayloadResult =
  { ok: true; payload: CorrectionPayload } | { ok: false; error: string };

/** ¿La pregunta ofrece «Corregir»? */
export function isCorrectable(question: CorrectableQuestion): boolean {
  if (question.archivedAt) return false;
  if (MULTIMEDIA_TYPES.has(question.questionType)) return false;
  if (question.systemField && IDENTITY_SYSTEM_FIELDS.has(question.systemField))
    return false;
  return true;
}

/** `null` si el motivo es válido (10 a 500 caracteres tras recortar). */
export function validateCorrectionReason(text: string): string | null {
  const length = text.trim().length;
  if (length < CORRECTION_REASON_MIN) {
    return `El motivo debe tener al menos ${CORRECTION_REASON_MIN} caracteres.`;
  }
  if (length > CORRECTION_REASON_MAX) {
    return `El motivo admite hasta ${CORRECTION_REASON_MAX} caracteres.`;
  }
  return null;
}

const fail = (error: string): CorrectionPayloadResult => ({ ok: false, error });

/** Arma el cuerpo del PATCH con solo los campos que pide el tipo de la pregunta. */
export function buildCorrectionPayload(
  question: CorrectableQuestion,
  value: CorrectionValue,
  reason: string,
  expectedRevision: number,
): CorrectionPayloadResult {
  if (!isCorrectable(question))
    return fail("Esta pregunta no se puede corregir.");
  const reasonError = validateCorrectionReason(reason);
  if (reasonError) return fail(reasonError);
  const base = { reason: reason.trim(), expectedRevision };

  const optionById = new Map(question.options.map((o) => [o.optionId, o]));
  /** Mensaje del problema de la opción (no es de la pregunta o está archivada), o `null`. */
  const optionProblem = (id: string): string | null => {
    const option = optionById.get(id);
    if (!option) return "La opción no pertenece a la pregunta.";
    if (option.archivedAt) return "La opción está archivada.";
    return null;
  };
  /** Texto de «Otros»: obligatorio si se eligió la opción «Otros», ignorado si no. */
  const otherText = (ids: string[]): { text?: string; error?: string } => {
    const hasOther = ids.some((id) => optionById.get(id)?.isOther);
    if (!hasOther) return {};
    const text = value.textValue?.trim() ?? "";
    return text ? { text } : { error: "Escribe el texto de «Otros»." };
  };

  switch (question.questionType) {
    case "open_text": {
      const text = value.textValue?.trim() ?? "";
      if (!text) return fail("El texto no puede quedar vacío.");
      return { ok: true, payload: { textValue: text, ...base } };
    }
    case "numeric": {
      const n = value.numericValue;
      if (typeof n !== "number" || !Number.isFinite(n))
        return fail("Escribe un número válido.");
      return { ok: true, payload: { numericValue: n, ...base } };
    }
    case "numeric_with_unit": {
      const n = value.numericValue;
      if (typeof n !== "number" || !Number.isFinite(n))
        return fail("Escribe un número válido.");
      if (!value.optionId) return fail("Elige la unidad.");
      const problem = optionProblem(value.optionId);
      if (problem) return fail(problem);
      return {
        ok: true,
        payload: { numericValue: n, optionId: value.optionId, ...base },
      };
    }
    case "yes_no": {
      if (typeof value.booleanValue !== "boolean")
        return fail("Elige Sí o No.");
      return {
        ok: true,
        payload: { booleanValue: value.booleanValue, ...base },
      };
    }
    case "single_choice":
    case "likert":
    case "compliance": {
      if (!value.optionId) return fail("Elige una opción.");
      const problem = optionProblem(value.optionId);
      if (problem) return fail(problem);
      if (question.questionType !== "single_choice") {
        return { ok: true, payload: { optionId: value.optionId, ...base } };
      }
      const other = otherText([value.optionId]);
      if (other.error) return fail(other.error);
      return {
        ok: true,
        payload: {
          optionId: value.optionId,
          ...(other.text ? { textValue: other.text } : {}),
          ...base,
        },
      };
    }
    case "multiple_choice": {
      const ids = [...new Set(value.optionIds ?? [])];
      if (ids.length === 0) return fail("Elige al menos una opción.");
      for (const id of ids) {
        const problem = optionProblem(id);
        if (problem) return fail(problem);
      }
      const other = otherText(ids);
      if (other.error) return fail(other.error);
      return {
        ok: true,
        payload: {
          optionIds: ids,
          ...(other.text ? { textValue: other.text } : {}),
          ...base,
        },
      };
    }
    default:
      return fail("Esta pregunta no se puede corregir.");
  }
}
