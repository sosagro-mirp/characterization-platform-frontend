import {
  NUMERIC_OPERATORS,
  OPTION_OPERATORS,
} from "@/lib/selection-criteria/condition-validation";
import type {
  ConditionInput,
  CriterionInput,
  CriterionLike,
  Quantifier,
} from "@/lib/selection-criteria/types";

// Spec 113 — estado del editor de criterios y su conversión al contrato.

export interface EditorQuestion {
  questionId: string;
  text: string;
  typeName: string;
  instrumentLabel: string;
  instrumentId: string;
  archived: boolean;
  isSensitive: boolean;
  options: { optionId: string; text: string; isOther: boolean }[];
}

export interface EditorCondition {
  key: string;
  /** Spec 115: una condición lee respuestas o un campo de la ficha. */
  source: "question" | "field";
  /** Campo de la ficha (`farm.town`…); vacío con `source = 'question'`. */
  field: string;
  catalogIds: string[];
  /** Valores de catálogo del criterio que ya no existen y no se cargaron (se avisa). */
  droppedCount?: number;
  questions: EditorQuestion[];
  operator: string;
  optionIds: string[];
  unitOptionIds: string[];
  value: string;
  valueTo: string;
  quantifier: Quantifier;
}

export interface EditorState {
  name: string;
  description: string;
  phase: CriterionInput["phase"];
  kind: CriterionInput["kind"];
  weight: CriterionInput["weight"];
  combination: CriterionInput["combination"];
  departmentIds: string[];
  cropIds: string[];
  conditions: EditorCondition[];
}

let seq = 0;
export const newKey = () => `c${Date.now()}-${seq++}`;

export const emptyCondition = (): EditorCondition => ({
  key: newKey(),
  source: "question",
  field: "",
  catalogIds: [],
  questions: [],
  operator: "",
  optionIds: [],
  unitOptionIds: [],
  value: "",
  valueTo: "",
  quantifier: "any",
});

export const emptyState = (): EditorState => ({
  name: "",
  description: "",
  phase: "preselection",
  kind: "inclusion",
  weight: "mandatory",
  combination: "all",
  departmentIds: [],
  cropIds: [],
  conditions: [emptyCondition()],
});

// Algunos nombres ya empiezan por el código («S4.1: Poscosecha…»): no se repite.
export const instrumentLabel = (code: string | null, name: string) =>
  !code || name.startsWith(`${code}:`) || name.startsWith(`${code} `)
    ? name
    : `${code} — ${name}`;

/** Cambia la fuente de una condición: limpia los operandos y conserva la clave. */
export const switchSource = (
  c: EditorCondition,
  source: EditorCondition["source"],
): EditorCondition => ({
  ...emptyCondition(),
  key: c.key,
  source,
});

export function fromView(c: CriterionLike): EditorState {
  return {
    name: c.name,
    description: c.description ?? "",
    phase: c.phase,
    kind: c.kind,
    weight: c.weight,
    combination: c.combination,
    departmentIds: c.departmentIds,
    cropIds: c.cropIds,
    conditions: c.conditions.map((k) => ({
      key: newKey(),
      source: k.source ?? "question",
      field: k.field ?? "",
      // Un valor que dejó de existir no se carga (el backend también lo descarta).
      catalogIds: (k.catalogIds ?? []).filter((id) =>
        (k.catalogValues ?? []).some((v) => v.id === id),
      ),
      droppedCount: (k.catalogIds ?? []).filter(
        (id) => !(k.catalogValues ?? []).some((v) => v.id === id),
      ).length,
      questions: k.questions.map((q) => ({
        questionId: q.questionId,
        text: q.text,
        typeName: q.typeName,
        instrumentLabel: instrumentLabel(q.instrumentCode, q.instrumentName),
        instrumentId: q.instrumentId,
        archived: q.archived,
        isSensitive: q.isSensitive,
        // Las opciones archivadas que el criterio ya usa se muestran marcadas,
        // para que se puedan quitar (las vigentes vienen en `questionOptions`).
        options: [
          ...(q.questionOptions ?? []),
          ...[...k.options, ...k.unitOptions]
            .filter(
              (o) =>
                o.questionId === q.questionId &&
                !(q.questionOptions ?? []).some((v) => v.optionId === o.optionId),
            )
            .map((o) => ({
              optionId: o.optionId,
              text: `${o.text} (archivada)`,
              isOther: false,
            })),
        ],
      })),
      operator: k.operator,
      optionIds: k.optionIds,
      unitOptionIds: k.unitOptionIds,
      value: k.value === null ? "" : String(k.value),
      valueTo: k.valueTo === null ? "" : String(k.valueTo),
      quantifier: k.quantifier,
    })),
  };
}

const num = (s: string): number | null => {
  if (s.trim() === "") return null;
  const n = Number(s.replace(",", "."));
  return Number.isFinite(n) ? n : null;
};

export function toConditionInput(c: EditorCondition): ConditionInput {
  if (c.source === "field") {
    return {
      source: "field",
      field: c.field,
      catalogIds: c.catalogIds,
      questionIds: [],
      operator: c.operator,
      value: num(c.value),
      valueTo: num(c.valueTo),
      quantifier: c.quantifier,
    };
  }
  const numeric = NUMERIC_OPERATORS.includes(c.operator);
  const withUnit = numeric && c.questions[0]?.typeName === "numeric_with_unit";
  return {
    questionIds: c.questions.map((q) => q.questionId),
    operator: c.operator,
    optionIds: OPTION_OPERATORS.includes(c.operator) ? c.optionIds : [],
    unitOptionIds: withUnit ? c.unitOptionIds : [],
    value: num(c.value),
    valueTo: num(c.valueTo),
    quantifier: c.quantifier,
  };
}

export function toInput(s: EditorState): CriterionInput {
  return {
    name: s.name.trim(),
    description: s.description.trim() || null,
    phase: s.phase,
    kind: s.kind,
    weight: s.weight,
    combination: s.combination,
    departmentIds: s.departmentIds,
    cropIds: s.cropIds,
    conditions: s.conditions.map((c) => {
      const input = toConditionInput(c);
      // Solo se envía lo que el operador usa (el backend rechaza lo demás).
      return {
        ...input,
        value: input.value ?? undefined,
        valueTo: c.operator === "between" ? (input.valueTo ?? undefined) : undefined,
      };
    }),
  };
}

/** Opciones agrupadas por texto: elegir «Sí» marca el «Sí» de cada pregunta equivalente. */
export function optionGroups(questions: EditorQuestion[]) {
  const groups = new Map<string, { text: string; optionIds: string[] }>();
  for (const q of questions) {
    for (const o of q.options) {
      const key = o.text.trim().toLocaleLowerCase("es");
      const g = groups.get(key) ?? { text: o.text, optionIds: [] };
      g.optionIds.push(o.optionId);
      groups.set(key, g);
    }
  }
  return [...groups.values()];
}
