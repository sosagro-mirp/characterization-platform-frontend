import type {
  CriterionKind,
  CriterionPhase,
  CriterionStatus,
  CriterionWeight,
  PhaseVerdict,
} from "./types";

// Spec 113 — rótulos y tonos por favorabilidad (D113-2). El color nunca es el
// único indicador: cada resultado lleva texto e icono (`lucide-react`).

export type Tone = "favorable" | "partial" | "unfavorable" | "unknown" | "na";

/** Nombre del icono de `lucide-react` (el componente lo resuelve). */
export type ToneIcon = "check" | "half" | "x" | "help" | "minus" | "ban";

export function resultLabel(
  kind: CriterionKind,
  status: CriterionStatus,
): { text: string; tone: Tone; icon: ToneIcon } {
  switch (status) {
    case "parcial":
      return { text: "Parcial", tone: "partial", icon: "half" };
    case "sin_informacion":
      return { text: "Sin información", tone: "unknown", icon: "help" };
    case "no_aplica":
      return { text: "No aplica", tone: "na", icon: "minus" };
    case "cumple":
      return kind === "exclusion"
        ? { text: "Excluye", tone: "unfavorable", icon: "ban" }
        : { text: "Cumple", tone: "favorable", icon: "check" };
    case "no_cumple":
      return kind === "exclusion"
        ? { text: "No excluye", tone: "favorable", icon: "check" }
        : { text: "No cumple", tone: "unfavorable", icon: "x" };
  }
}

/** Clases Tailwind por tono (tokens semánticos de DESIGN.md). */
export const TONE_CLASS: Record<Tone, string> = {
  favorable: "bg-[var(--success-bg)] text-[var(--success-fg)]",
  partial: "bg-[var(--warning-bg)] text-[var(--warning-fg)]",
  unfavorable: "bg-[var(--danger-bg)] text-[var(--danger-fg)]",
  unknown: "bg-[var(--surface-muted)] text-[var(--text-primary)] border border-[var(--border-strong)]",
  na: "bg-[var(--surface)] text-[var(--text-muted)] border border-dashed border-[var(--border)]",
};

export const PHASE_LABEL: Record<CriterionPhase, string> = {
  preselection: "Preselección",
  selection: "Selección",
};
export const KIND_LABEL: Record<CriterionKind, string> = {
  inclusion: "Inclusión",
  exclusion: "Exclusión",
};
export const WEIGHT_LABEL: Record<CriterionWeight, string> = {
  mandatory: "Obligatorio",
  desirable: "Deseable",
};
export const COMBINATION_LABEL = {
  all: "Todas las condiciones",
  any: "Alguna condición",
} as const;
export const QUANTIFIER_LABEL = {
  any: "Basta una unidad",
  all: "Todas las unidades",
} as const;

export const VERDICT_LABEL: Record<PhaseVerdict, string> = {
  excluida: "Excluida",
  no_cumple_obligatorios: "No cumple obligatorios",
  incompleta: "Incompleta",
  cumple_obligatorios: "Cumple obligatorios",
  sin_criterios: "Sin criterios",
};

export const VERDICT_TONE: Record<PhaseVerdict, Tone> = {
  excluida: "unfavorable",
  no_cumple_obligatorios: "unfavorable",
  incompleta: "partial",
  cumple_obligatorios: "favorable",
  sin_criterios: "na",
};

export const OPERATOR_LABEL: Record<string, string> = {
  in: "es alguna de",
  not_in: "no es ninguna de",
  includes_any: "incluye alguna de",
  includes_all: "incluye todas",
  excludes_all: "no incluye ninguna de",
  gt: "mayor que",
  gte: "mayor o igual que",
  lt: "menor que",
  lte: "menor o igual que",
  eq: "igual a",
  between: "entre (inclusivo)",
  is_true: "es Sí",
  is_false: "es No",
  answered: "fue respondida",
};

export const WARNING_LABEL: Record<string, string> = {
  pregunta_archivada: "Usa una pregunta archivada (se sigue evaluando).",
  instrumento_sin_alcance:
    "El instrumento no declara alcance: se evalúa a nivel de finca.",
  opcion_inexistente: "Alguna opción ya no existe y se ignora.",
  opcion_archivada:
    "Usa una opción archivada: se sigue evaluando; puedes quitarla en el editor.",
  unidad_distinta: "Respondida en otra unidad: sin información (no se convierte).",
  sin_unidad: "Respuesta sin unidad: sin información.",
  inferido: "Encuesta atribuida por inferencia (finca o cultivo).",
  finca_sin_departamento: "La finca no tiene departamento.",
  finca_sin_cultivos: "La finca no tiene cultivos registrados.",
  operador_desconocido: "Operador desconocido.",
};

export const OVERRIDE_STATUSES = [
  "cumple",
  "parcial",
  "no_cumple",
  "no_aplica",
] as const;

/** Nombre en español del tipo de pregunta (el backend devuelve el interno). */
const QUESTION_TYPE_LABEL: Record<string, string> = {
  single_choice: "opción única",
  multiple_choice: "opción múltiple",
  yes_no: "sí/no",
  numeric: "numérica",
  numeric_with_unit: "numérica con unidad",
  likert: "escala Likert",
  compliance: "cumplimiento",
  open_text: "texto abierto",
};

export const questionTypeLabel = (type: string) =>
  QUESTION_TYPE_LABEL[type] ?? type;
