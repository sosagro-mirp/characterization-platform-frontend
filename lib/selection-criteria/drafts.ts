import {
  COMBINATION_LABEL,
  KIND_LABEL,
  OPERATOR_LABEL,
  PHASE_LABEL,
  WEIGHT_LABEL,
} from "./labels";
import { conditionOperands, conditionTitle, recordUnit } from "./record-fields";
import type { ConditionView, CriterionLike, DraftView } from "./types";

// Spec 116 — lógica pura del panel de borradores: qué acciones caben, qué
// avisos mostrar y qué cambia frente al criterio vigente. Todo texto de un
// borrador (nombre, descripción, nota) es del agente o de una persona: aquí
// solo se arma texto plano; nunca HTML.

type DraftLike = Pick<
  DraftView,
  "status" | "origin" | "authorName" | "stale" | "problem"
>;

/** Un abierto se edita y descarta; publicar exige que esté al día y sin problema. */
export function draftActions(d: DraftLike): {
  edit: boolean;
  publish: boolean;
  discard: boolean;
} {
  const open = d.status === "open";
  return {
    // Desactualizado no se fusiona: solo se descarta y se rehace (D116-4).
    edit: open && !d.stale,
    publish: open && !d.stale && !d.problem,
    discard: open,
  };
}

export function draftNotices(d: DraftLike): string[] {
  const notices: string[] = [];
  if (d.stale) {
    notices.push(
      "El criterio cambió o se archivó después de escribir el borrador: ya no se puede editar ni publicar. Descártalo y vuelve a proponerlo.",
    );
  }
  if (d.problem) notices.push(`No se puede publicar hoy: ${d.problem}`);
  return notices;
}

export function draftOrigin(d: Pick<DraftView, "origin" | "authorName">): string {
  return d.origin === "api_key" ? "Propuesto por el agente" : d.authorName;
}

/** El borrador con la forma de un criterio, para abrirlo en el editor. */
export function draftAsCriterion(d: DraftView): CriterionLike {
  return {
    name: d.definition.name,
    description: d.definition.description ?? null,
    phase: d.definition.phase,
    kind: d.definition.kind,
    weight: d.definition.weight,
    combination: d.definition.combination,
    departmentIds: d.definition.departmentIds,
    departments: d.resolved.departments,
    cropIds: d.definition.cropIds,
    crops: d.resolved.crops,
    conditions: d.resolved.conditions,
  };
}

const instrumentOf = (q: ConditionView["questions"][number]) =>
  q.instrumentCode ?? q.instrumentName;

/** Línea legible de una condición; las de preguntas dicen el instrumento. */
function line(c: ConditionView): string {
  const op = OPERATOR_LABEL[c.operator] ?? c.operator;
  const unit = c.source === "field" ? recordUnit(c.field) : null;
  const operands = conditionOperands({ ...c, unit });
  const title =
    c.source === "field"
      ? conditionTitle(c)
      : c.questions.map((q) => `${instrumentOf(q)}: ${q.text}`).join(" / ");
  const units = c.unitOptions?.length
    ? ` ${[...new Set(c.unitOptions.map((o) => o.text))].join("/")}`
    : "";
  const scope = c.quantifier === "all" ? " · todas las unidades" : "";
  return `${title} — ${op}${operands ? ` ${operands}` : ""}${units}${scope}`;
}

/** Identidad de una condición: ids, nunca el texto (TALLER y S_FINCA repiten enunciados). */
function key(c: ConditionView): string {
  return JSON.stringify([
    c.source ?? "question",
    c.field ?? null,
    (c.questions ?? []).map((q) => q.questionId),
    c.operator,
    [...(c.optionIds ?? [])].sort(),
    [...(c.unitOptionIds ?? [])].sort(),
    [...(c.catalogIds ?? c.catalogValues?.map((v) => v.id) ?? [])].sort(),
    c.value ?? null,
    c.valueTo ?? null,
    c.quantifier,
  ]);
}

const names = (xs: string[], none: string) => (xs.length ? xs.join(", ") : none);

function header(c: CriterionLike): string {
  return [
    c.name,
    PHASE_LABEL[c.phase],
    KIND_LABEL[c.kind],
    WEIGHT_LABEL[c.weight],
  ].join(" · ");
}

function scope(c: CriterionLike): string {
  return `${names(c.departments.map((d) => d.name), "todos los departamentos")} · ${names(c.crops.map((x) => x.name), "todos los cultivos")}`;
}

const sameSet = (a: string[], b: string[]) =>
  a.length === b.length && [...a].sort().join("|") === [...b].sort().join("|");

/**
 * Cambios del borrador frente a lo vigente, detectados por ids. Sin
 * `current` (criterio nuevo) devuelve la definición completa.
 */
export function diffDraft(
  proposed: CriterionLike,
  current: CriterionLike | null,
): string[] {
  const out: string[] = [];
  if (!current) {
    out.push(header(proposed));
    if (proposed.description?.trim()) {
      out.push(`Descripción: «${proposed.description.trim()}»`);
    }
    out.push(`Combinación: ${COMBINATION_LABEL[proposed.combination]}`);
    out.push(`Alcance: ${scope(proposed)}`);
    for (const c of proposed.conditions) out.push(`Condición: ${line(c)}`);
    return out;
  }

  if (header(proposed) !== header(current)) {
    out.push(`Datos: ${header(current)} → ${header(proposed)}`);
  }
  const before = (current.description ?? "").trim();
  const after = (proposed.description ?? "").trim();
  if (before !== after) {
    out.push(after ? `Descripción: «${after}»` : "Descripción: se quitó");
  }
  if (proposed.combination !== current.combination) {
    out.push(
      `Combinación: ${COMBINATION_LABEL[current.combination]} → ${COMBINATION_LABEL[proposed.combination]}`,
    );
  }
  // El orden del ámbito no es un cambio: se comparan los ids como conjunto.
  if (
    !sameSet(proposed.departmentIds, current.departmentIds) ||
    !sameSet(proposed.cropIds, current.cropIds)
  ) {
    out.push(`Alcance: ${scope(current)} → ${scope(proposed)}`);
  }

  // Multiconjunto por ids: una condición repetida también es un cambio.
  const pending = new Map<string, number>();
  for (const c of current.conditions) {
    pending.set(key(c), (pending.get(key(c)) ?? 0) + 1);
  }
  const added: ConditionView[] = [];
  for (const c of proposed.conditions) {
    const k = key(c);
    const left = pending.get(k) ?? 0;
    if (left > 0) pending.set(k, left - 1);
    else added.push(c);
  }
  const removed: ConditionView[] = [];
  const stillPending = new Map(pending);
  for (const c of current.conditions) {
    const k = key(c);
    const left = stillPending.get(k) ?? 0;
    if (left > 0) {
      stillPending.set(k, left - 1);
      removed.push(c);
    }
  }
  for (const c of added) out.push(`Condición nueva: ${line(c)}`);
  for (const c of removed) out.push(`Condición quitada: ${line(c)}`);

  // El orden de las condiciones siempre cuenta (D116, «sí el de las condiciones»):
  // las mismas condiciones en otro orden son un cambio, sea cual sea la combinación.
  if (
    added.length === 0 &&
    removed.length === 0 &&
    proposed.conditions.some((c, i) => key(c) !== key(current.conditions[i]))
  ) {
    out.push("Cambió el orden de las condiciones");
  }
  return out;
}
