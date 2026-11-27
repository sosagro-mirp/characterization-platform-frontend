// Spec 113 — texto legible de los filtros que acompaña a «Exportar criterios»
// (hoja Metadatos). El backend solo lo copia; no interpreta los identificadores.

export type LabelPart = string | null | false | undefined;

export function buildFilterLabel(parts: LabelPart[]): string {
  const text = parts.filter((p): p is string => !!p).join(" · ");
  return text || "Sin filtros";
}

/** «Campo: a, b», o nada si la lista está vacía. */
export const listPart = (field: string, values: string[]): LabelPart =>
  values.length ? `${field}: ${values.join(", ")}` : null;
