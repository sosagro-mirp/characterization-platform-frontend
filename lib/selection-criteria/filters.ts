import type { CriteriaFilters, CriteriaRow } from "./types";

// Spec 113 — filtros puros de la pestaña «Criterios». Se combinan (AND) entre
// sí y con los del 98 y el 99, que la página aplica antes sobre las fincas.

export function applyCriteriaFilters<T extends Pick<CriteriaRow, "results" | "summary">>(
  rows: T[],
  filters: CriteriaFilters,
): T[] {
  const { criterion, preselection, selection, withOverrides, incompleteOnly } =
    filters;
  return rows.filter((row) => {
    if (criterion && criterion.statuses.length) {
      const cell = row.results[criterion.criterionId];
      if (!cell || !criterion.statuses.includes(cell.effective)) return false;
    }
    if (
      preselection?.length &&
      !preselection.includes(row.summary.preselection.verdict)
    ) {
      return false;
    }
    if (
      selection?.length &&
      !selection.includes(row.summary.selection.verdict)
    ) {
      return false;
    }
    const cells = Object.values(row.results);
    if (withOverrides && !cells.some((c) => c.override !== null)) return false;
    if (incompleteOnly && !cells.some((c) => c.incomplete)) return false;
    return true;
  });
}
