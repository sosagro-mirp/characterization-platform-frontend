import { ApiError } from "@/lib/apiClient";

/**
 * Spec 84 — `DELETE /api/sections/:sectionId/questions/:questionId` responde
 * 409 en dos casos (`backend/src/questions/questions.service.ts#remove`):
 *
 * - la pregunta tiene respuestas → body `{ message, questionId, responseCount }`
 *   ("…Archívela en su lugar."). Aquí sí tiene sentido ofrecer archivar.
 * - otras preguntas no archivadas o pasos de campaña dependen de ella → body
 *   `{ message, questionId, dependentQuestions, stepConditions }`. Archivarla
 *   también daría 409, así que no se ofrece: basta con el mensaje del backend.
 * - la usa un criterio de selección (spec 113) → body
 *   `{ message, questionId, criteria }`. No tiene respuestas: no se ofrece el
 *   diálogo de «ya tiene respuestas»; basta con el mensaje, que nombra el criterio.
 */
export type DeleteQuestionConflict = "responses" | "dependents" | "criteria";

export function getDeleteQuestionConflict(
  err: unknown,
): DeleteQuestionConflict | null {
  if (!(err instanceof ApiError) || err.status !== 409) return null;
  const body = err.body as
    | {
        responseCount?: unknown;
        dependentQuestions?: unknown;
        criteria?: unknown;
      }
    | null
    | undefined;
  if (Array.isArray(body?.criteria)) return "criteria";
  if (Array.isArray(body?.dependentQuestions)) return "dependents";
  // Un 409 sin `dependentQuestions` (incluido uno sin cuerpo) se trata como
  // "tiene respuestas", que es como el editor lo trataba antes de este cambio.
  return "responses";
}
