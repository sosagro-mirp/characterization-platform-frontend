// Spec 113 — contrato de `/api/selection-criteria`.

export type CriterionStatus =
  | "cumple"
  | "parcial"
  | "no_cumple"
  | "sin_informacion"
  | "no_aplica";
export type ConditionResult = Exclude<CriterionStatus, "parcial">;
export type CriterionPhase = "preselection" | "selection";
export type CriterionKind = "inclusion" | "exclusion";
export type CriterionWeight = "mandatory" | "desirable";
export type Combination = "all" | "any" | "any_known" | "fallback";
export type Quantifier = "any" | "all";
export type PhaseVerdict =
  | "excluida"
  | "no_cumple_obligatorios"
  | "incompleta"
  | "cumple_obligatorios"
  | "sin_criterios";
export type OverrideStatus = Exclude<CriterionStatus, "sin_informacion">;

export interface QuestionRef {
  questionId: string;
  text: string;
  typeName: string;
  sectionName: string | null;
  instrumentId: string;
  instrumentName: string;
  instrumentCode: string | null;
  scopeLevel: "farmer" | "farm" | "farm_crop" | null;
  instrumentCropIds: string[];
  coverageGroup: string | null;
  archived: boolean;
  isSensitive: boolean;
  isSelectionCriteria: boolean;
  sectionId: string;
  questionOptions: { optionId: string; text: string; isOther: boolean }[];
}

export interface OptionRef {
  optionId: string;
  text: string;
  questionId: string;
}

export interface ConditionView {
  conditionId: string;
  /** Spec 115: `question` (respuestas) o `field` (ficha). Ausente = `question`. */
  source?: "question" | "field";
  field?: string | null;
  fieldLabel?: string | null;
  catalogIds?: string[];
  catalogValues?: { id: string; name: string }[];
  operator: string;
  optionIds: string[];
  unitOptionIds: string[];
  value: number | null;
  valueTo: number | null;
  quantifier: Quantifier;
  sortOrder: number;
  questionType: string;
  questions: QuestionRef[];
  options: OptionRef[];
  unitOptions: OptionRef[];
  warnings: string[];
}

export interface CriterionView {
  criterionId: string;
  name: string;
  description: string | null;
  phase: CriterionPhase;
  kind: CriterionKind;
  weight: CriterionWeight;
  combination: Combination;
  sortOrder: number;
  /** Control de edición; sube también al archivar o restaurar. */
  version: number;
  /** Versión de la definición: contra ella se marca un ajuste desactualizado. */
  definitionVersion: number;
  archived: boolean;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  departmentIds: string[];
  departments: { departmentId: string; name: string }[];
  cropIds: string[];
  crops: { cropId: string; name: string }[];
  isSensitive: boolean;
  warnings: string[];
  conditions: ConditionView[];
}

export interface ConditionInput {
  source?: "question" | "field";
  field?: string;
  catalogIds?: string[];
  questionIds: string[];
  operator: string;
  optionIds?: string[];
  unitOptionIds?: string[];
  value?: number | null;
  valueTo?: number | null;
  quantifier: Quantifier;
}

export interface CriterionInput {
  name: string;
  description?: string | null;
  phase: CriterionPhase;
  kind: CriterionKind;
  weight: CriterionWeight;
  combination: Combination;
  departmentIds: string[];
  cropIds: string[];
  conditions: ConditionInput[];
}

/** Lo que el editor y la comparación necesitan de un criterio, vigente o propuesto. */
export type CriterionLike = Pick<
  CriterionView,
  | "name"
  | "description"
  | "phase"
  | "kind"
  | "weight"
  | "combination"
  | "departmentIds"
  | "departments"
  | "cropIds"
  | "crops"
  | "conditions"
>;

// Spec 116 — borradores de criterios.
export type DraftStatus = "open" | "published" | "discarded";
export type DraftOrigin = "user" | "api_key";

export interface DraftView {
  draftId: string;
  criterionId: string | null;
  criterionName: string | null;
  baseVersion: number | null;
  definition: CriterionInput;
  note: string | null;
  status: DraftStatus;
  origin: DraftOrigin;
  version: number;
  authorName: string;
  createdAt: string;
  updatedAt: string;
  closedByName: string | null;
  closedAt: string | null;
  stale: boolean;
  problem: string | null;
  isSensitive: boolean;
  resolved: {
    departments: { departmentId: string; name: string }[];
    crops: { cropId: string; name: string }[];
    conditions: ConditionView[];
  };
}

export interface RevisionView {
  version: number;
  definition: unknown;
  userName: string;
  createdAt: string;
}

export interface UnitDetail {
  unitType: "farmer" | "farm" | "farm_crop";
  unitId: string;
  label: string;
  surveyId: string | null;
  surveyDate: string | null;
  value: string | null;
  /** Spec 115: `record` = valor de la ficha (sin encuesta). */
  source?: "record";
  result: Exclude<ConditionResult, "no_aplica">;
  inferred?: boolean;
  /** Spec 114: se usó otra encuesta de la misma visita. */
  sameVisit?: boolean;
}

export interface ConditionDetail {
  conditionId: string;
  result: ConditionResult;
  warnings: string[];
  surveyIds: string[];
  units: UnitDetail[];
}

export interface OverrideView {
  status: OverrideStatus;
  reason: string;
  version: number;
  autoStatusAtOverride: CriterionStatus;
  criterionVersion: number;
  stale: boolean;
  updatedBy: string;
  updatedAt: string;
}

export interface MatrixCell {
  auto: CriterionStatus;
  override: OverrideView | null;
  effective: CriterionStatus;
  incomplete: boolean;
  warnings: string[];
  conditions: ConditionDetail[];
}

export interface PhaseSummary {
  verdict: PhaseVerdict;
  mandatoryMet: number;
  mandatoryTotal: number;
  desirableScore: number;
  desirableMax: number;
  excludedBy: string[];
  failedCriteria: string[];
  pendingCriteria: string[];
}

export interface CriteriaRow {
  farmId: string;
  results: Record<string, MatrixCell>;
  summary: { preselection: PhaseSummary; selection: PhaseSummary };
}

export interface CriteriaMatrix {
  criteria: CriterionView[];
  rows: CriteriaRow[];
  computedAt: string;
}

export interface OverrideEvent {
  criterionId: string;
  criterionName: string;
  fromStatus: OverrideStatus | null;
  toStatus: OverrideStatus | null;
  reason: string;
  autoStatus: CriterionStatus;
  criterionVersion: number;
  userName: string;
  createdAt: string;
}

/** Resumen guardado en cada decisión del 99 (`criteria_snapshot`). */
export interface CriteriaSnapshot {
  computedAt: string;
  criteria: {
    criterionId: string;
    name: string;
    version: number;
    phase: CriterionPhase;
    kind: CriterionKind;
    weight: CriterionWeight;
    auto: CriterionStatus;
    override: { status: OverrideStatus; stale: boolean } | null;
    effective: CriterionStatus;
  }[];
  summary: { preselection: PhaseSummary; selection: PhaseSummary };
}

export interface CriteriaFilters {
  criterion?: { criterionId: string; statuses: CriterionStatus[] } | null;
  preselection?: PhaseVerdict[];
  selection?: PhaseVerdict[];
  withOverrides?: boolean;
  incompleteOnly?: boolean;
}
