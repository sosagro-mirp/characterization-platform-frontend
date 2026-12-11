export interface UserAuditSummary {
  userId: string;
  name: string;
  lastName: string;
}

export interface ActorTypeSummary {
  actorTypeId: string;
  name: string;
  description: string | null;
}

export interface TypeOfQuestionSummary {
  typeId: string;
  name: string;
}

// ── Option ──────────────────────────────────────────────────────────────────

export interface OptionDetail {
  optionId: string;
  text: string;
  value: number | null;
  isOther: boolean;
  /** Spec 97 — UUID de la fila del catálogo (cultivo, municipio…) a la que apunta la opción. */
  metadataId?: string | null;
  /** Spec 84 — solo viene poblado desde `getInstrumentForEditor` (editor-structure). */
  archivedAt?: string | null;
  /** Spec 84 — cuántas respuestas usan esta opción; solo desde editor-structure. */
  responseCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateOptionRequest {
  text: string;
  value?: number;
  isOther?: boolean;
  metadataId?: string | null;
}

export interface UpdateOptionRequest {
  text?: string;
  value?: number | null;
  isOther?: boolean;
  metadataId?: string | null;
}

// ── Question ─────────────────────────────────────────────────────────────────

export interface QuestionDetail {
  questionId: string;
  text: string;
  isRequired: boolean;
  isSelectionCriteria: boolean;
  /** Spec 113 — dato sensible: el MCP solo da conteos de sus criterios. */
  isSensitive?: boolean;
  isKeyQuestion: boolean;
  order: number;
  type: TypeOfQuestionSummary;
  options: OptionDetail[];
  conditionQuestionId: string | null;
  conditionValue: string | null;
  /** Spec 97 — destino del dato, siempre en su clave canónica. */
  systemField?: string | null;
  systemFieldLabel?: string | null;
  isInvertedScale?: boolean;
  isDigitalDemandItem?: boolean;
  /** Spec 97 — avisos del guardado (p. ej. el destino ya existe en otro instrumento). */
  warnings?: { code: string; message: string }[];
  /** Spec 84 — solo viene poblado desde `getInstrumentForEditor` (editor-structure). */
  archivedAt?: string | null;
  /** Spec 84 — cuántas respuestas tiene esta pregunta; solo desde editor-structure. */
  responseCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateQuestionRequest {
  text: string;
  typeId: string;
  isRequired: boolean;
  isSelectionCriteria?: boolean;
  isKeyQuestion?: boolean;
  order: number;
  conditionQuestionId?: string;
  conditionValue?: string;
  systemField?: string;
}

export interface UpdateQuestionRequest {
  text?: string;
  typeId?: string;
  isRequired?: boolean;
  isSelectionCriteria?: boolean;
  isSensitive?: boolean;
  isKeyQuestion?: boolean;
  order?: number;
  conditionQuestionId?: string | null;
  conditionValue?: string | null;
  /** Spec 97 — clave del catálogo de destinos; `null` quita el destino. */
  systemField?: string | null;
  /** Spec 84 — mueve la pregunta a otra sección del mismo instrumento. */
  targetSectionId?: string;
}

export interface CopyQuestionResponse {
  question: QuestionDetail;
  /** true si la pregunta de origen tenía condición de visibilidad; no viaja a la copia. */
  droppedCondition: boolean;
}

// ── Section ──────────────────────────────────────────────────────────────────

export interface SectionDetail {
  sectionId: string;
  name: string;
  order: number;
  questions: QuestionDetail[];
  createdAt: string;
  updatedAt: string;
}

export interface SectionSummary {
  sectionId: string;
  name: string;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSectionRequest {
  name: string;
  order: number;
}

export interface UpdateSectionRequest {
  name?: string;
  order?: number;
}

// ── Instrument ───────────────────────────────────────────────────────────────

export interface InstrumentListItem {
  instrumentId: string;
  name: string;
  version: number;
  publishDate: string;
  isActive: boolean;
  /** Spec 79 — el instrumento se puede compartir por /encuesta/{instrumentId}. */
  isPublic: boolean;
  /** Spec 98 — a quién se aplica; null = sin declarar. */
  scopeLevel?: "farmer" | "farm" | "farm_crop" | null;
  cropIds?: string[];
  coverageGroup?: string | null;
  actorTypes: ActorTypeSummary[];
  createdBy?: UserAuditSummary | null;
  updatedBy?: UserAuditSummary | null;
  createdAt: string;
  updatedAt: string;
}

export interface InstrumentDetail extends InstrumentListItem {
  sections: SectionSummary[];
}

export interface CreateInstrumentRequest {
  name: string;
  version: number;
  publishDate: string;
  isActive: boolean;
  actorTypeIds?: string[];
}

export interface UpdateInstrumentRequest {
  name?: string;
  version?: number;
  publishDate?: string;
  isActive?: boolean;
  /** Spec 79 — se rechaza con 422 si el instrumento tiene preguntas multimedia. */
  isPublic?: boolean;
  actorTypeIds?: string[];
  /** Spec 98 */
  scopeLevel?: "farmer" | "farm" | "farm_crop" | null;
  cropIds?: string[];
  coverageGroup?: string | null;
}

export interface DuplicateInstrumentRequest {
  name: string;
  version: number;
  publishDate?: string;
}

// ── Role / User ──────────────────────────────────────────────────────────────

export type RoleName = "admin" | "researcher" | "pollster";

export interface RoleSummary {
  roleId: string;
  name: RoleName;
}

export interface UserListItem {
  userId: string;
  name: string;
  lastName: string;
  email: string;
  role: RoleSummary | null;
  mustChangePassword: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

export type UserDetail = UserListItem;

export interface CreateUserRequest {
  name: string;
  lastName: string;
  email: string;
  password: string;
  roleId: string;
}

export interface UpdateUserRequest {
  name?: string;
  lastName?: string;
  email?: string;
  password?: string;
  roleId?: string;
}

// ── Farmer / Farm (admin edit) ───────────────────────────────────────────────

export interface FarmSummaryForFarmer {
  farmId: string;
  name: string;
  vereda: string | null;
  altitude: number | null;
  crops: { cropId: string; name: string }[];
}

/** Spec 94 — catálogo de roles del productor en una finca (D-H3-3). */
export type FarmRole = "owner" | "producer" | "manager" | "worker" | "family" | "other";

/** Spec 94 — cultivo de finca (`FarmCrop`) con id propio. */
export interface FarmCropSummary {
  farmCropId: string;
  cropId: string;
  name: string;
}

/** Spec 94 — elemento de `farms[]` en `GET /farmers/:id`. */
export interface FarmerFarm {
  farmId: string;
  name: string;
  vereda: string | null;
  town: { townId: string; name: string } | null;
  role: FarmRole;
  isPrimary: boolean;
  crops: FarmCropSummary[];
}

/** Spec 94 — productor vinculado a una finca (`farmers[]` en `GET /farms/:id`). */
export interface FarmLinkedFarmer {
  farmerId: string;
  name: string;
  role: FarmRole;
  isPrimary: boolean;
}

/** Spec 94 — `GET /farms/:id`: la finca con sus productores y cultivos de finca. */
export interface FarmDetail extends FarmSummaryForFarmer {
  farmers: FarmLinkedFarmer[];
  farmCrops?: FarmCropSummary[];
}

export interface FarmerDetail {
  id: string;
  name: string;
  documentId: string | null;
  phone: string | null;
  email: string | null;
  /** La finca principal (alias deprecado hasta H8; ver `farms`). */
  farm: FarmSummaryForFarmer | null;
  /** Spec 94 — todas las fincas del productor, con rol y marca de principal. */
  farms?: FarmerFarm[];
  createdAt: string;
  /**
   * Spec 78, Fase 13 (cambio de alcance 2026-08-28) — true si el agricultor
   * no tiene consentimiento vigente de la versión publicada. Solo
   * `GET /api/farmers` lo trae; `GET /api/farmers/:id` no lo incluye —
   * el detalle exacto se consulta aparte con `getFarmerConsentStatus`.
   */
  hasPendingConsent?: boolean;
}

export interface UpdateFarmerRequest {
  name?: string;
  documentId?: string;
  phone?: string;
  email?: string;
}

export interface UpdateFarmRequest {
  name?: string;
  vereda?: string;
  altitude?: number;
  cropIds?: string[];
}

// Spec 73 — borrado en cascada de un agricultor.
export interface FarmerDeletionCounts {
  farms: number;
  campaignSessions: number;
  surveys: number;
  responses: number;
  documentCollisions: number;
  relations: number;
  /** Constancias de consentimiento informado (spec 78). */
  consentRecords: number;
}

export interface FarmerDeletionFarmInfo {
  farmId: string;
  name: string;
  shared: boolean;
  willBeDeleted: boolean;
  /** Spec 99: la finca tiene decisiones de selección y no se puede borrar. */
  blockedBy?: "selection";
}

export interface FarmerDeletionPreview {
  farmerId: string;
  name: string;
  documentId: string | null;
  counts: FarmerDeletionCounts;
  farm: FarmerDeletionFarmInfo | null;
  /** Spec 94 — todas las fincas del productor (la principal también viene en `farm`). */
  farms?: FarmerDeletionFarmInfo[];
  preserved: { changeRequests: number };
}

// ── Change Requests ───────────────────────────────────────────────────────────

export type ChangeRequestSource = "mobile" | "web";
export type ChangeRequestStatus = "open" | "resolved";
export type ChangeRequestCategory = "bug_ui" | "data_error" | "suggestion" | "other";

export interface ChangeRequestUserSummary {
  userId: string;
  name: string;
  lastName: string;
}

export interface ChangeRequestFarmerSummary {
  id: string;
  name: string;
}

export interface ChangeRequestListItem {
  changeRequestId: string;
  description: string;
  source: ChangeRequestSource;
  category: ChangeRequestCategory | null;
  status: ChangeRequestStatus;
  createdBy: ChangeRequestUserSummary;
  farmer: ChangeRequestFarmerSummary | null;
  resolvedBy: ChangeRequestUserSummary | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface CreateChangeRequestWebPayload {
  description: string;
  category: ChangeRequestCategory;
}

// ── Survey history (farmer profile) ─────────────────────────────────────────

export interface InstrumentSummaryForSurvey {
  instrumentId: string;
  name: string;
}

export interface SurveyListItem {
  surveyId: string;
  sincronized: boolean;
  createdAt: string;
  updatedAt: string;
  instruments: InstrumentSummaryForSurvey[];
  /** Spec 94 — finca y cultivo a los que quedó anclada la encuesta. */
  farm?: { farmId: string; name: string } | null;
  crop?: { cropId: string; name: string } | null;
  /** Spec 104 — campaña de origen (histórico); null si no vino de una campaña. */
  campaignName?: string | null;
}

export interface SurveyResponseItem {
  responseId: string;
  questionId: string;
  questionText: string;
  questionType: string;
  /** Spec 92: lo trae el backend para todos los roles; el diálogo de corrección lo usa. */
  sectionId?: string;
  sectionTitle: string;
  textValue: string | null;
  numericValue: number | null;
  booleanValue: boolean | null;
  optionText: string | null;
  // Spec 86 — la respuesta es a la opción "Otros"; su texto viene en textValue.
  isOther: boolean;
  attachmentId: string | null;
  attachmentStatus: "pending" | "uploaded" | "failed" | null;
  mimeType: string | null;
  originalFilename: string | null;
  /** Spec 118 — la respuesta fue corregida tras sincronizar. */
  corrected?: boolean;
  /** Spec 118 — el servidor dice si la pregunta admite corrección (identidad, archivada, multimedia → `false`). */
  correctable?: boolean;
}

export interface SurveyResponsesResult {
  surveyId: string;
  instrumentName: string | null;
  syncedAt: string;
  /** Spec 118 — número de correcciones; se devuelve como `expectedRevision`. */
  correctionRevision?: number;
  responses: SurveyResponseItem[];
}

// ── Spec 118 — corrección de respuestas ya sincronizadas ────────────────────

export interface CorrectionValueView {
  optionIds: string[] | null;
  optionTexts: string[] | null;
  textValue: string | null;
  numericValue: number | null;
  booleanValue: boolean | null;
}

export interface CorrectionEvent {
  correctionId: string;
  revision: number;
  questionId: string;
  questionText: string;
  questionType: string;
  systemField: string | null;
  isSensitive: boolean;
  before: CorrectionValueView | null;
  after: CorrectionValueView | null;
  reason: string;
  changeRequestId: string | null;
  userName?: string;
  createdAt: string;
  valuesRedacted?: boolean;
}

export interface CorrectionsResult {
  surveyId: string;
  correctionRevision: number;
  items: CorrectionEvent[];
}

export interface CorrectionResult {
  correctionRevision: number;
  correction: CorrectionEvent;
  discrepanciesCreated: number;
}

// ── Bandeja de revisión de envíos públicos (spec 79) ────────────────────────

export type PublicSubmissionReviewStatus = "pending" | "processed" | "discarded";

export interface PublicSubmissionListItem {
  surveyId: string;
  instrumentId: string;
  instrumentName: string;
  createdAt: string;
  responseCount: number;
  reviewStatus: PublicSubmissionReviewStatus;
  /** Spec 93: opcionales, el backend los entrega cuando puede extraerlos. */
  farmerName?: string | null;
  farmerDocumentId?: string | null;
  warnings?: { code: string; message?: string }[];
}

/** Cuerpo del 409 de POST /api/surveys/:id/process-public — colisión de documentId (spec 68). */
export interface DocumentCollisionInfo {
  message: string;
  documentId: string;
  submittedName: string;
  existingFarmer: { farmerId: string; name: string };
}

// ─── Spec 101 — cobertura por productor (contrato del spec 100) ─────────────

export type FarmerCoverageStatus = "aplicado" | "parcial" | "falta" | "no_aplica";
export type FarmerScopeLevel = "farmer" | "farm" | "farm_crop";
export type FarmerCoverageWarning =
  | "sin_finca"
  | "sin_cultivo"
  | "encuestas_sin_ubicar";

export interface FarmerCoverageSummary {
  applicable: number;
  applied: number;
  partial: number;
  pending: number;
  notApplicable: number;
  instrumentsWithoutScope: number;
}

/** Fila de `GET /api/coverage/farmers`. */
export interface FarmerCoverageRow {
  farmerId: string;
  name: string;
  documentId: string | null;
  primaryFarm: {
    farmId: string;
    name: string;
    town: { townId: string; name: string } | null;
    department: { departmentId: string; name: string } | null;
  } | null;
  farmsCount: number;
  cropIds: string[];
  hasPendingConsent: boolean;
  openDiscrepancies: number;
  summary: FarmerCoverageSummary;
  statusByInstrument: Record<string, FarmerCoverageStatus>;
  warnings: FarmerCoverageWarning[];
}

export interface FarmerCoverageColumn {
  instrumentId: string;
  name: string;
  code: string | null;
  scopeLevel: FarmerScopeLevel;
  cropIds: string[];
  coverageGroup: string | null;
  memberIds: string[];
}

export interface FarmerCoverageList {
  instruments: FarmerCoverageColumn[];
  rows: FarmerCoverageRow[];
  summary: { farmers: number; withoutFarm: number; fullyCovered: number };
}

export interface FarmerCoverageUnit {
  unitType: FarmerScopeLevel;
  farmId?: string;
  farmCropId?: string;
  label: string;
  status: FarmerCoverageStatus;
  surveyId: string | null;
  surveyCount: number;
  inferredFarm?: boolean;
  inferredCrop?: boolean;
  outOfScope?: boolean;
  coveredByOtherFarmer?: boolean;
}

export interface FarmerCoverageInstrument extends FarmerCoverageColumn {
  status: FarmerCoverageStatus;
  surveyCount: number;
  latestSurvey: {
    surveyId: string;
    instrumentId: string;
    createdAt: string;
    origin: "field" | "public";
    farmId: string | null;
    farmCropId: string | null;
    farmerId: string | null;
  } | null;
  units: FarmerCoverageUnit[];
}

/** Respuesta de `GET /api/farmers/:farmerId/coverage`. */
export interface FarmerCoverageDetail {
  farmerId: string;
  name: string;
  computedAt: string;
  summary: FarmerCoverageSummary;
  farms: {
    farmId: string;
    name: string;
    role: string | null;
    isPrimary: boolean;
    town: { townId: string; name: string } | null;
    crops: { farmCropId: string; cropId: string; name: string }[];
  }[];
  instruments: FarmerCoverageInstrument[];
  warnings: FarmerCoverageWarning[];
  unlocatedSurveys: {
    surveyId: string;
    reason: "productor_varias_fincas" | "cultivo_ambiguo";
  }[];
  unsyncedWithResponses: number;
}

// ─── Spec 109 — constructor de dashboard (API del spec 108) ─────────────────

export interface BuilderCategory {
  categoryId: string;
  code: string;
  name: string;
  description: string | null;
  position: number;
  isActive: boolean;
  isReserved: boolean;
}

export type BuilderChartStatus = "draft" | "published";
export type BuilderChartHealth = "ok" | "needs_review";

export interface BuilderChartSource {
  questionId: string;
  instrumentCodeSnapshot: string | null;
  questionTextSnapshot: string;
}

export interface BuilderChartSeries {
  seriesKey: string;
  label: string;
  sources: BuilderChartSource[];
}

export interface BuilderChart {
  chartId: string;
  categoryId: string;
  title: string;
  subtitle: string | null;
  sourceKind: "questions" | "entity_metric";
  metricKey: string | null;
  questionType: string | null;
  chartKind: string;
  combineMode: "merge" | "compare";
  audience: "public" | "private";
  status: BuilderChartStatus;
  layout: "normal" | "wide";
  position: number;
  settings: Record<string, unknown>;
  archivedAt: string | null;
  health: BuilderChartHealth;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  series: BuilderChartSeries[];
}

/** Pregunta del catálogo del constructor (`GET /dashboard/builder/questions`). */
export interface BuilderCatalogQuestion {
  questionId: string;
  text: string;
  questionType: string;
  sectionName: string | null;
  instrumentId: string | null;
  instrumentCode: string | null;
  instrumentName: string | null;
  archivedAt: string | null;
  selectable: boolean;
  blockedReason: string | null;
  /** Spec 109 (Fase 6): dato sensible; solo se puede usar en gráficos de audiencia privada. */
  privateOnlyReason?: string | null;
  compatibleCharts: string[];
  options: string[];
}

export interface BuilderEntityMetric {
  metricKey: string;
  label: string;
  entity: string;
  charts: string[];
  filters: string[];
  /** Spec 109 (Fase 6): solo se puede usar en gráficos de audiencia privada. */
  privateOnlyReason?: string | null;
}

export interface BuilderPreviewSeries {
  seriesKey: string;
  label: string;
  answeredCount: number;
  suppressed: boolean;
  aggregation: unknown;
}

export interface BuilderPreviewResult {
  health: BuilderChartHealth;
  metricKey?: string;
  ignoredFilters?: string[];
  series: BuilderPreviewSeries[];
  excludedSources: { questionId: string; reason: string }[];
  normalization?: { targetUnit: string; excludedCount: number };
}

export type BuilderChartEventType =
  | "created"
  | "updated"
  | "published"
  | "unpublished"
  | "archived"
  | "restored";

export interface BuilderChartEvent {
  eventId: string;
  chartId: string;
  eventType: BuilderChartEventType;
  userId: string | null;
  /** Nombre de quien hizo el cambio; null si fue la API o el usuario ya no existe. */
  userName?: string | null;
  createdAt: string;
  summary: Record<string, unknown>;
}

/** Cuerpo de crear/editar/previsualizar un gráfico. */
export interface BuilderChartPayload {
  categoryId: string;
  title: string;
  subtitle?: string;
  sourceKind: "questions" | "entity_metric";
  metricKey?: string;
  chartKind: string;
  combineMode?: "merge" | "compare";
  audience: "public" | "private";
  layout?: "normal" | "wide";
  settings?: Record<string, unknown>;
  series?: { seriesKey?: string; label: string; questionIds: string[] }[];
}
