"use client";

import { PHASE_LABEL, resultLabel } from "@/lib/selection-criteria/labels";
import type {
  CriteriaMatrix,
  CriterionPhase,
} from "@/lib/selection-criteria/types";
import { scoreText, VerdictBadge } from "./ResultChip";

/**
 * Spec 113 — resumen de criterios de una finca junto a la decisión del 99.
 * Informativo (D113-3): no bloquea ni sugiere la decisión.
 */
export function CriteriaSummaryBadge({
  farmId,
  matrix,
}: {
  farmId: string;
  matrix: CriteriaMatrix;
}) {
  const row = matrix.rows.find((r) => r.farmId === farmId);
  if (!row || matrix.criteria.length === 0) {
    return (
      <p className="text-xs text-[var(--text-muted)]">Sin criterios vigentes.</p>
    );
  }
  const name = new Map(matrix.criteria.map((c) => [c.criterionId, c]));
  const phase = (p: CriterionPhase) => {
    const s = row.summary[p];
    const notMet = [...s.excludedBy, ...s.failedCriteria, ...s.pendingCriteria]
      .map((id) => name.get(id))
      .filter((c) => c !== undefined);
    return (
      <div key={p} className="space-y-1">
        <p className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-medium">{PHASE_LABEL[p]}:</span>
          <VerdictBadge summary={s} />
          <span className="text-[var(--text-muted)]">
            obligatorios {s.mandatoryMet}/{s.mandatoryTotal} · deseables {scoreText(s)}
          </span>
        </p>
        {notMet.length > 0 && (
          <ul className="list-disc pl-5 text-[11px]">
            {notMet.map((c) => (
              <li key={c.criterionId}>
                {c.name}: {resultLabel(c.kind, row.results[c.criterionId].effective).text}
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  };
  return (
    <div className="space-y-2 rounded-md border border-[var(--border)] px-3 py-2">
      <p className="text-[11px] text-[var(--text-muted)]">
        Criterios (informativos: no deciden la selección)
      </p>
      {phase("preselection")}
      {phase("selection")}
    </div>
  );
}
