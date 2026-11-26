"use client";

import { useEffect, useState } from "react";
import {
  KIND_LABEL,
  PHASE_LABEL,
  WEIGHT_LABEL,
} from "@/lib/selection-criteria/labels";
import type { CriterionView, RevisionView } from "@/lib/selection-criteria/types";
import { getCriterionRevisions } from "@/services/selection-criteria.service";
import { ModalShell } from "./ModalShell";

interface Definition {
  name?: string;
  phase?: keyof typeof PHASE_LABEL;
  kind?: keyof typeof KIND_LABEL;
  weight?: keyof typeof WEIGHT_LABEL;
  archived?: boolean;
  departmentIds?: string[];
  cropIds?: string[];
  conditions?: unknown[];
}

/** Historial inalterable de versiones del criterio. */
export function RevisionsDialog({
  criterion,
  onClose,
}: {
  criterion: CriterionView;
  onClose: () => void;
}) {
  const [revisions, setRevisions] = useState<RevisionView[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getCriterionRevisions(criterion.criterionId)
      .then(setRevisions)
      .catch((e) =>
        setError(e instanceof Error ? e.message : "No se pudo cargar el historial."),
      );
  }, [criterion.criterionId]);

  return (
    <ModalShell title={`Versiones de «${criterion.name}»`} onClose={onClose}>
      {error && <p className="text-xs text-[var(--danger-fg)]">{error}</p>}
      {!revisions && !error && (
        <p className="text-xs text-[var(--text-muted)]">Cargando…</p>
      )}
      <ol className="space-y-2">
        {revisions?.map((r) => {
          const d = (r.definition ?? {}) as Definition;
          return (
            <li key={r.version} className="rounded-md border border-[var(--border)] px-3 py-2 text-xs">
              <p className="font-medium">
                Versión {r.version}
                {d.archived ? " · archivado" : ""}
              </p>
              <p>
                {d.name} · {d.phase ? PHASE_LABEL[d.phase] : ""} ·{" "}
                {d.kind ? KIND_LABEL[d.kind] : ""} · {d.weight ? WEIGHT_LABEL[d.weight] : ""}
              </p>
              <p className="text-[var(--text-muted)]">
                {d.conditions?.length ?? 0} condiciones ·{" "}
                {d.departmentIds?.length ? `${d.departmentIds.length} departamentos` : "todos los departamentos"} ·{" "}
                {d.cropIds?.length ? `${d.cropIds.length} cultivos` : "todos los cultivos"}
              </p>
              <p className="text-[var(--text-muted)]">
                {r.userName} · {new Date(r.createdAt).toLocaleString("es-CO")}
              </p>
            </li>
          );
        })}
      </ol>
    </ModalShell>
  );
}
