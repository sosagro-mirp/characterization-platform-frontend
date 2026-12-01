// Spec 115 — campos de la ficha que un criterio puede evaluar: tipos del
// catálogo (`GET /selection-criteria/fields`), validación espejo del backend y
// rótulos comunes a la lista, el detalle por celda y el historial. Funciones
// puras; el backend sigue siendo quien decide (400).

import { OPERATOR_LABEL } from "./labels";

export interface FieldValue {
  id: string;
  name: string;
  /** Departamento de cada municipio; `null` en los demás catálogos. */
  group: string | null;
}

export interface FieldMeta {
  field: string;
  label: string;
  level: "farm" | "farmer";
  type: string;
  unit: string | null;
  operators: string[];
  isSensitive?: boolean;
  values: FieldValue[] | null;
}

export interface FieldCondition {
  source: "field";
  field: string;
  operator: string;
  catalogIds: string[];
  value: number | null;
  valueTo: number | null;
}

const NUMERIC = ["gt", "gte", "lt", "lte", "eq", "between"];

export function validateFieldCondition(
  c: FieldCondition,
  fields: FieldMeta[],
): string[] {
  const meta = fields.find((f) => f.field === c.field);
  if (!c.field) return ["Elige el campo de la ficha."];
  if (!meta) return ["El campo no está disponible."];
  if (!meta.operators.includes(c.operator)) {
    return ["El operador no aplica a este campo."];
  }
  if (meta.values) {
    if (c.catalogIds.length === 0) return ["Elige al menos un valor."];
    const own = new Set(meta.values.map((v) => v.id));
    if (c.catalogIds.some((id) => !own.has(id))) {
      return ["Algún valor no pertenece al campo."];
    }
    return [];
  }
  const errors: string[] = [];
  if (NUMERIC.includes(c.operator)) {
    const v = c.value;
    if (typeof v !== "number" || !Number.isFinite(v)) {
      errors.push("Falta el valor numérico.");
    }
    if (c.operator === "between") {
      const to = c.valueTo;
      if (typeof to !== "number" || !Number.isFinite(to)) {
        errors.push("«Entre» necesita el valor final.");
      } else if (typeof v === "number" && v > to) {
        errors.push("El valor inicial debe ser menor o igual al final.");
      }
    }
  }
  return errors;
}

const UNIT_BY_FIELD: Record<string, string> = {
  "farm.area": "ha",
  "farm.altitude": "m s. n. m.",
  "farmer.age": "años",
};

/** Unidad de un campo numérico de la ficha (para rotular sin cargar el catálogo). */
export const recordUnit = (field: string | null | undefined): string | null =>
  (field && UNIT_BY_FIELD[field]) || null;

/** Título de una condición: la pregunta o «Ficha: campo». */
export function conditionTitle(c: {
  source?: string;
  fieldLabel?: string | null;
  questions: { text: string }[];
}): string {
  if (c.source === "field") return `Ficha: ${c.fieldLabel ?? "campo"}`;
  return c.questions[0]?.text ?? "Condición";
}

/** Operandos legibles de una condición, de cualquiera de las dos fuentes. */
export function conditionOperands(c: {
  source?: string;
  operator: string;
  value: number | null;
  valueTo: number | null;
  unit?: string | null;
  options: { text: string }[];
  catalogValues?: { name: string }[];
}): string {
  const unique = (xs: string[]) => [...new Set(xs)].join(", ");
  if (c.source === "field" && c.catalogValues?.length) {
    return unique(c.catalogValues.map((v) => v.name));
  }
  if (c.options.length) return unique(c.options.map((o) => o.text));
  const unit = c.unit ? ` ${c.unit}` : "";
  if (c.operator === "between") return `${c.value} y ${c.valueTo}${unit}`;
  if (c.value !== null && c.value !== undefined) return `${c.value}${unit}`;
  return "";
}

/** Condición completa en una línea: «Ficha: Municipio — es alguna de Andes». */
export function conditionLine(
  c: Parameters<typeof conditionOperands>[0] & Parameters<typeof conditionTitle>[0],
): string {
  const op = OPERATOR_LABEL[c.operator] ?? c.operator;
  const operands = conditionOperands(c);
  return `${conditionTitle(c)} — ${op}${operands ? ` ${operands}` : ""}`;
}

const fold = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("es");

/**
 * Valores de catálogo agrupados por departamento (los municipios) y ordenados
 * por nombre; `query` busca sin tildes ni mayúsculas, también por departamento.
 */
export function groupValues(
  values: FieldValue[],
  query: string,
): { group: string | null; values: { id: string; name: string }[] }[] {
  const q = fold(query.trim());
  const groups = new Map<string | null, { id: string; name: string }[]>();
  for (const v of values) {
    if (q && !fold(v.name).includes(q) && !fold(v.group ?? "").includes(q)) {
      continue;
    }
    const list = groups.get(v.group) ?? [];
    list.push({ id: v.id, name: v.name });
    groups.set(v.group, list);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a ?? "").localeCompare(b ?? "", "es"))
    .map(([group, list]) => ({
      group,
      values: list.sort((a, b) => a.name.localeCompare(b.name, "es")),
    }));
}
