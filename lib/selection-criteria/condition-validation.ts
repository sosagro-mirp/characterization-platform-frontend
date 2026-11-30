import type {
  Combination,
  ConditionInput,
  CriterionKind,
  CriterionWeight,
} from "./types";

// Spec 113 — validación del editor, espejo de la del backend
// (`selection-criteria.service.ts`). El backend sigue siendo quien decide (400).

const OPERATORS_BY_TYPE: Record<string, string[]> = {
  single_choice: ["in", "not_in"],
  likert: ["in", "not_in"],
  compliance: ["in", "not_in"],
  multiple_choice: ["includes_any", "includes_all", "excludes_all"],
  numeric: ["gt", "gte", "lt", "lte", "eq", "between"],
  numeric_with_unit: ["gt", "gte", "lt", "lte", "eq", "between"],
  yes_no: ["is_true", "is_false"],
};

export const OPTION_OPERATORS = [
  "in",
  "not_in",
  "includes_any",
  "includes_all",
  "excludes_all",
];
export const NUMERIC_OPERATORS = ["gt", "gte", "lt", "lte", "eq", "between"];

/** Operadores admitidos para un tipo de pregunta; `answered` vale para todos. */
export function operatorsForType(typeName: string): string[] {
  return [...(OPERATORS_BY_TYPE[typeName] ?? []), "answered"];
}

/** Spec 114 (D114-4) — una exclusión con un modo nuevo puede dar «No excluye» por un dato faltante. */
export function combinationWarning(
  kind: CriterionKind,
  combination: Combination,
): string | null {
  if (kind !== "exclusion") return null;
  if (combination !== "any_known" && combination !== "fallback") return null;
  return "En una exclusión, este modo ignora las condiciones sin dato: una finca con información faltante puede salir «No excluye».";
}

export interface QuestionMeta {
  questionId: string;
  typeName: string;
  optionIds: string[];
}

export function validateCondition(
  condition: ConditionInput,
  questions: QuestionMeta[],
): string[] {
  const errors: string[] = [];
  const qs = condition.questionIds.map((id) =>
    questions.find((q) => q.questionId === id),
  );
  if (qs.length === 0) return ["Elige al menos una pregunta."];
  if (qs.some((q) => !q)) return ["Alguna pregunta no está disponible."];
  const types = [...new Set(qs.map((q) => q!.typeName))];
  if (types.length > 1) {
    errors.push("Las preguntas equivalentes deben ser del mismo tipo.");
    return errors;
  }
  const type = types[0];
  if (!operatorsForType(type).includes(condition.operator)) {
    errors.push("El operador no aplica a este tipo de pregunta.");
    return errors;
  }
  const own = new Set(qs.flatMap((q) => q!.optionIds));
  if (OPTION_OPERATORS.includes(condition.operator)) {
    const opts = condition.optionIds ?? [];
    if (opts.length === 0) errors.push("Elige al menos una opción.");
    if (opts.some((o) => !own.has(o))) {
      errors.push("Alguna opción no pertenece a las preguntas elegidas.");
    }
  }
  if (NUMERIC_OPERATORS.includes(condition.operator)) {
    const v = condition.value;
    if (typeof v !== "number" || !Number.isFinite(v)) {
      errors.push("Falta el valor numérico.");
    }
    if (condition.operator === "between") {
      const to = condition.valueTo;
      if (typeof to !== "number" || !Number.isFinite(to)) {
        errors.push("«Entre» necesita el valor final.");
      } else if (typeof v === "number" && v > to) {
        errors.push("El valor inicial debe ser menor o igual al final.");
      }
    }
    if (type === "numeric_with_unit") {
      const units = condition.unitOptionIds ?? [];
      if (units.length === 0) {
        errors.push("Elige la unidad (no se convierten unidades).");
      } else if (units.some((u) => !own.has(u))) {
        errors.push("Alguna unidad no pertenece a las preguntas elegidas.");
      }
    }
  }
  return errors;
}

export function validateCriterion(c: {
  kind: CriterionKind;
  weight: CriterionWeight;
}): string[] {
  return c.kind === "exclusion" && c.weight === "desirable"
    ? ["Un criterio de exclusión siempre es obligatorio."]
    : [];
}
