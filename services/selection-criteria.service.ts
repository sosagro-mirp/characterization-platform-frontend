import { apiClient } from "@/lib/apiClient";
import type { FieldMeta } from "@/lib/selection-criteria/record-fields";
import type {
  CriteriaMatrix,
  CriteriaRow,
  CriterionInput,
  CriterionView,
  DraftStatus,
  DraftView,
  OverrideEvent,
  OverrideStatus,
  RevisionView,
} from "@/lib/selection-criteria/types";

// Spec 113 — criterios de selección. Solo ADMIN y RESEARCHER.

export function listCriteria(includeArchived = false): Promise<CriterionView[]> {
  return apiClient.get<CriterionView[]>(
    `/api/selection-criteria${includeArchived ? "?includeArchived=true" : ""}`,
    { cache: "no-store" },
  );
}

/** Un criterio por id, también archivado (la revisión de un borrador lo necesita). */
export function getCriterion(criterionId: string): Promise<CriterionView> {
  return apiClient.get<CriterionView>(`/api/selection-criteria/${criterionId}`, {
    cache: "no-store",
  });
}

/** Spec 115: campos de la ficha con operadores y valores. */
export function listRecordFields(): Promise<FieldMeta[]> {
  return apiClient.get<FieldMeta[]>("/api/selection-criteria/fields", {
    cache: "no-store",
  });
}

export function createCriterion(body: CriterionInput): Promise<CriterionView> {
  return apiClient.post<CriterionView>("/api/selection-criteria", body);
}

export function updateCriterion(
  criterionId: string,
  body: CriterionInput & { expectedVersion: number },
): Promise<CriterionView> {
  return apiClient.put<CriterionView>(
    `/api/selection-criteria/${criterionId}`,
    body,
  );
}

/** Orden de los criterios; no crea versión ni desactualiza ajustes. */
export function reorderCriteria(criterionIds: string[]): Promise<CriterionView[]> {
  return apiClient.put<CriterionView[]>("/api/selection-criteria/order", {
    criterionIds,
  });
}

export function archiveCriterion(criterionId: string): Promise<CriterionView> {
  return apiClient.post<CriterionView>(
    `/api/selection-criteria/${criterionId}/archive`,
    {},
  );
}

export function restoreCriterion(criterionId: string): Promise<CriterionView> {
  return apiClient.post<CriterionView>(
    `/api/selection-criteria/${criterionId}/restore`,
    {},
  );
}

export function getCriterionRevisions(
  criterionId: string,
): Promise<RevisionView[]> {
  return apiClient.get<RevisionView[]>(
    `/api/selection-criteria/${criterionId}/revisions`,
    { cache: "no-store" },
  );
}

export function getCriteriaMatrix(): Promise<CriteriaMatrix> {
  return apiClient.get<CriteriaMatrix>("/api/selection-criteria/matrix", {
    cache: "no-store",
  });
}

export function getFarmCriteria(
  farmId: string,
): Promise<CriteriaMatrix & { row: CriteriaRow }> {
  return apiClient.get<CriteriaMatrix & { row: CriteriaRow }>(
    `/api/selection-criteria/matrix/${farmId}`,
    { cache: "no-store" },
  );
}

export function setCriterionOverride(
  criterionId: string,
  farmId: string,
  body: { status: OverrideStatus | null; reason: string; expectedVersion: number },
): Promise<unknown> {
  return apiClient.put(
    `/api/selection-criteria/${criterionId}/overrides/${farmId}`,
    body,
  );
}

export function getOverrideHistory(
  farmId: string,
  criterionId?: string,
): Promise<OverrideEvent[]> {
  const q = criterionId ? `?criterionId=${encodeURIComponent(criterionId)}` : "";
  return apiClient.get<OverrideEvent[]>(
    `/api/selection-criteria/overrides/${farmId}/history${q}`,
    { cache: "no-store" },
  );
}

export function exportCriteria(
  farmIds: string[],
  filters: Record<string, unknown>,
): Promise<Blob> {
  return apiClient.post<Blob>(
    "/api/selection-criteria/export",
    { farmIds, filters },
    { blob: true },
  );
}

export interface QuestionSearchItem {
  questionId: string;
  text: string;
  type: string;
  sectionId: string;
  sectionName: string;
  instrumentId: string;
  instrumentName: string;
  instrumentCode: string | null;
  archivedAt: string | null;
  isSelectionCriteria: boolean;
  isSensitive: boolean;
}

export function searchQuestions(
  q: string,
): Promise<{ items: QuestionSearchItem[]; total: number }> {
  return apiClient.get<{ items: QuestionSearchItem[]; total: number }>(
    `/api/questions/search?q=${encodeURIComponent(q)}`,
    { cache: "no-store" },
  );
}

// Spec 116 — borradores. Publicar y descartar solo con sesión (nunca API key).

const DRAFTS = "/api/selection-criteria/drafts";

export function listDrafts(status: DraftStatus = "open"): Promise<DraftView[]> {
  return apiClient.get<DraftView[]>(`${DRAFTS}?status=${status}`, {
    cache: "no-store",
  });
}

export function createDraft(body: {
  criterionId?: string;
  definition: CriterionInput;
  note?: string | null;
}): Promise<DraftView> {
  return apiClient.post<DraftView>(DRAFTS, body);
}

export function updateDraft(
  draftId: string,
  body: {
    definition: CriterionInput;
    note?: string | null;
    expectedVersion: number;
  },
): Promise<DraftView> {
  return apiClient.put<DraftView>(`${DRAFTS}/${draftId}`, body);
}

export function publishDraft(
  draftId: string,
  expectedVersion: number,
): Promise<CriterionView> {
  return apiClient.post<CriterionView>(`${DRAFTS}/${draftId}/publish`, {
    expectedVersion,
  });
}

export function discardDraft(
  draftId: string,
  expectedVersion: number,
): Promise<DraftView> {
  return apiClient.post<DraftView>(`${DRAFTS}/${draftId}/discard`, {
    expectedVersion,
  });
}
