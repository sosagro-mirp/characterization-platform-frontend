import {
  COMBINATION_LABEL,
  KIND_LABEL,
  OPERATOR_LABEL,
  PHASE_LABEL,
  WEIGHT_LABEL,
} from "./labels";
import type { CriterionView } from "./types";

// Spec 113 — resumen legible de cada versión del criterio y de lo que cambió
// frente a la anterior. La definición guardada solo trae identificadores; los
// nombres se toman del criterio actual y, si ya no están, se dice «(no disponible)».

export interface RevisionDefinition {
  name?: string;
  phase?: keyof typeof PHASE_LABEL;
  kind?: keyof typeof KIND_LABEL;
  weight?: keyof typeof WEIGHT_LABEL;
  combination?: keyof typeof COMBINATION_LABEL;
  archived?: boolean;
  description?: string | null;
  departmentIds?: string[];
  cropIds?: string[];
  conditions?: {
    questionIds?: string[];
    operator?: string;
    optionIds?: string[];
    unitOptionIds?: string[];
    quantifier?: "any" | "all";
    value?: number | null;
    valueTo?: number | null;
  }[];
}

export interface RevisionSummary {
  header: string;
  description: string;
  combination: string;
  scope: string;
  conditions: string[];
}

const NA = "(no disponible)";

/** Nombres conocidos a partir del criterio actual. */
export function buildLookup(c: CriterionView) {
  const questions = new Map<string, string>();
  const options = new Map<string, string>();
  for (const cond of c.conditions) {
    for (const q of cond.questions) {
      questions.set(q.questionId, q.text);
      for (const o of q.questionOptions) options.set(o.optionId, o.text);
    }
    for (const o of [...cond.options, ...cond.unitOptions]) options.set(o.optionId, o.text);
  }
  return {
    question: (id: string) => questions.get(id) ?? NA,
    option: (id: string) => options.get(id) ?? NA,
    department: (id: string) =>
      c.departments.find((d) => d.departmentId === id)?.name ?? NA,
    crop: (id: string) => c.crops.find((x) => x.cropId === id)?.name ?? NA,
  };
}
export type Lookup = ReturnType<typeof buildLookup>;

function conditionLine(
  cond: NonNullable<RevisionDefinition["conditions"]>[number],
  lk: Lookup,
): string {
  const questions = (cond.questionIds ?? []).map(lk.question).join(" / ");
  const op = OPERATOR_LABEL[cond.operator ?? ""] ?? cond.operator ?? "";
  let values = "";
  if (cond.optionIds?.length) {
    values = [...new Set(cond.optionIds.map(lk.option))].join(", ");
  } else if (cond.operator === "between") {
    values = `${cond.value ?? "(sin valor)"} y ${cond.valueTo ?? "(sin valor)"}`;
  } else if (cond.value !== null && cond.value !== undefined) {
    values = String(cond.value);
  }
  if (cond.unitOptionIds?.length) {
    values += ` ${[...new Set(cond.unitOptionIds.map(lk.option))].join(", ")}`;
  }
  const scope = cond.quantifier === "all" ? " · todas las unidades" : "";
  return `${questions} — ${op}${values ? ` ${values.trim()}` : ""}${scope}`;
}

export function summarizeDefinition(
  d: RevisionDefinition,
  lk: Lookup,
): RevisionSummary {
  const deps = d.departmentIds?.length
    ? d.departmentIds.map(lk.department).join(", ")
    : "todos los departamentos";
  const crops = d.cropIds?.length
    ? d.cropIds.map(lk.crop).join(", ")
    : "todos los cultivos";
  return {
    header: [
      d.name,
      d.phase ? PHASE_LABEL[d.phase] : "",
      d.kind ? KIND_LABEL[d.kind] : "",
      d.weight ? WEIGHT_LABEL[d.weight] : "",
    ]
      .filter(Boolean)
      .join(" · "),
    description: (d.description ?? "").trim(),
    combination: d.combination ? COMBINATION_LABEL[d.combination] : "",
    scope: `${deps} · ${crops}`,
    conditions: (d.conditions ?? []).map((c) => conditionLine(c, lk)),
  };
}

/** Lo que cambió respecto de la versión anterior (vacío si es la primera). */
export function diffSummaries(
  prev: RevisionSummary & { archived: boolean },
  cur: RevisionSummary & { archived: boolean },
): string[] {
  const out: string[] = [];
  if (prev.header !== cur.header) out.push(`Datos: ${prev.header} → ${cur.header}`);
  if (prev.description !== cur.description)
    out.push(
      cur.description
        ? `Descripción: «${cur.description}»`
        : "Descripción: se quitó",
    );
  if (prev.combination !== cur.combination && prev.combination && cur.combination)
    out.push(`Combinación: ${prev.combination} → ${cur.combination}`);
  if (prev.scope !== cur.scope) out.push(`Alcance: ${prev.scope} → ${cur.scope}`);
  const before = new Set(prev.conditions);
  const after = new Set(cur.conditions);
  for (const c of cur.conditions) if (!before.has(c)) out.push(`Condición nueva: ${c}`);
  for (const c of prev.conditions) if (!after.has(c)) out.push(`Condición quitada: ${c}`);
  // En `fallback` el orden importa: mismas condiciones en otro orden es un cambio.
  const sameSet =
    prev.conditions.length === cur.conditions.length &&
    prev.conditions.every((c) => after.has(c));
  if (sameSet && prev.conditions.some((c, i) => c !== cur.conditions[i]))
    out.push("Cambió el orden de las condiciones");
  if (prev.archived !== cur.archived)
    out.push(cur.archived ? "Se archivó" : "Se restauró");
  return out;
}
